import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AR } from "../ar";
import { HE } from "../he";
import { makeTranslator } from "../translate";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "__tests__" || n === "node_modules" ? [] : sourceFiles(p);
    return /\.tsx?$/.test(n) && !p.endsWith(join("i18n", "he.ts")) ? [p] : [];
  });
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort().join(",");

describe("Hebrew dictionary", () => {
  it("has an entry for every literal t(\"...\") key in the source", () => {
    const missing = new Set<string>();
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      for (const m of readFileSync(file, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        const key = m[1]!.replace(/\\"/g, '"');
        if (!(key in HE)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  for (const [name, dict] of [["Hebrew", HE], ["Arabic", AR]] as const) {
    it(`${name}: keeps the same placeholders as the English key`, () => {
      const bad = Object.entries(dict).filter(([en, tr]) => placeholders(en) !== placeholders(tr)).map(([en]) => en);
      expect(bad).toEqual([]);
    });

    it(`${name}: has no empty translations`, () => {
      expect(Object.entries(dict).filter(([, tr]) => tr.trim() === "")).toEqual([]);
    });
  }

  it("Arabic has exactly the same keys as Hebrew", () => {
    const he = Object.keys(HE);
    const ar = new Set(Object.keys(AR));
    expect(he.filter((k) => !ar.has(k))).toEqual([]);
    expect([...ar].filter((k) => !(k in HE))).toEqual([]);
  });
});

describe("makeTranslator", () => {
  const t = makeTranslator("he", HE);
  const en = makeTranslator("en", HE);

  it("returns English untouched for the en locale, filling placeholders", () => {
    expect(en("Imported {n} doctor(s).", { n: 3 })).toBe("Imported 3 doctor(s).");
  });
  it("translates exact keys and fills variables", () => {
    expect(t("Sign out")).toBe("התנתקות");
    expect(t("Imported {n} doctor(s).", { n: 3 })).toBe("יובאו 3 רופאים.");
  });
  it("translates already-formatted messages from the domain layer by pattern", () => {
    expect(t("Dr. Cohen would be on duty on consecutive days.")).toBe("Dr. Cohen יהיה תורן בימים רצופים.");
    expect(t("No doctor on duty on 2027-01-05.")).toBe("אין רופא תורן ב-2027-01-05.");
    expect(t("Too early: valid from 2027-01-03.")).toBe("מוקדם מדי: בתוקף מ-2027-01-03.");
  });
  it("picks the most specific pattern", () => {
    expect(t("Dana is on leave on this Friday.")).toBe("Dana בחופשה ביום שישי הזה.");
    expect(t("Dana is on leave on 2027-01-05, when this duty ends.")).toBe("Dana בחופשה ב-2027-01-05, כשהתורנות הזו מסתיימת.");
    expect(t("Dana is on leave on 2027-01-05.")).toBe("Dana בחופשה ב-2027-01-05.");
  });
  it("translates to Arabic, including pattern messages", () => {
    const ar = makeTranslator("ar", AR);
    expect(ar("Sign out")).toBe("تسجيل الخروج");
    expect(ar("Dana is on leave on 2027-01-05.")).toBe("Dana في إجازة بتاريخ 2027-01-05.");
  });
  it("falls back to the English text for unknown strings", () => {
    expect(t("Something new")).toBe("Something new");
  });
});
