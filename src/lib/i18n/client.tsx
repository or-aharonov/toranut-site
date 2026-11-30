"use client";

import { createContext, useContext, useMemo } from "react";
import { DICTS } from "./dicts";
import { makeTranslator, type Locale, type T } from "./translate";

const Ctx = createContext<{ locale: Locale; t: T }>({ locale: "he", t: makeTranslator("he", DICTS.he) });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeTranslator(locale, DICTS[locale]) }), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx).t;
export const useLocale = () => useContext(Ctx).locale;
