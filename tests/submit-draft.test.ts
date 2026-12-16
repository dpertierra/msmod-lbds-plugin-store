import { describe, expect, it } from "vitest";

import { isSubmitDraftEmpty, parseSubmitDraft } from "../src/submit-draft.js";
import type { SubmitDraft } from "../src/submit-draft.js";

const VALID: SubmitDraft = {
  version: 1,
  savedAt: "2026-01-01T00:00:00.000Z",
  type: "external",
  mediaVersion: "2.0",
  fields: {
    name: "Mi herramienta",
    description: "Descripción",
    tags: "uno, dos",
    credits: "Diego",
    license: "CC BY 4.0",
    website: "https://example.com",
    url: "https://example.com/tool",
    instructions: "Paso 1",
  },
};

describe("parseSubmitDraft", () => {
  it("accepts a complete draft", () => {
    expect(parseSubmitDraft(VALID)).toEqual(VALID);
  });

  it("rejects malformed values without throwing", () => {
    expect(parseSubmitDraft(null)).toBeNull();
    expect(parseSubmitDraft("texto")).toBeNull();
    expect(parseSubmitDraft({ ...VALID, version: 2 })).toBeNull();
    expect(parseSubmitDraft({ ...VALID, type: "theme" })).toBeNull();
    expect(parseSubmitDraft({ ...VALID, fields: null })).toBeNull();
    expect(
      parseSubmitDraft({
        ...VALID,
        fields: { ...VALID.fields, name: 3 },
      }),
    ).toBeNull();
    expect(
      parseSubmitDraft({
        ...VALID,
        fields: { ...VALID.fields, instructions: undefined },
      }),
    ).toBeNull();
  });
});

describe("isSubmitDraftEmpty", () => {
  it("considers an untouched draft empty", () => {
    expect(
      isSubmitDraftEmpty({
        type: "plugin",
        mediaVersion: "1.0",
        fields: {
          name: "",
          description: "",
          tags: "",
          credits: "",
          license: "",
          website: "",
          url: "",
          instructions: "",
        },
      }),
    ).toBe(true);
  });

  it("keeps any draft with content, type or version changes", () => {
    expect(isSubmitDraftEmpty(VALID)).toBe(false);
    expect(
      isSubmitDraftEmpty({
        type: "audio",
        mediaVersion: "1.0",
        fields: { ...VALID.fields, name: "", description: "", tags: "", credits: "", license: "", website: "", url: "", instructions: "" },
      }),
    ).toBe(false);
    expect(
      isSubmitDraftEmpty({
        type: "plugin",
        mediaVersion: "1.1",
        fields: { ...VALID.fields, name: "", description: "", tags: "", credits: "", license: "", website: "", url: "", instructions: "" },
      }),
    ).toBe(false);
  });
});
