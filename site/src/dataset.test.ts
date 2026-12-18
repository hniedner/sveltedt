import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { syntheticRows } from "./dataset.ts";
import { FIRST, LAST, OFFICES, POSITIONS } from "./staff.ts";

// The dataset's tests. The 50,000 rows are built once for the file.
let rows: ReturnType<typeof syntheticRows>;
beforeAll(() => {
  rows = syntheticRows(50_000);
});

// The 16 fields, sorted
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

// The digest of the 50,000 rows as pinned by DATA-01, from the first green run on 2026-12-07 (PST); checked by hand
// to be the same under TZ=UTC, Pacific/Kiritimati and America/Los_Angeles. The rows are written with their fields in
// sorted order, so moving a field in the module does not change it; editing the staff's lists in staff.ts does, as
// they feed the names, positions and offices. Changing it means re-recording the backend fixture sets (PRD-W11).
const PINNED_DIGEST =
  "b972abedd7b8fd9d542c48b7a40e54ebe236afbb715d5d629f71d1a8a756bce4";

const digest = (value: readonly object[]): string =>
  createHash("sha256").update(JSON.stringify(value, SIXTEEN)).digest("hex");

const hasWhitespace = (text: string): boolean => /\s/.test(text);
// Markup-looking, seen from outside: holds `<`, `&` or `{`.
const markupLooking = (text: string): boolean => /[<&{]/.test(text);

// @spec("DATA-01")
describe("DATA-01 the same rows for the same count", () => {
  it("DATA-01: two calls for 50,000 rows give equal rows", () => {
    const again = syntheticRows(50_000);
    expect(again).not.toBe(rows);
    expect(again).toEqual(rows);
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

// @spec("DATA-02")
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

  it("DATA-02: syntheticRows(100_000) gives 100,000 rows, the first 50,000 of them the 50,000", () => {
    const more = syntheticRows(100_000);
    expect(more).toHaveLength(100_000);
    expect(more.slice(0, 50_000)).toEqual(rows);
  });

  for (const count of [-1, 1.5, 100_001, Number.NaN])
    it(`DATA-02: syntheticRows(${count}) is a RangeError`, () => {
      expect(() => syntheticRows(count)).toThrow(RangeError);
    });
});

// @spec("DATA-03")
describe("DATA-03 sixteen fields of their kinds", () => {
  // The values each field takes, from the minimum to the maximum seen, for the range checks
  const span = (values: readonly number[]): [number, number] => [
    Math.min(...values),
    Math.max(...values),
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

  // The module's fixed lists, written out: every word is from its list and every word of the list occurs
  const LISTS = {
    department: [
      "Engineering",
      "Finance",
      "Legal",
      "Marketing",
      "Operations",
      "Research",
      "Sales",
      "Support",
    ],
    status: ["active", "left", "on leave"],
    team: [
      "Amber",
      "Birch",
      "Cedar",
      "Delta",
      "Ember",
      "Fjord",
      "Garnet",
      "Harbor",
    ],
    region: [
      "Central",
      "Coastal",
      "East",
      "Highland",
      "North",
      "South",
      "West",
    ],
  } as const;

  it("DATA-03: every department, status, team and region is from its list", () => {
    for (const [field, list] of Object.entries(LISTS))
      expect(
        [
          ...new Set(rows.map((row) => row[field as keyof typeof LISTS])),
        ].sort(),
      ).toEqual(list);
  });

  it("DATA-03: every number is within its range, and the range's ends occur", () => {
    for (const row of rows) {
      expect(Number.isInteger(row.age)).toBe(true);
      expect(Number.isInteger(row.salary)).toBe(true);
      expect(Number.isInteger(row.extension)).toBe(true);
      expect(Math.round(row.rating * 10) / 10).toBe(row.rating);
    }
    expect(span(rows.map((row) => row.age))).toEqual([18, 70]);
    expect(span(rows.map((row) => row.salary))).toEqual([30_000, 250_000]);
    expect(span(rows.map((row) => row.extension))).toEqual([1000, 9999]);
    expect(span(rows.map((row) => row.rating))).toEqual([0, 5]);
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
    const parts = (index: number): number[] =>
      rows.map((row) => Number(row.start.split("-")[index]));
    expect(span(parts(0))).toEqual([2000, 2025]);
    expect(span(parts(2))).toEqual([1, 28]);
  });

  it("DATA-03: every email is the lower-case name with a dot, a dot, the row number and a reserved domain", () => {
    rows.forEach((row, i) => {
      // Whole addresses, not a pattern: an unescaped dot of the name would match any character
      const local = `${row.name.toLowerCase().replace(" ", ".")}.${String(i + 1)}`;
      expect(
        ["com", "org", "net"].map((domain) => `${local}@example.${domain}`),
      ).toContain(row.email);
    });
  });
});

// @spec("DATA-04")
describe("DATA-04 long values, markup-looking texts and the JSON round trip", () => {
  it("DATA-04: the 516 notes of rows 0, 97, 194 and so on are 120 to 400 letters; every other is a short phrase", () => {
    const long = rows.flatMap((row, i) =>
      row.note.length >= 120 && !hasWhitespace(row.note) ? [i] : [],
    );
    expect(long).toHaveLength(516);
    rows.forEach((row, i) => {
      if (i % 97 === 0) expect(row.note).toMatch(/^[A-Za-z]{120,400}$/);
      else {
        expect(hasWhitespace(row.note)).toBe(true);
        expect(row.note.length).toBeLessThan(120);
      }
    });
  });

  it("DATA-04: the 3,847 labels of rows 0, 13, 26 and so on are markup-looking; every other is a word", () => {
    const markup = rows.flatMap((row, i) =>
      markupLooking(row.label) ? [i] : [],
    );
    expect(markup).toHaveLength(3847);
    rows.forEach((row, i) => {
      if (i % 13 === 0) expect(markupLooking(row.label)).toBe(true);
      else expect(row.label).toMatch(/^[a-z]+$/);
    });
  });

  it("DATA-04: the rows deep-equal their JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(rows))).toStrictEqual(rows);
  });
});
