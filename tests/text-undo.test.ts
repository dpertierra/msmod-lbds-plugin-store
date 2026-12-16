// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vitest";

import { installTextUndo } from "../src/text-undo.js";

let cleanup: (() => void) | null = null;

afterEach(() => {
  cleanup?.();
  cleanup = null;
  document.body.replaceChildren();
});

function typeInto(control: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  control.value = value;
  control.dispatchEvent(new Event("input", { bubbles: true }));
}

function press(
  control: HTMLElement,
  key: string,
  options: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  control.dispatchEvent(event);
  return event;
}

describe("installTextUndo", () => {
  it("undoes and redoes typing with Ctrl+Z and Ctrl+Shift+Z", () => {
    const root = document.createElement("div");
    const input = document.createElement("input");
    root.append(input);
    document.body.append(root);
    cleanup = installTextUndo(root);

    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    typeInto(input, "a");
    typeInto(input, "ab");
    typeInto(input, "abc");

    const undo = press(input, "z", { ctrlKey: true });
    expect(undo.defaultPrevented).toBe(true);
    expect(input.value).toBe("ab");

    press(input, "z", { ctrlKey: true });
    expect(input.value).toBe("a");

    press(input, "z", { ctrlKey: true, shiftKey: true });
    expect(input.value).toBe("ab");

    press(input, "y", { ctrlKey: true });
    expect(input.value).toBe("abc");
  });

  it("also works with Cmd+Z (macOS) in textareas", () => {
    const root = document.createElement("div");
    const textarea = document.createElement("textarea");
    root.append(textarea);
    document.body.append(root);
    cleanup = installTextUndo(root);

    textarea.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    typeInto(textarea, "uno");
    typeInto(textarea, "uno dos");

    press(textarea, "z", { metaKey: true });
    expect(textarea.value).toBe("uno");
  });

  it("ignores unrelated keys and non-text controls", () => {
    const root = document.createElement("div");
    const input = document.createElement("input");
    input.type = "checkbox";
    root.append(input);
    document.body.append(root);
    cleanup = installTextUndo(root);

    const event = press(input, "z", { ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
  });
});
