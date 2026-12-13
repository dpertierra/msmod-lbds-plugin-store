// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";

import { withPreservedScroll } from "../src/dialog.js";

describe("withPreservedScroll", () => {
  it("restores the scroll position after the host is rebuilt", () => {
    const scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    Object.defineProperty(scroller, "scrollHeight", {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(scroller, "clientHeight", {
      value: 100,
      configurable: true,
    });
    const host = document.createElement("div");
    scroller.append(host);
    document.body.append(scroller);
    scroller.scrollTop = 120;

    withPreservedScroll(host, () => {
      // Simulate the editor resetting the scroll when the old content goes.
      scroller.scrollTop = 0;
      host.replaceChildren(document.createElement("p"));
    });

    expect(scroller.scrollTop).toBe(120);
  });

  it("refocuses the replacement control by id without scrolling", () => {
    const scroller = document.createElement("div");
    scroller.className = "custom-dialog-body";
    const host = document.createElement("div");
    scroller.append(host);
    document.body.append(scroller);
    const before = document.createElement("select");
    before.id = "ms-plugin-folder";
    host.append(before);
    before.focus();
    expect(document.activeElement).toBe(before);

    withPreservedScroll(host, () => {
      const after = document.createElement("select");
      after.id = "ms-plugin-folder";
      host.replaceChildren(after);
    });

    const active = document.activeElement as HTMLElement;
    expect(active.id).toBe("ms-plugin-folder");
    expect(active).not.toBe(before);
  });

  it("runs the draw unchanged when nothing scrolls", () => {
    const host = document.createElement("div");
    document.body.append(host);

    const result = withPreservedScroll(host, () => {
      host.textContent = "hola";
      return 42;
    });

    expect(result).toBe(42);
    expect(host.textContent).toBe("hola");
  });
});
