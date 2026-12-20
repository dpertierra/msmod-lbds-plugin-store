import { createAssetStore } from "./asset-store.js";
import { tr } from "./i18n.js";
import { mountKecleonView } from "./kecleon-view.js";
import { createManagementCodeStore } from "./management-code.js";
import type { ManagementCodeStore } from "./management-code.js";
import { mountMyView } from "./my-view.js";
import { createSessionStore } from "./session-store.js";
import type { SessionStore } from "./session-store.js";
import { mountStoreView } from "./store-view.js";
import { mountSubmitView } from "./submit-view.js";
import type { Store } from "./store.js";
import { installTextUndo } from "./text-undo.js";
import type { ModContext } from "./vendor/mod-api.js";

export type StoreTab = "store" | "kecleon" | "submit" | "mine";

export interface StoreDialog {
  open(tab?: StoreTab): void;
  relocalize(): void;
  dispose(): void;
}

interface ActiveView {
  dispose(): void;
  relocalize(): void;
  requestClose(proceed: () => void): boolean;
}

const TABS: readonly StoreTab[] = ["store", "kecleon", "submit", "mine"];

function tabTitle(tab: StoreTab): string {
  switch (tab) {
    case "store":
      return tr("Store");
    case "kecleon":
      return tr("El Rincón de Kecleon");
    case "submit":
      return tr("Submit");
    case "mine":
      return tr("My resources");
  }
}

export function createStoreDialog(
  ctx: ModContext,
  store: Store,
  sessions: SessionStore = createSessionStore(ctx),
  codes: ManagementCodeStore = createManagementCodeStore(ctx),
): StoreDialog {
  void sessions.load();
  void codes.load();
  const assets = createAssetStore();

  function canOpenMine(): boolean {
    return sessions.current() !== null || codes.current() !== null;
  }

  let active: StoreTab = "store";
  let mounted = false;
  let closeHandle: { close(): void } | null = null;
  let root: HTMLElement | null = null;
  let removeTextUndo: (() => void) | null = null;
  let panelHost: HTMLElement | null = null;
  let activeView: ActiveView | null = null;
  let tablist: HTMLElement | null = null;
  let tabs: Partial<Record<StoreTab, HTMLButtonElement>> | null = null;
  let initialVersionFor: string | null = null;
  let pendingAssetEditId: string | null = null;
  let sessionExpired = false;

  function visibleTabs(): StoreTab[] {
    return canOpenMine()
      ? ["store", "kecleon", "submit", "mine"]
      : ["store", "kecleon", "submit"];
  }

  function updateTabs(): void {
    if (tabs === null) {
      return;
    }
    for (const tab of visibleTabs()) {
      const button = tabs[tab];
      if (button === undefined) {
        continue;
      }
      const selected = tab === active;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }

  function switchTo(tab: StoreTab): void {
    activeView?.dispose();
    activeView = null;
    panelHost?.remove();
    panelHost = null;

    active = tab;
    updateTabs();

    if (root === null) {
      return;
    }

    const doc = root.ownerDocument;
    const panel = doc.createElement("div");
    panel.className = "lbds-tabpanel";
    panel.id = `lbds-panel-${tab}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", `lbds-tab-${tab}`);
    root.append(panel);
    panelHost = panel;

    if (tab === "store") {
      activeView = mountStoreView(ctx, store, panel);
    } else if (tab === "kecleon") {
      activeView = mountKecleonView(ctx, store, assets, panel, {
        sessions,
        onEditAsset(assetId: string): void {
          pendingAssetEditId = assetId;
          if (!selectTab("mine")) {
            pendingAssetEditId = null;
          }
        },
      });
    } else if (tab === "submit") {
      const options = {
        initialVersionFor: initialVersionFor ?? undefined,
        sessionExpired,
        managementCodes: codes,
        assets,
      };
      initialVersionFor = null;
      sessionExpired = false;
      activeView = mountSubmitView(ctx, store, sessions, panel, options);
    } else {
      const openAssetEditId = pendingAssetEditId ?? undefined;
      pendingAssetEditId = null;
      activeView = mountMyView(ctx, sessions, panel, {
        onUploadVersion(resourceId: string): void {
          initialVersionFor = resourceId;
          selectTab("submit");
        },
        managementCodes: codes,
        assets,
        openAssetEditId,
      });
    }
  }

  function selectTab(requested: StoreTab): boolean {
    const tab: StoreTab =
      requested === "mine" && !canOpenMine() ? "submit" : requested;

    if (tab === active && activeView !== null) {
      updateTabs();
      return true;
    }

    const current = activeView;
    const proceed = (): void => {
      if (current === null || activeView !== current) {
        return;
      }
      switchTo(tab);
      tabs?.[tab]?.focus();
    };
    if (current !== null && !current.requestClose(proceed)) {
      return false;
    }
    switchTo(tab);
    return true;
  }

  function renderTabs(): void {
    if (tablist === null) {
      return;
    }
    const doc = tablist.ownerDocument;
    const visible = visibleTabs();
    const buttons: Partial<Record<StoreTab, HTMLButtonElement>> = {};
    tablist.replaceChildren();

    for (const tab of TABS) {
      if (!visible.includes(tab)) {
        continue;
      }
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "lbds-tab";
      button.id = `lbds-tab-${tab}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", `lbds-panel-${tab}`);
      button.textContent = tabTitle(tab);
      button.addEventListener("click", () => {
        selectTab(tab);
      });
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }
        event.preventDefault();
        const order = visibleTabs();
        const index = order.indexOf(tab);
        if (index < 0) {
          return;
        }
        const step = event.key === "ArrowRight" ? 1 : -1;
        const next = order[(index + step + order.length) % order.length];
        if (next === undefined) {
          return;
        }
        if (selectTab(next)) {
          tabs?.[next]?.focus();
        }
      });
      buttons[tab] = button;
      tablist.append(button);
    }

    tabs = buttons;
    updateTabs();
  }

  function buildTabs(doc: Document): HTMLElement {
    const bar = doc.createElement("div");
    bar.className = "lbds-tabs";
    bar.setAttribute("role", "tablist");
    tablist = bar;
    renderTabs();
    return bar;
  }

  const unsubscribeSessions = sessions.subscribe(() => {
    const lost = !canOpenMine();
    const wasMine = active === "mine";
    renderTabs();
    if (lost && wasMine && mounted) {
      sessionExpired = true;
      selectTab("submit");
    }
  });

  const unsubscribeCodes = codes.subscribe(() => {
    const lost = !canOpenMine();
    const wasMine = active === "mine";
    renderTabs();
    if (lost && wasMine && mounted) {
      selectTab("submit");
    }
  });

  function teardown(): void {
    activeView?.dispose();
    activeView = null;
    panelHost?.remove();
    panelHost = null;
    removeTextUndo?.();
    removeTextUndo = null;
    root?.remove();
    root = null;
    tablist = null;
    tabs = null;
    mounted = false;
    closeHandle = null;
  }

  function open(requested: StoreTab = "store"): void {
    const tab: StoreTab =
      requested === "mine" && !canOpenMine() ? "submit" : requested;

    if (mounted) {
      if (tab !== active) {
        selectTab(tab);
      }
      return;
    }

    active = tab;
    closeHandle = ctx.ui.showCustomDialog({
      title: tr("LBDS Store"),
      width: "min(1100px, 92vw)",
      height: "min(760px, 88vh)",
      render(body: HTMLElement): () => void {
        mounted = true;
        const doc = body.ownerDocument;
        root = doc.createElement("div");
        root.className = "lbds-store-dialog";
        body.replaceChildren(root);
        removeTextUndo = installTextUndo(root);
        root.append(buildTabs(doc));
        selectTab(active);
        return () => {
          teardown();
        };
      },
      onCloseRequest(): void {
        const view = activeView;
        if (view === null) {
          closeHandle?.close();
          return;
        }
        if (
          view.requestClose(() => {
            closeHandle?.close();
          })
        ) {
          closeHandle?.close();
        }
      },
    });
  }

  function relocalize(): void {
    if (!mounted) {
      return;
    }
    renderTabs();
    activeView?.relocalize();
  }

  function dispose(): void {
    unsubscribeSessions();
    unsubscribeCodes();
    if (!mounted) {
      return;
    }
    const handle = closeHandle;
    mounted = false;
    closeHandle = null;
    teardown();
    handle?.close();
  }

  return { open, relocalize, dispose };
}
