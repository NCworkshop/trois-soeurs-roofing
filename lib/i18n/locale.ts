export const LOCALE_COOKIE = "tc-locale";
export const LOCALE_MAX_AGE = 60 * 60 * 24 * 365;

export type Locale = "fr" | "en";

export function parseLocale(value: string | undefined | null): Locale {
  return value === "en" ? "en" : "fr";
}

export function htmlLangFor(locale: Locale): "fr-CA" | "en-CA" {
  return locale === "en" ? "en-CA" : "fr-CA";
}
