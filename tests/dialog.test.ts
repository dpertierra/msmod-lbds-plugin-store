// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";

import { createDialogUi } from "../src/dialog.js";
import type { CustomDialogOptions, UiCtx } from "../src/vendor/mod-api.js";

function createFakeUi(): {
  ui: UiCtx;
  requests: CustomDialogOptions[];
  closeCalls: number;
} {
  const requests: CustomDialogOptions[] = [];
  const close = vi.fn();
  const ui = {
    showCustomDialog(options: CustomDialogOptions) {
      requests.push(options);
      const body = document.createElement("div");
      document.body.append(body);
      options.render(body);
      return {
        close: () => {
          close();
          body.remove();
        },
      };
    },
  } as unknown as UiCtx;

  return {
    ui,
    requests,
    get closeCalls() {
      return close.mock.calls.length;
    },
  };
}

function buttons(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(".lbds-dialog-actions button"),
  );
}

describe("createDialogUi", () => {
  it("opens one dialog and resolves with the pressed button", async () => {
    const fake = createFakeUi();
    const dialog = createDialogUi({ ui: fake.ui });

    const answer = dialog.ask({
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

    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]?.title).toBe("Tienda LBDS");
    expect(document.querySelector(".lbds-dialog h3")?.textContent).toBe(
      "Instalar Algo",
    );
    expect(document.querySelectorAll(".lbds-dialog p")).toHaveLength(1);
    expect(document.querySelectorAll(".lbds-dialog li")).toHaveLength(2);

    const [primary, secondary] = buttons();
    expect(primary?.textContent).toBe("Instalar");
    expect(primary?.classList.contains("primary")).toBe(true);
    expect(secondary?.classList.contains("primary")).toBe(false);

    primary?.click();
    await expect(answer).resolves.toBe("confirm");

    dialog.close();
    expect(fake.closeCalls).toBe(1);
  });

  it("resolves a pending ask with cancel when the user closes the dialog", async () => {
    const fake = createFakeUi();
    const dialog = createDialogUi({ ui: fake.ui });

    const answer = dialog.ask({
      title: "Actualizar Algo",
      blocks: [],
      buttons: [{ label: "Actualizar", value: "confirm" }],
    });

    fake.requests[0]?.onCloseRequest?.();

    await expect(answer).resolves.toBe("cancel");
    expect(fake.closeCalls).toBe(1);
  });

  it("reuses the same dialog across steps", async () => {
    const fake = createFakeUi();
    const dialog = createDialogUi({ ui: fake.ui });

    const first = dialog.ask({
      title: "Primer paso",
      blocks: [],
      buttons: [{ label: "Seguir", value: "next" }],
    });
    buttons()[0]?.click();
    await expect(first).resolves.toBe("next");

    const second = dialog.ask({
      title: "Segundo paso",
      blocks: [],
      buttons: [{ label: "Cerrar", value: "close" }],
    });

    expect(fake.requests).toHaveLength(1);
    expect(document.querySelector(".lbds-dialog h3")?.textContent).toBe(
      "Segundo paso",
    );

    buttons()[0]?.click();
    await expect(second).resolves.toBe("close");
    dialog.close();
  });

  it("shows disabled buttons and a live progress line while busy", () => {
    const fake = createFakeUi();
    const dialog = createDialogUi({ ui: fake.ui });

    dialog.busy("Instalando Algo", "Preparando…", [
      { label: "Instalar", value: "confirm" },
      { label: "Cancelar", value: "cancel", secondary: true },
    ]);

    expect(document.querySelector(".lbds-dialog h3")?.textContent).toBe(
      "Instalando Algo",
    );
    expect(document.querySelector(".lbds-dialog-progress")?.textContent).toBe(
      "Preparando…",
    );
    expect(buttons().every((button) => button.disabled)).toBe(true);

    dialog.progress("Copiando archivos…");
    expect(document.querySelector(".lbds-dialog-progress")?.textContent).toBe(
      "Copiando archivos…",
    );

    fake.requests[0]?.onCloseRequest?.();
    expect(fake.closeCalls).toBe(0);
    expect(document.querySelector(".lbds-dialog")).not.toBeNull();

    dialog.close();
    expect(fake.closeCalls).toBe(1);
  });
});
