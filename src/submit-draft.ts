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

const FIELD_KEYS: ReadonlyArray<keyof SubmitDraftFields> = [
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
  return true;
}
