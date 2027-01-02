// One unreadable record costs its own row, not the answer (#1864): what createLocalSource answers where a function of
// the column map, or of the table's columns, cannot read some rows and reads the others
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Probe from "../../../test/LocalSourceProbe.svelte";
import type {
  ProbeHandoff,
  ProbeOptions,
  ProbeRow,
} from "../../../test/local-probe.ts";
import type {
  DataTableProps,
  DataTableQuery,
  DataTableSortEntry,
} from "../types.ts";

interface Person extends ProbeRow {
  id: string;
  name: string;
  group: string;
  n: number;
  broken: boolean;
}
const person = (
  id: string,
  name: string,
  group: string,
  n: number,
  broken = false,
): Person => ({ id, name, group, n, broken });
// `c` is the one record that cannot be read
const PEOPLE = [
  person("a", "ant", "red", 2),
  person("b", "bee", "red", 4),
  person("c", "cow", "blue", 5, true),
  person("d", "dog", "red", 3),
];
// `c` and `e` cannot be read
const TWO = [
  person("a", "ant", "x", 2),
  person("b", "bee", "y", 4),
  person("c", "cow", "y", 5, true),
  person("d", "doe", "x", 3),
  person("e", "eel", "x", 1, true),
];

const SECRET = "s3cr3t-text";
type Read = (context: { row: ProbeRow }) => never;
// The row's field as text; for a broken row it throws, or gives `instead`
const read = (field: "name" | "group" | "n", instead?: unknown): Read =>
  (({ row }: { row: ProbeRow }) => {
    const found = row as Person;
    if (!found.broken) return field === "n" ? found.n : found[field];
    if (instead !== undefined) return instead;
    throw new Error(SECRET);
  }) as Read;
type Columns = NonNullable<ProbeOptions["columns"]>;
// Group and n are read for every row; each test says what cannot be read
const GROUP: Columns[string] = { value: ({ row }) => (row as Person).group };
const N: Columns[string] = {
  value: ({ row }) => (row as Person).n,
  searchable: false,
};
const mapOf = (over: Columns): Columns => ({
  name: {},
  group: GROUP,
  n: N,
  ...over,
});
const badName = mapOf({ name: { filterValue: read("name") } });

let written: unknown[][] = [];
beforeEach(() => {
  written = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    written.push(args);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

function mount(options: ProbeOptions, initial: ProbeRow[] = PEOPLE) {
  const onerror = vi.fn<(error: unknown) => void>();
  const view = render(Probe, {
    initial,
    options: { query: { limit: 10 }, onerror, ...options },
  });
  const probe = view.component as unknown as ProbeHandoff;
  return { ...view, onerror, probe, source: probe.source() };
}
type Source = ReturnType<typeof mount>["source"];

// What the source answers: its status, the ids of its rows, those it says it could not read, and its counts
function answer(source: Source) {
  const { table, pager } = source;
  const { isUnreadable } = table as Pick<
    DataTableProps<ProbeRow>,
    "isUnreadable"
  >;
  return {
    status: table.status,
    rows: table.rows.map((row) => row.id),
    unreadable: table.rows
      .filter((row) => isUnreadable?.({ row }) === true)
      .map((row) => row.id),
    total: pager?.total,
  };
}
const ready = (rows: string[], unreadable: string[], total = rows.length) => ({
  status: "ready",
  rows,
  unreadable,
  total,
});

const search = (text: string): DataTableQuery => ({ limit: 10, search: text });
const textOf = (id: string, text: string): DataTableQuery => ({
  limit: 10,
  filters: { [id]: { kind: "text", text } },
});
const chosen = (id: string, ...selected: string[]): DataTableQuery => ({
  limit: 10,
  filters: { [id]: { kind: "categorical", selected } },
});
const sorted = (...sort: [string, "asc" | "desc"][]): DataTableQuery => ({
  limit: 10,
  sort: sort.map(([id, direction]): DataTableSortEntry => ({ id, direction })),
});

describe("a function that cannot read one row", () => {
  const tableName = [{ id: "name", value: read("name") }];
  const found = ["c", "b"];
  const order = ["c", "a", "b", "d"];
  it.each<[string, ProbeOptions, DataTableQuery, string[]]>([
    ["a filterValue throws, search", { columns: badName }, search("ee"), found],
    [
      "a filterValue throws, text filter",
      { columns: badName },
      textOf("name", "ee"),
      found,
    ],
    [
      "a filterValue throws, selection",
      { columns: badName },
      chosen("name", "bee"),
      found,
    ],
    [
      "a filterValue gives a number",
      { columns: mapOf({ name: { filterValue: read("name", 5) } }) },
      search("ee"),
      found,
    ],
    [
      "a value throws, search",
      { columns: mapOf({ name: { value: read("name") } }) },
      search("ee"),
      found,
    ],
    [
      "a value gives a function, search",
      { columns: mapOf({ name: { value: read("name", () => 0) } }) },
      search("ee"),
      found,
    ],
    [
      "a value of tableColumns throws, search",
      { columns: mapOf({}), tableColumns: tableName },
      search("ee"),
      found,
    ],
    [
      "a sortValue throws, sort",
      { columns: mapOf({ name: { sortValue: read("name") } }) },
      sorted(["name", "asc"]),
      order,
    ],
    [
      "a value throws, sort",
      { columns: mapOf({ name: { value: read("name") } }) },
      sorted(["name", "asc"]),
      order,
    ],
    [
      "a value gives a symbol, sort",
      { columns: mapOf({ name: { value: read("name", Symbol("x")) } }) },
      sorted(["name", "asc"]),
      order,
    ],
  ])(
    "%s: the query is answered, the row stays, stands first and is the one said unreadable",
    async (_row, options, query, expected) => {
      const { source, onerror } = mount(options);
      source.query = query;
      await tick();
      expect(answer(source)).toEqual(ready(expected, ["c"]));
      expect(source.pager?.unfilteredTotal).toBe(4);
      expect(source.table.pageInfo?.total).toBe(expected.length);
      expect(onerror).toHaveBeenCalledTimes(1);
    },
  );
});

describe("another filter or the search that excludes the row with certainty", () => {
  const name = { filterValue: read("name") };
  const nameText = { kind: "text", text: "ee" } as const;
  const group = (text: string) => ({ kind: "text", text }) as const;
  it.each<[string, Columns, DataTableQuery, string[], string[]]>([
    [
      "a second filter that says no",
      mapOf({ name }),
      { limit: 10, filters: { name: nameText, group: group("red") } },
      ["b"],
      [],
    ],
    [
      "a first filter that says no",
      mapOf({ name }),
      { limit: 10, filters: { group: group("red"), name: nameText } },
      ["b"],
      [],
    ],
    [
      "a second filter that says yes",
      mapOf({ name }),
      { limit: 10, filters: { name: nameText, group: group("blue") } },
      ["c"],
      ["c"],
    ],
    [
      "an excluded word found in a cell that can be read",
      mapOf({ name }),
      { limit: 10, filters: { name: nameText }, search: "!blue" },
      ["b"],
      [],
    ],
    [
      "a search that reads only cells that can be read",
      mapOf({ name: { ...name, searchable: false } }),
      { limit: 10, filters: { name: nameText }, search: "red" },
      ["b"],
      [],
    ],
  ])("%s", async (_row, columns, query, rows, unreadable) => {
    const { source } = mount({ columns });
    source.query = query;
    await tick();
    expect(answer(source)).toEqual(ready(rows, unreadable));
  });
});

describe("an excluding search", () => {
  it("keeps a row whose text cannot be read, and says so", async () => {
    const { source } = mount({ columns: badName });
    source.query = search("!ant");
    await tick();
    expect(answer(source)).toEqual(ready(["c", "b", "d"], ["c"]));
  });
});

describe("a search over a row with a cell that cannot be read", () => {
  // The name of `c` cannot be read; its group is "blue"
  it.each<[string, string, string[], string[]]>([
    ["every word in the other cells: a yes", "blue", ["c"], []],
    [
      "one word in the other cells, one in none: the row stays with the line",
      "blue ant",
      ["c"],
      ["c"],
    ],
    [
      "every word in the other cells, an excluded one in none: the row stays with the line",
      "blue !ant",
      ["c"],
      ["c"],
    ],
    ["an excluded word in another cell: a no", "!blue", ["a", "b", "d"], []],
  ])("%s", async (_row, text, rows, unreadable) => {
    const { source } = mount({ columns: badName });
    source.query = search(text);
    await tick();
    expect(answer(source)).toEqual(ready(rows, unreadable));
  });
});

describe("the order of the rows that could not be read", () => {
  // The filter on name keeps every row that can be read, and cannot read `c` and `e`
  const columns = mapOf({ name: { filterValue: read("name") } });
  const byName = {
    name: { kind: "categorical", selected: ["ant", "bee", "doe"] },
  } as const;
  it.each<[string, Columns, DataTableQuery, string[]]>([
    [
      "ascending: first, by the sort among themselves",
      columns,
      { ...sorted(["n", "asc"]), filters: byName },
      ["e", "c", "a", "d", "b"],
    ],
    [
      "descending: first too, by the sort among themselves",
      columns,
      { ...sorted(["n", "desc"]), filters: byName },
      ["c", "e", "b", "d", "a"],
    ],
    [
      "the lead column of two unreadable: by the second among themselves",
      mapOf({ group: { value: read("group") } }),
      sorted(["group", "asc"], ["n", "desc"]),
      ["c", "e", "d", "a", "b"],
    ],
    [
      "the second column of two unreadable: by the lead among themselves",
      mapOf({ n: { value: read("n"), searchable: false } }),
      sorted(["group", "asc"], ["n", "asc"]),
      ["e", "c", "a", "d", "b"],
    ],
    [
      "by the column that cannot read them, ascending: in the given order",
      mapOf({ name: { value: read("name") } }),
      sorted(["name", "asc"]),
      ["c", "e", "a", "b", "d"],
    ],
    [
      "by the column that cannot read them, descending: the given order reversed",
      mapOf({ name: { value: read("name") } }),
      sorted(["name", "desc"]),
      ["e", "c", "d", "b", "a"],
    ],
  ])("%s", async (_row, map, query, expected) => {
    const { source } = mount({ columns: map }, TWO);
    source.query = query;
    await tick();
    expect(answer(source)).toEqual(ready(expected, [expected[0], expected[1]]));
  });
});

describe("once the query that could not read the row is gone", () => {
  it.each<[string, DataTableQuery]>([
    ["search", search("ee")],
    ["sort", sorted(["name", "desc"])],
  ])("the row is not said unreadable any more: %s", async (_row, query) => {
    const { source } = mount({
      columns: mapOf({
        name: { filterValue: read("name"), sortValue: read("name") },
      }),
    });
    source.query = query;
    await tick();
    expect(answer(source).unreadable).toEqual(["c"]);
    source.query = { limit: 10 };
    await tick();
    expect(answer(source)).toEqual(ready(["a", "b", "c", "d"], []));
    const { isUnreadable } = source.table as Pick<
      DataTableProps<ProbeRow>,
      "isUnreadable"
    >;
    expect(isUnreadable?.({ row: PEOPLE[2] })).toBe(false);
  });
});

describe("on a table that spreads source.table", () => {
  const SAID =
    "The row above could not be read for this search, filter or sort.";
  const R = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}` }));
  const failsOnR20 = ({ row }: { row: ProbeRow }): string => {
    if (row.id === "r20") throw new Error(SECRET);
    return String(row.id);
  };
  // The body rows: a data row's id, or the text of a row of one cell
  const shape = (): string[] =>
    [...document.querySelectorAll("tbody > tr")].map(
      (tr) => tr.querySelector("td")?.textContent.trim() ?? "",
    );
  const info = (): string =>
    screen.getByRole("navigation").textContent.replace(/\s+/g, " ");

  it("page 1 holds the row with the line under it, page 2 no line, and the line goes with the search", async () => {
    mount({ columns: { id: { filterValue: failsOnR20 } } }, R);
    const box = screen.getByRole("searchbox");
    await fireEvent.input(box, { target: { value: "r" } });
    await tick();
    const first = ["r20", SAID, ...R.slice(0, 9).map((row) => row.id)];
    expect(shape()).toEqual(first);
    expect(info()).toContain("Showing 1 to 10 of 25 rows");

    await fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await tick();
    expect(shape()).toEqual(R.slice(9, 19).map((row) => row.id));

    await fireEvent.click(screen.getByRole("button", { name: "Page 1" }));
    await tick();
    expect(shape()).toEqual(first);

    await fireEvent.input(box, { target: { value: "" } });
    await tick();
    expect(shape()).toEqual(R.slice(0, 10).map((row) => row.id));
  });
});

describe("the report of a row that cannot be read", () => {
  const columns = mapOf({
    name: { filterValue: read("name"), sortValue: read("name") },
  });

  it("calls onerror once for each list, column and function, with an Error naming them and the row", async () => {
    const { source, onerror, probe } = mount({ columns });
    source.query = search("ee");
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    const error = onerror.mock.calls[0]?.[0] as Error;
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('"name"');
    expect(error.message).toContain("filterValue");
    // `c` is the third row: index 2, from 0
    expect(error.message).toMatch(/row 2\b/);
    expect(error.message).not.toContain(SECRET);

    source.query = search("o");
    await tick();
    source.query = { limit: 1, offset: 1, search: "o" };
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);

    source.query = sorted(["name", "asc"]);
    await tick();
    expect(onerror).toHaveBeenCalledTimes(2);
    expect((onerror.mock.calls[1]?.[0] as Error).message).toContain(
      "sortValue",
    );

    probe.setRows([...PEOPLE]);
    await tick();
    expect(onerror).toHaveBeenCalledTimes(3);
    expect(answer(source).status).toBe("ready");
  });

  // Two reports, as each names its own remedy: a filterValue, a sortValue
  it("calls onerror once each for the search and the sort that cannot read a value of a column", async () => {
    const { source, onerror } = mount({
      columns: mapOf({ name: { value: read("name", () => 0) } }),
    });
    for (const query of [search("ee"), sorted(["name", "asc"]), search("x")]) {
      source.query = query;
      await tick();
    }
    expect(onerror.mock.calls.map(([error]) => String(error))).toEqual([
      expect.stringContaining("filterValue"),
      expect.stringContaining("sortValue"),
    ]);
  });

  it("without onerror writes one line that does not hold the thrown text", async () => {
    const view = render(Probe, {
      initial: PEOPLE,
      options: { columns, query: { limit: 10 } },
    });
    const source = (view.component as unknown as ProbeHandoff).source();
    source.query = search("ee");
    await tick();
    source.query = search("o");
    await tick();
    expect(source.table.status).toBe("ready");
    expect(written).toEqual([[expect.stringContaining("filterValue")]]);
    expect(written.flat().join(" ")).not.toContain(SECRET);
  });
});

describe("a query past maxTime while a column is read", () => {
  // The clock only the test moves: each row the search reads takes 10 ms, so 100 ms pass after some rows are read
  it("is refused as a whole, and no row is taken for one that cannot be read", async () => {
    let now = 1_000_000;
    let step = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const many = Array.from({ length: 30 }, (_, i) =>
      person(`p${i}`, "ant", "red", i),
    );
    const { source, onerror } = mount(
      {
        columns: {
          name: {
            filterValue: () => {
              now += step;
              return "ant";
            },
          },
        },
        maxTime: 100,
      },
      many,
    );
    step = 10;
    source.query = search("ant");
    await tick();
    expect(source.table.status).toBe("failed");
    expect(source.table.rows).toEqual([]);
    expect(onerror).toHaveBeenCalledTimes(1);
    expect((onerror.mock.calls[0]?.[0] as Error).message).toContain("maxTime");
  });
});

describe("a function that fails for every row of the list", () => {
  const all = PEOPLE.map((row) => ({ ...row, broken: true }));
  it.each<[string, Columns, DataTableQuery, ProbeRow[]]>([
    ["a filterValue that throws", badName, search("ee"), all],
    [
      "a sortValue that throws",
      mapOf({ name: { sortValue: read("name") } }),
      sorted(["name", "asc"]),
      all,
    ],
    [
      "a value of a kind no search reads",
      mapOf({ name: { value: read("name", () => 0) } }),
      search("ee"),
      all,
    ],
    ["the only row of a list of one", badName, search("ee"), [PEOPLE[2]]],
  ])("is refused: %s", async (_row, columns, query, rows) => {
    const { source, onerror } = mount({ columns }, rows);
    source.query = query;
    await tick();
    expect(answer(source)).toEqual({
      status: "failed",
      rows: [],
      unreadable: [],
      total: undefined,
    });
    expect(onerror).toHaveBeenCalledTimes(1);
  });
});
