import { resourceStatus } from "@la-base-de-sky/catalog-core";

import { PANEL_ID, registerStorePanel } from "./panel.js";
import type { StorePanel } from "./panel.js";
import { createStore } from "./store.js";
import type { Store } from "./store.js";
import { removeStyles } from "./styles.js";
import type { ModContext } from "./vendor/mod-api.js";

let panel: StorePanel | null = null;

/** Game roots already checked since the mod loaded, so the toast shows once. */
const announcedGameRoots = new Set<string>();

export function activate(ctx: ModContext): void {
  const store = createStore(ctx);
  panel = registerStorePanel(ctx, store);
  void announceUpdates(ctx, store);
}

export function deactivate(): void {
  if (typeof document !== "undefined") {
    removeStyles(document);
  }
  panel?.dispose();
  panel = null;
}

async function announceUpdates(ctx: ModContext, store: Store): Promise<void> {
  try {
    const gameRoot = ctx.editor.gameRoot();
    if (gameRoot === null || announcedGameRoots.has(gameRoot)) {
      return;
    }

    await store.load();
    const snapshot = store.snapshot;
    const { projectState, catalog } = snapshot;
    if (!snapshot.isLbdsProject || projectState === null || catalog === null) {
      return;
    }

    const updates = catalog.resources.filter(
      (resource) => resourceStatus(resource, projectState).kind === "update",
    ).length;

    announcedGameRoots.add(gameRoot);

    if (updates > 0) {
      ctx.ui.showToast({
        message:
          updates === 1
            ? "Hay 1 actualización en la Tienda LBDS"
            : `Hay ${updates} actualizaciones en la Tienda LBDS`,
        level: "info",
        action: {
          label: "Ver",
          onClick: () => {
            ctx.ui.openPanel(PANEL_ID);
          },
        },
      });
    }
  } catch (error) {
    ctx.log.warn(
      "No se han podido comprobar las actualizaciones de la Tienda LBDS",
      error,
    );
  }
}
