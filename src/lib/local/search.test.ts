// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createLocalQuery } from "./query.ts";
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import type { LocalColumn, LocalQueryOptions } from "./query.ts";

// The examples of spec/local.md part 5: rows { id, v } named a, b, c, ... in the given order, the map { v: {} }, the
// locale 'en'; a text filter t is { filters: { v: { kind: 'text', text: t } }, limit: 100 }, a selection s is
// { filters: { v: { kind: 'categorical', selected: s } }, limit: 100 }, a search t is { search: t, limit: 100 }
type Row = { id: string; [key: string]: unknown };

const letter = (i: number) => String.fromCharCode(97 + i);
const rowsOf = (values: readonly unknown[]): Row[] =>
  values.map((v, i) => ({ id: letter(i), v }));
const ids = (rows: readonly Row[]) => rows.map((row) => row.id);
/** "a b" as ids, "none" as no row, "all" as the first n rows. */
const answer = (text: string, n: number): string[] =>
  text === "none"
    ? []
    : text === "all"
      ? Array.from({ length: n }, (_, i) => letter(i))
      : text.split(" ");

// A JavaScript caller's value the types reject
const bad = <T>(value: unknown) => value as T;
const text = (t: string): DataTableQuery => ({
  filters: { v: { kind: "text", text: t } },
  limit: 100,
});
const selection = (selected: readonly string[]): DataTableQuery => ({
  filters: { v: { kind: "categorical", selected } },
  limit: 100,
});
const search = (t: string): DataTableQuery => ({ search: t, limit: 100 });
const all: DataTableQuery = { limit: 100 };

const build = (
  rows: Row[],
  entry: LocalColumn<Row> = {},
  locale = "en",
  columns: Record<string, LocalColumn<Row>> = { v: entry },
) =>
  createLocalQuery<Row>(bad<LocalQueryOptions<Row>>({ rows, columns, locale }));

/** The ids of the page that `query` gives over rows holding `values` in column v. */
const found = (
  values: readonly unknown[],
  query: DataTableQuery,
  entry: LocalColumn<Row> = {},
  locale = "en",
): string[] => ids(build(rowsOf(values), entry, locale)(query).rows);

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

// @spec("LOCAL-20")
describe("LOCAL-20", () => {
  const values = [
    "Red apple",
    "red pear",
    "Pipe",
    "Café",
    "naïve",
    "x-y",
    '50"',
    "",
  ];
  const table: [string, string][] = [
    ["red", "a b"],
    ["RED", "a b"],
    ["apple red", "a"],
    ["RED APPLE", "a"],
    ['"red apple', "a"],
    ['"red apple"', "a"],
    ["“red apple”", "a"],
    ['"apple red"', "none"],
    ["x.y", "none"],
    [".*", "none"],
    ["ear", "b"],
    ["!red", "c d e f g h"],
    ["red !pear", "a"],
    ['!"red apple"', "b c d e f g h"],
    ["cafe", "d"],
    ["CAFÉ", "d"],
    ["naive", "e"],
    ["x-y", "f"],
    ["!-", "a b c d e g h"],
    ['50"', "g"],
    ['!50"', "a b c d e f h"],
    ["!r", "all"],
    ["", "all"],
    ["   ", "all"],
    ['"', "all"],
    ['""', "all"],
    ["!", "all"],
    ['“red apple"', "none"],
    ['"red" pear', "b"],
    ['"red apple" red', "a"],
    ['"apple" "red"', "a"],
    ["red pe\tar", "none"],
  ];
  it.each(table)("text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 8));
  });
  // Beyond the spec's table: quotes that enclose nothing are no phrase, and after a phrase the text still splits at
  // spaces into words
  const more: [string, string][] = [
    ['""red', "a b"],
    ["“”red", "none"],
    ['!"red apple" pear', "b"],
  ];
  it.each(more)("text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 8));
  });
  it("removes the combining marks of text already decomposed", () => {
    const decomposed = ["Cafe\u0301 au lait", "Cafe"];
    expect(found(decomposed, text('"cafe au"'))).toEqual(["a"]);
    expect(found(decomposed, text("CAFÉ"))).toEqual(["a", "b"]);
  });
});

// @spec("LOCAL-21")
describe("LOCAL-21", () => {
  const values = ["IŞIK", "ışık", "Diyarbakır", "İstanbul", "istanbul"];
  const table: [string, string][] = [
    ["ışık", "a b"],
    ["isik", "a b"],
    ["IŞIK", "a b"],
    ["DIYARBAKIR", "c"],
    ["istanbul", "d e"],
    ["İSTANBUL", "d e"],
  ];
  it.each(table)("text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 5));
  });
  it.each(table)("locale tr: text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter), {}, "tr")).toEqual(answer(expected, 5));
  });
  it("applies to the search as to a filter", () => {
    expect(found(values, search("isik"))).toEqual(["a", "b"]);
    expect(found(values, search("DIYARBAKIR"))).toEqual(["c"]);
  });
});

// @spec("LOCAL-22")
describe("LOCAL-22", () => {
  const values = [
    "red\napple",
    "red\r\napple",
    "red\rapple",
    "red\u2028apple",
    "red\u2029apple",
    "redapple",
  ];
  const table: [string, string][] = [
    ['"red apple"', "a b c d e"],
    ['"red\r\napple"', "a b c d e"],
    ["red\napple", "all"],
    ["red\u2029apple", "all"],
    ["red\u2028apple", "all"],
  ];
  it.each(table)("text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 6));
  });
  it.each(table)("search %j keeps %s", (filter, expected) => {
    expect(found(values, search(filter))).toEqual(answer(expected, 6));
  });
});

// @spec("LOCAL-23")
describe("LOCAL-23", () => {
  const rows: Row[] = [
    { id: "a", name: "apple", colour: "red", note: "sweet" },
    { id: "b", name: "pear", colour: "green", note: "red" },
    { id: "c", name: "pipe", colour: "grey", note: "pipe" },
  ];
  const query = () =>
    build(rows, {}, "en", {
      name: {},
      colour: {},
      note: { searchable: false },
    });
  const colour = (t: string): Record<string, DataTableFilterState> => ({
    colour: { kind: "text", text: t },
  });
  const table: [string, Partial<DataTableQuery>, string, number][] = [
    ["search red", { search: "red" }, "a", 1],
    ["search apple red", { search: "apple red" }, "a", 1],
    ["phrase across two columns", { search: '"apple red"' }, "none", 0],
    ["phrase over a double gap", { search: '"apple  red"' }, "none", 0],
    ["phrase with a trailing gap", { search: '"apple "' }, "none", 0],
    ["search !pipe", { search: "!pipe" }, "a b", 2],
    ["search !sweet !p", { search: "!sweet !p" }, "a b c", 3],
    ["search !red", { search: "!red" }, "b c", 2],
    ["search !green", { search: "!green" }, "a c", 2],
    ["filter and search p", { filters: colour("gr"), search: "p" }, "b c", 2],
    [
      "filter and search pear",
      { filters: colour("gr"), search: "pear" },
      "b",
      1,
    ],
    [
      "a filter on a column that is not searchable",
      { filters: { note: { kind: "text", text: "red" } } },
      "b",
      1,
    ],
    [
      "sorted, paged search",
      {
        sort: [{ id: "name", direction: "desc" }],
        search: "pe",
        offset: 1,
        limit: 1,
      },
      "b",
      2,
    ],
  ];
  it.each(table)("%s", (_row, partial, expected, total) => {
    const page = query()({ limit: 100, ...partial });
    expect(ids(page.rows)).toEqual(answer(expected, 3));
    expect(page.total).toBe(total);
    expect(page.unfilteredTotal).toBe(3);
  });
  it("reads no value of a column that is not searchable", () => {
    const secret = rows.map((row, i) =>
      i === 0 ? { ...row, note: { secret: "s3cr3t" } } : row,
    );
    const run = build(secret, {}, "en", {
      name: {},
      colour: {},
      note: { searchable: false },
    });
    expect(ids(run({ search: "apple", limit: 100 }).rows)).toEqual(["a"]);
    const message = refusal(() =>
      run({ filters: { note: { kind: "text", text: "x" } }, limit: 100 }),
    ).message;
    expect(message).toContain('"note"');
    expect(message).not.toContain("searchable");
    expect(message).not.toContain("s3cr3t");
  });
});

// @spec("LOCAL-24")
describe("LOCAL-24", () => {
  const date = new Date(Date.UTC(2024, 0, 15, 12));
  // [the value, texts that find it, texts that do not]
  const table: [string, unknown, string[], string[]][] = [
    ["number 42", 42, ["42"], ["42.0"]],
    ["bigint 10n", 10n, ["10"], ["10n"]],
    ["-0", -0, ["0"], ["-0"]],
    ["1e21", 1e21, ["1e+21"], ["1e21"]],
    ["2.50", 2.5, ["2.5"], ["2.50"]],
    ["true", true, ["true"], ["yes"]],
    ["false", false, ["false"], ["yes"]],
    ["a date", date, ["2024", `"${String(date)}"`], ["2024-01-15"]],
    ["NaN", NaN, ["!nan"], ["nan", "invalid"]],
    ["an invalid date", new Date("x"), ["!nan"], ["nan", "invalid"]],
  ];
  const foundBy = table.flatMap(([row, value, yes]) =>
    yes.map((t): [string, string, unknown] => [row, t, value]),
  );
  const missed = table.flatMap(([row, value, , no]) =>
    no.map((t): [string, string, unknown] => [row, t, value]),
  );
  it.each(foundBy)("%s is found by %j", (_row, t, value) => {
    // A second row that the text must not find; for a "!" word it is the row holding the word
    const decoy = t.startsWith("!") ? t.slice(1) : "zzz";
    expect(found([value, decoy], text(t))).toEqual(["a"]);
  });
  it.each(missed)("%s is not found by %j", (_row, t, value) => {
    expect(found([value], text(t))).toEqual([]);
  });

  it("reads filterValue, not the value", () => {
    const entry: LocalColumn<Row> = {
      filterValue: ({ row }) => (row.v === 1 ? "one" : ""),
    };
    expect(found([1, 2], text("one"), entry)).toEqual(["a"]);
    expect(found([1, 2], text("1"), entry)).toEqual([]);
  });

  it("folds a filterValue's text as the search does", () => {
    const entry: LocalColumn<Row> = { filterValue: ({ row }) => String(row.v) };
    const values = ["Café", "red\napple"];
    expect(found(values, text("cafe"), entry)).toEqual(["a"]);
    expect(found(values, selection(["CAFE"]), entry)).toEqual(["a"]);
    expect(found(values, text('"red apple"'), entry)).toEqual(["b"]);
  });

  it("reads value, never sortValue", () => {
    const entry: LocalColumn<Row> = {
      value: ({ row }) => row.w,
      sortValue: ({ row }) => row.n,
    };
    const rows: Row[] = [{ id: "a", w: "kiwi", n: 1 }];
    expect(ids(build(rows, entry)(text("kiwi")).rows)).toEqual(["a"]);
    expect(ids(build(rows, entry)(text("1")).rows)).toEqual([]);
  });

  describe("a value of another kind", () => {
    const rows = () => rowsOf(["x", { secret: "s3cr3t" }, "y"]);
    const remedyOf = (message: string) => {
      expect(message).toContain('"v"');
      expect(message).toContain("object");
      expect(message).toMatch(/\b1\b/);
      expect(message).toContain("filterValue");
      expect(message).not.toContain("s3cr3t");
    };
    // A filter's remedy is filterValue alone: searchable: false would not lift the refusal of a filter
    it.each([
      ["text filter", text("x")],
      ["selection", selection(["x"])],
    ])(
      "refuses a %s that reads it, naming no searchable, then answers",
      (_row, q) => {
        const query = build(rows());
        const message = refusal(() => query(q)).message;
        remedyOf(message);
        expect(message).not.toContain("searchable");
        expect(ids(query(all).rows)).toEqual(["a", "b", "c"]);
      },
    );
    it("refuses a search that reads it, naming searchable too", () => {
      const query = build(rows());
      const message = refusal(() => query(search("x"))).message;
      remedyOf(message);
      expect(message).toContain("searchable");
      expect(ids(query(all).rows)).toEqual(["a", "b", "c"]);
    });
    it("answers a text filter or a search with no word, and an empty selection", () => {
      const query = build(rows());
      expect(ids(query(text("!x")).rows)).toEqual(["a", "b", "c"]);
      expect(ids(query(search("!x")).rows)).toEqual(["a", "b", "c"]);
      expect(ids(query(selection([])).rows)).toEqual(["a", "b", "c"]);
    });
    it("refuses a filterValue that returns no string", () => {
      const query = build(
        rowsOf(["x", "y"]),
        bad<LocalColumn<Row>>({ filterValue: () => 5 }),
      );
      const message = refusal(() => query(text("x"))).message;
      expect(message).toContain('"v"');
      expect(message).toContain("filterValue");
      expect(message).toContain("number");
      expect(message).toMatch(/\b0\b/);
      expect(ids(query(all).rows)).toEqual(["a", "b"]);
    });
  });
});

// @spec("LOCAL-25")
describe("LOCAL-25", () => {
  const values = ["", null, NaN, "xy"];
  const table: [string, string][] = [
    ["x", "d"],
    ["!x", "all"],
    ["!xy", "a b c"],
    ["x !xy", "none"],
  ];
  it.each(table)("text filter %j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 4));
  });
  it.each(table)("search %j keeps %s", (filter, expected) => {
    expect(found(values, search(filter))).toEqual(answer(expected, 4));
  });
});

// @spec("LOCAL-26")
describe("LOCAL-26", () => {
  const values = [
    "Red",
    "red",
    "Green",
    "",
    null,
    undefined,
    "Café",
    3,
    true,
    NaN,
    "İstanbul",
  ];
  const table: [string, string[], string][] = [
    ["red", ["red"], "a b"],
    ["RED and green", ["RED", "green"], "a b c"],
    ["the empty text", [""], "d e f j"],
    ["red and the empty text", ["red", ""], "a b d e f j"],
    ["cafe", ["cafe"], "g"],
    ["3", ["3"], "h"],
    ["true", ["true"], "i"],
    ["istanbul", ["istanbul"], "k"],
    ["a prefix", ["re"], "none"],
    ["a suffix", ["ed"], "none"],
    ["3.0", ["3.0"], "none"],
    ["a leading space", [" red"], "none"],
  ];
  it.each(table)("selecting %s", (_row, selected, expected) => {
    expect(found(values, selection(selected))).toEqual(answer(expected, 11));
  });
  it("treats an empty selection as no filter", () => {
    const page = build(rowsOf(values))(selection([]));
    expect(ids(page.rows)).toEqual(answer("all", 11));
    expect(page.total).toBe(11);
  });
  it("matches a value holding regular expression characters as text", () => {
    const values = ["C++", "a (b)", "x.y", "xzy"];
    expect(found(values, selection(["C++"]))).toEqual(["a"]);
    expect(found(values, selection(["a (b)"]))).toEqual(["b"]);
    expect(found(values, selection(["x.y"]))).toEqual(["c"]);
  });
  it("ignores diacritics of text already decomposed", () => {
    expect(found(["Café", "Cafe\u0301"], selection(["cafe"]))).toEqual([
      "a",
      "b",
    ]);
  });
});

// @spec("LOCAL-27")
describe("LOCAL-27", () => {
  const states: [string, unknown][] = [
    ["null", null],
    ["a string", "x"],
    ["an empty object", {}],
    ["an unknown kind", { kind: "range" }],
    ["a text filter without text", { kind: "text" }],
    ["a text filter with a number", { kind: "text", text: 3 }],
    ["a categorical filter without a list", { kind: "categorical" }],
    [
      "a categorical filter with a string",
      { kind: "categorical", selected: "a" },
    ],
    [
      "a categorical filter with a number",
      { kind: "categorical", selected: [1] },
    ],
    [
      "a categorical filter with a text and a number",
      { kind: "categorical", selected: ["a", 1] },
    ],
    [
      "a categorical filter with a hole",
      { kind: "categorical", selected: new Array(2) },
    ],
    ["a kind that is a list", { kind: ["text"], text: "x" }],
    ["an inherited kind", { kind: "toString", text: "x" }],
  ];
  it.each(states)("refuses %s, then answers", (_row, state) => {
    const query = build(rowsOf(["x", "y", "z"]));
    const message = refusal(() =>
      query(bad<DataTableQuery>({ filters: { v: state }, limit: 10 })),
    ).message;
    expect(message).toContain('"v"');
    expect(message).toContain("filter");
    const page = query({ limit: 10 });
    expect(ids(page.rows)).toEqual(["a", "b", "c"]);
    expect(page.total).toBe(3);
  });
});

// @spec("LOCAL-28")
describe("LOCAL-28", () => {
  const thrown = new Error("s3cr3t");
  const throwsForB = ({ row }: { row: Row }) => {
    if (row.id === "b") throw thrown;
    return String(row.v);
  };
  const sortV: DataTableQuery = {
    sort: [{ id: "v", direction: "asc" }],
    limit: 100,
  };
  const table: [string, string, LocalColumn<Row>, DataTableQuery][] = [
    ["value", "sort", { value: throwsForB }, sortV],
    ["value", "text filter", { value: throwsForB }, text("1")],
    ["value", "search", { value: throwsForB }, search("1")],
    ["sortValue", "sort", { sortValue: throwsForB }, sortV],
    ["filterValue", "text filter", { filterValue: throwsForB }, text("1")],
    ["filterValue", "search", { filterValue: throwsForB }, search("1")],
    ["filterValue", "selection", { filterValue: throwsForB }, selection(["1"])],
  ];
  it.each(table)("a throwing %s on a %s", (field, _kind, entry, query) => {
    const run = build(rowsOf([1, 2]), entry);
    const error = refusal(() => run(query));
    expect(error.message).toContain('"v"');
    expect(error.message).toContain(field);
    expect(error.message).toMatch(/\b1\b/);
    expect(error.message).not.toContain("s3cr3t");
    expect(error.cause).toBe(thrown);
    expect(ids(run(all).rows)).toEqual(["a", "b"]);
  });
  it.each([sortV, text("1")])("a throwing getter of the row: %j", (query) => {
    class ClassRow {
      readonly id: string;
      constructor(id: string) {
        this.id = id;
      }
      get v(): string {
        if (this.id === "b") throw thrown;
        return "1";
      }
    }
    const run = build(bad<Row[]>([new ClassRow("a"), new ClassRow("b")]));
    const error = refusal(() => run(query));
    expect(error.message).toContain('"v"');
    expect(error.message).toContain("value");
    expect(error.message).toMatch(/\b1\b/);
    expect(error.message).not.toContain("s3cr3t");
    expect(error.cause).toBe(thrown);
  });
});

// @spec("LOCAL-19")
describe("LOCAL-19: filterValue and searchable read once", () => {
  it("reads an inherited searchable", () => {
    const entry = bad<LocalColumn<Row>>(Object.create({ searchable: false }));
    expect(found(["x"], search("x"), entry)).toEqual([]);
  });
  it("keeps searchable and filterValue as they were at creation", () => {
    const entry: { searchable: boolean; filterValue: () => string } = {
      searchable: false,
      filterValue: () => "x",
    };
    const run = build(rowsOf([1, 2]), entry);
    entry.searchable = true;
    entry.filterValue = () => "y";
    expect(ids(run(search("x")).rows)).toEqual([]);
    expect(ids(run(text("x")).rows)).toEqual(["a", "b"]);
  });
});

// A generous bound: the split of a text quadratic in its length took seconds at this size (MEASURED 2026-12-05,
// 2.5 s and more on a laptop); a linear one takes milliseconds, so a slow runner stays far below it
const BOUND_MS = 500;
const timed = (answer: () => unknown): number => {
  const start = performance.now();
  answer();
  return performance.now() - start;
};

// @spec("LOCAL-44")
describe("LOCAL-44", () => {
  const long = "\u201C ".repeat(50_000);
  it.each([
    ["search", search, long],
    ["text filter", text, long],
    ["search after a closed phrase", search, `"x" ${long}`],
  ])(
    "a %s of 50,000 opening curly quotes and spaces is answered within the bound, with no row",
    (_kind, of, t) => {
      const run = build(rowsOf(["x"]));
      let rows: Row[] = [];
      const ms = timed(() => (rows = run(of(t)).rows));
      expect(ids(rows)).toEqual([]);
      expect(ms).toBeLessThan(BOUND_MS);
    },
  );
});

// @spec("LOCAL-46")
describe("LOCAL-46", () => {
  // A word of one-byte characters, and one of two-byte characters over a two-byte cell, which V8 compiles apart
  const word = "x".repeat(40_000);
  const wide = "\u4E00".repeat(40_000);
  it.each([
    ["search", search(word)],
    ["text filter", text(word)],
    ["selection", selection([word])],
    ["two-byte search", search(wide)],
    ["two-byte text filter", text(wide)],
    ["two-byte selection", selection([wide])],
  ])(
    "refuses a %s word too long to match, without its text, and answers the next query",
    (_kind, q) => {
      const run = build(rowsOf(["x", "y", "\u4E00"]));
      let thrown: unknown;
      try {
        run(q);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(Error);
      const { message } = thrown as Error;
      expect(message).toContain("too long to match");
      expect(message).not.toMatch(/xxxx|\u4E00/);
      expect(message.length).toBeLessThan(200);
      expect(ids(run(search("y")).rows)).toEqual(["b"]);
    },
  );
});
