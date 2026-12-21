// @vitest-environment happy-dom

import type { FileChoice } from "@la-base-de-sky/catalog-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSheetUi } from "../src/dialog.js";
import { removeStyles } from "../src/styles.js";

function createHost(): { host: HTMLElement; content: HTMLElement } {
  const host = document.createElement("div");
  const content = document.createElement("p");
  content.textContent = "Contenido de la tienda";
  host.append(content);
  document.body.append(host);
  return { host, content };
}

function sheet(host: HTMLElement): HTMLElement | null {
  return host.querySelector<HTMLElement>(".lbds-sheet");
}

function buttons(host: HTMLElement): HTMLButtonElement[] {
  return Array.from(
    host.querySelectorAll<HTMLButtonElement>(".lbds-dialog-actions button"),
  );
}

afterEach(() => {
  document.body.replaceChildren();
  removeStyles(document);
});

describe("createSheetUi", () => {
  it("draws the layer inside the host and resolves with the pressed button", async () => {
    const { host, content } = createHost();
    const ui = createSheetUi(host);

    expect(ui.isOpen()).toBe(false);
    expect(content.hasAttribute("inert")).toBe(false);

    const answer = ui.ask({
      title: "Instalar Algo",
      blocks: [
        { kind: "text", text: "Se va a instalar." },
        { kind: "list", items: ["uno", "dos"] },
      ],
      buttons: [
        { label: "Instalar", value: "confirm" },
        { label: "Cancelar", value: "cancel", secondary: true },
      ],
    });

    const layer = sheet(host);
    expect(ui.isOpen()).toBe(true);
    expect(layer).not.toBeNull();
    expect(layer?.classList.contains("lbds-sheet-files")).toBe(false);
    expect(layer?.getAttribute("role")).toBe("dialog");
    expect(layer?.getAttribute("aria-modal")).toBe("true");
    const title = layer?.querySelector("h3");
    expect(title?.textContent).toBe("Instalar Algo");
    expect(layer?.getAttribute("aria-labelledby")).toBe(title?.id);
    expect(content.hasAttribute("inert")).toBe(true);
    expect(layer?.querySelectorAll("p")).toHaveLength(1);
    expect(layer?.querySelectorAll("li")).toHaveLength(2);

    const [primary, secondary] = buttons(host);
    expect(primary?.textContent).toBe("Instalar");
    expect(primary?.classList.contains("primary")).toBe(true);
    expect(secondary?.classList.contains("primary")).toBe(false);
    expect(document.activeElement).toBe(primary);

    primary?.click();
    await expect(answer).resolves.toBe("confirm");
  });

  it("disables the buttons and refuses to close while busy", () => {
    const { host, content } = createHost();
    const ui = createSheetUi(host);

    ui.busy("Instalando Algo", "Preparando…", [
      { label: "Instalar", value: "confirm" },
      { label: "Cancelar", value: "cancel", secondary: true },
    ]);

    expect(host.querySelector(".lbds-dialog h3")?.textContent).toBe(
      "Instalando Algo",
    );
    expect(host.querySelector(".lbds-dialog-progress")?.textContent).toBe(
      "Preparando…",
    );
    expect(buttons(host).every((button) => button.disabled)).toBe(true);

    ui.progress("Copiando archivos…");
    expect(host.querySelector(".lbds-dialog-progress")?.textContent).toBe(
      "Copiando archivos…",
    );

    expect(ui.requestClose()).toBe(false);
    expect(ui.isOpen()).toBe(true);
    expect(sheet(host)).not.toBeNull();

    ui.close();
    expect(ui.isOpen()).toBe(false);
    expect(sheet(host)).toBeNull();
    expect(content.hasAttribute("inert")).toBe(false);
  });

  it("resolves a pending question with cancel when a close is requested", async () => {
    const { host, content } = createHost();
    const ui = createSheetUi(host);

    const answer = ui.ask({
      title: "Actualizar Algo",
      blocks: [],
      buttons: [{ label: "Actualizar", value: "confirm" }],
    });

    expect(ui.requestClose()).toBe(false);
    await expect(answer).resolves.toBe("cancel");
    expect(ui.isOpen()).toBe(false);
    expect(sheet(host)).toBeNull();
    expect(content.hasAttribute("inert")).toBe(false);
  });

  it("returns true when there is no layer to close", () => {
    const { host } = createHost();
    const ui = createSheetUi(host);

    expect(ui.requestClose()).toBe(true);
  });

  it("cancels on Escape without letting the key escape the layer", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    let propagated = false;
    host.addEventListener("keydown", () => {
      propagated = true;
    });

    const answer = ui.ask({
      title: "Desinstalar Algo",
      blocks: [],
      buttons: [{ label: "Desinstalar", value: "confirm" }],
    });

    sheet(host)?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );

    await expect(answer).resolves.toBe("cancel");
    expect(ui.isOpen()).toBe(false);
    expect(propagated).toBe(false);
  });

  it("reuses the same layer across steps", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);

    const first = ui.ask({
      title: "Primer paso",
      blocks: [],
      buttons: [{ label: "Seguir", value: "next" }],
    });
    buttons(host)[0]?.click();
    await expect(first).resolves.toBe("next");

    const second = ui.ask({
      title: "Segundo paso",
      blocks: [],
      buttons: [{ label: "Cerrar", value: "close" }],
    });

    expect(host.querySelectorAll(".lbds-sheet")).toHaveLength(1);
    expect(host.querySelector(".lbds-dialog h3")?.textContent).toBe(
      "Segundo paso",
    );

    buttons(host)[0]?.click();
    await expect(second).resolves.toBe("close");
    ui.close();
  });
});

function fileChoice(overrides: Partial<FileChoice> = {}): FileChoice {
  return {
    path: "Graphics/a.txt",
    reason: "Ya existía o lo cambiaste",
    added: 1,
    removed: 1,
    binary: false,
    diff: [
      { op: "del", text: "viejo" },
      { op: "add", text: "nuevo" },
    ],
    checked: true,
    ...overrides,
  };
}

function fileInputs(host: HTMLElement): HTMLInputElement[] {
  return Array.from(
    host.querySelectorAll<HTMLInputElement>(
      '.lbds-file-choice-list input[type="checkbox"]',
    ),
  );
}

describe("createSheetUi askFiles", () => {
  it("shows every file checked with its reason and applies the selected ones", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);

    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [{ kind: "text", text: "Elige qué archivos quieres reemplazar:" }],
      files: [
        fileChoice({ path: "a.txt" }),
        fileChoice({ path: "b.txt", reason: "Lo instaló Beta" }),
        fileChoice({ path: "c.txt" }),
      ],
    });

    const inputs = fileInputs(host);
    expect(inputs).toHaveLength(3);
    expect(inputs.every((input) => input.checked)).toBe(true);
    expect(
      inputs.every((input) => input.closest("label") !== null),
    ).toBe(true);
    const layer = sheet(host);
    expect(layer?.classList.contains("lbds-sheet-files")).toBe(true);
    expect(layer?.textContent).toContain("a.txt");
    expect(layer?.textContent).toContain("Lo instaló Beta");
    expect(layer?.textContent).toContain("+1 −1");
    expect(layer?.textContent).toContain("Elige qué archivos quieres reemplazar:");

    const [apply] = buttons(host);
    expect(apply?.textContent).toBe("Replace selected (3)");

    inputs[1]!.checked = false;
    inputs[1]!.dispatchEvent(new Event("change"));
    expect(apply?.textContent).toBe("Replace selected (2)");

    apply?.click();
    await expect(answer).resolves.toEqual({
      action: "apply",
      overwrite: ["a.txt", "c.txt"],
    });
  });

  it("marks and unmarks all files, disables applying at zero and keeps all", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);

    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [fileChoice({ path: "a.txt" }), fileChoice({ path: "b.txt" })],
    });

    const inputs = fileInputs(host);
    const toggle = host.querySelector<HTMLButtonElement>(".lbds-file-toggle-all");
    const [apply] = buttons(host);
    expect(toggle?.textContent).toBe("Unmark all");

    toggle?.click();
    expect(inputs.every((input) => !input.checked)).toBe(true);
    expect(apply?.disabled).toBe(true);
    expect(apply?.textContent).toBe("Replace selected (0)");
    expect(toggle?.textContent).toBe("Mark all");

    toggle?.click();
    expect(inputs.every((input) => input.checked)).toBe(true);
    expect(apply?.disabled).toBe(false);
    expect(apply?.textContent).toBe("Replace selected (2)");
    expect(toggle?.textContent).toBe("Unmark all");

    const keep = buttons(host)[1];
    expect(keep?.textContent).toBe("Keep all");
    keep?.click();
    await expect(answer).resolves.toEqual({ action: "apply", overwrite: [] });
  });

  it("folds unchanged runs with expandable separators", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const diff = [
      { op: "same" as const, text: "linea 0" },
      { op: "same" as const, text: "linea 1" },
      { op: "same" as const, text: "linea 2" },
      { op: "same" as const, text: "linea 3" },
      { op: "same" as const, text: "linea 4" },
      { op: "del" as const, text: "vieja" },
      { op: "add" as const, text: "nueva" },
      { op: "same" as const, text: "linea 5" },
      { op: "same" as const, text: "linea 6" },
      { op: "same" as const, text: "linea 7" },
      { op: "same" as const, text: "linea 8" },
      { op: "same" as const, text: "linea 9" },
    ];
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [fileChoice({ diff, added: 1, removed: 1 })],
    });

    const toggle = host.querySelector<HTMLButtonElement>(".lbds-file-diff-toggle");
    const container = host.querySelector<HTMLElement>(".lbds-file-diff");
    expect(toggle?.textContent).toBe("View changes");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(container?.hidden).toBe(true);

    toggle?.click();
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(container?.hidden).toBe(false);

    const texts = (): Array<string | null> =>
      Array.from(
        host.querySelectorAll<HTMLElement>(".lbds-file-diff-text"),
      ).map((line) => line.textContent);
    expect(texts()).toEqual([
      "linea 2",
      "linea 3",
      "linea 4",
      "vieja",
      "nueva",
      "linea 5",
      "linea 6",
      "linea 7",
    ]);
    const lines = Array.from(
      host.querySelectorAll<HTMLElement>(".lbds-file-diff-line"),
    );
    expect(lines[0]?.className).toContain("lbds-file-diff-same");
    expect(lines[3]?.className).toContain("lbds-file-diff-del");
    expect(lines[4]?.className).toContain("lbds-file-diff-add");

    const folds = Array.from(
      host.querySelectorAll<HTMLButtonElement>(".lbds-file-diff-fold-toggle"),
    );
    expect(folds).toHaveLength(2);
    expect(folds.map((fold) => fold.textContent)).toEqual([
      "⋯ 2 unchanged lines ⋯",
      "⋯ 2 unchanged lines ⋯",
    ]);
    expect(folds[0]?.getAttribute("aria-expanded")).toBe("false");

    folds[0]?.click();
    expect(folds[0]?.getAttribute("aria-expanded")).toBe("true");
    expect(texts()).toEqual([
      "linea 0",
      "linea 1",
      "linea 2",
      "linea 3",
      "linea 4",
      "vieja",
      "nueva",
      "linea 5",
      "linea 6",
      "linea 7",
    ]);
    const firstFoldLines = host.querySelector<HTMLElement>(
      ".lbds-file-diff-fold-lines",
    );
    expect(firstFoldLines?.hidden).toBe(false);

    folds[0]?.click();
    expect(folds[0]?.getAttribute("aria-expanded")).toBe("false");
    expect(firstFoldLines?.hidden).toBe(true);
    expect(texts()).toEqual([
      "linea 2",
      "linea 3",
      "linea 4",
      "vieja",
      "nueva",
      "linea 5",
      "linea 6",
      "linea 7",
    ]);

    folds[1]?.click();
    expect(texts().slice(-2)).toEqual(["linea 8", "linea 9"]);

    toggle?.click();
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(container?.hidden).toBe(true);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("numbers lines before and after in fixed columns", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          diff: [
            { op: "same", text: "uno" },
            { op: "del", text: "dos" },
            { op: "add", text: "dos nuevo" },
            { op: "same", text: "tres" },
          ],
          added: 1,
          removed: 1,
        }),
      ],
    });

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
      ?.click();
    const rows = Array.from(
      host.querySelectorAll<HTMLElement>(".lbds-file-diff-line"),
    );
    expect(rows).toHaveLength(4);
    expect(
      rows.map((row) => ({
        before: row.querySelector(".lbds-file-diff-num-before")?.textContent,
        after: row.querySelector(".lbds-file-diff-num-after")?.textContent,
        text: row.querySelector(".lbds-file-diff-text")?.textContent,
      })),
    ).toEqual([
      { before: "1", after: "1", text: "uno" },
      { before: "2", after: "", text: "dos" },
      { before: "", after: "2", text: "dos nuevo" },
      { before: "3", after: "3", text: "tres" },
    ]);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("opens the diff in full screen, navigates changes and returns focus", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          path: "Plugins/Alfa/script.rb",
          diff: [
            { op: "same", text: "cabecera" },
            { op: "del", text: "vieja 1" },
            { op: "add", text: "nueva 1" },
            { op: "same", text: "medio 1" },
            { op: "same", text: "medio 2" },
            { op: "same", text: "medio 3" },
            { op: "same", text: "medio 4" },
            { op: "same", text: "medio 5" },
            { op: "same", text: "medio 6" },
            { op: "same", text: "medio 7" },
            { op: "del", text: "vieja 2" },
            { op: "add", text: "nueva 2" },
            { op: "same", text: "final" },
          ],
          added: 2,
          removed: 2,
        }),
      ],
    });

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
      ?.click();
    const fullscreenButton = host.querySelector<HTMLButtonElement>(
      ".lbds-file-diff-fullscreen",
    );
    expect(fullscreenButton?.textContent).toBe("Full screen");
    fullscreenButton?.click();

    const viewer = host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    expect(viewer).not.toBeNull();
    expect(viewer?.classList.contains("lbds-image-viewer")).toBe(true);
    expect(viewer?.getAttribute("role")).toBe("dialog");
    expect(viewer?.getAttribute("aria-modal")).toBe("true");
    expect(viewer?.getAttribute("aria-label")).toBe(
      "Full screen diff: Plugins/Alfa/script.rb",
    );
    expect(viewer?.querySelector(".lbds-file-diff-viewer-title")?.textContent).toBe(
      "Plugins/Alfa/script.rb",
    );
    expect(
      viewer?.querySelectorAll(".lbds-file-diff-line").length,
    ).toBeGreaterThan(0);
    expect(viewer?.querySelector(".lbds-file-diff-add")).not.toBeNull();
    expect(viewer?.querySelector(".lbds-file-diff-del")).not.toBeNull();

    const close = viewer?.querySelector<HTMLButtonElement>(
      ".lbds-image-viewer-close",
    );
    expect(close?.textContent).toBe("×");
    expect(close?.getAttribute("aria-label")).toBe("Close");
    expect(document.activeElement).toBe(close);

    const previous = viewer?.querySelector<HTMLButtonElement>(
      ".lbds-file-diff-prev-change",
    );
    const next = viewer?.querySelector<HTMLButtonElement>(
      ".lbds-file-diff-next-change",
    );
    expect(previous?.textContent).toBe("Previous change");
    expect(next?.textContent).toBe("Next change");

    const activeTexts = (): Array<string | null> =>
      Array.from(
        viewer?.querySelectorAll<HTMLElement>(
          ".lbds-file-diff-change-active .lbds-file-diff-text",
        ) ?? [],
      ).map((line) => line.textContent);

    expect(activeTexts()).toEqual([]);
    next?.click();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);
    next?.click();
    expect(activeTexts()).toEqual(["vieja 2", "nueva 2"]);
    next?.click();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);
    previous?.click();
    expect(activeTexts()).toEqual(["vieja 2", "nueva 2"]);

    const folds = viewer?.querySelectorAll<HTMLButtonElement>(
      ".lbds-file-diff-fold-toggle",
    );
    expect(folds?.length).toBeGreaterThan(0);
    folds?.[0]?.click();
    expect(
      Array.from(viewer?.querySelectorAll(".lbds-file-diff-text") ?? []).some(
        (line) => line.textContent === "medio 4",
      ),
    ).toBe(true);
    folds?.[0]?.click();
    expect(
      Array.from(viewer?.querySelectorAll(".lbds-file-diff-text") ?? []).some(
        (line) => line.textContent === "medio 4",
      ),
    ).toBe(false);

    viewer?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(host.querySelector(".lbds-file-diff-viewer")).toBeNull();
    expect(sheet(host)).not.toBeNull();
    expect(ui.isOpen()).toBe(true);
    expect(document.activeElement).toBe(fullscreenButton);

    fullscreenButton?.click();
    const secondViewer = host.querySelector<HTMLElement>(
      ".lbds-file-diff-viewer",
    );
    expect(secondViewer).not.toBeNull();
    secondViewer
      ?.querySelector<HTMLButtonElement>(".lbds-image-viewer-close")
      ?.click();
    expect(host.querySelector(".lbds-file-diff-viewer")).toBeNull();
    expect(document.activeElement).toBe(fullscreenButton);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("omits change navigation when the diff has no changes", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          diff: [
            { op: "same", text: "uno" },
            { op: "same", text: "dos" },
          ],
          added: 0,
          removed: 0,
        }),
      ],
    });

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
      ?.click();
    host.querySelector<HTMLButtonElement>(".lbds-file-diff-fullscreen")?.click();
    const viewer = host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    expect(viewer).not.toBeNull();
    expect(viewer?.querySelector(".lbds-file-diff-prev-change")).toBeNull();
    expect(viewer?.querySelector(".lbds-file-diff-next-change")).toBeNull();

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("shares the zoom control between both PNG images", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let counter = 0;
    URL.createObjectURL = () => {
      counter += 1;
      return `blob:zoom-${counter}`;
    };
    URL.revokeObjectURL = () => {};
    try {
      const answer = ui.askFiles({
        title: "Instalar Alfa",
        blocks: [],
        files: [
          {
            ...fileChoice({
              path: "Graphics/x.png",
              binary: true,
              diff: null,
              added: null,
              removed: null,
            }),
            current: new Uint8Array([1, 2, 3]),
            incoming: new Uint8Array([4, 5, 6]),
          } as FileChoice,
        ],
      });

      host
        .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
        ?.click();
      const preview = host.querySelector<HTMLElement>(".lbds-file-preview");
      const images = Array.from(
        host.querySelectorAll<HTMLImageElement>(".lbds-file-preview-image"),
      );
      expect(preview?.dataset.zoom).toBe("fit");
      expect(images).toHaveLength(2);

      const zoomButtons = Array.from(
        preview?.querySelectorAll<HTMLButtonElement>(".lbds-file-zoom-button") ??
          [],
      );
      expect(zoomButtons.map((button) => button.textContent)).toEqual([
        "1x",
        "2x",
        "4x",
        "Fit",
      ]);
      expect(
        zoomButtons.map((button) => button.getAttribute("aria-pressed")),
      ).toEqual(["false", "false", "false", "true"]);

      for (const image of images) {
        Object.defineProperty(image, "naturalWidth", {
          value: 16,
          configurable: true,
        });
        Object.defineProperty(image, "naturalHeight", {
          value: 12,
          configurable: true,
        });
        image.dispatchEvent(new Event("load"));
      }
      expect(images[0]?.style.width).toBe("");

      zoomButtons[1]?.click();
      expect(preview?.dataset.zoom).toBe("2");
      expect(images.map((image) => image.style.width)).toEqual(
        ["32px", "32px"],
      );
      expect(images.map((image) => image.style.height)).toEqual(
        ["24px", "24px"],
      );
      expect(
        zoomButtons.map((button) => button.getAttribute("aria-pressed")),
      ).toEqual(["false", "true", "false", "false"]);

      zoomButtons[2]?.click();
      expect(preview?.dataset.zoom).toBe("4");
      expect(images.map((image) => image.style.width)).toEqual(
        ["64px", "64px"],
      );

      zoomButtons[0]?.click();
      expect(images.map((image) => image.style.width)).toEqual(
        ["16px", "16px"],
      );

      zoomButtons[3]?.click();
      expect(preview?.dataset.zoom).toBe("fit");
      expect(images.map((image) => image.style.width)).toEqual(["", ""]);
      expect(images.map((image) => image.style.height)).toEqual(["", ""]);

      buttons(host)[2]?.click();
      await expect(answer).resolves.toEqual({ action: "cancel" });
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it("opens the PNG viewer, navigates, zooms and returns focus", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let counter = 0;
    URL.createObjectURL = () => {
      counter += 1;
      return `blob:viewer-${counter}`;
    };
    URL.revokeObjectURL = () => {};
    try {
      const answer = ui.askFiles({
        title: "Instalar Alfa",
        blocks: [],
        files: [
          {
            ...fileChoice({
              path: "Graphics/x.png",
              binary: true,
              diff: null,
              added: null,
              removed: null,
            }),
            current: new Uint8Array([1, 2, 3]),
            incoming: new Uint8Array([4, 5, 6]),
          } as FileChoice,
        ],
      });

      host
        .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
        ?.click();
      const previewImages = Array.from(
        host.querySelectorAll<HTMLImageElement>(".lbds-file-preview-image"),
      );

      previewImages[0]?.click();
      const viewer = host.querySelector<HTMLElement>(".lbds-image-viewer");
      expect(viewer).not.toBeNull();
      expect(viewer?.classList.contains("lbds-file-image-viewer")).toBe(true);
      expect(viewer?.getAttribute("role")).toBe("dialog");
      const viewerImage =
        viewer?.querySelector<HTMLImageElement>(".lbds-file-viewer-stage img");
      expect(viewerImage?.getAttribute("src")).toBe("blob:viewer-1");
      expect(viewerImage?.alt).toBe("Current");
      expect(viewer?.querySelector(".lbds-image-viewer-count")?.textContent).toBe(
        "1 / 2",
      );
      const close = viewer?.querySelector<HTMLButtonElement>(
        ".lbds-image-viewer-close",
      );
      expect(close?.textContent).toBe("×");
      expect(close?.getAttribute("aria-label")).toBe("Close");

      const next = viewer?.querySelector<HTMLButtonElement>(
        ".lbds-image-viewer-next",
      );
      next?.click();
      expect(viewerImage?.getAttribute("src")).toBe("blob:viewer-2");
      expect(viewerImage?.alt).toBe("New");
      expect(viewer?.querySelector(".lbds-image-viewer-count")?.textContent).toBe(
        "2 / 2",
      );

      const previous = viewer?.querySelector<HTMLButtonElement>(
        ".lbds-image-viewer-prev",
      );
      previous?.click();
      expect(viewerImage?.getAttribute("src")).toBe("blob:viewer-1");

      viewer?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
      expect(viewerImage?.getAttribute("src")).toBe("blob:viewer-2");
      viewer?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
      expect(viewerImage?.getAttribute("src")).toBe("blob:viewer-1");

      const viewerZoom = Array.from(
        viewer?.querySelectorAll<HTMLButtonElement>(
          ".lbds-file-image-viewer .lbds-file-zoom-button",
        ) ?? [],
      );
      expect(viewerZoom.map((button) => button.textContent)).toEqual([
        "1x",
        "2x",
        "4x",
        "Fit",
      ]);
      if (viewerImage != null) {
        Object.defineProperty(viewerImage, "naturalWidth", {
          value: 10,
          configurable: true,
        });
        Object.defineProperty(viewerImage, "naturalHeight", {
          value: 8,
          configurable: true,
        });
        viewerImage.dispatchEvent(new Event("load"));
      }
      viewerZoom[2]?.click();
      expect(viewer?.dataset.zoom).toBe("4");
      expect(viewerImage?.style.width).toBe("40px");
      expect(viewerImage?.style.height).toBe("32px");
      expect(viewerZoom[2]?.getAttribute("aria-pressed")).toBe("true");

      viewer?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      expect(host.querySelector(".lbds-image-viewer")).toBeNull();
      expect(sheet(host)).not.toBeNull();
      expect(ui.isOpen()).toBe(true);
      expect(document.activeElement).toBe(previewImages[0]);

      previewImages[1]?.click();
      const secondViewer = host.querySelector<HTMLElement>(".lbds-image-viewer");
      expect(secondViewer).not.toBeNull();
      expect(
        secondViewer?.querySelector(".lbds-image-viewer-count")?.textContent,
      ).toBe("2 / 2");
      secondViewer
        ?.querySelector<HTMLButtonElement>(".lbds-image-viewer-close")
        ?.click();
      expect(host.querySelector(".lbds-image-viewer")).toBeNull();
      expect(document.activeElement).toBe(previewImages[1]);

      buttons(host)[2]?.click();
      await expect(answer).resolves.toEqual({ action: "cancel" });
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it("explains that a binary file cannot be compared", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          path: "Graphics/x.bin",
          binary: true,
          diff: null,
          added: null,
          removed: null,
        }),
      ],
    });

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
      ?.click();
    const container = host.querySelector<HTMLElement>(".lbds-file-diff");
    expect(container?.hidden).toBe(false);
    expect(container?.textContent).toBe(
      "Binary file: the difference cannot be shown",
    );
    expect(host.querySelectorAll(".lbds-file-diff-line")).toHaveLength(0);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("shows both PNG versions and revokes their URLs when closed", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    let counter = 0;
    const created: string[] = [];
    const revoked: string[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => {
      counter += 1;
      const url = `blob:test-${counter}`;
      created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
    };
    try {
      const file = {
        ...fileChoice({
          path: "Graphics/x.png",
          binary: true,
          diff: null,
          added: null,
          removed: null,
        }),
        current: new Uint8Array([137, 80, 78, 71]),
        incoming: new Uint8Array([137, 80, 78, 71, 1]),
      } as FileChoice;
      const answer = ui.askFiles({
        title: "Instalar Alfa",
        blocks: [],
        files: [file],
      });

      host
        .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
        ?.click();
      const images = Array.from(
        host.querySelectorAll<HTMLImageElement>(".lbds-file-preview-image"),
      );
      expect(images).toHaveLength(2);
      expect(images.map((image) => image.getAttribute("src"))).toEqual([
        "blob:test-1",
        "blob:test-2",
      ]);
      expect(images.map((image) => image.alt)).toEqual(["Current", "New"]);
      expect(host.querySelector(".lbds-file-preview")?.textContent).toContain(
        "Current",
      );
      expect(host.querySelector(".lbds-file-preview")?.textContent).toContain(
        "New",
      );

      buttons(host)[2]?.click();
      await expect(answer).resolves.toEqual({ action: "cancel" });
      expect(revoked).toEqual(["blob:test-1", "blob:test-2"]);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it("loads PNG previews from the provided resolver", async () => {
    const { host } = createHost();
    const requested: string[] = [];
    const ui = createSheetUi(host, {
      async loadPreview(path) {
        requested.push(path);
        return {
          current: new Uint8Array([1, 2, 3]),
          incoming: new Uint8Array([4, 5, 6]),
        };
      },
    });
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:resolver";
    URL.revokeObjectURL = () => {};
    try {
      const answer = ui.askFiles({
        title: "Instalar Alfa",
        blocks: [],
        files: [
          fileChoice({
            path: "Graphics/x.png",
            binary: true,
            diff: null,
            added: null,
            removed: null,
          }),
          fileChoice({ path: "a.txt" }),
        ],
      });
      await Promise.resolve();

      expect(requested).toEqual(["Graphics/x.png"]);
      host
        .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
        ?.click();
      const images = host.querySelectorAll<HTMLImageElement>(
        ".lbds-file-preview-image",
      );
      expect(images).toHaveLength(2);
      expect(images[0]?.getAttribute("src")).toBe("blob:resolver");

      buttons(host)[2]?.click();
      await expect(answer).resolves.toEqual({ action: "cancel" });
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it("escapes HTML from paths, reasons and diff content", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);
    const path = '<img src=x onerror="alert(1)">.txt';
    const reason = '<script>alert("x")</script>';
    const answer = ui.askFiles({
      title: "<b>Título</b>",
      blocks: [{ kind: "text", text: "<em>Bloque</em>" }],
      files: [
        fileChoice({
          path,
          reason,
          diff: [{ op: "add", text: "<b>hola</b>" }],
          added: 1,
          removed: 0,
        }),
      ],
    });

    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector("script")).toBeNull();
    expect(host.querySelector("em")).toBeNull();
    expect(host.querySelector(".lbds-file-choice-name")?.textContent).toBe(path);
    expect(host.querySelector(".lbds-file-choice-reason")?.textContent).toBe(
      reason,
    );

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-toggle")
      ?.click();
    const line = host.querySelector<HTMLElement>(".lbds-file-diff-text");
    expect(line?.textContent).toBe("<b>hola</b>");
    expect(host.querySelector(".lbds-file-diff b")).toBeNull();

    host
      .querySelector<HTMLButtonElement>(".lbds-file-diff-fullscreen")
      ?.click();
    const viewer = host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    expect(viewer).not.toBeNull();
    expect(
      viewer?.querySelector(".lbds-file-diff-viewer-title")?.textContent,
    ).toBe(path);
    expect(viewer?.querySelector(".lbds-file-diff-text")?.textContent).toBe(
      "<b>hola</b>",
    );
    expect(viewer?.querySelector("b")).toBeNull();
    expect(viewer?.querySelector("img")).toBeNull();
    viewer
      ?.querySelector<HTMLButtonElement>(".lbds-image-viewer-close")
      ?.click();

    buttons(host)[0]?.click();
    await expect(answer).resolves.toEqual({
      action: "apply",
      overwrite: [path],
    });
  });

  it("cancels on Escape and when a close is requested", async () => {
    const { host } = createHost();
    const ui = createSheetUi(host);

    const first = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [fileChoice()],
    });
    sheet(host)?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await expect(first).resolves.toEqual({ action: "cancel" });
    expect(ui.isOpen()).toBe(false);

    const second = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [fileChoice()],
    });
    expect(ui.requestClose()).toBe(false);
    await expect(second).resolves.toEqual({ action: "cancel" });
    expect(ui.isOpen()).toBe(false);
  });
});


describe("diff layout selector", () => {
  const STORAGE_KEY = "lbds-store-diff-layout";

  function clearLayoutStorage(): void {
    try {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
      // The test may have hidden localStorage on purpose.
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    clearLayoutStorage();
  });

  function expandAllDiffs(host: HTMLElement): void {
    for (const toggle of Array.from(
      host.querySelectorAll<HTMLButtonElement>(".lbds-file-diff-toggle"),
    )) {
      toggle.click();
    }
  }

  function sideRows(host: HTMLElement): Array<
    Array<{ kind: string; num: string | null; text: string | null }>
  > {
    return Array.from(
      host.querySelectorAll<HTMLTableRowElement>(".lbds-file-diff-side-row"),
    ).map((row) =>
      Array.from(
        row.querySelectorAll<HTMLTableCellElement>(".lbds-file-diff-side-cell"),
      ).map((cell) => ({
        kind: cell.classList.contains("lbds-file-diff-del")
          ? "del"
          : cell.classList.contains("lbds-file-diff-add")
            ? "add"
            : cell.classList.contains("lbds-file-diff-empty")
              ? "empty"
              : "same",
        num: cell.querySelector(".lbds-file-diff-num")?.textContent ?? null,
        text: cell.querySelector(".lbds-file-diff-text")?.textContent ?? null,
      })),
    );
  }

  it("renders unified by default and side-by-side with aligned rows and gaps", async () => {
    clearLayoutStorage();
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          diff: [
            { op: "same", text: "cabecera" },
            { op: "del", text: "vieja 1" },
            { op: "del", text: "vieja 2" },
            { op: "add", text: "nueva 1" },
            { op: "add", text: "nueva 2" },
            { op: "add", text: "nueva 3" },
            { op: "same", text: "pie" },
            { op: "del", text: "solo vieja" },
            { op: "same", text: "final" },
          ],
          added: 1,
          removed: 1,
        }),
      ],
    });

    expandAllDiffs(host);
    const layout = host.querySelector<HTMLElement>(".lbds-file-diff-layout");
    expect(layout?.getAttribute("role")).toBe("group");
    expect(layout?.getAttribute("aria-label")).toBe("Diff layout");
    const layoutButtons = (): HTMLButtonElement[] =>
      Array.from(
        host.querySelectorAll<HTMLButtonElement>(
          ".lbds-file-diff-layout button",
        ),
      );
    expect(layoutButtons().map((button) => button.textContent)).toEqual([
      "Unified",
      "Side by side",
    ]);
    expect(
      layoutButtons().map((button) => button.getAttribute("aria-pressed")),
    ).toEqual(["true", "false"]);

    const lines = host.querySelector<HTMLElement>(".lbds-file-diff-lines");
    expect(lines?.classList.contains("lbds-file-diff-side")).toBe(false);
    expect(host.querySelectorAll(".lbds-file-diff-line")).toHaveLength(9);

    layoutButtons()[1]?.click();
    expect(lines?.classList.contains("lbds-file-diff-side")).toBe(true);
    expect(host.querySelectorAll(".lbds-file-diff-line")).toHaveLength(0);
    expect(
      host.querySelector(".lbds-file-diff-scroll .lbds-file-diff-side-table"),
    ).not.toBeNull();
    expect(
      layoutButtons().map((button) => button.getAttribute("aria-pressed")),
    ).toEqual(["false", "true"]);
    expect(sideRows(host)).toEqual([
      [
        { kind: "same", num: "1", text: "cabecera" },
        { kind: "same", num: "1", text: "cabecera" },
      ],
      [
        { kind: "del", num: "2", text: "vieja 1" },
        { kind: "add", num: "2", text: "nueva 1" },
      ],
      [
        { kind: "del", num: "3", text: "vieja 2" },
        { kind: "add", num: "3", text: "nueva 2" },
      ],
      [
        { kind: "empty", num: "", text: "" },
        { kind: "add", num: "4", text: "nueva 3" },
      ],
      [
        { kind: "same", num: "4", text: "pie" },
        { kind: "same", num: "5", text: "pie" },
      ],
      [
        { kind: "del", num: "5", text: "solo vieja" },
        { kind: "empty", num: "", text: "" },
      ],
      [
        { kind: "same", num: "6", text: "final" },
        { kind: "same", num: "6", text: "final" },
      ],
    ]);

    layoutButtons()[0]?.click();
    expect(lines?.classList.contains("lbds-file-diff-side")).toBe(false);
    expect(host.querySelectorAll(".lbds-file-diff-side-row")).toHaveLength(0);
    expect(host.querySelectorAll(".lbds-file-diff-line")).toHaveLength(9);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("keeps the chosen layout across open diffs, full screen and later openings", async () => {
    clearLayoutStorage();
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({ path: "a.txt" }),
        fileChoice({ path: "b.txt" }),
      ],
    });

    expandAllDiffs(host);
    const diffs = Array.from(
      host.querySelectorAll<HTMLElement>(".lbds-file-diff-lines"),
    );
    expect(diffs).toHaveLength(2);
    expect(
      diffs.every((diff) => !diff.classList.contains("lbds-file-diff-side")),
    ).toBe(true);

    host
      .querySelector<HTMLButtonElement>(
        '.lbds-file-diff .lbds-file-diff-layout button[data-layout="side"]',
      )
      ?.click();
    expect(
      diffs.every((diff) => diff.classList.contains("lbds-file-diff-side")),
    ).toBe(true);
    const sidePressed = (): Array<string | null> =>
      Array.from(
        host.querySelectorAll<HTMLButtonElement>(
          '.lbds-file-diff-layout button[data-layout="side"]',
        ),
      ).map((button) => button.getAttribute("aria-pressed"));
    expect(sidePressed()).toEqual(["true", "true"]);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("side");

    host.querySelectorAll<HTMLButtonElement>(".lbds-file-diff-fullscreen")[1]?.click();
    const viewer = host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    expect(
      viewer
        ?.querySelector(
          '.lbds-file-diff-layout button[data-layout="side"]',
        )
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      viewer
        ?.querySelector(".lbds-file-diff-lines")
        ?.classList.contains("lbds-file-diff-side"),
    ).toBe(true);
    expect(viewer?.querySelector(".lbds-file-diff-side-table")).not.toBeNull();

    viewer
      ?.querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="unified"]',
      )
      ?.click();
    expect(
      viewer
        ?.querySelector(".lbds-file-diff-lines")
        ?.classList.contains("lbds-file-diff-side"),
    ).toBe(false);
    expect(viewer?.querySelector(".lbds-file-diff-line")).not.toBeNull();
    expect(
      diffs.every((diff) => !diff.classList.contains("lbds-file-diff-side")),
    ).toBe(true);
    expect(sidePressed()).toEqual(["false", "false", "false"]);

    viewer
      ?.querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="side"]',
      )
      ?.click();
    expect(viewer?.querySelector(".lbds-file-diff-side-table")).not.toBeNull();
    expect(
      diffs.every((diff) => diff.classList.contains("lbds-file-diff-side")),
    ).toBe(true);
    viewer
      ?.querySelector<HTMLButtonElement>(".lbds-image-viewer-close")
      ?.click();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("side");

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
    document.body.replaceChildren();

    const second = createHost();
    const secondUi = createSheetUi(second.host);
    const secondAnswer = secondUi.askFiles({
      title: "Otra vez",
      blocks: [],
      files: [fileChoice()],
    });
    expandAllDiffs(second.host);
    expect(
      second.host
        .querySelector(".lbds-file-diff-lines")
        ?.classList.contains("lbds-file-diff-side"),
    ).toBe(true);
    expect(
      second.host
        .querySelector(
          '.lbds-file-diff-layout button[data-layout="side"]',
        )
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      second.host
        .querySelector(
          '.lbds-file-diff-layout button[data-layout="unified"]',
        )
        ?.getAttribute("aria-pressed"),
    ).toBe("false");
    buttons(second.host)[2]?.click();
    await expect(secondAnswer).resolves.toEqual({ action: "cancel" });
  });

  it("falls back to memory when localStorage is unavailable", async () => {
    vi.stubGlobal("localStorage", undefined);
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [fileChoice()],
    });
    expandAllDiffs(host);
    const lines = host.querySelector<HTMLElement>(".lbds-file-diff-lines");
    expect(lines?.classList.contains("lbds-file-diff-side")).toBe(false);
    host
      .querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="side"]',
      )
      ?.click();
    expect(lines?.classList.contains("lbds-file-diff-side")).toBe(true);
    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
    document.body.replaceChildren();

    const second = createHost();
    const secondUi = createSheetUi(second.host);
    const secondAnswer = secondUi.askFiles({
      title: "Otra vez",
      blocks: [],
      files: [fileChoice()],
    });
    expandAllDiffs(second.host);
    expect(
      second.host
        .querySelector(".lbds-file-diff-lines")
        ?.classList.contains("lbds-file-diff-side"),
    ).toBe(true);
    buttons(second.host)[2]?.click();
    await expect(secondAnswer).resolves.toEqual({ action: "cancel" });
  });

  it("navigates changes and folds unchanged lines in both layouts", async () => {
    clearLayoutStorage();
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          diff: [
            { op: "same", text: "cabecera" },
            { op: "del", text: "vieja 1" },
            { op: "add", text: "nueva 1" },
            { op: "same", text: "medio 1" },
            { op: "same", text: "medio 2" },
            { op: "same", text: "medio 3" },
            { op: "same", text: "medio 4" },
            { op: "same", text: "medio 5" },
            { op: "same", text: "medio 6" },
            { op: "same", text: "medio 7" },
            { op: "del", text: "vieja 2" },
            { op: "add", text: "nueva 2" },
            { op: "same", text: "final" },
          ],
          added: 2,
          removed: 2,
        }),
      ],
    });

    expandAllDiffs(host);
    host.querySelector<HTMLButtonElement>(".lbds-file-diff-fullscreen")?.click();
    const viewer = (): HTMLElement | null =>
      host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    const activeTexts = (): Array<string | null> =>
      Array.from(
        viewer()?.querySelectorAll<HTMLElement>(
          ".lbds-file-diff-change-active .lbds-file-diff-text",
        ) ?? [],
      ).map((line) => line.textContent);
    const next = (): HTMLButtonElement | null | undefined =>
      viewer()?.querySelector<HTMLButtonElement>(".lbds-file-diff-next-change");
    const previous = (): HTMLButtonElement | null | undefined =>
      viewer()?.querySelector<HTMLButtonElement>(".lbds-file-diff-prev-change");

    next()?.click();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);
    viewer()
      ?.querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="side"]',
      )
      ?.click();
    expect(viewer()?.querySelector(".lbds-file-diff-side-table")).not.toBeNull();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);
    next()?.click();
    expect(activeTexts()).toEqual(["vieja 2", "nueva 2"]);
    previous()?.click();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);

    const fold = (): HTMLButtonElement | null | undefined =>
      viewer()?.querySelector<HTMLButtonElement>(".lbds-file-diff-fold-toggle");
    const sideMediumCount = (): number =>
      Array.from(
        viewer()?.querySelectorAll<HTMLElement>(".lbds-file-diff-text") ?? [],
      ).filter((line) => line.textContent === "medio 4").length;
    expect(fold()?.textContent).toBe("⋯ 1 unchanged line ⋯");
    expect(sideMediumCount()).toBe(0);
    fold()?.click();
    expect(sideMediumCount()).toBe(2);
    fold()?.click();
    expect(sideMediumCount()).toBe(0);

    viewer()
      ?.querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="unified"]',
      )
      ?.click();
    expect(viewer()?.querySelector(".lbds-file-diff-line")).not.toBeNull();
    next()?.click();
    expect(activeTexts()).toEqual(["vieja 2", "nueva 2"]);
    previous()?.click();
    expect(activeTexts()).toEqual(["vieja 1", "nueva 1"]);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });

  it("escapes HTML in side-by-side layout and full screen", async () => {
    clearLayoutStorage();
    const { host } = createHost();
    const ui = createSheetUi(host);
    const answer = ui.askFiles({
      title: "Instalar Alfa",
      blocks: [],
      files: [
        fileChoice({
          path: '<img src=x onerror="alert(1)">.txt',
          reason: '<script>alert("x")</script>',
          diff: [
            { op: "del", text: "<i>viejo</i>" },
            { op: "add", text: "<b>hola</b>" },
          ],
          added: 1,
          removed: 1,
        }),
      ],
    });

    expandAllDiffs(host);
    host
      .querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="side"]',
      )
      ?.click();
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector("script")).toBeNull();
    expect(host.querySelector("i")).toBeNull();
    expect(host.querySelector("b")).toBeNull();
    expect(
      Array.from(
        host.querySelectorAll<HTMLElement>(".lbds-file-diff-side .lbds-file-diff-text"),
      ).map((line) => line.textContent),
    ).toEqual(["<i>viejo</i>", "<b>hola</b>"]);

    host.querySelector<HTMLButtonElement>(".lbds-file-diff-fullscreen")?.click();
    const viewer = host.querySelector<HTMLElement>(".lbds-file-diff-viewer");
    expect(viewer?.querySelector(".lbds-file-diff-side-table")).not.toBeNull();
    expect(viewer?.querySelector("b")).toBeNull();
    expect(
      Array.from(
        viewer?.querySelectorAll<HTMLElement>(".lbds-file-diff-text") ?? [],
      ).map((line) => line.textContent),
    ).toEqual(["<i>viejo</i>", "<b>hola</b>"]);
    viewer
      ?.querySelector<HTMLButtonElement>(
        '.lbds-file-diff-layout button[data-layout="unified"]',
      )
      ?.click();
    expect(viewer?.querySelector(".lbds-file-diff-line")).not.toBeNull();
    expect(viewer?.querySelector("b")).toBeNull();
    expect(
      Array.from(
        viewer?.querySelectorAll<HTMLElement>(".lbds-file-diff-text") ?? [],
      ).map((line) => line.textContent),
    ).toEqual(["<i>viejo</i>", "<b>hola</b>"]);

    buttons(host)[2]?.click();
    await expect(answer).resolves.toEqual({ action: "cancel" });
  });
});
