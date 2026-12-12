// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";

import { SESSION_KEY } from "../src/account.js";
import type { Session } from "../src/account.js";
import { createSessionStore } from "../src/session-store.js";
import type { ModContext } from "../src/vendor/mod-api.js";

const SESSION: Session = {
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

function fakeContext(initial: Session | null = null): {
  ctx: ModContext;
  storage: Map<string, unknown>;
} {
  const storage = new Map<string, unknown>();
  if (initial !== null) {
    storage.set(SESSION_KEY, initial);
  }
  const ctx = {
    storage: {
      async get<T>(key: string, fallback?: T): Promise<T | undefined> {
        return (storage.get(key) as T | undefined) ?? fallback;
      },
      async set<T>(key: string, value: T): Promise<void> {
        storage.set(key, value);
      },
      async delete(key: string): Promise<void> {
        storage.delete(key);
      },
      async keys(): Promise<string[]> {
        return [...storage.keys()];
      },
    },
  } as unknown as ModContext;
  return { ctx, storage };
}

describe("createSessionStore", () => {
  it("loads the saved session and notifies its subscribers", async () => {
    const fake = fakeContext(SESSION);
    const store = createSessionStore(fake.ctx);
    const listener = vi.fn();
    store.subscribe(listener);

    await store.load();

    expect(store.current()).toEqual(SESSION);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("saves the session when it is set and notifies", async () => {
    const fake = fakeContext();
    const store = createSessionStore(fake.ctx);
    const listener = vi.fn();
    store.subscribe(listener);

    await store.set(SESSION);

    expect(store.current()).toEqual(SESSION);
    expect(fake.storage.get(SESSION_KEY)).toEqual(SESSION);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("deletes the session when it is cleared and notifies", async () => {
    const fake = fakeContext(SESSION);
    const store = createSessionStore(fake.ctx);
    await store.load();
    const listener = vi.fn();
    store.subscribe(listener);

    await store.clear();

    expect(store.current()).toBeNull();
    expect(fake.storage.has(SESSION_KEY)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops notifying after the subscriber unsubscribes", async () => {
    const fake = fakeContext();
    const store = createSessionStore(fake.ctx);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    await store.set(SESSION);

    expect(listener).not.toHaveBeenCalled();
  });
});
