import { describe, expect, it } from "vitest";

import { parseCatalog } from "../src/store.js";

const HASH = "a".repeat(64);

function catalogWith(extra: Record<string, unknown>): Record<string, unknown> {
  return {
    format: 1,
    generated_at: "2026-01-01T00:00:00Z",
    builtin_plugins: [],
    resources: [
      {
        id: "test-plugin",
        type: "plugin",
        name: "Plugin de prueba",
        description: "Un plugin para probar.",
        tags: [],
        credits: [],
        license: null,
        website: null,
        url: null,
        incomplete: false,
        repo_url: null,
        project_id: null,
        gitlab_user: null,
        discord_id: null,
        maintainers: [],
        screenshots: [],
        cover: "https://example.com/cover.png",
        instructions_html: null,
        readme_html: null,
        lbds_min: null,
        release: {
          tag: "1.0.0",
          date: "2026-01-01T00:00:00Z",
          notes: "",
          zip: {
            url: "https://example.com/test.zip",
            sha256: HASH,
            size: 10,
          },
        },
        plugins: [],
        roots: [],
        extras: [],
        ...extra,
      },
    ],
  };
}

describe("parseCatalog", () => {
  it("accepts a catalog without unknown keys", () => {
    const catalog = parseCatalog(catalogWith({}));
    expect(catalog.resources).toHaveLength(1);
    expect(catalog.resources[0]?.id).toBe("test-plugin");
  });

  it("drops keys the schema does not know yet instead of rejecting the catalog", () => {
    // The live catalog already ships cover/instructions_html, which the
    // published catalog-schema does not declare yet.
    const raw = catalogWith({
      cover: "https://example.com/cover.png",
      instructions_html: "<p>Usa esto.</p>",
    });
    const catalog = parseCatalog(raw);
    expect(catalog.resources[0]?.id).toBe("test-plugin");
    // The caller's copy is left untouched.
    expect(raw.resources).toBeTypeOf("object");
    const resource = (raw.resources as Record<string, unknown>[])[0];
    expect(resource?.cover).toBe("https://example.com/cover.png");
  });

  it("drops unknown keys at nested levels too", () => {
    const raw = catalogWith({});
    const resource = (raw.resources as Record<string, unknown>[])[0]!;
    const release = resource.release as Record<string, unknown>;
    release.future_field = "x";
    raw.future_top_level = true;
    const catalog = parseCatalog(raw);
    expect(catalog.resources[0]?.release?.tag).toBe("1.0.0");
  });

  it("still rejects a catalog with real validation errors", () => {
    expect(() => parseCatalog({ format: "no" })).toThrow();
    expect(() => parseCatalog(catalogWith({ id: 42 }))).toThrow();
  });
});
