// @vitest-environment happy-dom

import type { Asset, AssetIndex } from "@la-base-de-sky/catalog-schema";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { ASSETS_URL } from "../src/asset-store.js";
import { createManagementCodeStore } from "../src/management-code.js";
import { mountMyView } from "../src/my-view.js";
import type { MyResponse } from "../src/my-view.js";
import { createSessionStore } from "../src/session-store.js";
import { removeStyles } from "../src/styles.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4,
]);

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

function fullAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "flor-azul-c3d4",
    kind: "image",
    name: "Flor azul",
    description: "Flor silvestre.",
    tags: ["flor", "naturaleza"],
    credits: ["Ana"],
    license: "CC BY 4.0",
    dest: "Graphics/Characters",
    filename: "flor-azul.png",
    rev: 2,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-10T00:00:00.000Z",
    gitlab_user: "diego",
    file: {
      url: "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r2.png",
      sha256: "a".repeat(64),
      size: PNG.length,
      width: 16,
      height: 16,
    },
    thumb: {
      url: "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r2-thumb.png",
      width: 16,
      height: 16,
    },
    ...overrides,
  };
}

function assetIndex(assets: Asset[] = [fullAsset()]): AssetIndex {
  return {
    format: 1,
    generated_at: "2026-01-01T00:00:00.000Z",
    assets,
  };
}

function myResponse(withAssets: boolean): MyResponse {
  return {
    user: null,
    discord: null,
    resources: [],
    assets: withAssets
      ? [
          {
            id: "flor-azul-c3d4",
            kind: "image",
            name: "Flor azul",
            rev: 2,
            thumb_url:
              "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r2-thumb.png",
            can_manage: true,
          },
        ]
      : [],
    submissions: [],
  };
}

interface Fake {
  ctx: ModContext;
  sessions: ReturnType<typeof createSessionStore>;
  storage: Map<string, unknown>;
  openUrl: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
}

let activeI18n: InstalledI18n | null = null;

function createFake(): Fake {
  const storage = new Map<string, unknown>();
  storage.set(SESSION_KEY, SESSION);
  const openUrl = vi.fn(async () => {});
  const confirm = vi.fn(async () => false);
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
      showConfirmDialog: confirm,
      showCustomDialog: vi.fn(
        (options: { render: (body: HTMLElement) => void }) => {
          const body = document.createElement("div");
          document.body.append(body);
          options.render(body);
          return { close(): void {} };
        },
      ),
    },
    log: { warn(): void {} },
  } as unknown as ModContext;
  activeI18n = installI18n(ctx);
  return { ctx, sessions: createSessionStore(ctx), storage, openUrl, confirm };
}

function buttonByText(
  container: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.textContent === text,
  );
}

function setInput(
  container: HTMLElement,
  selector: string,
  value: string,
): void {
  const element = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  );
  if (element === null) {
    throw new Error(`missing ${selector}`);
  }
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function chooseFile(container: HTMLElement, file: File): void {
  const input = container.querySelector<HTMLInputElement>("#asset-file-new");
  if (input === null) {
    throw new Error("missing asset file input");
  }
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function settle(): Promise<void> {
  for (let index = 0; index < 10; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function mount(
  overrides: {
    withAssets?: boolean;
    assetsIndex?: AssetIndex;
    post?: (url: string, init: RequestInit) => Response | null;
  } = {},
) {
  const fake = createFake();
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === ASSETS_URL) {
      return response(overrides.assetsIndex ?? assetIndex());
    }
    if (
      url.endsWith("/my") &&
      (init?.method === undefined || init.method === "GET")
    ) {
      return response(myResponse(overrides.withAssets ?? true));
    }
    if (init?.method === "POST" && overrides.post !== undefined) {
      const handled = overrides.post(url, init);
      if (handled !== null) {
        return handled;
      }
    }
    return response({ ok: false, error: "No esperado." }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  await fake.sessions.load();
  const panel = document.createElement("div");
  document.body.append(panel);
  const view = mountMyView(fake.ctx, fake.sessions, panel, {
    onUploadVersion: vi.fn(),
  });
  await settle();
  return { fake, fetchMock, panel, view };
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  removeStyles(document);
});

describe("Mis imágenes y audio", () => {
  it("shows the assets section with thumbnail and the three actions", async () => {
    const { panel, view } = await mount();
    expect(panel.textContent).toContain("Mis imágenes y audio");
    const card = panel.querySelector<HTMLElement>(".ms-my-asset-card");
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain("Flor azul");
    expect(card?.textContent).toContain("Imagen · r2");
    expect(
      card?.querySelector<HTMLImageElement>("img.ms-my-asset-thumb")?.getAttribute(
        "src",
      ),
    ).toContain("r2-thumb.png");
    expect(buttonByText(card as HTMLElement, "Editar ficha")).toBeDefined();
    expect(
      buttonByText(card as HTMLElement, "Reemplazar archivo"),
    ).toBeDefined();
    expect(buttonByText(card as HTMLElement, "Pedir baja")).toBeDefined();
    view.dispose();
  });

  it("shows the empty message when there are no assets", async () => {
    const { panel, view } = await mount({ withAssets: false });
    expect(panel.textContent).toContain("Mis imágenes y audio");
    expect(panel.textContent).toContain(
      "Todavía no has enviado imágenes ni audio a El Rincón de Kecleon.",
    );
    expect(panel.querySelector(".ms-my-asset-card")).toBeNull();
    view.dispose();
  });

  it("edits the asset entry loaded from assets.json", async () => {
    const { fake, panel, view, fetchMock } = await mount({
      post: (url, init) => {
        if (url.endsWith("/my/assets/flor-azul-c3d4/edit") && init.method === "POST") {
          return response({ ok: true, issue_url: "https://gitlab.com/i/50" });
        }
        return null;
      },
    });

    buttonByText(panel, "Editar ficha")?.click();
    await settle();

    const name = panel.querySelector<HTMLInputElement>("#asset-edit-name");
    expect(name?.value).toBe("Flor azul");
    expect(
      panel.querySelector<HTMLTextAreaElement>("#asset-edit-credits")?.value,
    ).toBe("Ana");
    expect(panel.textContent).toContain("Tipo: Imagen. El tipo no se puede cambiar.");

    setInput(panel, "#asset-edit-name", "Flor azul clara");
    buttonByText(panel, "Guardar ficha")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/my/assets/flor-azul-c3d4/edit") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const [url, init] = post as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://api.labasedesky.es/my/assets/flor-azul-c3d4/edit",
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-123",
    );
    const data = init.body as FormData;
    expect(Array.from(data.keys())).toEqual(["catalog"]);
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog).toEqual({
      kind: "image",
      name: "Flor azul clara",
      description: "Flor silvestre.",
      tags: ["flor", "naturaleza"],
      credits: ["Ana"],
      license: "CC BY 4.0",
      dest: "Graphics/Characters",
      filename: "flor-azul.png",
    });
    expect(panel.textContent).toContain(
      "Ficha enviada. Un moderador la revisará antes de publicarla; no se publica de inmediato.",
    );
    buttonByText(panel, "Ver la solicitud")?.click();
    expect(fake.openUrl).toHaveBeenCalledWith("https://gitlab.com/i/50");
    view.dispose();
  });

  it("replaces the file sending base_rev", async () => {
    const { panel, view, fetchMock } = await mount({
      post: (url, init) => {
        if (url.endsWith("/my/assets/flor-azul-c3d4/file") && init.method === "POST") {
          return response({ ok: true, issue_url: "https://gitlab.com/i/51" });
        }
        return null;
      },
    });

    buttonByText(panel, "Reemplazar archivo")?.click();
    await settle();
    expect(panel.textContent).toContain(
      "Archivo actual: Flor azul (revisión r2).",
    );
    chooseFile(panel, new File([PNG], "flor-nueva.png", { type: "image/png" }));
    buttonByText(panel, "Reemplazar archivo")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/my/assets/flor-azul-c3d4/file") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const [, init] = post as unknown as [string, RequestInit];
    const data = init.body as FormData;
    expect(Array.from(data.keys()).sort()).toEqual(["base_rev", "file"]);
    expect(data.get("base_rev")).toBe("2");
    expect((data.get("file") as File).name).toBe("flor-nueva.png");
    expect(panel.textContent).toContain(
      "Archivo enviado. Un moderador lo revisará antes de publicarlo; no se publica de inmediato.",
    );
    view.dispose();
  });

  it("asks to reload the list on a 409 when replacing the file", async () => {
    const { panel, view } = await mount({
      post: (url, init) => {
        if (url.endsWith("/my/assets/flor-azul-c3d4/file") && init.method === "POST") {
          return response(
            {
              ok: false,
              error: "El archivo cambió mientras lo editabas. Recarga la página.",
            },
            409,
          );
        }
        return null;
      },
    });

    buttonByText(panel, "Reemplazar archivo")?.click();
    await settle();
    chooseFile(panel, new File([PNG], "flor-nueva.png", { type: "image/png" }));
    buttonByText(panel, "Reemplazar archivo")?.click();
    await settle();

    expect(panel.textContent).toContain("Recarga la lista");
    expect(panel.textContent).not.toContain("Archivo enviado.");
    view.dispose();
  });

  it("requests removal with an optional reason and confirmation", async () => {
    const { fake, panel, view, fetchMock } = await mount({
      post: (url, init) => {
        if (url.endsWith("/my/assets/flor-azul-c3d4/retire") && init.method === "POST") {
          return response({ ok: true, issue_url: "https://gitlab.com/i/52" });
        }
        return null;
      },
    });

    buttonByText(panel, "Pedir baja")?.click();
    await settle();
    setInput(panel, "#asset-retire-reason", "  Ya no lo mantengo  ");
    buttonByText(panel, "Pedir baja")?.click();
    await settle();

    expect(fake.confirm).toHaveBeenCalledTimes(1);
    const confirmOptions = fake.confirm.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(confirmOptions["title"]).toBe("Pedir baja");
    expect(confirmOptions["confirmLabel"]).toBe("Cancelar");
    expect(confirmOptions["cancelLabel"]).toBe("Pedir baja");

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/my/assets/flor-azul-c3d4/retire") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const [, init] = post as unknown as [string, RequestInit];
    const data = init.body as FormData;
    expect(Array.from(data.keys())).toEqual(["reason"]);
    expect(data.get("reason")).toBe("Ya no lo mantengo");
    expect(panel.textContent).toContain(
      "Baja solicitada. Un moderador la revisará antes de retirar el archivo; no es inmediato.",
    );
    view.dispose();
  });

  it("uses the management code when there is no session", async () => {
    const fake = createFake();
    fake.storage.delete(SESSION_KEY);
    fake.storage.set("lbds-management-code", "LBDS-AAAAA-BBBBB-CCCCC-DDDDD");
    const codes = createManagementCodeStore(fake.ctx);
    await codes.load();
    const fetchMock = vi.fn(async (url: string) => {
      if (url === ASSETS_URL) {
        return response(assetIndex());
      }
      return response(myResponse(true));
    });
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
      managementCodes: codes,
    });
    await settle();

    expect(panel.textContent).toContain("Flor azul");
    view.dispose();
  });

  it("loads the AI declaration when editing an asset and keeps it on save", async () => {
    const assetWithAi = fullAsset({ ai: ["code", "graphics"] });
    const { panel, view, fetchMock } = await mount({
      assetsIndex: assetIndex([assetWithAi]),
      post: (url, init) => {
        if (url.endsWith("/my/assets/flor-azul-c3d4/edit") && init.method === "POST") {
          return response({ ok: true, issue_url: "https://gitlab.com/i/51" });
        }
        return null;
      },
    });

    buttonByText(panel, "Editar ficha")?.click();
    await settle();

    expect(
      panel.querySelector<HTMLInputElement>("#asset-edit-ai")?.checked,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>("#asset-edit-ai-code")?.checked,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>("#asset-edit-ai-graphics")?.checked,
    ).toBe(true);

    buttonByText(panel, "Guardar ficha")?.click();
    await settle();
    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/my/assets/flor-azul-c3d4/edit") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const data = (post?.[1] as RequestInit).body as FormData;
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog["ai"]).toEqual(["code", "graphics"]);
    view.dispose();
  });
});
