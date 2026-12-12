import { resourceStatus } from "@la-base-de-sky/catalog-core";

import { ICON } from "./icon.js";
import { initI18n, tr } from "./i18n.js";
import { createStoreDialog } from "./store-dialog.js";
import type { StoreDialog } from "./store-dialog.js";
import { createStore } from "./store.js";
import type { Store } from "./store.js";
import { removeStyles } from "./styles.js";
import type { Disposable, ModContext } from "./vendor/mod-api.js";

let dialog: StoreDialog | null = null;
let menu: Disposable | null = null;
let toolbar: Disposable | null = null;
let i18n: Disposable | null = null;
let localeChanged: Disposable | null = null;

/** Game roots already checked since the mod loaded, so the toast shows once. */
const announcedGameRoots = new Set<string>();

export function activate(ctx: ModContext): void {
  const store = createStore(ctx);
  i18n = initI18n(ctx);
  dialog = createStoreDialog(ctx, store);

  function registerMenu(): void {
    menu?.dispose();
    menu = ctx.menu.registerMenuItem({
      menu: "Tools",
      label: tr("LBDS Store…"),
      icon: ICON,
      handler: () => {
        dialog?.open();
      },
    });
  }

  function registerToolbar(): void {
    toolbar?.dispose();
    toolbar =
      ctx.ui.registerToolbarButton?.({
        id: "lbds-store-toolbar",
        icon: ICON,
        tooltip: tr("LBDS Store"),
        handler: () => {
          dialog?.open();
        },
      }) ?? null;
  }

  registerMenu();
  registerToolbar();

  localeChanged = ctx.i18n.onChanged(() => {
    registerMenu();
    registerToolbar();
    dialog?.relocalize();
  });

  void announceUpdates(ctx, store);
}

export function deactivate(): void {
  localeChanged?.dispose();
  localeChanged = null;
  menu?.dispose();
  menu = null;
  toolbar?.dispose();
  toolbar = null;
  dialog?.dispose();
  dialog = null;
  i18n?.dispose();
  i18n = null;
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
            ? tr("There is 1 update in the LBDS Store")
            : tr("There are {count} updates in the LBDS Store", {
                count: updates,
              }),
        level: "info",
        action: {
          label: tr("View"),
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
