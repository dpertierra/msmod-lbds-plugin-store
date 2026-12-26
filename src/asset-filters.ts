import type { Asset } from "@la-base-de-sky/catalog-schema";

import { matchesQuery, normalize } from "./filters.js";

export interface AssetFilterOptions {
  query: string;
  /** Exact tag to keep, or null/"" for every tag. */
  tag: string | null;
  /** Hide assets that declare any AI-made part. */
  hideAi?: boolean;
}

export function assetSearchText(
  asset: Pick<Asset, "name" | "description" | "tags" | "credits">,
): string {
  return normalize(
    [
      asset.name,
      asset.description,
      ...asset.tags,
      ...asset.credits,
    ].join(" "),
  );
}

export function listAssetTags(assets: readonly Asset[]): string[] {
  return [...new Set(assets.flatMap((asset) => asset.tags))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

function compareByRecent(a: Asset, b: Asset): number {
  const dateA = Date.parse(a.updated_at);
  const dateB = Date.parse(b.updated_at);
  const validA = Number.isFinite(dateA);
  const validB = Number.isFinite(dateB);
  if (validA && validB && dateA !== dateB) {
    return dateB - dateA;
  }
  if (validA !== validB) {
    return validA ? -1 : 1;
  }
  return a.name.localeCompare(b.name, "es");
}

/** Filters assets by text and tag; returns a new array ordered by newest first. */
export function filterAssets(
  assets: readonly Asset[],
  options: AssetFilterOptions,
): Asset[] {
  const tag = options.tag ?? "";
  return assets
    .filter((asset) => !(options.hideAi === true && (asset.ai?.length ?? 0) > 0))
    .filter((asset) => tag === "" || asset.tags.includes(tag))
    .filter((asset) => matchesQuery(assetSearchText(asset), options.query))
    .sort(compareByRecent);
}
