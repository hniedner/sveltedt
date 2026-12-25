// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createLocalQuery } from "./query.ts";
import type { DataTableQuery } from "../types.ts";

// The reuse statements' examples: rows a { v: 2, w: 'x' }, b { v: 1, w: 'y' }, c { v: 3, w: 'x' }; the map
// { v: { sortValue: Sv, filterValue: Fv }, w: { sortValue: Sw, filterValue: Fw } }, each function returning the row's
// v or w (Fv as text) and counting its calls; the locale 'en'; limit 2 unless a query gives it.
type Row = { id: string; v?: unknown; w?: unknown };
type Calls = { Sv: number; Sw: number; Fv: number; Fw: number };

const abc: Row[] = [
  { id: "a", v: 2, w: "x" },
  { id: "b", v: 1, w: "y" },
  { id: "c", v: 3, w: "x" },
];
const ids = (rows: readonly Row[]) => rows.map((row) => row.id);

/** A query function over `rows` with the section's counting map, and the calls made since the last `take`. */
function counted(rows: Row[] = abc) {
  const calls: Calls = { Sv: 0, Sw: 0, Fv: 0, Fw: 0 };
  const query = createLocalQuery<Row>({
    rows,
    locale: "en",
    columns: {
      v: {
        sortValue: ({ row }) => (calls.Sv++, row.v),
        filterValue: ({ row }) => (calls.Fv++, String(row.v)),
      },
      w: {
        sortValue: ({ row }) => (calls.Sw++, row.w),
        filterValue: ({ row }) => (calls.Fw++, String(row.w)),
      },
    },
  });
  const take = (): Calls => {
    const made = { ...calls };
    calls.Sv = calls.Sw = calls.Fv = calls.Fw = 0;
    return made;
  };
  return { query, take };
}

/** The calls of a counting map that has only column v, whose `value` is V. */
function countedV(rows: Row[] = abc) {
  let V = 0;
  const query = createLocalQuery<Row>({
    rows,
    locale: "en",
    columns: { v: { value: ({ row }) => (V++, row.v) } },
  });
  const take = () => {
    const made = V;
    V = 0;
    return made;
  };
  return { query, take };
}

const asc = (id: string) => ({ id, direction: "asc" as const });
const desc = (id: string) => ({ id, direction: "desc" as const });
const text = (id: string, t: string) => ({
  [id]: { kind: "text" as const, text: t },
});
const selection = (id: string, selected: string[]) => ({
  [id]: { kind: "categorical" as const, selected },
});
const q = (query: Partial<DataTableQuery>): DataTableQuery => ({
  limit: 2,
  ...query,
});

// The sequence runs on one function, in order; each query's page, total and calls are asserted
const sequence: {
  n: number;
  query: DataTableQuery;
  page: string[];
  total: number;
  calls: Partial<Calls>;
}[] = [
  {
    n: 1,
    query: q({ sort: [asc("v")] }),
    page: ["b", "a"],
    total: 3,
    calls: { Sv: 3 },
  },
  {
    n: 2,
    query: q({ sort: [asc("v")], offset: 2 }),
    page: ["c"],
    total: 3,
    calls: {},
  },
  {
    n: 3,
    query: q({ sort: [desc("v")] }),
    page: ["c", "a"],
    total: 3,
    calls: {},
  },
  {
    n: 4,
    query: q({ sort: [asc("w"), desc("v")] }),
    page: ["c", "a"],
    total: 3,
    calls: { Sw: 3 },
  },
  {
    n: 5,
    query: q({ sort: [asc("w"), desc("v")], filters: text("w", "x") }),
    page: ["c", "a"],
    total: 2,
    calls: { Fw: 3 },
  },
  {
    n: 6,
    query: q({
      sort: [asc("w"), desc("v")],
      filters: text("w", "x"),
      offset: 1,
    }),
    page: ["a"],
    total: 2,
    calls: {},
  },
  {
    n: 7,
    query: q({ sort: [asc("v")], filters: text("w", "x") }),
    page: ["a", "c"],
    total: 2,
    calls: {},
  },
  {
    n: 8,
    query: q({ sort: [asc("v")], filters: text("v", "2") }),
    page: ["a"],
    total: 1,
    calls: { Fv: 3 },
  },
  {
    n: 9,
    query: q({ sort: [asc("v")], filters: text("w", "x") }),
    page: ["a", "c"],
    total: 2,
    calls: { Fw: 3 },
  },
  // query 10 is the refusal, below
  {
    n: 11,
    query: q({ sort: [asc("v")], filters: text("w", "x"), offset: 1 }),
    page: ["c"],
    total: 2,
    calls: {},
  },
  {
    n: 12,
    query: q({ sort: [asc("v")], filters: selection("w", ["x"]) }),
    page: ["a", "c"],
    total: 2,
    calls: { Fw: 3 },
  },
  {
    n: 13,
    query: q({ sort: [asc("v")], filters: selection("w", ["y"]) }),
    page: ["b"],
    total: 1,
    calls: { Fw: 3 },
  },
  {
    n: 14,
    query: q({ sort: [asc("v")], filters: selection("v", ["y"]) }),
    page: [],
    total: 0,
    calls: { Fv: 3 },
  },
  {
    n: 15,
    query: q({ sort: [asc("w"), asc("v")] }),
    page: ["a", "c"],
    total: 3,
    calls: {},
  },
  {
    n: 16,
    query: q({ sort: [asc("w"), desc("v")] }),
    page: ["c", "a"],
    total: 3,
    calls: {},
  },
  { n: 17, query: q({ limit: 3 }), page: ["a", "b", "c"], total: 3, calls: {} },
  { n: 18, query: q({ limit: 1 }), page: ["a"], total: 3, calls: {} },
  {
    n: 19,
    query: q({ search: "y" }),
    page: ["b"],
    total: 1,
    calls: { Fv: 3, Fw: 3 },
  },
  { n: 20, query: q({}), page: ["a", "b"], total: 3, calls: {} },
];

// The sequence serves LOCAL-29 to LOCAL-32; a statement carries one marker, so it is filed under the first
// @spec("LOCAL-29")
describe("LOCAL-29 to LOCAL-32: the sequence of what a later query reuses", () => {
  it("answers each query with its page and total and the calls the table gives", () => {
    const { query, take } = counted();
    const none: Calls = { Sv: 0, Sw: 0, Fv: 0, Fw: 0 };
    for (const step of sequence) {
      const label = `query ${step.n}`;
      const page = query(step.query);
      expect({ label, page: ids(page.rows), total: page.total }).toEqual({
        label,
        page: step.page,
        total: step.total,
      });
      expect({ label, calls: take() }).toEqual({
        label,
        calls: { ...none, ...step.calls },
      });
      if (step.n === 9) {
        // query 10: sort by 'z' is refused (LOCAL-05) and reads nothing
        expect(() => query(q({ sort: [asc("z")] }))).toThrow(Error);
        expect({ label: "query 10", calls: take() }).toEqual({
          label: "query 10",
          calls: none,
        });
      }
    }
  });
});

// @spec("LOCAL-29")
describe("LOCAL-29", () => {
  it("reads a column's value once per row, whichever direction the sort gives it", () => {
    const { query, take } = countedV();
    expect(ids(query(q({ sort: [asc("v")] })).rows)).toEqual(["b", "a"]);
    expect(take()).toBe(3);
    expect(ids(query(q({ sort: [desc("v")] })).rows)).toEqual(["c", "a"]);
    expect(take()).toBe(0);
    expect(ids(query(q({ sort: [asc("v")] })).rows)).toEqual(["b", "a"]);
    expect(take()).toBe(0);
  });

  it("keeps the values a refused sort read: w asc, v asc is refused, then w desc reads none", () => {
    const rows: Row[] = [
      { id: "a", v: 1, w: 1 },
      { id: "b", v: () => 0, w: 2 },
      { id: "c", v: 3, w: 3 },
    ];
    const { query, take } = counted(rows);
    expect(() => query(q({ sort: [asc("w"), asc("v")] }))).toThrow(Error);
    expect(take().Sw).toBe(3);
    expect(ids(query(q({ sort: [desc("w")] })).rows)).toEqual(["c", "b"]);
    expect(take().Sw).toBe(0);
  });
});

// @spec("LOCAL-30")
describe("LOCAL-30", () => {
  it("compares the query after a refusal raised while filtering with the last answered one", () => {
    let V = 0;
    const query = createLocalQuery<Row>({
      rows: [
        { id: "a", v: 2, w: "x" },
        { id: "b", v: 1, w: () => 0 },
        { id: "c", v: 3, w: "x" },
      ],
      locale: "en",
      columns: { v: { value: ({ row }) => (V++, row.v) }, w: {} },
    });
    const first = q({ sort: [asc("v")], filters: text("v", "2") });
    expect(ids(query(first).rows)).toEqual(["a"]);
    expect(V).toBe(6);
    expect(() =>
      query(q({ sort: [desc("v")], filters: text("w", "x") })),
    ).toThrow(/"w"/);
    V = 0;
    const again = query(first);
    expect({ page: ids(again.rows), total: again.total, V }).toEqual({
      page: ["a"],
      total: 1,
      V: 0,
    });
  });

  const both = {
    v: { kind: "text" as const, text: "2" },
    w: { kind: "categorical" as const, selected: ["x"] },
  };

  it("reads nothing for a page change under filters written in another key order", () => {
    const { query, take } = counted();
    const first = query(q({ filters: both, search: "x" }));
    expect(ids(first.rows)).toEqual(["a"]);
    expect(take().Fv).toBeGreaterThan(0);
    const again = query(
      q({ filters: { w: both.w, v: both.v }, search: "x", offset: 1 }),
    );
    expect(ids(again.rows)).toEqual([]);
    expect(again.total).toBe(1);
    expect(take()).toEqual({ Sv: 0, Sw: 0, Fv: 0, Fw: 0 });
  });

  it("reads no property of a row for a page change", () => {
    let reads = 0;
    class Counted {
      readonly id: string;
      readonly #value: number;
      constructor(id: string, value: number) {
        this.id = id;
        this.#value = value;
      }
      get v() {
        reads++;
        return this.#value;
      }
    }
    const rows = [
      new Counted("a", 2),
      new Counted("b", 12),
      new Counted("c", 1),
      new Counted("d", 22),
    ];
    const query = createLocalQuery<Counted>({
      rows,
      columns: { v: {} },
      locale: "en",
    });
    const first = query({ sort: [asc("v")], search: "2", limit: 1 });
    expect(first.rows.map((row) => row.id)).toEqual(["a"]);
    expect(first.total).toBe(3);
    expect(reads).toBeGreaterThan(0);
    reads = 0;
    const next = query({ sort: [asc("v")], search: "2", offset: 1, limit: 1 });
    expect(next.rows.map((row) => row.id)).toEqual(["b"]);
    expect(reads).toBe(0);
  });
});

// @spec("LOCAL-31")
describe("LOCAL-31", () => {
  const table: [string, string[], string[]][] = [
    ["1", ["b"], ["b"]],
    ["2", ["a"], ["a"]],
  ];
  it.each(table)(
    "reads nothing for a sort change under the same text filter '%s' on v",
    (t, ascPage, descPage) => {
      const { query, take } = countedV();
      const filters = text("v", t);
      expect(ids(query(q({ sort: [asc("v")], filters })).rows)).toEqual(
        ascPage,
      );
      expect(take()).toBe(6);
      expect(ids(query(q({ sort: [desc("v")], filters })).rows)).toEqual(
        descPage,
      );
      expect(take()).toBe(0);
    },
  );

  // Over more rows: after a sort change under the same filter, the kept rows come in the new sort's order, the page
  // that the same query asked first would give, whether the filter passes some rows, all or none (#737)
  const eight: Row[] = [5, 2, 7, 1, 8, 3, 6, 4].map((v, i) => ({
    id: String.fromCharCode(97 + i),
    v,
    w: ["x", "y", "z"][v % 3],
  }));
  const fresh = (query: DataTableQuery) =>
    ids(counted(eight).query(query).rows);
  it.each([
    ["some", selection("w", ["x", "y"]), 5],
    ["all", selection("w", ["x", "y", "z"]), 8],
    ["none", text("v", "9"), 0],
  ])(
    "after a sort change under a filter that passes %s, the page is that of the same query asked first",
    (_, filters, total) => {
      const { query } = counted(eight);
      for (const sort of [[asc("v")], [desc("v")], [], [desc("w"), asc("v")]]) {
        const ask = q({ sort, filters, limit: 8 });
        const page = query(ask);
        expect(page.total).toBe(total);
        expect(ids(page.rows)).toEqual(fresh(ask));
      }
    },
  );
});

// @spec("LOCAL-32")
describe("LOCAL-32", () => {
  // The example of LOCAL-30 to LOCAL-32 for a table column's value: the map { v: {}, w: {} } and
  // tableColumns [{ id: 'w', value: T }], T giving the row's w and counting its calls
  it("reads a table column's value as the search text: 3 calls per new search, none for the same, another offset or a sort", () => {
    let T = 0;
    const query = createLocalQuery<Row>({
      rows: abc,
      locale: "en",
      columns: { v: {}, w: {} },
      tableColumns: [{ id: "w", value: ({ row }) => (T++, String(row.w)) }],
    });
    const take = () => {
      const made = T;
      T = 0;
      return made;
    };
    // [the query, the ids of its page, the calls of T]
    const steps: [string, DataTableQuery, string[], number][] = [
      ["search 'x'", q({ search: "x" }), ["a", "c"], 3],
      [
        "the same with offset 1 (LOCAL-30)",
        q({ search: "x", offset: 1 }),
        ["c"],
        0,
      ],
      [
        "sort v asc with search 'x' (LOCAL-31)",
        q({ sort: [asc("v")], search: "x" }),
        ["a", "c"],
        0,
      ],
      ["search 'y'", q({ search: "y" }), ["b"], 3],
      [
        "sort w asc with search 'y' (a sort never reads T)",
        q({ sort: [asc("w")], search: "y" }),
        ["b"],
        0,
      ],
    ];
    for (const [label, step, page, calls] of steps) {
      expect({ label, page: ids(query(step).rows), calls: take() }).toEqual({
        label,
        page,
        calls,
      });
    }
  });
  it("reads the search text again when the search changes from 'y' to 'x'", () => {
    const { query, take } = counted();
    expect(ids(query(q({ search: "y" })).rows)).toEqual(["b"]);
    take();
    const page = query(q({ search: "x" }));
    expect(ids(page.rows)).toEqual(["a", "c"]);
    expect(page.total).toBe(2);
    expect(take()).toEqual({ Sv: 0, Sw: 0, Fv: 3, Fw: 3 });
  });
  it("reads the search text again when a text filter changes only its text, from 'x' to 'y'", () => {
    const { query, take } = counted();
    expect(ids(query(q({ filters: text("w", "x") })).rows)).toEqual(["a", "c"]);
    take();
    const page = query(q({ filters: text("w", "y") }));
    expect(ids(page.rows)).toEqual(["b"]);
    expect(page.total).toBe(1);
    expect(take()).toEqual({ Sv: 0, Sw: 0, Fv: 0, Fw: 3 });
  });
});
