// @vitest-environment happy-dom

import { createHash } from "node:crypto";

import {
  assetRecordId,
  installAsset,
  readProjectState,
} from "@la-base-de-sky/catalog-core";
import type { Asset, AssetIndex } from "@la-base-de-sky/catalog-schema";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mountKecleonView } from "../src/kecleon-view.js";
import type { KecleonView } from "../src/kecleon-view.js";
import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { createModProjectFs } from "../src/project-fs.js";
import {
  ASSETS_URL,
  createAssetStore,
} from "../src/asset-store.js";
import { removeStyles } from "../src/styles.js";
import type { Store, StoreSnapshot } from "../src/store.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";
import { createFakeFs } from "./fake-fs.js";
import type { FakeFs } from "./fake-fs.js";

const PNG_R1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4,
]);
const PNG_R2 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 5, 6, 7, 8,
]);
const PNG_OTHER = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 10, 11, 12,
]);
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 1, 2, 3]);

const FLOR_URL = "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r1.png";
const FLOR_R2_URL =
  "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r2.png";
const ROCA_URL =
  "https://recursos.labasedesky.es/assets/roca-oscura-e5f6/r1.png";
const MUSICA_URL =
  "https://recursos.labasedesky.es/assets/musica-pueblo-f1a2/r1.ogg";

let activeI18n: InstalledI18n | null = null;
const activeViews: KecleonView[] = [];

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function imageAsset(
  id: string,
  name: string,
  extra: Partial<Asset> = {},
): Asset {
  const bytes = PNG_R1;
  const url = `https://recursos.labasedesky.es/assets/${id}/r1.png`;
  return {
    id,
    kind: "image",
    name,
    description: "",
    tags: [],
    credits: ["Alguien"],
    license: "Uso libre",
    dest: "Graphics/Tilesets",
    filename: `${id}.png`,
    rev: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    gitlab_user: null,
    file: {
      url,
      sha256: sha256(bytes),
      size: bytes.length,
      width: 16,
      height: 16,
    },
    thumb: {
      url: `https://recursos.labasedesky.es/assets/${id}/r1-thumb.png`,
      width: 16,
      height: 16,
    },
    ...extra,
  };
}

function fixtureAssets(): { index: AssetIndex; assets: Asset[] } {
  const flor = imageAsset("flor-azul-c3d4", "Flor azul", {
    description: "Flor silvestre de 16 px.",
    tags: ["flor", "naturaleza"],
    credits: ["Ana"],
    license: "CC BY 4.0",
    dest: "Graphics/Characters",
    filename: "flor-azul.png",
    updated_at: "2026-01-10T10:00:00.000Z",
    file: {
      url: FLOR_URL,
      sha256: sha256(PNG_R1),
      size: PNG_R1.length,
      width: 16,
      height: 16,
    },
  });
  const roca = imageAsset("roca-oscura-e5f6", "Roca oscura", {
    ai: ["graphics"],
    description: "Roca con musgo.",
    tags: ["roca", "naturaleza"],
    credits: ["DPertierra", "Ana"],
    license: "Uso libre con créditos",
    dest: "Graphics/Tilesets",
    filename: "roca-oscura.png",
    updated_at: "2026-02-10T10:00:00.000Z",
    file: {
      url: ROCA_URL,
      sha256: sha256(PNG_R1),
      size: PNG_R1.length,
      width: 32,
      height: 32,
    },
  });
  const musica: Asset = {
    id: "musica-pueblo-f1a2",
    kind: "audio",
    name: "Música de pueblo",
    description: "Bucle tranquilo.",
    tags: ["pueblo", "musica"],
    credits: ["Diego"],
    license: "CC BY 4.0",
    dest: "Audio/BGM",
    filename: "musica-pueblo.ogg",
    rev: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-03-10T10:00:00.000Z",
    gitlab_user: null,
    file: {
      url: MUSICA_URL,
      sha256: sha256(OGG),
      size: OGG.length,
      width: null,
      height: null,
    },
    thumb: null,
  };
  const assets = [flor, roca, musica];
  return {
    assets,
    index: {
      format: 1,
      generated_at: "2026-03-01T00:00:00.000Z",
      assets,
    },
  };
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function bytesResponse(bytes: Uint8Array): Response {
  const copy = bytes.slice();
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () =>
      copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
  } as Response;
}

function stubFetch(
  indexRef: { current: AssetIndex },
  files: Map<string, Uint8Array>,
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url === ASSETS_URL) {
      return jsonResponse(indexRef.current);
    }
    const bytes = files.get(url);
    if (bytes !== undefined) {
      return bytesResponse(bytes);
    }
    return {
      ok: false,
      status: 404,
      arrayBuffer: async () => new ArrayBuffer(0),
      json: async () => ({}),
    } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function createFakeContext(): {
  ctx: ModContext;
  fakeFs: FakeFs;
  openUrl: ReturnType<typeof vi.fn>;
  storage: Map<string, unknown>;
} {
  const openUrl = vi.fn(async () => {});
  const storage = new Map<string, unknown>();
  const fakeFs = createFakeFs({
    "Game.ini": "[Game]\n",
    "Data/Scripts.rxdata": new Uint8Array([0]),
    "Data/Scripts/999_Main/999_Main.rb":
      'module LBDSKY\n  VERSION = "21.1"\nend\n',
    "Plugins/.instalados/.keep": "",
  });
  const ctx = {
    ui: {
      openUrl,
      showCustomDialog: vi.fn(),
      showToast: vi.fn(),
    },
    editor: {
      gameRoot: () => "/juego",
      projectName: () => "Proyecto",
      isLbdsProject: async () => true,
    },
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
    log: { warn(): void {} },
    fs: fakeFs,
  } as unknown as ModContext;
  activeI18n = installI18n(ctx);
  return { ctx, fakeFs, openUrl, storage };
}

async function createProjectStore(
  fakeFs: FakeFs,
  overrides: Partial<StoreSnapshot> = {},
): Promise<{ store: Store; current(): StoreSnapshot }> {
  const fs = createModProjectFs(fakeFs);
  const projectState = await readProjectState(fs);
  let state: StoreSnapshot = {
    gameRoot: "/juego",
    projectName: "Proyecto",
    isLbdsProject: true,
    lbdsVersion: "21.1",
    projectState,
    projectStateError: null,
    catalog: null,
    catalogError: null,
    loading: false,
    loaded: true,
    ...overrides,
  };
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  const store = {
    get snapshot(): StoreSnapshot {
      return state;
    },
    fs,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async load(): Promise<void> {},
    async reloadProjectState(): Promise<void> {
      state = {
        ...state,
        projectState: await readProjectState(fs),
      };
      notify();
    },
  } as unknown as Store;
  return { store, current: () => state };
}

async function settle(): Promise<void> {
  for (let index = 0; index < 6; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function waitFor<T>(
  read: () => T | null | undefined,
  label: string,
): Promise<T> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read();
    if (value !== null && value !== undefined) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function actionSheet(panel: HTMLElement): HTMLElement | null {
  return panel.querySelector<HTMLElement>(".lbds-sheet:not(.lbds-detail)");
}

function sheetButton(
  panel: HTMLElement,
  label: string,
): HTMLButtonElement | null {
  const sheet = actionSheet(panel);
  if (sheet === null) {
    return null;
  }
  return (
    Array.from(sheet.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) => button.textContent === label,
    ) ?? null
  );
}

function detailRoot(panel: HTMLElement): HTMLElement {
  const detail = panel.querySelector<HTMLElement>(".lbds-asset-detail");
  if (detail === null) {
    throw new Error("detail is not open");
  }
  return detail;
}

function detailButton(
  panel: HTMLElement,
  label: string,
): HTMLButtonElement {
  const detail = detailRoot(panel);
  const button = Array.from(
    detail.querySelectorAll<HTMLButtonElement>("button"),
  ).find((candidate) => candidate.textContent === label);
  if (button === undefined) {
    throw new Error(`missing detail button ${label}`);
  }
  return button;
}

function openCard(panel: HTMLElement, name: string): void {
  const open = Array.from(
    panel.querySelectorAll<HTMLButtonElement>(".lbds-card-open"),
  ).find((button) => button.textContent === name);
  if (open === undefined) {
    throw new Error(`missing card ${name}`);
  }
  open.click();
}

function cardNames(panel: HTMLElement): string[] {
  return Array.from(
    panel.querySelectorAll<HTMLButtonElement>(".lbds-card-open"),
  ).map((button) => button.textContent ?? "");
}

function setInput(
  root: HTMLElement,
  selector: string,
  value: string,
): void {
  const input = root.querySelector<HTMLInputElement>(selector);
  if (input === null) {
    throw new Error(`missing ${selector}`);
  }
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

interface Mounted {
  ctx: ModContext;
  fakeFs: FakeFs;
  openUrl: ReturnType<typeof vi.fn>;
  store: Store;
  assets: ReturnType<typeof createAssetStore>;
  panel: HTMLElement;
  view: KecleonView;
  indexRef: { current: AssetIndex };
  files: Map<string, Uint8Array>;
  fetchMock: ReturnType<typeof vi.fn>;
}

async function mountView(options: {
  indexRef?: { current: AssetIndex };
  files?: Map<string, Uint8Array>;
  beforeMount?: (fakeFs: FakeFs) => Promise<void>;
  overrides?: Partial<StoreSnapshot>;
  session?: Session;
  onEditAsset?: (assetId: string) => void;
} = {}): Promise<Mounted> {
  const fixture = fixtureAssets();
  const indexRef = options.indexRef ?? { current: fixture.index };
  const files =
    options.files ??
    new Map<string, Uint8Array>([
      [FLOR_URL, PNG_R1],
      [ROCA_URL, PNG_R1],
      [MUSICA_URL, OGG],
    ]);
  const fetchMock = stubFetch(indexRef, files);
  const { ctx, fakeFs, openUrl, storage } = createFakeContext();
  if (options.session !== undefined) {
    storage.set(SESSION_KEY, options.session);
  }
  if (options.beforeMount !== undefined) {
    await options.beforeMount(fakeFs);
  }
  const project = await createProjectStore(fakeFs, options.overrides);
  const assets = createAssetStore();
  const panel = document.createElement("div");
  document.body.append(panel);
  const view = mountKecleonView(ctx, project.store, assets, panel, {
    ...(options.onEditAsset !== undefined
      ? { onEditAsset: options.onEditAsset }
      : {}),
  });
  activeViews.push(view);
  await settle();
  return {
    ctx,
    fakeFs,
    openUrl,
    store: project.store,
    assets,
    panel,
    view,
    indexRef,
    files,
    fetchMock,
  };
}

async function finishWithClose(panel: HTMLElement): Promise<HTMLElement> {
  const close = await waitFor(
    () => sheetButton(panel, "Cerrar"),
    "Close button",
  );
  const sheet = actionSheet(panel) as HTMLElement;
  close.click();
  await settle();
  return sheet;
}

function recordText(fakeFs: FakeFs, assetId: string): string {
  const text = fakeFs.text(`Plugins/.instalados/${assetRecordId(assetId)}.json`);
  if (text === null) {
    throw new Error("record was not written");
  }
  return text;
}

afterEach(() => {
  for (const view of activeViews.splice(0)) {
    view.dispose();
  }
  activeI18n?.dispose();
  activeI18n = null;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  removeStyles(document);
});

describe("mountKecleonView", () => {
  it("lists the bank, filters by text and tag, and opens a detail with credits and license", async () => {
    const mounted = await mountView();
    const { panel, fetchMock, openUrl } = mounted;

    expect(cardNames(panel)).toEqual([
      "Música de pueblo",
      "Roca oscura",
      "Flor azul",
    ]);
    expect(fetchMock).toHaveBeenCalledWith(ASSETS_URL, {
      cache: "no-cache",
    });
    expect(
      panel.querySelector("audio.lbds-asset-audio")?.getAttribute("src"),
    ).toBe(MUSICA_URL);

    const search = panel.querySelector<HTMLInputElement>(
      '.lbds-filters input[type="search"]',
    );
    expect(search).not.toBeNull();
    if (search !== null) {
      search.value = "flor";
      search.dispatchEvent(new Event("input", { bubbles: true }));
    }
    expect(cardNames(panel)).toEqual(["Flor azul"]);
    expect(panel.querySelector(".lbds-count")?.textContent).toBe("1 archivo");

    if (search !== null) {
      search.value = "";
      search.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const tagSelect = panel.querySelector<HTMLSelectElement>(
      ".lbds-filters select",
    );
    expect(tagSelect).not.toBeNull();
    if (tagSelect !== null) {
      expect(
        Array.from(tagSelect.options).map((option) => option.textContent),
      ).toEqual(["Todos", "flor", "musica", "naturaleza", "pueblo", "roca"]);
      tagSelect.value = "naturaleza";
      tagSelect.dispatchEvent(new Event("change", { bubbles: true }));
    }
    expect(cardNames(panel)).toEqual(["Roca oscura", "Flor azul"]);
    expect(panel.querySelector(".lbds-count")?.textContent).toBe("2 archivos");

    const florCard = Array.from(
      panel.querySelectorAll<HTMLElement>(".lbds-asset-card"),
    ).find(
      (card) => card.querySelector(".lbds-card-open")?.textContent === "Flor azul",
    );
    const image = florCard?.querySelector<HTMLImageElement>(".lbds-asset-thumb");
    expect(image?.getAttribute("src")).toContain("flor-azul-c3d4");

    openCard(panel, "Flor azul");
    const detail = detailRoot(panel);
    expect(detail.textContent).toContain("Flor azul");
    expect(detail.textContent).toContain("Ana");
    expect(detail.textContent).toContain("CC BY 4.0");
    expect(detail.textContent).toContain("Graphics/Characters");
    expect(detail.textContent).toContain("flor-azul.png");
    expect(detail.textContent).toContain("16 × 16 px");
    expect(detail.textContent).toContain("Añadir a mi proyecto");
    expect(detail.textContent).toContain("No está en tu proyecto.");

    const web = detail.querySelector<HTMLAnchorElement>("a.ms-btn");
    expect(web?.href).toBe(
      "https://recursos.labasedesky.es/kecleon/flor-azul-c3d4/",
    );
    web?.click();
    expect(openUrl).toHaveBeenCalledWith(
      "https://recursos.labasedesky.es/kecleon/flor-azul-c3d4/",
    );
  });

  it("installs an asset in the suggested folder and shows it as added", async () => {
    const mounted = await mountView();
    const { panel, fakeFs } = mounted;
    openCard(panel, "Flor azul");
    detailButton(panel, "Añadir a mi proyecto").click();

    const sheet = await finishWithClose(panel);
    expect(sheet.textContent).toContain("Listo");
    expect(sheet.textContent).toContain("Graphics/Characters/flor-azul.png");

    expect(fakeFs.file("Graphics/Characters/flor-azul.png")).toEqual(PNG_R1);
    const record = JSON.parse(
      recordText(fakeFs, "flor-azul-c3d4"),
    ) as {
      id: string;
      tag: string;
      plugins: unknown[];
      files: { path: string; sha256: string }[];
    };
    expect(record.id).toBe("asset-flor-azul-c3d4");
    expect(record.tag).toBe("1");
    expect(record.plugins).toEqual([]);
    expect(record.files).toEqual([
      {
        path: "Graphics/Characters/flor-azul.png",
        sha256: sha256(PNG_R1),
      },
    ]);
    expect(detailRoot(panel).textContent).toContain(
      "Ya está en tu proyecto (revisión 1).",
    );
    expect(detailButton(panel, "Quitar del proyecto")).toBeDefined();
  });

  it("installs with a folder and file name changed by the maker", async () => {
    const mounted = await mountView();
    const { panel, fakeFs } = mounted;
    openCard(panel, "Flor azul");
    const detail = detailRoot(panel);
    setInput(detail, "#lbds-asset-dest", "Graphics/Pictures");
    setInput(detail, "#lbds-asset-name", "mi-flor.png");
    detailButton(panel, "Añadir a mi proyecto").click();

    await finishWithClose(panel);

    expect(fakeFs.hasFile("Graphics/Characters/flor-azul.png")).toBe(false);
    expect(fakeFs.file("Graphics/Pictures/mi-flor.png")).toEqual(PNG_R1);
    const record = JSON.parse(
      recordText(fakeFs, "flor-azul-c3d4"),
    ) as { files: { path: string }[] };
    expect(record.files[0]?.path).toBe("Graphics/Pictures/mi-flor.png");
    expect(
      detailRoot(panel).querySelector<HTMLInputElement>("#lbds-asset-dest")
        ?.value,
    ).toBe("Graphics/Pictures");
    expect(
      detailRoot(panel).querySelector<HTMLInputElement>("#lbds-asset-name")
        ?.value,
    ).toBe("mi-flor.png");
  });

  it("asks before replacing a different file and only overwrites when confirmed", async () => {
    const mounted = await mountView({
      beforeMount: async (fakeFs) => {
        await fakeFs.projectMkdir("Graphics/Characters");
        await fakeFs.writeProjectFileBytes(
          "Graphics/Characters/flor-azul.png",
          PNG_OTHER,
        );
      },
    });
    const { panel, fakeFs } = mounted;
    openCard(panel, "Flor azul");

    detailButton(panel, "Añadir a mi proyecto").click();
    const cancel = await waitFor(
      () => sheetButton(panel, "Cancelar"),
      "conflict prompt",
    );
    expect(actionSheet(panel)?.textContent).toContain(
      "Ya hay un archivo distinto en Graphics/Characters/flor-azul.png",
    );
    cancel.click();
    await settle();
    expect(fakeFs.file("Graphics/Characters/flor-azul.png")).toEqual(PNG_OTHER);
    expect(
      fakeFs.hasFile(
        `Plugins/.instalados/${assetRecordId("flor-azul-c3d4")}.json`,
      ),
    ).toBe(false);

    detailButton(panel, "Añadir a mi proyecto").click();
    const overwrite = await waitFor(
      () => sheetButton(panel, "Reemplazar"),
      "Replace button",
    );
    overwrite.click();
    await finishWithClose(panel);

    expect(fakeFs.file("Graphics/Characters/flor-azul.png")).toEqual(PNG_R1);
    expect(recordText(fakeFs, "flor-azul-c3d4")).toContain(
      '"tag": "1"',
    );
  });

  it("updates an installed asset when a new revision is published", async () => {
    const mounted = await mountView();
    const { panel, fakeFs, indexRef, files } = mounted;

    openCard(panel, "Flor azul");
    detailButton(panel, "Añadir a mi proyecto").click();
    await finishWithClose(panel);
    expect(recordText(fakeFs, "flor-azul-c3d4")).toContain('"tag": "1"');

    const fixture = fixtureAssets();
    const florR2: Asset = {
      ...(fixture.assets[0] as Asset),
      rev: 2,
      updated_at: "2026-05-01T10:00:00.000Z",
      file: {
        url: FLOR_R2_URL,
        sha256: sha256(PNG_R2),
        size: PNG_R2.length,
        width: 16,
        height: 16,
      },
      thumb: {
        url: "https://recursos.labasedesky.es/assets/flor-azul-c3d4/r2-thumb.png",
        width: 16,
        height: 16,
      },
    };
    indexRef.current = {
      format: 1,
      generated_at: "2026-05-01T00:00:00.000Z",
      assets: [florR2, ...fixture.assets.slice(1)],
    };
    files.set(FLOR_R2_URL, PNG_R2);

    const refresh = Array.from(
      panel.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent === "Actualizar lista");
    refresh?.click();
    await settle();

    expect(detailRoot(panel).textContent).toContain(
      "Tienes la revisión 1; hay una nueva: 2.",
    );
    detailButton(panel, "Actualizar a la revisión 2").click();
    const sheet = await finishWithClose(panel);
    expect(sheet.textContent).toContain("Se ha actualizado Flor azul");

    expect(fakeFs.file("Graphics/Characters/flor-azul.png")).toEqual(PNG_R2);
    expect(recordText(fakeFs, "flor-azul-c3d4")).toContain('"tag": "2"');
    expect(detailRoot(panel).textContent).toContain(
      "Ya está en tu proyecto (revisión 2).",
    );
  });

  it("uninstalls an asset from the project", async () => {
    const fixture = fixtureAssets();
    const mounted = await mountView({
      beforeMount: async (fakeFs) => {
        const fs = createModProjectFs(fakeFs);
        await installAsset(fs, fixture.assets[0] as Asset, PNG_R1);
      },
    });
    const { panel, fakeFs } = mounted;
    openCard(panel, "Flor azul");
    expect(detailRoot(panel).textContent).toContain(
      "Ya está en tu proyecto (revisión 1).",
    );

    detailButton(panel, "Quitar del proyecto").click();
    const confirm = await waitFor(
      () => sheetButton(panel, "Quitar"),
      "Remove button",
    );
    expect(actionSheet(panel)?.textContent).toContain("Quitar Flor azul");
    confirm.click();
    const sheet = await finishWithClose(panel);
    expect(sheet.textContent).toContain("Quitado");

    expect(fakeFs.hasFile("Graphics/Characters/flor-azul.png")).toBe(false);
    expect(
      fakeFs.hasFile(
        `Plugins/.instalados/${assetRecordId("flor-azul-c3d4")}.json`,
      ),
    ).toBe(false);
    expect(detailRoot(panel).textContent).toContain("No está en tu proyecto.");
  });

  it("keeps a file modified by the maker when uninstalling if asked to", async () => {
    const fixture = fixtureAssets();
    const mounted = await mountView({
      beforeMount: async (fakeFs) => {
        const fs = createModProjectFs(fakeFs);
        await installAsset(fs, fixture.assets[0] as Asset, PNG_R1);
        await fs.writeFile("Graphics/Characters/flor-azul.png", PNG_OTHER);
      },
    });
    const { panel, fakeFs } = mounted;
    openCard(panel, "Flor azul");
    detailButton(panel, "Quitar del proyecto").click();
    const confirm = await waitFor(
      () => sheetButton(panel, "Quitar"),
      "Remove button",
    );
    confirm.click();
    const keep = await waitFor(
      () => sheetButton(panel, "Conservarlos"),
      "Keep button",
    );
    expect(actionSheet(panel)?.textContent).toContain(
      "Has cambiado estos archivos desde que los añadiste:",
    );
    keep.click();
    const sheet = await finishWithClose(panel);
    expect(sheet.textContent).toContain(
      "Se ha conservado 1 archivo que habías cambiado.",
    );

    expect(fakeFs.file("Graphics/Characters/flor-azul.png")).toEqual(PNG_OTHER);
    expect(
      fakeFs.hasFile(
        `Plugins/.instalados/${assetRecordId("flor-azul-c3d4")}.json`,
      ),
    ).toBe(false);
  });

  it("offers an Edit shortcut in the detail only to the author", async () => {
    const edit = vi.fn();
    const session: Session = {
      token: "token-123",
      account: {
        user: { username: "DPERTIERRA", name: "Diego", avatar_url: "" },
        discord: null,
      },
    };
    const fixture = fixtureAssets();
    const authorAsset: Asset = {
      ...(fixture.assets[0] as Asset),
      gitlab_user: "dpertierra",
    };
    const mounted = await mountView({
      onEditAsset: edit,
      session,
      indexRef: {
        current: {
          ...fixture.index,
          assets: [authorAsset, ...fixture.assets.slice(1)],
        },
      },
    });
    const { panel } = mounted;
    await settle();
    openCard(panel, "Flor azul");
    const authorButton = detailButton(panel, "Editar");
    authorButton.click();
    expect(edit).toHaveBeenCalledWith("flor-azul-c3d4");
  });

  it("hides the Edit shortcut when the session is not the author", async () => {
    const fixture = fixtureAssets();
    const otherAsset: Asset = {
      ...(fixture.assets[0] as Asset),
      gitlab_user: "otra-persona",
    };
    const mounted = await mountView({
      indexRef: {
        current: {
          ...fixture.index,
          assets: [otherAsset, ...fixture.assets.slice(1)],
        },
      },
    });
    const { panel } = mounted;
    openCard(panel, "Flor azul");
    const detail = detailRoot(panel);
    expect(
      Array.from(detail.querySelectorAll("button")).some(
        (button) => button.textContent === "Editar",
      ),
    ).toBe(false);
  });

  it("labels AI assets in cards and detail and hides them with the AI filter", async () => {
    const mounted = await mountView();
    const { panel } = mounted;

    const rocaCard = Array.from(
      panel.querySelectorAll<HTMLElement>(".lbds-asset-card"),
    ).find(
      (card) => card.querySelector(".lbds-card-open")?.textContent === "Roca oscura",
    );
    expect(rocaCard?.querySelector(".ai-badge")?.textContent).toBe("Hecho con IA");
    const florCard = Array.from(
      panel.querySelectorAll<HTMLElement>(".lbds-asset-card"),
    ).find(
      (card) => card.querySelector(".lbds-card-open")?.textContent === "Flor azul",
    );
    expect(florCard?.querySelector(".ai-badge")).toBeNull();

    openCard(panel, "Roca oscura");
    const detail = detailRoot(panel);
    expect(detail.querySelector(".ai-badge")?.textContent).toBe("Hecho con IA");
    expect(detail.textContent).toContain("Hecho con IA: gráficos.");

    const filter = panel.querySelector<HTMLInputElement>(
      "#lbds-kecleon-ai-filter",
    );
    expect(filter).not.toBeNull();
    expect(panel.textContent).toContain("Ocultar contenido con IA");
    if (filter !== null) {
      filter.checked = true;
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    }
    expect(cardNames(panel)).not.toContain("Roca oscura");
    expect(cardNames(panel)).toContain("Flor azul");
  });
});
