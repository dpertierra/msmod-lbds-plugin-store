import { CORE_MESSAGES, statusView } from "@la-base-de-sky/catalog-core";
import type { Resource } from "@la-base-de-sky/catalog-schema";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { initI18n, tr } from "../src/i18n.js";
import { CORE_EN } from "../src/i18n/core-en.js";
import { ES } from "../src/i18n/es.js";
import type { Disposable, I18nCtx, ModContext } from "../src/vendor/mod-api.js";

const disposables: Disposable[] = [];

afterEach(() => {
  for (const disposable of disposables.splice(0)) {
    disposable.dispose();
  }
});

const TR_CALL =
  /tr\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1/g;

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "vendor" && entry.name !== "i18n") {
        files.push(...sourceFiles(path));
      }
      continue;
    }
    if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      files.push(path);
    }
  }
  return files;
}

function unescape(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

function trLiterals(): string[] {
  const root = resolve("src");
  const literals: string[] = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(TR_CALL)) {
      const literal = match[2] ?? "";
      if (literal.includes("${")) {
        throw new Error(
          `Template literal with \${ in ${relative(root, file)}: ${literal}`,
        );
      }
      literals.push(unescape(literal));
    }
  }
  return literals;
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)]
    .map((match) => match[1] ?? "")
    .sort();
}

function fakeContext(locale: string): ModContext {
  const i18n = {
    addTranslations(): Disposable {
      return { dispose(): void {} };
    },
    t(source: string, vars?: Record<string, string | number>): string {
      return formatForTest(source, vars);
    },
    getLocale(): string {
      return locale;
    },
    locales(): Array<{ code: string; name: string }> {
      return [{ code: locale, name: locale }];
    },
    setLocale(): void {},
    registerLocale(): Disposable {
      return { dispose(): void {} };
    },
    onChanged(): Disposable {
      return { dispose(): void {} };
    },
  } satisfies I18nCtx;
  return { i18n } as unknown as ModContext;
}

function formatForTest(
  source: string,
  vars?: Record<string, string | number>,
): string {
  if (vars === undefined) {
    return source;
  }
  return source.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

// The Mods menu item is registered with its English source so Maker Studio
// re-translates it with this mod's dictionary on every menu render. It never
// goes through tr(), so `trLiterals()` does not discover it.
const MENU_SOURCE_KEYS = ["LBDS Store…"];

function coreLabel(): string {
  return statusView(
    { name: "Plugin" } as Resource,
    { kind: "not-installed" },
  ).label;
}

describe("translations", () => {
  it("keeps ES in sync with every tr() literal in src", () => {
    const literals = trLiterals();
    expect([...new Set([...literals, ...MENU_SOURCE_KEYS])].sort()).toEqual(
      Object.keys(ES).sort(),
    );
  });

  it("has a CORE_EN entry for exactly every CORE_MESSAGES template", () => {
    expect(Object.keys(CORE_EN).sort()).toEqual([...CORE_MESSAGES].sort());
  });

  it("preserves the placeholders of every key and value", () => {
    for (const [source, translation] of Object.entries(ES)) {
      expect(placeholders(translation), source).toEqual(placeholders(source));
    }
    for (const [source, translation] of Object.entries(CORE_EN)) {
      expect(placeholders(translation), source).toEqual(placeholders(source));
    }
  });

  it("translates a core message with an English context", () => {
    disposables.push(initI18n(fakeContext("en")));
    expect(coreLabel()).toBe("Not installed in your project.");
  });

  it("leaves a core message in Spanish with a Spanish context", () => {
    disposables.push(initI18n(fakeContext("es")));
    expect(coreLabel()).toBe("No está instalado en tu proyecto.");
  });

  it("formats mod texts with their variables when there is no context", () => {
    expect(tr("Remove {path}", { path: "Plugins/A" })).toBe(
      "Remove Plugins/A",
    );
  });
});
