"use client";

import { createContext, useContext, useMemo } from "react";
import { HE } from "./he";
import { makeTranslator, type Locale, type T } from "./translate";

const Ctx = createContext<{ locale: Locale; t: T }>({ locale: "he", t: makeTranslator("he", HE) });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeTranslator(locale, HE) }), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx).t;
export const useLocale = () => useContext(Ctx).locale;
