import { AI_PARTS } from "@la-base-de-sky/catalog-schema";
import type { AiPart } from "@la-base-de-sky/catalog-schema";

import { tr } from "./i18n.js";

export interface AiSelection {
  declared: boolean;
  parts: AiPart[];
}

export function isAiPart(value: unknown): value is AiPart {
  return (
    typeof value === "string" &&
    (AI_PARTS as readonly string[]).includes(value)
  );
}

export function orderAiParts(parts: Iterable<AiPart>): AiPart[] {
  const selected = new Set(parts);
  return AI_PARTS.filter((part) => selected.has(part));
}

export function parseAiParts(value: string | null | undefined): AiPart[] {
  if (value === null || value === undefined || value.trim() === "") {
    return [];
  }
  return orderAiParts(
    value
      .split(",")
      .map((part) => part.trim())
      .filter(isAiPart),
  );
}

export function serializeAiParts(parts: readonly AiPart[]): string {
  return orderAiParts(parts).join(",");
}

export function toAiParts(value: unknown): AiPart[] {
  if (typeof value === "string") {
    return parseAiParts(value);
  }
  if (!Array.isArray(value)) {
    return [];
  }
  return orderAiParts(value.filter(isAiPart));
}

export function aiPartLabel(part: AiPart): string {
  switch (part) {
    case "code":
      return tr("Code");
    case "graphics":
      return tr("Graphics");
    case "audio":
      return tr("Audio");
    case "text":
      return tr("Text");
  }
}

export function aiPartLabels(
  parts: readonly AiPart[] | null | undefined,
): string[] {
  if (parts === null || parts === undefined || parts.length === 0) {
    return [];
  }
  return orderAiParts(parts).map((part) =>
    aiPartLabel(part).toLocaleLowerCase("es"),
  );
}

export function aiSummary(
  parts: readonly AiPart[] | null | undefined,
): string | null {
  const labels = aiPartLabels(parts);
  return labels.length === 0 ? null : labels.join(", ");
}

export function aiBadgeLabel(): string {
  return tr("Made with AI");
}

export function aiNote(
  parts: readonly AiPart[] | null | undefined,
): string | null {
  const summary = aiSummary(parts);
  return summary === null ? null : `${aiBadgeLabel()}: ${summary}.`;
}

export function hasAi(record: { ai?: readonly AiPart[] | null }): boolean {
  return (record.ai?.length ?? 0) > 0;
}

export function aiFieldError(selection: AiSelection): string | null {
  return selection.declared && orderAiParts(selection.parts).length === 0
    ? tr("Mark which parts were made with AI.")
    : null;
}

export function aiSelectionDraft(selection: AiSelection): string | undefined {
  return selection.declared
    ? serializeAiParts(selection.parts)
    : undefined;
}

export function restoreAiSelection(
  raw: string | null | undefined,
): AiSelection {
  if (raw === undefined) {
    return { declared: false, parts: [] };
  }
  return { declared: true, parts: parseAiParts(raw) };
}

export function selectedAiParts(
  selection: AiSelection,
): AiPart[] {
  return selection.declared ? orderAiParts(selection.parts) : [];
}
