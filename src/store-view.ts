import {
  extractInstallFiles,
  inspectZip,
  resourceStatus,
  runResourceAction,
  statusView,
} from "@la-base-de-sky/catalog-core";
import type { ActionKind, ProjectState } from "@la-base-de-sky/catalog-core";
import type { Resource, ResourceType } from "@la-base-de-sky/catalog-schema";

import { aiBadgeLabel, hasAi } from "./ai.js";
import { createSheetUi } from "./dialog.js";
import { filterResources } from "./filters.js";
import type { SortOrder, StatusFilter, TypeFilter } from "./filters.js";
import { tr } from "./i18n.js";
import { createResourceDetail } from "./resource-detail.js";
import { ensureStyles } from "./styles.js";
import type { Store, StoreSnapshot } from "./store.js";
import type { ModContext } from "./vendor/mod-api.js";

function typeLabel(type: ResourceType): string {
  switch (type) {
    case "plugin":
      return tr("Plugin");
    case "graphics":
      return tr("Graphics");
    case "audio":
      return tr("Audio");
    case "external":
      return tr("External tool");
  }
}

function createButton(
  doc: Document,
  label: string,
  className: string,
): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  return button;
}

function setSelectOptions(
  select: HTMLSelectElement,
  options: ReadonlyArray<{ value: string; label: string }>,
): void {
  const value = select.value;
  select.replaceChildren();
  for (const option of options) {
    const entry = select.ownerDocument.createElement("option");
    entry.value = option.value;
    entry.textContent = option.label;
    select.append(entry);
  }
  // A select whose value matches no option (the initial "" before the
  // first render) shows blank in the editor. Fall back to the first option.
  select.value = options.some((option) => option.value === value)
    ? value
    : (options[0]?.value ?? "");
}

function createSelect(
  doc: Document,
  options: ReadonlyArray<{ value: string; label: string }> = [],
): HTMLSelectElement {
  const select = doc.createElement("select");
  setSelectOptions(select, options);
  return select;
}

function setFieldLabel(field: HTMLLabelElement, label: string): void {
  const caption = field.querySelector(".ms-label");
  if (caption !== null) {
    caption.textContent = label;
  }
}

function createField(
  doc: Document,
  label: string,
  control: HTMLElement,
  className = "",
): HTMLLabelElement {
  const field = doc.createElement("label");
  field.className = `ms-field ${className}`.trim();
  const caption = doc.createElement("span");
  caption.className = "ms-label";
  caption.textContent = label;
  field.append(caption, control);
  return field;
}

function createNotice(
  doc: Document,
  text: string,
  variant?: "danger" | "warning",
): HTMLElement {
  const notice = doc.createElement("div");
  notice.className = variant === undefined ? "ms-notice" : `ms-notice ${variant}`;
  notice.textContent = text;
  return notice;
}

function resourceUrl(resource: Resource): string {
  return `https://recursos.labasedesky.es/recurso/${encodeURIComponent(resource.id)}/`;
}

function countLabel(count: number): string {
  return count === 1
    ? tr("1 resource")
    : tr("{count} resources", { count });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function mountStoreView(
  ctx: ModContext,
  store: Store,
  host: HTMLElement,
): {
  dispose(): void;
  relocalize(): void;
  requestClose(proceed: () => void): boolean;
} {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  host.classList.add("lbds-store");

  let downloadedZip: Uint8Array | null = null;
  let extractedZip: Uint8Array | null = null;
  let extractedFiles: Map<string, Uint8Array> | null = null;

  async function loadPreview(
    path: string,
  ): Promise<{ current: Uint8Array; incoming: Uint8Array } | null> {
    const zip = downloadedZip;
    if (zip === null) {
      return null;
    }
    if (extractedZip !== zip) {
      extractedZip = zip;
      extractedFiles = null;
      const inspection = inspectZip(zip);
      if (inspection.ok) {
        extractedFiles = extractInstallFiles(zip, inspection);
      }
    }
    const incoming = extractedFiles?.get(path);
    if (incoming === undefined) {
      return null;
    }
    const current = await store.fs.readFile(path);
    if (current === null) {
      return null;
    }
    return { current, incoming };
  }

  const sheet = createSheetUi(host, { loadPreview });

  const filters = {
    query: "",
    status: "all" as StatusFilter,
    type: "all" as TypeFilter,
    sort: "name" as SortOrder,
    hideAi: false,
  };
  let actionBusy = false;
  let detailResourceId: string | null = null;
  let detailLayer: HTMLElement | null = null;
  let detailReturnFocus: HTMLElement | null = null;

  const header = doc.createElement("header");
  header.className = "lbds-header";
  const headerText = doc.createElement("div");
  headerText.className = "lbds-header-text";
  const projectName = doc.createElement("div");
  projectName.className = "lbds-project";
  const version = doc.createElement("div");
  version.className = "lbds-version";
  headerText.append(projectName, version);
  const refresh = createButton(doc, "", "ms-btn");
  refresh.addEventListener("click", () => {
    void store.load();
  });
  header.append(headerText, refresh);

  const search = doc.createElement("input");
  search.type = "search";
  search.placeholder = "";
  search.autocomplete = "off";
  search.addEventListener("input", () => {
    filters.query = search.value;
    render();
  });

  const statusSelect = createSelect(doc);
  statusSelect.addEventListener("change", () => {
    filters.status = statusSelect.value as StatusFilter;
    render();
  });

  const typeSelect = createSelect(doc);
  typeSelect.addEventListener("change", () => {
    filters.type = typeSelect.value as TypeFilter;
    render();
  });

  const sortSelect = createSelect(doc);
  sortSelect.addEventListener("change", () => {
    filters.sort = sortSelect.value as SortOrder;
    render();
  });

  const aiFilter = doc.createElement("input");
  aiFilter.type = "checkbox";
  aiFilter.setAttribute("role", "switch");
  aiFilter.id = "lbds-ai-filter";
  aiFilter.addEventListener("change", () => {
    filters.hideAi = aiFilter.checked;
    render();
  });
  const aiFilterLabel = doc.createElement("label");
  aiFilterLabel.className = "ms-checkbox lbds-ai-filter";
  aiFilterLabel.htmlFor = "lbds-ai-filter";
  const aiFilterText = doc.createElement("span");
  aiFilterLabel.append(aiFilter, aiFilterText);

  const searchField = createField(doc, "", search, "lbds-search");
  const statusField = createField(doc, "", statusSelect);
  const typeField = createField(doc, "", typeSelect);
  const sortField = createField(doc, "", sortSelect);
  const toolbar = doc.createElement("div");
  toolbar.className = "ms-toolbar lbds-filters";
  toolbar.append(searchField, statusField, typeField, sortField, aiFilterLabel);

  const count = doc.createElement("p");
  count.className = "lbds-count";

  const message = doc.createElement("div");
  message.className = "lbds-message";

  const list = doc.createElement("div");
  list.className = "lbds-list";

  host.append(header, toolbar, count, message, list);

  function showNotice(text: string, variant?: "danger" | "warning"): void {
    message.replaceChildren(createNotice(doc, text, variant));
  }

  function showRetry(text: string): void {
    const notice = createNotice(doc, text, "danger");
    const retry = createButton(doc, tr("Retry"), "ms-btn");
    retry.addEventListener("click", () => {
      void store.load();
    });
    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-retry";
    wrapper.append(notice, retry);
    message.replaceChildren(wrapper);
  }

  function showEmpty(text: string): void {
    const empty = doc.createElement("p");
    empty.className = "ms-empty";
    empty.textContent = text;
    list.replaceChildren(empty);
  }

  function createCard(
    resource: Resource,
    state: ProjectState,
  ): HTMLElement {
    const view = statusView(resource, resourceStatus(resource, state), {
      installerName: tr("the store"),
    });

    const card = doc.createElement("article");
    card.className = "ms-card lbds-card";

    const head = doc.createElement("div");
    head.className = "lbds-card-head";
    const title = doc.createElement("h3");
    title.className = "lbds-card-title";
    const open = createButton(doc, resource.name, "lbds-card-open");
    open.title = resource.name;
    open.addEventListener("click", () => {
      detailReturnFocus = open;
      openDetail(resource.id);
    });
    title.append(open);
    head.append(title);
    if (hasAi(resource)) {
      const aiBadge = doc.createElement("span");
      aiBadge.className = "ms-badge lbds-ai-badge ai-badge";
      aiBadge.textContent = aiBadgeLabel();
      head.append(aiBadge);
    }
    if (view.badge !== null) {
      const badge = doc.createElement("span");
      badge.className = `ms-badge ${view.state === "update" ? "accent" : "success"}`;
      badge.textContent = view.badge;
      head.append(badge);
    }
    card.append(head);

    const metaParts = [typeLabel(resource.type)];
    if (resource.release !== null) {
      metaParts.push(resource.release.tag);
    }
    const meta = doc.createElement("p");
    meta.className = "lbds-card-meta";
    meta.textContent = metaParts.join(" · ");
    card.append(meta);

    const description = doc.createElement("p");
    description.className =
      resource.description === ""
        ? "lbds-card-description lbds-muted"
        : "lbds-card-description";
    description.textContent =
      resource.description === "" ? tr("No description") : resource.description;
    card.append(description);

    if (view.label !== "") {
      const label = doc.createElement("p");
      label.className = "lbds-card-label";
      label.textContent = view.label;
      card.append(label);
    }
    if (view.note !== null) {
      const note = doc.createElement("p");
      note.className = "lbds-card-note";
      note.textContent = view.note;
      card.append(note);
    }

    const actions = doc.createElement("div");
    actions.className = "lbds-card-actions";
    view.actions.forEach((action, index) => {
      const button = createButton(
        doc,
        action.text,
        index === 0 ? "ms-btn primary" : "ms-btn",
      );
      button.disabled = actionBusy;
      button.addEventListener("click", () => {
        void runAction(resource.id, action.kind);
      });
      actions.append(button);
    });
    const web = createButton(
      doc,
      tr("View on the web"),
      "ms-btn ghost lbds-card-web",
    );
    web.addEventListener("click", () => {
      void ctx.ui.openUrl(resourceUrl(resource));
    });
    actions.append(web);
    card.append(actions);

    return card;
  }

  function closeDetail(): void {
    if (detailLayer !== null) {
      detailLayer.remove();
      detailLayer = null;
    }
    detailResourceId = null;
    const target = detailReturnFocus;
    detailReturnFocus = null;
    if (target !== null && target.isConnected) {
      target.focus();
    }
  }

  function renderDetail(): void {
    if (detailResourceId === null || detailLayer === null) {
      return;
    }
    const snapshot = store.snapshot;
    const resource = snapshot.catalog?.resources.find(
      (item) => item.id === detailResourceId,
    );
    if (resource === undefined || snapshot.projectState === null) {
      closeDetail();
      return;
    }
    const content = createResourceDetail(
      detailLayer.ownerDocument,
      resource,
      snapshot.projectState,
      {
        onBack: closeDetail,
        openUrl: (url) => {
          void ctx.ui.openUrl(url);
        },
        onAction: (kind) => {
          void runAction(resource.id, kind);
        },
        actionBusy,
      },
    );
    detailLayer.replaceChildren(content);
  }

  function openDetail(id: string): void {
    const snapshot = store.snapshot;
    const resource = snapshot.catalog?.resources.find((item) => item.id === id);
    if (resource === undefined || snapshot.projectState === null) {
      return;
    }
    if (detailLayer !== null) {
      detailLayer.remove();
      detailLayer = null;
    }
    detailResourceId = id;
    const layer = doc.createElement("div");
    layer.className = "lbds-sheet lbds-detail";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", "lbds-detail-title");
    layer.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeDetail();
      }
    });
    detailLayer = layer;
    host.append(layer);
    renderDetail();
    const title = layer.querySelector<HTMLElement>("#lbds-detail-title");
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
  }

  async function runAction(id: string, kind: ActionKind): Promise<void> {
    if (actionBusy) {
      return;
    }
    const snapshot = store.snapshot;
    if (snapshot.catalog === null || snapshot.projectState === null) {
      return;
    }

    actionBusy = true;
    downloadedZip = null;
    extractedZip = null;
    extractedFiles = null;
    render();
    const ui = sheet;
    try {
      const outcome = await runResourceAction(
        {
          fs: store.fs,
          catalog: snapshot.catalog,
          state: snapshot.projectState,
          download: async (resource: Resource): Promise<Uint8Array> => {
            const url = resource.release?.zip.url;
            if (url === undefined) {
              throw new Error(tr("This resource has no ZIP."));
            }
            const response = await fetch(url);
            if (!response.ok) {
              throw new Error(
                tr("Could not download the resource (HTTP {status}).", {
                  status: response.status,
                }),
              );
            }
            const bytes = new Uint8Array(await response.arrayBuffer());
            downloadedZip = bytes;
            return bytes;
          },
          refresh: async (): Promise<void> => {
            await store.reloadProjectState();
          },
          ui,
          installerName: tr("the store"),
          debugButtonLabel: tr("Run in debug mode"),
        },
        id,
        kind,
      );

      await ctx.plugins.refresh();

      if (outcome.runDebug) {
        const status = await ctx.editor.runGame();
        if (status === "already_running") {
          ctx.ui.showToast({
            message: tr(
              "The game is already open: close it and open it again in debug mode.",
            ),
            level: "warn",
          });
        }
      }
    } catch (error) {
      ctx.log.warn("La acción de la Tienda LBDS ha fallado", error);
      ctx.ui.showToast({
        message: tr("The action could not be completed: {error}", {
          error: errorMessage(error),
        }),
        level: "error",
      });
    } finally {
      ui.close();
      downloadedZip = null;
      extractedZip = null;
      extractedFiles = null;
      actionBusy = false;
      render();
    }
  }

  function render(): void {
    const snapshot: StoreSnapshot = store.snapshot;
    refresh.textContent = tr("Refresh list");
    refresh.disabled = snapshot.loading || actionBusy;
    search.placeholder = tr("Name, description, tag or author");
    setFieldLabel(searchField, tr("Search"));
    setFieldLabel(statusField, tr("Status"));
    setFieldLabel(typeField, tr("Type"));
    setFieldLabel(sortField, tr("Order by"));
    aiFilterText.textContent = tr("Hide AI content");
    aiFilter.checked = filters.hideAi;
    setSelectOptions(statusSelect, [
      { value: "all", label: tr("All") },
      { value: "installed", label: tr("Installed") },
      { value: "update", label: tr("With update") },
      { value: "not-installed", label: tr("Not installed") },
    ]);
    setSelectOptions(typeSelect, [
      { value: "all", label: tr("All") },
      { value: "plugin", label: tr("Plugins") },
      { value: "graphics", label: tr("Graphics") },
      { value: "audio", label: tr("Audio") },
    ]);
    setSelectOptions(sortSelect, [
      { value: "name", label: tr("Name (A-Z)") },
      { value: "recent", label: tr("Most recent") },
    ]);
    sortSelect.value = filters.sort;
    projectName.textContent = snapshot.projectName ?? tr("No project");
    version.textContent =
      snapshot.lbdsVersion === null
        ? tr("Unknown LBDS version")
        : `LBDS ${snapshot.lbdsVersion}`;

    message.replaceChildren();
    list.replaceChildren();
    count.hidden = true;

    if (snapshot.gameRoot === null) {
      showNotice(
        tr(
          "No project is open. Open a La Base de Sky project to use the store.",
        ),
      );
      return;
    }
    if (snapshot.loaded && !snapshot.isLbdsProject) {
      showNotice(
        tr(
          "This project is not from La Base de Sky. The store only works with LBDS projects.",
        ),
      );
      return;
    }
    if (snapshot.catalogError !== null) {
      showRetry(snapshot.catalogError);
      return;
    }
    if (snapshot.projectStateError !== null) {
      showRetry(snapshot.projectStateError);
      return;
    }
    if (snapshot.catalog === null || snapshot.projectState === null) {
      showEmpty(tr("Loading catalog…"));
      return;
    }

    const visible = filterResources(
      snapshot.catalog.resources,
      snapshot.projectState,
      filters,
    );
    count.hidden = false;
    count.textContent = countLabel(visible.length);

    if (visible.length === 0) {
      showEmpty(tr("No resources match the search."));
      return;
    }
    for (const resource of visible) {
      list.append(createCard(resource, snapshot.projectState));
    }
    renderDetail();
  }

  const unsubscribe = store.subscribe(render);
  void store.load();
  render();

  const timer = setInterval(() => {
    if (ctx.editor.gameRoot() !== store.snapshot.gameRoot) {
      void store.load();
    }
  }, 2000);

  return {
    relocalize(): void {
      render();
    },
    dispose(): void {
      unsubscribe();
      clearInterval(timer);
      sheet.close();
      detailLayer?.remove();
      detailLayer = null;
      detailResourceId = null;
      detailReturnFocus = null;
      host.classList.remove("lbds-store");
      host.replaceChildren();
    },
    requestClose(_proceed: () => void): boolean {
      if (sheet.isOpen()) {
        return sheet.requestClose();
      }
      if (detailLayer !== null) {
        closeDetail();
        return false;
      }
      return true;
    },
  };
}
