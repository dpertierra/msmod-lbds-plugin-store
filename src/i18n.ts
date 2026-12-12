import { format, setTranslate } from "@la-base-de-sky/catalog-core";

import { CORE_EN } from "./i18n/core-en.js";
import { ES } from "./i18n/es.js";
import type { Disposable, ModContext } from "./vendor/mod-api.js";

let activeCtx: ModContext | null = null;

/** Registers the mod dictionaries and hooks the `core` messages into the editor locale. */
export function initI18n(ctx: ModContext): Disposable {
  activeCtx = ctx;
  const translations = ctx.i18n.addTranslations("es", ES);
  setTranslate((source, vars) =>
    format(isSpanish() ? source : CORE_EN[source] ?? source, vars),
  );
  return {
    dispose(): void {
      translations.dispose();
      setTranslate(null);
      if (activeCtx === ctx) {
        activeCtx = null;
      }
    },
  };
}

/** Translates a mod text. Without an editor context (tests), returns the formatted source. */
export function tr(
  source: string,
  vars?: Record<string, string | number>,
): string {
  if (activeCtx === null) {
    return format(source, vars);
  }
  return activeCtx.i18n.t(source, vars);
}

/** Whether the editor is in Spanish. */
export function isSpanish(): boolean {
  return activeCtx?.i18n.getLocale().startsWith("es") ?? false;
}
