import type { SubmissionType } from "./ficha-payload.js";

export const SUBMIT_DRAFT_KEY = "lbds-submit-draft";

export interface SubmitDraftFields {
  name: string;
  description: string;
  tags: string;
  credits: string;
  license: string;
  website: string;
  url: string;
  instructions: string;
  ai?: string;
}

export interface SubmitDraft {
  version: 1;
  savedAt: string;
  type: SubmissionType;
  mediaVersion: string;
  fields: SubmitDraftFields;
}

const TYPES: ReadonlySet<string> = new Set([
  "plugin",
  "graphics",
  "audio",
  "external",
]);

const FIELD_KEYS: ReadonlyArray<Exclude<keyof SubmitDraftFields, "ai">> = [
  "name",
  "description",
  "tags",
  "credits",
  "license",
  "website",
  "url",
  "instructions",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDraftType(value: unknown): value is SubmissionType {
  return typeof value === "string" && TYPES.has(value);
}

/** Validates a stored draft, returning null for anything malformed. */
export function parseSubmitDraft(value: unknown): SubmitDraft | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value["version"] !== 1) {
    return null;
  }
  const savedAt = value["savedAt"];
  if (typeof savedAt !== "string") {
    return null;
  }
  const type = value["type"];
  if (!isDraftType(type)) {
    return null;
  }
  const mediaVersion = value["mediaVersion"];
  if (typeof mediaVersion !== "string") {
    return null;
  }
  const rawFields = value["fields"];
  if (!isRecord(rawFields)) {
    return null;
  }
  const fields: SubmitDraftFields = {
    name: "",
    description: "",
    tags: "",
    credits: "",
    license: "",
    website: "",
    url: "",
    instructions: "",
  };
  for (const key of FIELD_KEYS) {
    const fieldValue = rawFields[key];
    if (typeof fieldValue !== "string") {
      return null;
    }
    fields[key] = fieldValue;
  }
  const ai = rawFields["ai"];
  if (ai !== undefined) {
    if (typeof ai !== "string") {
      return null;
    }
    fields.ai = ai;
  }
  return { version: 1, savedAt, type, mediaVersion, fields };
}

/** Whether a draft has no meaningful content and should not be stored. */
export function isSubmitDraftEmpty(
  draft: Pick<SubmitDraft, "type" | "mediaVersion" | "fields">,
): boolean {
  if (draft.type !== "plugin" || draft.mediaVersion !== "1.0") {
    return false;
  }
  for (const key of FIELD_KEYS) {
    if (draft.fields[key].trim() !== "") {
      return false;
    }
  }
  if (draft.fields.ai !== undefined) {
    return false;
  }
  return true;
}

export const ASSET_DRAFT_KEY = "lbds-asset-draft";

export type AssetDraftKind = "" | "image" | "audio";

const ASSET_DRAFT_KINDS: readonly AssetDraftKind[] = ["", "image", "audio"];

export interface AssetDraftFields {
  name: string;
  description: string;
  tags: string;
  credits: string;
  license: string;
  dest: string;
  filename: string;
  ai?: string;
}

export interface AssetDraft {
  version: 1;
  savedAt: string;
  kind: AssetDraftKind;
  fields: AssetDraftFields;
}

export const EMPTY_ASSET_DRAFT_FIELDS: AssetDraftFields = {
  name: "",
  description: "",
  tags: "",
  credits: "",
  license: "",
  dest: "",
  filename: "",
};

const ASSET_FIELD_KEYS: readonly Exclude<keyof AssetDraftFields, "ai">[] = [
  "name",
  "description",
  "tags",
  "credits",
  "license",
  "dest",
  "filename",
];

function isAssetDraftKind(value: unknown): value is AssetDraftKind {
  return (
    typeof value === "string" &&
    (ASSET_DRAFT_KINDS as readonly string[]).includes(value)
  );
}

function parseAssetDraftRecord(value: unknown): AssetDraft | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value["version"] !== 1) {
    return null;
  }
  const savedAt = value["savedAt"];
  if (typeof savedAt !== "string") {
    return null;
  }
  const kind = value["kind"];
  if (!isAssetDraftKind(kind)) {
    return null;
  }
  const rawFields = value["fields"];
  if (rawFields !== undefined && !isRecord(rawFields)) {
    return null;
  }
  const source = isRecord(rawFields) ? rawFields : {};
  const fields: AssetDraftFields = {
    name: "",
    description: "",
    tags: "",
    credits: "",
    license: "",
    dest: "",
    filename: "",
  };
  for (const key of ASSET_FIELD_KEYS) {
    const fieldValue = source[key];
    if (fieldValue === undefined) {
      continue;
    }
    if (typeof fieldValue !== "string") {
      return null;
    }
    fields[key] = fieldValue;
  }
  const ai = source["ai"];
  if (ai !== undefined) {
    if (typeof ai !== "string") {
      return null;
    }
    fields.ai = ai;
  }
  return { version: 1, savedAt, kind, fields };
}

/** Accepts either an object draft (editor storage) or its JSON text. */
export function parseAssetDraft(value: unknown): AssetDraft | null {
  if (typeof value === "string") {
    if (value.trim() === "") {
      return null;
    }
    try {
      return parseAssetDraftRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return parseAssetDraftRecord(value);
}

export function createAssetDraft(
  kind: AssetDraftKind,
  fields: AssetDraftFields,
  savedAt: string = new Date().toISOString(),
): AssetDraft {
  return {
    version: 1,
    savedAt,
    kind,
    fields: { ...fields },
  };
}

export function serializeAssetDraft(draft: AssetDraft): string {
  return JSON.stringify(draft);
}

export function isAssetDraftEmpty(
  draft: Pick<AssetDraft, "kind" | "fields">,
): boolean;
export function isAssetDraftEmpty(
  kind: AssetDraftKind,
  fields: AssetDraftFields,
): boolean;
export function isAssetDraftEmpty(
  draftOrKind: Pick<AssetDraft, "kind" | "fields"> | AssetDraftKind,
  fields?: AssetDraftFields,
): boolean {
  const kind =
    typeof draftOrKind === "string" ? draftOrKind : draftOrKind.kind;
  const values =
    typeof draftOrKind === "string" ? fields : draftOrKind.fields;
  if (kind !== "") {
    return false;
  }
  if (values === undefined) {
    return true;
  }
  for (const key of ASSET_FIELD_KEYS) {
    if (values[key].trim() !== "") {
      return false;
    }
  }
  if (values.ai !== undefined) {
    return false;
  }
  return true;
}
