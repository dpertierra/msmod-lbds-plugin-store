import { afterEach, describe, expect, it } from "vitest";

import { activate, deactivate } from "../src/index.js";
import type {
  Disposable,
  MenuItemDef,
  ModContext,
  ToolbarButtonDef,
} from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import { createFakeFs } from "./fake-fs.js";

interface FakeContext {
  ctx: ModContext;
  menuItems: MenuItemDef[];
  toolbars: ToolbarButtonDef[];
  setLocale(locale: string): void;
  dispose(): void;
}

let active: FakeContext | null = null;

function createFakeContext(): FakeContext {
  const menuItems: MenuItemDef[] = [];
  const toolbars: ToolbarButtonDef[] = [];

  const ctx = {
    editor: {
      gameRoot: (): string | null => null,
      projectName: (): string | null => null,
    },
    fs: createFakeFs(),
    storage: {
      async get<T>(_key: string, fallback?: T): Promise<T | undefined> {
        return fallback;
      },
      async set(): Promise<void> {},
      async delete(): Promise<void> {},
      async keys(): Promise<string[]> {
        return [];
      },
    },
    log: {
      info(): void {},
      warn(): void {},
      error(): void {},
      debug(): void {},
    },
    menu: {
      registerMenuItem(def: MenuItemDef): Disposable {
        menuItems.push(def);
        return { dispose(): void {} };
      },
    },
    ui: {
      registerToolbarButton(def: ToolbarButtonDef): Disposable {
        toolbars.push(def);
        return { dispose(): void {} };
      },
      showToast(): void {},
      showCustomDialog(): { close(): void } {
        return { close(): void {} };
      },
    },
  } as unknown as ModContext;

  const installed = installI18n(ctx);
  return {
    ctx,
    menuItems,
    toolbars,
    setLocale: installed.setLocale,
    dispose: installed.dispose,
  };
}

afterEach(() => {
  deactivate();
  active?.dispose();
  active = null;
});

describe("activate", () => {
  it("registers the store in the Mods menu with the English source label", () => {
    active = createFakeContext();
    activate(active.ctx);

    expect(active.menuItems).toHaveLength(1);
    expect(active.menuItems[0]?.menu).toBe("Mods");
    expect(active.menuItems[0]?.label).toBe("LBDS Store…");
  });

  it("does not register the menu again when the locale changes", () => {
    active = createFakeContext();
    activate(active.ctx);
    expect(active.toolbars).toHaveLength(1);

    active.setLocale("en");

    expect(active.menuItems).toHaveLength(1);
    expect(active.toolbars).toHaveLength(2);
  });
});
