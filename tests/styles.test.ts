// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vitest";

import { CSS, STYLE_ID, ensureStyles, removeStyles } from "../src/styles.js";

function styleElements(): HTMLStyleElement[] {
  return Array.from(document.querySelectorAll<HTMLStyleElement>(`#${STYLE_ID}`));
}

afterEach(() => {
  removeStyles(document);
});

describe("ensureStyles", () => {
  it("replaces the stylesheet of an older version without duplicating it", () => {
    const old = document.createElement("style");
    old.id = STYLE_ID;
    old.textContent = ".lbds-store { display: block; }";
    document.head.append(old);

    ensureStyles(document);

    const styles = styleElements();
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toBe(CSS);
  });

  it("creates the stylesheet when it is missing", () => {
    ensureStyles(document);

    const styles = styleElements();
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toBe(CSS);
  });

  it("leaves the stylesheet untouched when it is already current", () => {
    ensureStyles(document);
    const style = styleElements()[0];

    ensureStyles(document);

    expect(styleElements()).toHaveLength(1);
    expect(styleElements()[0]).toBe(style);
  });
});

describe("dropdown affordances", () => {
  it("marks selects and datalist inputs with a chevron", () => {
    expect(CSS).toContain(".lbds-filters select");
    expect(CSS).toContain("input[list]");
    expect(CSS).toContain("background-image");
  });
});

describe("file conflict layout and PNG preview", () => {
  it("lets the conflict sheet fill the available width and height", () => {
    expect(CSS).toContain(".lbds-sheet.lbds-sheet-files");
    expect(CSS).toContain("max-width: min(1200px, 100%)");
    expect(CSS).toContain("flex: 1 1 auto");
    expect(CSS).toContain(".lbds-sheet.lbds-sheet-files .lbds-dialog-actions");
  });

  it("lays out the side-by-side diff in two columns with horizontal scroll", () => {
    expect(CSS).toContain(".lbds-file-diff-layout");
    expect(CSS).toContain(".lbds-file-diff-layout .ms-btn[aria-pressed=\"true\"]");
    expect(CSS).toContain(".lbds-file-diff-side-table");
    expect(CSS).toContain("min-width: 340px");
    expect(CSS).toContain(".lbds-file-diff-scroll");
  });

  it("renders PNG previews with a checkerboard, pixelated zoom and viewer", () => {
    expect(CSS).toContain("image-rendering: pixelated");
    expect(CSS).toContain("repeating-conic-gradient");
    expect(CSS).toContain(".lbds-file-zoom");
    expect(CSS).toContain(".lbds-file-image-viewer");
  });
});

describe("markdown tables and horizontal rules", () => {
  it("styles GFM tables in detail markdown, sanitized HTML and instruction previews", () => {
    expect(CSS).toContain(".lbds-md-table {\n  margin: 0 0 8px;\n  overflow-x: auto;\n}");
    expect(CSS).toContain(".lbds-detail-html table {\n  display: block;\n  overflow-x: auto;");
    expect(CSS).toContain(".lbds-detail-markdown table,");
    expect(CSS).toContain(".lbds-detail-html table,");
    expect(CSS).toContain(".ms-preview-instructions table");
    expect(CSS).toContain("border-collapse: collapse");
    expect(CSS).toContain("padding: 4px 8px");
    expect(CSS).toContain("vertical-align: top");
    expect(CSS).toContain("overflow-wrap: normal");
    expect(CSS).toContain("background: var(--bg-primary)");
  });

  it("draws horizontal rules with the border color", () => {
    expect(CSS).toContain(".lbds-detail-markdown hr,");
    expect(CSS).toContain(".lbds-detail-html hr,");
    expect(CSS).toContain(".ms-preview-instructions hr");
    expect(CSS).toContain("border-top: 1px solid var(--border)");
  });
});

describe("removeStyles", () => {
  it("removes the stylesheet", () => {
    ensureStyles(document);

    removeStyles(document);

    expect(styleElements()).toHaveLength(0);
  });
});
