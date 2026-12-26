import { parseCredits, parseTags } from "@la-base-de-sky/catalog-core";
import type { FichaType } from "@la-base-de-sky/catalog-core";
import type { AiPart } from "@la-base-de-sky/catalog-schema";

import { orderAiParts } from "./ai.js";

import { tr } from "./i18n.js";

/**
 * The published catalog-core still types the ficha without `external`,
 * `url` and `instructions`, which the web form and the Worker already
 * accept. Mirror the web's `buildFicha`/`formPayload` here so the payload
 * matches /submissions and the catalog-edit endpoint exactly.
 */
export type SubmissionType = FichaType | "external";

export interface SubmissionInput {
  type: SubmissionType;
  name: string;
  description: string;
  tags: string;
  credits: string;
  license: string;
  ai?: AiPart[];
  website: string;
  url: string;
  instructions: string;
}

export function submissionPayload(
  input: SubmissionInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    type: input.type,
    name: input.name.trim(),
    description: input.description.trim(),
    tags: parseTags(input.tags),
  };
  const credits = parseCredits(input.credits);
  if (credits.length > 0) {
    payload["credits"] = credits;
  }
  const license = input.license.trim();
  if (license !== "") {
    payload["license"] = license;
  }
  const ai = orderAiParts(input.ai ?? []);
  if (ai.length > 0) {
    payload["ai"] = ai;
  }
  const website = input.website.trim();
  if (website !== "") {
    payload["website"] = website;
  }
  const instructions = input.instructions.trim();
  if (instructions !== "") {
    payload["instructions"] = instructions;
  }
  if (input.type === "external") {
    const url = input.url.trim();
    if (url !== "") {
      payload["url"] = url;
    }
  }
  return payload;
}

export function screenshotExtension(file: File): string {
  const match = /\.([a-z0-9]+)$/i.exec(file.name);
  const ext = match?.[1]?.toLowerCase() ?? "";
  if (ext === "jpeg") {
    return "jpg";
  }
  return ["png", "jpg", "gif", "webp"].includes(ext) ? ext : "png";
}

export function typeOptionLabel(type: SubmissionType): string {
  switch (type) {
    case "plugin":
      return tr("Plugin");
    case "graphics":
      return tr("Graphics");
    case "audio":
      return tr("Audio");
    case "external":
      return tr("External tool");
  }
}

export function fieldLabel(field: string): string {
  switch (field) {
    case "type":
      return tr("Type");
    case "name":
      return tr("Name");
    case "description":
      return tr("Description");
    case "tags":
      return tr("Tags");
    case "credits":
      return tr("Credits");
    case "license":
      return tr("License");
    case "ai":
      return tr("AI");
    case "website":
      return tr("Website");
    case "url":
      return tr("Tool URL");
    case "instructions":
      return tr("Instructions");
    case "version":
      return tr("Version");
    case "zip":
      return tr("ZIP");
    case "screenshots":
      return tr("Screenshots");
    case "catalog":
      return tr("Entry");
    case "file":
      return tr("File");
    case "filename":
      return tr("File name");
    case "dest":
      return tr("Folder");
    case "kind":
      return tr("Type");
    case "reason":
      return tr("Reason");
    default:
      return field;
  }
}
