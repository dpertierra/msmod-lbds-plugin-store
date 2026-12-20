// @vitest-environment happy-dom

import type { AssetIndex } from "@la-base-de-sky/catalog-schema";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { ASSETS_URL } from "../src/asset-store.js";
import { createModProjectFs } from "../src/project-fs.js";
import { createSessionStore } from "../src/session-store.js";
import type { SessionStore } from "../src/session-store.js";
import type { Store, StoreSnapshot } from "../src/store.js";
import { mountSubmitView } from "../src/submit-view.js";
import { removeStyles } from "../src/styles.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { createFakeFs } from "./fake-fs.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4,
]);
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 1, 2, 3]);

const SESSION: Session = {
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function assetIndex(): AssetIndex {
  const id = "flor-azul-c3d4";
  return {
    format: 1,
    generated_at: "2026-01-01T00:00:00.000Z",
    assets: [
      {
        id,
        kind: "image",
        name: "Flor azul",
        description: "",
        tags: ["flor", "naturaleza"],
        credits: ["Ana"],
        license: "CC BY 4.0",
        dest: "Graphics/Characters",
        filename: "flor-azul.png",
        rev: 1,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        gitlab_user: "diego",
        file: {
          url: `https://recursos.labasedesky.es/assets/${id}/r1.png`,
          sha256: "a".repeat(64),
          size: PNG.length,
          width: 16,
          height: 16,
        },
        thumb: null,
      },
      {
        id: "musica-f1a2",
        kind: "audio",
        name: "Música",
        description: "",
        tags: ["flor"],
        credits: ["Ana"],
        license: "CC BY 4.0",
        dest: "Audio/BGM",
        filename: "musica.ogg",
        rev: 1,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        gitlab_user: null,
        file: {
          url: "https://recursos.labasedesky.es/assets/musica-f1a2/r1.ogg",
          sha256: "b".repeat(64),
          size: OGG.length,
          width: null,
          height: null,
        },
        thumb: null,
      },
    ],
  };
}

interface Fake {
  ctx: ModContext;
  sessions: SessionStore;
  storage: Map<string, unknown>;
  openUrl: ReturnType<typeof vi.fn>;
}

let activeI18n: InstalledI18n | null = null;

function createFake(initialSession: Session | null): Fake {
  const storage = new Map<string, unknown>();
  if (initialSession !== null) {
    storage.set(SESSION_KEY, initialSession);
  }
  const openUrl = vi.fn(async () => {});
  const ctx = {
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
    ui: {
      openUrl,
      showConfirmDialog: vi.fn(async () => true),
      showCustomDialog: vi.fn(
        (options: { render: (body: HTMLElement) => void }) => {
          const body = document.createElement("div");
          document.body.append(body);
          options.render(body);
          return { close(): void {} };
        },
      ),
      showFilePicker: vi.fn(async () => ["/juego/Graphics/Personajes/flor.png"]),
    },
    clipboard: { writeText: vi.fn(async () => {}) },
    editor: {
      gameRoot: () => "/juego",
      projectName: () => "Proyecto",
    },
    log: { warn(): void {} },
  } as unknown as ModContext;
  const sessions = createSessionStore(ctx);
  activeI18n = installI18n(ctx);
  return { ctx, sessions, storage, openUrl };
}

function snapshot(gameRoot: string | null): StoreSnapshot {
  return {
    gameRoot,
    projectName: "Proyecto",
    isLbdsProject: true,
    lbdsVersion: "21.1",
    projectState: null,
    projectStateError: null,
    catalog: null,
    catalogError: null,
    loading: false,
    loaded: true,
  };
}

function fakeStore(
  fake: Fake,
  files: Record<string, string | Uint8Array> = {},
  gameRoot: string | null = "/juego",
): Store {
  const fs = createModProjectFs(createFakeFs(files));
  return {
    snapshot: snapshot(gameRoot),
    fs,
    subscribe(): () => void {
      return () => {};
    },
    async load(): Promise<void> {},
    async reloadProjectState(): Promise<void> {},
  } as unknown as Store;
}

async function settle(): Promise<void> {
  for (let index = 0; index < 8; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function buttonByText(
  panel: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return Array.from(panel.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.textContent === text,
  );
}

function setInput(
  panel: HTMLElement,
  selector: string,
  value: string,
): void {
  const element = panel.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  );
  if (element === null) {
    throw new Error(`missing ${selector}`);
  }
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function selectAssetKind(panel: HTMLElement): void {
  const select = panel.querySelector<HTMLSelectElement>("#ms-submit-kind");
  if (select === null) {
    throw new Error("missing kind selector");
  }
  select.value = "asset";
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function chooseFile(panel: HTMLElement, file: File): void {
  const input = panel.querySelector<HTMLInputElement>("#asset-file");
  if (input === null) {
    throw new Error("missing asset file input");
  }
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function stubFetch(
  onAssets?: (url: string, init?: RequestInit) => Response | null,
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url === ASSETS_URL) {
      return response(assetIndex());
    }
    const handled = onAssets?.(url, init);
    if (handled !== null && handled !== undefined) {
      return handled;
    }
    return response({ ok: false, error: "No esperado." }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function errorText(panel: HTMLElement, field: string): string {
  const element = panel.querySelector<HTMLElement>(
    `#ms-asset-form [data-error-for="${field}"]`,
  );
  return element?.textContent ?? "";
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  removeStyles(document);
});

describe("mountSubmitView · Enviar al Rincón de Kecleon", () => {
  it("without a session asks to sign in and does not send anything", async () => {
    const fake = createFake(null);
    const fetchMock = stubFetch();
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(fake),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();

    expect(panel.textContent).toContain(
      "Para enviar al Rincón de Kecleon inicia sesión",
    );
    expect(buttonByText(panel, "Iniciar sesión")).toBeDefined();
    expect(panel.querySelector("#ms-asset-form")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    view.dispose();
  });

  it("sends a loose image with catalog JSON and file, and shows the id and issue", async () => {
    const fake = createFake(SESSION);
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith("/assets") && init?.method === "POST") {
        return response({
          ok: true,
          id: "flor-azul-a1b2",
          issue_url: "https://gitlab.com/solicitudes/42",
        });
      }
      return null;
    });
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(fake),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();

    const suggestions = panel.querySelectorAll(".ms-tag-suggestion");
    expect(Array.from(suggestions).map((element) => element.textContent)).toEqual([
      "flor",
      "naturaleza",
    ]);

    chooseFile(panel, new File([PNG], "flor.png", { type: "image/png" }));
    await settle();

    expect(
      panel.querySelector<HTMLInputElement>("#asset-filename")?.value,
    ).toBe("flor.png");
    expect(panel.querySelector<HTMLInputElement>("#asset-dest")?.value).toBe(
      "Graphics",
    );
    const previewImage = panel.querySelector<HTMLImageElement>(
      "#ms-asset-preview img",
    );
    expect(previewImage?.getAttribute("src")).toMatch(/^blob:/);

    setInput(panel, "#asset-name", "Flor azul");
    setInput(panel, "#asset-description", "Flor silvestre.");
    setInput(panel, "#asset-tags", "Flor, naturaleza");
    setInput(panel, "#asset-credits", "Ana");
    setInput(panel, "#asset-license", "CC BY 4.0");
    setInput(panel, "#asset-dest", "Graphics/Characters");
    buttonByText(panel, "Enviar al Rincón de Kecleon")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/assets") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const [url, init] = post as unknown as [string, RequestInit];
    expect(url).toBe("https://api.labasedesky.es/assets");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-123",
    );
    const data = init.body as FormData;
    expect(Array.from(data.keys()).sort()).toEqual(["catalog", "file"]);
    expect(data.get("turnstile")).toBeNull();
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog).toEqual({
      kind: "image",
      name: "Flor azul",
      description: "Flor silvestre.",
      tags: ["flor", "naturaleza"],
      credits: ["Ana"],
      license: "CC BY 4.0",
      dest: "Graphics/Characters",
      filename: "flor.png",
    });
    expect((data.get("file") as File).name).toBe("flor.png");

    expect(panel.textContent).toContain(
      "Archivo enviado. Un moderador lo revisará antes de publicarlo; no se publica de inmediato.",
    );
    expect(panel.textContent).toContain("Identificador: flor-azul-a1b2");
    buttonByText(panel, "Ver la solicitud")?.click();
    expect(fake.openUrl).toHaveBeenCalledWith(
      "https://gitlab.com/solicitudes/42",
    );
    view.dispose();
  });

  it("shows validation errors next to the fields", async () => {
    const fake = createFake(SESSION);
    stubFetch((url, init) => {
      if (url.endsWith("/assets") && init?.method === "POST") {
        return response({ ok: true, id: "x", issue_url: "https://gitlab.com/1" });
      }
      return null;
    });
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(fake),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();

    chooseFile(panel, new File(["falso"], "falso.png", { type: "image/png" }));
    await settle();
    expect(errorText(panel, "file")).toContain("no se reconoce el formato");

    chooseFile(panel, new File([PNG], "falso.jpg", { type: "image/jpeg" }));
    await settle();
    expect(errorText(panel, "filename")).toContain("extensión");
    expect(errorText(panel, "file")).toContain("extensión");

    chooseFile(panel, new File([PNG], "flor.png", { type: "image/png" }));
    await settle();
    setInput(panel, "#asset-name", "Flor");
    setInput(panel, "#asset-dest", "Audio/BGM");
    setInput(
      panel,
      "#asset-tags",
      Array.from({ length: 9 }, (_, index) => `tag-${index}`).join(", "),
    );
    buttonByText(panel, "Enviar al Rincón de Kecleon")?.click();
    await settle();

    expect(errorText(panel, "tags")).toContain("8");
    expect(errorText(panel, "credits")).toContain("1 y 30");
    expect(errorText(panel, "dest")).toContain("Graphics");
    view.dispose();
  });

  it("saves and restores the draft without the file", async () => {
    const fake = createFake(SESSION);
    stubFetch();
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const first = mountSubmitView(
      fake.ctx,
      fakeStore(fake),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();
    chooseFile(panel, new File([PNG], "flor.png", { type: "image/png" }));
    await settle();
    setInput(panel, "#asset-name", "Borrador de flor");
    setInput(panel, "#asset-description", "Una descripción.");
    setInput(panel, "#asset-credits", "Ana");
    setInput(panel, "#asset-license", "CC BY 4.0");
    await new Promise((resolve) => setTimeout(resolve, 450));

    const stored = fake.storage.get("lbds-asset-draft") as Record<
      string,
      unknown
    >;
    expect(stored).toBeDefined();
    expect(stored).not.toHaveProperty("file");
    expect(stored?.["fields"]).not.toHaveProperty("file");
    expect((stored?.["fields"] as Record<string, unknown>)["name"]).toBe(
      "Borrador de flor",
    );
    first.dispose();
    panel.replaceChildren();

    const second = mountSubmitView(
      fake.ctx,
      fakeStore(fake),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();

    expect(panel.querySelector<HTMLInputElement>("#asset-name")?.value).toBe(
      "Borrador de flor",
    );
    expect(
      panel.querySelector<HTMLTextAreaElement>("#asset-description")?.value,
    ).toBe("Una descripción.");
    expect(panel.textContent).toContain(
      "Se ha recuperado un borrador guardado. El archivo no se guarda.",
    );
    expect(panel.querySelector("#ms-asset-preview img")).toBeNull();
    second.dispose();
  });

  it("reads a chosen file from the open project", async () => {
    const fake = createFake(SESSION);
    const fetchMock = stubFetch();
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);
    const picker = fake.ctx.ui.showFilePicker as unknown as {
      mockResolvedValueOnce(value: string[] | null): void;
    };
    picker.mockResolvedValueOnce(["/juego/Graphics/Personajes/flor.png"]);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(fake, {
        "Graphics/Personajes/flor.png": PNG,
      }),
      fake.sessions,
      panel,
    );
    await settle();
    selectAssetKind(panel);
    await settle();

    buttonByText(panel, "Elegir del proyecto…")?.click();
    await settle();

    expect(
      panel.querySelector<HTMLInputElement>("#asset-filename")?.value,
    ).toBe("flor.png");
    expect(panel.querySelector("#ms-asset-preview img")).not.toBeNull();
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe(ASSETS_URL);
    view.dispose();
  });
});
