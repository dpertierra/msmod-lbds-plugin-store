import type { ModContext } from "./vendor/mod-api.js";

const STORAGE_KEY = "lbds-management-code";

export interface ManagementCodeStore {
  /** The management code in memory, or null when none was entered/issued. */
  current(): string | null;
  /** Reads the code saved in the editor storage. */
  load(): Promise<void>;
  /** Sets the code in memory and saves it. */
  set(code: string): Promise<void>;
  /** Forgets the code in memory and deletes it from storage. */
  clear(): Promise<void>;
  /** Calls the listener on every change. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createManagementCodeStore(
  ctx: ModContext,
): ManagementCodeStore {
  let code: string | null = null;
  let revision = 0;
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  return {
    current(): string | null {
      return code;
    },
    async load(): Promise<void> {
      const started = revision;
      const stored = await ctx.storage.get<string>(STORAGE_KEY);
      if (revision !== started) {
        return;
      }
      code = typeof stored === "string" && stored.trim() !== "" ? stored : null;
      notify();
    },
    async set(next: string): Promise<void> {
      revision += 1;
      code = next.trim() === "" ? null : next.trim();
      notify();
      if (code === null) {
        await ctx.storage.delete(STORAGE_KEY);
      } else {
        await ctx.storage.set(STORAGE_KEY, code);
      }
    },
    async clear(): Promise<void> {
      revision += 1;
      code = null;
      notify();
      await ctx.storage.delete(STORAGE_KEY);
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Auth options for a `/my*` call: a bearer session wins (it also skips
 * Turnstile on writes); the management code is only sent when there is no
 * session, since an invalid code makes the Worker answer 404 even for a
 * valid session presented alongside it.
 */
export function managementAuth(
  token: string | null,
  code: string | null,
): { token: string | null; managementCode?: string } {
  if (token !== null && token !== "") {
    return { token };
  }
  return {
    token: null,
    ...(code !== null && code.trim() !== ""
      ? { managementCode: code.trim() }
      : {}),
  };
}
