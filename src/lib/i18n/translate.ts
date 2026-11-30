// Tiny dependency-free i18n. English text is the key; Hebrew comes from a dictionary.
// Keys may hold {placeholders}. Messages built elsewhere (e.g. by the pure domain layer) are
// translated by matching them against the placeholder keys, so the domain never knows about locales.

export type Locale = "he" | "ar" | "en";
export const LOCALES: readonly Locale[] = ["he", "ar", "en"];

/** Names shown in the language picker, each in its own language. */
export const LOCALE_NAMES: Record<Locale, string> = { he: "עברית", ar: "العربية", en: "English" };

export const isRtl = (l: Locale) => l === "he" || l === "ar";

/** BCP 47 tag for Intl / toLocaleString. */
export const INTL_TAG: Record<Locale, string> = { he: "he-IL", ar: "ar", en: "en-GB" };
export const DEFAULT_LOCALE: Locale = "he";
export const LOCALE_COOKIE = "toranut-locale";

export type Vars = Record<string, string | number>;

export function isLocale(v: unknown): v is Locale {
  return v === "he" || v === "ar" || v === "en";
}

function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

type Pattern = { re: RegExp; names: string[]; he: string };

export function compilePatterns(dict: Readonly<Record<string, string>>): Pattern[] {
  const out: Pattern[] = [];
  for (const [en, he] of Object.entries(dict)) {
    if (!/\{\w+\}/.test(en)) continue;
    const names: string[] = [];
    const src = en
      .split(/(\{\w+\})/)
      .map((part) => {
        const m = /^\{(\w+)\}$/.exec(part);
        if (m) {
          names.push(m[1]!);
          return "(.+?)";
        }
        return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("");
    out.push({ re: new RegExp(`^${src}$`, "s"), names, he });
  }
  // Longer literal text first so the most specific pattern wins.
  return out.sort((a, b) => b.re.source.length - a.re.source.length);
}

export function makeTranslator(locale: Locale, dict: Readonly<Record<string, string>>) {
  const patterns = locale !== "en" ? compilePatterns(dict) : [];
  return function t(key: string, vars?: Vars): string {
    if (locale === "en") return fill(key, vars);
    const exact = dict[key];
    if (exact !== undefined) return fill(exact, vars);
    if (!vars) {
      for (const p of patterns) {
        const m = p.re.exec(key);
        if (m) return fill(p.he, Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]!])));
      }
    }
    return fill(key, vars);
  };
}

export type T = ReturnType<typeof makeTranslator>;
