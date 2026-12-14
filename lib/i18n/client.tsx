"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import type { Locale } from "./locale";
import { translate, type Translator } from "./translate";

const LocaleContext = createContext<Locale>("fr");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT(): Translator {
  const locale = useLocale();

  return useCallback<Translator>((key, vars) => translate(locale, key, vars), [locale]);
}
