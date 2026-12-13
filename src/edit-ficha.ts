import { validateFicha } from "@la-base-de-sky/catalog-core";

import { apiRequest } from "./api.js";
import { confirmDialog } from "./confirm.js";
import { withPreservedScroll } from "./dialog.js";
import {
  fieldLabel,
  screenshotExtension,
  submissionPayload,
  typeOptionLabel,
} from "./ficha-payload.js";
import type { SubmissionInput, SubmissionType } from "./ficha-payload.js";
import { tr } from "./i18n.js";
import { managementAuth } from "./management-code.js";
import { fetchCatalog } from "./store.js";
import { ensureStyles } from "./styles.js";
import type { ModContext } from "./vendor/mod-api.js";

const MAX_SCREENSHOTS = 8;
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const SCREENSHOT_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp)$/i;
const GUIDE_URL = "https://recursos.labasedesky.es/ficha/";
const MY_URL = "https://recursos.labasedesky.es/mis-recursos/";

export interface EditFichaAuth {
  token: string | null;
  managementCode: string | null;
}

export interface EditFichaResource {
  id: string;
  type: SubmissionType;
}

interface CatalogScreenshot {
  path: string;
  url: string;
}

interface NewScreenshot {
  file: File;
  url: string;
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

function screenshotRejection(
  file: File,
  currentTotal: number,
): string | null {
  const typeOk =
    SCREENSHOT_TYPES.has(file.type) ||
    (file.type === "" && IMAGE_EXTENSION.test(file.name));
  if (!typeOk) {
    return tr('"{name}": only PNG, JPEG, GIF or WebP images are accepted.', {
      name: file.name,
    });
  }
  if (file.size > MAX_SCREENSHOT_BYTES) {
    return tr('"{name}": it is larger than 5 MB.', { name: file.name });
  }
  if (currentTotal >= MAX_SCREENSHOTS) {
    return tr('"{name}": it does not fit, at most 8 screenshots.', {
      name: file.name,
    });
  }
  return null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export interface EditFichaHandle {
  dispose(): void;
  isDirty(): boolean;
  /** Mirrors the other views: false while a discard confirmation is up. */
  requestClose(proceed: () => void): boolean;
}

/**
 * Mounts the "Edit entry" form for one of the user's resources inside
 * `host`, mirroring the web's Mis recursos editor: same fields, same
 * payload (`catalog` full ficha + `keep_screenshots` + new `screenshot`
 * files). Inline instead of a dialog: the editor has a single
 * custom-dialog slot, which the store dialog already occupies.
 */
export function mountEditFicha(
  ctx: ModContext,
  host: HTMLElement,
  options: {
    resource: EditFichaResource;
    auth: EditFichaAuth;
    onCancel(): void;
    onSaved(): void;
  },
): EditFichaHandle {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  const { resource, auth, onCancel, onSaved } = options;
  let disposed = false;
  let loading = true;
  let loadError: string | null = null;
  let sending = false;
  let sentIssueUrl: string | null = null;
  let dirty = false;
  let fichaType: SubmissionType = resource.type;
  let noCatalog = false;

  const fields = {
    name: "",
    description: "",
    instructions: "",
    tags: "",
    credits: "",
    license: "",
    website: "",
    url: "",
  };

  let current: CatalogScreenshot[] = [];
  const kept = new Set<string>();
  let added: NewScreenshot[] = [];
  let fieldErrors: Record<string, string> = {};
  let summaryMessages: string[] = [];

  function keptPaths(): string[] {
    if (fichaType === "external") {
      return current.map((item) => item.path);
    }
    return current
      .filter((item) => kept.has(item.path))
      .map((item) => item.path);
  }

  function readFields(): SubmissionInput {
    const read = (
      field: keyof typeof fields,
    ): string => {
      const element = bodyRoot?.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(`[data-field="${field}"]`);
      if (element !== undefined && element !== null) {
        fields[field] = element.value;
      }
      return fields[field];
    };
    return {
      type: fichaType,
      name: read("name"),
      description: read("description"),
      instructions: read("instructions"),
      tags: read("tags"),
      credits: read("credits"),
      license: read("license"),
      website: read("website"),
      url: read("url"),
    };
  }

  function markDirty(): void {
    dirty = true;
  }

  function textControl(
    owner: Document,
    id: string,
    field: keyof typeof fields,
    multiline = false,
    maxlength?: number,
  ): HTMLInputElement | HTMLTextAreaElement {
    const control = multiline
      ? textarea(owner, id, field, fields[field], maxlength)
      : input(owner, id, field, fields[field]);
    control.addEventListener("input", () => {
      fields[field] = control.value;
      markDirty();
      if (fieldErrors[field] !== undefined) {
        delete fieldErrors[field];
        paintErrors();
      }
      const counterId =
        field === "description"
          ? "edit-description-counter"
          : field === "instructions"
            ? "edit-instructions-counter"
            : null;
      if (counterId !== null) {
        const counter = bodyRoot?.querySelector<HTMLElement>(`#${counterId}`);
        if (counter !== null && counter !== undefined) {
          const limit = field === "description" ? 280 : 12000;
          counter.textContent = `${control.value.length}/${limit}`;
        }
      }
    });
    return control;
  }

  function describe(control: HTMLElement, ...ids: string[]): void {
    control.setAttribute("aria-describedby", ids.join(" "));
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
    const summary = bodyRoot.querySelector<HTMLElement>(".ms-edit-summary");
    if (summary !== null) {
      const items = Object.entries(fieldErrors).map(
        ([field, message]) => `${fieldLabel(field)}: ${message}`,
      );
      const all = [...items, ...summaryMessages];
      summary.textContent = all.join("\n");
      summary.hidden = all.length === 0;
    }
  }

  function applyServerError(
    error: string,
    serverFields: Record<string, string>,
  ): void {
    summaryMessages = [];
    for (const [field, message] of Object.entries(serverFields)) {
      if (field === "keep_screenshots") {
        fieldErrors["screenshots"] = message;
        continue;
      }
      if (field in fields || field === "screenshots" || field === "type") {
        fieldErrors[field] = message;
        continue;
      }
      summaryMessages.push(`${field}: ${message}`);
    }
    if (Object.keys(serverFields).length === 0) {
      summaryMessages.push(error);
    }
  }

  function createCurrentRow(
    owner: Document,
    item: CatalogScreenshot,
  ): HTMLLIElement {
    const entry = owner.createElement("li");
    entry.className = "ms-capture";
    const image = owner.createElement("img");
    image.src = item.url;
    image.alt = "";
    image.className = "ms-edit-thumb";
    const name = owner.createElement("span");
    name.textContent = item.path;
    const isKept = kept.has(item.path);
    const toggle = button(owner, tr("Remove"), "ms-btn ghost");
    toggle.setAttribute("aria-pressed", String(!isKept));
    if (!isKept) {
      entry.classList.add("is-removed");
    }
    toggle.addEventListener("click", () => {
      if (kept.has(item.path)) {
        kept.delete(item.path);
        entry.classList.add("is-removed");
        toggle.setAttribute("aria-pressed", "true");
      } else {
        kept.add(item.path);
        entry.classList.remove("is-removed");
        toggle.setAttribute("aria-pressed", "false");
      }
      markDirty();
    });
    entry.append(image, name, toggle);
    return entry;
  }

  function createAddedRow(owner: Document, item: NewScreenshot): HTMLLIElement {
    const entry = owner.createElement("li");
    entry.className = "ms-capture";
    const image = owner.createElement("img");
    image.src = item.url;
    image.alt = "";
    image.className = "ms-edit-thumb";
    const name = owner.createElement("span");
    name.textContent = item.file.name;
    const remove = button(owner, tr("Remove"), "ms-btn ghost");
    remove.addEventListener("click", () => {
      const index = added.indexOf(item);
      if (index >= 0) {
        added.splice(index, 1);
      }
      URL.revokeObjectURL(item.url);
      markDirty();
      entry.remove();
      bodyRoot
        ?.querySelector<HTMLElement>("#edit-screenshots")
        ?.focus({ preventScroll: true });
    });
    entry.append(image, name, remove);
    return entry;
  }

  function addFiles(files: File[]): void {
    const messages: string[] = [];
    const accepted: NewScreenshot[] = [];
    for (const file of files) {
      const rejection = screenshotRejection(
        file,
        keptPaths().length + added.length,
      );
      if (rejection !== null) {
        messages.push(rejection);
        continue;
      }
      const item = { file, url: URL.createObjectURL(file) };
      added.push(item);
      accepted.push(item);
    }
    if (messages.length > 0) {
      fieldErrors["screenshots"] = messages.join("\n");
    } else {
      delete fieldErrors["screenshots"];
    }
    const error = bodyRoot?.querySelector<HTMLElement>(
      '[data-error-for="screenshots"]',
    );
    if (error !== undefined && error !== null) {
      error.textContent = messages.join("\n");
      error.hidden = messages.length === 0;
    }
    markDirty();
    if (accepted.length > 0) {
      const list = bodyRoot?.querySelector<HTMLElement>("#edit-added-list");
      if (list !== undefined && list !== null) {
        for (const item of accepted) {
          list.append(createAddedRow(list.ownerDocument, item));
        }
      }
    }
  }

  function renderScreenshots(owner: Document, container: HTMLElement): void {
    if (fichaType === "external") {
      return;
    }
    const control = input(owner, "edit-screenshots", "screenshots", "");
    control.type = "file";
    control.accept = "image/png,image/jpeg,image/gif,image/webp";
    control.multiple = true;
    describe(control, "edit-screenshots-help", "edit-screenshots-error");
    control.addEventListener("change", () => {
      const files = Array.from(control.files ?? []);
      control.value = "";
      addFiles(files);
    });
    container.append(
      setting(
        owner,
        tr("Screenshots"),
        control,
        {
          id: "edit-screenshots-help",
          text: tr("Up to 8 images. The first one will be the cover."),
        },
        "screenshots",
      ),
    );

    const currentList = owner.createElement("ul");
    currentList.className = "ms-screenshots ms-edit-current";
    currentList.id = "edit-current-list";
    for (const item of current) {
      currentList.append(createCurrentRow(owner, item));
    }
    container.append(currentList);

    const addedList = owner.createElement("ul");
    addedList.className = "ms-screenshots ms-edit-new";
    addedList.id = "edit-added-list";
    for (const item of added) {
      addedList.append(createAddedRow(owner, item));
    }
    container.append(addedList);
  }

  let bodyRoot: HTMLElement | null = host;

  function renderContent(): void {
    if (bodyRoot === null) {
      return;
    }
    const owner = bodyRoot.ownerDocument;
    bodyRoot.replaceChildren();
    const root = owner.createElement("div");
    root.className = "ms-edit-ficha";
    bodyRoot.append(root);

    if (sentIssueUrl !== null) {
      root.append(
        paragraph(
          owner,
          tr("Entry submitted. The catalog will update in a few minutes."),
          "ms-notice",
        ),
      );
      const actions = owner.createElement("div");
      actions.className = "ms-actions";
      const view = button(owner, tr("View the request"));
      view.addEventListener("click", () => {
        void ctx.ui.openUrl(sentIssueUrl as string);
      });
      const close = button(owner, tr("Close"), "ms-btn primary");
      close.addEventListener("click", () => {
        onSaved();
      });
      actions.append(view, close);
      root.append(actions);
      return;
    }

    if (loading) {
      root.append(paragraph(owner, tr("Loading the entry…"), "ms-empty"));
      return;
    }
    if (loadError !== null) {
      const alert = paragraph(owner, loadError, "ms-notice danger");
      alert.setAttribute("role", "alert");
      root.append(alert);
      return;
    }

    const summary = paragraph(owner, "", "ms-error ms-edit-summary");
    summary.hidden = true;
    summary.setAttribute("role", "alert");
    root.append(summary);

    const typeLine = paragraph(
      owner,
      tr("Type: {type}", { type: typeOptionLabel(fichaType) }),
      "ms-help",
    );
    root.append(typeLine);

    const guide = owner.createElement("p");
    guide.className = "ms-help";
    const guideLink = owner.createElement("a");
    guideLink.href = GUIDE_URL;
    guideLink.target = "_blank";
    guideLink.rel = "noopener noreferrer";
    guideLink.textContent = tr(
      "Prefer editing catalog.yml by hand? See the guide",
    );
    guide.append(guideLink);
    root.append(guide);

    if (noCatalog) {
      root.append(
        paragraph(
          owner,
          tr("This resource has no entry yet: saving it will complete it."),
          "ms-notice",
        ),
      );
    }

    if (auth.token === null && auth.managementCode !== null) {
      const notice = paragraph(
        owner,
        tr(
          "You are using a management code. To save changes you may need the web verification.",
        ),
        "ms-help",
      );
      const webEdit = button(owner, tr("Edit on the web"));
      webEdit.addEventListener("click", () => {
        void ctx.ui.openUrl(
          `${MY_URL}?editar=${encodeURIComponent(resource.id)}`,
        );
      });
      root.append(notice, webEdit);
    }

    const form = owner.createElement("div");
    form.className = "ms-submit-form";

    const name = textControl(owner, "edit-name", "name");
    name.maxLength = 80;
    name.required = true;
    describe(name, "edit-name-error");
    form.append(setting(owner, tr("Name"), name, undefined, "name"));

    const description = textControl(
      owner,
      "edit-description",
      "description",
      true,
      280,
    );
    description.required = true;
    describe(description, "edit-description-counter", "edit-description-error");
    const descriptionCounter = paragraph(
      owner,
      `${description.value.length}/280`,
      "ms-help",
    );
    descriptionCounter.id = "edit-description-counter";
    form.append(
      setting(owner, tr("Description"), description, undefined, "description"),
      descriptionCounter,
    );

    const instructions = textControl(
      owner,
      "edit-instructions",
      "instructions",
      true,
      12000,
    );
    describe(
      instructions,
      "edit-instructions-counter",
      "edit-instructions-help",
      "edit-instructions-error",
    );
    const instructionsCounter = paragraph(
      owner,
      `${instructions.value.length}/12000`,
      "ms-help",
    );
    instructionsCounter.id = "edit-instructions-counter";
    form.append(
      setting(owner, tr("Instructions"), instructions, {
        id: "edit-instructions-help",
        text: tr("Optional Markdown. You can insert the screenshots you upload."),
      }, "instructions"),
      instructionsCounter,
    );

    const tags = textControl(owner, "edit-tags", "tags");
    describe(tags, "edit-tags-help", "edit-tags-error");
    form.append(
      setting(owner, tr("Tags"), tags, {
        id: "edit-tags-help",
        text: tr("Separated by commas, for example: combat, interface"),
      }, "tags"),
    );

    const media = fichaType === "graphics" || fichaType === "audio";
    const credits = textControl(owner, "edit-credits", "credits", true);
    if (media) {
      credits.setAttribute("aria-required", "true");
    }
    describe(credits, "edit-credits-help", "edit-credits-error");
    form.append(
      setting(
        owner,
        media ? tr("Credits (required)") : tr("Credits"),
        credits,
        {
          id: "edit-credits-help",
          text: tr("One person or group per line"),
        },
        "credits",
      ),
    );

    const license = textControl(owner, "edit-license", "license");
    license.setAttribute("list", "edit-license-options");
    if (media) {
      license.setAttribute("aria-required", "true");
    }
    describe(license, "edit-license-error");
    const licenseField = setting(
      owner,
      media ? tr("License (required)") : tr("License"),
      license,
      undefined,
      "license",
    );
    const options = owner.createElement("datalist");
    options.id = "edit-license-options";
    for (const value of [
      tr("Free use with credits"),
      tr("Free use without credits"),
      tr("CC BY 4.0"),
      tr("Non-commercial use only, with credits"),
    ]) {
      const option = owner.createElement("option");
      option.value = value;
      options.append(option);
    }
    licenseField.append(options);
    form.append(licenseField);

    const website = textControl(owner, "edit-website", "website");
    if (website instanceof HTMLInputElement) {
      website.type = "url";
    }
    describe(website, "edit-website-error");
    form.append(setting(owner, tr("Website"), website, undefined, "website"));

    if (fichaType === "external") {
      const url = textControl(owner, "edit-url", "url");
      if (url instanceof HTMLInputElement) {
        url.type = "url";
      }
      url.required = true;
      describe(url, "edit-url-error");
      form.append(setting(owner, tr("Tool URL"), url, undefined, "url"));
    }

    const captures = owner.createElement("div");
    captures.className = "ms-submit-section";
    const capturesTitle = owner.createElement("h3");
    capturesTitle.textContent = tr("Screenshots");
    captures.append(capturesTitle);
    renderScreenshots(owner, captures);
    form.append(captures);

    const actions = owner.createElement("div");
    actions.className = "ms-actions";
    const cancel = button(owner, tr("Cancel"));
    cancel.disabled = sending;
    cancel.addEventListener("click", () => {
      void requestClose();
    });
    const saveButton = button(
      owner,
      sending ? tr("Sending…") : tr("Save entry"),
      "ms-btn primary",
    );
    saveButton.disabled = sending;
    saveButton.addEventListener("click", () => {
      void save();
    });
    actions.append(cancel, saveButton);
    form.append(actions);

    root.append(form);
    paintErrors();
    if (sending) {
      for (const control of form.querySelectorAll(
        "input, textarea, button",
      ) as NodeListOf<HTMLInputElement>) {
        control.disabled = true;
      }
      saveButton.textContent = tr("Sending…");
      saveButton.disabled = true;
    }
  }

  function render(): void {
    if (disposed || bodyRoot === null) {
      return;
    }
    withPreservedScroll(bodyRoot, renderContent);
  }

  function closeDialog(): void {
    onCancel();
  }

  async function requestClose(): Promise<void> {
    if (sending) {
      return;
    }
    if (!dirty) {
      closeDialog();
      return;
    }
    if (
      await confirmDialog(ctx, {
        title: tr("Discard the submission"),
        message: tr("If you leave, what you have filled in will be lost."),
        cancelLabel: tr("Keep editing"),
        confirmLabel: tr("Discard"),
      })
    ) {
      closeDialog();
    }
  }

  async function save(): Promise<void> {
    if (sending) {
      return;
    }
    const input = readFields();
    fieldErrors = validateEdit(input);
    summaryMessages = [];
    if (Object.keys(fieldErrors).length > 0) {
      render();
      return;
    }

    const kept = keptPaths();
    const placeholders =
      fichaType === "external"
        ? kept
        : [
            ...kept,
            ...added.map(
              (item, index) =>
                `docs/capturas/${kept.length + index + 1}.${screenshotExtension(item.file)}`,
            ),
          ];
    const payload = submissionPayload(input);
    const ficha = { schema: 1, ...payload, screenshots: placeholders };

    const data = new FormData();
    data.set("catalog", JSON.stringify(ficha));
    data.set("keep_screenshots", JSON.stringify(kept));
    if (fichaType !== "external") {
      for (const item of added) {
        data.append("screenshot", item.file, item.file.name);
      }
    }

    sending = true;
    render();
    const result = await apiRequest<{ issue_url?: string }>(
      `/my/resources/${encodeURIComponent(resource.id)}/catalog`,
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
    sentIssueUrl =
      typeof result.data.issue_url === "string" ? result.data.issue_url : "";
    dirty = false;
    render();
  }

  function validateEdit(input: SubmissionInput): Record<string, string> {
    const payload = submissionPayload(input);
    const kept = keptPaths();
    const validationFicha: Record<string, unknown> = {
      schema: 1,
      ...payload,
      screenshots:
        fichaType === "external"
          ? kept
          : [
              ...kept,
              ...added.map(
                (item, index) =>
                  `docs/capturas/${kept.length + index + 1}.${screenshotExtension(item.file)}`,
              ),
            ],
    };
    delete validationFicha["instructions"];
    const errors = validateFicha(validationFicha);
    if (input.instructions.trim().length > 12000) {
      errors["instructions"] = tr(
        "Instructions are too long (at most 12,000 characters).",
      );
    }
    if (fichaType === "external") {
      if (errors["url"] === undefined) {
        if (input.url.trim() === "") {
          errors["url"] = tr("Write the tool URL.");
        } else if (!input.url.trim().startsWith("https://")) {
          errors["url"] = tr("The tool URL must start with https://.");
        }
      }
      if (kept.length === 0) {
        errors["screenshots"] = tr(
          "Keep at least one screenshot: the first one will be the cover.",
        );
      }
    } else if (kept.length + added.length === 0) {
      errors["screenshots"] = tr(
        "Keep or upload at least one screenshot: the first one will be the cover.",
      );
    }
    return errors;
  }

  function prefill(ficha: Record<string, unknown> | null): void {
    fields.name = asString(ficha?.["name"]);
    fields.description = asString(ficha?.["description"]);
    fields.tags = asStringArray(ficha?.["tags"]).join(", ");
    fields.credits = asStringArray(ficha?.["credits"]).join("\n");
    fields.license = asString(ficha?.["license"]);
    fields.website = asString(ficha?.["website"]);
    fields.url = asString(ficha?.["url"]);
    fields.instructions = asString(ficha?.["instructions"]);
    const type = ficha?.["type"];
    if (
      type === "plugin" ||
      type === "graphics" ||
      type === "audio" ||
      type === "external"
    ) {
      fichaType = type;
    }
  }

  async function load(): Promise<void> {
    const result = await apiRequest<{
      catalog: Record<string, unknown> | null;
      screenshots: CatalogScreenshot[];
    }>(`/my/resources/${encodeURIComponent(resource.id)}/catalog`, {
      ...managementAuth(auth.token, auth.managementCode),
    });
    if (disposed) {
      return;
    }
    if (!result.ok) {
      loading = false;
      loadError = result.error;
      render();
      return;
    }
    current = Array.isArray(result.data.screenshots)
      ? result.data.screenshots
      : [];
    kept.clear();
    for (const item of current) {
      kept.add(item.path);
    }
    if (result.data.catalog === null) {
      noCatalog = true;
      try {
        const index = await fetchCatalog();
        const found = index.resources.find(
          (item) => item.id === resource.id,
        );
        if (found !== undefined) {
          prefill(found as unknown as Record<string, unknown>);
        } else {
          prefill(null);
        }
      } catch {
        prefill(null);
      }
    } else {
      prefill(result.data.catalog);
    }
    loading = false;
    if (disposed) {
      return;
    }
    render();
  }

  render();
  void load();

  return {
    dispose(): void {
      disposed = true;
      for (const item of added) {
        URL.revokeObjectURL(item.url);
      }
      added = [];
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
