import type { Locale } from "./i18n";

function intlLocale(locale: Locale): "fr-CA" | "en-CA" {
  return locale === "en" ? "en-CA" : "fr-CA";
}

export function formatDateTime(date: Date, locale: Locale = "fr"): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Toronto",
  }).format(date);
}

export function formatMoney(cents: number, locale: Locale = "fr"): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: "CAD",
  }).format(cents / 100);
}

export function formatNumber(value: number, locale: Locale = "fr", digits = 0): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPitch(rise: number, locale: Locale = "fr"): string {
  return `${formatNumber(rise, locale, Number.isInteger(rise) ? 0 : 1)}/12`;
}

export function formatDays(days: number, locale: Locale = "fr"): string {
  return formatNumber(days, locale, Number.isInteger(days) ? 0 : 1);
}
