// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  COLLATION_PAIRS,
  expectedOrders,
  show,
} from "../../../test/collation-pairs.ts";
import { EMPTY, READS_AS } from "../../../test/date-texts.ts";
import { takesLinearTime } from "../../../test/growth.ts";
import { createLocalQuery } from "./query.ts";
import type { DataTableQuery } from "../types.ts";
import type { LocalColumn, LocalQueryOptions } from "./query.ts";

// The order statements' examples: rows { id, v } named a, b, c, ... in the given order, the map { v: {} }, the
// locale 'en', the query { sort: [{ id: 'v', direction }], limit: 100 }
type Row = { id: string; v?: unknown; [key: string]: unknown };
type Direction = "asc" | "desc";

const letter = (i: number) => String.fromCharCode(97 + i);
const rowsOf = (values: readonly unknown[]): Row[] =>
  values.map((v, i) => ({ id: letter(i), v }));
const ids = (rows: readonly Row[]) => rows.map((row) => row.id);
const ofIds = (text: string) => text.split(" ");

// A JavaScript caller's value the types reject
const bad = <T>(value: unknown) => value as T;
const sortBy = (direction: Direction, extra: Partial<DataTableQuery> = {}) =>
  bad<DataTableQuery>({
    sort: [{ id: "v", direction }],
    limit: 100,
    ...extra,
  });
const build = (
  rows: Row[],
  entry: LocalColumn<Row> = {},
  locale = "en",
  columns: Record<string, LocalColumn<Row>> = { v: entry },
) =>
  createLocalQuery<Row>(bad<LocalQueryOptions<Row>>({ rows, columns, locale }));

/** The ids of the page that sorting `values` gives, with the entry of column v and the locale. */
function order(
  values: readonly unknown[],
  direction: Direction = "asc",
  entry: LocalColumn<Row> = {},
  locale = "en",
  extra: Partial<DataTableQuery> = {},
): string[] {
  return ids(
    build(rowsOf(values), entry, locale)(sortBy(direction, extra)).rows,
  );
}

/** What a call throws, as an Error; it fails the test when the call does not throw. */
function refusal(call: () => unknown): Error {
  let thrown: unknown;
  try {
    call();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(Error);
  return thrown as Error;
}

// @spec("LOCAL-08")
describe("LOCAL-08", () => {
  const d = (text: string) => new Date(text);
  const table: [string, unknown[], string][] = [
    ["numbers", [10, -2, 3.5, 0], "b d c a"],
    ["infinities and -0", [Infinity, 1, -Infinity, -0], "c d b a"],
    ["bigints and numbers", [3n, 2.5, 10n, -1], "d b a c"],
    ["dates", [d("2024-03-01"), d("2023-12-31"), d("2024-01-15")], "b c a"],
    ["booleans", [true, false, true], "b a c"],
    ["strings", ["item10", "item2", "Item1"], "c b a"],
    ["0 and -0 as a tie", [0, -0, 0], "a b c"],
    ["1n and 1 as a tie", [1n, 1, 1n], "a b c"],
  ];
  it.each(table)("orders %s ascending", (_row, values, expected) => {
    expect(order(values)).toEqual(ofIds(expected));
  });
});

// @spec("LOCAL-09")
describe("LOCAL-09", () => {
  const values = ["x", new Date("2024-01-01"), 5n, true, null, 3];
  it("puts empties, booleans, numbers, dates, strings in that order ascending", () => {
    expect(order(values)).toEqual(ofIds("e d f c b a"));
  });
  it("reverses it descending", () => {
    expect(order(values, "desc")).toEqual(ofIds("a b c f d e"));
  });
});

// @spec("LOCAL-10")
describe("LOCAL-10", () => {
  const table: [string, unknown, string][] = [
    ["a symbol", Symbol("s3cr3t"), "symbol"],
    ["a function", () => "s3cr3t", "function"],
  ];
  it.each(table)("refuses %s", (_row, value, word) => {
    const query = build(rowsOf([1, value, 2]));
    const message = refusal(() => query(sortBy("asc"))).message;
    expect(message).toContain('"v"');
    expect(message).toContain(word);
    expect(message).toMatch(/\b1\b/);
    expect(message).toContain("sortValue");
    expect(message).not.toContain("s3cr3t");
  });

  it("names the first such row in the given order", () => {
    const fn = () => 0;
    const query = build(rowsOf([1, 2, fn, 4, fn]));
    const message = refusal(() => query(sortBy("asc"))).message;
    expect(message).toMatch(/\b2\b/);
    expect(message).not.toMatch(/\b4\b/);
  });

  it("answers a query without the sort, and refuses the sort again", () => {
    const query = build(rowsOf([1, () => "s3cr3t", 2]));
    expect(() => query(sortBy("asc"))).toThrow(Error);
    expect(ids(query({ limit: 100 }).rows)).toEqual(["a", "b", "c"]);
    expect(() => query(sortBy("asc"))).toThrow(Error);
    expect(() => query(sortBy("desc"))).toThrow(Error);
  });

  // The shapes that carry a text: a symbol, a function's name and text. The
  // refusal is built from the id, the kind, the row and the entry's type, never from the value's characters
  it.each(["symbol", "function"])(
    "never carries a planted string into the message: %s",
    (shape) => {
      const s = "zqplanted7";
      const fn = () => 0;
      fn.toString = () => s;
      Object.defineProperty(fn, "name", { value: s });
      const planted: Record<string, unknown> = {
        symbol: Symbol(s),
        function: fn,
      };
      const query = build(rowsOf([1, planted[shape], 2]));
      const message = refusal(() => query(sortBy("asc"))).message;
      expect(message).not.toContain(s);
    },
  );
});

// One record of a server's answer must not switch off the sort for all (data-text.test.ts)
describe("a list or an object, as JSON can hold one", () => {
  // An object without a text shows nothing in its cell, and is sorted as such
  const values = ["m", ["z"], {}, "b", { toString: 1 }, Object.create(null)];
  it.each([undefined, { type: "string" as const }])(
    "is sorted by the text its cell shows, entry %j",
    (entry) => {
      expect(order(values, "asc", entry)).toEqual(ofIds("e f c d a b"));
    },
  );
  it.each([
    ["number", [2, ["1"], {}, true, 1], "b c d e a"],
    ["date", ["2025", ["2024"], {}, false, "2024"], "b c d e a"],
  ] as const)(
    "is empty in a column of type %s, as a boolean is",
    (type, held, expected) => {
      expect(order(held, "asc", { type })).toEqual(ofIds(expected));
    },
  );

  it("a number in a column of dates is its time in milliseconds", () => {
    const time = Date.parse("2024-06-01");
    expect(
      order(["2025", time, "2024-05-31", time + 1], "asc", { type: "date" }),
    ).toEqual(ofIds("c b d a"));
  });
});

// @spec("LOCAL-11")
describe("LOCAL-11", () => {
  const table = COLLATION_PAIRS;
  it.each(table)("%j and %j under %s: %s", (first, second, locale, result) => {
    const label = `${show(first)} / ${show(second)}`;
    const got = {
      firstThenSecond: order([first, second], "asc", {}, locale),
      secondThenFirst: order([second, first], "asc", {}, locale),
    };
    expect([label, got]).toEqual([label, expectedOrders(result)]);
  });
});

// @spec("LOCAL-12")
describe("LOCAL-12", () => {
  const options = (locale: string) =>
    bad<LocalQueryOptions<Row>>({ rows: [], columns: { v: {} }, locale });
  it.each(["zz", "qaa"])("refuses %s, naming locale", (locale) => {
    const message = refusal(() =>
      createLocalQuery<Row>(options(locale)),
    ).message;
    expect(message).toContain("locale");
  });
  it.each(["en-ZZ", "de-DE"])("accepts %s", (locale) => {
    const query = createLocalQuery<Row>(options(locale));
    expect(query({ limit: 10 }).rows).toEqual([]);
  });
});

// @spec("LOCAL-13")
describe("LOCAL-13", () => {
  const values = ["b", "", null, "a", undefined, NaN, new Date("x"), "A"];
  it("puts empties first ascending, ties in the given order", () => {
    expect(order(values)).toEqual(ofIds("b c e f g d h a"));
  });
  it("is the exact reverse descending", () => {
    expect(order(values, "desc")).toEqual(ofIds("a h d g f e c b"));
  });
  it("pages the ordered rows", () => {
    expect(order(values, "asc", {}, "en", { offset: 2, limit: 3 })).toEqual(
      ofIds("e f g"),
    );
  });
});

// @spec("LOCAL-14")
describe("LOCAL-14", () => {
  const a = [1, 2, 1, 2, 1, 2];
  const b = ["x", "y", "y", "x", "x", "x"];
  const rows: Row[] = a.map((value, i) => ({ id: `r${i}`, a: value, b: b[i] }));
  const table: [string, [string, Direction][], string][] = [
    ["a asc", [["a", "asc"]], "r0 r2 r4 r1 r3 r5"],
    ["a desc", [["a", "desc"]], "r5 r3 r1 r4 r2 r0"],
    [
      "a asc, b asc",
      [
        ["a", "asc"],
        ["b", "asc"],
      ],
      "r0 r4 r2 r3 r5 r1",
    ],
    [
      "a asc, b desc",
      [
        ["a", "asc"],
        ["b", "desc"],
      ],
      "r2 r0 r4 r1 r3 r5",
    ],
    [
      "a desc, b asc",
      [
        ["a", "desc"],
        ["b", "asc"],
      ],
      "r5 r3 r1 r4 r0 r2",
    ],
    [
      "a desc, b desc",
      [
        ["a", "desc"],
        ["b", "desc"],
      ],
      "r1 r5 r3 r2 r4 r0",
    ],
  ];
  // A query function per row: one shared by the rows ranks a in the first row and reuses the ranks after it
  // (LOCAL-29), so a later row would not test how a's ties are found
  it.each(table)("sorts %s", (_row, sort, expected) => {
    const query = build(rows, {}, "en", { a: {}, b: {} });
    const q = bad<DataTableQuery>({
      sort: sort.map(([id, direction]) => ({ id, direction })),
      limit: 100,
    });
    expect(ids(query(q).rows)).toEqual(ofIds(expected));
  });
});

// @spec("LOCAL-15")
describe("LOCAL-15", () => {
  const entry: LocalColumn<Row> = { type: "number" };
  it("orders values as numbers", () => {
    const values = [
      "3.14",
      "3.2",
      " 10 ",
      "n/a",
      "",
      7,
      null,
      "-2",
      1n,
      "1,234",
      " ",
      "0x10",
      "Infinity",
      "1e3",
      "1e999",
    ];
    expect(order(values, "asc", entry)).toEqual(
      ofIds("d e g j k l m o h i a b f c n"),
    );
  });
  // A point without digits before it, and an exponent with a sign or of several digits
  it.each([
    [".55", 0.55],
    ["1e+3", 1000],
    ["1E10", 1e10],
  ])("reads %s as %s", (text, value) => {
    // Between the numbers just below and above its value: anything else, empty included, moves it
    const values = [value * (1 - 1e-9), text, value * (1 + 1e-9)];
    expect(order(values, "asc", entry)).toEqual(ofIds("a b c"));
  });
  it.each([
    ["a function", () => 1, "function"],
    ["a date", new Date(0), "object"],
  ])("refuses %s as LOCAL-10 does", (_row, value, word) => {
    const query = build(rowsOf([1, value, 2]), entry);
    const message = refusal(() => query(sortBy("asc"))).message;
    expect(message).toContain('"v"');
    expect(message).toContain(`kind ${word}`);
    expect(message).toMatch(/\b1\b/);
    expect(message).toContain("sortValue");
  });
  it("refuses at query time, and answers a query without the sort", () => {
    const query = build(rowsOf([1, new Date(0), 2]), entry);
    expect(() => query(sortBy("asc"))).toThrow(Error);
    expect(ids(query({ limit: 100 }).rows)).toEqual(["a", "b", "c"]);
  });
});

// @spec("LOCAL-16")
describe("LOCAL-16", () => {
  const entry: LocalColumn<Row> = { type: "date" };
  it("orders values as dates", () => {
    const values = [
      "2024-01-05",
      "2023-12-31T23:00:00Z",
      "not a date",
      new Date("2024-01-01"),
      "",
      "2024-13-01",
      "01/02/2024",
      null,
    ];
    expect(order(values, "asc", entry)).toEqual(ofIds("c e f g h b d a"));
  });
  // Between the dates a millisecond before and after its time: anything else, empty included, moves it
  it.each(READS_AS)("reads %s as %s", (text, iso) => {
    const time = Date.parse(iso);
    const values = [new Date(time - 1), text, new Date(time + 1)];
    expect(order(values, "asc", entry)).toEqual(ofIds("a b c"));
  });
  // As the host's local time: on a host in UTC (CI) that is UTC, so there the test shows only that no offset is needed
  it("reads a date and time without an offset", () => {
    const time = new Date(2024, 0, 5, 10, 0, 0).getTime();
    const values = [
      new Date(time - 1),
      "2024-01-05T10:00:00",
      new Date(time + 1),
    ];
    expect(order(values, "asc", entry)).toEqual(ofIds("a b c"));
  });
  // With a space for the T and no offset: local time too, in the year written (V8's own parser read 0001 as 2001)
  it("reads 0001-01-01 00:00:00 as local time in the year 1", () => {
    const date = new Date(0);
    date.setFullYear(1, 0, 1);
    date.setHours(0, 0, 0, 0);
    const time = date.getTime();
    const values = [
      new Date(time - 1),
      "0001-01-01 00:00:00",
      new Date(time + 1),
    ];
    expect(order(values, "asc", entry)).toEqual(ofIds("a b c"));
  });
  it.each(EMPTY)("reads %s as empty", (text) => {
    // A date of the year -271821 is the earliest there is: only an empty value sorts before it
    const earliest = new Date(-8.64e15);
    expect(order([earliest, text], "asc", entry)).toEqual(ofIds("b a"));
  });
  it.each([
    ["a function", () => 1, "function"],
    ["a symbol", Symbol("s"), "symbol"],
    ["a bigint", 5n, "bigint"],
  ])("refuses %s as LOCAL-10 does", (_row, value, word) => {
    const query = build(rowsOf(["2024-01-01", value, "2024-01-02"]), entry);
    const message = refusal(() => query(sortBy("asc"))).message;
    expect(message).toContain('"v"');
    expect(message).toContain(`kind ${word}`);
    expect(message).toMatch(/\b1\b/);
    expect(message).toContain("sortValue");
  });
  it("refuses at query time, and answers a query without the sort", () => {
    const query = build(rowsOf(["2024-01-01", 5n, "2024-01-02"]), entry);
    expect(() => query(sortBy("asc"))).toThrow(Error);
    expect(ids(query({ limit: 100 }).rows)).toEqual(["a", "b", "c"]);
  });
});

// @spec("LOCAL-17")
describe("LOCAL-17", () => {
  it("orders non-empty values as their text", () => {
    expect(
      order([10, 9, "9a", true, null, 2n], "asc", { type: "string" }),
    ).toEqual(ofIds("e f b c a d"));
  });
  it.each([
    ["a date", new Date(0), "object"],
    ["a symbol", Symbol("s"), "symbol"],
    ["a function", () => 1, "function"],
  ])("refuses %s as LOCAL-10 does", (_row, value, word) => {
    const query = build(rowsOf(["x", value, "y"]), { type: "string" });
    const message = refusal(() => query(sortBy("asc"))).message;
    expect(message).toContain('"v"');
    expect(message).toContain(`kind ${word}`);
    expect(message).toMatch(/\b1\b/);
    expect(message).toContain("sortValue");
  });
  it("names for the sortValue of a refused value only what its type can sort", () => {
    const query = build(rowsOf([new Date(0)]), { type: "string" });
    expect(refusal(() => query(sortBy("asc"))).message).toMatch(
      /a sortValue that returns a string\.$/,
    );
  });
});

// @spec("LOCAL-18")
describe("LOCAL-18", () => {
  type Entry = LocalColumn<Row>;
  const rows = (): Row[] =>
    ["low", "high", "mid"].map((v, i) => ({
      id: letter(i),
      v,
      n: [1, 3, 2][i],
    }));
  const n = ({ row }: { row: Row }) => row.n as number;
  const table: [string, Entry, string][] = [
    ["{}", {}, "b a c"],
    ["sortValue", { sortValue: n }, "a c b"],
    ["value", { value: ({ row }) => -n({ row }) }, "b c a"],
    [
      "value and sortValue",
      { value: ({ row }) => row.v, sortValue: n },
      "a c b",
    ],
    [
      "type number over a text sortValue",
      { type: "number", sortValue: ({ row }) => String(-n({ row })) },
      "b c a",
    ],
  ];
  it.each(table)("sorts by %s", (_row, entry, expected) => {
    expect(ids(build(rows(), entry)(sortBy("asc")).rows)).toEqual(
      ofIds(expected),
    );
  });

  it("reads a getter of the row's class", () => {
    class Held {
      readonly id: string;
      readonly #v: string;
      constructor(id: string, v: string) {
        this.id = id;
        this.#v = v;
      }
      get v() {
        return this.#v;
      }
    }
    const given = ["low", "high", "mid"].map(
      (v, i) => new Held(letter(i), v),
    ) as unknown as Row[];
    expect(ids(build(given)(sortBy("asc")).rows)).toEqual(ofIds("b a c"));
  });

  it("reads a property through the row's prototype chain", () => {
    const proto = { v: "z" };
    const given: Row[] = ["a", "b", "c"].map((id) => {
      const row = Object.create(proto) as Row;
      row.id = id;
      return row;
    });
    given[1].v = "a";
    expect(ids(build(given)(sortBy("asc")).rows)).toEqual(ofIds("b a c"));
  });

  it("reads a name every object inherits as empty unless the row holds it", () => {
    const given = bad<Row[]>([
      { id: "a" },
      { id: "b", toString: "x" },
      { id: "c" },
    ]);
    const query = build(given, {}, "en", { toString: {} });
    const sorted = query(
      bad<DataTableQuery>({
        sort: [{ id: "toString", direction: "asc" }],
        limit: 100,
      }),
    );
    expect(ids(sorted.rows)).toEqual(ofIds("a c b"));
  });

  // A sort reads sortValue, a search reads value: each function is called, and only with the given row objects
  it("gives the functions the row object itself", () => {
    const given = rows();
    const seen = { value: [] as unknown[], sortValue: [] as unknown[] };
    const entry: Entry = {
      value: ({ row }) => (seen.value.push(row), String(row.v)),
      sortValue: ({ row }) => (seen.sortValue.push(row), row.n),
    };
    const query = build(given, entry);
    query(sortBy("asc"));
    query({ search: "x", limit: 10 });
    for (const read of [seen.value, seen.sortValue]) {
      expect(read.length).toBeGreaterThan(0);
      for (const row of read) expect(given).toContain(row);
    }
  });
});

// @spec("LOCAL-19")
describe("LOCAL-19", () => {
  const table: [string, unknown, string][] = [
    ["value string", { value: "name" }, "value"],
    ["value null", { value: null }, "value"],
    ["sortValue number", { sortValue: 5 }, "sortValue"],
    ["sortValue object", { sortValue: {} }, "sortValue"],
    ["filterValue string", { filterValue: "name" }, "filterValue"],
    ["filterValue null", { filterValue: null }, "filterValue"],
    ["searchable string", { searchable: "no" }, "searchable"],
    ["searchable number", { searchable: 0 }, "searchable"],
    ["searchable null", { searchable: null }, "searchable"],
    ["type numeric", { type: "numeric" }, "type"],
    ["type null", { type: null }, "type"],
    ["type Number", { type: "Number" }, "type"],
  ];
  it.each(table)("refuses %s", (_row, entry, field) => {
    const message = refusal(() =>
      createLocalQuery<Row>(
        bad<LocalQueryOptions<Row>>({
          rows: [],
          columns: { v: entry },
          locale: "en",
        }),
      ),
    ).message;
    expect(message).toContain('"v"');
    expect(message).toContain(field);
  });
  it("does not refuse undefined fields", () => {
    const query = build(rowsOf([2, 1]), { value: undefined, type: undefined });
    expect(ids(query(sortBy("asc")).rows)).toEqual(["b", "a"]);
  });
  it("reads an entry's inherited field", () => {
    const entry = Object.create({ type: "number" }) as LocalColumn<Row>;
    expect(order(["3.14", "3.2"], "asc", entry)).toEqual(["a", "b"]);
  });
  it("reads the map once, at creation", () => {
    const entry: { type?: string } = { type: "number" };
    const columns: Record<string, unknown> = { v: entry };
    const query = createLocalQuery<Row>(
      bad<LocalQueryOptions<Row>>({
        rows: rowsOf(["3.14", "3.2"]),
        columns,
        locale: "en",
      }),
    );
    entry.type = "string";
    columns.w = {};
    delete columns.v;
    expect(ids(query(sortBy("asc")).rows)).toEqual(["a", "b"]);
  });
});

// @spec("LOCAL-45")
describe("LOCAL-45", () => {
  // Linear time is shown by growth, not by an elapsed time: 80,000 digits take about four times what 20,000 take
  // (a number reading quadratic in the text's length took 2.3 s and more at 80,000, MEASURED 2026-12-05)
  it("reads 80,000 digits and an x as no number, in time that grows with the text", () => {
    const query = (digits: number) =>
      build(rowsOf(["1".repeat(digits) + "x", "2"]), { type: "number" })(
        sortBy("asc"),
      ).rows;
    expect(ids(query(80_000))).toEqual(ofIds("a b"));
    const { small, large, linear } = takesLinearTime(query, 80_000);
    expect(linear, `20,000 digits: ${small} ms, 80,000: ${large} ms`).toBe(
      true,
    );
  });
});
