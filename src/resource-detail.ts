import { resourceStatus, statusView } from "@la-base-de-sky/catalog-core";
import type { ActionKind, ProjectState } from "@la-base-de-sky/catalog-core";
import type { Resource, ResourceType } from "@la-base-de-sky/catalog-schema";

import { aiBadgeLabel, aiNote, hasAi } from "./ai.js";
import { isSpanish, tr } from "./i18n.js";
import { renderMarkdownPreview } from "./instructions-preview.js";

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "strong",
  "em",
  "b",
  "i",
  "s",
  "del",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "div",
  "span",
  "details",
  "summary",
]);

function typeLabel(type: ResourceType): string {
  switch (type) {
    case "plugin":
      return tr("Plugin");
    case "graphics":
      return tr("Graphics");
    case "audio":
      return tr("Audio");
    case "external":
      return tr("External tool");
  }
}

function chevronIcon(doc: Document, direction: "left" | "right"): SVGSVGElement {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(namespace, "path");
  path.setAttribute(
    "d",
    direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7",
  );
  svg.append(path);
  return svg;
}

function isHttpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.host !== ""
    );
  } catch {
    return false;
  }
}

function formatDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat(isSpanish() ? "es-ES" : "en-US", {
      dateStyle: "medium",
    }).format(date);
  } catch {
    return iso;
  }
}

function resourceUrl(resource: Resource): string {
  return `https://recursos.labasedesky.es/recurso/${encodeURIComponent(resource.id)}/`;
}

function appendSafeHtml(
  doc: Document,
  parent: Node,
  html: string,
): void {
  const template = doc.createElement("template");
  template.innerHTML = html;

  function appendNode(source: Node, target: Node): void {
    if (source.nodeType === 3) {
      target.appendChild(doc.createTextNode(source.textContent ?? ""));
      return;
    }
    if (source.nodeType !== 1) {
      return;
    }
    const element = source as Element;
    const tag = element.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object") {
      return;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      for (const child of Array.from(element.childNodes)) {
        appendNode(child, target);
      }
      return;
    }
    if (tag === "img") {
      const src = element.getAttribute("src") ?? "";
      if (!isHttpUrl(src)) {
        return;
      }
      const image = doc.createElement("img");
      image.src = src;
      image.alt = element.getAttribute("alt") ?? "";
      image.loading = "lazy";
      const title = element.getAttribute("title");
      if (title !== null && title !== "") {
        image.title = title;
      }
      target.appendChild(image);
      return;
    }
    if (tag === "a") {
      const href = element.getAttribute("href") ?? "";
      if (isHttpUrl(href) || href.startsWith("mailto:")) {
        const anchor = doc.createElement("a");
        anchor.href = href;
        anchor.rel = "noopener noreferrer";
        for (const child of Array.from(element.childNodes)) {
          appendNode(child, anchor);
        }
        target.appendChild(anchor);
      } else {
        for (const child of Array.from(element.childNodes)) {
          appendNode(child, target);
        }
      }
      return;
    }
    if (tag === "br" || tag === "hr") {
      target.appendChild(doc.createElement(tag));
      return;
    }
    const clone = doc.createElement(tag);
    target.appendChild(clone);
    for (const child of Array.from(element.childNodes)) {
      appendNode(child, clone);
    }
  }

  for (const child of Array.from(template.content.childNodes)) {
    appendNode(child, parent);
  }
}

function appendSection(
  doc: Document,
  parent: Node,
  title: string,
): HTMLElement {
  const section = doc.createElement("section");
  section.className = "lbds-detail-section";
  const heading = doc.createElement("h3");
  heading.textContent = title;
  section.appendChild(heading);
  parent.appendChild(section);
  return section;
}

function appendFact(
  doc: Document,
  list: HTMLElement,
  label: string,
  value: Node | string,
): void {
  const term = doc.createElement("dt");
  term.textContent = label;
  const description = doc.createElement("dd");
  if (typeof value === "string") {
    description.textContent = value;
  } else {
    description.appendChild(value);
  }
  list.append(term, description);
}

function linkButton(
  doc: Document,
  label: string,
  url: string,
): HTMLAnchorElement {
  const link = doc.createElement("a");
  link.className = "lbds-detail-link";
  link.href = url;
  link.textContent = label;
  link.rel = "noopener noreferrer";
  return link;
}

export interface ResourceDetailOptions {
  onBack(): void;
  openUrl(url: string): void;
  onAction(kind: ActionKind): void;
  actionBusy: boolean;
}

/** Builds the content of the in-editor resource detail view. */
export function createResourceDetail(
  doc: Document,
  resource: Resource,
  state: ProjectState,
  options: ResourceDetailOptions,
): HTMLElement {
  const container = doc.createElement("div");
  container.className = "lbds-detail-content";
  const view = statusView(resource, resourceStatus(resource, state), {
    installerName: tr("the store"),
  });
  let viewer: HTMLElement | null = null;
  let viewerReturnFocus: HTMLElement | null = null;
  let viewerKeyHandler: ((event: KeyboardEvent) => void) | null = null;

  function removeViewerKeyHandler(): void {
    if (viewerKeyHandler !== null) {
      doc.removeEventListener("keydown", viewerKeyHandler, true);
      viewerKeyHandler = null;
    }
  }

  function closeViewer(): void {
    removeViewerKeyHandler();
    viewer?.remove();
    viewer = null;
    const focus = viewerReturnFocus;
    viewerReturnFocus = null;
    if (focus !== null && focus.isConnected) {
      focus.focus();
    }
  }

  function openViewer(target: HTMLImageElement): void {
    closeViewer();
    const images = Array.from(container.querySelectorAll<HTMLImageElement>("img"));
    const start = images.indexOf(target);
    if (start < 0) {
      return;
    }
    const slides = images.map((image) => ({
      src: image.src,
      alt: image.alt,
    }));
    const active = doc.activeElement;
    viewerReturnFocus =
      active instanceof HTMLElement && container.contains(active)
        ? active
        : null;
    const layer = doc.createElement("div");
    layer.className = "lbds-image-viewer";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute(
      "aria-label",
      slides[start]?.alt === "" ? tr("Screenshot") : (slides[start]?.alt ?? tr("Screenshot")),
    );
    const figure = doc.createElement("figure");
    const image = doc.createElement("img");
    const close = doc.createElement("button");
    close.type = "button";
    close.className = "lbds-image-viewer-close";
    close.setAttribute("aria-label", tr("Close"));
    close.textContent = "×";
    close.addEventListener("click", closeViewer);
    let index = start;
    const counter = doc.createElement("span");
    counter.className = "lbds-image-viewer-count";
    const update = (): void => {
      const slide = slides[index] ?? slides[0];
      if (slide === undefined) {
        return;
      }
      image.src = slide.src;
      image.alt = slide.alt;
      layer.setAttribute(
        "aria-label",
        slide.alt === "" ? tr("Screenshot") : slide.alt,
      );
      counter.textContent = `${index + 1} / ${slides.length}`;
    };
    const go = (delta: number): void => {
      if (slides.length < 2) {
        return;
      }
      index = (index + delta + slides.length) % slides.length;
      update();
    };
    update();
    figure.append(image, close);
    layer.append(figure);
    if (slides.length > 1) {
      const previous = doc.createElement("button");
      previous.type = "button";
      previous.className = "lbds-image-viewer-nav lbds-image-viewer-prev";
      previous.setAttribute("aria-label", tr("Previous image"));
      previous.title = tr("Previous image");
      previous.append(chevronIcon(doc, "left"));
      previous.addEventListener("click", (event) => {
        event.stopPropagation();
        go(-1);
      });
      const next = doc.createElement("button");
      next.type = "button";
      next.className = "lbds-image-viewer-nav lbds-image-viewer-next";
      next.setAttribute("aria-label", tr("Next image"));
      next.title = tr("Next image");
      next.append(chevronIcon(doc, "right"));
      next.addEventListener("click", (event) => {
        event.stopPropagation();
        go(1);
      });
      figure.append(previous, next);
      layer.append(counter);
    }
    layer.addEventListener("click", (event) => {
      if (event.target === layer) {
        closeViewer();
      }
    });
    viewer = layer;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (viewer === null || !viewer.isConnected) {
        removeViewerKeyHandler();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeViewer();
        return;
      }
      if (
        slides.length > 1 &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        event.preventDefault();
        event.stopPropagation();
        go(event.key === "ArrowLeft" ? -1 : 1);
      }
    };
    doc.addEventListener("keydown", onKeyDown, true);
    viewerKeyHandler = onKeyDown;
    (container.closest(".lbds-sheet") ?? container).append(layer);
    close.focus();
  }

  const header = doc.createElement("div");
  header.className = "lbds-detail-header";
  const back = doc.createElement("button");
  back.type = "button";
  back.className = "ms-btn secondary";
  back.textContent = tr("Back");
  back.addEventListener("click", () => {
    options.onBack();
  });
  const web = doc.createElement("a");
  web.className = "ms-btn";
  web.href = resourceUrl(resource);
  web.textContent = tr("View on the web");
  web.rel = "noopener noreferrer";
  header.append(back, web);
  container.append(header);

  const title = doc.createElement("h2");
  title.id = "lbds-detail-title";
  title.className = "lbds-detail-title";
  title.textContent = resource.name;
  container.append(title);

  if (hasAi(resource)) {
    const aiBadge = doc.createElement("span");
    aiBadge.className = "ms-badge lbds-detail-ai-badge ai-badge";
    aiBadge.textContent = aiBadgeLabel();
    container.append(aiBadge);
  }

  const metaParts = [typeLabel(resource.type)];
  if (resource.release !== null) {
    metaParts.push(`v${resource.release.tag}`);
  }
  metaParts.push(view.label);
  const meta = doc.createElement("p");
  meta.className = "lbds-detail-meta";
  meta.textContent = metaParts.filter((part) => part !== "").join(" · ");
  container.append(meta);

  const description = doc.createElement("p");
  description.className = "lbds-detail-description";
  description.textContent =
    resource.description === "" ? tr("No description") : resource.description;
  container.append(description);

  if (resource.tags.length > 0) {
    const tags = doc.createElement("ul");
    tags.className = "lbds-detail-tags";
    for (const tag of resource.tags) {
      const item = doc.createElement("li");
      item.textContent = tag;
      tags.append(item);
    }
    container.append(tags);
  }

  if (view.note !== null) {
    const note = doc.createElement("p");
    note.className = "lbds-detail-note";
    note.textContent = view.note;
    container.append(note);
  }

  if (view.actions.length > 0) {
    const actions = doc.createElement("div");
    actions.className = "lbds-detail-actions";
    view.actions.forEach((action, index) => {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = index === 0 ? "ms-btn primary" : "ms-btn";
      button.textContent = action.text;
      button.disabled = options.actionBusy;
      button.addEventListener("click", () => {
        options.onAction(action.kind);
      });
      actions.append(button);
    });
    container.append(actions);
  }

  const images =
    resource.screenshots.length > 0
      ? resource.screenshots
      : resource.cover !== ""
        ? [resource.cover]
        : [];
  if (images.length > 0) {
    const gallery = doc.createElement("div");
    gallery.className = "lbds-detail-gallery";
    for (const [index, url] of images.entries()) {
      const image = doc.createElement("img");
      image.src = url;
      image.alt = tr("Screenshot {number} of {name}", {
        number: index + 1,
        name: resource.name,
      });
      image.loading = "lazy";
      gallery.append(image);
    }
    container.append(gallery);
  }

  const facts = doc.createElement("dl");
  facts.className = "lbds-detail-facts";
  if (resource.release !== null) {
    appendFact(doc, facts, tr("Version"), resource.release.tag);
    const published = formatDate(resource.release.date);
    if (published !== null) {
      appendFact(doc, facts, tr("Published"), published);
    }
  }
  if (resource.credits.length > 0) {
    appendFact(doc, facts, tr("Credits"), resource.credits.join(", "));
  }
  if (resource.license !== null && resource.license !== "") {
    appendFact(doc, facts, tr("License"), resource.license);
  }
  if (resource.lbds_min !== null && resource.lbds_min !== "") {
    appendFact(doc, facts, tr("Requires LBDS"), resource.lbds_min);
  }
  if (resource.website !== null && resource.website !== "") {
    appendFact(
      doc,
      facts,
      tr("Website"),
      linkButton(doc, resource.website, resource.website),
    );
  }
  if (resource.repo_url !== null && resource.repo_url !== "") {
    appendFact(
      doc,
      facts,
      tr("Repository"),
      linkButton(doc, tr("View in GitLab"), resource.repo_url),
    );
  }
  const aiLine = aiNote(resource.ai);
  if (facts.childNodes.length > 0 || aiLine !== null) {
    const info = appendSection(doc, container, tr("Information"));
    if (facts.childNodes.length > 0) {
      info.append(facts);
    }
    if (aiLine !== null) {
      const note = doc.createElement("p");
      note.className = "lbds-detail-ai ai-note";
      note.textContent = aiLine;
      info.append(note);
    }
  }

  if (resource.release !== null && resource.release.notes.trim() !== "") {
    const notes = appendSection(doc, container, tr("Release notes"));
    const body = doc.createElement("div");
    body.className = "lbds-detail-markdown";
    renderMarkdownPreview(doc, body, resource.release.notes, () => null);
    notes.append(body);
  }

  if (resource.plugins.length > 0) {
    const included = appendSection(doc, container, tr("Included plugins"));
    const list = doc.createElement("ul");
    list.className = "lbds-detail-plugins";
    for (const plugin of resource.plugins) {
      const item = doc.createElement("li");
      const headline = doc.createElement("strong");
      headline.textContent = `${plugin.name} v${plugin.version}`;
      item.append(headline);
      const details: string[] = [];
      if (plugin.requires.length > 0) {
        details.push(
          tr("Requires: {list}", {
            list: plugin.requires.map((dep) => dep.name).join(", "),
          }),
        );
      }
      if (plugin.optional.length > 0) {
        details.push(
          tr("Compatible with: {list}", {
            list: plugin.optional.map((dep) => dep.name).join(", "),
          }),
        );
      }
      if (plugin.conflicts.length > 0) {
        details.push(
          tr("Incompatible with: {list}", {
            list: plugin.conflicts.join(", "),
          }),
        );
      }
      if (details.length > 0) {
        const detail = doc.createElement("span");
        detail.className = "lbds-detail-plugin-deps";
        detail.textContent = details.join(" · ");
        item.append(detail);
      }
      list.append(item);
    }
    included.append(list);
  }

  if (resource.instructions_html !== null) {
    const instructions = appendSection(doc, container, tr("Instructions"));
    const body = doc.createElement("div");
    body.className = "lbds-detail-html";
    appendSafeHtml(doc, body, resource.instructions_html);
    instructions.append(body);
  }

  if (resource.readme_html !== null) {
    const details = doc.createElement("details");
    details.className = "lbds-detail-readme";
    const summary = doc.createElement("summary");
    summary.textContent = tr("Project README");
    const body = doc.createElement("div");
    body.className = "lbds-detail-html";
    appendSafeHtml(doc, body, resource.readme_html);
    details.append(summary, body);
    container.append(details);
  }

  container.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (target instanceof HTMLImageElement) {
      event.preventDefault();
      openViewer(target);
      return;
    }
    const anchor = target.closest("a");
    if (anchor === null) {
      return;
    }
    const href = anchor.getAttribute("href") ?? "";
    if (!isHttpUrl(href)) {
      return;
    }
    event.preventDefault();
    options.openUrl(href);
  });

  return container;
}
