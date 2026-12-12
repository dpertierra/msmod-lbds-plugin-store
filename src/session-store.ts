import {
  clearSession,
  loadSession,
  saveSession,
  type Session,
} from "./account.js";
import type { ModContext } from "./vendor/mod-api.js";

export interface SessionStore {
  /** The session in memory, or null when nobody has signed in. */
  current(): Session | null;
  /** Reads the session saved in the editor storage. */
  load(): Promise<void>;
  /** Sets the session in memory and saves it. */
  set(session: Session): Promise<void>;
  /** Forgets the session in memory and deletes it from storage. */
  clear(): Promise<void>;
  /** Calls the listener on every change. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createSessionStore(ctx: ModContext): SessionStore {
  let session: Session | null = null;
  let revision = 0;
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of [...listeners]) {
      listener();
    }
  }

  return {
    current(): Session | null {
      return session;
    },
    async load(): Promise<void> {
      const started = revision;
      const loaded = await loadSession(ctx);
      if (revision !== started) {
        return;
      }
      session = loaded;
      notify();
    },
    set(next: Session): Promise<void> {
      revision += 1;
      session = next;
      notify();
      return saveSession(ctx, next);
    },
    async clear(): Promise<void> {
      revision += 1;
      session = null;
      notify();
      await clearSession(ctx);
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
