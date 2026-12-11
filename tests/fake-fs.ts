import type { FsCtx } from "../src/vendor/mod-api.js";

export interface FakeFs extends FsCtx {
  file(path: string): Uint8Array | null;
  text(path: string): string | null;
  hasFile(path: string): boolean;
  hasDir(path: string): boolean;
  dirs(): string[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function parentOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

/**
 * Mirrors `joinSafe` in the editor: no empty path, no absolute path and no
 * `..`. Every project operation throws on those.
 */
function assertProjectPath(path: string): void {
  if (path === "") {
    throw new Error("fs: path required");
  }
  if (
    path.startsWith("/") ||
    path.startsWith("\\") ||
    /^[a-zA-Z]:[\\/]/.test(path)
  ) {
    throw new Error(`fs: absolute paths not allowed (${path})`);
  }
  for (const segment of path.replace(/\\/g, "/").split("/")) {
    if (segment === "..") {
      throw new Error(`fs: parent traversal not allowed (${path})`);
    }
  }
}

/**
 * In-memory `FsCtx` that mirrors the editor's project filesystem behaviour:
 * writes need an existing parent folder, directories are removed only when
 * empty, never at the root or at the first level, and listing something that is
 * not a folder returns an empty list instead of throwing.
 */
export function createFakeFs(
  initial: Record<string, string | Uint8Array> = {},
): FakeFs {
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>([""]);

  function addParents(path: string): void {
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index++) {
      folders.add(parts.slice(0, index).join("/"));
    }
  }

  function isDir(path: string): boolean {
    return folders.has(path) && !files.has(path);
  }

  function childrenOf(path: string): string[] {
    const prefix = path === "" ? "" : `${path}/`;
    const names = new Set<string>();
    for (const file of files.keys()) {
      if (!file.startsWith(prefix)) {
        continue;
      }
      const first = file.slice(prefix.length).split("/")[0];
      if (first !== undefined && first !== "") {
        names.add(first);
      }
    }
    for (const folder of folders) {
      if (folder === "" || folder === path || !folder.startsWith(prefix)) {
        continue;
      }
      const first = folder.slice(prefix.length).split("/")[0];
      if (first !== undefined && first !== "") {
        names.add(first);
      }
    }
    return [...names].sort();
  }

  for (const [path, value] of Object.entries(initial)) {
    files.set(path, typeof value === "string" ? encoder.encode(value) : value);
    addParents(path);
  }

  const fs: FakeFs = {
    async readModFile(): Promise<string> {
      throw new Error("mod files are not available in this fake");
    },
    async readModFileBytes(): Promise<Uint8Array> {
      throw new Error("mod files are not available in this fake");
    },
    async writeModFile(): Promise<void> {
      throw new Error("mod files are not available in this fake");
    },
    async readProjectFile(path: string): Promise<string> {
      assertProjectPath(path);
      const data = files.get(path);
      if (data === undefined) {
        throw new Error(`file not found: ${path}`);
      }
      return decoder.decode(data);
    },
    async writeProjectFile(path: string, content: string): Promise<void> {
      await fs.writeProjectFileBytes(path, encoder.encode(content));
    },
    async readProjectFileBytes(path: string): Promise<Uint8Array> {
      assertProjectPath(path);
      const data = files.get(path);
      if (data === undefined) {
        throw new Error(`not a file: ${path}`);
      }
      return new Uint8Array(data);
    },
    async writeProjectFileBytes(
      path: string,
      data: Uint8Array,
    ): Promise<void> {
      assertProjectPath(path);
      const parent = parentOf(path);
      if (parent !== "" && !isDir(parent)) {
        throw new Error(`parent folder does not exist: ${parent}`);
      }
      if (isDir(path)) {
        throw new Error(`is a directory: ${path}`);
      }
      files.set(path, new Uint8Array(data));
      folders.delete(path);
      addParents(path);
    },
    async removeProjectFile(path: string): Promise<void> {
      assertProjectPath(path);
      if (!files.has(path)) {
        throw new Error(`file not found: ${path}`);
      }
      files.delete(path);
    },
    async removeProjectDir(
      path: string,
      opts?: { recursive?: boolean },
    ): Promise<void> {
      assertProjectPath(path);
      if (!path.includes("/")) {
        throw new Error(`cannot remove top-level folder: ${path}`);
      }
      if (!isDir(path)) {
        throw new Error(`folder not found: ${path}`);
      }
      if (childrenOf(path).length > 0 && opts?.recursive !== true) {
        throw new Error(`folder not empty: ${path}`);
      }
      const prefix = `${path}/`;
      for (const file of [...files.keys()]) {
        if (file === path || file.startsWith(prefix)) {
          files.delete(file);
        }
      }
      for (const folder of [...folders]) {
        if (folder === path || folder.startsWith(prefix)) {
          folders.delete(folder);
        }
      }
    },
    async exists(path: string): Promise<boolean> {
      return files.has(path) || folders.has(path);
    },
    async listDir(path: string): Promise<string[]> {
      if (!isDir(path)) {
        throw new Error(`folder not found: ${path}`);
      }
      return childrenOf(path);
    },
    async mkdir(path: string): Promise<void> {
      folders.add(path);
      addParents(path);
    },
    async projectExists(path: string): Promise<boolean> {
      assertProjectPath(path);
      return files.has(path) || folders.has(path);
    },
    async listProjectDir(path: string): Promise<string[]> {
      assertProjectPath(path);
      // The real one catches "Not a directory" and returns an empty list.
      if (!isDir(path)) {
        return [];
      }
      return childrenOf(path);
    },
    async projectMkdir(path: string): Promise<void> {
      assertProjectPath(path);
      if (files.has(path)) {
        throw new Error(`is a file: ${path}`);
      }
      folders.add(path);
      addParents(path);
    },
    file(path: string): Uint8Array | null {
      const data = files.get(path);
      return data === undefined ? null : new Uint8Array(data);
    },
    text(path: string): string | null {
      const data = files.get(path);
      return data === undefined ? null : decoder.decode(data);
    },
    hasFile(path: string): boolean {
      return files.has(path);
    },
    hasDir(path: string): boolean {
      return isDir(path);
    },
    dirs(): string[] {
      return [...folders].sort();
    },
  };

  return fs;
}
