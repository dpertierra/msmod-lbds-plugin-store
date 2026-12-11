import { resourceStatus, runResourceAction, statusView } from "@la-base-de-sky/catalog-core";
import type { ActionKind, ProjectState } from "@la-base-de-sky/catalog-core";
import type { Resource, ResourceType } from "@la-base-de-sky/catalog-schema";

import { createDialogUi } from "./dialog.js";
import { filterResources } from "./filters.js";
import type { StatusFilter, TypeFilter } from "./filters.js";
import { ensureStyles } from "./styles.js";
import type { Store, StoreSnapshot } from "./store.js";
import type { Disposable, ModContext } from "./vendor/mod-api.js";

export const PANEL_ID = "lbds-store";

const NOT_LBDS =
  "Este proyecto no es de La Base de Sky. La tienda solo funciona con proyectos de LBDS.";
const NO_PROJECT =
  "No hay ningún proyecto abierto. Abre un proyecto de La Base de Sky para usar la tienda.";
const NO_RESULTS = "No hay recursos que coincidan con la búsqueda.";
const LOADING = "Cargando catálogo…";

const TYPE_LABELS: Record<ResourceType, string> = {
  plugin: "Plugin",
  graphics: "Gráficos",
  audio: "Audio",
  external: "Herramienta externa",
};

const ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8l8-4 8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/></svg>';

export interface StorePanel {
  dispose(): void;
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

function createSelect(
  doc: Document,
  options: ReadonlyArray<{ value: string; label: string }>,
): HTMLSelectElement {
  const select = doc.createElement("select");
  for (const option of options) {
    const entry = doc.createElement("option");
    entry.value = option.value;
    entry.textContent = option.label;
    select.append(entry);
  }
  return select;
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
  return count === 1 ? "1 recurso" : `${count} recursos`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function mount(ctx: ModContext, store: Store, host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  host.classList.add("lbds-store");

  const filters = {
    query: "",
    status: "all" as StatusFilter,
    type: "all" as TypeFilter,
  };
  let actionBusy = false;

  const header = doc.createElement("header");
  header.className = "lbds-header";
  const headerText = doc.createElement("div");
  headerText.className = "lbds-header-text";
  const projectName = doc.createElement("div");
  projectName.className = "lbds-project";
  const version = doc.createElement("div");
  version.className = "lbds-version";
  headerText.append(projectName, version);
  const refresh = createButton(doc, "Actualizar lista", "ms-btn");
  refresh.addEventListener("click", () => {
    void store.load();
  });
  header.append(headerText, refresh);

  const search = doc.createElement("input");
  search.type = "search";
  search.placeholder = "Nombre, descripción, etiqueta o autor";
  search.autocomplete = "off";
  search.addEventListener("input", () => {
    filters.query = search.value;
    render();
  });

  const statusSelect = createSelect(doc, [
    { value: "all", label: "Todos" },
    { value: "installed", label: "Instalados" },
    { value: "update", label: "Con actualización" },
    { value: "not-installed", label: "No instalados" },
  ]);
  statusSelect.addEventListener("change", () => {
    filters.status = statusSelect.value as StatusFilter;
    render();
  });

  const typeSelect = createSelect(doc, [
    { value: "all", label: "Todos" },
    { value: "plugin", label: "Plugins" },
    { value: "graphics", label: "Gráficos" },
    { value: "audio", label: "Audio" },
  ]);
  typeSelect.addEventListener("change", () => {
    filters.type = typeSelect.value as TypeFilter;
    render();
  });

  const toolbar = doc.createElement("div");
  toolbar.className = "ms-toolbar lbds-filters";
  toolbar.append(
    createField(doc, "Buscar", search, "lbds-search"),
    createField(doc, "Estado", statusSelect),
    createField(doc, "Tipo", typeSelect),
  );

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
    const retry = createButton(doc, "Reintentar", "ms-btn");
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
    const view = statusView(resource, resourceStatus(resource, state));

    const card = doc.createElement("article");
    card.className = "ms-card lbds-card";

    const head = doc.createElement("div");
    head.className = "lbds-card-head";
    const title = doc.createElement("h3");
    title.className = "lbds-card-title";
    title.textContent = resource.name;
    head.append(title);
    if (view.badge !== null) {
      const badge = doc.createElement("span");
      badge.className = `ms-badge ${view.state === "update" ? "accent" : "success"}`;
      badge.textContent = view.badge;
      head.append(badge);
    }
    card.append(head);

    const metaParts = [TYPE_LABELS[resource.type]];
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
      resource.description === "" ? "Sin descripción" : resource.description;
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
    const web = createButton(doc, "Ver en la web", "ms-btn ghost");
    web.addEventListener("click", () => {
      void ctx.ui.openUrl(resourceUrl(resource));
    });
    actions.append(web);
    card.append(actions);

    return card;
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
    render();
    const ui = createDialogUi(ctx);
    try {
      const outcome = await runResourceAction(
        {
          fs: store.fs,
          catalog: snapshot.catalog,
          state: snapshot.projectState,
          download: async (resource: Resource): Promise<Uint8Array> => {
            const url = resource.release?.zip.url;
            if (url === undefined) {
              throw new Error("Este recurso no tiene ZIP.");
            }
            const response = await fetch(url);
            if (!response.ok) {
              throw new Error(
                `No se pudo descargar el recurso (HTTP ${response.status}).`,
              );
            }
            return new Uint8Array(await response.arrayBuffer());
          },
          refresh: async (): Promise<void> => {
            await store.reloadProjectState();
          },
          ui,
          installerName: "la tienda",
          debugButtonLabel: "Ejecutar en modo debug",
        },
        id,
        kind,
      );

      await ctx.plugins.refresh();

      if (outcome.runDebug) {
        const status = await ctx.editor.runGame();
        if (status === "already_running") {
          ctx.ui.showToast({
            message:
              "El juego ya está abierto: ciérralo y vuelve a abrirlo en modo debug.",
            level: "warn",
          });
        }
      }
    } catch (error) {
      ctx.log.warn("La acción de la Tienda LBDS ha fallado", error);
      ctx.ui.showToast({
        message: `La acción no se ha completado: ${errorMessage(error)}`,
        level: "error",
      });
    } finally {
      ui.close();
      actionBusy = false;
      render();
    }
  }

  function render(): void {
    const snapshot: StoreSnapshot = store.snapshot;
    projectName.textContent = snapshot.projectName ?? "Sin proyecto";
    version.textContent =
      snapshot.lbdsVersion === null
        ? "Versión de LBDS desconocida"
        : `LBDS ${snapshot.lbdsVersion}`;
    refresh.disabled = snapshot.loading || actionBusy;

    message.replaceChildren();
    list.replaceChildren();
    count.hidden = true;

    if (snapshot.gameRoot === null) {
      showNotice(NO_PROJECT);
      return;
    }
    if (snapshot.loaded && !snapshot.isLbdsProject) {
      showNotice(NOT_LBDS);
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
      showEmpty(LOADING);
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
      showEmpty(NO_RESULTS);
      return;
    }
    for (const resource of visible) {
      list.append(createCard(resource, snapshot.projectState));
    }
  }

  const unsubscribe = store.subscribe(render);
  void store.load();
  render();

  const timer = setInterval(() => {
    if (ctx.editor.gameRoot() !== store.snapshot.gameRoot) {
      void store.load();
    }
  }, 2000);

  return () => {
    unsubscribe();
    clearInterval(timer);
    host.classList.remove("lbds-store");
    host.replaceChildren();
  };
}

export function registerStorePanel(ctx: ModContext, store: Store): StorePanel {
  let unmount: (() => void) | null = null;

  const panel: Disposable = ctx.ui.registerPanel({
    id: PANEL_ID,
    title: "Tienda LBDS",
    icon: ICON,
    defaultPosition: "right",
    defaultSize: { width: 520, height: 640 },
    render(host: HTMLElement) {
      unmount?.();
      const cleanup = mount(ctx, store, host);
      unmount = cleanup;
      return () => {
        cleanup();
        if (unmount === cleanup) {
          unmount = null;
        }
      };
    },
  });

  const toolbar: Disposable | undefined = ctx.ui.registerToolbarButton?.({
    id: "lbds-store-toolbar",
    icon: ICON,
    tooltip: "Tienda LBDS",
    handler: () => {
      ctx.ui.openPanel(PANEL_ID);
    },
  });

  return {
    dispose(): void {
      unmount?.();
      unmount = null;
      toolbar?.dispose();
      panel.dispose();
    },
  };
}
