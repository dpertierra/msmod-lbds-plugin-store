import {
  buildFicha,
  buildZip,
  checkZip,
  compareVersions,
  formPayload,
  listPluginFolders,
  MAX_ZIP_BYTES,
  validateFicha,
} from "@la-base-de-sky/catalog-core";
import type {
  FichaInput,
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
import { toProjectPath } from "./project-paths.js";
import type { SessionStore } from "./session-store.js";
import type { Store } from "./store.js";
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
function fieldLabel(field: string): string {
  switch (field) {
    case "type":
      return tr("Type");
    case "name":
      return tr("Name");
    case "description":
      return tr("Description");
    case "tags":
      return tr("Tags");
    case "credits":
      return tr("Credits");
    case "license":
      return tr("License");
    case "website":
      return tr("Website");
    case "version":
      return tr("Version");
    case "zip":
      return tr("ZIP");
    case "screenshots":
      return tr("Screenshots");
    case "catalog":
      return tr("Entry");
    default:
      return field;
  }
}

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

  let ticket: string | null = null;
  let authExpired = options.sessionExpired === true;
  let authMessage: string | null = null;
  let pendingVersionFor: string | null = options.initialVersionFor ?? null;
  let loginView: LoginState | null = null;
  let loginMode: LoginMode = "account";
  let login: LoginHandle | null = null;

  let mode: Mode = "new";
  let source: ZipSource | null = null;
  let type: FichaType = "plugin";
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

  function resetForm(): void {
    fields.name = "";
    fields.description = "";
    fields.tags = "";
    fields.credits = "";
    fields.license = "";
    fields.website = "";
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
    if (token === null) {
      return;
    }
    myResources = null;
    myError = null;
    render();

    const result = await apiRequest<MyResponse>("/my", { token });
    if (disposed || sessions.current()?.token !== token) {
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
    if (pendingVersionFor === null || sessions.current() === null) {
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

  function readFields(): FichaInput {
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
        value === "graphics" || value === "audio" ? value : "plugin";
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
      dirty = true;
      if (field === "description") {
        const counter = renderedRoot?.querySelector<HTMLElement>(
          "#ms-description-counter",
        );
        if (counter !== null && counter !== undefined) {
          counter.textContent = `${control.value.length}/280`;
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
        if (pluginFolderDir !== "" && !includes.includes(pluginFolderDir)) {
          includes.push(pluginFolderDir);
        }
        const folder = pluginFolders?.find(
          (entry) => entry.dir === pluginFolderDir,
        );
        if (folder !== undefined && mode === "new") {
          if (fields.name.trim() === "") {
            fields.name = folder.name;
          }
          if (fields.credits.trim() === "") {
            fields.credits = folder.credits.join("\n");
          }
        }
        render();
      });
      container.append(setting(doc, tr("Plugin folder"), picker));
    }

    const picker = ctx.ui.showFilePicker;
    if (picker !== undefined) {
      const addFiles = button(doc, tr("Add files…"));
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

    if (includes.length > 0) {
      const list = doc.createElement("ul");
      list.className = "ms-paths";
      for (const path of includes) {
        const item = doc.createElement("li");
        item.className = "ms-path";
        const name = doc.createElement("span");
        name.textContent = path;
        const remove = button(doc, tr("Remove"), "ms-btn ghost");
        remove.setAttribute(
          "aria-label",
          tr("Remove {path}", { path }),
        );
        remove.addEventListener("click", () => {
          includes = includes.filter((entry) => entry !== path);
          if (path === pluginFolderDir) {
            pluginFolderDir = "";
          }
          dirty = true;
          render();
        });
        item.append(name, remove);
        list.append(item);
      }
      container.append(list);
    } else if (resource === null || mode === "new") {
      container.append(
        paragraph(
          doc,
          tr("Add at least one folder or file."),
          "ms-help",
        ),
      );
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
      }
    }
    if (rejected.length > 0) {
      zipNotice = rejected.join("\n");
    }
    dirty = true;
    render();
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

    if (zipNotice !== null && zipNotice !== "") {
      container.append(paragraph(doc, zipNotice, "ms-error"));
    }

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
    };
    control.addEventListener("input", change);
    container.append(
      setting(doc, tr("Version"), control, undefined, "version"),
    );
  }

  function addScreenshots(files: File[]): void {
    const messages: string[] = [];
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
      screenshots.push({
        file,
        url: URL.createObjectURL(file),
      });
    }
    if (messages.length > 0) {
      fieldErrors["screenshots"] = messages.join("\n");
    }
    dirty = true;
    render();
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
      text: tr("Up to 8 images. The first one will be the cover."),
    };
    container.append(
      setting(doc, tr("Screenshots"), control, help, "screenshots"),
    );

    if (screenshots.length > 0) {
      const list = doc.createElement("ul");
      list.className = "ms-screenshots";
      screenshots.forEach((item, index) => {
        const entry = doc.createElement("li");
        entry.className = "ms-capture";
        const name = doc.createElement("span");
        name.textContent = item.file.name;
        const remove = button(doc, tr("Remove"), "ms-btn ghost");
        remove.setAttribute(
          "aria-label",
          tr("Remove screenshot {number}", { number: index + 1 }),
        );
        remove.addEventListener("click", () => {
          URL.revokeObjectURL(item.url);
          screenshots.splice(index, 1);
          dirty = true;
          render();
        });
        entry.append(name, remove);
        list.append(entry);
      });
      container.append(list);
    }
  }

  function renderNewForm(doc: Document, container: HTMLElement): void {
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
    container.append(data);

    const archive = section(doc, tr("File"));
    renderZipArea(doc, archive, null);
    renderVersionField(doc, archive);
    container.append(archive);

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
    form.append(renderSubmitButton(doc, "new"));
    body.append(form);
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

    const placeholders = screenshots.map(
      (_item, index) => `docs/capturas/${index + 1}.png`,
    );
    const ficha = buildFicha(input, placeholders);
    fieldErrors = validateFicha(ficha);
    const shotError = screenshotsError();
    if (shotError !== null) {
      fieldErrors["screenshots"] = shotError;
    }

    if (Object.keys(fieldErrors).length > 0) {
      render();
      return;
    }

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

    const data = new FormData();
    data.set("catalog", JSON.stringify(formPayload(input)));
    data.set(
      "zip",
      new File([zip.bytes as unknown as BlobPart], zip.name, {
        type: "application/zip",
      }),
    );
    for (const item of screenshots) {
      data.append("screenshot", item.file, item.file.name);
    }
    if (input.type === "graphics" || input.type === "audio") {
      data.set("version", version.trim() === "" ? "1.0" : version.trim());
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
    sent = true;
    success = {
      issueUrl,
      version: false,
      code,
    };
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
        token: sessions.current()?.token ?? null,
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

  function isDirty(): boolean {
    if (dirty) {
      return true;
    }
    for (const field of Object.keys(fields) as Array<keyof typeof fields>) {
      const element = renderedRoot?.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(`[data-field="${field}"]`);
      if (element !== undefined && element !== null && element.value !== "") {
        return true;
      }
    }
    return (
      fields.name !== "" ||
      fields.description !== "" ||
      fields.tags !== "" ||
      fields.credits !== "" ||
      fields.license !== "" ||
      fields.website !== "" ||
      includes.length > 0 ||
      zipFile !== null ||
      screenshots.length > 0 ||
      mode !== "new" ||
      resourceId !== ""
    );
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
        return true;
      }
      pendingProceed = proceed;
      if (!confirming) {
        confirming = true;
        void ctx.ui
          .showConfirmDialog({
            title: tr("Discard the submission"),
            message: tr("If you leave, what you have filled in will be lost."),
            confirmLabel: tr("Discard"),
            cancelLabel: tr("Keep editing"),
          })
          .then((confirmed) => {
            confirming = false;
            const run = pendingProceed;
            pendingProceed = null;
            if (confirmed && !disposed) {
              run?.();
            }
          })
          .catch(() => {
            confirming = false;
            pendingProceed = null;
          });
      }
      return false;
    },
  };
}
