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
});
