import { describe, expect, it } from "vitest";
import {
  MAX_IMPORT_ROWS,
  detectDelimiter,
  isValidEmail,
  normalizeDate,
  parseCsv,
  parseDoctorsCsv,
} from "../doctors-csv";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and BOM", () => {
    const text = '﻿a,b\r\n"x, y","say ""hi"""\r\n';
    expect(parseCsv(text)).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });
  it("supports a lone CR, embedded newlines and a missing final newline", () => {
    expect(parseCsv('a,b\r"l1\nl2",c')).toEqual([
      ["a", "b"],
      ["l1\nl2", "c"],
    ]);
  });
  it("keeps blank rows so row numbers match the file", () => {
    expect(parseCsv("a\n\nb")).toEqual([["a"], [""], ["b"]]);
  });
  it("uses a custom delimiter", () => {
    expect(parseCsv("a;b", ";")).toEqual([["a", "b"]]);
  });
});

describe("detectDelimiter", () => {
  it("picks the most frequent delimiter in the header", () => {
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a\tb")).toBe("\t");
    expect(detectDelimiter("a,b,c;d")).toBe(",");
  });
  it("defaults to comma", () => {
    expect(detectDelimiter("single")).toBe(",");
    expect(detectDelimiter("")).toBe(",");
  });
});

describe("normalizeDate", () => {
  it("accepts ISO and Israeli formats", () => {
    expect(normalizeDate("2024-07-01")).toBe("2024-07-01");
    expect(normalizeDate("1/7/2024")).toBe("2024-07-01");
    expect(normalizeDate("01.07.2024")).toBe("2024-07-01");
  });
  it("rejects impossible or malformed dates", () => {
    expect(normalizeDate("2024-02-30")).toBeNull();
    expect(normalizeDate("31/04/2024")).toBeNull();
    expect(normalizeDate("July 1")).toBeNull();
  });
});

describe("isValidEmail", () => {
  it("validates basic shape and length", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("no-at.com")).toBe(false);
    expect(isValidEmail("a b@c.com")).toBe(false);
    expect(isValidEmail("a@" + "b".repeat(200) + ".com")).toBe(false);
  });
});

describe("parseDoctorsCsv", () => {
  it("parses a valid file with English headers", () => {
    const csv = "full_name,email,phone,residency_year,start_date\nDana Cohen,Dana@Example.com,050-1,4,2023-07-01\nLior Levi,lior@example.com,,,";
    const { rows, issues } = parseDoctorsCsv(csv);
    expect(issues).toEqual([]);
    expect(rows).toEqual([
      { full_name: "Dana Cohen", email: "dana@example.com", phone: "050-1", residency_year: 4, start_date: "2023-07-01" },
      { full_name: "Lior Levi", email: "lior@example.com", phone: null, residency_year: null, start_date: null },
    ]);
  });

  it("understands Hebrew headers and semicolon delimiters", () => {
    const csv = "שם מלא;אימייל;שנת התמחות\nדנה כהן;dana@example.com;3";
    const { rows, issues } = parseDoctorsCsv(csv);
    expect(issues).toEqual([]);
    expect(rows[0]).toMatchObject({ full_name: "דנה כהן", email: "dana@example.com", residency_year: 3 });
  });

  it("works with only the required columns and ignores unknown ones", () => {
    const { rows, issues } = parseDoctorsCsv("Name,E-Mail,Shoe size\nA B,a@b.co,42");
    expect(issues).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it("reports an empty file", () => {
    expect(parseDoctorsCsv("").issues[0]?.message).toMatch(/empty/i);
    expect(parseDoctorsCsv(" , \n").issues[0]?.message).toMatch(/empty/i);
  });

  it("requires name and email columns", () => {
    const r = parseDoctorsCsv("phone\n050");
    expect(r.rows).toEqual([]);
    expect(r.issues[0]?.message).toMatch(/name column and an email column/);
  });

  it("reports a header-only file", () => {
    expect(parseDoctorsCsv("name,email\n").issues[0]?.message).toMatch(/No data rows/);
  });

  it("collects row-level problems with file row numbers", () => {
    const csv = [
      "name,email,residency_year,start_date,phone",
      "A,bad,9,31/02/2024," + "9".repeat(41),
      ",x",
      "Ok Name,ok@x.co,2,,",
      "Dup Name,OK@x.co,,,",
    ].join("\n");
    const { rows, issues } = parseDoctorsCsv(csv);
    expect(rows.map((r) => r.email)).toEqual(["ok@x.co"]);
    const msgs = issues.map((i) => `${i.row}:${i.message}`);
    expect(msgs).toContain("2:Name must be 2 to 120 characters.");
    expect(msgs).toContain('2:Invalid email "bad".');
    expect(msgs).toContain("2:Residency year must be a number from 1 to 8.");
    expect(msgs).toContain('2:Invalid start date "31/02/2024".');
    expect(msgs).toContain("2:Phone is too long.");
    expect(msgs.some((m) => m.startsWith("3:"))).toBe(true);
    expect(msgs).toContain("5:Duplicate email ok@x.co (first used on row 4).");
  });

  it("skips blank lines between data rows", () => {
    const { rows, issues } = parseDoctorsCsv("name,email\nAa,a@b.co\n\nBb,b@b.co");
    expect(issues).toEqual([]);
    expect(rows).toHaveLength(2);
  });

  it("caps the number of rows", () => {
    const lines = ["name,email"];
    for (let i = 0; i <= MAX_IMPORT_ROWS; i++) lines.push(`Doc ${i},d${i}@x.co`);
    const { rows, issues } = parseDoctorsCsv(lines.join("\n"));
    expect(rows).toHaveLength(MAX_IMPORT_ROWS);
    expect(issues.at(-1)?.message).toMatch(/Too many rows/);
  });
});
