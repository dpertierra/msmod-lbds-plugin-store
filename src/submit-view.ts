import {
  buildZip,
  checkZip,
  compareVersions,
  listPluginFolders,
  MAX_ZIP_BYTES,
  parseCredits,
  parseTags,
  validateFicha,
} from "@la-base-de-sky/catalog-core";
import type {
  FichaType,
  PluginFolder,
} from "@la-base-de-sky/catalog-core";
import { TAG_PATTERN } from "@la-base-de-sky/catalog-schema";

import { accountLabel, startLogin } from "./account.js";
import type {
  AccountIdentity,
  LoginHandle,
  LoginMode,
  LoginState,
} from "./account.js";
import { apiRequest } from "./api.js";
import { tr } from "./i18n.js";
import {
  extractImageSources,
  normalizeImageSource,
  renderMarkdownPreview,
} from "./instructions-preview.js";
import { createManagementCodeStore, managementAuth } from "./management-code.js";
import type { ManagementCodeStore } from "./management-code.js";
import { toProjectPath } from "./project-paths.js";
import type { SessionStore } from "./session-store.js";
import type { Store } from "./store.js";
import { withPreservedScroll } from "./dialog.js";
import {
  fieldLabel,
  screenshotExtension,
  submissionPayload,
  typeOptionLabel,
} from "./ficha-payload.js";
import type { SubmissionInput, SubmissionType } from "./ficha-payload.js";
import { ensureStyles } from "./styles.js";
import { createTypeIcon } from "./type-icon.js";
import {
  isSubmitDraftEmpty,
  parseSubmitDraft,
  SUBMIT_DRAFT_KEY,
} from "./submit-draft.js";
import type { SubmitDraft } from "./submit-draft.js";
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

type Mode = "new" | "version";
type ZipSource = "project" | "file";

interface MyResource {
  id: string;
  name: string;
  type: FichaType;
  tag: string | null;
}

interface MyResourceResponse {
  id: string;
  name: string;
  type: FichaType | "external";
  tag: string | null;
}

interface MyResponse {
  user: AccountIdentity | null;
  discord: AccountIdentity | null;
  resources: MyResourceResponse[];
}

interface ScreenshotItem {
  file: File;
  url: string;
}

interface SuccessView {
  issueUrl: string | null;
  version: boolean;
  code: string | null;
}

export interface SubmitView {
  dispose(): void;
  relocalize(): void;
  requestClose(proceed: () => void): boolean;
}

export interface SubmitViewOptions {
  /** Opens straight into "una versión nueva" with this resource selected. */
  initialVersionFor?: string;
  /** Tells the view the session expired before it was mounted. */
  sessionExpired?: boolean;
  /** Store for the anonymous-submission management code. */
  managementCodes?: ManagementCodeStore;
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

function actionRow(
  doc: Document,
  ...buttons: HTMLButtonElement[]
): HTMLDivElement {
  const row = doc.createElement("div");
  row.className = "ms-actions";
  row.append(...buttons);
  return row;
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

function select(
  doc: Document,
  id: string,
  field: string,
  options: ReadonlyArray<{ value: string; label: string }>,
): HTMLSelectElement {
  const element = doc.createElement("select");
  element.id = id;
  element.dataset["field"] = field;
  for (const option of options) {
    const entry = doc.createElement("option");
    entry.value = option.value;
    entry.textContent = option.label;
    element.append(entry);
  }
  return element;
}

function section(
  doc: Document,
  title: string,
  className = "ms-submit-section",
): HTMLElement {
  const element = doc.createElement("section");
  element.className = className;
  const heading = doc.createElement("h3");
  heading.textContent = title;
  element.append(heading);
  return element;
}

function screenshotRejection(file: File): string | null {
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
  return null;
}

function stripTag(tag: string): string {
  return tag.replace(/^v/i, "");
}

function slugName(name: string): string {
  const slug = name.trim().toLowerCase().replace(/\s+/g, "-");
  return slug === "" ? "recurso" : slug;
}

export function mountSubmitView(
  ctx: ModContext,
  store: Store,
  sessions: SessionStore,
  host: HTMLElement,
  options: SubmitViewOptions = {},
): SubmitView {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  const codes =
    options.managementCodes ?? createManagementCodeStore(ctx);
  void codes.load();

  let ticket: string | null = null;
  let authExpired = options.sessionExpired === true;
  let authMessage: string | null = null;
  let pendingVersionFor: string | null = options.initialVersionFor ?? null;
  let loginView: LoginState | null = null;
  let loginMode: LoginMode = "account";
  let login: LoginHandle | null = null;

  let mode: Mode = "new";
  let source: ZipSource | null = null;
  let type: SubmissionType = "plugin";
  let version = "1.0";
  let resourceId = "";
  let pluginFolderDir = "";
  let pluginFolders: PluginFolder[] | null = null;
  let myResources: MyResource[] | null = null;
  let myError: string | null = null;

  const fields = {
    name: "",
    description: "",
    tags: "",
    credits: "",
    license: "",
    website: "",
    url: "",
    instructions: "",
  };

  let includes: string[] = [];
  let zipFile: File | null = null;
  let zipBytes: Uint8Array | null = null;
  let screenshots: ScreenshotItem[] = [];

  let dirty = false;
  let sending = false;
  let sent = false;
  let success: SuccessView | null = null;
  let confirming = false;
  let pendingProceed: (() => void) | null = null;
  let disposed = false;
  let copyTimer: ReturnType<typeof setTimeout> | null = null;
  let draftTimer: ReturnType<typeof setTimeout> | null = null;
  let draftLoadStarted = false;
  let draftRestored = false;
  let defaultCredits: string | null = null;

  let fieldErrors: Record<string, string> = {};
  let summaryMessages: string[] = [];
  let zipErrors: string[] = [];
  let zipWarnings: string[] = [];
  let zipNotice: string | null = null;

  let renderedRoot: HTMLElement | null = null;

  function gameRoot(): string | null {
    return store.snapshot.gameRoot;
  }

  function currentSource(): ZipSource {
    if (source !== null) {
      return source;
    }
    return gameRoot() === null ? "file" : "project";
  }

  function clearZipResult(): void {
    zipErrors = [];
    zipWarnings = [];
    zipNotice = null;
    zipBytes = null;
  }

  function cancelDraftTimer(): void {
    if (draftTimer !== null) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
  }

  function currentDraft(): SubmitDraft {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      type,
      mediaVersion: version,
      fields: { ...fields },
    };
  }

  function writeDraft(): void {
    if (disposed || sent || success !== null) {
      return;
    }
    if (ticket === null && sessions.current() === null) {
      return;
    }
    const draft = currentDraft();
    if (isSubmitDraftEmpty(draft)) {
      void ctx.storage.delete(SUBMIT_DRAFT_KEY).catch(() => {});
      return;
    }
    void ctx.storage.set(SUBMIT_DRAFT_KEY, draft).catch(() => {});
  }

  function scheduleDraftSave(): void {
    if (disposed || sent || success !== null || mode !== "new") {
      return;
    }
    cancelDraftTimer();
    draftTimer = setTimeout(() => {
      draftTimer = null;
      writeDraft();
    }, 400);
  }

  function flushDraft(): void {
    if (draftTimer === null) {
      return;
    }
    cancelDraftTimer();
    writeDraft();
  }

  function draftFieldsEmpty(): boolean {
    for (const value of Object.values(fields)) {
      if (value !== "") {
        return false;
      }
    }
    return type === "plugin" && version === "1.0";
  }

  function accountDefaultCredit(): string | null {
    const session = sessions.current();
    if (session === null) {
      return null;
    }
    const name = session.account.user?.username ?? session.account.discord?.name ?? "";
    return name === "" ? null : name;
  }

  function applyDefaultCredits(): boolean {
    if (fields.credits.trim() !== "") {
      return false;
    }
    const name = accountDefaultCredit();
    if (name === null) {
      return false;
    }
    fields.credits = name;
    defaultCredits = name;
    return true;
  }

  function maybeLoadDraft(): void {
    if (draftLoadStarted || disposed) {
      return;
    }
    draftLoadStarted = true;
    void (async () => {
      let stored: unknown;
      try {
        stored = await ctx.storage.get<unknown>(SUBMIT_DRAFT_KEY);
      } catch {
        stored = null;
      }
      if (disposed) {
        return;
      }
      const draft = parseSubmitDraft(stored);
      if (
        draft !== null &&
        mode === "new" &&
        success === null &&
        draftFieldsEmpty()
      ) {
        fields.name = draft.fields.name;
        fields.description = draft.fields.description;
        fields.tags = draft.fields.tags;
        fields.credits = draft.fields.credits;
        fields.license = draft.fields.license;
        fields.website = draft.fields.website;
        fields.url = draft.fields.url;
        fields.instructions = draft.fields.instructions;
        type = draft.type;
        version = draft.mediaVersion;
        draftRestored = true;
        applyDefaultCredits();
        render();
        return;
      }
      if (
        applyDefaultCredits() &&
        mode === "new" &&
        success === null
      ) {
        render();
      }
    })();
  }

  function discardDraft(): void {
    cancelDraftTimer();
    draftRestored = false;
    resetForm();
    void ctx.storage.delete(SUBMIT_DRAFT_KEY).catch(() => {});
    render();
  }

  function resetForm(): void {
    cancelDraftTimer();
    draftRestored = false;
    fields.name = "";
    fields.description = "";
    fields.tags = "";
    fields.credits = "";
    fields.license = "";
    fields.website = "";
    fields.url = "";
    fields.instructions = "";
    defaultCredits = null;
    applyDefaultCredits();
    type = "plugin";
    version = "1.0";
    resourceId = "";
    includes = [];
    zipFile = null;
    pluginFolderDir = "";
    for (const item of screenshots) {
      URL.revokeObjectURL(item.url);
    }
    screenshots = [];
    fieldErrors = {};
    summaryMessages = [];
    clearZipResult();
    sent = false;
    dirty = false;
    success = null;
  }

  async function handleUnauthorized(): Promise<void> {
    login?.cancel();
    login = null;
    loginView = null;
    authExpired = true;
    authMessage = null;
    mode = "new";
    myResources = null;
    success = null;
    sent = false;
    dirty = false;
    await sessions.clear();
    render();
  }

  function beginLogin(requestedMode: LoginMode): void {
    loginMode = requestedMode;
    login?.cancel();
    authExpired = false;
    authMessage = null;
    loginView = null;
    ticket = null;
    login = startLogin(
      ctx,
      (state) => {
        if (disposed) {
          return;
        }
        if (state.state === "ticket") {
          resetForm();
          ticket = state.ticket;
          login = null;
          loginView = null;
          authExpired = false;
          authMessage = null;
          mode = "new";
          render();
          return;
        }
        if (state.state === "done") {
          ticket = null;
          login = null;
          loginView = null;
          authExpired = false;
          authMessage = null;
          void sessions.set(state.session);
          render();
          return;
        }
        if (state.state !== "waiting") {
          login = null;
        }
        loginView = state;
        render();
      },
      requestedMode,
    );
    render();
  }

  function cancelLogin(): void {
    login?.cancel();
    login = null;
    loginView = null;
    render();
  }

  async function loadPluginFolders(): Promise<void> {
    if (gameRoot() === null) {
      pluginFolders = [];
      if (!disposed) {
        render();
      }
      return;
    }
    try {
      const folders = await listPluginFolders(store.fs);
      if (disposed) {
        return;
      }
      pluginFolders = folders;
    } catch {
      if (disposed) {
        return;
      }
      pluginFolders = [];
    }
    render();
  }

  async function loadMyResources(initialId: string | null = null): Promise<void> {
    const token = sessions.current()?.token ?? null;
    const code = token === null ? codes.current() : null;
    if (token === null && code === null) {
      return;
    }
    myResources = null;
    myError = null;
    render();

    const result = await apiRequest<MyResponse>("/my", {
      ...managementAuth(token, code),
    });
    if (disposed || (token !== null && sessions.current()?.token !== token)) {
      return;
    }
    if (!result.ok) {
      if (result.status === 401) {
        await handleUnauthorized();
        return;
      }
      myError = result.error;
      myResources = [];
      render();
      return;
    }

    myResources = result.data.resources.filter(
      (resource): resource is MyResource => resource.type !== "external",
    );
    if (initialId !== null) {
      if (myResources.some((resource) => resource.id === initialId)) {
        resourceId = initialId;
      } else {
        resourceId = "";
        mode = "new";
      }
    } else if (!myResources.some((resource) => resource.id === resourceId)) {
      resourceId = "";
    }
    render();
  }

  function startInitialVersion(): void {
    if (
      pendingVersionFor === null ||
      (sessions.current() === null && codes.current() === null)
    ) {
      return;
    }
    const target = pendingVersionFor;
    pendingVersionFor = null;
    mode = "version";
    myResources = null;
    myError = null;
    clearZipResult();
    fieldErrors = {};
    summaryMessages = [];
    void loadMyResources(target);
  }

  function currentResource(): MyResource | null {
    if (myResources === null) {
      return null;
    }
    return (
      myResources.find((resource) => resource.id === resourceId) ?? null
    );
  }

  function readFields(): SubmissionInput {
    const read = (field: keyof typeof fields): string => {
      const element = renderedRoot?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[data-field="${field}"]`,
      );
      if (element !== undefined && element !== null) {
        fields[field] = element.value;
      }
      return fields[field];
    };

    const selectedType = renderedRoot?.querySelector<HTMLInputElement>(
      'input[data-field="type"]:checked',
    );
    if (selectedType !== undefined && selectedType !== null) {
      const value = selectedType.value;
      type =
        value === "graphics" ||
        value === "audio" ||
        value === "external"
          ? value
          : "plugin";
    }

    const versionInput = renderedRoot?.querySelector<HTMLInputElement>(
      '[data-field="version"]',
    );
    if (versionInput !== undefined && versionInput !== null) {
      version = versionInput.value;
    }

    return {
      type,
      name: read("name"),
      description: read("description"),
      tags: read("tags"),
      credits: read("credits"),
      license: read("license"),
      website: read("website"),
      url: read("url"),
      instructions: read("instructions"),
    };
  }

  function textControl(
    doc: Document,
    id: string,
    field: keyof typeof fields,
    multiline = false,
    maxlength?: number,
  ): HTMLInputElement | HTMLTextAreaElement {
    const control = multiline
      ? textarea(doc, id, field, fields[field], maxlength)
      : input(doc, id, field, fields[field]);
    control.addEventListener("input", () => {
      fields[field] = control.value;
      if (field === "credits" && control.value !== defaultCredits) {
        defaultCredits = null;
      }
      dirty = true;
      scheduleDraftSave();
      refreshPreview();
      const counterId =
        field === "description"
          ? "ms-description-counter"
          : field === "instructions"
            ? "ms-instructions-counter"
            : null;
      if (counterId !== null) {
        const counter = renderedRoot?.querySelector<HTMLElement>(
          `#${counterId}`,
        );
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

  function zones(
    doc: Document,
    options: ReadonlyArray<{ value: ZipSource; label: string }>,
  ): HTMLElement {
    const group = doc.createElement("fieldset");
    group.className = "ms-origin";
    const legend = doc.createElement("legend");
    legend.textContent = tr("ZIP");
    group.append(legend);

    const selected = currentSource();
    for (const option of options) {
      const label = doc.createElement("label");
      label.className = "ms-radio";
      const radio = doc.createElement("input");
      radio.type = "radio";
      radio.name = "ms-zip-source";
      radio.value = option.value;
      radio.checked = selected === option.value;
      if (option.value === "project" && gameRoot() === null) {
        radio.disabled = true;
      }
      radio.addEventListener("change", () => {
        source = option.value;
        dirty = true;
        clearZipResult();
        render();
      });
      const text = doc.createElement("span");
      text.textContent = option.label;
      label.append(radio, text);
      group.append(label);
    }

    if (gameRoot() === null) {
      group.append(
        paragraph(
          doc,
          tr("Open a project to build the ZIP from it."),
          "ms-help",
        ),
      );
    }
    group.dataset["field"] = "zip";
    group.setAttribute("aria-describedby", "ms-zip-error");
    return group;
  }

  function syncIncludesHint(): void {
    const hint = renderedRoot?.querySelector<HTMLElement>("#ms-includes-empty");
    if (hint !== undefined && hint !== null) {
      hint.hidden = includes.length > 0;
    }
  }

  function createPathRow(doc: Document, path: string): HTMLLIElement {
    const item = doc.createElement("li");
    item.className = "ms-path";
    const name = doc.createElement("span");
    name.textContent = path;
    const remove = button(doc, tr("Remove"), "ms-btn ghost");
    remove.setAttribute("aria-label", tr("Remove {path}", { path }));
    remove.addEventListener("click", () => {
      includes = includes.filter((entry) => entry !== path);
      if (path === pluginFolderDir) {
        pluginFolderDir = "";
        const picker =
          renderedRoot?.querySelector<HTMLSelectElement>("#ms-plugin-folder");
        if (picker !== undefined && picker !== null) {
          picker.value = "";
        }
      }
      dirty = true;
      item.remove();
      syncIncludesHint();
      renderedRoot
        ?.querySelector<HTMLElement>("#ms-plugin-folder")
        ?.focus({ preventScroll: true });
    });
    item.append(name, remove);
    return item;
  }

  function appendPathRow(path: string): void {
    const list = renderedRoot?.querySelector<HTMLElement>("#ms-includes-list");
    if (list === undefined || list === null) {
      return;
    }
    list.append(createPathRow(list.ownerDocument, path));
    syncIncludesHint();
  }

  function renderProjectZip(
    doc: Document,
    container: HTMLElement,
    resource: MyResource | null,
  ): void {
    if (type === "plugin") {
      const options: Array<{ value: string; label: string }> = [
        { value: "", label: tr("Choose a folder") },
      ];
      if (pluginFolders === null) {
        options.push({ value: "", label: tr("Loading folders…") });
      } else {
        for (const folder of pluginFolders) {
          options.push({
            value: folder.dir,
            label: tr("{name} · version {version}", {
              name: folder.name,
              version: folder.version,
            }),
          });
        }
      }
      const picker = select(doc, "ms-plugin-folder", "pluginFolder", options);
      picker.value = pluginFolderDir;
      picker.addEventListener("change", () => {
        pluginFolderDir = picker.value;
        dirty = true;
        let added = false;
        if (pluginFolderDir !== "" && !includes.includes(pluginFolderDir)) {
          includes.push(pluginFolderDir);
          added = true;
        }
        const folder = pluginFolders?.find(
          (entry) => entry.dir === pluginFolderDir,
        );
        if (folder !== undefined && mode === "new") {
          if (fields.name.trim() === "") {
            fields.name = folder.name;
            const nameInput =
              renderedRoot?.querySelector<HTMLInputElement>("#ms-name");
            if (nameInput !== undefined && nameInput !== null) {
              nameInput.value = fields.name;
            }
          }
          if (
            folder.credits.length > 0 &&
            (fields.credits.trim() === "" || fields.credits === defaultCredits)
          ) {
            fields.credits = folder.credits.join("\n");
            defaultCredits = null;
            const creditsInput =
              renderedRoot?.querySelector<HTMLTextAreaElement>("#ms-credits");
            if (creditsInput !== undefined && creditsInput !== null) {
              creditsInput.value = fields.credits;
            }
          }
          scheduleDraftSave();
        }
        if (added) {
          appendPathRow(pluginFolderDir);
        }
      });
      container.append(setting(doc, tr("Plugin folder"), picker));
    }

    const picker = ctx.ui.showFilePicker;
    if (picker !== undefined) {
      const addFiles = button(doc, tr("Add files…"));
      addFiles.id = "ms-add-files";
      addFiles.addEventListener("click", () => {
        void (async () => {
          const chosen = await picker({ multiple: true });
          if (chosen === null) {
            return;
          }
          addPaths(chosen);
        })();
      });
      const addFolder = button(doc, tr("Add folder…"));
      addFolder.addEventListener("click", () => {
        void (async () => {
          const chosen = await picker({ directory: true });
          if (chosen === null) {
            return;
          }
          addPaths(chosen);
        })();
      });
      container.append(actionRow(doc, addFiles, addFolder));
    }

    const list = doc.createElement("ul");
    list.className = "ms-paths";
    list.id = "ms-includes-list";
    for (const path of includes) {
      list.append(createPathRow(doc, path));
    }
    container.append(list);
    if (resource === null || mode === "new") {
      const hint = paragraph(
        doc,
        tr("Add at least one folder or file."),
        "ms-help",
      );
      hint.id = "ms-includes-empty";
      hint.hidden = includes.length > 0;
      container.append(hint);
    }
  }

  function addPaths(paths: string[]): void {
    const root = gameRoot();
    if (root === null) {
      return;
    }
    zipNotice = null;
    const rejected: string[] = [];
    for (const absolute of paths) {
      const relative = toProjectPath(root, absolute);
      if (relative === null) {
        rejected.push(
          tr("{path} is not inside the project.", { path: absolute }),
        );
        continue;
      }
      if (!includes.includes(relative)) {
        includes.push(relative);
        appendPathRow(relative);
      }
    }
    if (rejected.length > 0) {
      zipNotice = rejected.join("\n");
    }
    const notice = renderedRoot?.querySelector<HTMLElement>("#ms-zip-notice");
    if (notice !== undefined && notice !== null) {
      notice.textContent = zipNotice ?? "";
      notice.hidden = zipNotice === null || zipNotice === "";
    }
    dirty = true;
    renderedRoot
      ?.querySelector<HTMLElement>("#ms-add-files")
      ?.focus({ preventScroll: true });
  }

  function renderZipArea(
    doc: Document,
    container: HTMLElement,
    resource: MyResource | null,
  ): void {
    container.append(
      zones(doc, [
        { value: "project", label: tr("From the project") },
        { value: "file", label: tr("Choose a ZIP") },
      ]),
    );

    if (currentSource() === "project") {
      renderProjectZip(doc, container, resource);
    } else {
      const file = input(doc, "ms-zip-file", "zip", "");
      file.type = "file";
      file.accept = ".zip,application/zip";
      describe(file, "ms-zip-error");
      file.addEventListener("change", () => {
        zipFile = file.files?.[0] ?? null;
        zipBytes = null;
        dirty = true;
        clearZipResult();
        render();
      });
      container.append(setting(doc, tr("ZIP"), file));
      if (zipFile !== null) {
        container.append(paragraph(doc, zipFile.name, "ms-help"));
      }
    }

    const error = paragraph(doc, "", "ms-error");
    error.id = "ms-zip-error";
    error.hidden = true;
    error.dataset["errorFor"] = "zip";
    container.append(error);

    const notice = paragraph(doc, zipNotice ?? "", "ms-error");
    notice.id = "ms-zip-notice";
    notice.hidden = zipNotice === null || zipNotice === "";
    container.append(notice);

    if (zipErrors.length > 0) {
      const list = doc.createElement("ul");
      list.className = "ms-zip-errors";
      for (const message of zipErrors) {
        const item = doc.createElement("li");
        item.textContent = message;
        list.append(item);
      }
      container.append(list);
    }

    if (zipWarnings.length > 0) {
      container.append(paragraph(doc, tr("Warnings:"), "ms-help"));
      const list = doc.createElement("ul");
      list.className = "ms-zip-warnings";
      for (const message of zipWarnings) {
        const item = doc.createElement("li");
        item.textContent = message;
        list.append(item);
      }
      container.append(list);
    }
  }

  function renderVersionField(doc: Document, container: HTMLElement): void {
    if (type === "plugin") {
      return;
    }
    const control = input(doc, "ms-version", "version", version);
    control.inputMode = "decimal";
    describe(control, "ms-version-error");
    const change = (): void => {
      version = control.value;
      dirty = true;
      scheduleDraftSave();
      refreshPreview();
    };
    control.addEventListener("input", change);
    container.append(
      setting(doc, tr("Version"), control, undefined, "version"),
    );
  }

  function createScreenshotRow(
    doc: Document,
    item: ScreenshotItem,
  ): HTMLLIElement {
    const entry = doc.createElement("li");
    entry.className = "ms-capture";
    const name = doc.createElement("span");
    name.textContent = item.file.name;
    const remove = button(doc, tr("Remove"), "ms-btn ghost");
    remove.setAttribute(
      "aria-label",
      tr("Remove screenshot {number}", {
        number: screenshots.indexOf(item) + 1,
      }),
    );
    remove.addEventListener("click", () => {
      const index = screenshots.indexOf(item);
      if (index >= 0) {
        screenshots.splice(index, 1);
      }
      URL.revokeObjectURL(item.url);
      dirty = true;
      entry.remove();
      refreshInsertRow();
      refreshPreview();
      renderedRoot
        ?.querySelector<HTMLElement>("#ms-screenshots")
        ?.focus({ preventScroll: true });
    });
    entry.append(name, remove);
    return entry;
  }

  function paintScreenshotsError(messages: string[]): void {
    if (messages.length > 0) {
      fieldErrors["screenshots"] = messages.join("\n");
    } else {
      delete fieldErrors["screenshots"];
    }
    const error = renderedRoot?.querySelector<HTMLElement>(
      '[data-error-for="screenshots"]',
    );
    if (error !== undefined && error !== null) {
      error.textContent = messages.join("\n");
      error.hidden = messages.length === 0;
    }
    const control = renderedRoot?.querySelector<HTMLElement>("#ms-screenshots");
    if (control !== undefined && control !== null) {
      if (messages.length > 0) {
        control.setAttribute("aria-invalid", "true");
      } else {
        control.removeAttribute("aria-invalid");
      }
    }
  }

  function addScreenshotFiles(files: File[]): ScreenshotItem[] {
    const messages: string[] = [];
    const accepted: ScreenshotItem[] = [];
    for (const file of files) {
      const rejection = screenshotRejection(file);
      if (rejection !== null) {
        messages.push(rejection);
        continue;
      }
      if (screenshots.length >= MAX_SCREENSHOTS) {
        messages.push(
          tr('"{name}": it does not fit, at most 8 screenshots.', {
            name: file.name,
          }),
        );
        continue;
      }
      const item = { file, url: URL.createObjectURL(file) };
      screenshots.push(item);
      accepted.push(item);
    }
    dirty = true;
    paintScreenshotsError(messages);
    if (accepted.length > 0) {
      const list = renderedRoot?.querySelector<HTMLElement>(
        "#ms-screenshots-list",
      );
      if (list !== undefined && list !== null) {
        for (const item of accepted) {
          list.append(createScreenshotRow(list.ownerDocument, item));
        }
      }
      refreshInsertRow();
      refreshPreview();
    }
    return accepted;
  }

  function addScreenshots(files: File[]): void {
    addScreenshotFiles(files);
  }

  function screenshotMarkdown(index: number, file: File): string {
    return `![${tr("Screenshot")} ${index + 1}](docs/capturas/${index + 1}.${screenshotExtension(file)})`;
  }

  function insertIntoInstructions(
    area: HTMLTextAreaElement,
    markdown: string,
  ): void {
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const next =
      area.value.slice(0, start) + markdown + area.value.slice(end);
    fields.instructions = next;
    area.value = next;
    dirty = true;
    scheduleDraftSave();
    const caret = Math.min(start + markdown.length, next.length);
    area.focus({ preventScroll: true });
    area.selectionStart = caret;
    area.selectionEnd = caret;
    const counter = renderedRoot?.querySelector<HTMLElement>(
      "#ms-instructions-counter",
    );
    if (counter !== undefined && counter !== null) {
      counter.textContent = `${next.length}/12000`;
    }
    refreshPreview();
  }

  function addInstructionImages(files: File[]): void {
    const area = renderedRoot?.querySelector<HTMLTextAreaElement>(
      '[data-field="instructions"]',
    );
    const before = screenshots.length;
    const accepted = addScreenshotFiles(files);
    if (accepted.length === 0 || area === undefined || area === null) {
      return;
    }
    const markdown = accepted
      .map((item, offset) => screenshotMarkdown(before + offset, item.file))
      .join("\n");
    insertIntoInstructions(area, markdown);
  }

  function clipboardImageFiles(data: DataTransfer | null): File[] {
    if (data === null) {
      return [];
    }
    const startIndex = screenshots.length + 1;
    const files: File[] = [];
    for (const item of Array.from(data.items)) {
      if (item.kind !== "file" || !item.type.startsWith("image/")) {
        continue;
      }
      const file = item.getAsFile();
      if (file === null) {
        continue;
      }
      const ext =
        { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" }[
          item.type
        ] ?? "png";
      files.push(
        new File([file], `pasted-${startIndex + files.length}.${ext}`, {
          type: file.type,
        }),
      );
    }
    if (files.length === 0) {
      for (const file of Array.from(data.files)) {
        if (file.type.startsWith("image/")) {
          files.push(file);
        }
      }
    }
    return files;
  }

  function renderScreenshots(doc: Document, container: HTMLElement): void {
    const control = input(doc, "ms-screenshots", "screenshots", "");
    control.type = "file";
    control.accept = "image/png,image/jpeg,image/gif,image/webp";
    control.multiple = true;
    describe(control, "ms-screenshots-help", "ms-screenshots-error");
    control.addEventListener("change", () => {
      const files = Array.from(control.files ?? []);
      control.value = "";
      addScreenshots(files);
    });
    const help = {
      id: "ms-screenshots-help",
      text: tr(
        "Up to 8 images. The first one will be the cover. At least one is required.",
      ),
    };
    container.append(
      setting(doc, tr("Screenshots"), control, help, "screenshots"),
    );

    const list = doc.createElement("ul");
    list.className = "ms-screenshots";
    list.id = "ms-screenshots-list";
    for (const item of screenshots) {
      list.append(createScreenshotRow(doc, item));
    }
    container.append(list);
  }

  function buildInsertRow(doc: Document, row: HTMLElement): void {
    row.replaceChildren();
    const insertImage = button(doc, tr("Insert image"), "ms-btn");
    const insertFile = doc.createElement("input");
    insertFile.type = "file";
    insertFile.accept = "image/png,image/jpeg,image/gif,image/webp";
    insertFile.multiple = true;
    insertFile.hidden = true;
    insertImage.addEventListener("click", () => {
      insertFile.click();
    });
    insertFile.addEventListener("change", () => {
      addInstructionImages(Array.from(insertFile.files ?? []));
      insertFile.value = "";
    });
    row.append(insertImage, insertFile);
    if (screenshots.length === 0) {
      row.append(
        paragraph(doc, tr("Paste, drag or choose an image"), "ms-help"),
      );
    }
    screenshots.forEach((item, index) => {
      const insertShot = button(
        doc,
        tr("Insert screenshot {number}", { number: index + 1 }),
        "ms-btn",
      );
      insertShot.addEventListener("click", () => {
        const area = renderedRoot?.querySelector<HTMLTextAreaElement>(
          '[data-field="instructions"]',
        );
        if (area !== undefined && area !== null) {
          insertIntoInstructions(area, screenshotMarkdown(index, item.file));
        }
      });
      row.append(insertShot);
    });
  }

  function refreshInsertRow(): void {
    const row = renderedRoot?.querySelector<HTMLElement>(
      "#ms-instructions-insert",
    );
    if (row !== undefined && row !== null) {
      buildInsertRow(row.ownerDocument, row);
    }
  }

  function renderNewForm(doc: Document, container: HTMLElement): void {
    if (draftRestored) {
      const notice = doc.createElement("div");
      notice.className = "ms-notice ms-draft-notice";
      notice.setAttribute("role", "status");
      const message = paragraph(
        doc,
        tr(
          "A saved draft has been restored. Images and the ZIP are not saved.",
        ),
      );
      const discard = button(doc, tr("Discard draft"), "ms-btn secondary");
      discard.addEventListener("click", discardDraft);
      notice.append(message, discard);
      container.append(notice);
    }
    container.append(
      paragraph(
        doc,
        tr(
          "What you write is saved as a draft automatically. Images and the ZIP are not saved.",
        ),
        "ms-help ms-draft-help",
      ),
    );

    const typeSection = doc.createElement("fieldset");
    typeSection.className = "ms-submit-section";
    const legend = doc.createElement("legend");
    legend.textContent = tr("Type");
    typeSection.append(legend);
    const group = doc.createElement("div");
    group.className = "ms-radio-group";
    for (const option of [
      { value: "plugin", label: tr("Plugin") },
      { value: "graphics", label: tr("Graphics") },
      { value: "audio", label: tr("Audio") },
      { value: "external", label: tr("External tool") },
    ] as const) {
      const label = doc.createElement("label");
      label.className = "ms-radio";
      const radio = doc.createElement("input");
      radio.type = "radio";
      radio.name = "ms-type";
      radio.value = option.value;
      radio.dataset["field"] = "type";
      radio.checked = type === option.value;
      radio.addEventListener("change", () => {
        type = option.value;
        dirty = true;
        scheduleDraftSave();
        render();
      });
      const text = doc.createElement("span");
      text.textContent = option.label;
      label.append(radio, text);
      group.append(label);
    }
    typeSection.append(group);
    container.append(typeSection);

    const data = section(doc, tr("Data"));
    const name = textControl(doc, "ms-name", "name");
    name.maxLength = 80;
    name.required = true;
    describe(name, "ms-name-error");
    data.append(setting(doc, tr("Name"), name, undefined, "name"));

    const description = textControl(
      doc,
      "ms-description",
      "description",
      true,
      280,
    );
    description.required = true;
    describe(description, "ms-description-counter", "ms-description-error");
    const counter = paragraph(doc, `${description.value.length}/280`, "ms-help");
    counter.id = "ms-description-counter";
    data.append(
      setting(doc, tr("Description"), description, undefined, "description"),
      counter,
    );

    const instructions = textControl(
      doc,
      "ms-instructions",
      "instructions",
      true,
      12000,
    );
    describe(
      instructions,
      "ms-instructions-counter",
      "ms-instructions-help",
      "ms-instructions-error",
    );
    const instructionsCounter = paragraph(
      doc,
      `${instructions.value.length}/12000`,
      "ms-help",
    );
    instructionsCounter.id = "ms-instructions-counter";
    const instructionsField = setting(
      doc,
      tr("Instructions"),
      instructions,
      {
        id: "ms-instructions-help",
        text: tr("Optional Markdown. You can paste or drag images straight here."),
      },
      "instructions",
    );
    instructions.addEventListener("paste", (event) => {
      const files = clipboardImageFiles(
        (event as ClipboardEvent).clipboardData,
      );
      if (files.length > 0) {
        event.preventDefault();
        addInstructionImages(files);
      }
    });
    instructionsField.addEventListener("dragenter", (event) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
        instructionsField.classList.add("ms-dragover");
      }
    });
    instructionsField.addEventListener("dragover", (event) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
      }
    });
    instructionsField.addEventListener("dragleave", () => {
      instructionsField.classList.remove("ms-dragover");
    });
    instructionsField.addEventListener("drop", (event) => {
      if (!event.dataTransfer?.types.includes("Files")) {
        return;
      }
      event.preventDefault();
      instructionsField.classList.remove("ms-dragover");
      addInstructionImages(Array.from(event.dataTransfer.files));
    });
    data.append(instructionsField, instructionsCounter);

    const insertRow = doc.createElement("div");
    insertRow.className = "ms-actions ms-instructions-insert";
    insertRow.id = "ms-instructions-insert";
    buildInsertRow(doc, insertRow);
    data.append(insertRow);

    const tags = textControl(doc, "ms-tags", "tags");
    describe(tags, "ms-tags-help", "ms-tags-error");
    data.append(
      setting(
        doc,
        tr("Tags"),
        tags,
        {
          id: "ms-tags-help",
          text: tr(
            "Separated by commas, for example: combat, interface",
          ),
        },
        "tags",
      ),
    );

    const credits = textControl(doc, "ms-credits", "credits", true);
    credits.required = type !== "plugin";
    if (type !== "plugin") {
      credits.setAttribute("aria-required", "true");
    }
    describe(credits, "ms-credits-help", "ms-credits-error");
    data.append(
      setting(
        doc,
        type === "plugin" ? tr("Credits") : tr("Credits (required)"),
        credits,
        {
          id: "ms-credits-help",
          text: tr("One person or group per line"),
        },
        "credits",
      ),
    );

    const license = textControl(doc, "ms-license", "license");
    license.setAttribute("list", "ms-license-options");
    if (type !== "plugin") {
      license.setAttribute("aria-required", "true");
    }
    describe(license, "ms-license-error");
    const licenseField = setting(
      doc,
      type === "plugin" ? tr("License") : tr("License (required)"),
      license,
      undefined,
      "license",
    );
    const options = doc.createElement("datalist");
    options.id = "ms-license-options";
    for (const value of [
      tr("Free use with credits"),
      tr("Free use without credits"),
      tr("CC BY 4.0"),
      tr("Non-commercial use only, with credits"),
    ]) {
      const option = doc.createElement("option");
      option.value = value;
      options.append(option);
    }
    licenseField.append(options);
    data.append(licenseField);

    const website = textControl(doc, "ms-website", "website");
    if (website instanceof HTMLInputElement) {
      website.type = "url";
    }
    describe(website, "ms-website-error");
    data.append(setting(doc, tr("Website"), website, undefined, "website"));

    if (type === "external") {
      const url = textControl(doc, "ms-url", "url");
      if (url instanceof HTMLInputElement) {
        url.type = "url";
      }
      url.required = true;
      describe(url, "ms-url-help", "ms-url-error");
      data.append(
        setting(doc, tr("Tool URL"), url, {
          id: "ms-url-help",
          text: tr("HTTPS address of the external tool."),
        }, "url"),
      );
    }
    container.append(data);

    if (type !== "external") {
      const archive = section(doc, tr("File"));
      renderZipArea(doc, archive, null);
      renderVersionField(doc, archive);
      container.append(archive);
    }

    const captures = section(doc, tr("Screenshots"));
    renderScreenshots(doc, captures);
    container.append(captures);
  }

  function renderVersionForm(
    doc: Document,
    container: HTMLElement,
    resource: MyResource,
  ): void {
    const heading = doc.createElement("h2");
    heading.className = "ms-submit-title";
    heading.textContent = tr("Upload new version");
    container.append(heading);

    const archive = section(doc, tr("File"));
    archive.append(
      paragraph(doc, resource.name, "ms-resource-name"),
    );
    renderZipArea(doc, archive, resource);
    renderVersionField(doc, archive);
    container.append(archive);
  }

  function resourcePicker(
    doc: Document,
    container: HTMLElement,
  ): HTMLElement {
    const wrapper = section(doc, tr("Resource"));
    const options: Array<{ value: string; label: string }> = [
      { value: "", label: tr("Choose a resource") },
    ];
    for (const resource of myResources ?? []) {
      options.push({ value: resource.id, label: resource.name });
    }
    const picker = select(doc, "ms-resource", "resource", options);
    picker.value = resourceId;
    picker.addEventListener("change", () => {
      resourceId = picker.value;
      dirty = true;
      clearZipResult();
      render();
    });
    wrapper.append(setting(doc, tr("Resource"), picker));
    container.append(wrapper);
    return wrapper;
  }

  function renderMode(
    doc: Document,
    container: HTMLElement,
  ): void {
    const wrapper = doc.createElement("div");
    wrapper.className = "ms-submit-mode";
    const picker = select(doc, "ms-mode", "mode", [
      { value: "new", label: tr("A new resource") },
      {
        value: "version",
        label: tr("A new version of one of your resources"),
      },
    ]);
    picker.value = mode;
    picker.addEventListener("change", () => {
      mode = picker.value === "version" ? "version" : "new";
      dirty = true;
      clearZipResult();
      fieldErrors = {};
      summaryMessages = [];
      if (mode === "version") {
        myResources = null;
        myError = null;
        render();
        void loadMyResources();
        return;
      }
      render();
    });
    wrapper.append(setting(doc, tr("What do you want to submit?"), picker));
    container.append(wrapper);
  }

  function renderForm(doc: Document, root: HTMLElement): void {
    const body = doc.createElement("div");
    body.className = "ms-submit-body";
    root.append(body);

    if (ticket === null) {
      renderMode(doc, body);
    }

    if (mode === "version") {
      if (myResources === null) {
        body.append(paragraph(doc, tr("Loading your resources…"), "ms-help"));
        return;
      }
      if (myError !== null) {
        body.append(paragraph(doc, myError, "ms-error"));
      }
      if (myResources.length === 0) {
        body.append(
          paragraph(
            doc,
            tr("You have no published resources with this account."),
            "ms-empty",
          ),
        );
        return;
      }
      resourcePicker(doc, body);
      const resource = currentResource();
      if (resource === null) {
        return;
      }
      const form = doc.createElement("div");
      form.className = "ms-submit-form";
      renderVersionForm(doc, form, resource);
      form.append(renderSubmitButton(doc, "version"));
      body.append(form);
      return;
    }

    const form = doc.createElement("div");
    form.className = "ms-submit-form";
    renderNewForm(doc, form);
    const previewContainer = doc.createElement("div");
    previewContainer.id = "ms-preview-container";
    previewContainer.className = "ms-preview-container";
    previewContainer.hidden = !previewOpen;
    form.append(previewContainer);
    form.append(renderSubmitButton(doc, "new"));
    body.append(form);
    refreshPreview();
    maybeLoadDraft();
  }

  function previewVersion(input: SubmissionInput): string | null {
    if (input.type === "graphics" || input.type === "audio") {
      const value = version.trim();
      return value === "" ? null : value;
    }
    return null;
  }

  function externalUrl(input: SubmissionInput): string | null {
    if (input.type !== "external") {
      return null;
    }
    try {
      const url = new URL(input.url.trim());
      return url.protocol === "https:" && url.host !== "" ? url.href : null;
    } catch {
      return null;
    }
  }

  function previewElement(
    doc: Document,
    input: SubmissionInput,
  ): HTMLElement {
    const name = input.name.trim() === "" ? tr("Your resource") : input.name.trim();
    const description =
      input.description.trim() === ""
        ? tr("No description yet.")
        : input.description.trim();
    const versionLabel = previewVersion(input);
    const typeLabel = typeOptionLabel(input.type);

    const wrapper = doc.createElement("div");
    wrapper.className = "ms-preview";

    const cardHeading = doc.createElement("h3");
    cardHeading.textContent = tr("Card in the catalog");
    const card = doc.createElement("div");
    card.className = "ms-preview-card";
    card.dataset["type"] = input.type;
    const cover = screenshots[0];
    if (cover !== undefined) {
      const image = doc.createElement("img");
      image.src = cover.url;
      image.alt = "";
      image.className = "ms-preview-cover";
      card.append(image);
    } else {
      const placeholder = doc.createElement("div");
      placeholder.className = "ms-preview-cover-placeholder";
      const placeholderType = doc.createElement("span");
      placeholderType.textContent = typeLabel;
      const placeholderName = doc.createElement("strong");
      placeholderName.textContent = name;
      placeholder.append(placeholderType, placeholderName);
      card.append(placeholder);
    }
    const cardName = doc.createElement("p");
    cardName.className = "ms-preview-name";
    cardName.textContent = name;
    const cardType = doc.createElement("p");
    cardType.className = "ms-preview-type";
    cardType.append(createTypeIcon(doc, input.type), typeLabel);
    const cardDescription = doc.createElement("p");
    cardDescription.className =
      input.description.trim() === ""
        ? "ms-preview-description is-empty"
        : "ms-preview-description";
    cardDescription.textContent = description;
    card.append(cardName, cardType, cardDescription);
    const tags = parseTags(input.tags);
    if (tags.length > 0) {
      const list = doc.createElement("ul");
      list.className = "ms-preview-tags";
      for (const tag of tags) {
        const item = doc.createElement("li");
        item.dataset["tag"] = tag;
        item.textContent = tag;
        list.append(item);
      }
      card.append(list);
    }
    if (versionLabel !== null) {
      const meta = doc.createElement("p");
      meta.className = "ms-preview-meta";
      const pill = doc.createElement("span");
      pill.className = "ms-preview-version";
      pill.textContent = `v${versionLabel}`;
      meta.append(pill);
      card.append(meta);
    }

    const pageHeading = doc.createElement("h3");
    pageHeading.textContent = tr("Resource page");
    const page = doc.createElement("div");
    page.className = "ms-preview-page";
    const pageName = doc.createElement("h4");
    pageName.textContent = name;
    const pageMeta = doc.createElement("p");
    pageMeta.className = "ms-help";
    pageMeta.textContent =
      versionLabel === null ? typeLabel : `${typeLabel} · v${versionLabel}`;
    const pageDescription = doc.createElement("p");
    pageDescription.textContent = description;
    page.append(pageName, pageMeta, pageDescription);

    const captures = new Map<string, string>();
    screenshots.forEach((item, index) => {
      captures.set(
        `docs/capturas/${index + 1}.${screenshotExtension(item.file)}`,
        item.url,
      );
    });
    const referenced = new Set(
      extractImageSources(input.instructions).map(normalizeImageSource),
    );

    const galleryItems = screenshots
      .map((item, index) => ({
        item,
        index,
        path: `docs/capturas/${index + 1}.${screenshotExtension(item.file)}`,
      }))
      .filter(({ path }) => !referenced.has(path));
    if (galleryItems.length > 0) {
      const gallery = doc.createElement("div");
      gallery.className = "ms-preview-gallery";
      for (const { item, index } of galleryItems) {
        const image = doc.createElement("img");
        image.src = item.url;
        image.alt = tr("Screenshot {number} of {name}", {
          number: index + 1,
          name,
        });
        image.loading = "lazy";
        gallery.append(image);
      }
      page.append(gallery);
    }

    if (input.instructions.trim() !== "") {
      const heading = doc.createElement("h4");
      heading.textContent = tr("Instructions");
      const body = doc.createElement("div");
      body.className = "ms-preview-instructions";
      renderMarkdownPreview(
        doc,
        body,
        input.instructions,
        (source) => captures.get(normalizeImageSource(source)) ?? null,
      );
      page.append(heading, body);
    }

    const credits = parseCredits(input.credits);
    if (credits.length > 0) {
      const heading = doc.createElement("h4");
      heading.textContent = tr("Credits");
      const body = doc.createElement("p");
      body.textContent = credits.join(", ");
      page.append(heading, body);
    }

    if (input.license.trim() !== "") {
      const license = doc.createElement("p");
      license.className = "ms-help";
      license.textContent = tr("License: {license}", {
        license: input.license.trim(),
      });
      page.append(license);
    }

    const link = externalUrl(input);
    if (link !== null) {
      const anchor = doc.createElement("a");
      anchor.href = link;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = tr("Go to the website");
      page.append(anchor);
    }

    wrapper.append(cardHeading, card, pageHeading, page);
    return wrapper;
  }

  // The editor has a single custom-dialog slot, so the preview lives
  // inline in the form instead of opening a nested dialog.
  let previewOpen = false;

  function refreshPreview(): void {
    const container = renderedRoot?.querySelector<HTMLElement>(
      "#ms-preview-container",
    );
    if (container === undefined || container === null) {
      return;
    }
    container.hidden = !previewOpen;
    if (previewOpen) {
      container.replaceChildren(
        previewElement(container.ownerDocument, readFields()),
      );
    }
  }

  function togglePreview(): void {
    previewOpen = !previewOpen;
    refreshPreview();
    if (previewOpen) {
      const container = renderedRoot?.querySelector<HTMLElement>(
        "#ms-preview-container",
      );
      container?.scrollIntoView?.({ block: "start" });
    }
  }

  function renderSubmitButton(
    doc: Document,
    kind: Mode,
  ): HTMLElement {
    const actions = doc.createElement("div");
    actions.className = "ms-actions ms-submit-actions";
    const label = sending
      ? tr("Sending…")
      : kind === "version"
        ? tr("Submit version")
        : tr("Submit");
    const submit = button(doc, label, "ms-btn primary");
    submit.disabled = sending;
    submit.addEventListener("click", () => {
      if (kind === "new") {
        void submitNew();
      } else {
        void submitVersion();
      }
    });
    actions.append(submit);
    if (kind === "new") {
      const preview = button(
        doc,
        previewOpen ? tr("Hide preview") : tr("Show preview"),
        "ms-btn",
      );
      preview.setAttribute("aria-pressed", String(previewOpen));
      preview.addEventListener("click", () => {
        togglePreview();
        preview.textContent = previewOpen
          ? tr("Hide preview")
          : tr("Show preview");
        preview.setAttribute("aria-pressed", String(previewOpen));
      });
      actions.append(preview);
    }
    return actions;
  }

  function renderLogin(doc: Document, root: HTMLElement): void {
    const container = doc.createElement("div");
    container.className = "ms-login";
    root.append(container);

    const authText = authExpired
      ? tr("Your session has expired. Sign in again.")
      : authMessage;
    if (authText !== null) {
      const message = paragraph(doc, authText, "ms-notice danger");
      message.setAttribute("role", "alert");
      container.append(message);
    }

    if (loginView === null || loginView.state === "done") {
      container.append(
        paragraph(
          doc,
          tr(
            "To submit resources from Maker Studio you can sign in with your GitLab or Discord account, or submit without an account. Both are done in the browser.",
          ),
          "ms-login-intro",
        ),
        actionRow(
          doc,
          loginAction(doc, tr("Sign in"), "account"),
          loginAction(
            doc,
            tr("Submit without an account"),
            "anonymous",
            "ms-btn secondary",
          ),
        ),
      );
      return;
    }

    if (loginView.state === "waiting") {
      container.append(
        paragraph(
          doc,
          tr(
            "The browser has opened. Check that the code you see there is this one:",
          ),
          "ms-login-intro",
        ),
      );
      const code = doc.createElement("p");
      code.className = "ms-code";
      code.textContent = loginView.userCode;
      container.append(
        code,
        paragraph(
          doc,
          tr("Waiting for you to confirm in the browser…"),
          "ms-help",
        ),
      );
      const again = button(doc, tr("Open again"));
      const verifyUrl = loginView.verifyUrl;
      again.addEventListener("click", () => {
        void ctx.ui.openUrl(verifyUrl);
      });
      const cancel = button(doc, tr("Cancel"), "ms-btn secondary");
      cancel.addEventListener("click", cancelLogin);
      container.append(actionRow(doc, again, cancel));
      return;
    }

    if (loginView.state === "expired") {
      container.append(
        paragraph(doc, tr("The code has expired."), "ms-error"),
      );
      container.append(
        actionRow(doc, loginAction(doc, tr("Start over"), loginMode)),
      );
      return;
    }

    if (loginView.state === "ticket") {
      return;
    }

    const message = paragraph(doc, loginView.message, "ms-notice danger");
    message.setAttribute("role", "alert");
    container.append(
      message,
      actionRow(doc, loginAction(doc, tr("Try again"), loginMode)),
    );
  }

  function loginAction(
    doc: Document,
    label: string,
    mode: LoginMode,
    className = "ms-btn primary",
  ): HTMLButtonElement {
    const action = button(doc, label, className);
    action.addEventListener("click", () => {
      beginLogin(mode);
    });
    return action;
  }

  function renderSuccess(doc: Document, root: HTMLElement): void {
    if (success === null) {
      return;
    }
    const container = doc.createElement("div");
    container.className = "ms-success";
    container.tabIndex = -1;
    container.append(
      paragraph(
        doc,
        success.version
          ? tr("Version submitted. The moderation team will review it.")
          : tr(
              "Resource submitted. The moderation team will review it and let you know.",
            ),
        "ms-success-message",
      ),
    );

    const code = success.code;
    if (code !== null) {
      const codeElement = doc.createElement("p");
      codeElement.className = "ms-code";
      codeElement.textContent = code;
      container.append(
        codeElement,
        paragraph(
          doc,
          tr(
            "Keep it somewhere safe: it is the only way to manage your resource without an account and we will not show it again.",
          ),
          "ms-help",
        ),
      );
    }

    const actions = doc.createElement("div");
    actions.className = "ms-actions";
    if (code !== null) {
      const copy = button(doc, tr("Copy code"), "ms-btn secondary");
      copy.addEventListener("click", () => {
        void (async () => {
          try {
            await ctx.clipboard.writeText(code);
          } catch {
            return;
          }
          if (disposed || success?.code !== code) {
            return;
          }
          copy.textContent = tr("Copied");
          if (copyTimer !== null) {
            clearTimeout(copyTimer);
          }
          copyTimer = setTimeout(() => {
            copyTimer = null;
            if (!disposed) {
              copy.textContent = tr("Copy code");
            }
          }, 2000);
        })();
      });
      actions.append(copy);
    }
    if (success.issueUrl !== null) {
      const view = button(doc, tr("View the request"), "ms-btn primary");
      view.addEventListener("click", () => {
        void ctx.ui.openUrl(success?.issueUrl ?? "");
      });
      actions.append(view);
    }
    if (!success.version) {
      const again = button(doc, tr("Submit another"), "ms-btn secondary");
      again.addEventListener("click", () => {
        resetForm();
        render();
      });
      actions.append(again);
    }
    container.append(actions);
    root.append(container);
    container.focus();
  }

  function renderTicketHeader(doc: Document, root: HTMLElement): void {
    const header = doc.createElement("header");
    header.className = "ms-submit-header";
    header.append(
      paragraph(
        doc,
        tr(
          "You are submitting without an account. When you finish you will receive a code to manage the resource.",
        ),
        "ms-account",
      ),
    );
    const cancel = button(doc, tr("Cancel"), "ms-btn secondary");
    cancel.addEventListener("click", () => {
      resetForm();
      ticket = null;
      login = null;
      loginView = null;
      authExpired = false;
      authMessage = null;
      render();
    });
    header.append(cancel);
    root.append(header);
  }

  function renderHeader(doc: Document, root: HTMLElement): void {
    const session = sessions.current();
    if (session === null) {
      return;
    }
    const header = doc.createElement("header");
    header.className = "ms-submit-header";
    header.append(
      paragraph(
        doc,
        tr("Signed in as {account}.", {
          account: accountLabel(session.account),
        }),
        "ms-account",
      ),
    );
    const logout = button(doc, tr("Sign out"), "ms-btn secondary");
    logout.addEventListener("click", () => {
      void (async () => {
        mode = "new";
        myResources = null;
        authExpired = false;
        authMessage = null;
        loginView = null;
        success = null;
        sent = false;
        dirty = false;
        await sessions.clear();
        render();
      })();
    });
    header.append(logout);
    root.append(header);
  }

  function render(): void {
    if (disposed) {
      return;
    }
    withPreservedScroll(host, renderContent);
  }

  function renderContent(): void {
    host.replaceChildren();
    const root = doc.createElement("div");
    root.className = "ms-submit";
    host.append(root);
    renderedRoot = root;

    renderHeader(doc, root);

    if (ticket !== null && success === null) {
      renderTicketHeader(doc, root);
    }

    if (success !== null) {
      renderSuccess(doc, root);
      return;
    }

    if (sessions.current() === null && ticket === null) {
      renderLogin(doc, root);
      return;
    }

    renderForm(doc, root);
    applyErrors(root);
  }

  function applyErrors(root: HTMLElement): void {
    let summary = root.querySelector<HTMLElement>(".ms-summary");
    const messages: string[] = [...summaryMessages];
    for (const [field, message] of Object.entries(fieldErrors)) {
      if (message.trim() === "") {
        continue;
      }
      const label = fieldLabel(field);
      messages.push(`${label}: ${message}`);
    }

    if (messages.length > 0) {
      if (summary === null) {
        summary = doc.createElement("div");
        summary.className = "ms-summary";
        summary.setAttribute("role", "alert");
        summary.tabIndex = -1;
        const body = root.querySelector(".ms-submit-body");
        if (body !== null) {
          body.prepend(summary);
        } else {
          root.prepend(summary);
        }
      }
      const list = doc.createElement("ul");
      for (const message of messages) {
        const item = doc.createElement("li");
        item.textContent = message;
        list.append(item);
      }
      summary.replaceChildren(list);
      summary.hidden = false;
    }

    for (const [field, message] of Object.entries(fieldErrors)) {
      if (message.trim() === "") {
        continue;
      }
      const error = root.querySelector<HTMLElement>(
        `[data-error-for="${field}"]`,
      );
      if (error !== null) {
        error.textContent = message;
        error.hidden = false;
      }
      for (const control of root.querySelectorAll<HTMLElement>(
        `[data-field="${field}"]`,
      )) {
        control.setAttribute("aria-invalid", "true");
      }
    }

    if (summary !== null && messages.length > 0) {
      summary.focus();
    }
  }

  interface ResolvedZip {
    ok: true;
    bytes: Uint8Array;
    name: string;
  }

  interface ZipFailure {
    ok: false;
    message: string;
  }

  async function resolveZip(
    zipName: string,
    resource: MyResource | null,
  ): Promise<ResolvedZip | ZipFailure> {
    if (currentSource() === "file") {
      if (zipFile === null) {
        return {
          ok: false,
          message: tr("Choose the ZIP of the resource."),
        };
      }
      if (zipBytes === null) {
        zipBytes = new Uint8Array(await zipFile.arrayBuffer());
      }
      return { ok: true, bytes: zipBytes, name: zipFile.name };
    }

    if (includes.length === 0) {
      return {
        ok: false,
        message: tr("Add at least one folder or file."),
      };
    }

    const built = await buildZip(store.fs, includes);
    if (!built.ok) {
      return {
        ok: false,
        message: tr("Not found: {paths}.", {
          paths: built.missing.join(", "),
        }),
      };
    }

    const baseName = resource?.name ?? fields.name;
    return {
      ok: true,
      bytes: built.zip,
      name: `${slugName(baseName)}.zip`,
    };
  }

  function zipFieldError(message: string): void {
    zipErrors = [message];
    fieldErrors["zip"] = message;
  }

  async function submitNew(): Promise<void> {
    if (sending) {
      return;
    }
    const input = readFields();
    dirty = true;
    fieldErrors = {};
    summaryMessages = [];
    zipErrors = [];
    zipWarnings = [];
    zipNotice = null;

    const payload = submissionPayload(input);
    // The published schema does not know `instructions` yet; validate it
    // here and keep it out of the ficha handed to validateFicha.
    const ficha: Record<string, unknown> = {
      schema: 1,
      ...payload,
      screenshots:
        input.type === "external"
          ? []
          : screenshots.map(
              (item, index) =>
                `docs/capturas/${index + 1}.${screenshotExtension(item.file)}`,
            ),
    };
    if (input.instructions.trim() !== "") {
      delete ficha["instructions"];
    }
    fieldErrors = validateFicha(ficha);
    if (input.instructions.trim().length > 12000) {
      fieldErrors["instructions"] = tr(
        "Instructions are too long (at most 12,000 characters).",
      );
    }
    if (input.type === "external" && fieldErrors["url"] === undefined) {
      if (input.url.trim() === "") {
        fieldErrors["url"] = tr("Write the tool URL.");
      } else if (!input.url.trim().startsWith("https://")) {
        fieldErrors["url"] = tr("The tool URL must start with https://.");
      }
    }
    const shotError = screenshotsError();
    if (shotError !== null) {
      fieldErrors["screenshots"] = shotError;
    } else if (screenshots.length === 0) {
      fieldErrors["screenshots"] = tr(
        "Upload at least one screenshot: the first one will be the cover.",
      );
    }

    if (Object.keys(fieldErrors).length > 0) {
      render();
      return;
    }

    const data = new FormData();
    data.set("catalog", JSON.stringify(payload));
    for (const item of screenshots) {
      data.append("screenshot", item.file, item.file.name);
    }

    if (input.type !== "external") {
      const zip = await resolveZip("", null);
      if (!zip.ok) {
        zipFieldError(zip.message);
        render();
        return;
      }

      if (zip.bytes.length > MAX_ZIP_BYTES) {
        zipFieldError(tr("The ZIP is larger than 50 MB."));
        render();
        return;
      }

      const check = await checkZip(zip.bytes, zip.name, input.type, {
        tag: null,
        catalog: store.snapshot.catalog,
        resourceId: null,
      });
      zipErrors = [...check.errors];
      zipWarnings = [...check.warnings];
      if (zipErrors.length > 0) {
        fieldErrors["zip"] = zipErrors.join("\n");
        render();
        return;
      }

      data.set(
        "zip",
        new File([zip.bytes as unknown as BlobPart], zip.name, {
          type: "application/zip",
        }),
      );
      if (input.type === "graphics" || input.type === "audio") {
        data.set("version", version.trim() === "" ? "1.0" : version.trim());
      }
    }

    sending = true;
    render();
    const activeTicket = ticket;
    const result = await apiRequest<{ issue_url?: string; code?: string }>(
      "/submissions",
      {
        method: "POST",
        token: activeTicket === null ? sessions.current()?.token ?? null : null,
        ticket: activeTicket,
        form: data,
      },
    );
    sending = false;
    if (disposed) {
      return;
    }

    if (!result.ok) {
      if (result.status === 401) {
        if (activeTicket !== null) {
          resetForm();
          ticket = null;
          login = null;
          loginView = null;
          authExpired = false;
          authMessage = result.error;
          render();
          return;
        }
        await handleUnauthorized();
        return;
      }
      applyServerError(result.error, result.fields);
      render();
      return;
    }

    const issueUrl =
      typeof result.data.issue_url === "string"
        ? result.data.issue_url
        : null;
    const code =
      activeTicket !== null && typeof result.data.code === "string"
        ? result.data.code
        : null;
    if (activeTicket !== null) {
      ticket = null;
    }
    if (code !== null) {
      void codes.set(code);
    }
    cancelDraftTimer();
    draftRestored = false;
    sent = true;
    success = {
      issueUrl,
      version: false,
      code,
    };
    void ctx.storage.delete(SUBMIT_DRAFT_KEY).catch(() => {});
    render();
  }

  async function submitVersion(): Promise<void> {
    if (sending) {
      return;
    }
    const resource = currentResource();
    if (resource === null) {
      return;
    }
    const input = readFields();
    dirty = true;
    fieldErrors = {};
    summaryMessages = [];
    zipErrors = [];
    zipWarnings = [];
    zipNotice = null;

    const versionValue = version.trim();
    if (resource.type !== "plugin") {
      if (versionValue === "") {
        fieldErrors["version"] = tr("Write the version.");
      } else if (!TAG_PATTERN.test(versionValue)) {
        fieldErrors["version"] = tr(
          "Use only numbers separated by dots, like 1.0.",
        );
      } else if (
        resource.tag !== null &&
        resource.tag !== "" &&
        compareVersions(versionValue, stripTag(resource.tag)) <= 0
      ) {
        fieldErrors["version"] = tr(
          "The version must be greater than the published one ({tag}).",
          { tag: resource.tag },
        );
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      render();
      return;
    }

    const zip = await resolveZip("", resource);
    if (!zip.ok) {
      zipFieldError(zip.message);
      render();
      return;
    }

    const check = await checkZip(zip.bytes, zip.name, resource.type, {
      tag: resource.type === "plugin" ? null : versionValue,
      catalog: store.snapshot.catalog,
      resourceId: resource.id,
    });
    zipErrors = [...check.errors];
    zipWarnings = [...check.warnings];
    if (zipErrors.length > 0) {
      fieldErrors["zip"] = zipErrors.join("\n");
      render();
      return;
    }

  let sendVersion: string | null = null;
    if (resource.type === "plugin") {
      sendVersion = check.pluginVersion;
      if (sendVersion === null) {
        fieldErrors["version"] = tr("Write the version.");
        render();
        return;
      }
    } else {
      sendVersion = versionValue;
      if (sendVersion === null) {
        fieldErrors["version"] = tr("Write the version.");
        render();
        return;
      }
    }

    if (
      resource.tag !== null &&
      resource.tag !== "" &&
      compareVersions(stripTag(sendVersion), stripTag(resource.tag)) <= 0
    ) {
      fieldErrors["version"] = tr(
        "The version must be greater than the published one ({tag}).",
        { tag: resource.tag },
      );
      render();
      return;
    }

    const data = new FormData();
    data.set(
      "zip",
      new File([zip.bytes as unknown as BlobPart], zip.name, {
        type: "application/zip",
      }),
    );
    data.set("version", sendVersion);

    sending = true;
    render();
    const result = await apiRequest<{ issue_url?: string }>(
      `/my/resources/${encodeURIComponent(resource.id)}/version`,
      {
        method: "POST",
        ...managementAuth(
          sessions.current()?.token ?? null,
          codes.current(),
        ),
        form: data,
      },
    );
    sending = false;
    if (disposed) {
      return;
    }

    if (!result.ok) {
      if (result.status === 401) {
        await handleUnauthorized();
        return;
      }
      applyServerError(result.error, result.fields);
      render();
      return;
    }

    const issueUrl =
      typeof result.data.issue_url === "string"
        ? result.data.issue_url
        : null;
    sent = true;
    success = {
      issueUrl,
      version: true,
      code: null,
    };
    render();
  }

  function screenshotsError(): string | null {
    if (screenshots.length > MAX_SCREENSHOTS) {
      return tr("At most 8 screenshots.");
    }
    for (const item of screenshots) {
      const rejection = screenshotRejection(item.file);
      if (rejection !== null) {
        return rejection;
      }
    }
    return null;
  }

  function applyServerError(
    error: string,
    serverFields: Record<string, string>,
  ): void {
    const known = new Set([
      "name",
      "description",
      "tags",
      "credits",
      "license",
      "website",
      "url",
      "instructions",
      "version",
      "zip",
      "screenshots",
      "type",
    ]);
    let mapped = false;
    for (const [field, message] of Object.entries(serverFields)) {
      if (field === "catalog") {
        summaryMessages.push(message);
        mapped = true;
        continue;
      }
      if (known.has(field)) {
        fieldErrors[field] = message;
        mapped = true;
        continue;
      }
      summaryMessages.push(`${field}: ${message}`);
      mapped = true;
    }
    if (!mapped) {
      summaryMessages.push(error);
    }
  }

  function isDefaultCreditValue(value: string): boolean {
    return defaultCredits !== null && value === defaultCredits;
  }

  function isDirty(): boolean {
    if (dirty) {
      return true;
    }
    for (const field of Object.keys(fields) as Array<keyof typeof fields>) {
      const element = renderedRoot?.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(`[data-field="${field}"]`);
      if (element === undefined || element === null || element.value === "") {
        continue;
      }
      if (field === "credits" && isDefaultCreditValue(element.value)) {
        continue;
      }
      return true;
    }
    const creditsDirty =
      fields.credits !== "" && !isDefaultCreditValue(fields.credits);
    return (
      fields.name !== "" ||
      fields.description !== "" ||
      fields.tags !== "" ||
      creditsDirty ||
      fields.license !== "" ||
      fields.website !== "" ||
      includes.length > 0 ||
      zipFile !== null ||
      screenshots.length > 0 ||
      mode !== "new" ||
      resourceId !== ""
    );
  }

  // The editor has a single custom-dialog slot, so confirm through its
  // own confirm dialog instead: the safe choice takes the primary slot
  // and the destructive one the red-tinted cancel slot (labels swapped).
  function confirmDiscard(): void {
    void ctx.ui
      .showConfirmDialog({
        title: tr("Leave the submission"),
        message: tr(
          "If you leave, the text you have written is saved as a draft. Images and the ZIP are not saved.",
        ),
        confirmLabel: tr("Keep editing"),
        cancelLabel: tr("Leave"),
      })
      .then((keepEditing) => {
        confirming = false;
        const run = pendingProceed;
        pendingProceed = null;
        if (!keepEditing && !disposed) {
          flushDraft();
          run?.();
        }
      })
      .catch(() => {
        confirming = false;
        pendingProceed = null;
      });
  }

  const unsubscribe = store.subscribe(() => {
    if (!disposed) {
      render();
    }
  });

  const unsubscribeSessions = sessions.subscribe(() => {
    if (disposed) {
      return;
    }
    startInitialVersion();
    render();
  });

  void store.load().then(() => {
    if (disposed) {
      return;
    }
    render();
    void loadPluginFolders();
  });

  render();
  startInitialVersion();

  return {
    relocalize(): void {
      render();
    },
    dispose(): void {
      flushDraft();
      cancelDraftTimer();
      disposed = true;
      pendingProceed = null;
      unsubscribe();
      unsubscribeSessions();
      login?.cancel();
      login = null;
      if (copyTimer !== null) {
        clearTimeout(copyTimer);
        copyTimer = null;
      }
      for (const item of screenshots) {
        URL.revokeObjectURL(item.url);
      }
      screenshots = [];
      host.replaceChildren();
    },
    requestClose(proceed: () => void): boolean {
      if (sending) {
        return false;
      }
      if (sent || !isDirty()) {
        flushDraft();
        return true;
      }
      pendingProceed = proceed;
      if (!confirming) {
        confirming = true;
        confirmDiscard();
      }
      return false;
    },
  };
}
