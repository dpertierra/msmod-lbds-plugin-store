import type {
  ActionUi,
  DialogBlock,
  DialogButton,
} from "@la-base-de-sky/catalog-core";

import { ensureStyles } from "./styles.js";
import type { UiCtx } from "./vendor/mod-api.js";

const DIALOG_TITLE = "Tienda LBDS";

interface DialogView {
  title: string;
  blocks: DialogBlock[];
  progress: string | null;
  buttons: DialogButton[];
  disabled: boolean;
}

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
 * `ActionUi` over one custom dialog, reused across a whole store action.
 * The title of the dialog stays fixed; each step's title goes in the body.
 */
export function createDialogUi(ctx: { ui: UiCtx }): ActionUi {
  let handle: { close: () => void } | null = null;
  let body: HTMLElement | null = null;
  let view: DialogView | null = null;
  let progressLine: HTMLElement | null = null;
  let pending: ((value: string) => void) | null = null;
  let busy = false;

  function close(): void {
    const current = handle;
    handle = null;
    body = null;
    view = null;
    progressLine = null;
    pending = null;
    busy = false;
    current?.close();
  }

  function choose(value: string): void {
    const resolve = pending;
    if (resolve === null) {
      return;
    }
    pending = null;
    resolve(value);
  }

  function draw(): void {
    if (body === null || view === null) {
      return;
    }
    const doc = body.ownerDocument;
    ensureStyles(doc);

    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-dialog";

    const title = doc.createElement("h3");
    title.className = "lbds-dialog-title";
    title.textContent = view.title;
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

    body.replaceChildren(wrapper);
  }

  function ensureOpen(): void {
    if (handle !== null) {
      return;
    }
    handle = ctx.ui.showCustomDialog({
      title: DIALOG_TITLE,
      width: "520px",
      render(target: HTMLElement) {
        body = target;
        draw();
      },
      onCloseRequest() {
        if (busy) {
          return;
        }
        if (pending !== null) {
          choose("cancel");
        }
        close();
      },
    });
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
      ensureOpen();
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
      ensureOpen();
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
  };
}
