import { describe, expect, it } from "vitest";
import { batches, cleanBirthday, cleanEmail, cleanPhone, guessMapping, isSpreadsheetBinary, mappingUsable, parseCsv, prepare, skippedCsv, toSheet } from "./clientImport";

const SQUARE = `\uFEFFReference ID,First Name,Last Name,Email Address,Phone Number,Nickname,Birthday,Memo
,Mai,Tran,MAI@EXAMPLE.COM,(408) 555-0123,Maimai,1990-05-14,"Likes almond, short"
,Rosa,Diaz,,+1 408-555-0199,,0000-12-02,
,Mai,Tran,,408.555.0123,,,"Allergic to ""gel"" glue"
,,,,,,,
,,,,12,,,
,Kim,Le,kim@,555-0100,,13/40,
`;

const VAGARO = "First Name\tLast Name\tEmail\tDay Phone\tCell Phone\tBirthday\tNotes\r\nTrang\tNguyen\tt@x.co\t(650) 555-0000\t650-555-0101\tMay 3\tVIP\r\n";

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, new lines in quotes, tabs, BOM", () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi"""\n"two\nlines",z')).toEqual([["a", "b"], ["x, y", 'he said "hi"'], ["two\nlines", "z"]]);
    expect(parseCsv("a\tb\r\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(toSheet(SQUARE).head[0]).toBe("Reference ID");
    expect(toSheet("\n\na,b\n1,2\n\n").rows).toEqual([["1", "2"]]);
  });
});

describe("guessMapping", () => {
  it("knows Square columns, ignores Nickname as the name", () => {
    const m = guessMapping(toSheet(SQUARE).head);
    expect(m).toMatchObject({ first: 1, last: 2, email: 3, phone: 4, birthday: 6, notes: 7, name: -1 });
  });
  it("knows Vagaro columns and prefers the cell phone", () => {
    const m = guessMapping(toSheet(VAGARO).head);
    expect(m.phone).toBe(4);
    expect(mappingUsable(m)).toBe(true);
  });
  it("a file with no name or phone column is not usable", () => {
    expect(mappingUsable(guessMapping(["Visits", "Total"]))).toBe(false);
  });
});

describe("clean values", () => {
  it("phones: US 10 digits only", () => {
    expect(cleanPhone("(408) 555-0123")).toBe("+14085550123");
    expect(cleanPhone("1-408-555-0123")).toBe("+14085550123");
    expect(cleanPhone("555-0100")).toBeNull();
    expect(cleanPhone("0123456789")).toBeNull();
  });
  it("emails", () => {
    expect(cleanEmail(" MAI@Example.com ")).toBe("mai@example.com");
    expect(cleanEmail("kim@")).toBeNull();
  });
  it("birthdays in many shapes, year 2000 when unknown", () => {
    expect(cleanBirthday("1990-05-14")).toBe("1990-05-14");
    expect(cleanBirthday("0000-12-02")).toBe("2000-12-02");
    expect(cleanBirthday("--03-09")).toBe("2000-03-09");
    expect(cleanBirthday("5/14/1990")).toBe("1990-05-14");
    expect(cleanBirthday("05/14/90")).toBe("1990-05-14");
    expect(cleanBirthday("5/14")).toBe("2000-05-14");
    expect(cleanBirthday("May 3")).toBe("2000-05-03");
    expect(cleanBirthday("14 May 1990")).toBe("1990-05-14");
    expect(cleanBirthday("2/29/1991")).toBe("2000-02-29");
    expect(cleanBirthday("13/40")).toBeNull();
    expect(cleanBirthday("")).toBeNull();
  });
});

describe("prepare", () => {
  it("cleans, merges repeats, says why a row is skipped", () => {
    const s = toSheet(SQUARE);
    const p = prepare(s, guessMapping(s.head));
    expect(p.rows.map((r) => r.name)).toEqual(["Mai Tran", "Rosa Diaz", "Kim Le"]);
    expect(p.rows[0]).toMatchObject({ phone: "+14085550123", email: "mai@example.com", birthday: "1990-05-14" });
    expect(p.rows[0].notes).toBe('Likes almond, short\nAllergic to "gel" glue');
    expect(p.merged).toBe(1);
    expect(p.badPhone).toBe(1); // Kim's 7-digit number
    expect(p.noPhone).toBe(1);
    expect(p.rows[2]).toMatchObject({ email: null, birthday: null });
    expect(p.skipped).toEqual([{ line: 6, why: "noNameOrPhone" }]);
    expect(skippedCsv(s, p.skipped).split("\n")).toHaveLength(2);
  });
  it("Vagaro tab file", () => {
    const s = toSheet(VAGARO);
    const p = prepare(s, guessMapping(s.head));
    expect(p.rows[0]).toMatchObject({ name: "Trang Nguyen", phone: "+16505550101", birthday: "2000-05-03", notes: "VIP" });
  });
});

describe("helpers", () => {
  it("batches + binary spreadsheets", () => {
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(isSpreadsheetBinary("Clients.XLSX")).toBe(true);
    expect(isSpreadsheetBinary("clients.csv")).toBe(false);
  });
});
