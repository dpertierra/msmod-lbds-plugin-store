import type { AssetKind } from "@la-base-de-sky/catalog-schema";

import type { AiSelection } from "./ai.js";
import { createAiFieldElement } from "./ai-field.js";
import { apiRequest } from "./api.js";
import {
  allDestSuggestions,
  assetEditFormData,
  assetFileFormData,
  assetFormCatalog,
  assetRetireFormData,
  assetServiceErrorMessage,
  assetToFormInput,
  checkAssetUpload,
  validateAssetForm,
  type AssetFormInput,
} from "./asset-form.js";
import type { AssetStore } from "./asset-store.js";
import { fetchAssetIndex } from "./asset-store.js";
import { confirmDialog } from "./confirm.js";
import { withPreservedScroll } from "./dialog.js";
import { tr } from "./i18n.js";
import { managementAuth } from "./management-code.js";
import { ensureStyles } from "./styles.js";
import type { ModContext } from "./vendor/mod-api.js";

export type AssetManageAction = "edit" | "file" | "retire";

export interface AssetManageTarget {
  id: string;
  kind: AssetKind;
  name: string;
  rev: number;
}

export interface AssetManageOptions {
  action: AssetManageAction;
  asset: AssetManageTarget;
  auth: {
    token: string | null;
    managementCode: string | null;
  };
  assets?: AssetStore;
  onCancel(): void;
  onSaved(): void;
}

export interface AssetManageHandle {
  dispose(): void;
  isDirty(): boolean;
  requestClose(proceed: () => void): boolean;
}

function kindLabel(kind: AssetKind): string {
  return kind === "image" ? tr("Image") : tr("Audio");
}

function paragraph(
  doc: Document,
  text: string,
  className = "",
): HTMLParagraphElement {
  const element = doc.createElement("p");
  element.textContent = text;
  if (className !== "") {
    element.className = className;
  }
  return element;
}

function button(
  doc: Document,
  label: string,
  className = "ms-btn",
): HTMLButtonElement {
  const element = doc.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  return element;
}

function setting(
  doc: Document,
  label: string,
  control: HTMLElement,
  help?: { id: string; text: string },
  errorFor?: string,
): HTMLLabelElement {
  const wrapper = doc.createElement("label");
  wrapper.className = "ms-field";
  const caption = doc.createElement("span");
  caption.className = "ms-label";
  caption.textContent = label;
  wrapper.append(caption, control);
  if (help !== undefined) {
    const helpElement = paragraph(doc, help.text, "ms-help");
    helpElement.id = help.id;
    wrapper.append(helpElement);
  }
  if (errorFor !== undefined) {
    const error = paragraph(doc, "", "ms-error");
    error.hidden = true;
    error.dataset["errorFor"] = errorFor;
    wrapper.append(error);
  }
  return wrapper;
}

function input(
  doc: Document,
  id: string,
  field: string,
  value: string,
  type = "text",
): HTMLInputElement {
  const element = doc.createElement("input");
  element.id = id;
  element.type = type;
  element.value = value;
  element.dataset["field"] = field;
  return element;
}

function textarea(
  doc: Document,
  id: string,
  field: string,
  value: string,
  maxlength?: number,
): HTMLTextAreaElement {
  const element = doc.createElement("textarea");
  element.id = id;
  element.value = value;
  element.dataset["field"] = field;
  if (maxlength !== undefined) {
    element.maxLength = maxlength;
  }
  return element;
}

function successMessage(action: AssetManageAction): string {
  if (action === "edit") {
    return tr(
      "Entry sent. A moderator will review it before publishing it; it is not published immediately.",
    );
  }
  if (action === "file") {
    return tr(
      "File sent. A moderator will review it before publishing it; it is not published immediately.",
    );
  }
  return tr(
    "Removal requested. A moderator will review it before removing the file; it is not immediate.",
  );
}

export function mountAssetManage(
  ctx: ModContext,
  host: HTMLElement,
  options: AssetManageOptions,
): AssetManageHandle {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  const { action, asset, auth, onCancel, onSaved } = options;

  let disposed = false;
  let loading = action === "edit";
  let loadError: string | null = null;
  let currentFilename = "";
  let sending = false;
  let sentIssueUrl: string | null = null;
  let dirty = false;
  let fieldErrors: Record<string, string> = {};
  let summaryMessages: string[] = [];

  let fields: AssetFormInput = {
    kind: asset.kind,
    name: "",
    description: "",
    tags: "",
    credits: "",
    license: "",
    dest: "",
    filename: "",
  };
  let aiSelection: AiSelection = { declared: false, parts: [] };
  let file: File | null = null;
  let fileBytes: Uint8Array | null = null;
  let retireReason = "";
  let bodyRoot: HTMLElement | null = host;

  function markDirty(): void {
    dirty = true;
  }

  function clearFieldError(field: string): void {
    if (!(field in fieldErrors)) {
      return;
    }
    delete fieldErrors[field];
    paintErrors();
  }

  function paintErrors(): void {
    if (bodyRoot === null) {
      return;
    }
    for (const error of bodyRoot.querySelectorAll<HTMLElement>(
      "[data-error-for]",
    )) {
      const field = error.dataset["errorFor"] ?? "";
      const message = fieldErrors[field] ?? "";
      error.textContent = message;
      error.hidden = message === "";
    }
    for (const control of bodyRoot.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement
    >("[data-field]")) {
      const field = control.dataset["field"] ?? "";
      if (fieldErrors[field] !== undefined) {
        control.setAttribute("aria-invalid", "true");
      } else {
        control.removeAttribute("aria-invalid");
      }
    }
    const summary = bodyRoot.querySelector<HTMLElement>(
      ".ms-asset-manage-summary",
    );
    if (summary !== null) {
      const all = [
        ...Object.entries(fieldErrors).map(
          ([field, message]) => `${field}: ${message}`,
        ),
        ...summaryMessages,
      ];
      summary.textContent = all.join("\n");
      summary.hidden = all.length === 0;
    }
  }

  function applyServerError(
    error: string,
    serverFields: Record<string, string>,
  ): void {
    summaryMessages = [];
    const known = new Set([
      "kind",
      "name",
      "description",
      "tags",
      "credits",
      "license",
      "dest",
      "filename",
      "file",
      "base_rev",
      "reason",
      "catalog",
      "ai",
    ]);
    for (const [field, message] of Object.entries(serverFields)) {
      if (known.has(field)) {
        fieldErrors[field] = message;
      } else {
        summaryMessages.push(`${field}: ${message}`);
      }
    }
    if (Object.keys(serverFields).length === 0) {
      summaryMessages.push(error);
    }
  }

  function applyActionInto(owner: Document, root: HTMLElement): void {
    if (loading) {
      root.append(
        paragraph(owner, tr("Loading the entry…"), "ms-empty"),
      );
      return;
    }
    if (loadError !== null) {
      const alert = paragraph(owner, loadError, "ms-notice danger");
      alert.setAttribute("role", "alert");
      root.append(alert);
      return;
    }

    const summary = paragraph(owner, "", "ms-error ms-asset-manage-summary");
    summary.hidden = true;
    summary.setAttribute("role", "alert");
    root.append(summary);

    const typeLine = paragraph(
      owner,
      action === "edit"
        ? tr("Type: {type}. The type cannot be changed.", {
            type: kindLabel(fields.kind === "" ? asset.kind : fields.kind),
          })
        : "",
      "ms-help",
    );
    if (action === "edit") {
      root.append(typeLine);
    }

    const form = owner.createElement("div");
    form.className = "ms-submit-form";

    if (action === "edit") {
      const name = input(owner, "asset-edit-name", "name", fields.name);
      name.maxLength = 80;
      name.required = true;
      name.addEventListener("input", () => {
        fields.name = name.value;
        clearFieldError("name");
        markDirty();
      });
      form.append(
        setting(owner, tr("Name"), name, undefined, "name"),
      );

      const description = textarea(
        owner,
        "asset-edit-description",
        "description",
        fields.description,
        280,
      );
      description.addEventListener("input", () => {
        fields.description = description.value;
        clearFieldError("description");
        markDirty();
        const counter = bodyRoot?.querySelector<HTMLElement>(
          "#asset-edit-description-counter",
        );
        if (counter !== null && counter !== undefined) {
          counter.textContent = `${description.value.length}/280`;
        }
      });
      description.setAttribute(
        "aria-describedby",
        "asset-edit-description-counter asset-edit-description-error",
      );
      const counter = paragraph(
        owner,
        `${fields.description.length}/280`,
        "ms-help",
      );
      counter.id = "asset-edit-description-counter";
      form.append(
        setting(
          owner,
          tr("Description"),
          description,
          undefined,
          "description",
        ),
        counter,
      );

      const tags = input(owner, "asset-edit-tags", "tags", fields.tags);
      tags.addEventListener("input", () => {
        fields.tags = tags.value;
        clearFieldError("tags");
        markDirty();
      });
      form.append(
        setting(
          owner,
          tr("Tags"),
          tags,
          {
            id: "asset-edit-tags-help",
            text: tr(
              "Separated by commas. They are saved in lowercase and without accents.",
            ),
          },
          "tags",
        ),
      );

      const credits = textarea(
        owner,
        "asset-edit-credits",
        "credits",
        fields.credits,
      );
      credits.setAttribute("aria-required", "true");
      credits.addEventListener("input", () => {
        fields.credits = credits.value;
        clearFieldError("credits");
        markDirty();
      });
      form.append(
        setting(
          owner,
          tr("Credits (required)"),
          credits,
          {
            id: "asset-edit-credits-help",
            text: tr("One person or group per line"),
          },
          "credits",
        ),
      );

      const license = input(
        owner,
        "asset-edit-license",
        "license",
        fields.license,
      );
      license.setAttribute("list", "asset-edit-license-options");
      license.setAttribute("aria-required", "true");
      license.addEventListener("input", () => {
        fields.license = license.value;
        clearFieldError("license");
        markDirty();
      });
      const licenseField = setting(
        owner,
        tr("License (required)"),
        license,
        undefined,
        "license",
      );
      const licenseOptions = owner.createElement("datalist");
      licenseOptions.id = "asset-edit-license-options";
      for (const value of [
        tr("Free use with credits"),
        tr("Free use without credits"),
        tr("CC BY 4.0"),
        tr("Non-commercial use only, with credits"),
      ]) {
        const option = owner.createElement("option");
        option.value = value;
        licenseOptions.append(option);
      }
      licenseField.append(licenseOptions);
      form.append(licenseField);

      form.append(
        createAiFieldElement(owner, {
          idPrefix: "asset-edit",
          selection: aiSelection,
          error: fieldErrors["ai"] ?? null,
          onChange(next) {
            aiSelection = next;
            clearFieldError("ai");
            markDirty();
          },
        }),
      );

      const dest = input(owner, "asset-edit-dest", "dest", fields.dest);
      dest.setAttribute("list", "asset-edit-dest-options");
      dest.addEventListener("input", () => {
        fields.dest = dest.value;
        clearFieldError("dest");
        markDirty();
      });
      const destField = setting(
        owner,
        tr("Folder"),
        dest,
        {
          id: "asset-edit-dest-help",
          text: tr(
            "Suggested folder inside the project. It starts with Graphics for an image or Audio for a sound.",
          ),
        },
        "dest",
      );
      const destOptions = owner.createElement("datalist");
      destOptions.id = "asset-edit-dest-options";
      for (const value of allDestSuggestions()) {
        const option = owner.createElement("option");
        option.value = value;
        destOptions.append(option);
      }
      destField.append(destOptions);
      form.append(destField);

      const filename = input(
        owner,
        "asset-edit-filename",
        "filename",
        fields.filename,
      );
      filename.maxLength = 80;
      filename.addEventListener("input", () => {
        fields.filename = filename.value;
        clearFieldError("filename");
        markDirty();
      });
      form.append(
        setting(
          owner,
          tr("Suggested file name for the project"),
          filename,
          {
            id: "asset-edit-filename-help",
            text: tr("It must keep the current file extension."),
          },
          "filename",
        ),
      );

      form.append(
        paragraph(
          owner,
          tr("Changes are reviewed by a moderator before being published."),
          "ms-help",
        ),
      );
    } else if (action === "file") {
      const current = paragraph(
        owner,
        tr("Current file: {name} (revision r{rev}).", {
          name: asset.name,
          rev: asset.rev,
        }),
        "ms-help",
      );
      form.append(current);

      const fileInput = input(owner, "asset-file-new", "file", "", "file");
      fileInput.accept =
        ".png,.jpg,.jpeg,.gif,.bmp,.ogg,.mp3,.wav,.mid,image/png,image/jpeg,image/gif,image/bmp,audio/ogg,audio/mpeg,audio/wav,audio/midi";
      fileInput.addEventListener("change", () => {
        void (async () => {
          const selected = fileInput.files?.[0] ?? null;
          file = selected;
          fileBytes = null;
          clearFieldError("file");
          if (selected === null) {
            return;
          }
          try {
            fileBytes = new Uint8Array(await selected.arrayBuffer());
          } catch {
            fileBytes = null;
          }
          markDirty();
        })();
      });
      form.append(
        setting(
          owner,
          tr("New file"),
          fileInput,
          {
            id: "asset-file-new-help",
            text: tr("It has to be the same type as the current file."),
          },
          "file",
        ),
      );
      form.append(
        paragraph(
          owner,
          tr(
            "When replaced, a moderator will review the file before publishing it.",
          ),
          "ms-help",
        ),
      );
    } else {
      root.insertBefore(
        paragraph(
          owner,
          tr("You are asking to remove «{name}».", { name: asset.name }),
          "ms-help",
        ),
        summary,
      );
      const reason = input(
        owner,
        "asset-retire-reason",
        "reason",
        retireReason,
      );
      reason.maxLength = 280;
      reason.addEventListener("input", () => {
        retireReason = reason.value;
        clearFieldError("reason");
        markDirty();
      });
      form.append(
        setting(
          owner,
          tr("Reason (optional)"),
          reason,
          undefined,
          "reason",
        ),
      );
      form.append(
        paragraph(
          owner,
          tr(
            "A moderator will review the removal before the file is removed from El Rincón de Kecleon.",
          ),
          "ms-help",
        ),
      );
    }

    const actions = owner.createElement("div");
    actions.className = "ms-actions";
    const cancel = button(owner, tr("Cancel"));
    cancel.disabled = sending;
    cancel.addEventListener("click", () => {
      void requestClose();
    });
    const sendLabel =
      action === "edit"
        ? tr("Save entry")
        : action === "file"
          ? tr("Replace file")
          : tr("Request removal");
    const send = button(
      owner,
      sending ? tr("Sending…") : sendLabel,
      "ms-btn primary",
    );
    send.disabled = sending;
    send.addEventListener("click", () => {
      void submit();
    });
    actions.append(cancel, send);
    form.append(actions);
    root.append(form);
    paintErrors();
    if (sending) {
      for (const control of form.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement
      >("input, textarea, button")) {
        control.disabled = true;
      }
      send.textContent = tr("Sending…");
      send.disabled = true;
    }
  }

  function renderContent(): void {
    if (bodyRoot === null) {
      return;
    }
    const owner = bodyRoot.ownerDocument;
    bodyRoot.replaceChildren();
    const root = owner.createElement("div");
    root.className = "ms-asset-manage";
    bodyRoot.append(root);

    const title =
      action === "edit"
        ? tr("Edit entry")
        : action === "file"
          ? tr("Replace file")
          : tr("Request removal");
    const heading = owner.createElement("h2");
    heading.className = "ms-submit-title";
    heading.textContent = title;
    root.append(heading);

    if (sentIssueUrl !== null) {
      const success = owner.createElement("div");
      success.className = "ms-notice";
      success.tabIndex = -1;
      success.append(paragraph(owner, successMessage(action)));
      const linkRow = owner.createElement("p");
      linkRow.className = "ms-help";
      const view = button(owner, tr("View the request"));
      const issueUrl = sentIssueUrl;
      view.addEventListener("click", () => {
        void ctx.ui.openUrl(issueUrl);
      });
      const anchor = owner.createElement("a");
      anchor.href = issueUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = issueUrl;
      anchor.addEventListener("click", (event) => {
        event.preventDefault();
        void ctx.ui.openUrl(issueUrl);
      });
      linkRow.append(view, " ", anchor);
      const close = button(owner, tr("Close"), "ms-btn primary");
      close.addEventListener("click", () => {
        onSaved();
      });
      const actions = owner.createElement("div");
      actions.className = "ms-actions";
      actions.append(view, close);
      success.append(linkRow, actions);
      root.append(success);
      success.focus();
      return;
    }

    applyActionInto(owner, root);
  }

  function render(): void {
    if (disposed || bodyRoot === null) {
      return;
    }
    withPreservedScroll(bodyRoot, renderContent);
  }

  function readEditInput(): AssetFormInput {
    return {
      kind: asset.kind,
      name: fields.name,
      description: fields.description,
      tags: fields.tags,
      credits: fields.credits,
      license: fields.license,
      ai: aiSelection.parts,
      aiDeclared: aiSelection.declared,
      dest: fields.dest,
      filename: fields.filename,
    };
  }

  async function submit(): Promise<void> {
    if (sending) {
      return;
    }
    fieldErrors = {};
    summaryMessages = [];

    if (action === "edit") {
      const input = readEditInput();
      fieldErrors = validateAssetForm(input, {
        currentFilename,
      });
      if (Object.keys(fieldErrors).length > 0) {
        render();
        return;
      }
      const data = assetEditFormData(assetFormCatalog(input));
      sending = true;
      dirty = true;
      render();
      const result = await apiRequest<{ issue_url?: string }>(
        `/my/assets/${encodeURIComponent(asset.id)}/edit`,
        {
          method: "POST",
          ...managementAuth(auth.token, auth.managementCode),
          form: data,
        },
      );
      sending = false;
      if (disposed) {
        return;
      }
      if (!result.ok) {
        applyServerError(result.error, result.fields);
        render();
        return;
      }
      dirty = false;
      sentIssueUrl =
        typeof result.data.issue_url === "string"
          ? result.data.issue_url
          : "";
      render();
      return;
    }

    if (action === "file") {
      if (file === null) {
        fieldErrors["file"] = tr("Choose the new file.");
      } else {
        if (fileBytes === null) {
          try {
            fileBytes = new Uint8Array(await file.arrayBuffer());
          } catch {
            fileBytes = null;
          }
        }
        if (fileBytes === null) {
          fieldErrors["file"] = tr("The file is still being checked.");
        } else {
          const check = checkAssetUpload(fileBytes, file.name, {
            expectedKind: asset.kind,
          });
          if (!check.ok) {
            fieldErrors[check.field] = check.error;
          }
        }
      }
      if (Object.keys(fieldErrors).length > 0 || file === null) {
        render();
        return;
      }
      const data = assetFileFormData(file, asset.rev);
      sending = true;
      dirty = true;
      render();
      const result = await apiRequest<{ issue_url?: string }>(
        `/my/assets/${encodeURIComponent(asset.id)}/file`,
        {
          method: "POST",
          ...managementAuth(auth.token, auth.managementCode),
          form: data,
        },
      );
      sending = false;
      if (disposed) {
        return;
      }
      if (!result.ok) {
        if (result.status === 409) {
          summaryMessages.push(
            assetServiceErrorMessage({
              status: result.status,
              error: result.error,
            }),
          );
          render();
          return;
        }
        applyServerError(result.error, result.fields);
        render();
        return;
      }
      dirty = false;
      sentIssueUrl =
        typeof result.data.issue_url === "string"
          ? result.data.issue_url
          : "";
      render();
      return;
    }

    const reason = retireReason.trim();
    if (reason.length > 280 || reason.includes("\n") || reason.includes("\r")) {
      fieldErrors["reason"] = tr(
        "The reason must be 1 to 280 characters long and a single line.",
      );
      render();
      return;
    }
    if (Object.keys(fieldErrors).length > 0) {
      render();
      return;
    }

    const confirmed = await confirmDialog(ctx, {
      title: tr("Request removal"),
      message: tr(
        "You are asking to remove «{name}». A moderator will review the removal before the file is removed from El Rincón de Kecleon.",
        { name: asset.name },
      ),
      cancelLabel: tr("Cancel"),
      confirmLabel: tr("Request removal"),
    });
    if (disposed || !confirmed) {
      return;
    }
    const data = assetRetireFormData(reason);
    sending = true;
    dirty = true;
    render();
    const result = await apiRequest<{ issue_url?: string }>(
      `/my/assets/${encodeURIComponent(asset.id)}/retire`,
      {
        method: "POST",
        ...managementAuth(auth.token, auth.managementCode),
        form: data,
      },
    );
    sending = false;
    if (disposed) {
      return;
    }
    if (!result.ok) {
      applyServerError(result.error, result.fields);
      render();
      return;
    }
    dirty = false;
    sentIssueUrl =
      typeof result.data.issue_url === "string" ? result.data.issue_url : "";
    render();
  }

  async function loadEdit(): Promise<void> {
    try {
      let assetIndex = null;
      if (options.assets !== undefined) {
        await options.assets.load();
        assetIndex = options.assets.snapshot.index;
      } else {
        assetIndex = await fetchAssetIndex();
      }
      if (disposed) {
        return;
      }
      const full = assetIndex?.assets.find((entry) => entry.id === asset.id);
      if (full === undefined) {
        loadError = tr("Could not load the entry for this file.");
        loading = false;
        render();
        return;
      }
      fields = assetToFormInput(full);
      aiSelection = {
        declared: fields.aiDeclared === true,
        parts: fields.ai ?? [],
      };
      currentFilename = full.filename;
      loading = false;
      render();
    } catch {
      if (disposed) {
        return;
      }
      loading = false;
      loadError = tr("Could not load the entry for this file.");
      render();
    }
  }

  function requestClose(): Promise<void> {
    if (disposed || bodyRoot === null) {
      return Promise.resolve();
    }
    if (sending) {
      return Promise.resolve();
    }
    if (!dirty) {
      onCancel();
      return Promise.resolve();
    }
    return confirmDialog(ctx, {
      title: tr("Discard the submission"),
      message: tr("If you leave, what you have filled in will be lost."),
      cancelLabel: tr("Keep editing"),
      confirmLabel: tr("Discard"),
    }).then((discard) => {
      if (discard && !disposed) {
        onCancel();
      }
    });
  }

  render();
  if (action === "edit") {
    void loadEdit();
  }

  return {
    dispose(): void {
      disposed = true;
      bodyRoot = null;
    },
    isDirty(): boolean {
      return dirty;
    },
    requestClose(proceed: () => void): boolean {
      if (sending) {
        return false;
      }
      if (!dirty) {
        proceed();
        return true;
      }
      void confirmDialog(ctx, {
        title: tr("Discard the submission"),
        message: tr("If you leave, what you have filled in will be lost."),
        cancelLabel: tr("Keep editing"),
        confirmLabel: tr("Discard"),
      }).then((discard) => {
        if (discard && !disposed) {
          proceed();
        }
      });
      return false;
    },
  };
}
