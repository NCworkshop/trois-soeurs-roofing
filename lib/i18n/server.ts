import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { htmlLangFor, LOCALE_COOKIE, parseLocale, type Locale } from "./locale";
import { translate, type Translator } from "./translate";

export const getLocale = cache(async (): Promise<Locale> => {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
});

export const getI18n = cache(async (): Promise<{ locale: Locale; t: Translator; htmlLang: "fr-CA" | "en-CA" }> => {
  const locale = await getLocale();
  const t: Translator = (key, vars) => translate(locale, key, vars);

  return { locale, t, htmlLang: htmlLangFor(locale) };
});
