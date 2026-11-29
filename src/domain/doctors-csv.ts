// Pure CSV parsing and validation for the doctor import. Runs in the browser
// (live preview) and on the server (authoritative), so it must stay framework-free.

export type DoctorRow = {
  full_name: string;
  email: string;
  phone: string | null;
  residency_year: number | null;
  start_date: string | null; // YYYY-MM-DD
};

export type CsvIssue = { row: number; message: string };

export type DoctorsCsvResult = { rows: DoctorRow[]; issues: CsvIssue[] };

export const MAX_IMPORT_ROWS = 500;

const HEADER_ALIASES: Record<keyof DoctorRow, readonly string[]> = {
  full_name: ["full_name", "fullname", "name", "doctor", "doctor_name", "שם", "שם_מלא"],
  email: ["email", "e_mail", "mail", "אימייל", "מייל", "דואר_אלקטרוני"],
  phone: ["phone", "mobile", "tel", "telephone", "טלפון", "נייד"],
  residency_year: ["residency_year", "year", "residency", "שנת_התמחות", "שנה"],
  start_date: ["start_date", "start", "תאריך_התחלה"],
};

/** Minimal RFC 4180 parser: quotes, escaped quotes, CRLF, BOM. Keeps blank rows so row numbers match the file. */
export function parseCsv(input: string, delimiter = ","): string[][] {
  const text = input.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Excel in Hebrew locales saves CSV with semicolons; pick whichever delimiter the header line uses most. */
export function detectDelimiter(text: string): string {
  const header = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  const counts: [string, number][] = [",", ";", "\t"].map((d) => [d, header.split(d).length - 1]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0]![1] > 0 ? counts[0]![0] : ",";
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/** Accepts YYYY-MM-DD or the Israeli D/M/YYYY and D.M.YYYY. Returns ISO date or null if not a real date. */
export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const il = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else if (il) {
    d = Number(il[1]);
    m = Number(il[2]);
    y = Number(il[3]);
  } else {
    return null;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(s: string): boolean {
  return s.length <= 200 && EMAIL_RE.test(s);
}

export function parseDoctorsCsv(text: string): DoctorsCsvResult {
  const issues: CsvIssue[] = [];
  const table = parseCsv(text, detectDelimiter(text));
  const headerRow = table[0];
  if (!headerRow || headerRow.every((h) => h.trim() === "")) {
    return { rows: [], issues: [{ row: 1, message: "The file is empty." }] };
  }

  const index: Partial<Record<keyof DoctorRow, number>> = {};
  headerRow.forEach((h, i) => {
    const key = normalizeHeader(h);
    for (const field of Object.keys(HEADER_ALIASES) as (keyof DoctorRow)[]) {
      if (index[field] === undefined && HEADER_ALIASES[field].includes(key)) index[field] = i;
    }
  });

  if (index.full_name === undefined || index.email === undefined) {
    return {
      rows: [],
      issues: [{ row: 1, message: "Header row must include a name column and an email column." }],
    };
  }

  const cell = (r: string[], field: keyof DoctorRow): string => {
    const i = index[field];
    return i === undefined ? "" : (r[i] ?? "").trim();
  };

  const rows: DoctorRow[] = [];
  const seen = new Map<string, number>();
  let dataRows = 0;

  for (let n = 1; n < table.length; n++) {
    const r = table[n]!;
    if (r.every((f) => f.trim() === "")) continue;
    dataRows++;
    const rowNo = n + 1;

    if (dataRows > MAX_IMPORT_ROWS) {
      issues.push({ row: rowNo, message: `Too many rows (maximum ${MAX_IMPORT_ROWS}).` });
      break;
    }

    const before = issues.length;
    const full_name = cell(r, "full_name");
    const email = cell(r, "email").toLowerCase();
    const phone = cell(r, "phone");
    const yearRaw = cell(r, "residency_year");
    const dateRaw = cell(r, "start_date");

    if (full_name.length < 2 || full_name.length > 120) {
      issues.push({ row: rowNo, message: "Name must be 2 to 120 characters." });
    }
    if (!isValidEmail(email)) {
      issues.push({ row: rowNo, message: `Invalid email "${email}".` });
    } else if (seen.has(email)) {
      issues.push({ row: rowNo, message: `Duplicate email ${email} (first used on row ${seen.get(email)}).` });
    } else {
      seen.set(email, rowNo);
    }

    let residency_year: number | null = null;
    if (yearRaw !== "") {
      if (/^[1-8]$/.test(yearRaw)) residency_year = Number(yearRaw);
      else issues.push({ row: rowNo, message: "Residency year must be a number from 1 to 8." });
    }

    let start_date: string | null = null;
    if (dateRaw !== "") {
      start_date = normalizeDate(dateRaw);
      if (start_date === null) issues.push({ row: rowNo, message: `Invalid start date "${dateRaw}".` });
    }

    if (phone.length > 40) issues.push({ row: rowNo, message: "Phone is too long." });

    if (issues.length === before) {
      rows.push({ full_name, email, phone: phone === "" ? null : phone, residency_year, start_date });
    }
  }

  if (rows.length === 0 && issues.length === 0) {
    issues.push({ row: 2, message: "No data rows found." });
  }
  return { rows, issues };
}
