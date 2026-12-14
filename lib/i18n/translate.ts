import { en } from "./en";
import { fr } from "./fr";
import type { Locale } from "./locale";
import type { MessageKey } from "./types";

const dictionaries = { fr, en } as const;

export type { MessageKey, Translator } from "./types";

/** Read one string from the selected dictionary. A missing key throws. There is no fallthrough. */
export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const value = key.split(".").reduce<unknown>((node, part) => {
    if (node !== null && typeof node === "object" && part in node) {
      return (node as Record<string, unknown>)[part];
    }

    return undefined;
  }, dictionaries[locale]);

  if (typeof value !== "string") {
    throw new Error(`Missing message (${locale}): ${key}`);
  }

  if (!vars) {
    return value;
  }

  return value.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}
