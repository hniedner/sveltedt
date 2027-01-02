// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createLocalQuery, isQueryRefusal } from "./query.ts";
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import type { LocalColumn, LocalQueryOptions } from "./query.ts";
import { NULLS, UNCLEAR } from "../../../test/unclear-queries.ts";

// The examples: R is 25 rows r0 to r24 in order, M is the map { id: {} }
type Row = { id: string };
const R: Row[] = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}` }));
const M: Record<string, LocalColumn<Row>> = { id: {} };

const ids = (rows: readonly Row[]) => rows.map((row) => row.id);
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `r${from + i}`);

// A JavaScript caller's value the types reject
const bad = <T>(value: unknown) => value as T;
const options = (over: Record<string, unknown> = {}) =>
  bad<LocalQueryOptions<Row>>({
    rows: R,
    columns: M,
    locale: "en",
    ...over,
  });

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

// @spec("LOCAL-01")
describe("LOCAL-01", () => {
  const rows: [string, Row[], Record<string, unknown>, string[], number][] = [
    ["R, limit 10", R, { limit: 10 }, range(0, 9), 25],
    ["R, offset 10", R, { offset: 10, limit: 10 }, range(10, 19), 25],
    ["R, offset 20", R, { offset: 20, limit: 10 }, range(20, 24), 25],
    ["R, limit 100", R, { offset: 0, limit: 100 }, range(0, 24), 25],
    ["R, offset 25", R, { offset: 25, limit: 10 }, [], 25],
    ["R, offset 40", R, { offset: 40, limit: 10 }, [], 25],
    ["[]", [], { limit: 10 }, [], 0],
    [
      "R, explicit defaults, offset 5, limit 2",
      R,
      { sort: [], filters: {}, search: "", offset: 5, limit: 2 },
      ["r5", "r6"],
      25,
    ],
  ];
  it.each(rows)("pages %s", (_row, source, q, page, count) => {
    const query = createLocalQuery<Row>({
      rows: source,
      columns: M,
      locale: "en",
    });
    const answer = query(q as unknown as DataTableQuery);
    expect(ids(answer.rows)).toEqual(page);
    expect(answer.total).toBe(count);
    expect(answer.unfilteredTotal).toBe(count);
  });
});

// @spec("LOCAL-02")
describe("LOCAL-02", () => {
  it("returns the given row objects themselves", () => {
    const page = createLocalQuery<Row>(options())({ limit: 10 }).rows;
    expect(page).toHaveLength(10);
    expect(page[0]).toBe(R[0]);
    expect(page[9]).toBe(R[9]);
  });
});

it("applies filters held in an object without a prototype, as a query parser makes one", () => {
  const filters = Object.assign(
    Object.create(null) as NonNullable<DataTableQuery["filters"]>,
    { id: { kind: "text", text: "r7" } },
  );
  const page = createLocalQuery<Row>(options())({ filters, limit: 10 });
  expect(ids(page.rows)).toEqual(["r7"]);
});

// @spec("LOCAL-03")
describe("LOCAL-03", () => {
  it.each([
    [10, range(0, 9)],
    [100, range(0, 24)],
  ])(
    "limit %i: a new list each time, and the given list unchanged",
    (limit, page) => {
      const source = [...R];
      const run = createLocalQuery<Row>(options({ rows: source }));
      const first = run({ limit }).rows;
      expect(first).not.toBe(source);
      first.length = 0;
      first.push({ id: "intruder" });
      expect(ids(run({ limit }).rows)).toEqual(page);
      expect(ids(source)).toEqual(range(0, 24));
    },
  );
});

// LOCAL-04's queries, each refused naming the field: also LOCAL-64's
const QUERIES_04: [string, unknown, string][] = [
  ...[-1, 1.5, "0", NaN, Infinity].map((offset): [string, unknown, string] => [
    `offset ${String(offset)}`,
    { offset, limit: 10 },
    "offset",
  ]),
  ...[{}, { limit: 0 }, { limit: -1 }, { limit: 2.5 }, { limit: "10" }].map(
    (q): [string, unknown, string] => [JSON.stringify(q), q, "limit"],
  ),
  ["limit Infinity", { limit: Infinity }, "limit"],
  ["sort 'id'", { sort: "id", limit: 10 }, "sort"],
  [
    "sort an array-like object",
    { sort: { 0: { id: "id", direction: "asc" }, length: 1 }, limit: 10 },
    "sort",
  ],
  [
    "sort direction up",
    { sort: [{ id: "id", direction: "up" }], limit: 10 },
    "sort",
  ],
  ["sort without id", { sort: [{ direction: "asc" }], limit: 10 }, "sort"],
  ["sort [null]", { sort: [null], limit: 10 }, "sort"],
  // A hole, which only a JavaScript caller makes: every and map skip it
  ["sort with a hole", { sort: new Array(1), limit: 10 }, "sort"],
  [
    "a hole after a good sort entry",
    {
      sort: Object.assign(new Array(2), {
        0: { id: "id", direction: "asc" },
      }),
      limit: 10,
    },
    "sort",
  ],
  ["filters []", { filters: [], limit: 10 }, "filters"],
  ...UNCLEAR,
  ...NULLS,
  ["search 3", { search: 3, limit: 10 }, "search"],
  ["null", null, "query"],
  ["'q'", "q", "query"],
  [
    "a null sort entry after a good one",
    { sort: [{ id: "id", direction: "asc" }, null], limit: 10 },
    "sort",
  ],
  [
    "a bad direction after a good entry",
    {
      sort: [
        { id: "id", direction: "asc" },
        { id: "name", direction: "up" },
      ],
      limit: 10,
    },
    "sort",
  ],
];

// @spec("LOCAL-04")
describe("LOCAL-04", () => {
  const rows = QUERIES_04;

  it.each(rows.map(([row, q, named]) => [row, named, q] as const))(
    "refuses %s, naming %s",
    (_row, named, q) => {
      const run = createLocalQuery<Row>(options());
      const error = refusal(() => run(bad<DataTableQuery>(q)));
      expect(error.message).toContain(
        named === "query"
          ? "The query must be an object"
          : `The query's ${named} must be`,
      );
    },
  );

  it("refuses a sort that names a column twice, naming sort and saying at most once", () => {
    const run = createLocalQuery<Row>(options());
    const sort = [
      { id: "id", direction: "asc" },
      { id: "id", direction: "desc" },
    ];
    const error = refusal(() => run(bad<DataTableQuery>({ sort, limit: 10 })));
    expect(error.message).toContain("The query's sort must be");
    expect(error.message).toContain("at most once");
  });

  it("still answers a good query after a refusal", () => {
    const run = createLocalQuery<Row>(options());
    refusal(() => run(bad<DataTableQuery>({ limit: 0 })));
    expect(ids(run({ offset: 5, limit: 2 }).rows)).toEqual(["r5", "r6"]);
  });
});

// LOCAL-05's map and queries, each refused naming the id: also LOCAL-64's
const MAP_05: Record<string, LocalColumn<Row>> = { id: {}, name: {} };
const TEXT_05 = { kind: "text", text: "x" };
const LONG_ID_05 = "<b>".repeat(25_000) + "x".repeat(25_000);
const QUERIES_05: [string, unknown, string, string][] = [
  [
    "sort on city",
    { sort: [{ id: "city", direction: "asc" }], limit: 10 },
    '"city"',
    "sort",
  ],
  [
    "sort id then city",
    {
      sort: [
        { id: "id", direction: "asc" },
        { id: "city", direction: "desc" },
      ],
      limit: 10,
    },
    '"city"',
    "sort",
  ],
  [
    "filter on city",
    { filters: { city: TEXT_05 }, limit: 10 },
    '"city"',
    "filter",
  ],
  [
    "sort on toString",
    { sort: [{ id: "toString", direction: "asc" }], limit: 10 },
    '"toString"',
    "sort",
  ],
  [
    "filter on constructor",
    { filters: { constructor: TEXT_05 }, limit: 10 },
    '"constructor"',
    "filter",
  ],
  [
    "sort on a 64-character id",
    { sort: [{ id: "x".repeat(64), direction: "asc" }], limit: 10 },
    JSON.stringify("x".repeat(64)),
    "sort",
  ],
  [
    "sort on a 65-character id",
    { sort: [{ id: "x".repeat(65), direction: "asc" }], limit: 10 },
    "an id of 65 characters",
    "sort",
  ],
  [
    "filter on a 100,000-character id",
    { filters: { [LONG_ID_05]: TEXT_05 }, limit: 10 },
    "an id of 100000 characters",
    "filter",
  ],
];

// @spec("LOCAL-05")
describe("LOCAL-05", () => {
  const MAP = MAP_05;
  const text = TEXT_05;
  const LONG_ID = LONG_ID_05;
  const rows = QUERIES_05;

  it.each(rows)("refuses %s", (_row, q, id, kind) => {
    const run = createLocalQuery<Row>(options({ columns: MAP }));
    const message = refusal(() => run(bad<DataTableQuery>(q))).message;
    expect(message).toContain(id);
    expect(message.toLowerCase()).toContain(kind);
    expect(message.toLowerCase()).not.toContain(
      kind === "sort" ? "filter" : "sort",
    );
  });

  it("names an id longer than 64 characters by its length alone", () => {
    const run = createLocalQuery<Row>(options({ columns: MAP }));
    for (const q of [
      { sort: [{ id: LONG_ID, direction: "asc" }], limit: 10 },
      { filters: { [LONG_ID]: text }, limit: 10 },
    ]) {
      const message = refusal(() => run(bad<DataTableQuery>(q))).message;
      expect(message.length).toBeLessThan(200);
      expect(message).not.toMatch(/xxxx|<b>/);
    }
  });

  it("does not refuse a sort and a filter on columns the map holds", () => {
    const run = createLocalQuery<Row>(options({ columns: MAP }));
    const answer = run(
      bad<DataTableQuery>({
        sort: [
          { id: "id", direction: "asc" },
          { id: "name", direction: "desc" },
        ],
        filters: { id: text, name: text },
        limit: 10,
      }),
    );
    expect(answer.unfilteredTotal).toBe(25);
  });
});

// @spec("LOCAL-63")
describe("LOCAL-63", () => {
  // The ids of the spec's table, the same as CONN-58's: the id, what the message names, the raw text it must not hold
  const ids: [string, string, string, string][] = [
    ["64 x", "x".repeat(64), JSON.stringify("x".repeat(64)), "an id of"],
    ["65 x", "x".repeat(65), "an id of 65 characters", "x".repeat(65)],
    [
      "33 astral",
      "\u{1F600}".repeat(33),
      "an id of 66 characters",
      "\u{1F600}",
    ],
    ["U+2028", "a\u2028b", '"a\\u2028b"', "\u2028"],
    ["U+2029", "a\u2029b", '"a\\u2029b"', "\u2029"],
    ["U+202E", "\u202Eevil", '"\\u202eevil"', "\u202E"],
    ["U+0085", "x\u0085y", '"x\\u0085y"', "\u0085"],
    ["U+FEFF", "\uFEFFid", '"\\ufeffid"', "\uFEFF"],
    ["U+E0001", "\u{E0001}t", '"\\udb40\\udc01t"', "\u{E0001}"],
    ["quote and backslash", 'q"\\', '"q\\"\\\\"', '"q"\\"'],
  ];

  it.each(ids)(
    "%s: a sort id the map does not hold is named by the one rule",
    (_, id, named, raw) => {
      const run = createLocalQuery<Row>(options());
      const q = { sort: [{ id, direction: "asc" }], limit: 10 };
      const message = refusal(() => run(bad<DataTableQuery>(q))).message;
      expect(message).toContain(named);
      expect(message).not.toContain(raw);
    },
  );

  // The id of each other message that names a column id, through the map entry that gives it
  const K = "a\u2028b";
  const sortK = { sort: [{ id: K, direction: "asc" }], limit: 10 };
  const searchR = { search: "r", limit: 10 };
  const throws = () => {
    throw new Error("x");
  };
  const sites: [
    string,
    Record<string, unknown>,
    Record<string, unknown> | undefined,
  ][] = [
    ["an entry field of the wrong kind", { value: 5 }, undefined],
    ["a value that throws", { value: throws }, sortK],
    ["a value the order cannot read", { value: () => () => 0 }, sortK],
    ["a filterValue that returns no text", { filterValue: () => 5 }, searchR],
    ["a value the search cannot read", { value: () => () => 0 }, searchR],
  ];
  it.each(sites)("names the id of %s by the one rule", (_, entry, q) => {
    const message = refusal(() => {
      const run = createLocalQuery<Row>(options({ columns: { [K]: entry } }));
      if (q !== undefined) run(bad<DataTableQuery>(q));
    }).message;
    expect(message).toContain('"a\\u2028b"');
    expect(message).not.toContain("\u2028");
  });

  it("names a filter id the map does not hold by the one rule", () => {
    const run = createLocalQuery<Row>(options());
    const q = {
      filters: { "a\u2028b": { kind: "text", text: "x" } },
      limit: 10,
    };
    const message = refusal(() => run(bad<DataTableQuery>(q))).message;
    expect(message).toContain('"a\\u2028b"');
    expect(message).not.toContain("\u2028");
  });

  it("names the id of a map entry that is not an object by the one rule", () => {
    const error = refusal(() =>
      createLocalQuery<Row>(options({ columns: { ["a\u2028b"]: 5 } })),
    );
    const message = error.message;
    expect(message).toContain('"a\\u2028b"');
    expect(message).not.toContain("\u2028");
  });

  it("names the id of a filter whose state has neither shape by the one rule", () => {
    const run = createLocalQuery<Row>(
      options({ columns: { ["a\u2028b"]: {} } }),
    );
    const q = { filters: { "a\u2028b": { kind: "x" } }, limit: 10 };
    const message = refusal(() => run(bad<DataTableQuery>(q))).message;
    expect(message).toContain('"a\\u2028b"');
    expect(message).not.toContain("\u2028");
  });
});

// LOCAL-06's options, each refused naming what it names: also LOCAL-64's
const OPTIONS_06: [string, Record<string, unknown>, string[]][] = [
  ["rows {}", { rows: {} }, ["rows"]],
  ["rows null", { rows: null }, ["rows"]],
  ["a null row", { rows: [{ id: "r0" }, null] }, ["rows", "row 1"]],
  ["a text row", { rows: [{ id: "r0" }, "r1"] }, ["rows", "row 1"]],
  ["columns []", { columns: [] }, ["columns"]],
  ["columns null", { columns: null }, ["columns"]],
  ["columns 'id'", { columns: "id" }, ["columns"]],
  ["entry null", { columns: { id: null } }, ['"id"']],
  ["entry 'x'", { columns: { id: "x" } }, ['"id"']],
  ["entry []", { columns: { id: [] } }, ['"id"']],
  // ['en'] is a list Intl itself reads as the tag 'en': only a text is a tag
  ...[undefined, 5, "", "x", "en_US", ["en"]].map(
    (locale): [string, Record<string, unknown>, string[]] => [
      `locale ${JSON.stringify(locale)}`,
      { locale },
      // The option's own sentence, not an engine's error that names the locale
      ["locale must be a BCP 47 language tag"],
    ],
  ),
];

// @spec("LOCAL-06")
describe("LOCAL-06", () => {
  const rows = OPTIONS_06;

  it.each(rows)("refuses %s", (_row, over, named) => {
    const error = refusal(() => createLocalQuery<Row>(options(over)));
    for (const word of named) expect(error.message).toContain(word);
  });

  // The first row that is not an object is named, not a later one
  it("names the first of two rows that are not objects", () => {
    const over = { rows: [{ id: "r0" }, null, "r2"] };
    const error = refusal(() => createLocalQuery<Row>(options(over)));
    expect(error.message).toContain("row 1");
    expect(error.message).not.toContain("row 2");
  });

  const accepted: [string, Record<string, unknown>][] = [
    ["columns {}", { columns: {} }],
    ["locale 'en'", { locale: "en" }],
    ["locale 'de-DE'", { locale: "de-DE" }],
    ["locale 'tr'", { locale: "tr" }],
  ];
  it.each(accepted)("does not refuse %s", (_row, over) => {
    const run = createLocalQuery<Row>(options(over));
    expect(run({ limit: 10 }).unfilteredTotal).toBe(25);
  });
});

// @spec("LOCAL-60")
describe("LOCAL-60", () => {
  const holey = (): unknown[] => {
    const list: unknown[] = [{ id: "a" }];
    list[2] = { id: "b" };
    return list;
  };
  // The map M holds `id`; a table column of another id joins the search by its text (LOCAL-59)
  const refused: [string, unknown, string[]][] = [
    ["{}", {}, []],
    ["'x'", "x", []],
    ["null", null, []],
    ["[null]", [null], ["0"]],
    ["['amount']", ["amount"], ["0"]],
    ["[{ id: 'a' }, { id: 3 }]", [{ id: "a" }, { id: 3 }], ["1"]],
    ["[{ id: 'a' }, {}]", [{ id: "a" }, {}], ["1"]],
    ["[{ id: 'a', value: 'x' }]", [{ id: "a", value: "x" }], ["0"]],
    ["[{ id: 'a' }, { id: 'a' }]", [{ id: "a" }, { id: "a" }], ["0", "1"]],
    // A hole is no object: refused at its index, not skipped
    // A list of length 3 whose item 1 is a hole
    ["[{ id: 'a' }, (hole), { id: 'b' }]", holey(), ["1"]],
  ];
  it.each(refused)("refuses tableColumns %s", (_row, tableColumns, indexes) => {
    const error = refusal(() =>
      createLocalQuery<Row>(options({ tableColumns })),
    );
    expect(error.message).toContain("tableColumns");
    for (const index of indexes)
      expect(error.message).toMatch(new RegExp(`\\b${index}\\b`));
  });

  // Planted breaks that turn these red: a strict key check on an item, `undefined` or [] refused
  const accepted: [string, unknown][] = [
    ["absent", undefined],
    ["[]", []],
    [
      "items with other keys",
      [{ id: "a", label: "A", cell: () => undefined, sortable: ["asc"] }],
    ],
  ];
  it.each(accepted)("does not refuse tableColumns %s", (_row, tableColumns) => {
    const run = createLocalQuery<Row>(options({ tableColumns }));
    expect(run({ limit: 10 }).unfilteredTotal).toBe(25);
  });

  // What the table draws of a value its type rules out, as a server's answer can hold one (data-text.test.ts)
  it.each([
    [null, "null", 0],
    [undefined, "undefined", 0],
    [5, "5", 25],
    [true, "true", 25],
    [["red", "blue"], "red,blue", 25],
    [{ toString: 1 }, "toString", 0],
  ])("reads a value %j as the text the cell shows", (held, text, total) => {
    const run = createLocalQuery<Row>(
      options({
        columns: { ...M, v: {} },
        tableColumns: [{ id: "v", value: () => held }],
      }),
    );
    expect(run({ search: "x", limit: 10 }).total).toBe(0);
    for (const query of [
      { search: `"${text}"` },
      { filters: { v: { kind: "text" as const, text } } },
    ])
      expect(run({ ...query, limit: 10 }).total).toBe(total);
  });

  it("reads the list once, at creation: a later push or replaced value changes no answer", () => {
    const tableColumns = [{ id: "t", value: () => "zzz" }];
    const run = createLocalQuery<Row>(options({ tableColumns }));
    tableColumns.push({ id: "u", value: () => "qqq" });
    tableColumns[0] = { id: "t", value: () => "yyy" };
    // Planted break: the list or its items held by reference
    expect(run({ search: "zzz", limit: 10 }).total).toBe(25);
    expect(run({ search: "qqq", limit: 10 }).total).toBe(0);
    expect(run({ search: "yyy", limit: 10 }).total).toBe(0);
  });
  // An item read once: a getter that gives a valid value once and then none passes the check and is searched by
  // what the check saw. Planted break: the item's fields read again after the check
  it("reads each item's id and value once", () => {
    let reads = 0;
    let idReads = 0;
    const item = {
      get id() {
        idReads += 1;
        return "t";
      },
      get value() {
        reads += 1;
        return reads === 1 ? () => "zzz" : undefined;
      },
    };
    const run = createLocalQuery<Row>(options({ tableColumns: [item] }));
    expect(run({ search: "zzz", limit: 10 }).total).toBe(25);
    expect(reads).toBe(1);
    expect(idReads).toBe(1);
  });
  it("reads an item's value once, at creation", () => {
    const item = { id: "t", value: () => "zzz" };
    const run = createLocalQuery<Row>(options({ tableColumns: [item] }));
    item.value = () => "yyy";
    expect(run({ search: "zzz", limit: 10 }).total).toBe(25);
    expect(run({ search: "yyy", limit: 10 }).total).toBe(0);
  });
});

// @spec("LOCAL-64")
describe("LOCAL-64", () => {
  const word = "x".repeat(40_000);
  const sortOf = (id: string) => ({
    sort: [{ id, direction: "asc" as const }],
  });
  // Every query of LOCAL-04's and LOCAL-05's tables (their messages are proven there; LOCAL-05's with its map),
  // a sort naming a column twice, and LOCAL-27's and LOCAL-46's
  const refused: [string, unknown, Record<string, LocalColumn<Row>>?][] = [
    ...QUERIES_04.map(([row, q]): [string, unknown] => [`LOCAL-04: ${row}`, q]),
    ...QUERIES_05.map(
      ([row, q]): [string, unknown, Record<string, LocalColumn<Row>>] => [
        `LOCAL-05: ${row}`,
        q,
        MAP_05,
      ],
    ),
    [
      "a sort naming a column twice (LOCAL-04)",
      {
        sort: [sortOf("id").sort[0], { id: "id", direction: "desc" }],
        limit: 10,
      },
    ],
    [
      "the filter state { kind: 'x' } (LOCAL-27)",
      { filters: { id: { kind: "x" } }, limit: 10 },
    ],
    ["a search word too long to match (LOCAL-46)", { search: word, limit: 10 }],
  ];
  it.each(refused)("%s has the name QueryRefusal", (_row, q, columns) => {
    const run = createLocalQuery<Row>(options(columns && { columns }));
    const error = refusal(() => run(bad<DataTableQuery>(q)));
    expect(error.name).toBe("QueryRefusal");
    expect(isQueryRefusal(error)).toBe(true);
  });

  it("keeps a refusal an Error that reads QueryRefusal in its text and stack and lists no own key", () => {
    const run = createLocalQuery<Row>(options());
    const error = refusal(() => run({ limit: 0 }));
    expect(String(error).startsWith("QueryRefusal: ")).toBe(true);
    expect(error.stack?.split("\n")[0]).toMatch(/^QueryRefusal: /);
    expect(Object.keys(error)).toEqual([]);
    expect(JSON.stringify(error)).toBe("{}");
  });

  it("lets a refusal's name be assigned and deleted, as a plain Error's: deleted, it reads Error", () => {
    const run = createLocalQuery<Row>(options());
    const error: Error = refusal(() => run({ limit: 0 }));
    error.name = "Other";
    expect(error.name).toBe("Other");
    expect(Reflect.deleteProperty(error, "name")).toBe(true);
    expect(error.name).toBe("Error");
  });

  const V = [
    { id: "r0", v: 1 },
    { id: "r1", v: 2 },
  ];
  const cause = new Error("boom");
  const throws = (): never => {
    throw cause;
  };
  // The options `createLocalQuery` refuses beyond LOCAL-06's table, one row per check (LOCAL-06's map entries,
  // LOCAL-12, LOCAL-60)
  const badOptions: [string, Partial<Record<string, unknown>>][] = [
    ["columns { id: 5 }", { columns: { id: 5 } }],
    ["a map entry of an unknown type", { columns: { id: { type: "x" } } }],
    ["tableColumns 5", { tableColumns: 5 }],
    ["tableColumns [5]", { tableColumns: [5] }],
    [
      "tableColumns naming an id twice",
      { tableColumns: [{ id: "a" }, { id: "a" }] },
    ],
    ["locale 'x'", { locale: "x" }],
    ["locale 'xx', which the host does not support", { locale: "xx" }],
  ];
  const faults: [string, () => unknown, unknown?][] = [
    // Every option of LOCAL-06's table, then one row per check of LOCAL-12 and LOCAL-60
    ...OPTIONS_06.map(([row, given]): [string, () => unknown] => [
      `the LOCAL-06 option ${row}`,
      () => createLocalQuery(options(given)),
    ]),
    ...badOptions.map(([row, given]): [string, () => unknown] => [
      `the option ${row}`,
      () => createLocalQuery(options(given)),
    ]),
    [
      "a sort by a column whose value gives a function (LOCAL-10)",
      () =>
        createLocalQuery(
          options({ rows: V, columns: { v: { value: () => () => 0 } } }),
        )({ ...sortOf("v"), limit: 10 }),
    ],
    [
      "a search over a column whose value gives a function",
      () =>
        createLocalQuery(
          options({ rows: V, columns: { v: { value: () => () => 0 } } }),
        )({ search: "r", limit: 10 }),
    ],
    [
      "a search over a column whose filterValue gives 5",
      () =>
        createLocalQuery(
          options({ rows: V, columns: { v: { filterValue: () => 5 } } }),
        )({ search: "r", limit: 10 }),
    ],
    [
      "a sort by a column whose value throws, with its cause (LOCAL-28)",
      () =>
        createLocalQuery(
          options({ rows: V, columns: { v: { value: throws } } }),
        )({ ...sortOf("v"), limit: 10 }),
      cause,
    ],
  ];
  it.each(faults)("%s keeps the name Error", (_row, call, cause) => {
    const error = refusal(call);
    expect(error.name).toBe("Error");
    expect(isQueryRefusal(error)).toBe(false);
    expect(error.cause).toBe(cause);
  });

  it.each([
    ["null", null, false],
    ["undefined", undefined, false],
    ["the text 'QueryRefusal'", "QueryRefusal", false],
    ["new Error('x')", new Error("x"), false],
    ["{}", {}, false],
    [
      "{ name: 'QueryRefusal' }, with no message",
      { name: "QueryRefusal" },
      false,
    ],
    [
      "a function named QueryRefusal, with a message",
      Object.assign(function QueryRefusal() {}, { message: "m" }),
      false,
    ],
    [
      "{ name: 'QueryRefusal', message: 'm' }",
      { name: "QueryRefusal", message: "m" },
      true,
    ],
  ])("isQueryRefusal(%s)", (_label, value, expected) => {
    expect(isQueryRefusal(value)).toBe(expected);
  });
});

// A server's JSON holds null where the type says text: one such row must not stop the search of the others
describe("a filterValue that gives null or undefined for a row reads as no value", () => {
  const people: { id: string; unit?: string | null }[] = [
    { id: "a", unit: "Lung" },
    { id: "b", unit: null },
    { id: "c" },
  ];
  const run = createLocalQuery({
    rows: people,
    columns: { unit: { filterValue: ({ row }) => row.unit } },
    locale: "en",
  });
  const unit = (state: DataTableFilterState) => ({ filters: { unit: state } });
  it.each<[string, Omit<DataTableQuery, "limit">, string[]]>([
    ["the search", { search: "lung" }, ["a"]],
    ["a search that leaves out", { search: "!lung" }, ["b", "c"]],
    ["a search for the word null", { search: "null" }, []],
    ["a text filter", unit({ kind: "text", text: "lun" }), ["a"]],
    [
      "the option for no value",
      unit({ kind: "categorical", selected: [""] }),
      ["b", "c"],
    ],
  ])("%s finds the rows", (_label, query, found) => {
    const answer = run({ ...query, limit: 10 });
    expect(answer.rows.map(({ id }) => id)).toEqual(found);
  });
  it.each([0, false, NaN])("but %s is no text", (held) => {
    const run = createLocalQuery({
      rows: [{ id: "a" }],
      columns: { unit: { filterValue: () => held as unknown as string } },
      locale: "en",
    });
    expect(() => run({ search: "lung", limit: 10 })).toThrow(
      "must return a text",
    );
  });
});

describe("a value of a kind no data holds is a mistake in the map, which a search names", () => {
  it.each([
    ["function", () => "Alpha"],
    ["symbol", Symbol("Alpha")],
  ])("%s", (kind, held) => {
    const run = createLocalQuery({
      rows: [{ id: "a" }],
      columns: { name: { value: () => held } },
      locale: "en",
    });
    expect(() => run({ search: "Alpha", limit: 10 })).toThrow(
      `cannot search a value of kind ${kind} (row 0)`,
    );
  });
});
