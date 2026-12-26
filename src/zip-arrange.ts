import { arrangePluginZip } from "@la-base-de-sky/catalog-core";
import type {
  ArrangeMeta,
  ArrangeResult,
} from "@la-base-de-sky/catalog-core";
import type { CatalogIndex } from "@la-base-de-sky/catalog-schema";

import { tr } from "./i18n.js";

export { arrangePluginZip };
export type { ArrangeMeta, ArrangeResult };

export function needsMetaMessage(): string {
  return tr(
    "Your ZIP has no meta.txt. Write the resource name and version and we will create it for you.",
  );
}

export function createdMetaMessage(): string {
  return tr(
    "We will create meta.txt with the name, version and credits from the form.",
  );
}

export function zipArrangeNotices(result: ArrangeResult | null): string[] {
  if (result === null) {
    return [];
  }
  if (result.status === "needs-meta") {
    return [needsMetaMessage()];
  }
  if (result.status !== "arranged") {
    return [];
  }
  const notices = result.folders.map((folder) =>
    tr("We will install it in {folder}/.", { folder }),
  );
  if (result.createdMeta) {
    notices.push(createdMetaMessage());
  }
  return notices;
}

export function selectZipBytes(
  result: ArrangeResult | null,
  originalBytes: Uint8Array,
): { bytes: Uint8Array; arranged: boolean } {
  if (result !== null && result.status === "arranged") {
    return { bytes: result.bytes, arranged: true };
  }
  return { bytes: originalBytes, arranged: false };
}

export function usesFormMeta(result: ArrangeResult | null): boolean {
  if (result === null) {
    return false;
  }
  if (result.status === "needs-meta") {
    return true;
  }
  return result.status === "arranged" && result.createdMeta;
}

export function knownFoldersFromPlugins(
  plugins: readonly { name: string; dir: string }[],
): Record<string, string> {
  const folders: Record<string, string> = {};
  for (const plugin of plugins) {
    const segments = plugin.dir.split("/");
    const folder = segments[segments.length - 1] ?? "";
    if (folder !== "") {
      folders[plugin.name] = folder;
    }
  }
  return folders;
}

export function knownFoldersForResource(
  catalog: CatalogIndex | null,
  resourceId: string,
): Record<string, string> {
  const resource = catalog?.resources.find((item) => item.id === resourceId);
  return knownFoldersFromPlugins(resource?.plugins ?? []);
}
