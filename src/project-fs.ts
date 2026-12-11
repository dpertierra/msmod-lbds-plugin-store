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
      let names: string[];
      try {
        names = await fs.listProjectDir(path);
      } catch {
        return null;
      }
      if (path !== "" && !(await fs.projectExists(path))) {
        return null;
      }
      return names;
    },

    async removeDir(path: string): Promise<void> {
      if (!(await fs.projectExists(path))) {
        return;
      }
      await fs.removeProjectDir(path);
    },
  };
}
