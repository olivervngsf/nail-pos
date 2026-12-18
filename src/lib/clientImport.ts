// Client list import (Dec 18): a salon moving from Square, Vagaro or any spreadsheet brings its clients along.
// Pure rules only (no screen, no database): read the CSV, guess which column is which, clean each row, and merge
// repeats inside the file. The server (`client_import`) then matches against clients already on file by phone.
//
// Honest rules (H-rules): text permission is NEVER copied (we can't prove the client said yes to US), nothing on file
// is renamed, and every row that can't come in says why.

export type Field = "first" | "last" | "name" | "phone" | "email" | "birthday" | "notes";
export const FIELDS: Field[] = ["name", "first", "last", "phone", "email", "birthday", "notes"];
export type Mapping = Record<Field, number>; // column index, -1 = not in the file

export type Sheet = { head: string[]; rows: string[][] };
export type CleanRow = { line: number; name: string; phone: string | null; email: string | null; birthday: string | null; notes: string };
export type Skip = { line: number; why: "noNameOrPhone" };
export type Prepared = {
  rows: CleanRow[];          // ready to send, one per client
  skipped: Skip[];           // rows that can't come in
  merged: number;            // repeats inside the file folded into one client
  badPhone: number;          // phone wasn't a 10-digit US number: client comes in by name only
  noPhone: number;           // came in with a name but no phone
};

export const MAX_ROWS = 5000;
export const BATCH = 250;

/* ---------- 1. read the file ---------- */

/** CSV / TSV / semicolon file → rows of cells. Quotes, "" inside quotes, new lines inside quotes, BOM, CRLF. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.slice(0, Math.max(0, src.search(/\r?\n/)) || src.length);
  const count = (c: string) => firstLine.split(c).length - 1;
  const sep = [",", "\t", ";"].reduce((a, b) => (count(b) > count(a) ? b : a), ",");
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); }
  return out;
}
const blank = (r: string[]) => r.every((c) => c.trim() === "");

/** First non-empty row = the column names. */
export function toSheet(text: string): Sheet {
  const all = parseCsv(text);
  while (all.length && blank(all[0])) all.shift();
  while (all.length && blank(all[all.length - 1])) all.pop();
  const [head = [], ...rows] = all; // blank rows in the middle stay, so "row 6" matches the owner's file
  return { head: head.map((h) => h.trim()), rows };
}

/** Excel / Numbers files are zipped, not text: the screen asks for "Save as CSV" instead of reading garbage. */
export const isSpreadsheetBinary = (fileName: string) => /\.(xlsx|xls|numbers|ods)$/i.test(fileName);

/* ---------- 2. which column is which ---------- */

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");
// Square: First Name, Last Name, Email Address, Phone Number, Birthday, Memo.
// Vagaro: First Name, Last Name, Email, Cell Phone / Mobile Phone, Day Phone, Birthday, Notes.
// Anything else: Name, Client, Customer, Phone, Mobile, E-mail, DOB, Notes…
const GUESS: Record<Field, string[]> = {
  first: ["firstname", "first", "givenname", "fname"],
  last: ["lastname", "last", "surname", "familyname", "lname"],
  name: ["name", "fullname", "clientname", "customername", "client", "customer", "displayname", "nickname"],
  // Best first: a cell phone gets the texts.
  phone: ["cellphone", "mobilephone", "mobile", "cell", "mobilenumber", "cellnumber", "phonenumber", "phone", "telephone", "tel", "dayphone", "homephone", "primaryphone", "workphone", "nightphone"],
  email: ["emailaddress", "email", "mail", "emailaddr"],
  birthday: ["birthday", "birthdate", "dateofbirth", "dob", "bday"],
  notes: ["notes", "note", "memo", "comments", "comment", "clientnotes", "customernotes"],
};

export function guessMapping(head: string[]): Mapping {
  const h = head.map(norm);
  const m = {} as Mapping;
  for (const f of FIELDS) {
    m[f] = -1;
    for (const want of GUESS[f]) { const i = h.indexOf(want); if (i >= 0) { m[f] = i; break; } }
  }
  // Both a full name AND first/last: first/last wins (Square's "Nickname" is not the client's name).
  if (m.first >= 0 && m.name >= 0 && norm(head[m.name]) === "nickname") m.name = -1;
  return m;
}

/** The file has nothing we can use as a name or a phone: the screen asks the person to pick columns. */
export const mappingUsable = (m: Mapping) => m.phone >= 0 || m.name >= 0 || m.first >= 0 || m.last >= 0;

/* ---------- 3. clean one value ---------- */

/** US numbers only (the salons are in the US): "(408) 555-0123", "1-408-555-0123", "+14085550123" → "+14085550123". */
export function cleanPhone(v: string): string | null {
  const d = (v ?? "").replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  if (ten.length !== 10 || /^[01]/.test(ten)) return null;
  return `+1${ten}`;
}

export const cleanEmail = (v: string): string | null => {
  const e = (v ?? "").trim().toLowerCase();
  return /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/.test(e) ? e : null;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const okDay = (m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Birthday → "YYYY-MM-DD" (year 2000 when unknown, like the client page). Only month + day matter. */
export function cleanBirthday(v: string): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  let y = 2000, m = 0, d = 0, r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +r[1] || 2000; m = +r[2]; d = +r[3]; }          // 1990-05-14, 0000-05-14
  else if ((r = s.match(/^--(\d{1,2})-?(\d{1,2})$/))) { m = +r[1]; d = +r[2]; }                           // --05-14
  else if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/))) {                               // 5/14/1990, 05/14
    m = +r[1]; d = +r[2];
    if (r[3]) y = r[3].length === 2 ? (+r[3] > 30 ? 1900 : 2000) + +r[3] : +r[3];
  } else if ((r = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i))) {                     // May 14, 1990
    m = MONTHS.indexOf(r[1].toLowerCase()) + 1; d = +r[2]; if (r[3]) y = +r[3];
  } else if ((r = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/i))) {                       // 14 May 1990
    d = +r[1]; m = MONTHS.indexOf(r[2].toLowerCase()) + 1; if (r[3]) y = +r[3];
  } else return null;
  if (!okDay(m, d)) return null;
  if (y < 1900 || y > new Date().getFullYear()) y = 2000;
  if (m === 2 && d === 29) y = 2000; // a leap day needs a leap year
  return `${y}-${pad(m)}-${pad(d)}`;
}

const cleanName = (v: string) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

/* ---------- 4. the whole file ---------- */

export function prepare(sheet: Sheet, m: Mapping): Prepared {
  const at = (r: string[], f: Field) => (m[f] >= 0 ? (r[m[f]] ?? "").trim() : "");
  const out: CleanRow[] = [];
  const byPhone = new Map<string, CleanRow>();
  const byName = new Map<string, CleanRow>();
  const skipped: Skip[] = [];
  let merged = 0, badPhone = 0, noPhone = 0;
  sheet.rows.slice(0, MAX_ROWS).forEach((r, i) => {
    const line = i + 2; // row 1 = column names
    const name = cleanName(at(r, "name") || [at(r, "first"), at(r, "last")].filter(Boolean).join(" "));
    const rawPhone = at(r, "phone");
    const phone = cleanPhone(rawPhone);
    const email = cleanEmail(at(r, "email"));
    const row: CleanRow = { line, name, phone, email, birthday: cleanBirthday(at(r, "birthday")), notes: at(r, "notes").slice(0, 1000) };
    if (blank(r)) return; // an empty line is not a client
    if (!name && !phone) { skipped.push({ line, why: "noNameOrPhone" }); return; }
    // Same client twice in the file (same phone, or same name with no phone): one client, empty details filled in.
    const same = phone ? byPhone.get(phone) : byName.get(name.toLowerCase());
    if (same) {
      merged++;
      same.name ||= row.name; same.email ??= row.email; same.birthday ??= row.birthday;
      if (row.notes && !same.notes.includes(row.notes)) same.notes = [same.notes, row.notes].filter(Boolean).join("\n").slice(0, 1000);
      return;
    }
    if (rawPhone && !phone) badPhone++;
    if (!phone) noPhone++;
    out.push(row);
    if (phone) byPhone.set(phone, row); else byName.set(name.toLowerCase(), row);
  });
  return { rows: out, skipped, merged, badPhone, noPhone };
}

/** Rows over the limit are left out and the screen says so. */
export const overLimit = (sheet: Sheet) => Math.max(0, sheet.rows.length - MAX_ROWS);

/** Send in small pieces so a slow connection never loses the whole file. */
export function batches<T>(rows: T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** What the server sends back per batch, added up. */
export type ImportResult = { added: number; matched: number; filled: number };
export const addResults = (a: ImportResult, b: ImportResult): ImportResult =>
  ({ added: a.added + b.added, matched: a.matched + b.matched, filled: a.filled + b.filled });
export const NO_RESULT: ImportResult = { added: 0, matched: 0, filled: 0 };

/** Skipped rows as a small CSV the owner can fix and import again. */
export function skippedCsv(sheet: Sheet, skipped: Skip[]): string {
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [sheet.head.map(q).join(",")];
  for (const s of skipped) { const r = sheet.rows[s.line - 2]; if (r) lines.push(r.map(q).join(",")); }
  return lines.join("\n");
}
