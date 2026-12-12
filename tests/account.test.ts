// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SESSION_KEY,
  accountLabel,
  loadSession,
  startLogin,
} from "../src/account.js";
import type { LoginState, Session } from "../src/account.js";
import type { ModContext } from "../src/vendor/mod-api.js";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

interface Fake {
  ctx: ModContext;
  storage: Map<string, unknown>;
  openUrl: ReturnType<typeof vi.fn>;
}

function createFake(): Fake {
  const storage = new Map<string, unknown>();
  const openUrl = vi.fn(async () => {});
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
    ui: { openUrl },
  } as unknown as ModContext;
  return { ctx, storage, openUrl };
}

const START = {
  ok: true,
  device_code: "device",
  user_code: "ABCD-EFGH",
  verify_url: "https://recursos.labasedesky.es/conectar/?code=ABCD-EFGH",
  expires_in: 600,
  interval: 3,
};

const APPROVED = {
  ok: true,
  status: "approved",
  token: "token-123",
  account: {
    user: { username: "diego", name: "Diego", avatar_url: "" },
    discord: null,
  },
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("startLogin", () => {
  it("starts, opens the browser, polls and saves the session", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(response({ ok: true, status: "pending" }))
      .mockResolvedValueOnce(response(APPROVED));
    vi.stubGlobal("fetch", fetchMock);

    const states: LoginState[] = [];
    startLogin(fake.ctx, (state) => {
      states.push(state);
    });

    await vi.advanceTimersByTimeAsync(0);

    expect(states[0]).toEqual({
      state: "waiting",
      userCode: "ABCD-EFGH",
      verifyUrl: START.verify_url,
    });
    expect(fake.openUrl).toHaveBeenCalledWith(START.verify_url);

    await vi.advanceTimersByTimeAsync(3000);
    expect(states.some((state) => state.state === "done")).toBe(false);

    await vi.advanceTimersByTimeAsync(3000);

    const done = states.find((state) => state.state === "done");
    expect(done).toBeDefined();
    const stored = fake.storage.get(SESSION_KEY) as Session;
    expect(stored.token).toBe("token-123");
    expect(stored.account.user?.username).toBe("diego");

    const loaded = await loadSession(fake.ctx);
    expect(loaded?.token).toBe("token-123");
  });

  it("expires when the device code is no longer known", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(
        response({ ok: false, error: "El código ha caducado." }, 404),
      );
    vi.stubGlobal("fetch", fetchMock);

    const states: LoginState[] = [];
    startLogin(fake.ctx, (state) => {
      states.push(state);
    });

    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3000);

    expect(states.at(-1)).toEqual({ state: "expired" });
    expect(fake.storage.has(SESSION_KEY)).toBe(false);
  });

  it("stops polling when cancelled", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValue(response({ ok: true, status: "pending" }));
    vi.stubGlobal("fetch", fetchMock);

    const states: LoginState[] = [];
    const handle = startLogin(fake.ctx, (state) => {
      states.push(state);
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    handle.cancel();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(states.some((state) => state.state === "expired")).toBe(false);
  });

  it("reports an error when the start request fails", async () => {
    const fake = createFake();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({ ok: false, error: "Demasiados intentos." }, 429),
      ),
    );

    const states: LoginState[] = [];
    startLogin(fake.ctx, (state) => {
      states.push(state);
    });

    await vi.advanceTimersByTimeAsync(0);

    expect(states).toEqual([
      { state: "error", message: "Demasiados intentos." },
    ]);
  });

  it("asks for anonymous mode in the start request", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValue(response({ ok: true, status: "pending" }));
    vi.stubGlobal("fetch", fetchMock);

    const handle = startLogin(fake.ctx, () => {}, "anonymous");

    await vi.advanceTimersByTimeAsync(0);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.labasedesky.es/auth/app/start");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ mode: "anonymous" }));
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
    });
    handle.cancel();
  });

  it("returns the ticket without saving anything", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(
        response({ ok: true, status: "approved", ticket: "ticket-123" }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const states: LoginState[] = [];
    startLogin(
      fake.ctx,
      (state) => {
        states.push(state);
      },
      "anonymous",
    );

    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3000);

    expect(states.at(-1)).toEqual({
      state: "ticket",
      ticket: "ticket-123",
    });
    expect(fake.storage.has(SESSION_KEY)).toBe(false);
  });

  it("saves the session when anonymous mode ends with a token", async () => {
    const fake = createFake();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(START))
      .mockResolvedValueOnce(response(APPROVED));
    vi.stubGlobal("fetch", fetchMock);

    const states: LoginState[] = [];
    startLogin(
      fake.ctx,
      (state) => {
        states.push(state);
      },
      "anonymous",
    );

    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3000);

    expect(states.at(-1)?.state).toBe("done");
    const stored = fake.storage.get(SESSION_KEY) as Session;
    expect(stored.token).toBe("token-123");
  });
});

describe("accountLabel", () => {
  it("prefers the GitLab username", () => {
    expect(
      accountLabel({
        user: { username: "diego", name: "Diego", avatar_url: "" },
        discord: { username: "d", name: "Diego D", avatar_url: "" },
      }),
    ).toBe("@diego");
  });

  it("uses the Discord name with a suffix when there is no GitLab user", () => {
    expect(
      accountLabel({
        user: null,
        discord: { username: "d", name: "Diego D", avatar_url: "" },
      }),
    ).toBe("Diego D (Discord)");
  });
});
