import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { syntheticRows } from "./dataset.ts";
import { FIRST, LAST, OFFICES, POSITIONS } from "./staff.ts";

// The dataset's tests (spec/site.md, section 13). The 50,000 rows are built once for the file.
let rows: ReturnType<typeof syntheticRows>;
beforeAll(() => {
  rows = syntheticRows(50_000);
});

// The digest of the 50,000 rows as pinned by DATA-01, taken from the first green run (2026-12-08) and the same under
// UTC, Pacific/Kiritimati and America/Los_Angeles. Changing it means re-recording the backend fixture sets (PRD-W11).
const PINNED_DIGEST =
  "df19bebdf2502d342aca15c193cb7d17cdc0d640e9dcc9621e07503422f417ce";

const digest = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

const hasWhitespace = (text: string): boolean => /\s/.test(text);
// Markup-looking, seen from outside: holds `<`, `&` or `{` and is not a plain letter word.
const markupLooking = (text: string): boolean =>
  /[<&{]/.test(text) && !/^[A-Za-z]+$/.test(text);

describe("DATA-01 the same rows for the same count", () => {
  it("DATA-01: two calls for 50,000 rows give equal rows", () => {
    expect(syntheticRows(50_000)).toEqual(rows);
  });

  it("DATA-01: row 0 has id p000001, an unbroken note of 120 to 400 characters and a markup-looking label", () => {
    const row = rows[0];
    expect(row?.id).toBe("p000001");
    expect(hasWhitespace(String(row?.note))).toBe(false);
    expect(String(row?.note).length).toBeGreaterThanOrEqual(120);
    expect(String(row?.note).length).toBeLessThanOrEqual(400);
    expect(markupLooking(String(row?.label))).toBe(true);
  });

  it("DATA-01: the digest of the 50,000 rows equals the pinned value", () => {
    expect(digest(rows)).toBe(PINNED_DIGEST);
  });
});

describe("DATA-02 the row count", () => {
  const table: [number, number][] = [
    [10_000, 10_000],
    [1, 1],
    [0, 0],
  ];
  for (const [count, length] of table)
    it(`DATA-02: syntheticRows(${count}) gives the first ${length} rows of the 50,000`, () => {
      expect(syntheticRows(count)).toEqual(rows.slice(0, length));
    });

  it("DATA-02: syntheticRows(100_000) gives 100,000 rows", () => {
    expect(syntheticRows(100_000)).toHaveLength(100_000);
  });

  for (const count of [-1, 1.5, 100_001, Number.NaN])
    it(`DATA-02: syntheticRows(${count}) is a RangeError`, () => {
      expect(() => syntheticRows(count)).toThrow(RangeError);
    });
});

describe("DATA-03 sixteen fields of their kinds", () => {
  const SIXTEEN = [
    "age",
    "department",
    "email",
    "extension",
    "id",
    "label",
    "name",
    "note",
    "office",
    "position",
    "rating",
    "region",
    "salary",
    "start",
    "status",
    "team",
  ];

  it("DATA-03: every row has exactly the 16 fields", () => {
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(SIXTEEN);
  });

  it("DATA-03: the ids are p000001 to p050000 in order", () => {
    rows.forEach((row, i) =>
      expect(row.id).toBe(`p${String(i + 1).padStart(6, "0")}`),
    );
  });

  it("DATA-03: every name is a first and a last name from the staff's lists", () => {
    const first = new Set<string>(FIRST);
    const last = new Set<string>(LAST);
    for (const row of rows) {
      const parts = row.name.split(" ");
      expect(parts).toHaveLength(2);
      expect(first.has(parts[0] ?? "")).toBe(true);
      expect(last.has(parts[1] ?? "")).toBe(true);
    }
  });

  it("DATA-03: every position and office is from the staff's lists", () => {
    const positions = new Set<string>(POSITIONS);
    const offices = new Set<string>(OFFICES);
    for (const row of rows) {
      expect(positions.has(row.position)).toBe(true);
      expect(offices.has(row.office)).toBe(true);
    }
  });

  it("DATA-03: department, team and region are non-empty words from a small fixed set, and status is one of three", () => {
    for (const field of ["department", "team", "region"] as const) {
      const seen = new Set(rows.map((row) => row[field]));
      expect(seen.size).toBeGreaterThan(0);
      expect(seen.size).toBeLessThanOrEqual(20);
      for (const value of seen) {
        expect(typeof value).toBe("string");
        expect(value.length).toBeGreaterThan(0);
      }
    }
    for (const row of rows)
      expect(["active", "on leave", "left"]).toContain(row.status);
  });

  it("DATA-03: every number is within its range", () => {
    for (const row of rows) {
      expect(Number.isInteger(row.age)).toBe(true);
      expect(row.age).toBeGreaterThanOrEqual(18);
      expect(row.age).toBeLessThanOrEqual(70);
      expect(Number.isInteger(row.salary)).toBe(true);
      expect(row.salary).toBeGreaterThanOrEqual(30_000);
      expect(row.salary).toBeLessThanOrEqual(250_000);
      expect(Number.isInteger(row.extension)).toBe(true);
      expect(row.extension).toBeGreaterThanOrEqual(1000);
      expect(row.extension).toBeLessThanOrEqual(9999);
      expect(row.rating).toBeGreaterThanOrEqual(0);
      expect(row.rating).toBeLessThanOrEqual(5);
      expect(Math.round(row.rating * 10) / 10).toBe(row.rating);
    }
  });

  it("DATA-03: every start is a valid ISO date from 2000-01-01 to 2025-12-28 with a day from 1 to 28", () => {
    for (const row of rows) {
      expect(row.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const [year, month, day] = row.start.split("-").map(Number);
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).toBeLessThanOrEqual(28);
      expect(year).toBeGreaterThanOrEqual(2000);
      expect(row.start >= "2000-01-01" && row.start <= "2025-12-28").toBe(true);
    }
  });

  it("DATA-03: every email is the lower-case name with a dot, a dot, the row number and a reserved domain", () => {
    rows.forEach((row, i) => {
      const local = row.name.toLowerCase().replace(" ", ".");
      expect(row.email).toMatch(
        new RegExp(`^${local}\\.${i + 1}@example\\.(com|org|net)$`),
      );
    });
  });
});

describe("DATA-04 long values, markup-looking texts and the JSON round trip", () => {
  it("DATA-04: 516 notes are unbroken text of 120 or more characters, in rows 0, 97, 194 and so on", () => {
    const long = rows.flatMap((row, i) =>
      row.note.length >= 120 && !hasWhitespace(row.note) ? [i] : [],
    );
    expect(long).toHaveLength(516);
    expect(long.every((i) => i % 97 === 0)).toBe(true);
  });

  it("DATA-04: 3,847 labels are markup-looking, in rows 0, 13, 26 and so on", () => {
    const markup = rows.flatMap((row, i) =>
      markupLooking(row.label) ? [i] : [],
    );
    expect(markup).toHaveLength(3847);
    expect(markup.every((i) => i % 13 === 0)).toBe(true);
  });

  it("DATA-04: the rows deep-equal their JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(rows))).toEqual(rows);
  });
});
