import type { Asset } from "@la-base-de-sky/catalog-schema";
import { describe, expect, it } from "vitest";

import {
  assetSearchText,
  filterAssets,
  listAssetTags,
} from "../src/asset-filters.js";

const HASH = "a".repeat(64);

function asset(
  id: string,
  name: string,
  extra: Partial<Asset> = {},
): Asset {
  return {
    id,
    kind: "image",
    name,
    description: "",
    tags: [],
    credits: ["Alguien"],
    license: "Uso libre",
    dest: "Graphics/Tilesets",
    filename: `${id}.png`,
    rev: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    gitlab_user: null,
    file: {
      url: `https://example.com/${id}.png`,
      sha256: HASH,
      size: 100,
      width: 16,
      height: 16,
    },
    thumb: {
      url: `https://example.com/${id}-thumb.png`,
      width: 16,
      height: 16,
    },
    ...extra,
  };
}

describe("assetSearchText", () => {
  it("covers name, description, tags and credits without case or accents", () => {
    const text = assetSearchText(
      asset("arbol-otonal-a1b2", "Árbol otoñal", {
        description: "Hojas naranjas",
        tags: ["naturaleza"],
        credits: ["José"],
      }),
    );
    expect(text).toContain("arbol otonal");
    expect(text).toContain("naranjas");
    expect(text).toContain("naturaleza");
    expect(text).toContain("jose");
  });
});

describe("filterAssets", () => {
  const older = asset("flor-azul-c3d4", "Flor azul", {
    tags: ["flor", "naturaleza"],
    credits: ["Ana"],
    updated_at: "2026-01-01T00:00:00.000Z",
  });
  const newer = asset("roca-oscura-e5f6", "Roca oscura", {
    tags: ["roca", "naturaleza"],
    credits: ["Beto"],
    updated_at: "2026-02-01T00:00:00.000Z",
  });
  const audio = asset("musica-pueblo-f1a2", "Música de pueblo", {
    kind: "audio",
    tags: ["pueblo", "musica"],
    credits: ["Carla"],
    dest: "Audio/BGM",
    filename: "musica-pueblo.ogg",
    updated_at: "2026-03-01T00:00:00.000Z",
  });
  const assets = [older, newer, audio];

  it("lists every asset ordered by most recently updated", () => {
    expect(
      filterAssets(assets, { query: "", tag: null }).map((item) => item.id),
    ).toEqual(["musica-pueblo-f1a2", "roca-oscura-e5f6", "flor-azul-c3d4"]);
  });

  it("searches by text across every field", () => {
    expect(
      filterAssets(assets, { query: "ana", tag: null }).map((item) => item.id),
    ).toEqual(["flor-azul-c3d4"]);
    expect(
      filterAssets(assets, { query: "musica", tag: null }).map(
        (item) => item.id,
      ),
    ).toEqual(["musica-pueblo-f1a2"]);
  });

  it("filters by exact tag and combines it with the text query", () => {
    expect(
      filterAssets(assets, { query: "", tag: "naturaleza" }).map(
        (item) => item.id,
      ),
    ).toEqual(["roca-oscura-e5f6", "flor-azul-c3d4"]);
    expect(
      filterAssets(assets, { query: "flor", tag: "naturaleza" }).map(
        (item) => item.id,
      ),
    ).toEqual(["flor-azul-c3d4"]);
    expect(
      filterAssets(assets, { query: "flor", tag: "pueblo" }),
    ).toEqual([]);
  });

  it("hides assets with an AI declaration when asked", () => {
    const aiAsset = asset("flor-ia-a1b2", "Flor con IA", {
      ai: ["graphics"],
    });
    const result = filterAssets([aiAsset, ...assets], {
      query: "",
      tag: null,
      hideAi: true,
    });
    expect(result.map((item) => item.id)).not.toContain("flor-ia-a1b2");
    expect(result).toHaveLength(3);
  });

  it("lists the unique tags sorted in Spanish", () => {
    expect(listAssetTags(assets)).toEqual([
      "flor",
      "musica",
      "naturaleza",
      "pueblo",
      "roca",
    ]);
  });
});
