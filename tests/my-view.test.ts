// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { createManagementCodeStore } from "../src/management-code.js";
import { mountMyView } from "../src/my-view.js";
import type { MyResponse } from "../src/my-view.js";
import { createSessionStore } from "../src/session-store.js";
import { removeStyles } from "../src/styles.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";

const SESSION: Session = {
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

interface Fake {
  ctx: ModContext;
  sessions: ReturnType<typeof createSessionStore>;
  storage: Map<string, unknown>;
}

let activeI18n: InstalledI18n | null = null;

function createFake(initialSession: Session | null = SESSION): Fake {
  const storage = new Map<string, unknown>();
  if (initialSession !== null) {
    storage.set(SESSION_KEY, initialSession);
  }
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
      openUrl: vi.fn(async () => {}),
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
  return { ctx, sessions: createSessionStore(ctx), storage };
}

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function fullResponse(): MyResponse {
  return {
    user: null,
    discord: null,
    resources: [
      {
        id: "mi-plugin",
        name: "Mi plugin",
        type: "plugin",
        catalog_url: "https://recursos.labasedesky.es/recurso/mi-plugin/",
        repo_url: "https://gitlab.com/diego/mi-plugin",
        tag: "1.2.0",
        can_manage: true,
        linkable: true,
      },
      {
        id: "herramienta",
        name: "Herramienta",
        type: "external",
        catalog_url: "https://recursos.labasedesky.es/recurso/herramienta/",
        repo_url: "https://example.com/herramienta",
        tag: null,
        can_manage: false,
        linkable: false,
      },
    ],
    submissions: [
      {
        iid: 7,
        kind: "new",
        title: "Añadir Mi plugin",
        status: "incomplete",
        status_text: "Falta algo: revisa el motivo",
        issue_url: "https://gitlab.com/solicitudes/7",
        created_at: "2026-01-05T10:00:00Z",
        resource_id: "mi-plugin",
        reason: "Falta la licencia.",
      },
      {
        iid: 8,
        kind: "update",
        title: "Actualizar Mi plugin",
        status: "published",
        status_text: "Publicado",
        issue_url: "https://gitlab.com/solicitudes/8",
        created_at: "2026-02-10T10:00:00Z",
        resource_id: "mi-plugin",
        reason: null,
      },
    ],
  };
}

async function settle(): Promise<void> {
  for (let index = 0; index < 6; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function cardFor(panel: HTMLElement, name: string): HTMLElement | null {
  return (
    Array.from(panel.querySelectorAll<HTMLElement>(".ms-my-card")).find(
      (card) => card.querySelector("h3")?.textContent === name,
    ) ?? null
  );
}

function buttonByText(
  container: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.textContent === text,
  );
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  removeStyles(document);
});

describe("mountMyView", () => {
  it("paints the resources and the submissions from /my", async () => {
    const fake = createFake();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(fullResponse())),
    );
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);
    const onUploadVersion = vi.fn();

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion,
    });
    await settle();

    expect(panel.textContent).toContain("Tus recursos");
    expect(panel.textContent).toContain("Tus solicitudes");
    expect(panel.textContent).toContain("Plugin · v1.2.0");
    expect(panel.textContent).toContain(
      "Tus recursos enviados con Discord pueden pasar a tu cuenta de GitLab.",
    );
    expect(panel.textContent).toContain("Añadir Mi plugin");
    expect(panel.textContent).toContain("Falta algo: revisa el motivo");
    expect(panel.textContent).toContain("5 de enero de 2026");
    expect(panel.textContent).toContain("Motivo: Falta la licencia.");

    const plugin = cardFor(panel, "Mi plugin");
    const external = cardFor(panel, "Herramienta");
    expect(plugin).not.toBeNull();
    expect(external).not.toBeNull();
    expect(
      (plugin as HTMLElement)
        .querySelector(".lbds-card-actions")
        ?.classList.contains("lbds-my-actions"),
    ).toBe(true);

    const upload = buttonByText(plugin as HTMLElement, "Subir versión nueva");
    expect(upload).toBeDefined();
    expect(
      buttonByText(external as HTMLElement, "Subir versión nueva"),
    ).toBeUndefined();
    expect(buttonByText(plugin as HTMLElement, "Editar ficha")).toBeDefined();
    expect(
      buttonByText(plugin as HTMLElement, "Ver en el catálogo"),
    ).toBeDefined();
    expect(buttonByText(plugin as HTMLElement, "Repositorio")).toBeDefined();

    upload?.click();
    expect(onUploadVersion).toHaveBeenCalledWith("mi-plugin");

    const submission = panel.querySelector(".ms-submission");
    const link = submission === null ? undefined : buttonByText(submission as HTMLElement, "Ver la solicitud");
    link?.click();
    expect(fake.ctx.ui.openUrl).toHaveBeenCalledWith(
      "https://gitlab.com/solicitudes/7",
    );

    view.dispose();
  });

  it("clears the session when /my answers 401", async () => {
    const fake = createFake();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({ ok: false, error: "Tu sesión ha caducado." }, 401),
      ),
    );
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();

    expect(fake.sessions.current()).toBeNull();
    expect(fake.storage.has(SESSION_KEY)).toBe(false);
    view.dispose();
  });

  it("shows the error with a retry button", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ ok: false, error: "Sin conexión." }, 500))
      .mockResolvedValueOnce(response(fullResponse()));
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();

    expect(panel.textContent).toContain("Sin conexión.");
    buttonByText(panel, "Volver a intentar")?.click();
    await settle();

    expect(panel.textContent).toContain("Mi plugin");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.dispose();
  });

  it("edits the entry in place and keeps its screenshots", async () => {
    const fake = createFake();
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/catalog") && init?.method === "POST") {
        return response({ ok: true, issue_url: "https://gitlab.com/i/9" });
      }
      if (url.includes("/catalog")) {
        return response({
          ok: true,
          catalog: {
            schema: 1,
            type: "plugin",
            name: "Mi plugin",
            description: "Un plugin para probar.",
            tags: [],
            screenshots: ["docs/capturas/1.png"],
          },
          screenshots: [
            { path: "docs/capturas/1.png", url: "https://example.com/1.png" },
          ],
        });
      }
      return response(fullResponse());
    });
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();

    buttonByText(cardFor(panel, "Mi plugin") as HTMLElement, "Editar ficha")?.click();
    await settle();

    const name = document.querySelector<HTMLInputElement>("#edit-name");
    expect(name?.value).toBe("Mi plugin");
    expect(document.body.textContent).toContain("Tipo: Plugin");

    buttonByText(document.body, "Guardar ficha")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        url.includes("/catalog") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const data = (post?.[1] as RequestInit).body as FormData;
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog["screenshots"]).toEqual(["docs/capturas/1.png"]);
    expect(data.get("keep_screenshots")).toBe(
      JSON.stringify(["docs/capturas/1.png"]),
    );
    expect(document.body.textContent).toContain(
      "Ficha enviada. El catálogo se actualizará en unos minutos.",
    );
    view.dispose();
  });

  it("inserts existing screenshots into instructions and shows the preview", async () => {
    const fake = createFake();
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/catalog")) {
        return response({
          ok: true,
          catalog: {
            schema: 1,
            type: "plugin",
            name: "Mi plugin",
            description: "Un plugin para probar.",
            tags: ["combate"],
            screenshots: ["docs/capturas/1.png"],
          },
          screenshots: [
            { path: "docs/capturas/1.png", url: "https://example.com/1.png" },
          ],
        });
      }
      return response(fullResponse());
    });
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();
    buttonByText(
      cardFor(panel, "Mi plugin") as HTMLElement,
      "Editar ficha",
    )?.click();
    await settle();

    const instructions = document.querySelector<HTMLTextAreaElement>(
      "#edit-instructions",
    );
    expect(instructions).not.toBeNull();
    const insert = buttonByText(panel, "Insertar captura 1");
    expect(insert).toBeDefined();
    insert?.click();
    expect(instructions?.value).toBe(
      "![Captura 1](docs/capturas/1.png)",
    );

    const preview = buttonByText(panel, "Ver preview");
    expect(preview).toBeDefined();
    preview?.click();
    const container = panel.querySelector<HTMLElement>(
      "#edit-preview-container",
    );
    expect(container?.hidden).toBe(false);
    expect(container?.querySelector(".ms-preview")).not.toBeNull();
    const previewImage = container?.querySelector<HTMLImageElement>(
      ".ms-preview-instructions img",
    );
    expect(previewImage?.getAttribute("src")).toBe("https://example.com/1.png");
    view.dispose();
  });

  it("loads the resources with a management code", async () => {
    const fake = createFake(null);
    fake.storage.set("lbds-management-code", "LBDS-AAAAA-BBBBB-CCCCC-DDDDD");
    const codes = createManagementCodeStore(fake.ctx);
    await codes.load();
    const fetchMock = vi.fn(async () => response(fullResponse()));
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
      managementCodes: codes,
    });
    await settle();

    expect(panel.textContent).toContain("Usando un código de gestión.");
    expect(panel.textContent).toContain("Mi plugin");
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect((init.headers as Record<string, string>)["X-Management-Code"]).toBe(
      "LBDS-AAAAA-BBBBB-CCCCC-DDDDD",
    );
    view.dispose();
  });

  it("links Discord resources to GitLab through the API", async () => {
    const fake = createFake();
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/my/link-gitlab") && init?.method === "POST") {
        return response({
          ok: true,
          issues: ["https://gitlab.com/solicitudes/10"],
        });
      }
      return response(fullResponse());
    });
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();

    const link = Array.from(panel.querySelectorAll<HTMLButtonElement>("button")).find(
      (candidate) => candidate.textContent?.includes("Maintainer"),
    );
    link?.click();
    await settle();

    expect(panel.textContent).toContain(
      "Listo. En unos minutos serás Maintainer.",
    );
    expect(panel.textContent).not.toContain("mensaje privado");
    view.dispose();
  });

  it("loads the AI declaration when editing and keeps it on save", async () => {
    const fake = createFake();
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/catalog") && init?.method === "POST") {
        return response({ ok: true, issue_url: "https://gitlab.com/i/11" });
      }
      if (url.includes("/catalog")) {
        return response({
          ok: true,
          catalog: {
            schema: 1,
            type: "plugin",
            name: "Mi plugin",
            description: "Un plugin para probar.",
            tags: [],
            ai: ["graphics", "code"],
            screenshots: ["docs/capturas/1.png"],
          },
          screenshots: [
            { path: "docs/capturas/1.png", url: "https://example.com/1.png" },
          ],
        });
      }
      return response(fullResponse());
    });
    vi.stubGlobal("fetch", fetchMock);
    await fake.sessions.load();
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountMyView(fake.ctx, fake.sessions, panel, {
      onUploadVersion: vi.fn(),
    });
    await settle();
    buttonByText(
      cardFor(panel, "Mi plugin") as HTMLElement,
      "Editar ficha",
    )?.click();
    await settle();

    const declared = document.querySelector<HTMLInputElement>("#edit-ai");
    expect(declared?.checked).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>("#edit-ai-code")?.checked,
    ).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>("#edit-ai-graphics")?.checked,
    ).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>("#edit-ai-audio")?.checked,
    ).toBe(false);

    buttonByText(document.body, "Guardar ficha")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        url.includes("/catalog") &&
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
