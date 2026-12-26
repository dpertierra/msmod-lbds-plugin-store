import { AI_PARTS } from "@la-base-de-sky/catalog-schema";
import type { AiPart } from "@la-base-de-sky/catalog-schema";

import { aiPartLabel, orderAiParts, type AiSelection } from "./ai.js";
import { tr } from "./i18n.js";

export interface AiFieldOptions {
  idPrefix: string;
  selection: AiSelection;
  error?: string | null;
  onChange(selection: AiSelection): void;
}

/**
 * Builds the AI declaration control used by the submit and edit forms.
 * The caller keeps the selection state and passes it back on every render.
 */
export function createAiFieldElement(
  doc: Document,
  options: AiFieldOptions,
): HTMLElement {
  const wrapper = doc.createElement("div");
  wrapper.className = "ms-field ms-ai-field";
  wrapper.dataset["aiField"] = "";

  const label = doc.createElement("label");
  label.className = "ms-checkbox";
  const declaredInput = doc.createElement("input");
  declaredInput.type = "checkbox";
  declaredInput.id = `${options.idPrefix}-ai`;
  declaredInput.checked = options.selection.declared;
  declaredInput.dataset["aiDeclared"] = "";
  declaredInput.setAttribute(
    "aria-describedby",
    `${options.idPrefix}-ai-error`,
  );
  const declaredText = doc.createElement("span");
  declaredText.textContent = tr("Some of this resource was made with AI");
  label.append(declaredInput, declaredText);
  wrapper.append(label);

  const fieldset = doc.createElement("fieldset");
  fieldset.className = "ms-ai-parts";
  fieldset.hidden = !options.selection.declared;
  fieldset.dataset["aiParts"] = "";
  const legend = doc.createElement("legend");
  legend.textContent = tr("Which parts?");
  fieldset.append(legend);

  const partInputs: HTMLInputElement[] = [];
  for (const part of AI_PARTS) {
    const partLabel = doc.createElement("label");
    partLabel.className = "ms-checkbox";
    const input = doc.createElement("input");
    input.type = "checkbox";
    input.id = `${options.idPrefix}-ai-${part}`;
    input.value = part;
    input.checked = options.selection.parts.includes(part);
    input.dataset["aiPart"] = "";
    const text = doc.createElement("span");
    text.textContent = aiPartLabel(part);
    partLabel.append(input, text);
    fieldset.append(partLabel);
    partInputs.push(input);
  }
  wrapper.append(fieldset);

  const error = doc.createElement("p");
  error.className = "ms-error";
  error.id = `${options.idPrefix}-ai-error`;
  error.dataset["errorFor"] = "ai";
  error.hidden = options.error === undefined || options.error === null || options.error === "";
  error.textContent = options.error ?? "";
  wrapper.append(error);

  const emit = (): void => {
    fieldset.hidden = !declaredInput.checked;
    const parts = partInputs
      .filter((input) => input.checked)
      .map((input) => input.value)
      .filter((value): value is AiPart =>
        (AI_PARTS as readonly string[]).includes(value),
      );
    options.onChange({
      declared: declaredInput.checked,
      parts: declaredInput.checked ? orderAiParts(parts) : [],
    });
  };

  declaredInput.addEventListener("change", emit);
  for (const input of partInputs) {
    input.addEventListener("change", emit);
  }

  return wrapper;
}
