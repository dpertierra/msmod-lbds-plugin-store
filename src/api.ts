import { tr } from "./i18n.js";

export const API_URL = "https://api.labasedesky.es";

export const CONNECTION_ERROR =
  "Could not connect. Check your connection and try again.";

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      error: string;
      fields: Record<string, string>;
    };

export interface ApiRequestOptions {
  method?: string;
  token?: string | null;
  ticket?: string | null;
  /** Management code for anonymous submissions. Send it instead of a bearer
   *  token (the Worker rejects the request when the code is invalid, even
   *  alongside a valid session). */
  managementCode?: string | null;
  json?: unknown;
  form?: FormData;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorFields(body: unknown): Record<string, string> {
  if (!isRecord(body) || !isRecord(body["fields"])) {
    return {};
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(body["fields"])) {
    if (typeof value === "string") {
      fields[key] = value;
    }
  }
  return fields;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (options.ticket !== undefined && options.ticket !== null && options.ticket !== "") {
    headers["Authorization"] = `Ticket ${options.ticket}`;
  } else if (
    options.token !== undefined &&
    options.token !== null &&
    options.token !== ""
  ) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  if (
    options.managementCode !== undefined &&
    options.managementCode !== null &&
    options.managementCode.trim() !== ""
  ) {
    headers["X-Management-Code"] = options.managementCode.trim();
  }

  let body: string | FormData | undefined;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form !== undefined) {
    body = options.form;
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "omit",
    });
  } catch {
    return {
      ok: false,
      status: 0,
      error: tr("Could not connect. Check your connection and try again."),
      fields: {},
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error =
      isRecord(data) && typeof data["error"] === "string"
        ? data["error"]
        : tr("Could not connect. Check your connection and try again.");
    return {
      ok: false,
      status: response.status,
      error,
      fields: errorFields(data),
    };
  }

  return { ok: true, status: response.status, data: data as T };
}
