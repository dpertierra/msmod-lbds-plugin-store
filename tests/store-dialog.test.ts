// @vitest-environment happy-dom

import type { ProjectState } from "@la-base-de-sky/catalog-core";
import type { CatalogIndex, Resource } from "@la-base-de-sky/catalog-schema";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Session } from "../src/account.js";
import { createSessionStore } from "../src/session-store.js";
import { createStoreDialog } from "../src/store-dialog.js";
import type { Store, StoreSnapshot } from "../src/store.js";
import { removeStyles } from "../src/styles.js";
import type {
  CustomDialogOptions,
  ModContext,
  UiCtx,
} from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";
import { createFakeFs } from "./fake-fs.js";

interface FakeContext {
  ctx: ModContext;
  requests: CustomDialogOptions[];
  body(): HTMLElement | null;
  runCleanup(): void;
  closeCalls(): number;
  setLocale(locale: string): void;
}

let activeI18n: InstalledI18n | null = null;

function createFakeContext(): FakeContext {
  const requests: CustomDialogOptions[] = [];
  let body: HTMLElement | null = null;
  let cleanup: (() => void) | null = null;
  let closes = 0;
  const storage = new Map<string, unknown>();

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
    storage: {
      async get<T>(key: string, fallback?: T): Promise<T | undefined> {
        return (storage.get(key) as T | undefined) ?? fallback;
      },
      async set<T>(key: string, value: T): Promise<void> {
        storage.set(key, value);
      },
      async delete(key: string): Promise<void> {
        storage.delete(key);
      },
      async keys(): Promise<string[]> {
        return [...storage.keys()];
      },
    },
    plugins: { refresh: async (): Promise<void> => {} },
  } as unknown as ModContext;

  const installed = installI18n(ctx);
  activeI18n = installed;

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
    setLocale: installed.setLocale,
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
    screenshots: [
      "https://example.com/1.png",
      "https://example.com/2.png",
    ],
    cover: "https://example.com/cover.png",
    instructions_html: "<p>Usa <strong>esto</strong>.</p>",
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

const SESSION: Session = {
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

function myResponse(): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      ok: true,
      user: null,
      discord: null,
      resources: [],
      submissions: [],
    }),
  } as Response;
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  vi.unstubAllGlobals();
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
    const [storeTab, kecleonTab, submitTab] = tabs(body as HTMLElement);
    expect(storeTab?.textContent).toBe("Tienda");
    expect(kecleonTab?.textContent).toBe("El Rincón de Kecleon");
    expect(submitTab?.textContent).toBe("Enviar");
    expect(storeTab?.getAttribute("aria-selected")).toBe("true");
    expect(kecleonTab?.getAttribute("aria-selected")).toBe("false");
    expect(submitTab?.getAttribute("aria-selected")).toBe("false");
    expect(storeTab?.getAttribute("aria-controls")).toBe("lbds-panel-store");
    expect(
      body?.querySelectorAll('[role="tabpanel"]'),
    ).toHaveLength(1);

    dialog.open("submit");

    expect(fake.requests).toHaveLength(1);
    expect(storeTab?.getAttribute("aria-selected")).toBe("false");
    expect(kecleonTab?.getAttribute("aria-selected")).toBe("false");
    expect(submitTab?.getAttribute("aria-selected")).toBe("true");
    expect(body?.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    expect(body?.querySelector<HTMLElement>(".ms-login-intro")?.textContent).toBe(
      "Para enviar recursos desde Maker Studio puedes iniciar sesión con tu cuenta de GitLab o de Discord, o enviar sin cuenta. Las dos cosas se hacen en el navegador.",
    );

    dialog.dispose();
    expect(fake.closeCalls()).toBe(1);
  });

  it("shows a selected option in the status, type and sort filter dropdowns", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, populatedStore());

    dialog.open();

    const selects = Array.from(
      fake
        .body()
        ?.querySelectorAll<HTMLSelectElement>(".lbds-filters select") ?? [],
    );
    expect(selects).toHaveLength(3);
    for (const select of selects.slice(0, 2)) {
      expect(select.value).toBe("all");
      expect(select.selectedIndex).toBe(0);
      expect(select.options[select.selectedIndex]?.textContent).not.toBe("");
    }
    const sort = selects[2];
    expect(sort?.value).toBe("name");
    expect(Array.from(sort?.options ?? []).map((option) => option.textContent)).toEqual([
      "Nombre (A-Z)",
      "Más recientes",
    ]);
    dialog.dispose();
  });

  it("opens the resource detail from the card and closes it with Escape", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, populatedStore());

    dialog.open();
    const body = fake.body() as HTMLElement;
    expect(
      Array.from(body.querySelectorAll("button")).some(
        (button) => button.textContent === "Ver detalle",
      ),
    ).toBe(false);
    const open = body.querySelector<HTMLButtonElement>(".lbds-card-open");
    expect(open).not.toBeNull();
    open?.click();

    const layer = body.querySelector<HTMLElement>(".lbds-detail");
    expect(layer).not.toBeNull();
    expect(layer?.textContent).toContain("Plugin de prueba");
    expect(layer?.textContent).toContain("Usa esto.");
    expect(layer?.textContent).toContain("Instrucciones");
    expect(
      Array.from(layer?.querySelectorAll("button") ?? []).some(
        (button) => button.textContent === "Instalar",
      ),
    ).toBe(true);
    expect(
      body.querySelector(".lbds-detail script"),
    ).toBeNull();

    fake.requests[0]?.onCloseRequest?.();
    expect(fake.closeCalls()).toBe(0);
    expect(body.querySelector(".lbds-detail")).toBeNull();

    open?.click();
    const reopened = body.querySelector<HTMLElement>(".lbds-detail");
    expect(reopened).not.toBeNull();
    reopened?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(body.querySelector(".lbds-detail")).toBeNull();
    dialog.dispose();
  });

  it("enlarges detail images and cycles them with buttons and arrow keys", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, populatedStore());

    dialog.open();
    const body = fake.body() as HTMLElement;
    body.querySelector<HTMLButtonElement>(".lbds-card-open")?.click();
    const image = body.querySelector<HTMLImageElement>(
      ".lbds-detail-gallery img",
    );
    expect(image).not.toBeNull();
    image?.click();

    const viewer = body.querySelector<HTMLElement>(".lbds-image-viewer");
    expect(viewer).not.toBeNull();
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/1.png",
    );
    expect(viewer?.querySelector(".lbds-image-viewer-count")?.textContent).toBe(
      "1 / 2",
    );

    const next = viewer?.querySelector<HTMLButtonElement>(
      ".lbds-image-viewer-next",
    );
    expect(next).not.toBeNull();
    next?.click();
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/2.png",
    );
    expect(viewer?.querySelector(".lbds-image-viewer-count")?.textContent).toBe(
      "2 / 2",
    );

    next?.click();
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/1.png",
    );
    expect(viewer?.querySelector(".lbds-image-viewer-count")?.textContent).toBe(
      "1 / 2",
    );

    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/2.png",
    );
    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/1.png",
    );
    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/2.png",
    );
    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/1.png",
    );

    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(body.querySelector(".lbds-image-viewer")).toBeNull();
    expect(body.querySelector(".lbds-detail")).not.toBeNull();
    dialog.dispose();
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

  it("closes when the active view can leave right away", () => {
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, fakeStore());

    dialog.open();
    fake.requests[0]?.onCloseRequest?.();

    expect(fake.closeCalls()).toBe(1);
    dialog.dispose();
  });

  it("moves between tabs with the arrow keys", () => {
    const fake = createFakeContext();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          format: 1,
          generated_at: "2026-01-01T00:00:00.000Z",
          assets: [],
        }),
      })),
    );
    const dialog = createStoreDialog(fake.ctx, fakeStore());

    dialog.open();
    const body = fake.body() as HTMLElement;
    const [storeTab, kecleonTab] = tabs(body);

    storeTab?.focus();
    if (storeTab !== undefined) {
      press(storeTab, "ArrowRight");
    }
    expect(kecleonTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(kecleonTab);

    if (kecleonTab !== undefined) {
      press(kecleonTab, "ArrowLeft");
    }
    expect(storeTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(storeTab);

    dialog.dispose();
  });

  it("shows Mis recursos only with a session and falls back to Enviar", async () => {
    const fake = createFakeContext();
    vi.stubGlobal("fetch", vi.fn(async () => myResponse()));
    const sessions = createSessionStore(fake.ctx);
    await sessions.load();
    const dialog = createStoreDialog(fake.ctx, fakeStore(), sessions);

    dialog.open();
    const body = fake.body() as HTMLElement;
    expect(tabs(body).map((tab) => tab.textContent)).toEqual([
      "Tienda",
      "El Rincón de Kecleon",
      "Enviar",
    ]);

    await sessions.set(SESSION);
    expect(tabs(body).map((tab) => tab.textContent)).toEqual([
      "Tienda",
      "El Rincón de Kecleon",
      "Enviar",
      "Mis recursos",
    ]);

    dialog.open("mine");
    const mine = tabs(body).find((tab) => tab.textContent === "Mis recursos");
    expect(mine?.getAttribute("aria-selected")).toBe("true");

    await sessions.clear();
    expect(tabs(body).map((tab) => tab.textContent)).toEqual([
      "Tienda",
      "El Rincón de Kecleon",
      "Enviar",
    ]);
    const submit = tabs(body).find((tab) => tab.textContent === "Enviar");
    expect(submit?.getAttribute("aria-selected")).toBe("true");
    expect(body.querySelector<HTMLElement>(".ms-notice")?.textContent).toBe(
      "Tu sesión ha caducado. Vuelve a iniciar sesión.",
    );

    dialog.dispose();
  });

  it("relocalizes the tabs and keeps the form value when the language changes", async () => {
    const fake = createFakeContext();
    const sessions = createSessionStore(fake.ctx);
    await sessions.load();
    await sessions.set(SESSION);
    const dialog = createStoreDialog(fake.ctx, fakeStore(), sessions);

    dialog.open("submit");
    const body = fake.body() as HTMLElement;
    expect(tabs(body).map((tab) => tab.textContent)).toEqual([
      "Tienda",
      "El Rincón de Kecleon",
      "Enviar",
      "Mis recursos",
    ]);

    const name = body.querySelector<HTMLInputElement>("#ms-name");
    expect(name).not.toBeNull();
    if (name !== null) {
      name.value = "Algo escrito";
      name.dispatchEvent(new Event("input", { bubbles: true }));
    }

    fake.setLocale("en");
    dialog.relocalize();

    expect(tabs(body).map((tab) => tab.textContent)).toEqual([
      "Store",
      "El Rincón de Kecleon",
      "Submit",
      "My resources",
    ]);
    expect(body.querySelector<HTMLInputElement>("#ms-name")?.value).toBe(
      "Algo escrito",
    );
    expect(body.textContent).toContain("Signed in as @diego.");
    dialog.dispose();
  });

  it("moves between the tabs with circular arrows", async () => {
    const fake = createFakeContext();
    vi.stubGlobal("fetch", vi.fn(async () => myResponse()));
    const sessions = createSessionStore(fake.ctx);
    await sessions.load();
    await sessions.set(SESSION);
    const dialog = createStoreDialog(fake.ctx, fakeStore(), sessions);

    dialog.open();
    const body = fake.body() as HTMLElement;
    const [storeTab, kecleonTab, submitTab, mineTab] = tabs(body);

    if (storeTab !== undefined) {
      storeTab.focus();
      press(storeTab, "ArrowLeft");
    }
    expect(mineTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(mineTab);

    if (mineTab !== undefined) {
      press(mineTab, "ArrowRight");
    }
    expect(storeTab?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(storeTab);

    if (storeTab !== undefined) {
      press(storeTab, "ArrowRight");
    }
    expect(kecleonTab?.getAttribute("aria-selected")).toBe("true");

    if (kecleonTab !== undefined) {
      press(kecleonTab, "ArrowRight");
    }
    expect(submitTab?.getAttribute("aria-selected")).toBe("true");

    if (submitTab !== undefined) {
      press(submitTab, "ArrowRight");
    }
    expect(mineTab?.getAttribute("aria-selected")).toBe("true");

    dialog.dispose();
  });

  it("switches to the requested tab only when the view proceeds", async () => {
    vi.resetModules();
    let pending: (() => void) | null = null;
    const dispose = vi.fn();
    vi.doMock("../src/submit-view.js", () => ({
      mountSubmitView: () => ({
        dispose,
        requestClose: (proceed: () => void): boolean => {
          pending = proceed;
          return false;
        },
      }),
    }));

    try {
      const { createStoreDialog: createDialog } = await import(
        "../src/store-dialog.js"
      );
      const fake = createFakeContext();
      const dialog = createDialog(fake.ctx, fakeStore());

      dialog.open();
      const body = fake.body() as HTMLElement;
      const storeTab = body.querySelector<HTMLButtonElement>("#lbds-tab-store");
      const submitTab = body.querySelector<HTMLButtonElement>("#lbds-tab-submit");

      submitTab?.click();
      expect(submitTab?.getAttribute("aria-selected")).toBe("true");

      storeTab?.click();
      expect(submitTab?.getAttribute("aria-selected")).toBe("true");
      expect(storeTab?.getAttribute("aria-selected")).toBe("false");
      expect(fake.closeCalls()).toBe(0);

      expect(pending).not.toBeNull();
      const proceed = pending as unknown as () => void;
      proceed();
      expect(storeTab?.getAttribute("aria-selected")).toBe("true");
      expect(submitTab?.getAttribute("aria-selected")).toBe("false");
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(fake.closeCalls()).toBe(0);
      expect(document.activeElement).toBe(storeTab);

      dialog.dispose();
    } finally {
      vi.doUnmock("../src/submit-view.js");
      vi.resetModules();
    }
  });

  it("closes through onCloseRequest only when the view proceeds", async () => {
    vi.resetModules();
    let pending: (() => void) | null = null;
    vi.doMock("../src/submit-view.js", () => ({
      mountSubmitView: () => ({
        dispose: vi.fn(),
        requestClose: (proceed: () => void): boolean => {
          pending = proceed;
          return false;
        },
      }),
    }));

    try {
      const { createStoreDialog: createDialog } = await import(
        "../src/store-dialog.js"
      );
      const fake = createFakeContext();
      const dialog = createDialog(fake.ctx, fakeStore());

      dialog.open("submit");
      fake.requests[0]?.onCloseRequest?.();
      expect(fake.closeCalls()).toBe(0);

      expect(pending).not.toBeNull();
      const proceed = pending as unknown as () => void;
      proceed();
      expect(fake.closeCalls()).toBe(1);

      dialog.dispose();
    } finally {
      vi.doUnmock("../src/submit-view.js");
      vi.resetModules();
    }
  });

  it("shows the AI badge and note and filters resources with AI", () => {
    const aiResource: Resource = {
      ...resource(),
      id: "ai-plugin",
      name: "Plugin con IA",
      ai: ["graphics", "code"],
    };
    const plainResource: Resource = {
      ...resource(),
      id: "plain-plugin",
      name: "Plugin sin IA",
    };
    const catalog = {
      format: 1,
      generated_at: "2026-01-01T00:00:00Z",
      builtin_plugins: [],
      resources: [aiResource, plainResource],
    } as unknown as CatalogIndex;
    const base = populatedStore();
    const store = fakeStore({
      ...base.snapshot,
      catalog,
    });
    const fake = createFakeContext();
    const dialog = createStoreDialog(fake.ctx, store);
    dialog.open();
    const body = fake.body() as HTMLElement;

    const cards = Array.from(
      body.querySelectorAll<HTMLElement>(".lbds-card"),
    );
    const aiCard = cards.find(
      (card) => card.querySelector(".lbds-card-open")?.textContent === "Plugin con IA",
    );
    expect(aiCard?.querySelector(".ai-badge")?.textContent).toBe("Hecho con IA");
    const plainCard = cards.find(
      (card) => card.querySelector(".lbds-card-open")?.textContent === "Plugin sin IA",
    );
    expect(plainCard?.querySelector(".ai-badge")).toBeNull();

    aiCard?.querySelector<HTMLButtonElement>(".lbds-card-open")?.click();
    const detail = body.querySelector<HTMLElement>(".lbds-detail");
    expect(detail?.querySelector(".ai-badge")?.textContent).toBe("Hecho con IA");
    expect(detail?.textContent).toContain("Hecho con IA: código, gráficos.");

    const filter = body.querySelector<HTMLInputElement>("#lbds-ai-filter");
    expect(filter).not.toBeNull();
    expect(body.textContent).toContain("Ocultar contenido con IA");
    if (filter !== null) {
      filter.checked = true;
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const names = Array.from(
      body.querySelectorAll<HTMLButtonElement>(".lbds-card-open"),
    ).map((button) => button.textContent);
    expect(names).toEqual(["Plugin sin IA"]);
    dialog.dispose();
  });
});
