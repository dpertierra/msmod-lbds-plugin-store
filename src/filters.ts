import { resourceStatus, statusView } from "@la-base-de-sky/catalog-core";
import type { ProjectState } from "@la-base-de-sky/catalog-core";
import type { Resource } from "@la-base-de-sky/catalog-schema";

export type StatusFilter = "all" | "installed" | "update" | "not-installed";

export type TypeFilter = "all" | "plugin" | "graphics" | "audio";
export type SortOrder = "name" | "recent";

export interface FilterOptions {
  query: string;
  status: StatusFilter;
  type: TypeFilter;
  sort: SortOrder;
  /** Hide resources that declare any AI-made part. */
  hideAi?: boolean;
}

/** Lowercase, without accents and with collapsed whitespace. */
export function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Everything a search looks at: name, description, tags and authors. */
export function searchText(resource: Resource): string {
  return normalize(
    [
      resource.name,
      resource.description,
      ...resource.tags,
      ...resource.credits,
      ...resource.maintainers,
      ...resource.plugins.map((plugin) => plugin.name),
    ].join(" "),
  );
}

export function matchesQuery(text: string, query: string): boolean {
  const normalized = normalize(query);
  if (normalized === "") {
    return true;
  }
  return normalized.split(" ").every((word) => text.includes(word));
}

function matchesStatus(
  resource: Resource,
  state: ProjectState,
  status: StatusFilter,
): boolean {
  if (status === "all") {
    return true;
  }
  return statusView(resource, resourceStatus(resource, state)).state === status;
}

function compareByName(a: Resource, b: Resource): number {
  return a.name.localeCompare(b.name, "es");
}

function compareByRecent(a: Resource, b: Resource): number {
  const undatedA = a.release === null;
  const undatedB = b.release === null;
  if (undatedA !== undatedB) {
    return undatedA ? 1 : -1;
  }
  if (undatedA || undatedB) {
    return compareByName(a, b);
  }
  const dateA = Date.parse(a.release?.date ?? "");
  const dateB = Date.parse(b.release?.date ?? "");
  const validA = Number.isFinite(dateA);
  const validB = Number.isFinite(dateB);
  if (validA && validB && dateA !== dateB) {
    return dateB - dateA;
  }
  if (validA !== validB) {
    return validA ? -1 : 1;
  }
  return compareByName(a, b);
}

/** Filters and sorts the catalog; returns a new array. */
export function filterResources(
  resources: readonly Resource[],
  state: ProjectState,
  options: FilterOptions,
): Resource[] {
  const visible = resources
    .filter((resource) => !(options.hideAi === true && (resource.ai?.length ?? 0) > 0))
    .filter(
      (resource) => options.type === "all" || resource.type === options.type,
    )
    .filter((resource) => matchesQuery(searchText(resource), options.query))
    .filter((resource) => matchesStatus(resource, state, options.status));
  return visible.sort(
    options.sort === "recent"
      ? compareByRecent
      : compareByName,
  );
}
