// @vitest-environment happy-dom

import { inspectZip } from "@la-base-de-sky/catalog-core";
import type { CatalogIndex } from "@la-base-de-sky/catalog-schema";
import { strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { createModProjectFs } from "../src/project-fs.js";
import { createSessionStore } from "../src/session-store.js";
import type { SessionStore } from "../src/session-store.js";
import type { Store, StoreSnapshot } from "../src/store.js";
import { mountSubmitView } from "../src/submit-view.js";
import { removeStyles } from "../src/styles.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";
import { createFakeFs } from "./fake-fs.js";
import type { FakeFs } from "./fake-fs.js";

const SESSION: Session = {
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

const START = {
  ok: true,
  device_code: "device",
  user_code: "ABCD-EFGH",
  verify_url: "https://recursos.labasedesky.es/conectar/?code=ABCD-EFGH",
  expires_in: 600,
  interval: 1,
};

const PLUGIN_FILES = {
  "Plugins/Mi plugin/meta.txt":
    "Name = Mi plugin\nVersion = 1.2.0\nCredits = Uno, Dos\n",
  "Plugins/Mi plugin/script.rb": "puts 'hola'\n",
};

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function snapshot(gameRoot: string | null): StoreSnapshot {
  return {
    gameRoot,
    projectName: "Proyecto",
    isLbdsProject: true,
    lbdsVersion: "21.1",
    projectState: null,
    projectStateError: null,
    catalog: null as CatalogIndex | null,
    catalogError: null,
    loading: false,
    loaded: true,
  };
}

interface Fake {
  ctx: ModContext;
  sessions: SessionStore;
  storage: Map<string, unknown>;
}

let activeI18n: InstalledI18n | null = null;

function createFake(initialSession: Session | null): Fake {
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
      showConfirmDialog: vi.fn(async () => true),
      showCustomDialog: vi.fn(
        (options: { render: (body: HTMLElement) => void }) => {
          const body = document.createElement("div");
          document.body.append(body);
          options.render(body);
          return { close(): void {} };
        },
      ),
    },
    clipboard: {
      writeText: vi.fn(async () => {}),
    },
    editor: {
      gameRoot: () => "/juego",
      projectName: () => "Proyecto",
    },
    log: { warn(): void {} },
  } as unknown as ModContext;
  const sessions = createSessionStore(ctx);
  void sessions.load();
  activeI18n = installI18n(ctx);
  return { ctx, sessions, storage };
}

function fakeStore(fs: FakeFs, gameRoot: string | null): Store {
  return {
    snapshot: snapshot(gameRoot),
    fs: createModProjectFs(fs),
    subscribe(): () => void {
      return () => {};
    },
    async load(): Promise<void> {},
    async reloadProjectState(): Promise<void> {},
  } as unknown as Store;
}

async function settle(): Promise<void> {
  for (let index = 0; index < 4; index += 1) {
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

async function choosePlugin(panel: HTMLElement): Promise<void> {
  let picker: HTMLSelectElement | null = null;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    picker = panel.querySelector<HTMLSelectElement>("#ms-plugin-folder");
    if (
      picker !== null &&
      Array.from(picker.options).some(
        (option) => option.value === "Plugins/Mi plugin",
      )
    ) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  if (picker === null) {
    throw new Error("missing plugin folder picker");
  }
  picker.value = "Plugins/Mi plugin";
  picker.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

function addScreenshot(panel: HTMLElement): void {
  const input = panel.querySelector<HTMLInputElement>("#ms-screenshots");
  if (input === null) {
    throw new Error("missing screenshots input");
  }
  const file = new File(["fake-png"], "captura.png", { type: "image/png" });
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function chooseZipSource(
  panel: HTMLElement,
  file: File,
): Promise<void> {
  const sourceRadio = panel.querySelector<HTMLInputElement>(
    'input[name="ms-zip-source"][value="file"]',
  );
  if (sourceRadio === null) {
    throw new Error("missing file source radio");
  }
  sourceRadio.checked = true;
  sourceRadio.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  const input = panel.querySelector<HTMLInputElement>("#ms-zip-file");
  if (input === null) {
    throw new Error("missing zip file input");
  }
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

function zipFileOf(files: Record<string, string>, name = "plugin.zip"): File {
  const entries: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    entries[path] = strToU8(content);
  }
  const bytes = zipSync(entries);
  return new File([bytes as unknown as BlobPart], name, {
    type: "application/zip",
  });
}

function sendNewPluginForm(panel: HTMLElement): void {
  setInput(panel, "#ms-name", "Mi plugin");
  setInput(panel, "#ms-description", "Un plugin para probar.");
  addScreenshot(panel);
}

async function openAnonymousTicket(panel: HTMLElement): Promise<void> {
  buttonByText(panel, "Enviar sin cuenta")?.click();
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(1000);
  vi.useRealTimers();
  await settle();
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  vi.useRealTimers();
  document.body.replaceChildren();
  removeStyles(document);
  vi.unstubAllGlobals();
});

describe("mountSubmitView", () => {
  it("shows the login view without a session", async () => {
    const fake = createFake(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    expect(panel.textContent).toContain(
      "Para enviar recursos desde Maker Studio puedes iniciar sesión con tu cuenta de GitLab o de Discord, o enviar sin cuenta.",
    );
    expect(buttonByText(panel, "Iniciar sesión")).toBeDefined();
    expect(buttonByText(panel, "Enviar sin cuenta")).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
    view.dispose();
  });

  it("sends a new resource with a ticket and shows the management code", async () => {
    vi.useFakeTimers();
    const fake = createFake(null);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(
        response({ ok: true, status: "approved", ticket: "ticket-abc" }),
      )
      .mockResolvedValueOnce(
        response({
          ok: true,
          issue_url: "https://gitlab.com/i/2",
          code: "GEST-123",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
    );
    await vi.advanceTimersByTimeAsync(0);
    await openAnonymousTicket(panel);

    expect(panel.textContent).toContain(
      "Vas a enviar sin cuenta. Al terminar recibirás un código para gestionar el recurso.",
    );
    expect(panel.querySelector("#ms-mode")).toBeNull();
    expect(buttonByText(panel, "Cancelar")).toBeDefined();

    await choosePlugin(panel);
    setInput(panel, "#ms-description", "Un plugin para probar.");
    addScreenshot(panel);
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [url, init] = fetchMock.mock.calls[2] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.labasedesky.es/submissions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Ticket ticket-abc");
    const data = init.body as FormData;
    expect(data.get("turnstile")).toBeNull();

    expect(panel.textContent).toContain("GEST-123");
    expect(panel.textContent).toContain(
      "Guárdalo en un lugar seguro: es la única forma de gestionar tu recurso sin cuenta y no lo volveremos a mostrar.",
    );
    const copy = buttonByText(panel, "Copiar código");
    expect(copy).toBeDefined();
    copy?.click();
    await settle();
    expect(
      (fake.ctx.clipboard.writeText as unknown as { mock: { calls: unknown[][] } })
        .mock.calls[0]?.[0],
    ).toBe("GEST-123");
    expect(buttonByText(panel, "Copiado")).toBeDefined();
    view.dispose();
  });

  it("goes back to the login view with the error when the ticket has expired", async () => {
    vi.useFakeTimers();
    const fake = createFake(null);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(
        response({ ok: true, status: "approved", ticket: "ticket-abc" }),
      )
      .mockResolvedValueOnce(
        response(
          {
            ok: false,
            error:
              "El permiso para enviar sin cuenta ha caducado o ya se ha usado. Vuelve a pedirlo.",
          },
          401,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
    );
    await vi.advanceTimersByTimeAsync(0);
    await openAnonymousTicket(panel);
    await choosePlugin(panel);
    setInput(panel, "#ms-description", "Un plugin para probar.");
    addScreenshot(panel);
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(panel.textContent).toContain(
      "El permiso para enviar sin cuenta ha caducado o ya se ha usado. Vuelve a pedirlo.",
    );
    expect(buttonByText(panel, "Iniciar sesión")).toBeDefined();
    expect(buttonByText(panel, "Enviar sin cuenta")).toBeDefined();
    expect(panel.querySelector("#ms-mode")).toBeNull();
    view.dispose();
  });

  it("fills name and credits from a plugin folder and sends a ZIP", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn(async () =>
      response({ ok: true, issue_url: "https://gitlab.com/i/1" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    expect(panel.textContent).toContain("Sesión iniciada como @diego.");

    await choosePlugin(panel);

    const name = panel.querySelector<HTMLInputElement>("#ms-name");
    const credits = panel.querySelector<HTMLTextAreaElement>("#ms-credits");
    expect(name?.value).toBe("Mi plugin");
    expect(credits?.value).toBe("Uno\nDos");

    setInput(panel, "#ms-description", "Un plugin para probar.");
    addScreenshot(panel);

    const send = buttonByText(panel, "Enviar");
    expect(send).toBeDefined();
    send?.click();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.labasedesky.es/submissions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token-123");

    const data = init.body as FormData;
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog["name"]).toBe("Mi plugin");
    expect(data.get("turnstile")).toBeNull();

    const zip = data.get("zip") as File;
    expect(zip.name).toBe("mi-plugin.zip");
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const inspection = inspectZip(bytes);
    expect(inspection.ok).toBe(true);
    if (inspection.ok) {
      expect(inspection.plugins[0]?.name).toBe("Mi plugin");
    }

    expect(panel.textContent).toContain(
      "Recurso enviado. El equipo de moderación lo revisará y te avisará.",
    );
    view.dispose();
  });

  it("paints a server error in the field it belongs to", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response(
          {
            ok: false,
            error: "Revisa los campos marcados.",
            fields: { name: "Ya hay un recurso con ese nombre." },
          },
          400,
        ),
      ),
    );
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    await choosePlugin(panel);
    setInput(panel, "#ms-description", "Un plugin para probar.");
    addScreenshot(panel);

    buttonByText(panel, "Enviar")?.click();
    await settle();

    const name = panel.querySelector<HTMLInputElement>("#ms-name");
    expect(name?.getAttribute("aria-invalid")).toBe("true");
    const error = panel.querySelector<HTMLElement>(
      '[data-error-for="name"]',
    );
    expect(error?.textContent).toBe("Ya hay un recurso con ese nombre.");
    expect(error?.hidden).toBe(false);
    expect(panel.querySelector(".ms-summary")?.textContent).toContain(
      "Nombre: Ya hay un recurso con ese nombre.",
    );
    view.dispose();
  });

  it("clears the session and goes back to the login view on 401", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response(
          {
            ok: false,
            error: "Tu sesión ha caducado. Vuelve a iniciar sesión.",
          },
          401,
        ),
      ),
    );
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    const mode = panel.querySelector<HTMLSelectElement>("#ms-mode");
    expect(mode).not.toBeNull();
    if (mode !== null) {
      mode.value = "version";
      mode.dispatchEvent(new Event("change", { bubbles: true }));
    }
    await settle();

    expect(fake.storage.has(SESSION_KEY)).toBe(false);
    expect(panel.textContent).toContain(
      "Tu sesión ha caducado. Vuelve a iniciar sesión.",
    );
    expect(buttonByText(panel, "Iniciar sesión")).toBeDefined();
    view.dispose();
  });

  it("says there are no published resources when /my is empty", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          ok: true,
          user: SESSION.account.user,
          discord: null,
          resources: [],
        }),
      ),
    );
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    const mode = panel.querySelector<HTMLSelectElement>("#ms-mode");
    if (mode !== null) {
      mode.value = "version";
      mode.dispatchEvent(new Event("change", { bubbles: true }));
    }
    await settle();

    expect(panel.textContent).toContain(
      "Todavía no tienes recursos publicados con esta cuenta.",
    );
    expect(buttonByText(panel, "Enviar versión")).toBeUndefined();
    view.dispose();
  });

  it("does not ask to leave when only the default credits were prefilled", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    expect(
      panel.querySelector<HTMLTextAreaElement>("#ms-credits")?.value,
    ).toBe("diego");
    const proceed = vi.fn();
    expect(view.requestClose(proceed)).toBe(true);
    expect(fake.ctx.ui.showConfirmDialog).not.toHaveBeenCalled();
    view.dispose();
  });

  it("asks before leaving with unsaved changes and runs proceed once on confirm", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    setInput(panel, "#ms-name", "Algo escrito");
    const proceed = vi.fn();
    (
      fake.ctx.ui.showConfirmDialog as unknown as {
        mockResolvedValue(value: boolean): void;
      }
    ).mockResolvedValue(false);
    expect(view.requestClose(proceed)).toBe(false);

    const confirm = (fake.ctx.ui.showConfirmDialog as unknown as {
      mock: { calls: unknown[][] };
    }).mock.calls[0]?.[0] as Record<string, unknown>;
    expect(confirm["title"]).toBe("Salir del envío");
    expect(confirm["message"]).toBe(
      "Si sales, el texto que has escrito se guarda como borrador. Las imágenes y el ZIP no se guardan.",
    );
    expect(confirm["confirmLabel"]).toBe("Seguir editando");
    expect(confirm["cancelLabel"]).toBe("Salir");

    await settle();
    expect(proceed).toHaveBeenCalledTimes(1);
    view.dispose();
  });

  it("does not run proceed when the maker keeps editing", async () => {
    const fake = createFake(SESSION);
    (
      fake.ctx.ui.showConfirmDialog as unknown as {
        mockResolvedValue(value: boolean): void;
      }
    ).mockResolvedValue(true);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    setInput(panel, "#ms-name", "Algo escrito");
    const proceed = vi.fn();
    expect(view.requestClose(proceed)).toBe(false);
    await settle();
    expect(proceed).not.toHaveBeenCalled();
    view.dispose();
  });

  it("keeps the last proceed when another request arrives while confirming", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    setInput(panel, "#ms-name", "Algo escrito");
    const first = vi.fn();
    const second = vi.fn();
    let resolveConfirm!: (keepEditing: boolean) => void;
    (
      fake.ctx.ui.showConfirmDialog as unknown as {
        mockImplementation(
          impl: () => Promise<boolean>,
        ): void;
      }
    ).mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    expect(view.requestClose(first)).toBe(false);
    expect(view.requestClose(second)).toBe(false);
    expect(fake.ctx.ui.showConfirmDialog).toHaveBeenCalledTimes(1);

    // The second request replaced the pending proceed; resolving the
    // native dialog with Discard (false under the swapped labels) runs it.
    resolveConfirm(false);
    await settle();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    view.dispose();
  });

  it("starts with a new version of the resource asked for", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          ok: true,
          user: SESSION.account.user,
          discord: null,
          resources: [
            {
              id: "res-1",
              name: "Mi plugin",
              type: "plugin",
              tag: "1.2.0",
            },
          ],
          submissions: [],
        }),
      ),
    );
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
      { initialVersionFor: "res-1" },
    );
    await settle();

    const mode = panel.querySelector<HTMLSelectElement>("#ms-mode");
    expect(mode?.value).toBe("version");
    const picker = panel.querySelector<HTMLSelectElement>("#ms-resource");
    expect(picker?.value).toBe("res-1");
    expect(panel.textContent).toContain("Subir versión nueva");
    expect(buttonByText(panel, "Enviar versión")).toBeDefined();
    view.dispose();
  });

  it("submits an external tool with URL and instructions and no ZIP", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn(async () =>
      response({ ok: true, issue_url: "https://gitlab.com/i/3" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    const radio = panel.querySelector<HTMLInputElement>(
      'input[data-field="type"][value="external"]',
    );
    expect(radio).not.toBeNull();
    radio!.checked = true;
    radio!.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();

    expect(panel.querySelector("#ms-url")).not.toBeNull();
    expect(panel.querySelector('[data-field="zip"]')).toBeNull();

    setInput(panel, "#ms-name", "Mi herramienta");
    setInput(panel, "#ms-description", "Una herramienta para probar.");
    setInput(panel, "#ms-instructions", "Descarga y ejecuta.");
    setInput(panel, "#ms-url", "https://example.com/herramienta");
    addScreenshot(panel);
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const data = init.body as FormData;
    expect(data.get("zip")).toBeNull();
    expect(data.get("screenshot")).not.toBeNull();
    const catalog = JSON.parse(String(data.get("catalog"))) as Record<
      string,
      unknown
    >;
    expect(catalog["type"]).toBe("external");
    expect(catalog["url"]).toBe("https://example.com/herramienta");
    expect(catalog["instructions"]).toBe("Descarga y ejecuta.");
    view.dispose();
  });

  it("inserts a screenshot into the instructions at the cursor", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    addScreenshot(panel);
    setInput(panel, "#ms-instructions", "Antes ");

    buttonByText(panel, "Insertar captura 1")?.click();
    await settle();

    const instructions = panel.querySelector<HTMLTextAreaElement>(
      "#ms-instructions",
    );
    expect(instructions?.value).toContain(
      "![Captura 1](docs/capturas/1.png)",
    );
    view.dispose();
  });

  it("opens a preview of the resource being filled in", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    setInput(panel, "#ms-name", "Mi plugin");
    setInput(panel, "#ms-description", "Un plugin para probar.");
    setInput(panel, "#ms-instructions", "Copia la carpeta en Plugins.");

    expect(buttonByText(panel, "Ver preview")).toBeDefined();
    buttonByText(panel, "Ver preview")?.click();
    await settle();

    expect(document.body.textContent).toContain("Tarjeta en el catálogo");
    expect(document.body.textContent).toContain("Mi plugin");
    expect(document.body.textContent).toContain("Página del recurso");
    expect(document.body.textContent).toContain(
      "Copia la carpeta en Plugins.",
    );
    expect(buttonByText(panel, "Ocultar preview")).toBeDefined();

    buttonByText(panel, "Ocultar preview")?.click();
    await settle();
    expect(
      panel.querySelector<HTMLElement>("#ms-preview-container")?.hidden,
    ).toBe(true);
    expect(buttonByText(panel, "Ver preview")).toBeDefined();
    view.dispose();
  });

  it("renders inserted screenshots in the preview instructions and leaves the rest for the gallery", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    addScreenshot(panel);
    addScreenshot(panel);
    setInput(panel, "#ms-instructions", "Antes ");
    buttonByText(panel, "Insertar captura 1")?.click();
    await settle();

    buttonByText(panel, "Ver preview")?.click();
    await settle();

    expect(panel.textContent).not.toContain(
      "![Captura 1](docs/capturas/1.png)",
    );
    const instructions = panel.querySelector<HTMLElement>(
      ".ms-preview-instructions",
    );
    const instructionImages = instructions?.querySelectorAll("img") ?? [];
    expect(instructionImages).toHaveLength(1);
    expect(instructionImages[0]?.src).toMatch(/^blob:/);
    const gallery = panel.querySelector<HTMLElement>(".ms-preview-gallery");
    const galleryImages = gallery?.querySelectorAll("img") ?? [];
    expect(galleryImages).toHaveLength(1);
    expect(galleryImages[0]?.src).not.toBe(instructionImages[0]?.src);
    view.dispose();
  });

  it("prefills credits with the signed-in username", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    expect(
      panel.querySelector<HTMLTextAreaElement>("#ms-credits")?.value,
    ).toBe("diego");
    view.dispose();
  });

  it("saves, restores and discards the draft of the new submission form", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const first = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    expect(panel.textContent).toContain(
      "Lo que escribes se guarda como borrador automáticamente. Las imágenes y el ZIP no se guardan.",
    );
    setInput(panel, "#ms-name", "Borrador guardado");
    setInput(panel, "#ms-description", "Una descripción.");
    await new Promise((resolve) => setTimeout(resolve, 450));

    expect(fake.storage.has("lbds-submit-draft")).toBe(true);
    first.dispose();
    panel.replaceChildren();

    const second = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    const name = panel.querySelector<HTMLInputElement>("#ms-name");
    const description = panel.querySelector<HTMLTextAreaElement>(
      "#ms-description",
    );
    expect(name?.value).toBe("Borrador guardado");
    expect(description?.value).toBe("Una descripción.");
    expect(panel.textContent).toContain(
      "Se ha recuperado un borrador guardado. Las imágenes y el ZIP no se guardan.",
    );

    buttonByText(panel, "Descartar borrador")?.click();
    await settle();

    expect(fake.storage.has("lbds-submit-draft")).toBe(false);
    expect(
      panel.querySelector<HTMLInputElement>("#ms-name")?.value,
    ).toBe("");
    expect(
      panel.querySelector<HTMLTextAreaElement>("#ms-description")?.value,
    ).toBe("");
    expect(panel.textContent).not.toContain(
      "Se ha recuperado un borrador guardado.",
    );
    second.dispose();
  });

  it("clears the draft after a successful submission", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({ ok: true, issue_url: "https://gitlab.com/i/9" }),
      ),
    );
    const panel = document.createElement("div");
    document.body.append(panel);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(PLUGIN_FILES), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    await choosePlugin(panel);
    setInput(panel, "#ms-name", "Mi plugin");
    setInput(panel, "#ms-description", "Un plugin para probar.");
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(fake.storage.has("lbds-submit-draft")).toBe(true);
    addScreenshot(panel);

    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(panel.textContent).toContain(
      "Recurso enviado. El equipo de moderación lo revisará y te avisará.",
    );
    expect(fake.storage.has("lbds-submit-draft")).toBe(false);
    view.dispose();
    expect(fake.storage.has("lbds-submit-draft")).toBe(false);
  });

  it("keeps the draft when the maker confirms leaving", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);
    (
      fake.ctx.ui.showConfirmDialog as unknown as {
        mockResolvedValue(value: boolean): void;
      }
    ).mockResolvedValue(false);

    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    setInput(panel, "#ms-name", "Algo escrito");

    const proceed = vi.fn();
    expect(view.requestClose(proceed)).toBe(false);
    await settle();

    expect(proceed).toHaveBeenCalledTimes(1);
    const stored = fake.storage.get("lbds-submit-draft") as
      | { fields?: { name?: string } }
      | undefined;
    expect(stored?.fields?.name).toBe("Algo escrito");
    view.dispose();
    expect(fake.storage.has("lbds-submit-draft")).toBe(true);
  });

  it("shows the publishing guide link in the Enviar tab", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    const link = Array.from(panel.querySelectorAll<HTMLAnchorElement>("a")).find(
      (anchor) => anchor.textContent === "Guía para publicar",
    );
    expect(link).toBeDefined();
    expect(link?.getAttribute("href")).toBe(
      "https://wiki.labasedesky.es/pages/publicar-plugins.html#maker-studio",
    );
    view.dispose();
  });

  it("arranges a manually chosen plugin ZIP and sends the arranged copy", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn(async () =>
      response({ ok: true, issue_url: "https://gitlab.com/i/20" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    await chooseZipSource(panel, zipFileOf({ "script.rb": "puts 'hola'" }));
    sendNewPluginForm(panel);
    setInput(panel, "#ms-version", "2.3.0");
    setInput(panel, "#ms-credits", "Diego");
    await settle();
    expect(panel.textContent).toContain(
      "Lo instalaremos en Plugins/Mi plugin/.",
    );
    expect(panel.textContent).toContain(
      "Crearemos el meta.txt con el nombre, la versión y los créditos del formulario.",
    );
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const data = init.body as FormData;
    const zip = data.get("zip") as File;
    expect(zip.name).toBe("plugin.zip");
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const decoder = new TextDecoder();
    expect(
      entries["Plugins/Mi plugin/script.rb"] === undefined
        ? null
        : decoder.decode(entries["Plugins/Mi plugin/script.rb"]),
    ).toBe("puts 'hola'");
    const meta = decoder.decode(entries["Plugins/Mi plugin/meta.txt"]);
    expect(meta).toBe(
      "Name = Mi plugin\nVersion = 2.3.0\nCredits = Diego\n",
    );
    view.dispose();
  });

  it("asks for name and version when the manual ZIP needs meta.txt", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn(async () =>
      response({ ok: true, issue_url: "https://gitlab.com/i/21" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    await chooseZipSource(panel, zipFileOf({ "script.rb": "puts 'hola'" }));
    sendNewPluginForm(panel);
    setInput(panel, "#ms-version", "");
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(panel.textContent).toContain(
      "Tu ZIP no trae meta.txt. Escribe el nombre del recurso y la versión y lo creamos por ti.",
    );
    expect(panel.querySelector<HTMLInputElement>("#ms-version")).not.toBeNull();

    setInput(panel, "#ms-version", "2.0.0");
    buttonByText(panel, "Enviar")?.click();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const data = init.body as FormData;
    const zip = data.get("zip") as File;
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const meta = new TextDecoder().decode(
      entries["Plugins/Mi plugin/meta.txt"],
    );
    expect(meta).toContain("Version = 2.0.0");
    view.dispose();
  });

  it("arranges a manually chosen new-version ZIP with the catalog's folders", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/my") && init?.method !== "POST") {
        return response({
          ok: true,
          user: SESSION.account.user,
          discord: null,
          resources: [
            { id: "res-1", name: "Mi plugin", type: "plugin", tag: "1.2.0" },
          ],
        });
      }
      if (url.endsWith("/my/resources/res-1/version")) {
        return response({ ok: true, issue_url: "https://gitlab.com/i/22" });
      }
      return response({ ok: false, error: "No esperado." }, 500);
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = fakeStore(createFakeFs(), "/juego");
    (store.snapshot as StoreSnapshot).catalog = {
      format: 1,
      generated_at: "2026-01-01T00:00:00Z",
      builtin_plugins: [],
      resources: [
        {
          id: "res-1",
          plugins: [
            { name: "Mi plugin", dir: "Plugins/[LBDS] Mi plugin" },
          ],
        },
      ],
    } as unknown as CatalogIndex;
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountSubmitView(
      fake.ctx,
      store,
      fake.sessions,
      panel,
      { initialVersionFor: "res-1" },
    );
    await settle();

    await chooseZipSource(
      panel,
      zipFileOf({
        "meta.txt": "Name = Mi plugin\nVersion = 1.3.0\n",
        "script.rb": "puts 'hola'",
        "Graphics/a.png": "png",
      }),
    );
    expect(panel.textContent).toContain(
      "Lo instalaremos en Plugins/[LBDS] Mi plugin/.",
    );
    buttonByText(panel, "Enviar versión")?.click();
    await settle();

    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith("/my/resources/res-1/version") &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const data = (post?.[1] as RequestInit).body as FormData;
    const zip = data.get("zip") as File;
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(entries["Plugins/[LBDS] Mi plugin/script.rb"]).toBeDefined();
    expect(entries["Plugins/[LBDS] Mi plugin/meta.txt"]).toBeDefined();
    expect(entries["Graphics/a.png"]).toBeDefined();
    expect(data.get("version")).toBe("1.3.0");
    view.dispose();
  });

  it("rejects an AI declaration without parts", async () => {
    const fake = createFake(SESSION);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const panel = document.createElement("div");
    document.body.append(panel);
    const view = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();

    setInput(panel, "#ms-name", "Mi plugin");
    setInput(panel, "#ms-description", "Un plugin para probar.");
    addScreenshot(panel);
    panel.querySelector<HTMLInputElement>("#ms-ai")?.click();
    buttonByText(panel, "Enviar")?.click();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    const error = panel.querySelector<HTMLElement>('[data-error-for="ai"]');
    expect(error?.textContent).toBe("Marca qué partes están hechas con IA.");
    expect(error?.hidden).toBe(false);
    view.dispose();
  });

  it("saves and restores the AI declaration in the draft", async () => {
    const fake = createFake(SESSION);
    vi.stubGlobal("fetch", vi.fn());
    const panel = document.createElement("div");
    document.body.append(panel);

    const first = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    panel.querySelector<HTMLInputElement>("#ms-ai")?.click();
    panel.querySelector<HTMLInputElement>("#ms-ai-graphics")?.click();
    panel.querySelector<HTMLInputElement>("#ms-ai-text")?.click();
    await new Promise((resolve) => setTimeout(resolve, 450));
    const stored = fake.storage.get("lbds-submit-draft") as {
      fields?: { ai?: string };
    };
    expect(stored.fields?.ai).toBe("graphics,text");
    first.dispose();
    panel.replaceChildren();

    const second = mountSubmitView(
      fake.ctx,
      fakeStore(createFakeFs(), "/juego"),
      fake.sessions,
      panel,
    );
    await settle();
    expect(panel.querySelector<HTMLInputElement>("#ms-ai")?.checked).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>("#ms-ai-graphics")?.checked,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>("#ms-ai-text")?.checked,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>("#ms-ai-code")?.checked,
    ).toBe(false);
    second.dispose();
  });
});
