import { AR } from "./ar";
import { HE } from "./he";
import type { Locale } from "./translate";

/** English is the source text, so it has no dictionary. */
export const DICTS: Record<Locale, Readonly<Record<string, string>>> = { he: HE, ar: AR, en: {} };
