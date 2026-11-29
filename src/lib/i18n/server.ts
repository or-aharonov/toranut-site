import { cookies } from "next/headers";
import { HE } from "./he";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, makeTranslator, type Locale } from "./translate";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** Translator for server components and server actions. */
export async function getT() {
  return makeTranslator(await getLocale(), HE);
}
