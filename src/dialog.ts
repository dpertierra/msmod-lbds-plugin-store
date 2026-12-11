import type {
  ActionUi,
  DialogBlock,
  DialogButton,
} from "@la-base-de-sky/catalog-core";

import { ensureStyles } from "./styles.js";

interface DialogView {
  title: string;
  blocks: DialogBlock[];
  progress: string | null;
  buttons: DialogButton[];
  disabled: boolean;
}

export interface SheetUi extends ActionUi {
  /** Called by the store dialog's onCloseRequest. Returns false if the dialog must stay open. */
  requestClose(): boolean;
  isOpen(): boolean;
}

let sheetSequence = 0;

function blockElement(doc: Document, block: DialogBlock): HTMLElement {
  if (block.kind === "text") {
    const paragraph = doc.createElement("p");
    paragraph.textContent = block.text;
    return paragraph;
  }
  const list = doc.createElement("ul");
  for (const item of block.items) {
    const entry = doc.createElement("li");
    entry.textContent = item;
    list.append(entry);
  }
  return list;
}

/**
 * Draws the steps of a store action over `host`, inside a layer that covers
 * it. There is only one custom-dialog slot in the editor, so the steps share
 * the store dialog instead of opening dialogs of their own.
 */
export function createSheetUi(host: HTMLElement): SheetUi {
  let sheet: HTMLDivElement | null = null;
  let titleElement: HTMLHeadingElement | null = null;
  let view: DialogView | null = null;
  let progressLine: HTMLElement | null = null;
  let pending: ((value: string) => void) | null = null;
  let busy = false;
  let inertElements: HTMLElement[] = [];
  let previousFocus: HTMLElement | null = null;
  let titleId = "";

  function isOpen(): boolean {
    return sheet !== null;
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
    closeSheet();
    view = null;
    progressLine = null;
    pending = null;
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
    if (pending !== null) {
      choose("cancel");
    }
    closeSheet();
    return false;
  }

  return {
    ask(dialog): Promise<string> {
      busy = false;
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

    busy(title: string, progress: string, buttons: DialogButton[]): void {
      busy = true;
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
