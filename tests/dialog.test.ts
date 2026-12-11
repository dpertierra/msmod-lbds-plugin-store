// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vitest";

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
