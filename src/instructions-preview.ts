import { tr } from "./i18n.js";

const IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const INLINE_IMAGE_PATTERN =
  /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/;
const INLINE_LINK_PATTERN = /^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/;
const INLINE_CODE_PATTERN = /^`([^`\n]+)`/;
const BOLD_PATTERN = /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/;
const ITALIC_PATTERN = /^(\*|_)(?=\S)([^*_]+?)\1/;
const FENCE_PATTERN = /^\s*```/;
const HEADING_PATTERN = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/;
const UNORDERED_ITEM_PATTERN = /^\s*[-*]\s+(.*)$/;
const ORDERED_ITEM_PATTERN = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE_PATTERN = /^\s*>\s?(.*)$/;

/** Removes a leading `./` so relative capture paths compare consistently. */
export function normalizeImageSource(source: string): string {
  return source.trim().replace(/^(\.\/)+/, "");
}

function isSafeHttpUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.href;
    }
  } catch {
    // Not an absolute URL.
  }
  return null;
}

/** Extracts the normalized sources of the Markdown images outside code fences. */
export function extractImageSources(markdown: string): string[] {
  const sources: string[] = [];
  let inFence = false;
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (FENCE_PATTERN.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    for (const match of line.matchAll(IMAGE_PATTERN)) {
      const source = match[2];
      if (source !== undefined) {
        sources.push(normalizeImageSource(source));
      }
    }
  }
  return sources;
}

function appendImage(
  doc: Document,
  parent: HTMLElement,
  alt: string,
  rawSource: string,
  resolveImage: (source: string) => string | null,
): void {
  const normalized = normalizeImageSource(rawSource);
  let url: string | null = null;
  if (/^https?:\/\//i.test(normalized)) {
    url = isSafeHttpUrl(normalized);
  } else {
    url = resolveImage(normalized);
  }
  if (url !== null && url !== "") {
    const image = doc.createElement("img");
    image.src = url;
    image.alt = alt;
    image.loading = "lazy";
    parent.append(image);
    return;
  }
  parent.append(
    doc.createTextNode(tr("[Image not available: {alt}]", { alt })),
  );
}

function renderInline(
  doc: Document,
  parent: HTMLElement,
  text: string,
  resolveImage: (source: string) => string | null,
): void {
  let index = 0;
  let buffer = "";
  const flush = (): void => {
    if (buffer !== "") {
      parent.append(doc.createTextNode(buffer));
      buffer = "";
    }
  };

  while (index < text.length) {
    const rest = text.slice(index);

    const code = INLINE_CODE_PATTERN.exec(rest);
    if (code !== null) {
      flush();
      const element = doc.createElement("code");
      element.textContent = code[1] ?? "";
      parent.append(element);
      index += code[0].length;
      continue;
    }

    const image = INLINE_IMAGE_PATTERN.exec(rest);
    if (image !== null) {
      flush();
      appendImage(
        doc,
        parent,
        image[1] ?? "",
        image[2] ?? "",
        resolveImage,
      );
      index += image[0].length;
      continue;
    }

    const link = INLINE_LINK_PATTERN.exec(rest);
    if (link !== null) {
      flush();
      const label = link[1] ?? "";
      const url = isSafeHttpUrl(link[2] ?? "");
      if (url !== null) {
        const anchor = doc.createElement("a");
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        renderInline(doc, anchor, label, resolveImage);
        parent.append(anchor);
      } else {
        renderInline(doc, parent, label, resolveImage);
      }
      index += link[0].length;
      continue;
    }

    const bold = BOLD_PATTERN.exec(rest);
    if (bold !== null) {
      const marker = bold[1] ?? "**";
      const intraword =
        marker === "__" &&
        index > 0 &&
        /[A-Za-z0-9]/.test(text[index - 1] ?? "");
      if (!intraword) {
        flush();
        const strong = doc.createElement("strong");
        renderInline(doc, strong, bold[2] ?? "", resolveImage);
        parent.append(strong);
        index += bold[0].length;
        continue;
      }
    }

    const italic = ITALIC_PATTERN.exec(rest);
    if (italic !== null) {
      const marker = italic[1] ?? "*";
      const intraword =
        marker === "_" &&
        index > 0 &&
        /[A-Za-z0-9]/.test(text[index - 1] ?? "");
      if (!intraword) {
        flush();
        const emphasized = doc.createElement("em");
        renderInline(doc, emphasized, italic[2] ?? "", resolveImage);
        parent.append(emphasized);
        index += italic[0].length;
        continue;
      }
    }

    buffer += text[index] ?? "";
    index += 1;
  }
  flush();
}

/** Renders a safe subset of Markdown into `container` using DOM APIs only. */
export function renderMarkdownPreview(
  doc: Document,
  container: HTMLElement,
  markdown: string,
  resolveImage: (source: string) => string | null,
): void {
  container.replaceChildren();
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    if (FENCE_PATTERN.test(line)) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !FENCE_PATTERN.test(lines[index] ?? "")) {
        codeLines.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      const pre = doc.createElement("pre");
      const code = doc.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.append(code);
      container.append(pre);
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading !== null) {
      const depth = Math.min(6, Math.max(4, (heading[1]?.length ?? 1) + 3));
      const element = doc.createElement(`h${depth}`);
      renderInline(doc, element, heading[2] ?? "", resolveImage);
      container.append(element);
      index += 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      const blockquote = doc.createElement("blockquote");
      while (index < lines.length && QUOTE_PATTERN.test(lines[index] ?? "")) {
        const match = QUOTE_PATTERN.exec(lines[index] ?? "");
        const content = match?.[1] ?? "";
        index += 1;
        if (content.trim() === "") {
          continue;
        }
        const paragraph = doc.createElement("p");
        renderInline(doc, paragraph, content, resolveImage);
        blockquote.append(paragraph);
      }
      container.append(blockquote);
      continue;
    }

    const unordered = UNORDERED_ITEM_PATTERN.test(line);
    const ordered = !unordered && ORDERED_ITEM_PATTERN.test(line);
    if (unordered || ordered) {
      const pattern = ordered
        ? ORDERED_ITEM_PATTERN
        : UNORDERED_ITEM_PATTERN;
      const list = doc.createElement(ordered ? "ol" : "ul");
      while (index < lines.length) {
        const match = pattern.exec(lines[index] ?? "");
        if (match === null) {
          break;
        }
        const item = doc.createElement("li");
        renderInline(doc, item, match[1] ?? "", resolveImage);
        list.append(item);
        index += 1;
      }
      container.append(list);
      continue;
    }

    const paragraph = doc.createElement("p");
    let first = true;
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (current.trim() === "") {
        break;
      }
      if (
        FENCE_PATTERN.test(current) ||
        HEADING_PATTERN.test(current) ||
        QUOTE_PATTERN.test(current) ||
        (!first &&
          (UNORDERED_ITEM_PATTERN.test(current) ||
            ORDERED_ITEM_PATTERN.test(current)))
      ) {
        break;
      }
      if (!first) {
        paragraph.append(doc.createElement("br"));
      }
      renderInline(doc, paragraph, current, resolveImage);
      first = false;
      index += 1;
    }
    container.append(paragraph);
  }
}
