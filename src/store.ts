import { detectProject, readProjectState } from "@la-base-de-sky/catalog-core";
import type { ProjectFs, ProjectState } from "@la-base-de-sky/catalog-core";
import { CatalogIndexSchema } from "@la-base-de-sky/catalog-schema";
import type { CatalogIndex } from "@la-base-de-sky/catalog-schema";

import { tr } from "./i18n.js";
import { createModProjectFs } from "./project-fs.js";
import type { ModContext } from "./vendor/mod-api.js";

export const CATALOG_URL = "https://recursos.labasedesky.es/plugins.json";

export interface StoreSnapshot {
  gameRoot: string | null;
  projectName: string | null;
  isLbdsProject: boolean;
  lbdsVersion: string | null;
  projectState: ProjectState | null;
  projectStateError: string | null;
  catalog: CatalogIndex | null;
  catalogError: string | null;
  loading: boolean;
  loaded: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function basename(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part !== "");
  return parts[parts.length - 1] ?? path;
}

export async function fetchCatalog(): Promise<CatalogIndex> {
  const response = await fetch(CATALOG_URL, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const raw: unknown = await response.json();
  return parseCatalog(raw);
}

/**
 * Parses the catalog tolerating keys the installed schema does not know yet:
 * the live catalog (cover, instructions_html, …) regularly runs ahead of the
 * published catalog-schema, whose strict objects reject the whole index over
 * one new field. Unknown keys are dropped and parsing retried; any other
 * validation error is reported as-is.
 */
export function parseCatalog(raw: unknown): CatalogIndex {
  let current: unknown = raw;
  for (let attempt = 0; attempt < 10; attempt++) {
    const result = CatalogIndexSchema.safeParse(current);
    if (result.success) {
      return result.data;
    }
    const dropped = dropUnrecognizedKeys(current, result.error.issues);
    if (!dropped) {
      throw result.error;
    }
    current = dropped;
  }
  return CatalogIndexSchema.parse(current);
}

function dropUnrecognizedKeys(
  data: unknown,
  issues: readonly { code: string; path: PropertyKey[]; keys?: unknown }[],
): unknown | null {
  const unknown = issues.filter(
    (issue) =>
      issue.code === "unrecognized_keys" && Array.isArray(issue.keys),
  );
  if (unknown.length === 0) {
    return null;
  }
  const copy: unknown = JSON.parse(JSON.stringify(data));
  for (const issue of unknown) {
    let target: unknown = copy;
    for (const segment of issue.path) {
      if (typeof target !== "object" || target === null) {
        target = null;
        break;
      }
      target = (target as Record<PropertyKey, unknown>)[segment];
    }
    if (typeof target !== "object" || target === null) {
      continue;
    }
    for (const key of issue.keys as unknown[]) {
      delete (target as Record<string, unknown>)[String(key)];
    }
  }
  return copy;
}

const EMPTY_SNAPSHOT: StoreSnapshot = {
  gameRoot: null,
  projectName: null,
  isLbdsProject: false,
  lbdsVersion: null,
  projectState: null,
  projectStateError: null,
  catalog: null,
  catalogError: null,
  loading: false,
  loaded: false,
};

export class Store {
  readonly fs: ProjectFs;

  private state: StoreSnapshot = { ...EMPTY_SNAPSHOT };
  private readonly listeners = new Set<() => void>();
  private pending: Promise<void> | null = null;

  constructor(private readonly ctx: ModContext) {
    this.fs = createModProjectFs(ctx.fs);
  }

  get snapshot(): StoreSnapshot {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Reads the project and, when it is an LBDS project, the catalog. */
  load(): Promise<void> {
    if (this.pending !== null) {
      return this.pending;
    }
    this.pending = this.runLoad().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  /** Re-reads the project after an install, update or uninstall. */
  async reloadProjectState(): Promise<void> {
    const current = this.state;
    if (current.gameRoot === null || !current.isLbdsProject) {
      return;
    }
    try {
      const projectState = await readProjectState(this.fs);
      this.update({
        projectState,
        projectStateError: null,
        lbdsVersion: projectState.lbdsVersion,
      });
    } catch (error) {
      this.ctx.log.warn("No se pudo leer el estado del proyecto", error);
      this.update({
        projectStateError: tr("Could not read the project state: {error}", {
          error: errorMessage(error),
        }),
      });
    }
  }

  private async runLoad(): Promise<void> {
    this.update({ loading: true, catalogError: null });
    let gameRoot: string | null = null;
    try {
      gameRoot = this.ctx.editor.gameRoot();
    } catch (error) {
      this.ctx.log.warn("No se pudo leer la carpeta del proyecto", error);
    }
    if (gameRoot === null) {
      this.update({
        gameRoot: null,
        projectName: null,
        isLbdsProject: false,
        lbdsVersion: null,
        projectState: null,
        projectStateError: null,
        catalog: null,
        catalogError: null,
        loading: false,
        loaded: true,
      });
      return;
    }

    const projectName = this.readProjectName(gameRoot);
    let isLbdsProject = false;
    try {
      isLbdsProject = await this.detectLbds();
    } catch (error) {
      this.ctx.log.warn("No se pudo comprobar si el proyecto es de LBDS", error);
    }

    let projectState: ProjectState | null = null;
    let projectStateError: string | null = null;
    let catalog: CatalogIndex | null = null;
    let catalogError: string | null = null;

    if (isLbdsProject) {
      try {
        projectState = await readProjectState(this.fs);
      } catch (error) {
        this.ctx.log.warn("No se pudo leer el estado del proyecto", error);
        projectStateError = tr("Could not read the project state: {error}", {
          error: errorMessage(error),
        });
      }

      try {
        catalog = await fetchCatalog();
      } catch (error) {
        catalogError = tr("Could not load the catalog: {error}", {
          error: errorMessage(error),
        });
      }
    }

    this.update({
      gameRoot,
      projectName,
      isLbdsProject,
      lbdsVersion: projectState?.lbdsVersion ?? null,
      projectState,
      projectStateError,
      catalog,
      catalogError,
      loading: false,
      loaded: true,
    });
  }

  private readProjectName(gameRoot: string): string {
    try {
      const name = this.ctx.editor.projectName?.();
      if (typeof name === "string" && name !== "") {
        return name;
      }
    } catch {
      // Fall back to the folder name.
    }
    return basename(gameRoot);
  }

  private async detectLbds(): Promise<boolean> {
    if ((await this.ctx.editor.isLbdsProject?.()) === true) {
      return true;
    }
    const check = await detectProject(this.fs);
    return check.ok;
  }

  private update(patch: Partial<StoreSnapshot>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export function createStore(ctx: ModContext): Store {
  return new Store(ctx);
}
