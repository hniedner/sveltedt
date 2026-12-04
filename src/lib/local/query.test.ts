// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createQuery } from "./query.ts";
import type { LocalColumn, LocalQuery, LocalQueryOptions } from "./query.ts";

// The examples of spec/local.md: R is 25 rows r0 to r24 in order, M is the map { id: {} }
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
    const query = createQuery<Row>({ rows: source, columns: M, locale: "en" });
    const answer = query(q as unknown as LocalQuery);
    expect(ids(answer.rows)).toEqual(page);
    expect(answer.total).toBe(count);
    expect(answer.unfilteredTotal).toBe(count);
  });
});

// @spec("LOCAL-02")
describe("LOCAL-02", () => {
  const query = () => createQuery<Row>(options());

  it("returns the given row objects themselves", () => {
    const page = query()({ limit: 10 }).rows;
    expect(page).toHaveLength(10);
    expect(page[0]).toBe(R[0]);
    expect(page[9]).toBe(R[9]);
  });

  it("returns a new list that a caller's change does not reach the next answer or the given list", () => {
    const source = [...R];
    const run = createQuery<Row>(options({ rows: source }));
    const first = run({ limit: 10 }).rows;
    expect(first).toHaveLength(10);
    expect(first).not.toBe(source);
    first.push({ id: "intruder" });
    first.length = 0;
    expect(ids(run({ limit: 10 }).rows)).toEqual(range(0, 9));
    expect(source).toHaveLength(25);
    expect(source[0]).toBe(R[0]);
  });
});

// @spec("LOCAL-03")
describe("LOCAL-03", () => {
  const rows: [string, unknown, string][] = [
    ...[-1, 1.5, "0", NaN, Infinity].map(
      (offset): [string, unknown, string] => [
        `offset ${String(offset)}`,
        { offset, limit: 10 },
        "offset",
      ],
    ),
    ...[{}, { limit: 0 }, { limit: -1 }, { limit: 2.5 }, { limit: "10" }].map(
      (q): [string, unknown, string] => [JSON.stringify(q), q, "limit"],
    ),
    ["limit Infinity", { limit: Infinity }, "limit"],
    ["sort 'id'", { sort: "id", limit: 10 }, "sort"],
    [
      "sort direction up",
      { sort: [{ id: "id", direction: "up" }], limit: 10 },
      "sort",
    ],
    ["sort without id", { sort: [{ direction: "asc" }], limit: 10 }, "sort"],
    ["sort [null]", { sort: [null], limit: 10 }, "sort"],
    ["filters []", { filters: [], limit: 10 }, "filters"],
    ["filters null", { filters: null, limit: 10 }, "filters"],
    ["search 3", { search: 3, limit: 10 }, "search"],
    ["null", null, "query"],
    ["'q'", "q", "query"],
    ["offset and limit both bad", { offset: -1, limit: 0 }, "offset"],
  ];

  it.each(rows)("refuses %s, naming %s", (_row, q, named) => {
    const run = createQuery<Row>(options());
    const error = refusal(() => run(bad<LocalQuery>(q)));
    expect(error.message).toContain(named);
  });

  it("holds no row value in any refusal of the table", () => {
    const markers = R.map((_, i) => `marker-value-${i}`);
    const marked = markers.map((id) => ({ id }));
    const run = createQuery<Row>(options({ rows: marked }));
    for (const [, q] of rows) {
      const { message } = refusal(() => run(bad<LocalQuery>(q)));
      for (const marker of markers) expect(message).not.toContain(marker);
    }
  });

  it("still answers a good query", () => {
    const run = createQuery<Row>(options());
    expect(ids(run({ offset: 5, limit: 2 }).rows)).toEqual(["r5", "r6"]);
  });
});

// @spec("LOCAL-04")
describe("LOCAL-04", () => {
  const MAP: Record<string, LocalColumn<Row>> = { id: {}, name: {} };
  const text = { kind: "text", text: "x" };
  const rows: [string, unknown, string, string][] = [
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
      { filters: { city: text }, limit: 10 },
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
      { filters: { constructor: text }, limit: 10 },
      '"constructor"',
      "filter",
    ],
  ];

  it.each(rows)("refuses %s", (_row, q, id, kind) => {
    const run = createQuery<Row>(options({ columns: MAP }));
    const message = refusal(() => run(bad<LocalQuery>(q))).message;
    expect(message).toContain(id);
    expect(message.toLowerCase()).toContain(kind);
    expect(message.toLowerCase()).not.toContain(
      kind === "sort" ? "filter" : "sort",
    );
  });

  it("does not refuse a sort and a filter on columns the map holds", () => {
    const run = createQuery<Row>(options({ columns: MAP }));
    const answer = run(
      bad<LocalQuery>({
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

// @spec("LOCAL-05")
describe("LOCAL-05", () => {
  const rows: [string, Record<string, unknown>, string[]][] = [
    ["rows {}", { rows: {} }, ["rows"]],
    ["rows null", { rows: null }, ["rows"]],
    ["columns []", { columns: [] }, ["columns"]],
    ["columns null", { columns: null }, ["columns"]],
    ["columns 'id'", { columns: "id" }, ["columns"]],
    ["entry null", { columns: { id: null } }, ['"id"']],
    ["entry 'x'", { columns: { id: "x" } }, ['"id"']],
    ["type 'text'", { columns: { id: { type: "text" } } }, ['"id"', "type"]],
    ["value 'id'", { columns: { id: { value: "id" } } }, ['"id"', "value"]],
    [
      "sortValue 1",
      { columns: { id: { sortValue: 1 } } },
      ['"id"', "sortValue"],
    ],
    [
      "filterValue true",
      { columns: { id: { filterValue: true } } },
      ['"id"', "filterValue"],
    ],
    [
      "searchable 'no'",
      { columns: { id: { searchable: "no" } } },
      ['"id"', "searchable"],
    ],
  ];

  it.each(rows)("refuses %s", (_row, over, named) => {
    const error = refusal(() => createQuery<Row>(options(over)));
    for (const word of named) expect(error.message).toContain(word);
  });

  const accepted: [string, Record<string, LocalColumn<Row>>][] = [
    ["{ id: {} }", { id: {} }],
    ["{}", {}],
    [
      "an entry with every field",
      {
        id: {
          value: ({ row }) => row.id,
          type: "string",
          sortValue: ({ row }) => row.id,
          filterValue: ({ row }) => row.id,
          searchable: true,
        },
      },
    ],
  ];
  it.each(accepted)("does not refuse columns %s", (_row, columns) => {
    const run = createQuery<Row>(options({ columns }));
    expect(run({ limit: 10 }).unfilteredTotal).toBe(25);
  });
});
