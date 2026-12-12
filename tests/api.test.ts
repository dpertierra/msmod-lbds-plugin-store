import { afterEach, describe, expect, it, vi } from "vitest";

import { API_URL, CONNECTION_ERROR, apiRequest } from "../src/api.js";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("sends the token and keeps credentials out of the request", async () => {
    const fetchMock = vi.fn(async () => response({ ok: true, value: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest<{ value: number }>("/my", {
      token: "abc",
    });

    expect(result).toEqual({ ok: true, status: 200, data: { ok: true, value: 1 } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${API_URL}/my`);
    expect(init.credentials).toBe("omit");
    expect(init.headers).toMatchObject({ Authorization: "Bearer abc" });
  });

  it("sends a ticket as an Authorization Ticket header", async () => {
    const fetchMock = vi.fn(async () => response({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/submissions", {
      method: "POST",
      ticket: "ticket-123",
      token: "ignored",
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.headers).toMatchObject({
      Authorization: "Ticket ticket-123",
    });
  });

  it("sends JSON with its content type", async () => {
    const fetchMock = vi.fn(async () => response({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/auth/app/token", {
      method: "POST",
      json: { device_code: "x" },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ device_code: "x" }));
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
    });
  });

  it("returns the connection message when there is no network", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );

    const result = await apiRequest("/my");

    expect(result).toEqual({
      ok: false,
      status: 0,
      error: CONNECTION_ERROR,
      fields: {},
    });
  });

  it("returns the connection message when an error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => {
          throw new Error("not json");
        },
      })),
    );

    const result = await apiRequest("/my");

    expect(result).toEqual({
      ok: false,
      status: 502,
      error: CONNECTION_ERROR,
      fields: {},
    });
  });

  it("reads the error and the fields of an error response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response(
          {
            ok: false,
            error: "Revisa los campos marcados.",
            fields: { name: "Ya existe.", zip: "Falta el ZIP." },
          },
          400,
        ),
      ),
    );

    const result = await apiRequest("/submissions", { method: "POST" });

    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "Revisa los campos marcados.",
      fields: { name: "Ya existe.", zip: "Falta el ZIP." },
    });
  });
});
