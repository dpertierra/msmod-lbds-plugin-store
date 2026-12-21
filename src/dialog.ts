import type {
  ActionUi,
  DialogBlock,
  DialogButton,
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

function visibleDiffLines(
  diff: NonNullable<FileChoice["diff"]>,
  context = 3,
): NonNullable<FileChoice["diff"]> {
  const keep = new Set<number>();
  for (let index = 0; index < diff.length; index++) {
    const line = diff[index];
    if (line === undefined || line.op === "same") {
      continue;
    }
    const from = Math.max(0, index - context);
    const to = Math.min(diff.length - 1, index + context);
    for (let inner = from; inner <= to; inner++) {
      keep.add(inner);
    }
  }
  const visible: NonNullable<FileChoice["diff"]> = [];
  for (const index of [...keep].sort((a, b) => a - b)) {
    const line = diff[index];
    if (line !== undefined) {
      visible.push(line);
    }
  }
  return visible;
}

/** Bytes the UI may attach to a FileChoice to preview PNG conflicts. */
type PreviewChoice = FileChoice & {
  current?: Uint8Array;
  incoming?: Uint8Array;
};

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

  function closeSheet(): void {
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
        const images = doc.createElement("div");
        images.className = "lbds-file-preview";
        const entries: Array<[string, string]> = [
          [tr("Current"), urls.current],
          [tr("New"), urls.incoming],
        ];
        for (const [caption, url] of entries) {
          const figure = doc.createElement("figure");
          figure.className = "lbds-file-preview-item";
          const image = doc.createElement("img");
          image.className = "lbds-file-preview-image";
          image.alt = caption;
          image.src = url;
          const label = doc.createElement("figcaption");
          label.textContent = caption;
          figure.append(image, label);
          images.append(figure);
        }
        container.append(images);
        return;
      }
      const note = doc.createElement("p");
      note.className = "lbds-file-diff-note";
      note.textContent = tr("Binary file: the difference cannot be shown");
      container.append(note);
      return;
    }
    if (file.diff === null) {
      const note = doc.createElement("p");
      note.className = "lbds-file-diff-note";
      note.textContent = tr(
        "The file is too large: the difference cannot be shown.",
      );
      container.append(note);
      return;
    }
    for (const line of visibleDiffLines(file.diff)) {
      const row = doc.createElement("p");
      const kind = line.op === "add" ? "add" : line.op === "del" ? "del" : "same";
      row.className = `lbds-file-diff-line lbds-file-diff-${kind}`;
      row.textContent = line.text;
      container.append(row);
    }
  }

  function drawFiles(): void {
    if (sheet === null || filesView === null) {
      return;
    }
    const doc = sheet.ownerDocument;
    ensureStyles(doc);

    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-dialog";

    const title = doc.createElement("h3");
    title.id = titleId;
    title.className = "lbds-dialog-title";
    title.tabIndex = -1;
    title.textContent = filesView.title;
    titleElement = title;
    wrapper.append(title);

    for (const block of filesView.blocks) {
      wrapper.append(blockElement(doc, block));
    }

    const toolbar = doc.createElement("div");
    toolbar.className = "lbds-file-toolbar";
    const toggleAll = doc.createElement("button");
    toggleAll.type = "button";
    toggleAll.className = "ms-btn lbds-file-toggle-all";
    toolbar.append(toggleAll);
    wrapper.append(toolbar);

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
    wrapper.append(fileList);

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
