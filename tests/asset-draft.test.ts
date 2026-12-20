import { describe, expect, it } from "vitest";

import {
  ASSET_DRAFT_KEY,
  EMPTY_ASSET_DRAFT_FIELDS,
  createAssetDraft,
  isAssetDraftEmpty,
  parseAssetDraft,
  type AssetDraft,
  type AssetDraftFields,
} from "../src/submit-draft.js";

const fields: AssetDraftFields = {
  name: "Árbol otoñal",
  description: "Árbol de 3 tiles.",
  tags: "arbol, otono",
  credits: "DPertierra",
  license: "Uso libre con créditos",
  dest: "Graphics/Tilesets",
  filename: "arbol-otonal.png",
};

const draft: AssetDraft = {
  version: 1,
  savedAt: "2026-12-19T10:00:00.000Z",
  kind: "image",
  fields,
};

describe("parseAssetDraft", () => {
  it("lee un borrador completo como objeto o como texto", () => {
    expect(ASSET_DRAFT_KEY).toBe("lbds-asset-draft");
    expect(parseAssetDraft(draft)).toEqual(draft);
    expect(parseAssetDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it("acepta campos opcionales ausentes", () => {
    const parsed = parseAssetDraft({
      version: 1,
      savedAt: "2026-12-19T10:00:00.000Z",
      kind: "",
      fields: { name: "" },
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.kind).toBe("");
    expect(parsed?.fields).toEqual(EMPTY_ASSET_DRAFT_FIELDS);
  });

  it("rechaza versiones, tipos, fechas o campos inválidos", () => {
    expect(parseAssetDraft(null)).toBeNull();
    expect(parseAssetDraft("")).toBeNull();
    expect(parseAssetDraft("{malo")).toBeNull();
    expect(parseAssetDraft([])).toBeNull();
    expect(parseAssetDraft({ ...draft, version: 2 })).toBeNull();
    expect(parseAssetDraft({ ...draft, kind: "video" })).toBeNull();
    expect(parseAssetDraft({ ...draft, savedAt: 12 })).toBeNull();
    expect(parseAssetDraft({ ...draft, fields: [] })).toBeNull();
    expect(parseAssetDraft({ ...draft, fields: { name: 3 } })).toBeNull();
  });
});

describe("borrador de asset sin archivo", () => {
  it("no guarda ningún archivo ni propiedad file", () => {
    const stored = createAssetDraft("audio", fields, "2026-12-19T10:00:00.000Z");
    expect(stored).toEqual({
      version: 1,
      savedAt: "2026-12-19T10:00:00.000Z",
      kind: "audio",
      fields,
    });
    expect(stored).not.toHaveProperty("file");
    expect(JSON.stringify(stored)).not.toContain("File");
  });

  it("ignora un campo file si aparece en el almacenamiento", () => {
    const parsed = parseAssetDraft({
      version: 1,
      savedAt: "2026-12-19T10:00:00.000Z",
      kind: "image",
      fields: { ...fields, file: "no debería estar" },
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.fields).not.toHaveProperty("file");
  });

  it("solo está vacío sin tipo y con todos los campos en blanco", () => {
    expect(isAssetDraftEmpty("", EMPTY_ASSET_DRAFT_FIELDS)).toBe(true);
    expect(isAssetDraftEmpty("image", EMPTY_ASSET_DRAFT_FIELDS)).toBe(false);
    expect(
      isAssetDraftEmpty("", { ...EMPTY_ASSET_DRAFT_FIELDS, name: "x" }),
    ).toBe(false);
    expect(
      isAssetDraftEmpty({
        kind: "",
        fields: { ...EMPTY_ASSET_DRAFT_FIELDS },
      }),
    ).toBe(true);
  });
});
