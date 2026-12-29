// @vitest-environment node
import { describe, expect, it } from "vitest";
import { takesLinearTime } from "../../../test/growth.ts";
import { createLocalQuery } from "./query.ts";
import type { Snippet } from "svelte";
import type {
  DataTableColumn,
  DataTableFilterState,
  DataTableQuery,
} from "../types.ts";
import type {
  LocalColumn,
  LocalQueryOptions,
  LocalTableColumn,
} from "./query.ts";

// The filter and search statements' examples: rows { id, v } named a, b, c, ... in the given order, the map { v: {}
// }, the locale 'en'; a text filter t is { filters: { v: { kind: 'text', text: t } }, limit: 100 }, a selection s is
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

/** A query function over `rows` with the map and the `tableColumns` of LOCAL-58 to LOCAL-60. */
const buildT = (
  rows: Row[],
  columns: Record<string, LocalColumn<Row>>,
  tableColumns: readonly LocalTableColumn<Row>[],
) => createLocalQuery<Row>({ rows, columns, locale: "en", tableColumns });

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
    // White space before the first word and after a phrase is no word
    [" red apple", "a"],
    ['"red apple" ', "a"],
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
    // Marks alone are looked for as they are
    ['"', "g"],
    ['""', "none"],
    ["!", "none"],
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
  it("folds a cell that holds no ASCII character at all", () => {
    expect(found(["É", "O"], text("e"))).toEqual(["a"]);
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

// A host's case-insensitive expression without the flag u does not find these
describe("a capital that only its own small letter spells", () => {
  const values = [
    "STRAẞE",
    "Straße",
    "strasse",
    "𞤀𞤁",
    "𞤢𞤣",
    "𐓏𐓐",
    "𐓷𐓸",
    "𐐀",
    "𐐨",
    "ϴ",
    "θ",
  ];
  const pairs: [string, string][] = [
    ["straße", "a b"],
    ["STRAẞE", "a b"],
    ["strasse", "c"],
    // Adlam, Osage and Deseret, small and capital
    ["𞤢𞤣", "d e"],
    ["𞤀𞤁", "d e"],
    ["𐓷𐓸", "f g"],
    ["𐓏𐓐", "f g"],
    ["𐐨", "h i"],
    ["𐐀", "h i"],
    // The capital theta that is a symbol
    ["θ", "j k"],
    ["ϴ", "j k"],
  ];
  it.each(pairs)(
    "%s: the search, a text filter and a selection keep %s",
    (given, expected) => {
      for (const query of [search(given), text(given), selection([given])])
        expect(found(values, query)).toEqual(answer(expected, 11));
    },
  );
  it("leaves the letters an expression keeps apart as they were: a dotted or long s, Kelvin's K, a face", () => {
    expect(found(["ſ", "s", "S"], text("s"))).toEqual(["b", "c"]);
    expect(found(["ſ", "s", "S"], selection(["ſ"]))).toEqual(["a"]);
    expect(found(["😀", "😁"], text("a 😀"))).toEqual([]);
    expect(found(["😀 a", "😁 a"], text("a 😀"))).toEqual(["a"]);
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
      i === 0 ? { ...row, note: () => "s3cr3t" } : row,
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
    // Each by the words of its own text ("NaN", "Invalid Date"), so a value read by that text fails the row
    ["NaN", NaN, ["!nan"], ["nan"]],
    [
      "an invalid date",
      new Date("x"),
      ["!invalid", "!date"],
      ["invalid", "date"],
    ],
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

  // One record of a server's answer must not switch off the search for all (data-text.test.ts)
  it("reads a list or an object by the text its cell shows, in a text filter, a selection and the search", () => {
    const values: unknown[] = [
      "red",
      ["red", ["blue"], null],
      {},
      { toString: 1 },
    ];
    const query = build(rowsOf(values));
    for (const [t, expected] of [
      ["blue", ["b"]],
      ["red", ["a", "b"]],
      ["object", ["c"]],
      ["tostring", []],
    ] as const) {
      expect(ids(query(text(t)).rows)).toEqual(expected);
      expect(ids(query(search(t)).rows)).toEqual(expected);
    }
    expect(ids(query(selection(["red,blue,"])).rows)).toEqual(["b"]);
    expect(ids(query(selection([""])).rows)).toEqual(["d"]);
  });

  describe("a value of another kind", () => {
    const rows = () => rowsOf(["x", () => "s3cr3t", "y"]);
    const remedyOf = (message: string) => {
      expect(message).toContain('"v"');
      expect(message).toContain("function");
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

// A filter's badge says "contains", so a text of marks alone, which gives the search no word, is looked for as it is
describe("a text filter without a word", () => {
  const values = ['3" pipe', "3 pipe", "wait!", "e\u0301", "$5", "5 %", null];
  it.each([
    ['"', "a"],
    [' " ', "a"],
    ['""', "none"],
    ["!", "c"],
    ["\u0301", "d"],
    // A letter or digit after "!" is ignored, as in DataTables: one more makes it a word left out
    ["!p", "all"],
    ["!5", "all"],
    [" ", "all"],
  ])("%j keeps %s", (filter, expected) => {
    expect(found(values, text(filter))).toEqual(answer(expected, 7));
  });
  it.each(['!" "', "!\u200b", "!\u2800"])(
    "a search of %j leaves out no row, as nobody sees what stands after the mark",
    (query) => {
      const blanks = ["a b", "a\u200b", "a\u2800"];
      expect(found(blanks, search(query))).toEqual(answer("all", 3));
    },
  );
  it("of white space alone is no filter, so a column whose values cannot be searched is not refused", () => {
    const held = [Symbol("a"), Symbol("b")];
    expect(found(held, text(" "))).toEqual(answer("all", 2));
    expect(() => found(held, text('"'))).toThrow("cannot search a value");
  });
  it('a search of " alone keeps all rows, as one who types a phrase begins with it', () => {
    expect(found(values, search('"'))).toEqual(answer("all", 7));
  });
  // Of the symbols, DataTables leaves out those an expression has a meaning for, and ignores the others
  it.each([
    ["!$", "a b c d f g"],
    ["!%", "a b c d e g"],
    ["!!", "a b d e f g"],
  ])(
    "%s leaves out the rows with the symbol, in a filter and in a search",
    (query, expected) => {
      expect(found(values, text(query))).toEqual(answer(expected, 7));
      expect(found(values, search(query))).toEqual(answer(expected, 7));
    },
  );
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
    // An invalid date has no value, as NaN has (PRD-B21)
    new Date("x"),
  ];
  const table: [string, string[], string][] = [
    ["red", ["red"], "a b"],
    ["RED and green", ["RED", "green"], "a b c"],
    ["the empty text", [""], "d e f j l"],
    ["red and the empty text", ["red", ""], "a b d e f j l"],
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
    expect(found(values, selection(selected))).toEqual(answer(expected, 12));
  });
  it("treats an empty selection as no filter", () => {
    const page = build(rowsOf(values))(selection([]));
    expect(ids(page.rows)).toEqual(answer("all", 12));
    expect(page.total).toBe(12);
  });
  it("matches a value holding regular expression characters as text", () => {
    const values = ["C++", "a (b)", "x.y", "xzy"];
    expect(found(values, selection(["C++"]))).toEqual(["a"]);
    expect(found(values, selection(["a (b)"]))).toEqual(["b"]);
    expect(found(values, selection(["x.y"]))).toEqual(["c"]);
  });
  it("answers many selected values over many rows of few distinct texts in time that grows with them, not with their product (#1764)", () => {
    const inputs = new Map(
      [600, 2400].map((n) => {
        const values = Array.from({ length: n }, (_, i) => `v${i % 5}`);
        const none = Array.from({ length: n }, (_, i) => `other ${i}`);
        return [n, { rows: rowsOf(values), selected: [...none, "V3"] }];
      }),
    );
    // A new query function each time: the same one would answer again from the positions it kept (LOCAL-30)
    const total = (n: number) => {
      const { rows, selected } = inputs.get(n) ?? { rows: [], selected: [] };
      return build(rows)(selection(selected)).total;
    };
    expect(total(600)).toBe(120);
    const { small, large, linear } = takesLinearTime(total, 2400);
    expect(linear, `600: ${small} ms, 2,400: ${large} ms`).toBe(true);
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
  // The new row: a table column's `value`, read by a text filter and by the search (LOCAL-58), names `tableColumns`
  it.each([
    ["text filter", text("1")],
    ["search", search("1")],
  ])("a throwing tableColumns value on a %s", (_kind, query) => {
    const run = buildT(rowsOf([1, 2]), { v: {} }, [
      { id: "v", value: throwsForB },
    ]);
    const error = refusal(() => run(query));
    expect(error.message).toContain('"v"');
    expect(error.message).toContain("tableColumns");
    expect(error.message).toContain("value");
    expect(error.message).toMatch(/\b1\b/);
    expect(error.message).not.toContain("s3cr3t");
    expect(error.cause).toBe(thrown);
    expect(ids(run(all).rows)).toEqual(["a", "b"]);
  });
  // Guard that passes today: a sort and a selection never call the table value. Planted breaks that turn it red: the
  // sort ranking by the table value, the categorical filter reading it
  it.each([
    ["sort by v", sortV],
    ["selection ['1']", selection(["1"])],
  ])("a throwing tableColumns value is not called by a %s", (_kind, query) => {
    let calls = 0;
    const run = buildT(rowsOf([1, 2]), { v: {} }, [
      {
        id: "v",
        value: (context) => (calls++, throwsForB(context)),
      },
    ]);
    expect(ids(run(query).rows).length).toBeGreaterThan(0);
    expect(calls).toBe(0);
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

// @spec("LOCAL-58")
describe("LOCAL-58", () => {
  type Shop = { id: string; amount: number; status: string };
  const a: Shop = { id: "a", amount: 12.5, status: "in_progress" };
  const b: Shop = { id: "b", amount: 1234.5, status: "done" };
  const map: Record<string, LocalColumn<Shop>> = { amount: {}, status: {} };
  const shownAmount = ({ row }: { row: Shop }) =>
    row.amount.toLocaleString("en", { minimumFractionDigits: 2 });
  const T: readonly LocalTableColumn<Shop>[] = [
    { id: "amount", value: shownAmount },
    {
      id: "status",
      value: ({ row }) => (row.status === "done" ? "Done" : "In progress"),
    },
  ];
  const run = (
    tableColumns: readonly LocalTableColumn<Shop>[] | undefined,
    columns: Record<string, LocalColumn<Shop>> = map,
  ) =>
    createLocalQuery<Shop>({
      rows: [a, b],
      columns,
      locale: "en",
      tableColumns,
    });
  const idsOf = (query: DataTableQuery, t = T, columns = map) =>
    run(t, columns)(query).rows.map((row) => row.id);
  const filter = (id: string, t: string): DataTableQuery => ({
    filters: { [id]: { kind: "text", text: t } },
    limit: 10,
  });
  const pick = (id: string, selected: string[]): DataTableQuery => ({
    filters: { [id]: { kind: "categorical", selected } },
    limit: 10,
  });

  it.each([
    ["12.50", ["a"]],
    ["1,234", ["b"]],
    ["1234", []],
  ])("the search %j finds the shown text: %j", (t, rows) => {
    expect(idsOf(search(t))).toEqual(rows);
  });
  it.each([["status", '"in progress"', ["a"]]])(
    "a text filter on %s %j reads the shown text",
    (id, t, rows) => {
      expect(idsOf(filter(id, t))).toEqual(rows);
    },
  );
  // Guard that passes today. Planted break: the categorical filter reads the shown text, so ['in_progress'] finds none
  it.each([
    [["in_progress"], ["a"]],
    [["In progress"], []],
  ])("a selection %j reads the value's text: %j", (selected, rows) => {
    expect(idsOf(pick("status", selected))).toEqual(rows);
  });
  // Guard that passes today. Planted break: a sort ranking by the shown text, which puts "1,234.50" before "12.50"
  it("sorts by the value, not the shown text", () => {
    expect(
      idsOf({ sort: [{ id: "amount", direction: "desc" }], limit: 10 }),
    ).toEqual(["b", "a"]);
  });
  // Guard that passes today
  it.each([
    ["12.50", []],
    ["12.5", ["a"]],
  ])("without tableColumns the search %j gives %j", (t, rows) => {
    // run(undefined): idsOf's default would put T back in place of an undefined argument
    expect(ids(run(undefined)(search(t)).rows)).toEqual(rows);
  });
  // Planted break: the table value placed before the map's filterValue
  it("the map's filterValue stays the search text before a table value", () => {
    const columns = {
      ...map,
      amount: { filterValue: ({ row }: { row: Shop }) => String(row.amount) },
    };
    expect(idsOf(search("12.5"), T, columns)).toEqual(["a"]);
    expect(idsOf(search("12.50"), T, columns)).toEqual([]);
  });
  // Planted break: the map entry's own `value` read before the table column's
  it("a table value comes before the map entry's own value", () => {
    const columns = {
      ...map,
      amount: { value: ({ row }: { row: Shop }) => row.amount * 2 },
    };
    expect(idsOf(search("12.50"), T, columns)).toEqual(["a"]);
    expect(idsOf(search("25"), T, columns)).toEqual([]);
  });
  // Planted breaks: `searchable: false` ignored with a table value (search finds a); a text filter on the mapped column
  // reading no shown text (the filter finds none)
  it("a mapped searchable: false column is out of the search but its text filter reads the shown text", () => {
    const columns = { ...map, amount: { searchable: false } };
    expect(idsOf(search("12.50"), T, columns)).toEqual([]);
    expect(idsOf(filter("amount", "12.50"), T, columns)).toEqual(["a"]);
  });
  // Planted break: a column without a `value` searched by some invented text, or skipped
  it("a table column without a value is searched as LOCAL-24 reads the property", () => {
    const t: readonly LocalTableColumn<Shop>[] = [{ id: "amount" }, T[1]];
    expect(idsOf(search("12.5"), t)).toEqual(["a"]);
    expect(idsOf(search("12.50"), t)).toEqual([]);
    // The other column's value is read in the same query: a query that ignores `tableColumns` finds none
    expect(idsOf(search("progress"), t)).toEqual(["a"]);
  });
  it("reads only the id and value of a table column: a `cell` and a `label` change nothing, and a DataTableColumn fits the type", () => {
    // A placeholder snippet: the search never renders it
    const cell = (() => undefined) as unknown as Snippet<
      [{ row: Shop; column: DataTableColumn<Shop> }]
    >;
    const typed: DataTableColumn<Shop>[] = [
      {
        id: "amount",
        label: "Amount",
        value: shownAmount,
        cell,
        sortable: ["asc", "desc"],
      },
      { id: "status", label: "Status", cell },
    ];
    // Planted break: the search reading what the cell shows, or the label, or refusing the other keys
    expect(idsOf(search("12.50"), typed)).toEqual(["a"]);
    expect(idsOf(search("Amount"), typed)).toEqual([]);
  });
});

// @spec("LOCAL-59")
describe("LOCAL-59", () => {
  /** Rows a and b whose getters `status` and `note` count their reads; `reads()` is the count so far. */
  function counted() {
    let n = 0;
    const row = (id: string, amount: number, status: string) => ({
      id,
      amount,
      get status() {
        n += 1;
        return status;
      },
      get note() {
        n += 1;
        return "hidden";
      },
    });
    type CountedRow = ReturnType<typeof row>;
    const rows = [row("a", 12.5, "in_progress"), row("b", 30, "done")];
    const run = createLocalQuery<CountedRow>({
      rows,
      locale: "en",
      columns: {
        amount: {},
        code: { value: ({ row: r }) => "c" + r.amount },
      },
      tableColumns: [
        { id: "amount" },
        {
          id: "status",
          value: ({ row: r }) => (r.amount === 12.5 ? "In progress" : "Done"),
        },
        { id: "note" },
      ],
    });
    const idsOf = (query: DataTableQuery) => run(query).rows.map((r) => r.id);
    return { run, idsOf, reads: () => n };
  }

  // A query that ignores `tableColumns` finds none. Planted break: reading the row's property `status` for the column
  // (reads > 0 and the text would be 'in_progress')
  it.each([["progress", ["a"]]])(
    "the search %j finds the table column's text: %j",
    (t, rows) => {
      const { idsOf, reads } = counted();
      expect(idsOf(search(t))).toEqual(rows);
      expect(reads()).toBe(0);
    },
  );
  // Passes today. Planted break: a column without a `value` searched by the row's property (finds 'hidden')
  it("does not search a column without a value, and reads no property of it", () => {
    const { idsOf, reads } = counted();
    expect(idsOf(search("hidden"))).toEqual([]);
    expect(reads()).toBe(0);
  });
  // Passes today. Planted break: the table column's value dropped for a map entry's, or the map's column left out
  it("still searches the map's column that tableColumns does not hold", () => {
    const { idsOf, reads } = counted();
    expect(idsOf(search("c30"))).toEqual(["b"]);
    expect(reads()).toBe(0);
  });
  // Passes today. Planted break: a table column's id joining the map for a sort or a filter (LOCAL-05 refuses instead)
  it.each([
    [
      "sort status asc",
      { sort: [{ id: "status", direction: "asc" }] },
      "status",
    ],
    ["text filter status", filter("status", "x"), "status"],
    ["sort note asc", { sort: [{ id: "note", direction: "asc" }] }, "note"],
  ] as [string, DataTableQuery, string][])(
    "refuses a %s as LOCAL-05 says",
    (_row, query, id) => {
      const { run, reads } = counted();
      const error = refusal(() => run({ ...query, limit: 10 }));
      expect(error.message).toContain(`"${id}"`);
      expect(reads()).toBe(0);
    },
  );
  function filter(id: string, t: string): DataTableQuery {
    return { filters: { [id]: { kind: "text", text: t } }, limit: 10 };
  }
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

// Linear time is shown by growth, not by an elapsed time: a text four times as long takes about four times as long
// (the split of a text quadratic in its length took 2.5 s and more at 100,000 characters, MEASURED 2026-12-05)

// @spec("LOCAL-44")
describe("LOCAL-44", () => {
  const long = (pairs: number): string => "\u201C ".repeat(pairs);
  it.each([
    ["search", search, long],
    ["text filter", text, long],
    ["search after a closed phrase", search, (n: number) => `"x" ${long(n)}`],
  ])(
    "a %s of 50,000 opening curly quotes and spaces is answered with no row, in time that grows with the text",
    (_kind, of, textOf) => {
      const run = build(rowsOf(["x"]));
      expect(ids(run(of(textOf(50_000))).rows)).toEqual([]);
      const { small, large, linear } = takesLinearTime(
        (pairs) => run(of(textOf(pairs))),
        50_000,
      );
      expect(linear, `12,500 pairs: ${small} ms, 50,000: ${large} ms`).toBe(
        true,
      );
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

it.each(["  ", "\t", "\u00a0", "\u3000", "\u2003 "])(
  "a search and a text filter of white space alone (%j) hide no row, as the table shows none",
  (blank) => {
    const run = build(rowsOf(["x", "y"]));
    expect(ids(run(search(blank)).rows)).toEqual(["a", "b"]);
    expect(ids(run(text(blank)).rows)).toEqual(["a", "b"]);
  },
);
