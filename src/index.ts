import { resourceStatus } from "@la-base-de-sky/catalog-core";

import { ICON } from "./icon.js";
import { createStoreDialog } from "./store-dialog.js";
import type { StoreDialog } from "./store-dialog.js";
import { createStore } from "./store.js";
import type { Store } from "./store.js";
import { removeStyles } from "./styles.js";
import type { Disposable, ModContext } from "./vendor/mod-api.js";

let dialog: StoreDialog | null = null;
let menu: Disposable | null = null;
let toolbar: Disposable | null = null;

/** Game roots already checked since the mod loaded, so the toast shows once. */
const announcedGameRoots = new Set<string>();

export function activate(ctx: ModContext): void {
  const store = createStore(ctx);
  dialog = createStoreDialog(ctx, store);

  menu = ctx.menu.registerMenuItem({
    menu: "Tools",
    label: "Tienda LBDS…",
    icon: ICON,
    handler: () => {
      dialog?.open();
    },
  });

  toolbar =
    ctx.ui.registerToolbarButton?.({
      id: "lbds-store-toolbar",
      icon: ICON,
      tooltip: "Tienda LBDS",
      handler: () => {
        dialog?.open();
      },
    }) ?? null;

  void announceUpdates(ctx, store);
}

export function deactivate(): void {
  menu?.dispose();
  menu = null;
  toolbar?.dispose();
  toolbar = null;
  dialog?.dispose();
  dialog = null;
  if (typeof document !== "undefined") {
    removeStyles(document);
  }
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
            dialog?.open("store");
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
