import { apiRequest } from "./api.js";
import { tr } from "./i18n.js";
import type { ModContext } from "./vendor/mod-api.js";

export const SESSION_KEY = "session";

export interface AccountIdentity {
  username: string;
  name: string;
  avatar_url: string;
}

export interface Account {
  user: AccountIdentity | null;
  discord: AccountIdentity | null;
}

export interface Session {
  token: string;
  account: Account;
}

export type LoginState =
  | { state: "error"; message: string }
  | { state: "waiting"; userCode: string; verifyUrl: string }
  | { state: "expired" }
  | { state: "ticket"; ticket: string }
  | { state: "done"; session: Session };

export type LoginMode = "account" | "anonymous";

export type LoginListener = (state: LoginState) => void;

interface LoginStart {
  ok: true;
  device_code: string;
  user_code: string;
  verify_url: string;
  expires_in: number;
  interval: number;
}

interface LoginToken {
  ok: true;
  status: "pending" | "approved";
  token?: string;
  account?: Account;
  ticket?: string;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<Session>;
  return (
    typeof candidate.token === "string" &&
    typeof candidate.account === "object" &&
    candidate.account !== null
  );
}

export async function loadSession(
  ctx: ModContext,
): Promise<Session | null> {
  try {
    const stored = await ctx.storage.get<unknown>(SESSION_KEY);
    return isSession(stored) ? stored : null;
  } catch {
    return null;
  }
}

export async function saveSession(
  ctx: ModContext,
  session: Session,
): Promise<void> {
  await ctx.storage.set(SESSION_KEY, session);
}

export async function clearSession(ctx: ModContext): Promise<void> {
  try {
    await ctx.storage.delete(SESSION_KEY);
  } catch {
    // The storage can be unavailable while the editor is closing.
  }
}

/** `@username` for GitLab, otherwise the Discord name with a suffix. */
export function accountLabel(account: Account): string {
  if (account.user !== null) {
    return `@${account.user.username}`;
  }
  if (account.discord !== null) {
    return `${account.discord.name} (Discord)`;
  }
  return "";
}

export interface LoginHandle {
  cancel(): void;
}

export function startLogin(
  ctx: ModContext,
  onState: LoginListener,
  mode: LoginMode = "account",
): LoginHandle {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let deviceCode: string | null = null;
  let intervalSeconds = 3;
  let expiresIn = 600;
  let elapsed = 0;

  function stop(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function finish(state: LoginState): void {
    if (cancelled) {
      return;
    }
    stop();
    onState(state);
  }

  async function poll(): Promise<void> {
    if (cancelled || deviceCode === null) {
      return;
    }
    const result = await apiRequest<LoginToken>("/auth/app/token", {
      method: "POST",
      json: { device_code: deviceCode },
    });
    if (cancelled) {
      return;
    }

    if (!result.ok) {
      if (result.status === 404) {
        finish({ state: "expired" });
        return;
      }
      if (elapsed >= expiresIn) {
        finish({ state: "expired" });
        return;
      }
      schedule();
      return;
    }

    if (result.data.status === "approved") {
      const ticket = result.data.ticket;
      if (typeof ticket === "string") {
        finish({ state: "ticket", ticket });
        return;
      }
      const token = result.data.token;
      const account = result.data.account;
      if (typeof token !== "string" || account === undefined) {
        finish({ state: "expired" });
        return;
      }
      const session: Session = { token, account };
      try {
        await saveSession(ctx, session);
      } catch {
        finish({
          state: "error",
          message: tr("Could not save the session."),
        });
        return;
      }
      finish({ state: "done", session });
      return;
    }

    if (elapsed >= expiresIn) {
      finish({ state: "expired" });
      return;
    }
    schedule();
  }

  function schedule(): void {
    if (cancelled) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      elapsed += intervalSeconds;
      void poll();
    }, intervalSeconds * 1000);
  }

  void (async () => {
    const result = await apiRequest<LoginStart>("/auth/app/start", {
      method: "POST",
      json: mode === "anonymous" ? { mode: "anonymous" } : undefined,
    });
    if (cancelled) {
      return;
    }
    if (!result.ok) {
      finish({ state: "error", message: result.error });
      return;
    }

    deviceCode = result.data.device_code;
    intervalSeconds = Math.max(1, result.data.interval);
    expiresIn = Math.max(intervalSeconds, result.data.expires_in);

    onState({
      state: "waiting",
      userCode: result.data.user_code,
      verifyUrl: result.data.verify_url,
    });

    try {
      await ctx.ui.openUrl(result.data.verify_url);
    } catch {
      // The maker can still open the URL with the "Abrir otra vez" button.
    }

    schedule();
  })();

  return {
    cancel(): void {
      cancelled = true;
      stop();
    },
  };
}
