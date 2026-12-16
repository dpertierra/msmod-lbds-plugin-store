type TextControl = HTMLInputElement | HTMLTextAreaElement;

interface Snapshot {
  value: string;
  start: number | null;
  end: number | null;
}

interface ControlHistory {
  entries: Snapshot[];
  index: number;
}

const MAX_HISTORY = 100;
const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "url",
  "email",
  "tel",
  "password",
]);

function textControlOf(target: EventTarget | null): TextControl | null {
  if (!(target instanceof HTMLElement)) {
    return null;
  }
  if (target instanceof HTMLTextAreaElement) {
    return target;
  }
  if (target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)) {
    return target;
  }
  return null;
}

function snapshot(control: TextControl): Snapshot {
  return {
    value: control.value,
    start: control.selectionStart,
    end: control.selectionEnd,
  };
}

/**
 * Small undo/redo history for the mod's text fields. Maker Studio maps Ctrl+Z
 * to its own map undo and the webview's native undo is Cmd+Z on macOS, so
 * Ctrl+Z inside inputs did nothing. This handles both Ctrl/Cmd+Z and redo.
 */
export function installTextUndo(root: HTMLElement): () => void {
  const histories = new WeakMap<TextControl, ControlHistory>();
  const restoring = new WeakSet<TextControl>();

  function historyFor(control: TextControl): ControlHistory {
    let history = histories.get(control);
    if (history === undefined) {
      history = { entries: [snapshot(control)], index: 0 };
      histories.set(control, history);
    }
    return history;
  }

  function resetHistory(control: TextControl): ControlHistory {
    const history: ControlHistory = {
      entries: [snapshot(control)],
      index: 0,
    };
    histories.set(control, history);
    return history;
  }

  function restore(control: TextControl, entry: Snapshot): void {
    restoring.add(control);
    control.value = entry.value;
    if (entry.start !== null && entry.end !== null) {
      const length = control.value.length;
      const start = Math.min(entry.start, length);
      const end = Math.min(entry.end, length);
      try {
        control.setSelectionRange(start, end);
      } catch {
        // Some input types do not support selection ranges.
      }
    }
    control.dispatchEvent(new Event("input", { bubbles: true }));
    restoring.delete(control);
  }

  const onFocusIn = (event: FocusEvent): void => {
    const control = textControlOf(event.target);
    if (control === null) {
      return;
    }
    const history = histories.get(control);
    if (history === undefined || history.entries[history.index]?.value !== control.value) {
      resetHistory(control);
    }
  };

  const onInput = (event: Event): void => {
    const control = textControlOf(event.target);
    if (control === null || restoring.has(control)) {
      return;
    }
    const history = historyFor(control);
    const current = history.entries[history.index];
    if (current !== undefined && current.value === control.value) {
      return;
    }
    history.entries = history.entries.slice(0, history.index + 1);
    history.entries.push(snapshot(control));
    if (history.entries.length > MAX_HISTORY) {
      history.entries.shift();
    }
    history.index = history.entries.length - 1;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.isComposing) {
      return;
    }
    const control = textControlOf(event.target);
    if (control === null) {
      return;
    }
    const mod = event.ctrlKey || event.metaKey;
    if (!mod || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    const undo = key === "z" && !event.shiftKey;
    const redo = (key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey);
    if (!undo && !redo) {
      return;
    }
    const history = historyFor(control);
    if (undo && history.index > 0) {
      history.index -= 1;
      restore(control, history.entries[history.index] as Snapshot);
    } else if (redo && history.index < history.entries.length - 1) {
      history.index += 1;
      restore(control, history.entries[history.index] as Snapshot);
    }
    event.preventDefault();
    event.stopPropagation();
  };

  root.addEventListener("focusin", onFocusIn);
  root.addEventListener("input", onInput);
  root.addEventListener("keydown", onKeyDown, true);

  return () => {
    root.removeEventListener("focusin", onFocusIn);
    root.removeEventListener("input", onInput);
    root.removeEventListener("keydown", onKeyDown, true);
  };
}
