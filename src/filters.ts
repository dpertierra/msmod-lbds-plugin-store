import { resourceStatus, statusView } from "@la-base-de-sky/catalog-core";
import type { ProjectState } from "@la-base-de-sky/catalog-core";
import type { Resource } from "@la-base-de-sky/catalog-schema";

export type StatusFilter = "all" | "installed" | "update" | "not-installed";

export type TypeFilter = "all" | "plugin" | "graphics" | "audio";

export interface FilterOptions {
  query: string;
  status: StatusFilter;
  type: TypeFilter;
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

/** Filters and sorts by name in Spanish; returns a new array. */
export function filterResources(
  resources: readonly Resource[],
  state: ProjectState,
  options: FilterOptions,
): Resource[] {
  return resources
    .filter(
      (resource) => options.type === "all" || resource.type === options.type,
    )
    .filter((resource) => matchesQuery(searchText(resource), options.query))
    .filter((resource) => matchesStatus(resource, state, options.status))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}
