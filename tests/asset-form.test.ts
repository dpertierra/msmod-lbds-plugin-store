import { describe, expect, it } from "vitest";

import {
  STALE_ASSET_MESSAGE,
  assetEditFormData,
  assetFileFormData,
  assetFormCatalog,
  assetNewFormData,
  assetRetireFormData,
  assetServiceErrorMessage,
  assetTagSuggestions,
  checkAssetUpload,
  defaultAssetDest,
  destSuggestions,
  parseAssetTags,
  validateAssetForm,
  type AssetFormInput,
} from "../src/asset-form.js";

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0]);

function validInput(change: Partial<AssetFormInput> = {}): AssetFormInput {
  return {
    kind: "image",
    name: "Árbol otoñal",
    description: "Árbol de 3 tiles de alto.",
    tags: "Árbol Otoñal, otoño",
    credits: "DPertierra\nAna",
    license: "Uso libre con créditos",
    dest: "Graphics/Tilesets",
    filename: "arbol-otonal.png",
    ...change,
  };
}

describe("parseAssetTags", () => {
  it("normaliza a minúsculas sin tildes, guiones y sin repetidos", () => {
    expect(
      parseAssetTags("  Árbol Otoñal, árbol_otoñal, !!!, Flores  Azules "),
    ).toEqual(["arbol-otonal", "flores-azules"]);
  });

  it("devuelve una lista vacía para texto vacío", () => {
    expect(parseAssetTags("   ")).toEqual([]);
  });
});

describe("validateAssetForm", () => {
  it("acepta una ficha válida", () => {
    expect(validateAssetForm(validInput())).toEqual({});
  });

  it("marca créditos vacíos", () => {
    const errors = validateAssetForm(validInput({ credits: " \n " }));
    expect(errors["credits"]).toBeDefined();
  });

  it("rechaza etiquetas mal escritas o demasiadas", () => {
    const tooMany = Array.from({ length: 9 }, (_, index) => `tag-${index}`).join(
      ", ",
    );
    expect(validateAssetForm(validInput({ tags: tooMany }))["tags"]).toBeDefined();

    const tooLong = "una etiqueta que es demasiado larga para el limite";
    expect(validateAssetForm(validInput({ tags: tooLong }))["tags"]).toBeDefined();
  });

  it("rechaza una carpeta que no empieza por la raíz del tipo", () => {
    const errors = validateAssetForm(validInput({ dest: "Audio/BGM" }));
    expect(errors["dest"]).toContain("Graphics");
  });

  it("rechaza una extensión que no corresponde al tipo", () => {
    const errors = validateAssetForm(validInput({ filename: "arbol.ogg" }));
    expect(errors["filename"]).toBeDefined();
  });

  it("valida la declaración de IA marcada sin partes", () => {
    expect(
      validateAssetForm(
        validInput({ aiDeclared: true, ai: [] }),
      )["ai"],
    ).toBe("Mark which parts were made with AI.");
    expect(
      validateAssetForm(
        validInput({ aiDeclared: true, ai: ["graphics", "code"] }),
      ),
    ).toEqual({});
  });

  it("conserva la extensión actual al editar una ficha", () => {
    const errors = validateAssetForm(validInput({ filename: "arbol.jpg" }), {
      currentFilename: "arbol.png",
    });
    expect(errors["filename"]).toBe(
      "El nombre tiene que conservar la extensión actual (.png).",
    );
    expect(
      validateAssetForm(validInput({ filename: "arbol-2.PNG" }), {
        currentFilename: "arbol.png",
      }),
    ).toEqual({});
  });
});

describe("checkAssetUpload", () => {
  it("acepta un PNG válido aunque la extensión esté en mayúsculas", () => {
    expect(checkAssetUpload(PNG, "arbol.PNG")).toEqual({
      ok: true,
      kind: "image",
      ext: "png",
    });
  });

  it("rechaza una firma falsa", () => {
    const result = checkAssetUpload(new Uint8Array([1, 2, 3]), "falso.png");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe("file");
      expect(result.error).toContain("no se reconoce el formato");
    }
  });

  it("rechaza una extensión distinta de la firma", () => {
    const result = checkAssetUpload(PNG, "arbol.jpg");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe("filename");
      expect(result.error).toContain("extensión");
    }
  });

  it("rechaza un archivo que supera el tamaño máximo", () => {
    const bigImage = new Uint8Array(5 * 1024 * 1024 + 1);
    bigImage.set(PNG);
    const imageResult = checkAssetUpload(bigImage, "grande.png");
    expect(imageResult.ok).toBe(false);
    if (!imageResult.ok) {
      expect(imageResult.field).toBe("file");
      expect(imageResult.error).toContain("5 MiB");
    }

    const bigAudio = new Uint8Array(10 * 1024 * 1024 + 1);
    bigAudio.set(OGG);
    const audioResult = checkAssetUpload(bigAudio, "grande.ogg");
    expect(audioResult.ok).toBe(false);
    if (!audioResult.ok) {
      expect(audioResult.error).toContain("10 MiB");
    }
  });

  it("rechaza un archivo de otro tipo al reemplazar", () => {
    const result = checkAssetUpload(PNG, "arbol.png", {
      expectedKind: "audio",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe("file");
      expect(result.error).toBe("El archivo tiene que ser del tipo actual (audio).");
    }
  });
});

describe("sugerencias y valores por defecto", () => {
  it("ordena las etiquetas más usadas por frecuencia y nombre", () => {
    const assets = [
      { tags: ["b", "a"] },
      { tags: ["b"] },
      { tags: ["c", "a"] },
    ];
    expect(assetTagSuggestions(assets)).toEqual(["a", "b", "c"]);
    expect(assetTagSuggestions(assets, 2)).toEqual(["a", "b"]);
  });

  it("propone subcarpetas de Graphics y Audio según el tipo", () => {
    expect(destSuggestions("image")).toContain("Graphics/Tilesets");
    expect(
      destSuggestions("image").every((dest) => dest.startsWith("Graphics/")),
    ).toBe(true);
    expect(destSuggestions("audio")).toContain("Audio/BGM");
    expect(
      destSuggestions("audio").every((dest) => dest.startsWith("Audio/")),
    ).toBe(true);
    expect(defaultAssetDest("image")).toBe("Graphics");
    expect(defaultAssetDest("audio")).toBe("Audio");
    expect(defaultAssetDest("")).toBe("");
  });
});

describe("declaración de IA en la ficha", () => {
  it("incluye ai ordenado solo si tiene partes", () => {
    expect(
      assetFormCatalog(
        validInput({ ai: ["text", "code"], aiDeclared: true }),
      )["ai"],
    ).toEqual(["code", "text"]);
    expect(
      assetFormCatalog(validInput({ ai: ["code"], aiDeclared: false })),
    ).not.toHaveProperty("ai");
  });
});

describe("cuerpos de las peticiones al Worker", () => {
  const file = new File([PNG], "arbol-otonal.png", { type: "image/png" });
  const catalog = assetFormCatalog(validInput());

  it("catalog normaliza y recorta los campos", () => {
    expect(catalog).toEqual({
      kind: "image",
      name: "Árbol otoñal",
      description: "Árbol de 3 tiles de alto.",
      tags: ["arbol-otonal", "otono"],
      credits: ["DPertierra", "Ana"],
      license: "Uso libre con créditos",
      dest: "Graphics/Tilesets",
      filename: "arbol-otonal.png",
    });
  });

  it("POST /assets manda catalog JSON y file", () => {
    const data = assetNewFormData(catalog, file);
    expect(JSON.parse(data.get("catalog") as string)).toEqual(catalog);
    const sent = data.get("file");
    expect(sent).toBeInstanceOf(File);
    expect((sent as File).name).toBe("arbol-otonal.png");
    expect(data.get("turnstile")).toBeNull();
    expect(Array.from(data.keys()).sort()).toEqual(["catalog", "file"]);
  });

  it("POST /my/assets/:id/edit manda catalog", () => {
    const data = assetEditFormData(catalog);
    expect(JSON.parse(data.get("catalog") as string)).toEqual(catalog);
    expect(data.get("file")).toBeNull();
    expect(Array.from(data.keys()).sort()).toEqual(["catalog"]);
  });

  it("POST /my/assets/:id/file manda file y base_rev", () => {
    const data = assetFileFormData(file, 3);
    expect(data.get("file")).toBeInstanceOf(File);
    expect((data.get("file") as File).name).toBe("arbol-otonal.png");
    expect(data.get("base_rev")).toBe("3");
    expect(data.get("catalog")).toBeNull();
    expect(Array.from(data.keys()).sort()).toEqual(["base_rev", "file"]);
  });

  it("POST /my/assets/:id/retire manda reason", () => {
    const data = assetRetireFormData("  Ya no lo mantengo  ");
    expect(data.get("reason")).toBe("Ya no lo mantengo");
    expect(data.get("file")).toBeNull();
    expect(Array.from(data.keys()).sort()).toEqual(["reason"]);

    const empty = assetRetireFormData("");
    expect(empty.get("reason")).toBe("");
  });
});

describe("errores del Worker", () => {
  it("un 409 pide recargar la lista", () => {
    const message = assetServiceErrorMessage({
      status: 409,
      error: "cualquier cosa",
    });
    expect(message).toBe(STALE_ASSET_MESSAGE);
    expect(message).toContain("Recarga la lista");
  });

  it("el resto de errores se muestran tal cual", () => {
    expect(
      assetServiceErrorMessage({
        status: 400,
        error: "Revisa los campos marcados.",
      }),
    ).toBe("Revisa los campos marcados.");
  });
});
