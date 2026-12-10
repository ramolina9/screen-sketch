import { create } from "zustand";
import { es, type Messages } from "./es";
import { en } from "./en";
import { pt } from "./pt";

export type { Messages };
export type Locale = "es" | "en" | "pt";
export type LocalePreference = Locale | "system";

export const LOCALES: readonly Locale[] = ["es", "en", "pt"];
const STORAGE_KEY = "screen-sketch-locale";
const FALLBACK: Locale = "en";

const dictionaries: Record<Locale, Messages> = { es, en, pt };

/** Resuelve la preferencia a un idioma concreto; "system" mira `languages` en orden. */
export function resolveLocale(
  pref: LocalePreference,
  languages: readonly string[],
): Locale {
  if (pref !== "system") return pref;
  for (const lang of languages) {
    const base = lang.toLowerCase().split("-")[0];
    if (base === "es" || base === "en" || base === "pt") return base;
  }
  return FALLBACK;
}

function isPreference(v: unknown): v is LocalePreference {
  return v === "system" || v === "es" || v === "en" || v === "pt";
}

function readPreference(): LocalePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isPreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

interface LanguageSource {
  __SYSTEM_LANGUAGES__?: unknown;
  navigator?: { languages?: readonly string[]; language?: string };
}

function isStringList(v: unknown): v is readonly string[] {
  return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
}

/**
 * Idiomas preferidos del sistema, en orden. La fuente es la lista que Rust
 * inyecta antes de cargar la página (`NSLocale.preferredLanguages`), la misma
 * que usan el menú y la bandeja; `navigator` queda como respaldo (en WKWebView
 * suele traer solo el idioma de la app).
 */
export function systemLanguages(
  env: LanguageSource = globalThis as LanguageSource,
): readonly string[] {
  if (isStringList(env.__SYSTEM_LANGUAGES__)) return env.__SYSTEM_LANGUAGES__;
  const nav = env.navigator;
  if (!nav) return [];
  if (nav.languages?.length) return nav.languages;
  return [nav.language ?? ""].filter(Boolean);
}

interface LocaleState {
  preference: LocalePreference;
  locale: Locale;
  setPreference: (p: LocalePreference) => void;
}

export const useLocaleStore = create<LocaleState>((set) => {
  const preference = readPreference();
  return {
    preference,
    locale: resolveLocale(preference, systemLanguages()),
    setPreference: (p) => {
      try {
        localStorage.setItem(STORAGE_KEY, p);
      } catch {
        /* ignore */
      }
      set({ preference: p, locale: resolveLocale(p, systemLanguages()) });
    },
  };
});

/** Diccionario activo; re-renderiza al cambiar de idioma. */
export function useT(): Messages {
  return dictionaries[useLocaleStore((s) => s.locale)];
}

/** Diccionario de un idioma concreto. */
export function messagesFor(locale: Locale): Messages {
  return dictionaries[locale];
}

/** Diccionario activo sin hook (para `lib/` y callbacks). */
export function t(): Messages {
  return dictionaries[useLocaleStore.getState().locale];
}

/** Elige `one` u `other` según las reglas de plural del idioma. */
export function plural(
  locale: Locale,
  n: number,
  forms: { one: string; other: string },
): string {
  return new Intl.PluralRules(locale).select(n) === "one" ? forms.one : forms.other;
}
