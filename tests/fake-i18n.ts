import { format } from "@la-base-de-sky/catalog-core";

import { initI18n } from "../src/i18n.js";
import type {
  Disposable,
  I18nCtx,
  LocaleInfo,
  ModContext,
} from "../src/vendor/mod-api.js";

export interface InstalledI18n {
  i18n: I18nCtx;
  setLocale(locale: string): void;
  dispose(): void;
}

/** Gives `ctx` a runtime i18n registry like the editor's, and initialises the mod with it. */
export function installI18n(ctx: ModContext, initial = "es"): InstalledI18n {
  let locale = initial;
  const dictionaries = new Map<string, Map<string, string>>();
  const listeners = new Set<(locale: string) => void>();

  function setLocale(code: string): void {
    if (code === locale) {
      return;
    }
    locale = code;
    for (const listener of listeners) {
      listener(code);
    }
  }

  const i18n: I18nCtx = {
    addTranslations(code: string, dict: Record<string, string>): Disposable {
      let target = dictionaries.get(code);
      if (target === undefined) {
        target = new Map();
        dictionaries.set(code, target);
      }
      const added: string[] = [];
      for (const [key, value] of Object.entries(dict)) {
        if (!target.has(key)) {
          added.push(key);
        }
        target.set(key, value);
      }
      return {
        dispose(): void {
          for (const key of added) {
            target?.delete(key);
          }
        },
      };
    },
    t(source: string, vars?: Record<string, string | number>): string {
      return format(dictionaries.get(locale)?.get(source) ?? source, vars);
    },
    getLocale(): string {
      return locale;
    },
    locales(): LocaleInfo[] {
      return [{ code: locale, name: locale }];
    },
    setLocale,
    registerLocale(): Disposable {
      return { dispose(): void {} };
    },
    onChanged(callback: (locale: string) => void): Disposable {
      listeners.add(callback);
      return {
        dispose(): void {
          listeners.delete(callback);
        },
      };
    },
  };

  ctx.i18n = i18n;
  const disposable = initI18n(ctx);
  return { i18n, setLocale, dispose: () => disposable.dispose() };
}
