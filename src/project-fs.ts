import type { ProjectFs } from "@la-base-de-sky/catalog-core";

import type { FsCtx } from "./vendor/mod-api.js";

function parentDir(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

/**
 * Adapts the editor's project filesystem (`ctx.fs`) to the shape the catalog
 * core expects. All paths are relative to the project root and use "/".
 */
export function createModProjectFs(fs: FsCtx): ProjectFs {
  return {
    async readFile(path: string): Promise<Uint8Array | null> {
      if (!(await fs.projectExists(path))) {
        return null;
      }
      try {
        return await fs.readProjectFileBytes(path);
      } catch {
        // A directory is "present" but cannot be read as a file.
        return null;
      }
    },

    async writeFile(path: string, data: Uint8Array): Promise<void> {
      const dir = parentDir(path);
      if (dir !== "") {
        await fs.projectMkdir(dir);
      }
      await fs.writeProjectFileBytes(path, data);
    },

    async removeFile(path: string): Promise<void> {
      if (!(await fs.projectExists(path))) {
        return;
      }
      await fs.removeProjectFile(path);
    },

    async listDir(path: string): Promise<string[] | null> {
      // The mod API refuses to list the project root ("" is an invalid path).
      // Core never lists the root, so report it as "not a directory".
      if (path === "") {
        return null;
      }

      let names: string[];
      try {
        names = await fs.listProjectDir(path);
      } catch {
        // Absolute paths, ".." and permission errors.
        return null;
      }
      if (names.length > 0) {
        return names;
      }
      if (!(await fs.projectExists(path))) {
        return null;
      }

      // `listProjectDir` returns an empty list both for an empty folder and for
      // anything that is not a folder, and the mod API only returns names (no
      // `is_dir`). Reading tells them apart: a file reads, a folder throws.
      try {
        await fs.readProjectFileBytes(path);
        return null;
      } catch {
        return [];
      }
    },

    async removeDir(path: string): Promise<void> {
      if (!(await fs.projectExists(path))) {
        return;
      }
      await fs.removeProjectDir(path);
    },
  };
}
