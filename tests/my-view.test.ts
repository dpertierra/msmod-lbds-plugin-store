// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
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
});
