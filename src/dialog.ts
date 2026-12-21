import type {
  ActionUi,
  DialogBlock,
  DialogButton,
  DiffLine,
  FileChoice,
} from "@la-base-de-sky/catalog-core";

import { tr } from "./i18n.js";
import { ensureStyles } from "./styles.js";

interface DialogView {
  title: string;
  blocks: DialogBlock[];
  progress: string | null;
  buttons: DialogButton[];
  disabled: boolean;
}

interface FilesView {
  title: string;
  blocks: DialogBlock[];
  files: FileChoice[];
  previews: Map<string, PreviewImages>;
}

interface PreviewImages {
  current: Uint8Array;
  incoming: Uint8Array;
}

export interface SheetUiOptions {
  /** Looks up the current and incoming bytes of a PNG conflict so it can be previewed. */
  loadPreview?(path: string): Promise<PreviewImages | null>;
}

export type FilesDialogAnswer =
  | { action: "apply"; overwrite: string[] }
  | { action: "cancel" };

export interface SheetUi extends ActionUi {
  askFiles(dialog: {
    title: string;
    blocks: DialogBlock[];
    files: FileChoice[];
  }): Promise<FilesDialogAnswer>;
  /** Called by the store dialog's onCloseRequest. Returns false if the dialog must stay open. */
  requestClose(): boolean;
  isOpen(): boolean;
}

let sheetSequence = 0;

/**
 * Runs `draw` (usually a full re-render that replaces the host's children)
 * and restores the scroll position of the nearest scrollable ancestor
 * afterwards. Without this, removing a row that held the focus rebuilds
 * the form and the editor dialog jumps back to the top.
 */
export function withPreservedScroll<T>(host: HTMLElement, draw: () => T): T {
  const scroller = findScroller(host);
  const top = scroller?.scrollTop ?? 0;
  const active = host.ownerDocument.activeElement;
  const activeId =
    active instanceof HTMLElement && host.contains(active) ? active.id : "";
  const activeName =
    activeId === "" && active instanceof HTMLElement
      ? active.getAttribute("name")
      : null;
  const activeValue =
    active instanceof HTMLInputElement ? active.value : null;
  const result = draw();
  restore();
  return result;

  function restore(): void {
    // Refocusing the replacement control before touching the scroll is
    // what keeps the WebView from jumping to the top when the element
    // that held the focus was rebuilt.
    if (activeId !== "") {
      const replacement = host.querySelector<HTMLElement>(`#${activeId}`);
      replacement?.focus({ preventScroll: true });
    } else if (activeName !== null && activeValue !== null) {
      const selector = `[name=${JSON.stringify(activeName)}][value=${JSON.stringify(activeValue)}]`;
      host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    }
    if (scroller !== null && scroller.isConnected) {
      scroller.scrollTop = top;
      const view = scroller.ownerDocument.defaultView;
      view?.requestAnimationFrame?.(() => {
        if (scroller.isConnected) {
          scroller.scrollTop = top;
        }
      });
    }
  }
}

function findScroller(host: HTMLElement): HTMLElement | null {
  const known = host.closest<HTMLElement>(".custom-dialog-body");
  if (known !== null) {
    return known;
  }
  let element = host.parentElement;
  while (element !== null) {
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    if (
      style !== undefined &&
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      element.scrollHeight > element.clientHeight
    ) {
      return element;
    }
    element = element.parentElement;
  }
  return null;
}

function blockElement(doc: Document, block: DialogBlock): HTMLElement {
  if (block.kind === "text") {
    const paragraph = doc.createElement("p");
    paragraph.textContent = block.text;
    return paragraph;
  }
  const list = doc.createElement("ul");
  const items =
    block.kind === "list"
      ? block.items
      : block.items.map((file) => file.path);
  for (const item of items) {
    const entry = doc.createElement("li");
    entry.textContent = item;
    list.append(entry);
  }
  return list;
}

interface DiffEntry {
  op: DiffLine["op"];
  text: string;
  before: number | null;
  after: number | null;
}

type DiffBlock =
  | { kind: "line"; line: DiffEntry }
  | { kind: "fold"; count: number; lines: DiffEntry[] };

interface RenderedDiff {
  element: HTMLElement;
  changedBlocks: HTMLElement[][];
}

function numberDiffLines(diff: DiffLine[]): DiffEntry[] {
  const numbered: DiffEntry[] = [];
  let before = 1;
  let after = 1;
  for (const line of diff) {
    if (line.op === "same") {
      numbered.push({
        op: "same",
        text: line.text,
        before: before++,
        after: after++,
      });
    } else if (line.op === "del") {
      numbered.push({
        op: "del",
        text: line.text,
        before: before++,
        after: null,
      });
    } else {
      numbered.push({
        op: "add",
        text: line.text,
        before: null,
        after: after++,
      });
    }
  }
  return numbered;
}

function foldDiffLines(lines: DiffEntry[], context = 3): DiffBlock[] {
  const keep = new Set<number>();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (line === undefined || line.op === "same") {
      continue;
    }
    const from = Math.max(0, index - context);
    const to = Math.min(lines.length - 1, index + context);
    for (let inner = from; inner <= to; inner++) {
      keep.add(inner);
    }
  }
  const blocks: DiffBlock[] = [];
  let hidden: DiffEntry[] = [];
  const flush = (): void => {
    if (hidden.length > 0) {
      blocks.push({ kind: "fold", count: hidden.length, lines: hidden });
      hidden = [];
    }
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (line === undefined) {
      continue;
    }
    if (keep.has(index)) {
      flush();
      blocks.push({ kind: "line", line });
    } else {
      hidden.push(line);
    }
  }
  flush();
  return blocks;
}

function foldLabel(count: number): string {
  return count === 1
    ? tr("⋯ 1 unchanged line ⋯")
    : tr("⋯ {count} unchanged lines ⋯", { count });
}

function diffLineElement(doc: Document, line: DiffEntry): HTMLElement {
  const row = doc.createElement("div");
  const kind = line.op === "add" ? "add" : line.op === "del" ? "del" : "same";
  row.className = `lbds-file-diff-line lbds-file-diff-${kind}`;
  const before = doc.createElement("span");
  before.className = "lbds-file-diff-num lbds-file-diff-num-before";
  before.textContent = line.before === null ? "" : String(line.before);
  const after = doc.createElement("span");
  after.className = "lbds-file-diff-num lbds-file-diff-num-after";
  after.textContent = line.after === null ? "" : String(line.after);
  const text = doc.createElement("span");
  text.className = "lbds-file-diff-text";
  text.textContent = line.text;
  row.append(before, after, text);
  return row;
}

function renderDiffLines(doc: Document, diff: DiffLine[]): RenderedDiff {
  const blocks = foldDiffLines(numberDiffLines(diff));
  const element = doc.createElement("div");
  element.className = "lbds-file-diff-lines";
  const changedBlocks: HTMLElement[][] = [];
  let currentBlock: HTMLElement[] | null = null;

  for (const block of blocks) {
    if (block.kind === "line") {
      const row = diffLineElement(doc, block.line);
      element.append(row);
      if (block.line.op === "same") {
        currentBlock = null;
      } else {
        if (currentBlock === null) {
          currentBlock = [];
          changedBlocks.push(currentBlock);
        }
        currentBlock.push(row);
      }
      continue;
    }
    currentBlock = null;
    const toggle = doc.createElement("button");
    toggle.type = "button";
    toggle.className = "ms-btn lbds-file-diff-fold-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = foldLabel(block.count);
    const hidden = doc.createElement("div");
    hidden.className = "lbds-file-diff-fold-lines";
    hidden.hidden = true;
    let filled = false;
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      const next = !expanded;
      if (next) {
        if (!filled) {
          for (const line of block.lines) {
            hidden.append(diffLineElement(doc, line));
          }
          filled = true;
        }
      } else {
        hidden.replaceChildren();
        filled = false;
      }
      toggle.setAttribute("aria-expanded", String(next));
      hidden.hidden = !next;
    });
    element.append(toggle, hidden);
  }

  return { element, changedBlocks };
}

/** Bytes the UI may attach to a FileChoice to preview PNG conflicts. */
type PreviewChoice = FileChoice & {
  current?: Uint8Array;
  incoming?: Uint8Array;
};

type ZoomMode = "fit" | 1 | 2 | 4;

interface ZoomControls {
  element: HTMLElement;
  set(mode: ZoomMode): void;
}

function applyImageZoom(image: HTMLImageElement, mode: ZoomMode): void {
  if (mode === "fit") {
    image.style.removeProperty("width");
    image.style.removeProperty("height");
    return;
  }
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width > 0 && height > 0) {
    image.style.width = `${width * mode}px`;
    image.style.height = `${height * mode}px`;
  } else {
    image.style.removeProperty("width");
    image.style.removeProperty("height");
  }
}

function createZoomControls(
  doc: Document,
  mode: ZoomMode,
  onChange: (mode: ZoomMode) => void,
): ZoomControls {
  const group = doc.createElement("div");
  group.className = "lbds-file-zoom";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", tr("Zoom"));
  const modes: Array<{ mode: ZoomMode; label: string }> = [
    { mode: 1, label: tr("1x") },
    { mode: 2, label: tr("2x") },
    { mode: 4, label: tr("4x") },
    { mode: "fit", label: tr("Fit") },
  ];
  const entries: Array<{ mode: ZoomMode; button: HTMLButtonElement }> = [];
  function set(next: ZoomMode): void {
    for (const entry of entries) {
      entry.button.setAttribute("aria-pressed", String(entry.mode === next));
    }
  }
  for (const config of modes) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "ms-btn lbds-file-zoom-button";
    button.dataset.zoom = String(config.mode);
    button.textContent = config.label;
    button.addEventListener("click", () => {
      set(config.mode);
      onChange(config.mode);
    });
    entries.push({ mode: config.mode, button });
    group.append(button);
  }
  set(mode);
  return { element: group, set };
}

function chevronIcon(
  doc: Document,
  direction: "left" | "right",
): SVGSVGElement {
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

function previewBytes(file: FileChoice): PreviewImages | null {
  const preview = file as PreviewChoice;
  if (
    preview.current instanceof Uint8Array &&
    preview.incoming instanceof Uint8Array
  ) {
    return { current: preview.current, incoming: preview.incoming };
  }
  return null;
}

function isPngPath(path: string): boolean {
  return path.toLowerCase().endsWith(".png");
}

/**
 * Draws the steps of a store action over `host`, inside a layer that covers
 * it. There is only one custom-dialog slot in the editor, so the steps share
 * the store dialog instead of opening dialogs of their own.
 */
export function createSheetUi(
  host: HTMLElement,
  options: SheetUiOptions = {},
): SheetUi {
  let sheet: HTMLDivElement | null = null;
  let titleElement: HTMLHeadingElement | null = null;
  let view: DialogView | null = null;
  let filesView: FilesView | null = null;
  let progressLine: HTMLElement | null = null;
  let pending: ((value: string) => void) | null = null;
  let pendingFiles: ((answer: FilesDialogAnswer) => void) | null = null;
  let objectUrls: string[] = [];
  let objectUrlApi: typeof URL | null = null;
  let busy = false;
  let inertElements: HTMLElement[] = [];
  let previousFocus: HTMLElement | null = null;
  let titleId = "";
  let fileDiffSequence = 0;
  let viewer: HTMLElement | null = null;
  let viewerKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  let viewerReturnFocus: HTMLElement | null = null;

  function isOpen(): boolean {
    return sheet !== null;
  }

  function revokeObjectUrls(): void {
    const api = objectUrlApi;
    for (const url of objectUrls) {
      api?.revokeObjectURL(url);
    }
    objectUrls = [];
    objectUrlApi = null;
  }

  function createObjectUrl(doc: Document, bytes: Uint8Array): string | null {
    const api = doc.defaultView?.URL ?? (typeof URL === "undefined" ? null : URL);
    if (api === null || typeof api.createObjectURL !== "function") {
      return null;
    }
    objectUrlApi = api;
    const url = api.createObjectURL(
      new Blob([bytes.slice()], { type: "image/png" }),
    );
    objectUrls.push(url);
    return url;
  }

  function removeViewerKeyHandler(): void {
    if (viewerKeyHandler !== null) {
      host.ownerDocument.removeEventListener("keydown", viewerKeyHandler, true);
      viewerKeyHandler = null;
    }
  }

  function closeViewer(restoreFocus = true): void {
    const layer = viewer;
    viewer = null;
    removeViewerKeyHandler();
    layer?.remove();
    const focus = viewerReturnFocus;
    viewerReturnFocus = null;
    if (restoreFocus && focus !== null && focus.isConnected) {
      focus.focus();
    }
  }

  function openViewer(
    slides: Array<{ src: string; label: string }>,
    start: number,
    returnFocus: HTMLElement | null,
  ): void {
    if (sheet === null) {
      return;
    }
    const doc = sheet.ownerDocument;
    closeViewer(false);

    const layer = doc.createElement("div");
    layer.className = "lbds-image-viewer lbds-file-image-viewer";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.dataset.zoom = "fit";

    const figure = doc.createElement("figure");
    const stage = doc.createElement("div");
    stage.className = "lbds-file-viewer-stage";
    const image = doc.createElement("img");
    image.className = "lbds-image-viewer-image";
    stage.append(image);
    figure.append(stage);

    const closeButton = doc.createElement("button");
    closeButton.type = "button";
    closeButton.className = "lbds-image-viewer-close";
    closeButton.setAttribute("aria-label", tr("Close"));
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => {
      closeViewer(true);
    });

    let index = start;
    let zoom: ZoomMode = "fit";
    const zoomControls = createZoomControls(doc, zoom, (next) => {
      zoom = next;
      layer.dataset.zoom = String(next);
      applyImageZoom(image, next);
    });

    const counter = doc.createElement("span");
    counter.className = "lbds-image-viewer-count";
    const update = (): void => {
      const slide = slides[index] ?? slides[0];
      if (slide === undefined) {
        return;
      }
      image.src = slide.src;
      image.alt = slide.label;
      layer.setAttribute(
        "aria-label",
        tr("Image viewer: {label}", { label: slide.label }),
      );
      counter.textContent = `${index + 1} / ${slides.length}`;
      applyImageZoom(image, zoom);
    };
    const go = (delta: number): void => {
      if (slides.length < 2) {
        return;
      }
      index = (index + delta + slides.length) % slides.length;
      update();
    };

    image.addEventListener("load", () => {
      applyImageZoom(image, zoom);
    });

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
      figure.append(closeButton, previous, next);
    } else {
      figure.append(closeButton);
    }

    const controls = doc.createElement("div");
    controls.className = "lbds-image-viewer-controls";
    controls.append(zoomControls.element, counter);
    layer.append(figure, controls);

    layer.addEventListener("click", (event) => {
      if (event.target === layer) {
        closeViewer(true);
      }
    });
    const onKeyDown = (event: KeyboardEvent): void => {
      if (viewer === null || !viewer.isConnected) {
        removeViewerKeyHandler();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeViewer(true);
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
    viewer = layer;
    viewerReturnFocus = returnFocus;
    update();
    sheet.append(layer);
    closeButton.focus();
  }

  function openDiffViewer(
    file: FileChoice,
    diff: DiffLine[],
    returnFocus: HTMLElement | null,
  ): void {
    if (sheet === null) {
      return;
    }
    const doc = sheet.ownerDocument;
    closeViewer(false);

    const layer = doc.createElement("div");
    layer.className = "lbds-image-viewer lbds-file-diff-viewer";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute(
      "aria-label",
      tr("Full screen diff: {path}", { path: file.path }),
    );

    const closeButton = doc.createElement("button");
    closeButton.type = "button";
    closeButton.className = "lbds-image-viewer-close";
    closeButton.setAttribute("aria-label", tr("Close"));
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => {
      closeViewer(true);
    });

    const toolbar = doc.createElement("div");
    toolbar.className = "lbds-file-diff-viewer-toolbar";
    const title = doc.createElement("span");
    title.className = "lbds-file-diff-viewer-title";
    title.textContent = file.path;
    toolbar.append(title);

    const rendered = renderDiffLines(doc, diff);
    const blocks = rendered.changedBlocks;
    let currentChange = -1;
    const selectChange = (index: number): void => {
      currentChange = index;
      for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
        for (const line of blocks[blockIndex] ?? []) {
          line.classList.toggle(
            "lbds-file-diff-change-active",
            blockIndex === index,
          );
        }
      }
      blocks[index]?.[0]?.scrollIntoView?.({
        block: "center",
        inline: "nearest",
      });
    };
    const step = (delta: number): void => {
      if (blocks.length === 0) {
        return;
      }
      const next =
        currentChange === -1
          ? delta > 0
            ? 0
            : blocks.length - 1
          : (currentChange + delta + blocks.length) % blocks.length;
      selectChange(next);
    };
    if (blocks.length > 0) {
      const previous = doc.createElement("button");
      previous.type = "button";
      previous.className = "ms-btn lbds-file-diff-prev-change";
      previous.textContent = tr("Previous change");
      previous.addEventListener("click", () => {
        step(-1);
      });
      const next = doc.createElement("button");
      next.type = "button";
      next.className = "ms-btn lbds-file-diff-next-change";
      next.textContent = tr("Next change");
      next.addEventListener("click", () => {
        step(1);
      });
      toolbar.append(previous, next);
    }

    const content = doc.createElement("div");
    content.className = "lbds-file-diff-viewer-content";
    content.append(rendered.element);
    layer.append(closeButton, toolbar, content);

    layer.addEventListener("click", (event) => {
      if (event.target === layer) {
        closeViewer(true);
      }
    });
    const onKeyDown = (event: KeyboardEvent): void => {
      if (viewer === null || !viewer.isConnected) {
        removeViewerKeyHandler();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeViewer(true);
      }
    };
    doc.addEventListener("keydown", onKeyDown, true);
    viewerKeyHandler = onKeyDown;
    viewer = layer;
    viewerReturnFocus = returnFocus;
    sheet.append(layer);
    closeButton.focus();
  }

  function appendPngPreview(
    doc: Document,
    container: HTMLElement,
    slides: Array<{ src: string; label: string }>,
  ): void {
    const preview = doc.createElement("div");
    preview.className = "lbds-file-preview";
    preview.dataset.zoom = "fit";

    const images: HTMLImageElement[] = [];
    let zoom: ZoomMode = "fit";
    const controls = createZoomControls(doc, zoom, (next) => {
      zoom = next;
      preview.dataset.zoom = String(next);
      for (const image of images) {
        applyImageZoom(image, next);
      }
    });
    preview.append(controls.element);

    const grid = doc.createElement("div");
    grid.className = "lbds-file-preview-grid";
    slides.forEach((slide, index) => {
      const figure = doc.createElement("figure");
      figure.className = "lbds-file-preview-item";
      const frame = doc.createElement("div");
      frame.className = "lbds-file-preview-frame";
      const image = doc.createElement("img");
      image.className = "lbds-file-preview-image";
      image.alt = slide.label;
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute(
        "aria-label",
        tr("Open image: {label}", { label: slide.label }),
      );
      const open = (): void => {
        openViewer(slides, index, image);
      };
      image.addEventListener("click", open);
      image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
      image.addEventListener("load", () => {
        applyImageZoom(image, zoom);
      });
      image.src = slide.src;
      images.push(image);
      frame.append(image);
      const caption = doc.createElement("figcaption");
      caption.textContent = slide.label;
      figure.append(frame, caption);
      grid.append(figure);
    });
    preview.append(grid);
    container.append(preview);
  }

  function closeSheet(): void {
    closeViewer(false);
    const current = sheet;
    sheet = null;
    titleElement = null;
    progressLine = null;
    current?.remove();

    for (const element of inertElements) {
      element.removeAttribute("inert");
    }
    inertElements = [];

    const focus = previousFocus;
    previousFocus = null;
    if (focus !== null && focus.isConnected) {
      focus.focus();
    }
  }

  function close(): void {
    revokeObjectUrls();
    closeSheet();
    view = null;
    filesView = null;
    progressLine = null;
    pending = null;
    pendingFiles = null;
    busy = false;
  }

  function choose(value: string): void {
    const resolve = pending;
    if (resolve === null) {
      return;
    }
    pending = null;
    resolve(value);
  }

  function settleFiles(answer: FilesDialogAnswer): void {
    const resolve = pendingFiles;
    pendingFiles = null;
    filesView = null;
    closeViewer(false);
    revokeObjectUrls();
    if (resolve !== null) {
      resolve(answer);
    }
  }

  function focusInside(): void {
    if (sheet === null) {
      return;
    }
    const button = sheet.querySelector<HTMLButtonElement>(
      ".lbds-dialog-actions button:not(:disabled)",
    );
    (button ?? titleElement)?.focus();
  }

  function draw(): void {
    if (sheet === null || view === null) {
      return;
    }
    const doc = sheet.ownerDocument;
    ensureStyles(doc);
    sheet.classList.remove("lbds-sheet-files");

    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-dialog";

    const title = doc.createElement("h3");
    title.id = titleId;
    title.className = "lbds-dialog-title";
    title.tabIndex = -1;
    title.textContent = view.title;
    titleElement = title;
    wrapper.append(title);

    for (const block of view.blocks) {
      wrapper.append(blockElement(doc, block));
    }

    progressLine = null;
    if (view.progress !== null) {
      const progress = doc.createElement("p");
      progress.className = "lbds-dialog-progress";
      progress.textContent = view.progress;
      wrapper.append(progress);
      progressLine = progress;
    }

    if (view.buttons.length > 0) {
      const actions = doc.createElement("div");
      actions.className = "lbds-dialog-actions";
      let primaryUsed = false;
      for (const config of view.buttons) {
        const button = doc.createElement("button");
        button.type = "button";
        button.className = "ms-btn";
        if (!config.secondary && !primaryUsed) {
          button.classList.add("primary");
          primaryUsed = true;
        }
        button.textContent = config.label;
        button.disabled = view.disabled;
        button.addEventListener("click", () => {
          choose(config.value);
        });
        actions.append(button);
      }
      wrapper.append(actions);
    }

    sheet.replaceChildren(wrapper);
    focusInside();
  }

  function fillDiff(
    doc: Document,
    container: HTMLElement,
    file: FileChoice,
    previews: Map<string, PreviewImages>,
  ): void {
    if (file.binary) {
      const preview = isPngPath(file.path)
        ? previews.get(file.path) ?? previewBytes(file)
        : null;
      const urls =
        preview === null
          ? null
          : {
              current: createObjectUrl(doc, preview.current),
              incoming: createObjectUrl(doc, preview.incoming),
            };
      if (urls !== null && urls.current !== null && urls.incoming !== null) {
        const slides = [
          { src: urls.current, label: tr("Current") },
          { src: urls.incoming, label: tr("New") },
        ];
        appendPngPreview(doc, container, slides);
        return;
      }
      const note = doc.createElement("p");
      note.className = "lbds-file-diff-note";
      note.textContent = tr("Binary file: the difference cannot be shown");
      container.append(note);
      return;
    }
    const diff = file.diff;
    if (diff === null) {
      const note = doc.createElement("p");
      note.className = "lbds-file-diff-note";
      note.textContent = tr(
        "The file is too large: the difference cannot be shown.",
      );
      container.append(note);
      return;
    }
    const rendered = renderDiffLines(doc, diff);
    const toolbar = doc.createElement("div");
    toolbar.className = "lbds-file-diff-toolbar";
    const fullscreen = doc.createElement("button");
    fullscreen.type = "button";
    fullscreen.className = "ms-btn lbds-file-diff-fullscreen";
    fullscreen.textContent = tr("Full screen");
    fullscreen.addEventListener("click", () => {
      openDiffViewer(file, diff, fullscreen);
    });
    toolbar.append(fullscreen);
    const scroll = doc.createElement("div");
    scroll.className = "lbds-file-diff-scroll";
    scroll.append(rendered.element);
    container.append(toolbar, scroll);
  }

  function drawFiles(): void {
    if (sheet === null || filesView === null) {
      return;
    }
    const doc = sheet.ownerDocument;
    ensureStyles(doc);
    sheet.classList.add("lbds-sheet-files");

    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-dialog";

    const title = doc.createElement("h3");
    title.id = titleId;
    title.className = "lbds-dialog-title";
    title.tabIndex = -1;
    title.textContent = filesView.title;
    titleElement = title;
    wrapper.append(title);

    const body = doc.createElement("div");
    body.className = "lbds-file-body";
    for (const block of filesView.blocks) {
      body.append(blockElement(doc, block));
    }

    const toolbar = doc.createElement("div");
    toolbar.className = "lbds-file-toolbar";
    const toggleAll = doc.createElement("button");
    toggleAll.type = "button";
    toggleAll.className = "ms-btn lbds-file-toggle-all";
    toolbar.append(toggleAll);
    body.append(toolbar);

    const fileList = doc.createElement("ul");
    fileList.className = "lbds-file-choice-list";
    const entries: Array<{ file: FileChoice; input: HTMLInputElement }> = [];

    for (const file of filesView.files) {
      const item = doc.createElement("li");
      item.className = "lbds-file-choice";

      const label = doc.createElement("label");
      label.className = "lbds-file-choice-label";
      const input = doc.createElement("input");
      input.type = "checkbox";
      input.className = "lbds-file-check";
      input.checked = file.checked;
      const name = doc.createElement("span");
      name.className = "lbds-file-choice-name";
      name.textContent = file.path;
      const reason = doc.createElement("span");
      reason.className = "lbds-file-choice-reason";
      reason.textContent = file.reason;
      label.append(input, name, reason);
      item.append(label);

      const meta = doc.createElement("div");
      meta.className = "lbds-file-choice-meta";
      if (file.added !== null && file.removed !== null) {
        const summary = doc.createElement("span");
        summary.className = "lbds-file-diff-summary";
        summary.textContent = tr("+{added} −{removed}", {
          added: file.added,
          removed: file.removed,
        });
        meta.append(summary);
      }
      const toggle = doc.createElement("button");
      toggle.type = "button";
      toggle.className = "ms-btn lbds-file-diff-toggle";
      toggle.textContent = tr("View changes");
      toggle.setAttribute("aria-expanded", "false");

      const diff = doc.createElement("div");
      diff.className = "lbds-file-diff";
      diff.hidden = true;
      fileDiffSequence += 1;
      diff.id = `lbds-file-diff-${fileDiffSequence}`;
      toggle.setAttribute("aria-controls", diff.id);
      let filled = false;
      toggle.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        if (!filled) {
          fillDiff(doc, diff, file, filesView?.previews ?? new Map());
          filled = true;
        }
        toggle.setAttribute("aria-expanded", expanded ? "false" : "true");
        diff.hidden = expanded;
      });
      meta.append(toggle);
      item.append(meta, diff);
      fileList.append(item);
      entries.push({ file, input });
    }
    body.append(fileList);
    wrapper.append(body);

    progressLine = null;

    const actions = doc.createElement("div");
    actions.className = "lbds-dialog-actions";
    const applyButton = doc.createElement("button");
    applyButton.type = "button";
    applyButton.className = "ms-btn primary lbds-file-apply";
    const keepButton = doc.createElement("button");
    keepButton.type = "button";
    keepButton.className = "ms-btn lbds-file-keep";
    keepButton.textContent = tr("Keep all");
    const cancelButton = doc.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "ms-btn lbds-file-cancel";
    cancelButton.textContent = tr("Cancel");
    actions.append(applyButton, keepButton, cancelButton);
    wrapper.append(actions);

    function updateState(): void {
      const selected = entries.filter((entry) => entry.input.checked).length;
      applyButton.textContent = tr("Replace selected ({count})", {
        count: selected,
      });
      applyButton.disabled = selected === 0;
      const allChecked =
        entries.length > 0 && entries.every((entry) => entry.input.checked);
      toggleAll.textContent = allChecked ? tr("Unmark all") : tr("Mark all");
    }

    for (const entry of entries) {
      entry.input.addEventListener("change", updateState);
    }
    toggleAll.addEventListener("click", () => {
      const allChecked =
        entries.length > 0 && entries.every((entry) => entry.input.checked);
      for (const entry of entries) {
        entry.input.checked = !allChecked;
      }
      updateState();
    });
    applyButton.addEventListener("click", () => {
      settleFiles({
        action: "apply",
        overwrite: entries
          .filter((entry) => entry.input.checked)
          .map((entry) => entry.file.path),
      });
    });
    keepButton.addEventListener("click", () => {
      settleFiles({ action: "apply", overwrite: [] });
    });
    cancelButton.addEventListener("click", () => {
      settleFiles({ action: "cancel" });
    });
    updateState();

    sheet.replaceChildren(wrapper);
    (entries[0]?.input ?? applyButton).focus();
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Escape") {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    requestClose();
  }

  function openSheet(): void {
    if (sheet !== null) {
      return;
    }
    const doc = host.ownerDocument;
    ensureStyles(doc);

    sheetSequence += 1;
    titleId = `lbds-sheet-title-${sheetSequence}`;

    const active = doc.activeElement;
    previousFocus =
      active !== null && active.nodeType === 1
        ? (active as HTMLElement)
        : null;

    inertElements = [];
    for (const child of Array.from(host.children)) {
      const element = child as HTMLElement;
      if (!element.hasAttribute("inert")) {
        element.setAttribute("inert", "");
        inertElements.push(element);
      }
    }

    const layer = doc.createElement("div");
    layer.className = "lbds-sheet";
    if (filesView !== null) {
      layer.classList.add("lbds-sheet-files");
    }
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", titleId);
    layer.addEventListener("keydown", handleKeyDown);
    host.append(layer);
    sheet = layer;
  }

  function requestClose(): boolean {
    if (sheet === null) {
      return true;
    }
    if (busy) {
      return false;
    }
    if (pendingFiles !== null) {
      settleFiles({ action: "cancel" });
    } else if (pending !== null) {
      choose("cancel");
    }
    closeSheet();
    return false;
  }

  return {
    ask(dialog): Promise<string> {
      busy = false;
      filesView = null;
      revokeObjectUrls();
      view = {
        title: dialog.title,
        blocks: dialog.blocks,
        progress: null,
        buttons: dialog.buttons,
        disabled: false,
      };
      const answer = new Promise<string>((resolve) => {
        pending = resolve;
      });
      openSheet();
      draw();
      return answer;
    },

    async askFiles(dialog): Promise<FilesDialogAnswer> {
      busy = false;
      view = null;
      revokeObjectUrls();
      const previews = new Map<string, PreviewImages>();
      if (options.loadPreview !== undefined) {
        for (const file of dialog.files) {
          if (!isPngPath(file.path)) {
            continue;
          }
          try {
            const preview = await options.loadPreview(file.path);
            if (preview !== null) {
              previews.set(file.path, preview);
            }
          } catch {
            // Without the images the conflict still shows the binary message.
          }
        }
      }
      filesView = {
        title: dialog.title,
        blocks: dialog.blocks,
        files: dialog.files,
        previews,
      };
      const answer = new Promise<FilesDialogAnswer>((resolve) => {
        pendingFiles = resolve;
      });
      openSheet();
      drawFiles();
      return answer;
    },

    busy(title: string, progress: string, buttons: DialogButton[]): void {
      busy = true;
      filesView = null;
      revokeObjectUrls();
      view = {
        title,
        blocks: [],
        progress,
        buttons,
        disabled: true,
      };
      openSheet();
      draw();
    },

    progress(message: string): void {
      if (view === null) {
        return;
      }
      view.progress = message;
      if (progressLine !== null) {
        progressLine.textContent = message;
      } else {
        draw();
      }
    },

    close,
    requestClose,
    isOpen,
  };
}
