import { cookies } from "next/headers";
import { DICTS } from "./dicts";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, makeTranslator, type Locale } from "./translate";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** Translator for server components and server actions. */
export async function getT() {
  const locale = await getLocale();
  return makeTranslator(locale, DICTS[locale]);
}
