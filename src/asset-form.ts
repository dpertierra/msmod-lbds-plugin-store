import { parseCredits, parseTags } from "@la-base-de-sky/catalog-core";
import {
  checkAssetFile,
  detectAssetFormat,
  validateAssetEditable,
  type AiPart,
  type Asset,
  type AssetKind,
} from "@la-base-de-sky/catalog-schema";

import {
  aiFieldError,
  orderAiParts,
  toAiParts,
} from "./ai.js";

export const IMAGE_DEST_SUGGESTIONS: readonly string[] = [
  "Graphics/Tilesets",
  "Graphics/Characters",
  "Graphics/Battlers",
  "Graphics/Icons",
  "Graphics/Pictures",
  "Graphics/Animations",
  "Graphics/Titles1",
  "Graphics/Titles2",
  "Graphics/UI",
];

export const AUDIO_DEST_SUGGESTIONS: readonly string[] = [
  "Audio/BGM",
  "Audio/BGS",
  "Audio/ME",
  "Audio/SE",
];

export const STALE_ASSET_MESSAGE =
  "El archivo cambió mientras lo editabas. Recarga la lista.";

export function defaultAssetDest(kind: AssetKind | ""): string {
  if (kind === "image") {
    return "Graphics";
  }
  if (kind === "audio") {
    return "Audio";
  }
  return "";
}

export function destSuggestions(kind: AssetKind | ""): string[] {
  if (kind === "image") {
    return [...IMAGE_DEST_SUGGESTIONS];
  }
  if (kind === "audio") {
    return [...AUDIO_DEST_SUGGESTIONS];
  }
  return [...IMAGE_DEST_SUGGESTIONS, ...AUDIO_DEST_SUGGESTIONS];
}

export function allDestSuggestions(): string[] {
  return destSuggestions("");
}

export function assetTagSuggestions(
  assets: readonly Pick<Asset, "tags">[],
  limit = 12,
): string[] {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    for (const tag of asset.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .slice(0, limit)
    .map(([tag]) => tag);
}

export function parseAssetTags(text: string): string[] {
  return parseTags(text);
}

export function parseAssetCredits(text: string): string[] {
  return parseCredits(text);
}

export interface AssetFormInput {
  kind: AssetKind | "";
  name: string;
  description: string;
  tags: string;
  credits: string;
  license: string;
  ai?: AiPart[];
  aiDeclared?: boolean;
  dest: string;
  filename: string;
}

export function assetToFormInput(
  asset: Pick<
    Asset,
    | "kind"
    | "name"
    | "description"
    | "tags"
    | "credits"
    | "license"
    | "dest"
    | "filename"
  > & { ai?: readonly AiPart[] },
): AssetFormInput {
  const ai = toAiParts(asset.ai);
  return {
    kind: asset.kind,
    name: asset.name,
    description: asset.description,
    tags: asset.tags.join(", "),
    credits: asset.credits.join("\n"),
    license: asset.license,
    ai,
    aiDeclared: ai.length > 0,
    dest: asset.dest,
    filename: asset.filename,
  };
}

export function buildAssetEditable(input: AssetFormInput): {
  kind: AssetKind | "";
  name: string;
  description: string;
  tags: string[];
  credits: string[];
  license: string;
  ai?: AiPart[];
  dest: string;
  filename: string;
} {
  const editable: {
    kind: AssetKind | "";
    name: string;
    description: string;
    tags: string[];
    credits: string[];
    license: string;
    ai?: AiPart[];
    dest: string;
    filename: string;
  } = {
    kind: input.kind,
    name: input.name.trim(),
    description: input.description.trim(),
    tags: parseAssetTags(input.tags),
    credits: parseAssetCredits(input.credits),
    license: input.license.trim(),
    dest: input.dest.trim(),
    filename: input.filename.trim(),
  };
  const ai =
    input.aiDeclared === false ? [] : orderAiParts(input.ai ?? []);
  if (ai.length > 0) {
    editable.ai = ai;
  }
  return editable;
}

export function assetFormCatalog(input: AssetFormInput): Record<string, unknown> {
  return { ...buildAssetEditable(input) };
}

const FIELD_ERROR_PATTERN = /^([a-z_]+)(?:\[\d+\])?: ([\s\S]*)$/;

function mapEditableErrors(
  messages: readonly string[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const message of messages) {
    const match = FIELD_ERROR_PATTERN.exec(message);
    if (match === null) {
      if (errors["catalog"] === undefined) {
        errors["catalog"] = message;
      }
      continue;
    }
    const field = match[1] ?? "catalog";
    if (errors[field] === undefined) {
      errors[field] = match[2] ?? "";
    }
  }
  return errors;
}

export function filenameExtension(filename: string): string | null {
  const match = /\.([A-Za-z0-9]+)$/.exec(filename.trim());
  return match === null ? null : (match[1] ?? "").toLowerCase();
}

function normalizeExtension(extension: string): string {
  return extension === "jpeg" ? "jpg" : extension;
}

export function filenameExtensionError(
  filename: string,
  currentFilename: string,
): string | null {
  const current = filenameExtension(currentFilename);
  const next = filenameExtension(filename);
  if (current === null) {
    return null;
  }
  if (
    next === null ||
    normalizeExtension(next) !== normalizeExtension(current)
  ) {
    return `El nombre tiene que conservar la extensión actual (.${current}).`;
  }
  return null;
}

export function validateAssetForm(
  input: AssetFormInput,
  options: { currentFilename?: string } = {},
): Record<string, string> {
  const result = validateAssetEditable(buildAssetEditable(input));
  const errors = result.ok ? {} : mapEditableErrors(result.errors);
  if (input.aiDeclared === true) {
    const aiError = aiFieldError({
      declared: true,
      parts: orderAiParts(input.ai ?? []),
    });
    if (aiError !== null) {
      errors["ai"] = aiError;
    }
  }
  if (
    errors["filename"] === undefined &&
    options.currentFilename !== undefined
  ) {
    const extensionError = filenameExtensionError(
      input.filename,
      options.currentFilename,
    );
    if (extensionError !== null) {
      errors["filename"] = extensionError;
    }
  }
  return errors;
}

export type AssetUploadCheck =
  | { ok: true; kind: AssetKind; ext: string }
  | {
      ok: false;
      error: string;
      field: "file" | "filename";
      kind: AssetKind | null;
    };

export function checkAssetUpload(
  bytes: Uint8Array,
  filename: string,
  options: { expectedKind?: AssetKind } = {},
): AssetUploadCheck {
  const detected = detectAssetFormat(bytes);
  const result = checkAssetFile(bytes, filename);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      field: result.error.includes("extensión") ? "filename" : "file",
      kind: detected?.kind ?? null,
    };
  }
  if (
    options.expectedKind !== undefined &&
    result.kind !== options.expectedKind
  ) {
    return {
      ok: false,
      error: `El archivo tiene que ser del tipo actual (${options.expectedKind}).`,
      field: "file",
      kind: result.kind,
    };
  }
  return { ok: true, kind: result.kind, ext: result.ext };
}

export function assetNewFormData(
  catalog: Record<string, unknown>,
  file: File,
): FormData {
  const data = new FormData();
  data.set("catalog", JSON.stringify(catalog));
  data.set("file", file);
  return data;
}

export function assetEditFormData(
  catalog: Record<string, unknown>,
): FormData {
  const data = new FormData();
  data.set("catalog", JSON.stringify(catalog));
  return data;
}

export function assetFileFormData(
  file: File,
  baseRev: number,
): FormData {
  const data = new FormData();
  data.set("file", file);
  data.set("base_rev", String(baseRev));
  return data;
}

export function assetRetireFormData(reason: string): FormData {
  const data = new FormData();
  data.set("reason", reason.trim());
  return data;
}

export function assetServiceErrorMessage(result: {
  status: number;
  error: string;
}): string {
  return result.status === 409 ? STALE_ASSET_MESSAGE : result.error;
}
