// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from "vitest";

import {
  extractImageSources,
  normalizeImageSource,
  renderMarkdownPreview,
} from "../src/instructions-preview.js";
import type { ModContext } from "../src/vendor/mod-api.js";
import { installI18n } from "./fake-i18n.js";
import type { InstalledI18n } from "./fake-i18n.js";

let activeI18n: InstalledI18n | null = null;

function installSpanish(): void {
  activeI18n = installI18n({} as ModContext);
}

afterEach(() => {
  activeI18n?.dispose();
  activeI18n = null;
  document.body.replaceChildren();
});

function render(
  markdown: string,
  resolveImage: (source: string) => string | null = () => null,
): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  renderMarkdownPreview(document, container, markdown, resolveImage);
  return container;
}

describe("extractImageSources", () => {
  it("normalizes relative capture paths and ignores code fences", () => {
    const markdown = [
      "![Uno](./docs/capturas/1.png)",
      "![Dos](docs/capturas/2.webp)",
      "![Web](https://example.com/a.png)",
      "```",
      "![No](docs/capturas/3.png)",
      "```",
    ].join("\n");

    expect(extractImageSources(markdown)).toEqual([
      "docs/capturas/1.png",
      "docs/capturas/2.webp",
      "https://example.com/a.png",
    ]);
    expect(normalizeImageSource("./docs/capturas/1.png")).toBe(
      "docs/capturas/1.png",
    );
  });
});

describe("renderMarkdownPreview", () => {
  it("renders a resolved image with its blob URL", () => {
    const container = render(
      "![Captura 1](docs/capturas/1.png)",
      (source) => (source === "docs/capturas/1.png" ? "blob:captura-1" : null),
    );

    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    expect(image?.getAttribute("src")).toBe("blob:captura-1");
    expect(image?.getAttribute("alt")).toBe("Captura 1");
  });

  it("renders bold text and safe links", () => {
    const container = render(
      "**Hola** [web](https://example.com/docs)",
    );

    expect(container.querySelector("strong")?.textContent).toBe("Hola");
    const anchor = container.querySelector("a");
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute("href")).toBe("https://example.com/docs");
    expect(anchor?.getAttribute("target")).toBe("_blank");
    expect(anchor?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows a message instead of a broken image when a relative image is not resolved", () => {
    installSpanish();
    const container = render("![Captura 1](docs/capturas/1.png)");

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe(
      "[Imagen no disponible: Captura 1]",
    );
  });

  it("does not inject HTML or unsafe links", () => {
    const container = render(
      "<script>alert(1)</script> <img src=x onerror=alert(1)> [malo](javascript:alert(1))",
    );

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
    expect(container.textContent).toContain("malo");
  });

  it("renders headings with internal levels, lists, quotes and code blocks", () => {
    const container = render(
      [
        "# Título",
        "",
        "- uno",
        "- dos",
        "",
        "1. primero",
        "",
        "> cita",
        "",
        "```",
        "puts 'hola'",
        "```",
      ].join("\n"),
    );

    expect(container.querySelector("h4")?.textContent).toBe("Título");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelectorAll("ol li")).toHaveLength(1);
    expect(container.querySelector("blockquote")?.textContent).toContain(
      "cita",
    );
    expect(container.querySelector("pre code")?.textContent).toBe(
      "puts 'hola'",
    );
  });

  it("renders a GFM table with bold text in its cells", () => {
    const container = render(
      [
        "| Nombre | Estado |",
        "| --- | --- |",
        "| **Uno** | Listo |",
        "| Dos | **Pendiente** |",
      ].join("\n"),
    );

    const wrapper = container.querySelector("div.lbds-md-table");
    expect(wrapper).not.toBeNull();
    expect(container.querySelector("p")).toBeNull();
    expect(wrapper?.querySelectorAll("thead tr th")).toHaveLength(2);
    expect(wrapper?.querySelector("thead tr th")?.textContent).toBe("Nombre");
    const rows = wrapper?.querySelectorAll("tbody tr") ?? [];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelectorAll("td")).toHaveLength(2);
    expect(
      rows[0]?.querySelectorAll("td")[0]?.querySelector("strong")?.textContent,
    ).toBe("Uno");
    expect(rows[1]?.querySelectorAll("td")[1]?.textContent).toBe("Pendiente");
  });

  it("aligns columns from the delimiter row", () => {
    const container = render(
      [
        "| Izquierda | Centro | Derecha |",
        "| :--- | :--: | ---: |",
        "| a | b | c |",
      ].join("\n"),
    );

    const headers = Array.from(
      container.querySelectorAll<HTMLTableCellElement>("thead th"),
    );
    expect(headers.map((cell) => cell.style.textAlign)).toEqual([
      "left",
      "center",
      "right",
    ]);
    const cells = Array.from(
      container.querySelectorAll<HTMLTableCellElement>("tbody td"),
    );
    expect(cells.map((cell) => cell.style.textAlign)).toEqual([
      "left",
      "center",
      "right",
    ]);
  });

  it("pads short rows and discards extra cells", () => {
    const container = render(
      [
        "| A | B |",
        "| --- | --- |",
        "| corta |",
        "| x | y | sobra |",
      ].join("\n"),
    );

    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelectorAll("td")).toHaveLength(2);
    expect(rows[0]?.querySelectorAll("td")[0]?.textContent).toBe("corta");
    expect(rows[0]?.querySelectorAll("td")[1]?.textContent).toBe("");
    expect(rows[1]?.querySelectorAll("td")).toHaveLength(2);
    expect(rows[1]?.querySelectorAll("td")[0]?.textContent).toBe("x");
    expect(rows[1]?.querySelectorAll("td")[1]?.textContent).toBe("y");
  });

  it("keeps escaped and inline-code pipes inside a cell", () => {
    const escaped = render(
      ["| Expresión | Otra |", "| --- | --- |", "| a \\| b | c |"].join(
        "\n",
      ),
    );
    const escapedCells = escaped.querySelectorAll("tbody td");
    expect(escapedCells).toHaveLength(2);
    expect(escapedCells[0]?.textContent).toBe("a | b");

    const code = render(
      ["| Código | Otra |", "| --- | --- |", "| `a|b` | c |"].join("\n"),
    );
    const codeCells = code.querySelectorAll("tbody td");
    expect(codeCells).toHaveLength(2);
    expect(codeCells[0]?.querySelector("code")?.textContent).toBe("a|b");
    expect(codeCells[0]?.textContent).toBe("a|b");
  });

  it("renders br tags inside cells and leaves other HTML as text", () => {
    const container = render(
      [
        "| Líneas |",
        "| --- |",
        "| uno<br>dos<BR/>tres<br />cuatro |",
      ].join("\n"),
    );

    const cell = container.querySelector("tbody td");
    expect(cell?.querySelectorAll("br")).toHaveLength(3);
    expect(cell?.textContent).toBe("unodostrescuatro");

    const inline = render("<span>hola</span> `x<br>y`");
    expect(inline.querySelector("span")).toBeNull();
    expect(inline.querySelector("br")).toBeNull();
    expect(inline.querySelector("code")?.textContent).toBe("x<br>y");
    expect(inline.textContent).toContain("<span>hola</span>");
  });

  it("renders horizontal rules and cuts paragraphs", () => {
    const container = render("Antes\n---\nDespués\n\n***\n\n___");

    const children = Array.from(container.children).map(
      (element) => element.tagName,
    );
    expect(children).toEqual(["P", "HR", "P", "HR", "HR"]);
  });

  it("lets a table cut an ongoing paragraph", () => {
    const container = render("Texto\n| A | B |\n| --- | --- |\n| 1 | 2 |");

    expect(container.children).toHaveLength(2);
    expect(container.children[0]?.tagName).toBe("P");
    expect(container.children[1]?.className).toBe("lbds-md-table");
    expect(container.querySelector("tbody tr td")?.textContent).toBe("1");
  });

  it("keeps a pipe line without a delimiter as a paragraph", () => {
    const container = render("| a | b |\n| texto | mas |");

    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelector("p")?.textContent).toContain("| a | b |");
  });

  it("supports underscores inside asterisk italics", () => {
    const container = render("*(usa `A.grant_revives_if_needed` aquí)*");

    const emphasized = container.querySelector("em");
    expect(emphasized).not.toBeNull();
    expect(emphasized?.querySelector("code")?.textContent).toBe(
      "A.grant_revives_if_needed",
    );
    expect(emphasized?.textContent).toBe(
      "(usa A.grant_revives_if_needed aquí)",
    );

    const underscored = render("_cursiva_");
    expect(underscored.querySelector("em")?.textContent).toBe("cursiva");
  });
});
