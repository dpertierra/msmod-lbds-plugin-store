import { mountStoreView } from "./store-view.js";
import type { Store } from "./store.js";
import type { ModContext } from "./vendor/mod-api.js";

export type StoreTab = "store" | "submit";

export interface StoreDialog {
  open(tab?: StoreTab): void;
  dispose(): void;
}

interface ActiveView {
  dispose(): void;
  requestClose(): boolean;
}

const TABS: readonly StoreTab[] = ["store", "submit"];

const TAB_TITLES: Record<StoreTab, string> = {
  store: "Tienda",
  submit: "Enviar",
};

function mountSubmit(panel: HTMLElement): ActiveView {
  const doc = panel.ownerDocument;
  const empty = doc.createElement("p");
  empty.className = "ms-empty";
  empty.textContent = "Aquí podrás enviar tus recursos al catálogo.";
  panel.append(empty);

  return {
    dispose(): void {
      panel.replaceChildren();
    },
    requestClose(): boolean {
      return true;
    },
  };
}

export function createStoreDialog(
  ctx: ModContext,
  store: Store,
): StoreDialog {
  let active: StoreTab = "store";
  let mounted = false;
  let closeHandle: { close(): void } | null = null;
  let root: HTMLElement | null = null;
  let panelHost: HTMLElement | null = null;
  let activeView: ActiveView | null = null;
  let tabs: Record<StoreTab, HTMLButtonElement> | null = null;

  function updateTabs(): void {
    if (tabs === null) {
      return;
    }
    for (const tab of TABS) {
      const selected = tab === active;
      tabs[tab].setAttribute("aria-selected", String(selected));
      tabs[tab].tabIndex = selected ? 0 : -1;
    }
  }

  function selectTab(tab: StoreTab): boolean {
    if (tab === active && activeView !== null) {
      updateTabs();
      return true;
    }

    const current = activeView;
    if (current !== null && !current.requestClose()) {
      return false;
    }
    current?.dispose();
    activeView = null;
    panelHost?.remove();
    panelHost = null;

    active = tab;
    updateTabs();

    if (root === null) {
      return true;
    }

    const doc = root.ownerDocument;
    const panel = doc.createElement("div");
    panel.className = "lbds-tabpanel";
    panel.id = `lbds-panel-${tab}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", `lbds-tab-${tab}`);
    root.append(panel);
    panelHost = panel;

    activeView =
      tab === "store" ? mountStoreView(ctx, store, panel) : mountSubmit(panel);
    return true;
  }

  function buildTabs(doc: Document): HTMLElement {
    const tablist = doc.createElement("div");
    tablist.className = "lbds-tabs";
    tablist.setAttribute("role", "tablist");

    const buttons = {} as Record<StoreTab, HTMLButtonElement>;
    for (const tab of TABS) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "lbds-tab";
      button.id = `lbds-tab-${tab}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", `lbds-panel-${tab}`);
      button.textContent = TAB_TITLES[tab];
      button.addEventListener("click", () => {
        selectTab(tab);
      });
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }
        event.preventDefault();
        const next: StoreTab = tab === "store" ? "submit" : "store";
        if (selectTab(next)) {
          buttons[next].focus();
        }
      });
      buttons[tab] = button;
      tablist.append(button);
    }

    tabs = buttons;
    return tablist;
  }

  function teardown(): void {
    activeView?.dispose();
    activeView = null;
    panelHost?.remove();
    panelHost = null;
    root?.remove();
    root = null;
    tabs = null;
    mounted = false;
    closeHandle = null;
  }

  function open(tab: StoreTab = "store"): void {
    if (mounted) {
      if (tab !== active) {
        selectTab(tab);
      }
      return;
    }

    active = tab;
    closeHandle = ctx.ui.showCustomDialog({
      title: "Tienda LBDS",
      width: "min(1100px, 92vw)",
      height: "min(760px, 88vh)",
      render(body: HTMLElement): () => void {
        mounted = true;
        const doc = body.ownerDocument;
        root = doc.createElement("div");
        root.className = "lbds-store-dialog";
        body.replaceChildren(root);
        root.append(buildTabs(doc));
        selectTab(active);
        return () => {
          teardown();
        };
      },
      onCloseRequest(): void {
        const view = activeView;
        if (view === null || view.requestClose()) {
          closeHandle?.close();
        }
      },
    });
  }

  function dispose(): void {
    if (!mounted) {
      return;
    }
    const handle = closeHandle;
    mounted = false;
    closeHandle = null;
    teardown();
    handle?.close();
  }

  return { open, dispose };
}
