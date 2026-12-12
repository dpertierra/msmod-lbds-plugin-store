// @vitest-environment happy-dom

import type { ProjectState } from "@la-base-de-sky/catalog-core";
import type { CatalogIndex, Resource } from "@la-base-de-sky/catalog-schema";
import { afterEach, describe, expect, it } from "vitest";

import { createStoreDialog } from "../src/store-dialog.js";
import type { Store, StoreSnapshot } from "../src/store.js";
import { removeStyles } from "../src/styles.js";
import type {
  CustomDialogOptions,
  ModContext,
  UiCtx,
} from "../src/vendor/mod-api.js";
import { createFakeFs } from "./fake-fs.js";

interface FakeContext {
  ctx: ModContext;
  requests: CustomDialogOptions[];
  body(): HTMLElement | null;
  runCleanup(): void;
  closeCalls(): number;
}

function createFakeContext(): FakeContext {
  const requests: CustomDialogOptions[] = [];
  let body: HTMLElement | null = null;
  let cleanup: (() => void) | null = null;
  let closes = 0;

  const ui = {
    showCustomDialog(options: CustomDialogOptions) {
      requests.push(options);
      body = document.createElement("div");
      document.body.append(body);
      cleanup = options.render(body) ?? null;
      return {
        close(): void {
          closes += 1;
          const run = cleanup;
          cleanup = null;
          run?.();
          body?.remove();
          body = null;
        },
      };
    },
    openUrl(): void {},
    showToast(): void {},
  } as unknown as UiCtx;

  const ctx = {
    ui,
    editor: {
      gameRoot: () => null,
      projectName: () => null,
    },
    log: { warn(): void {} },
    fs: createFakeFs(),
    plugins: { refresh: async (): Promise<void> => {} },
  } as unknown as ModContext;

  return {
    ctx,
    requests,
    body: () => body,
    runCleanup(): void {
      const run = cleanup;
      cleanup = null;
      run?.();
    },
    closeCalls: () => closes,
  };
}

const EMPTY_SNAPSHOT: StoreSnapshot = {
  gameRoot: null,
  projectName: null,
  isLbdsProject: false,
  lbdsVersion: null,
  projectState: null,
  projectStateError: null,
  catalog: null,
  catalogError: null,
  loading: false,
  loaded: true,
};

function fakeStore(snapshot: StoreSnapshot = EMPTY_SNAPSHOT): Store {
  return {
    snapshot,
    subscribe(): () => void {
      return () => {};
    },
    async load(): Promise<void> {},
    fs: createFakeFs(),
    async reloadProjectState(): Promise<void> {},
  } as unknown as Store;
}

const HASH = "a".repeat(64);

function resource(): Resource {
  return {
    id: "test-plugin",
    type: "plugin",
    name: "Plugin de prueba",
    description: "Un plugin para probar.",
    tags: [],
    credits: [],
    license: null,
    website: null,
    url: null,
    incomplete: false,
    repo_url: null,
    project_id: null,
    gitlab_user: null,
    discord_id: null,
    maintainers: [],
    screenshots: [],
    readme_html: null,
    lbds_min: null,
    release: {
      tag: "1.0.0",
      date: "2026-01-01T00:00:00Z",
      notes: "",
      zip: {
        url: "https://example.com/test.zip",
        sha256: HASH,
        size: 10,
      },
    },
    plugins: [],
    roots: [],
    extras: [],
  };
}

const PROJECT_STATE: ProjectState = {
  lbdsVersion: "21.1",
  plugins: [],
  records: [],
  warnings: [],
};

function populatedStore(): Store {
  const catalog = {
    format: 1,
    generated_at: "2026-01-01T00:00:00Z",
    builtin_plugins: [],
    resources: [resource()],
  } as unknown as CatalogIndex;

  return fakeStore({
    ...EMPTY_SNAPSHOT,
    gameRoot: "/home/diego/proyecto",
    projectName: "Proyecto",
    isLbdsProject: true,
    lbdsVersion: "21.1",
    projectState: PROJECT_STATE,
    catalog,
  });
}

function tabs(body: HTMLElement): HTMLButtonElement[] {
  return Array.from(body.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
}

function press(element: HTMLElement, key: string): void {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}

afterEach(() => {
  document.body.replaceChildren();
  removeStyles(document);
});

describe("createStoreDialog", () => {
  it("opens one large dialog and changes tab without opening another", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, fakeStore());

    dialog.open();

    expect(fake.requests).toHaveLength(1);
    const request = fake.requests[0];
    expect(request?.title).toBe("Tienda LBDS");
    expect(request?.width).toBe("min(1100px, 92vw)");
    expect(request?.height).toBe("min(760px, 88vh)");

    const body = fake.body();
    expect(body).not.toBeNull();
    const [storeTab, submitTab] = tabs(body as HTMLElement);
    expect(storeTab?.textContent).toBe("Tienda");
    expect(submitTab?.textContent).toBe("Enviar");
    expect(storeTab?.getAttribute("aria-selected")).toBe("true");
    expect(submitTab?.getAttribute("aria-selected")).toBe("false");
    expect(storeTab?.getAttribute("aria-controls")).toBe("lbds-panel-store");
    expect(
      body?.querySelectorAll('[role="tabpanel"]'),
    ).toHaveLength(1);

    dialog.open("submit");

    expect(fake.requests).toHaveLength(1);
    expect(storeTab?.getAttribute("aria-selected")).toBe("false");
    expect(submitTab?.getAttribute("aria-selected")).toBe("true");
    expect(body?.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    expect(body?.querySelector<HTMLElement>(".ms-login-intro")?.textContent).toBe(
      "Para enviar recursos desde Maker Studio puedes iniciar sesión con tu cuenta de GitLab o de Discord, o enviar sin cuenta. Las dos cosas se hacen en el navegador.",
    );

    dialog.dispose();
    expect(fake.closeCalls()).toBe(1);
  });

  it("opens the dialog again after its render cleanup runs", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, fakeStore());

    dialog.open();
    expect(fake.requests).toHaveLength(1);

    fake.runCleanup();
    dialog.open();

    expect(fake.requests).toHaveLength(2);
    dialog.dispose();
  });

  it("does not close while a step layer refuses to close", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, populatedStore());

    dialog.open();

    const body = fake.body() as HTMLElement;
    const install = Array.from(
      body.querySelectorAll<HTMLButtonElement>(".lbds-card-actions button"),
    ).find((button) => button.textContent === "Instalar");
    expect(install).toBeDefined();
    install?.click();

    expect(body.querySelector(".lbds-sheet")).not.toBeNull();
    fake.requests[0]?.onCloseRequest?.();

    expect(fake.closeCalls()).toBe(0);
    expect(body.querySelector(".lbds-sheet")).toBeNull();

    dialog.dispose();
    expect(fake.closeCalls()).toBe(1);
  });

  it("moves between tabs with the arrow keys", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, fakeStore());

    dialog.open();
    const body = fake.body() as HTMLElement;
    const [storeTab, submitTab] = tabs(body);

    storeTab?.focus();
    if (storeTab !== undefined) {
      press(storeTab, "ArrowRight");
    }
    expect(submitTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(submitTab);

    if (submitTab !== undefined) {
      press(submitTab, "ArrowLeft");
    }
    expect(storeTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(storeTab);

    dialog.dispose();
  });
});
