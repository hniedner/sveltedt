import { render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import Probe from "../../../test/ConnectionProbe.svelte";
import {
  A1,
  A1without,
  D,
  M,
  mount,
  mountJson,
  Q0,
} from "../../../test/connection-harness.ts";
import type { Body, Row } from "../../../test/connection-harness.ts";
import type { DataTableFilterState, DataTableSortEntry } from "../types.ts";
import type {
  Connection,
  ConnectionColumn,
  ConnectionJsonOptions,
  ConnectionOptions,
  ConnectionParamsOptions,
  ConnectionQuery,
} from "./index.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

// What many blocks share: a mounted probe's type, two sort entries and text filters. They are only passed in, never
// edited; a block whose rows edit a query in place makes a fresh one (CONN-57's q0)
type Mounted = ReturnType<typeof mount>;
const nameAsc = { id: "name", direction: "asc" } as const;
const codeDesc = { id: "code", direction: "desc" } as const;
// A text filter
const text = (value: string) => ({ kind: "text" as const, text: value });
const beta = text("beta");

// @spec("CONN-01")
describe("CONN-01", () => {
  it("calls send once on mount with one object holding the request of the initial query and a signal that is not aborted", async () => {
    const { send } = mount();
    expect(send).toHaveBeenCalledTimes(1);
    const call = send.mock.calls[0] ?? [];
    expect(call).toHaveLength(1);
    const request = call[0]?.request;
    const signal = call[0]?.signal;
    expect(request?.get("draw")).toBe("1");
    expect(request?.get("start")).toBe("0");
    expect(request?.get("length")).toBe("10");
    expect(request?.get("order[0][column]")).toBe("0");
    expect(request?.get("order[0][dir]")).toBe("asc");
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
    // No further call while nothing changes
    await tick();
    expect(send).toHaveBeenCalledTimes(1);
  });
});

// The pairs of the request whose key starts with `order`
const orderOf = (
  request: URLSearchParams | undefined,
): Record<string, string> =>
  Object.fromEntries(
    [...(request ?? [])].filter(([key]) => key.startsWith("order")),
  );

// @spec("CONN-08")
describe("CONN-08", () => {
  const MReversed = [M[2], M[1], M[0]] as ConnectionColumn[];
  const rows: [
    string,
    ConnectionColumn[],
    ConnectionOptions["query"]["sort"],
    Record<string, string>,
  ][] = [
    [
      "M, [name asc]",
      M,
      [{ id: "name", direction: "asc" }],
      {
        "order[0][column]": "0",
        "order[0][dir]": "asc",
        "order[0][name]": "n",
      },
    ],
    [
      "M, [code desc, name asc]",
      M,
      [codeDesc, { id: "name", direction: "asc" }],
      {
        "order[0][column]": "1",
        "order[0][dir]": "desc",
        "order[0][name]": "c",
        "order[1][column]": "0",
        "order[1][dir]": "asc",
        "order[1][name]": "n",
      },
    ],
    [
      "M reversed (Status 0, Code 1, Name 2), [name asc]",
      MReversed,
      [{ id: "name", direction: "asc" }],
      {
        "order[0][column]": "2",
        "order[0][dir]": "asc",
        "order[0][name]": "n",
      },
    ],
    ["M, []", M, [], {}],
  ];
  it.each(rows)("sends the order of %s", (_row, columns, sort, order) => {
    const { send } = mount({ columns, query: { sort, limit: 10 } });
    // `orderOf` reads `{}` for no request at all, so the row first needs the one request it describes
    expect(send).toHaveBeenCalledTimes(1);
    expect(orderOf(send.mock.calls[0]?.[0]?.request)).toEqual(order);
  });
});

// @spec("CONN-04")
describe("CONN-04", () => {
  it.each([undefined, "bracketed" as const])(
    "sends a URLSearchParams with bracketed keys, booleans as true and false and numbers as decimal text (form %s)",
    (form) => {
      const { send } = mount({ form });
      const request = send.mock.calls[0]?.[0]?.request;
      expect(request).toBeInstanceOf(URLSearchParams);
      expect(request?.get("columns[0][search][value]")).toBe("");
      expect(request?.get("columns[0][searchable]")).toBe("true");
      expect(request?.get("start")).toBe("0");
    },
  );
});

// The six pairs of column entry `i`, as the spec lists them
const columnPairs = (
  i: number,
  data: string,
  name: string,
): [string, string][] => [
  [`columns[${i}][data]`, data],
  [`columns[${i}][name]`, name],
  [`columns[${i}][searchable]`, "true"],
  [`columns[${i}][orderable]`, "true"],
  [`columns[${i}][search][value]`, ""],
  [`columns[${i}][search][regex]`, "false"],
];
// The five request-level pairs, which hold no column and no order
const basePairs: [string, string][] = [
  ["draw", "1"],
  ["start", "0"],
  ["length", "10"],
  ["search[value]", ""],
  ["search[regex]", "false"],
];
const byKey = ([a]: [string, string], [b]: [string, string]) =>
  a < b ? -1 : a > b ? 1 : 0;

// The six pairs of each entry of M
const mapPairs = [
  ...columnPairs(0, "name", "n"),
  ...columnPairs(1, "code", "c"),
  ...columnPairs(2, "status", "s"),
];

// @spec("CONN-02")
describe("CONN-02", () => {
  const rows: [string, Partial<ConnectionParamsOptions>, [string, string][]][] =
    [
      [
        "M, Q0 (26 pairs)",
        {},
        [
          ...basePairs,
          ...mapPairs,
          ["order[0][column]", "0"],
          ["order[0][dir]", "asc"],
          ["order[0][name]", "n"],
        ],
      ],
      [
        "M plus an entry with no name and no id, Q0",
        { columns: [...M, { data: "internal" }] },
        [
          ...basePairs,
          ...mapPairs,
          ...columnPairs(3, "internal", ""),
          ["order[0][column]", "0"],
          ["order[0][dir]", "asc"],
          ["order[0][name]", "n"],
        ],
      ],
      [
        "M, the query { limit: 10 } only (23 pairs)",
        { query: { limit: 10 } },
        [...basePairs, ...mapPairs],
      ],
    ];
  it.each(rows)("sends exactly the keys of %s", (_row, options, pairs) => {
    const { send } = mount(options);
    expect([...(send.mock.calls[0]?.[0]?.request ?? [])].sort(byKey)).toEqual(
      [...pairs].sort(byKey),
    );
  });
});

// @spec("CONN-56")
describe("CONN-56", () => {
  it("sends every map entry in map order, and a sort by its map index, while the table hides and reorders columns", async () => {
    // Name hidden, Code first: a list of the shown columns would index Code 0, where the map indexes it 1
    const columnState = { hidden: ["name"], order: ["code", "status", "name"] };
    const { send, answer } = mount({}, undefined, { columnState });
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((cell) => cell.textContent)).toEqual([
      expect.stringContaining("Code"),
      expect.stringContaining("Status"),
    ]);
    const sorted = (pairs: [string, string][]) => [...pairs].sort(byKey);
    const sent = (n: number) =>
      sorted([...(send.mock.calls[n]?.[0]?.request ?? [])]);
    // The request of the given draw sorting by map entry `column`, named `name`, ascending
    const expected = (draw: string, column: string, name: string) =>
      sorted([
        ["draw", draw],
        ...basePairs.slice(1),
        ...mapPairs,
        ["order[0][column]", column],
        ["order[0][dir]", "asc"],
        ["order[0][name]", name],
      ]);
    expect(sent(0)).toEqual(expected("1", "0", "n"));
    await answer(0, A1());
    screen.getByRole("button", { name: "Code" }).click();
    await tick();
    expect(send).toHaveBeenCalledTimes(2);
    expect(sent(1)).toEqual(expected("2", "1", "c"));
  });
});

// @spec("CONN-05")
describe("CONN-05", () => {
  const rows: [string, string][] = [
    ["columns[0][data]", "columns[0].data"],
    ["columns[0][search][value]", "columns[0].search.value"],
    ["order[0][column]", "order[0].column"],
    ["search[value]", "search.value"],
    ["draw", "draw"],
  ];
  it.each(rows)("sends the value of %s under %s", (bracketed, dotted) => {
    const sent = mount({ form: "dotted" }).send.mock.calls[0]?.[0]?.request;
    const reference = mount().send.mock.calls[0]?.[0]?.request;
    expect(reference?.get(bracketed)).not.toBeNull();
    expect(sent?.get(dotted)).toBe(reference?.get(bracketed));
  });
  it("sends no bracketed key with an object key in brackets", () => {
    const keys = [
      ...(mount({ form: "dotted" }).send.mock.calls[0]?.[0]?.request.keys() ??
        []),
    ];
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => /\[[^\d\]]/.test(key))).toEqual([]);
  });
  it("sends no key starting with order for the sort []", () => {
    const { send } = mount({ form: "dotted", query: { sort: [], limit: 10 } });
    const request = send.mock.calls[0]?.[0]?.request;
    expect(request?.get("draw")).toBe("1");
    expect(orderOf(request)).toEqual({});
  });
});

// @spec("CONN-06")
describe("CONN-06", () => {
  const fixed = { value: "", regex: false };
  const entry = (data: string, name: string) => ({
    data,
    name,
    searchable: true,
    orderable: true,
    search: fixed,
  });
  const rows: [string, Partial<ConnectionJsonOptions>, object][] = [
    [
      "M, Q0",
      {},
      {
        draw: 1,
        start: 0,
        length: 10,
        search: fixed,
        columns: [entry("name", "n"), entry("code", "c"), entry("status", "s")],
        order: [{ column: 0, dir: "asc", name: "n" }],
      },
    ],
    [
      "the sort []",
      { query: { sort: [], limit: 10 } },
      {
        draw: 1,
        start: 0,
        length: 10,
        search: fixed,
        columns: [entry("name", "n"), entry("code", "c"), entry("status", "s")],
        order: [],
      },
    ],
    [
      "offset 20 and limit 25",
      { query: { sort: Q0.sort ?? [], offset: 20, limit: 25 } },
      {
        draw: 1,
        start: 20,
        length: 25,
        search: fixed,
        columns: [entry("name", "n"), entry("code", "c"), entry("status", "s")],
        order: [{ column: 0, dir: "asc", name: "n" }],
      },
    ],
  ];
  it.each(rows)("sends the plain object of %s", (_row, options, expected) => {
    const { send } = mountJson(options);
    expect(send.mock.calls[0]?.[0]?.request).toStrictEqual(expected);
  });
  it("gives each request objects of its own, so an application that edits one changes no other", async () => {
    const { send, answer, connection } = mountJson();
    const first = send.mock.calls[0]?.[0]?.request;
    (first?.search as { value: string }).value = "edited";
    (first?.columns[0]?.search as { value: string }).value = "edited";
    expect(first?.columns[1]?.search.value).toBe("");
    await answer(0, A1());
    connection.reload();
    const second = send.mock.calls[1]?.[0]?.request;
    expect(second?.search.value).toBe("");
    expect(second?.columns[0]?.search.value).toBe("");
  });
});

// @spec("CONN-03")
describe("CONN-03", () => {
  const rows: [string, Partial<ConnectionColumn>, string, string][] = [
    ["as in M", {}, "true", "true"],
    ["orderable false", { orderable: false }, "true", "false"],
    [
      "searchable false, orderable false",
      { searchable: false, orderable: false },
      "false",
      "false",
    ],
  ];
  it.each(rows)(
    "sends the flags of entry 1 with %s",
    (_row, flags, searchable, orderable) => {
      const { send } = mount({
        columns: M.map((column, i) =>
          i === 1 ? { ...column, ...flags } : column,
        ),
      });
      const request = send.mock.calls[0]?.[0]?.request;
      expect(request?.get("columns[1][searchable]")).toBe(searchable);
      expect(request?.get("columns[1][orderable]")).toBe(orderable);
    },
  );
});

// @spec("CONN-13")
describe("CONN-13", () => {
  const sorted = {
    start: "0",
    column: "1",
    dir: "desc",
  };
  const read = (request: URLSearchParams | undefined) => ({
    start: request?.get("start"),
    column: request?.get("order[0][column]"),
    dir: request?.get("order[0][dir]"),
  });
  it("sends one request from the first row, the sort and the offset set before it is settled, on table.onsort from offset 20", async () => {
    const probe = mount({ query: { ...Q0, offset: 20 } });
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(read(probe.send.mock.calls[1]?.[0]?.request)).toEqual(sorted);
    expect(probe.connection.table.sort).toEqual([codeDesc]);
    expect(probe.connection.pager?.offset).toBe(0);
  });
  it("sends one request and keeps no pager on table.onsort before the first answer", () => {
    const probe = mount();
    probe.connection.table.onsort([codeDesc]);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(read(probe.send.mock.calls[1]?.[0]?.request)).toEqual(sorted);
    expect(probe.connection.table.sort).toEqual([codeDesc]);
    expect(probe.connection.pager).toBeUndefined();
  });
});

// @spec("CONN-27")
describe("CONN-27", () => {
  const rows: [number, number, number, number, number][] = [
    // the offset and limit before, the size asked, the start sent, the offset the pager shows
    [20, 10, 25, 0, 0],
    [60, 10, 25, 50, 50],
    [50, 25, 10, 50, 50],
  ];
  it.each(rows)(
    "sends one request on pager.onsize from offset %i, limit %i, to size %i: start %i, the pager at offset %i before it is settled",
    async (offset, limit, size, start, shown) => {
      const probe = mount({ query: { ...Q0, offset, limit } });
      await probe.answer(0, A1());
      probe.connection.pager?.onsize(size);
      expect(probe.send).toHaveBeenCalledTimes(2);
      const request = probe.send.mock.calls[1]?.[0]?.request;
      expect(request?.get("start")).toBe(String(start));
      expect(request?.get("length")).toBe(String(size));
      expect(probe.connection.pager).toMatchObject({
        offset: shown,
        limit: size,
      });
    },
  );
});

// The pairs of a request without its draw
const withoutDraw = (request: URLSearchParams | undefined) =>
  [...(request ?? [])].filter(([key]) => key !== "draw");

// @spec("CONN-24")
describe("CONN-24", () => {
  const unmapped = A1({ recordsFiltered: "5x" });
  const rows: [string, (probe: Mounted) => Promise<void>, string, number][] = [
    // the settles before `reload()`, the draw it sends, the request whose other pairs it repeats
    ["A1", (probe) => probe.answer(0, A1()), "2", 0],
    [
      "request 1 answered by an answer it cannot map",
      (probe) => probe.answer(0, unmapped),
      "2",
      0,
    ],
    [
      "A1, then pager.onpage(10) answered by an answer it cannot map",
      async (probe) => {
        await probe.answer(0, A1());
        probe.connection.pager?.onpage(10);
        await probe.answer(1, { ...unmapped, draw: 2 });
      },
      "3",
      1,
    ],
    [
      "mount, table.onsort([code desc]), cancelled",
      async (probe) => {
        probe.connection.table.onsort([codeDesc]);
        probe.connection.table.oncancel();
        await tick();
      },
      "3",
      1,
    ],
  ];
  const calls: [string, (connection: Connection<Row>) => void][] = [
    ["reload()", (connection) => connection.reload()],
    ["table.onretry()", (connection) => connection.table.onretry()],
  ];
  const cases = calls.flatMap(([name, call]) =>
    rows.map(([row, ...rest]) => [name, row, call, ...rest] as const),
  );
  it.each(cases)(
    "%s sends the current query again with the next draw after %s",
    async (_name, _row, call, settle, draw, same) => {
      const probe = mount();
      await settle(probe);
      const before = probe.send.mock.calls.length;
      call(probe.connection);
      expect(probe.send).toHaveBeenCalledTimes(before + 1);
      const request = probe.send.mock.calls[before]?.[0]?.request;
      expect(request?.get("draw")).toBe(draw);
      expect(withoutDraw(request)).toEqual(
        withoutDraw(probe.send.mock.calls[same]?.[0]?.request),
      );
    },
  );
  it.each(calls)(
    "%s after a cancelled sort with no answer on screen runs as loading",
    async (_name, call) => {
      const probe = mount();
      probe.connection.table.onsort([codeDesc]);
      probe.connection.table.oncancel();
      await tick();
      call(probe.connection);
      expect(probe.connection.table.status).toBe("loading");
    },
  );
  it("sends the current query again on a press of Try again in the stopped state", async () => {
    const probe = mount();
    probe.connection.table.oncancel();
    await tick();
    screen.getByRole("button", { name: "Try again" }).click();
    expect(probe.send).toHaveBeenCalledTimes(2);
    const request = probe.send.mock.calls[1]?.[0]?.request;
    expect(request?.get("draw")).toBe("2");
    expect(withoutDraw(request)).toEqual(
      withoutDraw(probe.send.mock.calls[0]?.[0]?.request),
    );
  });
});

// The map M without entry 1's `id`, so that no entry serves `code`
const MNoCode: ConnectionColumn[] = M.map((column, i) =>
  i === 1 ? { data: column.data, name: column.name } : column,
);
const codeAsc = { id: "code", direction: "asc" } as const;
// The messages of the Errors `onerror` received
const messages = (probe: Mounted) =>
  probe.onerror.mock.calls.map(([error]) =>
    error instanceof Error ? error.message : error,
  );

// @spec("CONN-16")
describe("CONN-16", () => {
  it("sends nothing and keeps the sort, naming code once, on table.onsort([code asc])", async () => {
    const probe = mount({
      columns: MNoCode,
      query: { ...Q0, offset: 20 },
    });
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeAsc]);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.sort).toEqual([nameAsc]);
    expect(probe.connection.pager?.offset).toBe(20);
    expect(messages(probe)).toEqual([expect.stringContaining("code")]);
    // The refusal leaves the state as it was: the answer on screen, not failed
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: false,
    });
  });
  it("leaves the running request running, and the table busy, on a refused table.onsort", async () => {
    const probe = mount({ columns: MNoCode });
    await probe.answer(0, A1());
    probe.connection.table.onsort([{ id: "name", direction: "desc" }]);
    expect(probe.send).toHaveBeenCalledTimes(2);
    probe.connection.table.onsort([codeAsc]);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    expect(signalOf(probe, 1)?.aborted).toBe(false);
  });
  // A sort that breaks its type, which only plain JavaScript can pass, is refused as a written one is (CONN-53), never
  // thrown out of onsort, and names no id
  it.each([
    // No id: it would match the first map entry without one
    ["no id", [{ direction: "asc" }]],
    ["a null id", [{ id: null, direction: "asc" }]],
    ["a Symbol id", [{ id: Symbol("x"), direction: "asc" }]],
    ["a BigInt id", [{ id: 1n, direction: "asc" }]],
    ["a function id", [{ id: () => "name", direction: "asc" }]],
    ["a null entry", [null]],
    // A hole at place 0
    [
      "a sparse list",
      Object.assign([], { 1: { id: "name", direction: "asc" } }),
    ],
  ])(
    "table.onsort with %s calls onerror once with the message of a sort that breaks its type, and sends nothing",
    async (_, sort) => {
      const probe = mount({ columns: MNoCode });
      await probe.answer(0, A1());
      probe.connection.table.onsort(sort as unknown as DataTableSortEntry[]);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.connection.table.sort).toEqual([nameAsc]);
      expect(probe.connection.table).toMatchObject({
        status: "ready",
        busy: false,
      });
      expect(messages(probe)).toEqual([
        "The query has a sort its type does not allow.",
      ]);
    },
  );
  it.each([null, undefined])(
    "table.onsort(%s), as a written sort of that value, clears the sort and calls no onerror",
    async (sort) => {
      const probe = mount({ columns: MNoCode });
      await probe.answer(0, A1());
      probe.connection.table.onsort(sort as unknown as DataTableSortEntry[]);
      expect(probe.onerror).not.toHaveBeenCalled();
      expect(probe.connection.table.sort).toEqual([]);
      expect(probe.send).toHaveBeenCalledTimes(2);
    },
  );
  it("sends nothing, keeps the sort, fails and names code once on a mount with sort [code asc]", () => {
    const probe = mount({
      columns: MNoCode,
      query: { ...Q0, sort: [codeAsc] },
    });
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.sort).toEqual([codeAsc]);
    expect(probe.connection.table.status).toBe("failed");
    expect(messages(probe)).toEqual([expect.stringContaining("code")]);
  });
  it("sends nothing and names code once more on reload() after that mount", () => {
    const probe = mount({
      columns: MNoCode,
      query: { ...Q0, sort: [codeAsc] },
    });
    probe.connection.reload();
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.sort).toEqual([codeAsc]);
    expect(messages(probe)).toEqual([
      expect.stringContaining("code"),
      expect.stringContaining("code"),
    ]);
  });
  it("sends nothing and calls onerror once on a mount with a sort entry without an id", () => {
    const sort = [{ direction: "asc" }] as unknown as ConnectionQuery["sort"];
    const probe = mount({ columns: MNoCode, query: { ...Q0, sort } });
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.sort).toEqual(sort);
    expect(probe.connection.table.status).toBe("failed");
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    // No id to name: the message of a sort that breaks its type (CONN-54)
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toBe(
      "The query has a sort its type does not allow.",
    );
  });
});

// @spec("CONN-17")
describe("CONN-17", () => {
  const rows: [string, Body][] = [
    ["A1", A1()],
    ["A1 with draw '1'", A1({ draw: "1" })],
    ["A1 with draw '01'", A1({ draw: "01" })],
    ["A1 without draw", A1without("draw")],
    [
      "A1 with both counts as text",
      A1({ recordsFiltered: "57", recordsTotal: "1000" }),
    ],
    ["A1 with recordsFiltered '057'", A1({ recordsFiltered: "057" })],
    ["A1 with error ''", A1({ error: "" })],
    ["A1 with error null", A1({ error: null })],
    ["A1 with error false", A1({ error: false })],
    ["A1 with error 0", A1({ error: 0 })],
    ["A1 with errorCode 'X'", A1({ errorCode: "X" })],
    [
      "A1 with an extra field and each row holding DT_RowId",
      A1({
        debug: 1,
        data: D.map((row) => ({ ...row, DT_RowId: `row_${row.id}` })),
      }),
    ],
  ];
  it.each(rows)(
    "maps %s to its own data as the rows, both totals as numbers, ready and not busy",
    async (_row, body) => {
      const probe = mount();
      await probe.answer(0, body);
      const { table } = probe.connection;
      expect(table.rows).toBe(body.data);
      expect(probe.connection.pager?.total).toBe(57);
      expect(probe.connection.pager?.unfilteredTotal).toBe(1000);
      expect(table.status).toBe("ready");
      expect(table.busy).toBe(false);
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );
  it("is ready and not busy when the second request is answered, after A1", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2 }));
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.table.busy).toBe(false);
  });
});

// @spec("CONN-07")
describe("CONN-07", () => {
  it.each([
    [0, 10],
    [20, 25],
  ])(
    "sends start and length from the query's offset %i and limit %i, the pager keeping that limit",
    async (offset, limit) => {
      const probe = mount({ query: { ...Q0, offset, limit } });
      const request = probe.send.mock.calls[0]?.[0]?.request;
      expect(request?.get("start")).toBe(String(offset));
      expect(request?.get("length")).toBe(String(limit));
      await probe.answer(0, A1());
      expect(probe.connection.pager?.limit).toBe(limit);
    },
  );
  it("sends one request with start 30 and length 10 on pager.onpage(30) from offset 20, the pager at 30 before it is settled", async () => {
    const probe = mount({ query: { ...Q0, offset: 20 } });
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(30);
    expect(probe.send).toHaveBeenCalledTimes(2);
    const request = probe.send.mock.calls[1]?.[0]?.request;
    expect(request?.get("start")).toBe("30");
    expect(request?.get("length")).toBe("10");
    expect(probe.connection.pager?.offset).toBe(30);
  });
});

// @spec("CONN-15")
describe("CONN-15", () => {
  it("sends draw 1 on mount, then 2 and 3 for two page changes", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.pager?.onpage(20);
    expect(
      probe.send.mock.calls.map(([{ request }]) => request.get("draw")),
    ).toEqual(["1", "2", "3"]);
  });
  it("counts a sort, a reload and a size change, none answered, as draw 2, 3 and 4 after A1", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    probe.connection.reload();
    probe.connection.pager?.onsize(25);
    expect(
      probe.send.mock.calls.map(([{ request }]) => request.get("draw")),
    ).toEqual(["1", "2", "3", "4"]);
  });
  it("counts a sort, a reload and a search, none answered, as draw 2, 3 and 4 after mount", () => {
    const probe = mount();
    probe.connection.table.onsort([codeDesc]);
    probe.connection.reload();
    probe.connection.table.onsearch("x");
    expect(
      probe.send.mock.calls.map(([{ request }]) => request.get("draw")),
    ).toEqual(["1", "2", "3", "4"]);
  });
  it("counts only the requests sent: refusals take no draw", async () => {
    const probe = mount({
      columns: MNoCode,
      query: { ...Q0, sort: [codeAsc] },
    });
    probe.connection.reload();
    probe.connection.table.onsort([nameAsc]);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.send.mock.calls[0]?.[0]?.request.get("draw")).toBe("1");
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeAsc]);
    probe.connection.reload();
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.send.mock.calls[1]?.[0]?.request.get("draw")).toBe("2");
  });
});

// What a failed answer leaves: the table's state, and the message of each Error `onerror` received (a value
// that is no Error stays as it is, so the comparison fails on it)
const outcome = (probe: Mounted) => ({
  status: probe.connection.table.status,
  busy: probe.connection.table.busy,
  rows: probe.connection.table.rows,
  errors: messages(probe),
});
const failed = (rows: unknown, reason: string) => ({
  status: "failed",
  busy: false,
  rows,
  errors: [`The answer does not match the request: ${reason}.`],
});
// A revoked Proxy of a list: Array.isArray throws on it
const revoked = () => {
  const { proxy, revoke } = Proxy.revocable([], {});
  revoke();
  return proxy;
};

// @spec("CONN-18")
describe("CONN-18", () => {
  const badCounts = [
    -1,
    1.5,
    "5x",
    "-1",
    "",
    2 ** 53,
    null,
    "1e3",
    "+5",
    " 5",
    "5.0",
    "9007199254740993",
    [5],
  ];
  const rows: [string, unknown, string][] = [
    ["null", null, "it is not an object"],
    ["'ok'", "ok", "it is not an object"],
    ["undefined", undefined, "it is not an object"],
    ["[]", [], "data is not a list"],
    [
      "A1 without recordsTotal",
      A1without("recordsTotal"),
      "recordsTotal is not a count",
    ],
    [
      "A1 without recordsFiltered",
      A1without("recordsFiltered"),
      "recordsFiltered is not a count",
    ],
    ["A1 without data", A1without("data"), "data is not a list"],
    ...["recordsFiltered", "recordsTotal"].flatMap(
      (field): [string, Body, string][] =>
        badCounts.map((count) => [
          `A1 with ${field} ${JSON.stringify(count)}`,
          A1({ [field]: count }),
          `${field} is not a count`,
        ]),
    ),
    ["A1 with data {}", A1({ data: {} }), "data is not a list"],
    [
      "A1 without data and with both counts bad",
      A1({ data: undefined, recordsFiltered: -1, recordsTotal: -1 }),
      "data is not a list",
    ],
    [
      "A1 with both counts bad",
      A1({ recordsFiltered: -1, recordsTotal: -1 }),
      "recordsFiltered is not a count",
    ],
    [
      "A1 with recordsTotal bad and draw 2",
      A1({ recordsTotal: -1, draw: 2 }),
      "recordsTotal is not a count",
    ],
    [
      "A1 whose data is a revoked Proxy and recordsTotal bad",
      A1({ data: revoked(), recordsTotal: -1 }),
      "it cannot be read",
    ],
    ...[2, "2", null, "1a", " 1", "1e0", "+1", "1.0", [1]].map(
      (draw): [string, Body, string] => [
        `A1 with draw ${JSON.stringify(draw)}`,
        A1({ draw }),
        "draw is not the one sent",
      ],
    ),
    [
      "A1 whose recordsTotal getter throws",
      Object.defineProperty(A1(), "recordsTotal", {
        get() {
          throw new Error("getter leak-12");
        },
      }),
      "it cannot be read",
    ],
    [
      "A1 whose data is a revoked Proxy",
      A1({ data: revoked() }),
      "it cannot be read",
    ],
  ];
  it.each(rows)("fails on %s", async (_row, body, reason) => {
    const probe = mount();
    await probe.answer(0, body);
    expect(outcome(probe)).toEqual(failed([], reason));
    expect((probe.onerror.mock.calls[0]?.[0] as Error).cause).toBeUndefined();
  });
  it("fails the second request answered without data, not busy", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, { ...A1without("data"), draw: 2 });
    expect(outcome(probe)).toEqual(failed(D, "data is not a list"));
  });
  it("fails an answer of the first request's draw to the second request, the rows kept", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(probe.send.mock.calls[1]?.[0].request.get("draw")).toBe("2");
    // Other rows in the refused answer, so taking them would show
    const other = D.map((row) => ({ ...row }));
    await probe.answer(1, A1({ data: other }));
    expect(outcome(probe)).toEqual(failed(D, "draw is not the one sent"));
    // The rows kept are the rows shown, not a copy
    expect(probe.connection.table.rows).toBe(D);
  });
});

const REPORTED = "The answer reports an error.";

// @spec("CONN-19")
describe("CONN-19", () => {
  const rows: [string, unknown][] = [
    ["A1 with error 'SQL near WHERE'", A1({ error: "SQL near WHERE" })],
    ["A1 with error true", A1({ error: true })],
    [
      "an answer of 0 rows with error and errorCode",
      {
        draw: 1,
        recordsTotal: 0,
        recordsFiltered: 0,
        data: [],
        error: "x",
        errorCode: "invalid_filter",
      },
    ],
    ["{ error: 'x' } alone", { error: "x" }],
  ];
  it.each(rows)("fails on %s, with the fixed message", async (_row, body) => {
    const probe = mount();
    await probe.answer(0, body);
    expect(outcome(probe)).toEqual({
      status: "failed",
      busy: false,
      rows: [],
      errors: [REPORTED],
    });
  });
});

// @spec("CONN-21")
describe("CONN-21", () => {
  const rows: [string, unknown, string | null][] = [
    [
      "A1 with error and errorCode 'TIMEOUT'",
      A1({ error: "x", errorCode: "TIMEOUT" }),
      "TIMEOUT",
    ],
    ["A1 with error and errorCode 42", A1({ error: "x", errorCode: 42 }), null],
    ["A1 with error and no errorCode", A1({ error: "x" }), null],
    [
      "A1 with error and the old name error_code 'TIMEOUT'",
      A1({ error: "x", error_code: "TIMEOUT" }),
      null,
    ],
    [
      "A1 without recordsTotal, with errorCode 'TIMEOUT'",
      { ...A1without("recordsTotal"), errorCode: "TIMEOUT" },
      "TIMEOUT",
    ],
    [
      "A1 without data, with errorCode 'TIMEOUT'",
      { ...A1without("data"), errorCode: "TIMEOUT" },
      "TIMEOUT",
    ],
    [
      "A1 without recordsFiltered, with errorCode 'TIMEOUT'",
      { ...A1without("recordsFiltered"), errorCode: "TIMEOUT" },
      "TIMEOUT",
    ],
    [
      "A1 with draw 2, with errorCode 'TIMEOUT'",
      A1({ draw: 2, errorCode: "TIMEOUT" }),
      "TIMEOUT",
    ],
    ["{ error: 'x' } alone", { error: "x" }, null],
  ];
  it.each(rows)("carries the code of %s", async (_row, body, code) => {
    const probe = mount();
    await probe.answer(0, body);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.onerror.mock.calls[0]?.[0]).toHaveProperty("code", code);
  });
});

// @spec("CONN-26")
describe("CONN-26", () => {
  const rows: [string, unknown, string][] = [
    [
      "A1 with error 'SQL near WHERE'",
      A1({ error: "SQL near WHERE" }),
      "SQL near WHERE",
    ],
    [
      "A1 with error true and a row holding leak-41",
      A1({ error: true, data: [{ id: "x1", name: "leak-41" }] }),
      "leak-41",
    ],
    [
      "A1 with error and errorCode invalid_filter",
      A1({ error: "x", errorCode: "invalid_filter" }),
      "invalid_filter",
    ],
  ];
  it.each(rows)(
    "shows the failed text, not the text of %s",
    async (_row, body, text) => {
      const probe = mount();
      await probe.answer(0, body);
      expect(document.body.textContent).toContain(
        "The data could not be loaded.",
      );
      expect(document.body.textContent).not.toContain(text);
    },
  );
});

// What a failure of `send` leaves: the state, and the exact values `onerror` received
const sendFailure = (probe: Mounted) => ({
  status: probe.connection.table.status,
  busy: probe.connection.table.busy,
  errors: probe.onerror.mock.calls.map(([error]) => error),
});

// @spec("CONN-20")
describe("CONN-20", () => {
  const E = new Error("boom");
  it("shows the failed message and nothing of the rejection's text", async () => {
    const probe = mount();
    await probe.fail(0, new Error("boom: row 7"));
    expect(document.body.textContent).toContain(
      "The data could not be loaded.",
    );
    expect(document.body.textContent).not.toContain("boom");
    expect(document.body.textContent).not.toContain("row 7");
  });
  it("fails with the rejection itself when send rejects", async () => {
    const probe = mount();
    await probe.fail(0, E);
    const { errors, ...state } = sendFailure(probe);
    expect(state).toEqual({ status: "failed", busy: false });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBe(E);
  });
  it("fails with the error itself when send throws", () => {
    const probe = mount({
      send: vi.fn(() => {
        throw E;
      }),
    });
    const { errors, ...state } = sendFailure(probe);
    expect(state).toEqual({ status: "failed", busy: false });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBe(E);
  });
  it("fails the second request when its send rejects, keeping the sort and the rows", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    expect(probe.connection.table.busy).toBe(true);
    await probe.fail(1, E);
    expect(probe.connection.table.status).toBe("failed");
    expect(probe.connection.table.busy).toBe(false);
    expect(probe.connection.table.sort).toEqual([codeDesc]);
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.onerror.mock.calls[0]?.[0]).toBe(E);
  });
  it("fails the filter intent's request when its send rejects, keeping the filter and the rows", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onfilters({ name: beta });
    await probe.fail(1, E);
    expect(probe.connection.table.status).toBe("failed");
    expect(probe.connection.table.busy).toBe(false);
    expect(probe.connection.table.filters.name).toEqual(beta);
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.onerror.mock.calls[0]?.[0]).toBe(E);
  });
  it("fails with a TypeError when send returns no promise", () => {
    const probe = mount({
      send: (() => undefined) as unknown as ConnectionParamsOptions["send"],
    });
    const { errors, ...state } = sendFailure(probe);
    expect(state).toEqual({ status: "failed", busy: false });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(TypeError);
  });
});

// The pager's props, as the spec lists them for A1 and the page asked for
const pagerAt = (offset: number) => ({
  offset,
  limit: 10,
  total: 57,
  unfilteredTotal: 1000,
});
const pagination = () =>
  screen.queryByRole("navigation", { name: "Rows pages" });

// @spec("CONN-55")
describe("CONN-55", () => {
  const all = { limit: 25, total: 57, unfilteredTotal: 1000 };
  const steps: [string, (p: Mounted) => void, object][] = [
    ["A1", () => undefined, { offset: 0, ...all, limit: 10 }],
    [
      "page 10",
      (p) => p.connection.pager?.onpage(10),
      { offset: 10, ...all, limit: 10 },
    ],
    ["size 25", (p) => p.connection.pager?.onsize(25), { offset: 0, ...all }],
    [
      "sort code desc",
      (p) => p.connection.table.onsort([codeDesc]),
      { offset: 0, ...all },
    ],
    [
      "page 25, search beta",
      (p) => {
        p.connection.pager?.onpage(25);
        p.connection.table.onsearch("beta");
      },
      { offset: 0, ...all },
    ],
    [
      "page 25, filter beta",
      (p) => {
        p.connection.pager?.onpage(25);
        p.connection.table.onfilters({ name: beta });
      },
      { offset: 0, ...all },
    ],
    [
      "query offset 50",
      (p) => {
        p.connection.query = { ...p.connection.query, offset: 50 };
      },
      { offset: 50, ...all },
    ],
  ];
  const shown = () => document.querySelector("[aria-live=polite]")?.textContent;
  // `pageInfo` beside `pager`'s four numbers, read while a request runs (when the pager already shows the page asked
  // for) and once it is answered, so a `pageInfo` built from the answered query stands apart
  const beside = (p: Mounted, step: string, when: string) => {
    const pager = p.connection.pager;
    expect({ step, when, pageInfo: p.connection.table.pageInfo }).toEqual({
      step,
      when,
      pageInfo: pager && {
        offset: pager.offset,
        limit: pager.limit,
        total: pager.total,
        unfilteredTotal: pager.unfilteredTotal,
      },
    });
  };
  it("holds the pager's four numbers while each request runs and after each answer, and is undefined before the first", async () => {
    const probe = mount();
    expect(probe.connection.pager).toBeUndefined();
    expect(probe.connection.table.pageInfo).toBeUndefined();
    for (const [step, act, numbers] of steps) {
      act(probe);
      beside(probe, step, "asked");
      const n = probe.send.mock.calls.length;
      await probe.answer(n - 1, A1({ draw: n }));
      beside(probe, step, "answered");
      const { pageInfo } = probe.connection.table;
      expect({ step, pageInfo }).toEqual({ step, pageInfo: numbers });
    }
  });
  it("says the pager's line in the live count after a page change", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2 }));
    // Past the settle delay, whatever it is: its 399/400 ms edge is A11Y-05's, proven in DataTable.test.ts
    await vi.runOnlyPendingTimersAsync();
    expect(shown()).toBe(
      "Showing 11 to 20 of 57 rows (filtered from 1,000 total rows)",
    );
  });
});

// @spec("CONN-25")
describe("CONN-25", () => {
  it("has no pager and no Pagination after mount, nothing settled", () => {
    const probe = mount();
    expect(probe.connection.pager).toBeUndefined();
    expect(pagination()).toBeNull();
  });
  it("has no pager and no Pagination after the first request failed", async () => {
    const probe = mount();
    await probe.answer(0, A1({ recordsFiltered: "5x" }));
    expect(probe.connection.pager).toBeUndefined();
    expect(pagination()).toBeNull();
  });
  it("gives the pager and shows Pagination after A1", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    expect(probe.connection.pager).toMatchObject(pagerAt(0));
    expect(pagination()).not.toBeNull();
  });
  it("keeps the pager at the page asked for, with the last totals, after a failed page change", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2, recordsFiltered: "5x" }));
    expect(probe.connection.pager).toMatchObject(pagerAt(10));
    expect(pagination()).not.toBeNull();
  });
  it("keeps the pager at the page asked for, with the last totals, after a failed page change retried and cancelled", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2, recordsFiltered: "5x" }));
    probe.connection.reload();
    probe.connection.table.oncancel();
    await tick();
    expect(probe.connection.table.status).toBe("stopped");
    expect(probe.connection.pager).toMatchObject(pagerAt(10));
    expect(pagination()).not.toBeNull();
  });
});

// A column map whose entry for `code` loses its id once the first answer is on screen: the one way a load is refused
// while a busy request runs, as every intent and write is refused before the query changes (onerror's stated limit)
async function refusedWhileBusy() {
  const columns = M.map((column) => ({ ...column }));
  const probe = mount({ columns, query: { sort: [codeAsc], limit: 10 } });
  await probe.answer(0, A1());
  probe.connection.table.onsort([codeDesc]);
  delete (columns[1] as { id?: string }).id;
  probe.connection.reload();
  expect(probe.connection.table).toMatchObject({
    status: "failed",
    busy: true,
  });
  return probe;
}

// @spec("CONN-23")
describe("CONN-23", () => {
  it("runs as loading, not busy, after a load refused while a busy request ran", async () => {
    const probe = await refusedWhileBusy();
    probe.connection.table.onsort([nameAsc]);
    expect(probe.connection.table).toMatchObject({
      status: "loading",
      busy: false,
    });
  });
  it("runs the first request as loading, not busy", () => {
    const { connection } = mount();
    expect(connection.table).toMatchObject({ status: "loading", busy: false });
  });
  it("is loading and not busy from creation, before onMount runs", () => {
    // `onconnect` is called from the probe's script, before the helper's onMount has run
    let atCreation: unknown;
    render(Probe, {
      options: {
        send: () => new Promise(() => {}),
        onerror: vi.fn(),
        columns: M,
        query: Q0,
      },
      onconnect: (connection: Connection<Row>) =>
        (atCreation = { ...connection.table }),
    });
    expect(atCreation).toMatchObject({ status: "loading", busy: false });
  });
  it("runs a request with A1 on screen as busy, ready, the rows kept", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    expect(probe.connection.table.rows).toBe(D);
  });
  it("runs a request with an answer of 0 rows on screen as busy and ready", async () => {
    const probe = mount();
    await probe.answer(
      0,
      A1({ recordsTotal: 0, recordsFiltered: 0, data: [] }),
    );
    probe.connection.pager?.onpage(0);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
  });
  it("runs a request after a failed one as loading, not busy", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2, recordsFiltered: "5x" }));
    probe.connection.pager?.onpage(20);
    expect(probe.connection.table).toMatchObject({
      status: "loading",
      busy: false,
    });
  });
});

// @spec("CONN-22")
describe("CONN-22", () => {
  const desc = [{ id: "code", direction: "desc" as const }];
  const D2 = D.map((row) => ({ ...row, name: `Other ${row.id}` }));
  it("drops the answer of a request that onsort superseded", async () => {
    const probe = mount();
    probe.connection.table.onsort(desc);
    await probe.answer(0, A1());
    expect(probe.connection.table.status).toBe("loading");
    expect(probe.connection.table.rows).toEqual([]);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("drops the rejection of a request that reload superseded", async () => {
    const probe = mount();
    probe.connection.reload();
    await probe.fail(0, new Error("boom"));
    expect(probe.connection.table.status).toBe("loading");
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("keeps the later answer when the superseded one settles after it", async () => {
    const probe = mount();
    probe.connection.table.onsort(desc);
    // Request 2's totals differ from request 1's, so the pager shows whose it took
    await probe.answer(
      1,
      A1({ draw: 2, data: D2, recordsFiltered: 5, recordsTotal: 900 }),
    );
    await probe.answer(0, A1());
    expect(probe.connection.table.rows).toBe(D2);
    expect(probe.connection.pager).toMatchObject({
      total: 5,
      unfilteredTotal: 900,
    });
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("drops the rejection of the onpage(10) request (draw 2), the rows kept and busy", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    probe.connection.pager?.onpage(20);
    await probe.fail(1, new Error("boom"));
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// The signal the helper passed to call `n` of `send`
const signalOf = (probe: Mounted, n: number) =>
  probe.send.mock.calls[n]?.[0].signal;

// @spec("CONN-30")
describe("CONN-30", () => {
  const E = new Error("boom");
  it("aborts the running request when the component unmounts", () => {
    const probe = mount();
    probe.unmount();
    expect(signalOf(probe, 0)?.aborted).toBe(true);
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
  it("aborts the running request when it is cancelled", () => {
    const probe = mount();
    probe.connection.table.oncancel();
    expect(signalOf(probe, 0)?.aborted).toBe(true);
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
  it("does not abort a request that settled when a later one is sent", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(signalOf(probe, 0)?.aborted).toBe(false);
    expect(signalOf(probe, 1)?.aborted).toBe(false);
  });
  it("aborts only the running request when the component unmounts after a settled one", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    probe.unmount();
    expect(signalOf(probe, 0)?.aborted).toBe(false);
    expect(signalOf(probe, 1)?.aborted).toBe(true);
  });
  it.each([
    ["onsort", (p: Mounted) => p.connection.table.onsort([codeDesc])],
    ["onpage", (p: Mounted) => p.connection.pager?.onpage(10)],
    ["onsize", (p: Mounted) => p.connection.pager?.onsize(25)],
    ["reload", (p: Mounted) => p.connection.reload()],
  ])(
    "aborts the running request when %s sends a later one",
    async (name, act) => {
      const probe = mount();
      // onpage and onsize exist only once an answer is mapped; that request is then settled and keeps its signal
      if (name === "onpage" || name === "onsize") {
        await probe.answer(0, A1());
        act(probe);
        expect(signalOf(probe, 1)?.aborted).toBe(false);
        act(probe);
        expect(signalOf(probe, 1)?.aborted).toBe(true);
        expect(signalOf(probe, 2)?.aborted).toBe(false);
        return;
      }
      act(probe);
      expect(signalOf(probe, 0)?.aborted).toBe(true);
      expect(signalOf(probe, 1)?.aborted).toBe(false);
    },
  );
  // A request that has failed is over: what follows it aborts nothing. A reload sends the next request, itself not
  // aborted; an unmount sends none
  it.each<
    [
      string,
      (probe: Mounted) => Promise<void>,
      (probe: Mounted) => void,
      number,
    ]
  >([
    [
      "a rejection, then reload()",
      (p) => p.fail(0, E),
      (p) => p.connection.reload(),
      2,
    ],
    [
      "an unreadable answer, then reload()",
      (p) => p.answer(0, null),
      (p) => p.connection.reload(),
      2,
    ],
    [
      "a rejection, then an unmount",
      (p) => p.fail(0, E),
      (p) => p.unmount(),
      1,
    ],
  ])("aborts nothing after %s", async (_row, failure, next, sends) => {
    const probe = mount();
    await failure(probe);
    next(probe);
    expect(probe.send).toHaveBeenCalledTimes(sends);
    for (let n = 0; n < sends; n++)
      expect(signalOf(probe, n)?.aborted).toBe(false);
  });
  it("aborts nothing when a refused sort sends nothing", () => {
    const probe = mount({ columns: M.filter((entry) => entry.id !== "code") });
    probe.connection.table.onsort([{ id: "code", direction: "asc" }]);
    expect(signalOf(probe, 0)?.aborted).toBe(false);
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
});

// @spec("CONN-31")
describe("CONN-31", () => {
  it("ignores the AbortError rejection of the request running at unmount", async () => {
    const probe = mount();
    probe.unmount();
    await probe.fail(0, new DOMException("aborted", "AbortError"));
    expect(probe.connection.table.status).toBe("loading");
    expect(probe.connection.pager).toBeUndefined();
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  // Any other rejection of an aborted request is CONN-35's row "rejecting with Error('x')" (aborted by a cancel; an
  // unmount aborts the same signal): the failure path returns on the aborted signal before it reads the reason
  it("ignores the answer of the request running at unmount", async () => {
    const probe = mount();
    probe.unmount();
    await probe.answer(0, A1());
    expect(probe.connection.table.status).toBe("loading");
    expect(probe.connection.table.rows).toEqual([]);
    expect(probe.connection.pager).toBeUndefined();
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("ignores an answer it cannot map after unmount, the rows kept and busy", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    probe.unmount();
    await probe.answer(1, null);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-32")
describe("CONN-32", () => {
  const nameDesc = { id: "name", direction: "desc" } as const;
  const reload = (connection: Connection<Row>) => connection.reload();
  const causes: [
    string,
    (connection: Connection<Row>) => void,
    (probe: Mounted) => Promise<void>,
    number,
  ][] = [
    [
      "reload() when send rejects",
      reload,
      (p) => p.fail(0, new Error("boom")),
      2,
    ],
    [
      "reload() when the answer cannot be mapped",
      reload,
      (p) => p.answer(0, null),
      2,
    ],
    [
      "onsort when send rejects",
      (connection) => connection.table.onsort([nameDesc]),
      (p) => p.fail(0, new Error("boom")),
      2,
    ],
  ];
  it.each(causes)(
    "leaves the helper as the intent called from onerror set it: %s",
    async (_name, intent, settle, sends) => {
      const probe = mount({}, intent);
      await settle(probe);
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect(probe.send).toHaveBeenCalledTimes(sends);
      expect(probe.connection.table).toMatchObject({
        status: "loading",
        busy: false,
      });
    },
  );
  it("leaves the helper as onsort called from onerror set it when the mount's load() refuses the sort", () => {
    const probe = mount(
      { columns: MNoCode, query: { ...Q0, sort: [codeAsc] } },
      (connection) => connection.table.onsort([nameAsc]),
    );
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.connection.table).toMatchObject({
      status: "loading",
      busy: false,
    });
  });
});

// @spec("CONN-12")
describe("CONN-12", () => {
  it.each(["beta", "a.b", ""])(
    "sends the global search %j as given with regex false",
    (search) => {
      const { send } = mount({ query: { ...Q0, search } });
      expect(send).toHaveBeenCalledTimes(1);
      const request = send.mock.calls[0]?.[0]?.request;
      expect(request?.get("search[value]")).toBe(search);
      expect(request?.get("search[regex]")).toBe("false");
    },
  );
});

// @spec("CONN-09")
describe("CONN-09", () => {
  const rows: [string, ConnectionQuery["filters"], string][] = [
    ["Beta ", { name: text("Beta ") }, "Beta "],
    ["a.b", { name: text("a.b") }, "a.b"],
    ["an empty text", { name: text("") }, ""],
    ["none, with Code filtered", { code: text("B") }, ""],
  ];
  it.each(rows)(
    "sends Name's filter %s as given with regex false",
    (_row, filters, value) => {
      const { send } = mount({ query: { ...Q0, filters } });
      const request = send.mock.calls[0]?.[0]?.request;
      expect(request?.get("columns[0][search][value]")).toBe(value);
      expect(request?.get("columns[0][search][regex]")).toBe("false");
    },
  );
  it("reads no inherited property for an entry whose id is constructor", () => {
    const { send } = mount({
      columns: [...M, { data: "ctor", id: "constructor" }],
      query: { ...Q0, filters: {} },
    });
    const request = send.mock.calls[0]?.[0]?.request;
    expect(request?.get("columns[3][search][value]")).toBe("");
    expect(request?.get("columns[3][search][regex]")).toBe("false");
  });
});

// @spec("CONN-10")
describe("CONN-10", () => {
  const rows: [string[], string, string][] = [
    [["active"], "^(active)$", "true"],
    [["inactive", "active"], "^(inactive|active)$", "true"],
    [["a.b", "x-(1)", "a/b"], "^(a\\.b|x\\-\\(1\\)|a\\/b)$", "true"],
    [["*+?[]{}\\$^"], "^(\\*\\+\\?\\[\\]\\{\\}\\\\\\$\\^)$", "true"],
    [[], "", "false"],
    [[""], "^()$", "true"],
    [["active", ""], "^(active|)$", "true"],
    [["", "active"], "^(|active)$", "true"],
    [["a|b"], "^(a\\|b)$", "true"],
  ];
  it.each(rows)(
    "sends Status's selection %j as %j with regex %s",
    (selected, value, regex) => {
      const { send } = mount({
        query: {
          ...Q0,
          filters: { status: { kind: "categorical", selected } },
        },
      });
      const request = send.mock.calls[0]?.[0]?.request;
      expect(request?.get("columns[2][search][value]")).toBe(value);
      expect(request?.get("columns[2][search][regex]")).toBe(regex);
    },
  );
});

// @spec("CONN-28")
describe("CONN-28", () => {
  // The probe from offset 20 with the first answer settled, as the rows of the spec's table start
  const settled = async (query: Partial<ConnectionQuery> = {}) => {
    const probe = mount({ query: { ...Q0, offset: 20, ...query } });
    await probe.answer(0, A1());
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.connection.pager?.offset).toBe(20);
    return probe;
  };
  // The one request the intent sent, read before it is settled
  const sent = (probe: Awaited<ReturnType<typeof settled>>) => {
    expect(probe.send).toHaveBeenCalledTimes(2);
    const request = probe.send.mock.calls[1]?.[0]?.request;
    return (key: string) => request?.get(key);
  };
  it("sends one request from the first row with the filter set on table.onfilters", async () => {
    const probe = await settled();
    probe.connection.table.onfilters({ name: beta });
    const read = sent(probe);
    expect(read("start")).toBe("0");
    expect(read("columns[0][search][value]")).toBe("beta");
    expect(probe.connection.table.filters.name).toEqual(beta);
    expect(probe.connection.pager?.offset).toBe(0);
  });
  it("sends the record as given on table.onfilters: a filter it leaves out goes, the search stays", async () => {
    const code = text("B");
    const next = { code };
    const probe = await settled({ filters: { name: beta }, search: "x" });
    probe.connection.table.onfilters(next);
    const read = sent(probe);
    expect(read("start")).toBe("0");
    expect(read("columns[0][search][value]")).toBe("");
    expect(read("columns[1][search][value]")).toBe("B");
    expect(read("search[value]")).toBe("x");
    expect(probe.connection.table.filters).toEqual(next);
    expect(probe.connection.table.filters).not.toBe(next);
    expect(probe.connection.table.search).toBe("x");
  });
  it("clears every filter and keeps the search on table.onfilters({})", async () => {
    const probe = await settled({ filters: { name: beta }, search: "x" });
    probe.connection.table.onfilters({});
    const read = sent(probe);
    expect(read("start")).toBe("0");
    for (const i of [0, 1, 2])
      expect(read(`columns[${i}][search][value]`)).toBe("");
    expect(read("search[value]")).toBe("x");
    expect(probe.connection.table.filters).toEqual({});
    expect(probe.connection.table.search).toBe("x");
    expect(probe.connection.pager?.offset).toBe(0);
  });
  it("sends one request from the first row with the search set on table.onsearch", async () => {
    const probe = await settled();
    probe.connection.table.onsearch("beta");
    const read = sent(probe);
    expect(read("start")).toBe("0");
    expect(read("search[value]")).toBe("beta");
    expect(probe.connection.table.search).toBe("beta");
    expect(probe.connection.pager?.offset).toBe(0);
  });
  it("sends one request and keeps no pager on table.onsearch before the first answer", () => {
    const probe = mount();
    expect(probe.send).toHaveBeenCalledTimes(1);
    probe.connection.table.onsearch("beta");
    const read = sent(probe);
    expect(read("start")).toBe("0");
    expect(read("search[value]")).toBe("beta");
    expect(probe.connection.table.search).toBe("beta");
    expect(probe.connection.pager).toBeUndefined();
  });
  // A column id every object inherits stays an own key of the filters it holds and sends (FILT-31)
  it.each(["__proto__", "constructor"])(
    "keeps the column id %s an own key of table.filters on table.onfilters and sends its filter",
    async (id) => {
      const probe = mount({ columns: [...M, { data: "x", name: "x", id }] });
      await probe.answer(0, A1());
      probe.connection.table.onfilters(Object.fromEntries([[id, beta]]));
      const request = probe.send.mock.calls[1]?.[0]?.request;
      expect(request?.get("columns[3][search][value]")).toBe("beta");
      expect(Object.keys(probe.connection.table.filters)).toEqual([id]);
    },
  );
  // The search kept on table.onfilters is held by the two tests above ("sends the record as given ..." and "clears
  // every filter and keeps the search ...")
  it("keeps the filters on table.onsearch", async () => {
    const withFilter = await settled({ filters: { name: beta } });
    withFilter.connection.table.onsearch("y");
    const read = sent(withFilter);
    expect(read("columns[0][search][value]")).toBe("beta");
    expect(withFilter.connection.table.filters).toEqual({ name: beta });
  });
});

// Plain JavaScript can pass table.onsearch what its type forbids, as `params.get("q")` does with no `q`
describe("table.onsearch with a value that is no string", () => {
  const searched = async () => {
    const probe = mount({ query: { ...Q0, search: "beta" } });
    await probe.answer(0, A1());
    return probe;
  };
  const untyped = (value: unknown) => value as string;
  it.each([null, undefined])(
    "table.onsearch(%s) clears the search and calls no onerror",
    async (none) => {
      const probe = await searched();
      probe.connection.table.onsearch(untyped(none));
      const request = probe.send.mock.calls[1]?.[0]?.request;
      expect(request?.get("search[value]")).toBe("");
      expect(probe.connection.table.search).toBe("");
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );
  it.each<[string, unknown]>([
    ["a number", 5],
    ["a boolean", false],
    ["a list", ["a"]],
    ["an object", {}],
  ])(
    "refuses %s: a QueryRefusal, nothing sent, the query kept",
    async (_label, bad) => {
      const probe = await searched();
      const before = probe.connection.query;
      probe.connection.table.onsearch(untyped(bad));
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.connection.query).toBe(before);
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect(String(probe.onerror.mock.calls[0]?.[0])).toBe(
        "QueryRefusal: The query has a search its type does not allow.",
      );
      expect(probe.connection.table.status).toBe("ready");
      probe.connection.table.onsearch("b");
      expect(probe.send.mock.calls[1]?.[0]?.request.get("search[value]")).toBe(
        "b",
      );
    },
  );
});

// @spec("CONN-29")
describe("CONN-29", () => {
  const filters = { code: text("B") };
  const refused = () => mount({ columns: MNoCode, query: { ...Q0, filters } });
  // The statement's closing paragraph: a null or undefined record clears, a null or kindless filter is refused
  it.each([null, undefined])(
    "table.onfilters(%s), as written filters of that value, clears the filters and calls no onerror",
    async (given) => {
      const probe = mount({
        columns: MNoCode,
        query: { ...Q0, filters: { name: { kind: "text", text: "B" } } },
      });
      await probe.answer(0, A1());
      expect(probe.connection.table.filters).not.toEqual({});
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      onTestFinished(() => warn.mockRestore());
      probe.connection.table.onfilters(
        given as unknown as Record<string, DataTableFilterState>,
      );
      // Null is named in development, as a query's null filters are refused; undefined is none everywhere
      expect(warn.mock.calls).toEqual(
        given === null
          ? [[expect.stringMatching(/onfilters.*null.*cleared.*\{\}/)]]
          : [],
      );
      expect(probe.onerror).not.toHaveBeenCalled();
      expect(probe.connection.table.filters).toEqual({});
      expect(probe.send).toHaveBeenCalledTimes(2);
    },
  );
  it.each([
    ["given as null", null],
    // A text, but no kind the type has
    ["of kind range with a text", { kind: "range", text: "B" }],
  ])(
    "table.onfilters with a filter %s calls onerror once with the message of filters that break their type",
    async (_, filter) => {
      const probe = mount({ columns: MNoCode });
      await probe.answer(0, A1());
      probe.connection.table.onfilters({
        name: filter,
      } as unknown as Record<string, DataTableFilterState>);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(messages(probe)).toEqual([
        "The query has a filters its type does not allow.",
      ]);
    },
  );
  it("sends nothing, keeps the filters and names code once on table.onfilters with code", async () => {
    const probe = mount({ columns: MNoCode });
    await probe.answer(0, A1());
    probe.connection.table.onfilters(filters);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.filters).toEqual({});
    expect(messages(probe)).toEqual([expect.stringContaining("code")]);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: false,
    });
  });
  it("leaves the running request running, and the table busy, on a refused table.onfilters", async () => {
    const probe = mount({ columns: MNoCode });
    await probe.answer(0, A1());
    probe.connection.table.onsort([{ id: "name", direction: "desc" }]);
    probe.connection.table.onfilters(filters);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    expect(signalOf(probe, 1)?.aborted).toBe(false);
  });
  it("sends nothing, keeps the filters, fails and names code once on a mount with a filter on code", () => {
    const probe = refused();
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.filters).toEqual(filters);
    expect(probe.connection.table.status).toBe("failed");
    expect(messages(probe)).toEqual([expect.stringContaining("code")]);
  });
  it("sends nothing and names code once more on reload() after that mount", () => {
    const probe = refused();
    probe.connection.reload();
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.filters).toEqual(filters);
    expect(messages(probe)).toEqual([
      expect.stringContaining("code"),
      expect.stringContaining("code"),
    ]);
  });
  it("recovers from the failed state on table.onfilters({}) after a refused mount: sends one request and shows loading", () => {
    const probe = refused();
    probe.connection.table.onfilters({});
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.filters).toEqual({});
    expect(probe.connection.table.status).toBe("loading");
    expect(messages(probe)).toHaveLength(1);
  });
});

// @spec("CONN-14")
describe("CONN-14", () => {
  const rows: [string, ConnectionQuery["sort"], string[]][] = [
    ["[name asc]", [nameAsc], ["asc"]],
    ["[]", [], []],
  ];
  it.each(rows)(
    "sends one request with the initial sort %s, no filter, no search, start 0 and the page size 25 on table.onreset(), the props read before it is settled",
    async (_label, sort, dir) => {
      const probe = mount({ query: { ...Q0, sort } });
      const { table } = probe.connection;
      // Narrow and order the rows, each intent answered
      await probe.answer(0, A1());
      table.onsort([codeDesc]);
      await probe.answer(1, A1({ draw: 2 }));
      table.onfilters({ name: text("beta") });
      await probe.answer(2, A1({ draw: 3 }));
      table.onsearch("x");
      await probe.answer(3, A1({ draw: 4 }));
      probe.connection.pager?.onsize(25);
      // A full page of 25, so no row after it is asked for
      const full = Array.from({ length: 25 }, (_, i) => ({
        id: `r${i}`,
        name: `Row ${i}`,
      }));
      await probe.answer(4, A1({ draw: 5, data: full }));
      probe.connection.pager?.onpage(50);
      await probe.answer(5, A1({ draw: 6 }));
      expect(probe.send).toHaveBeenCalledTimes(6);
      expect(probe.connection.pager).toMatchObject({ offset: 50, limit: 25 });

      table.onreset();

      expect(probe.send).toHaveBeenCalledTimes(7);
      const request = probe.send.mock.calls[6]?.[0]?.request;
      expect(request?.get("order[0][column]") ?? undefined).toBe(
        dir.length > 0 ? "0" : undefined,
      );
      expect(request?.get("order[0][dir]") ?? undefined).toBe(dir[0]);
      expect(request?.has("order[1][column]")).toBe(false);
      for (const i of [0, 1, 2])
        expect(request?.get(`columns[${i}][search][value]`)).toBe("");
      expect(request?.get("search[value]")).toBe("");
      expect(request?.get("start")).toBe("0");
      expect(request?.get("length")).toBe("25");
      expect(table.sort).toEqual(sort);
      expect(table.filters).toEqual({});
      expect(table.search).toBe("");
      expect(probe.connection.pager).toMatchObject({ offset: 0, limit: 25 });
    },
  );
  // An initial sort no map entry serves is refused by a reset as by a sort intent (CONN-16): nothing is sent, the
  // query and the request running stay, and its answer shows under the query it was asked with
  it("refuses a reset to an initial sort no map entry serves before the query changes", async () => {
    const probe = mount({
      columns: MNoCode,
      query: { sort: [codeAsc], limit: 10 },
    });
    probe.connection.table.onsort([nameAsc]);
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(20);
    probe.connection.table.onreset();
    expect(probe.onerror).toHaveBeenCalledTimes(2);
    expect((probe.onerror.mock.calls[1]?.[0] as Error).message).toContain(
      "code",
    );
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
      sort: [nameAsc],
    });
    expect(probe.connection.pager?.offset).toBe(20);
    const D2 = D.map((row) => ({ ...row, name: `Other ${row.id}` }));
    await probe.answer(1, A1({ draw: 2, data: D2 }));
    expect(probe.connection.table.rows).toEqual(D2);
    expect(probe.connection.table.sort).toEqual([nameAsc]);
    expect(probe.connection.pager?.offset).toBe(20);
  });
});

// The query the helper holds, read from its props
const queryOf = ({ connection }: Mounted) => ({
  sort: connection.table.sort,
  filters: connection.table.filters,
  search: connection.table.search,
  offset: connection.pager?.offset,
  limit: connection.pager?.limit,
});
// Waits until "Cancel" shows (STATE-17: 6000 ms after the request is sent) and presses it, focused first
async function pressCancel() {
  await vi.advanceTimersByTimeAsync(6000);
  const cancel = screen.getByRole("button", { name: "Cancel" });
  cancel.focus();
  cancel.click();
  await tick();
}

// @spec("CONN-33")
describe("CONN-33", () => {
  const Q0query = {
    sort: [nameAsc],
    filters: {},
    search: "",
    offset: 0,
    limit: 10,
  };
  const rows: [string, (probe: Mounted) => void, number][] = [
    // the intents after A1, and how many requests they send
    ["pager.onpage(10)", ({ connection }) => connection.pager?.onpage(10), 1],
    ["pager.onsize(25)", ({ connection }) => connection.pager?.onsize(25), 1],
    [
      "table.onsort([code desc])",
      ({ connection }) => connection.table.onsort([codeDesc]),
      1,
    ],
    [
      "table.onfilters({ name: beta })",
      ({ connection }) =>
        connection.table.onfilters({ name: { kind: "text", text: "beta" } }),
      1,
    ],
    [
      "table.onsearch('beta')",
      ({ connection }) => connection.table.onsearch("beta"),
      1,
    ],
    [
      "table.onsort([code desc]), then table.onsearch('beta')",
      ({ connection }) => {
        connection.table.onsort([codeDesc]);
        connection.table.onsearch("beta");
      },
      2,
    ],
  ];
  it.each(rows)(
    "returns to the answered query after %s, cancelled, and sends nothing",
    async (_row, intents, sent) => {
      const probe = mount();
      await probe.answer(0, A1());
      intents(probe);
      probe.connection.table.oncancel();
      await tick();
      expect(queryOf(probe)).toEqual(Q0query);
      expect(probe.connection.table).toMatchObject({
        status: "ready",
        busy: false,
      });
      expect(probe.connection.table.rows).toBe(D);
      for (let n = 1; n <= sent; n++)
        expect(signalOf(probe, n)?.aborted).toBe(true);
      expect(probe.send).toHaveBeenCalledTimes(1 + sent);
      expect(probe.onerror).not.toHaveBeenCalled();
      // The query itself returned, not only the props: the next intent builds on it
      probe.connection.pager?.onpage(10);
      const request = probe.send.mock.calls[1 + sent]?.[0]?.request;
      expect(request?.get("order[0][column]")).toBe("0");
      expect(request?.get("order[0][dir]")).toBe("asc");
      expect(request?.get("search[value]")).toBe("");
      expect(request?.get("columns[0][search][value]")).toBe("");
      expect(request?.get("start")).toBe("10");
      expect(request?.get("length")).toBe("10");
    },
  );
  it("returns to the page the answer on screen was asked with", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(20);
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onsort([codeDesc]);
    probe.connection.table.oncancel();
    await tick();
    expect(queryOf(probe)).toEqual({ ...Q0query, offset: 20 });
  });
  it("returns to ready when a load refused while the request ran had set failed", async () => {
    const probe = await refusedWhileBusy();
    probe.connection.table.oncancel();
    await tick();
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: false,
      sort: [codeAsc],
    });
  });
  it("returns to the answered query after a refused reset while the request ran", async () => {
    const probe = mount({
      columns: MNoCode,
      query: { sort: [codeAsc], limit: 10 },
    });
    probe.connection.table.onsort([nameAsc]);
    await probe.answer(0, A1());
    probe.connection.table.onsort([{ id: "name", direction: "desc" }]);
    // Refused before the query changes (CONN-14, CONN-16): the sort's request runs on
    probe.connection.table.onreset();
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: true,
    });
    probe.connection.table.oncancel();
    await tick();
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: false,
      sort: [nameAsc],
    });
  });
  it("returns to the answered query with an answer of 0 rows on screen", async () => {
    const probe = mount();
    await probe.answer(0, A1({ recordsFiltered: 0, data: [] }));
    probe.connection.table.onsearch("x");
    probe.connection.table.oncancel();
    await tick();
    expect(probe.connection.table).toMatchObject({
      status: "ready",
      busy: false,
      search: "",
    });
  });
  it("shows the answered marks, search and page size after a press of Cancel, and moves focus to the table", async () => {
    vi.useFakeTimers();
    try {
      const probe = mount();
      await probe.answer(0, A1());
      probe.connection.table.onsort([codeDesc]);
      probe.connection.table.onsearch("beta");
      probe.connection.pager?.onsize(25);
      await tick();
      const search = screen.getByLabelText<HTMLInputElement>("Search");
      const size = within(
        pagination() as HTMLElement,
      ).getByRole<HTMLSelectElement>("combobox");
      const name = () => screen.getAllByRole("columnheader")[0];
      // What was asked shows while it runs
      expect(search.value).toBe("beta");
      expect(size.value).toBe("25");
      expect(name()?.getAttribute("aria-sort")).toBeNull();
      await pressCancel();
      expect(name()?.getAttribute("aria-sort")).toBe("ascending");
      expect(search.value).toBe("");
      expect(size.value).toBe("10");
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("table"));
    } finally {
      vi.useRealTimers();
    }
  });
});

// @spec("CONN-34")
describe("CONN-34", () => {
  const rows: [
    string,
    (probe: Mounted) => Promise<void> | void,
    number,
    (probe: Mounted) => void,
  ][] = [
    // what runs before the cancel, the index of the request it cancels, and what it keeps
    [
      "mount, request 1 running",
      () => {},
      0,
      ({ connection }) => expect(connection.pager).toBeUndefined(),
    ],
    [
      "mount, table.onsort([code desc]) running",
      ({ connection }) => connection.table.onsort([codeDesc]),
      1,
      ({ connection }) => expect(connection.table.sort).toEqual([codeDesc]),
    ],
    [
      "A1, pager.onpage(10) answered by null, reload() running",
      async (probe) => {
        await probe.answer(0, A1());
        probe.connection.pager?.onpage(10);
        await probe.answer(1, null);
        probe.connection.reload();
      },
      2,
      ({ connection }) => expect(connection.pager?.offset).toBe(10),
    ],
  ];
  it.each(rows)(
    "stops and keeps the query after %s, cancelled",
    async (_row, before, last, kept) => {
      const probe = mount();
      await before(probe);
      const errors = probe.onerror.mock.calls.length;
      probe.connection.table.oncancel();
      await tick();
      expect(probe.connection.table).toMatchObject({
        status: "stopped",
        busy: false,
      });
      kept(probe);
      expect(signalOf(probe, last)?.aborted).toBe(true);
      expect(probe.send).toHaveBeenCalledTimes(last + 1);
      expect(probe.onerror).toHaveBeenCalledTimes(errors);
    },
  );
  it("shows the stopped state and Try again after a press of Cancel", async () => {
    vi.useFakeTimers();
    try {
      mount();
      await pressCancel();
      expect(document.body.textContent).toContain("Loading stopped");
      expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

// @spec("CONN-35")
describe("CONN-35", () => {
  const rows: [string, (probe: Mounted) => Promise<void>][] = [
    ["with A1", (probe) => probe.answer(0, A1())],
    [
      "rejecting with an AbortError",
      (probe) => probe.fail(0, new DOMException("stopped", "AbortError")),
    ],
    ["rejecting with Error('x')", (probe) => probe.fail(0, new Error("x"))],
    ["with null", (probe) => probe.answer(0, null)],
  ];
  it.each(rows)(
    "drops the outcome of request 1, cancelled on mount, settling %s",
    async (_row, settle) => {
      const probe = mount();
      probe.connection.table.oncancel();
      await settle(probe);
      expect(probe.connection.table.status).toBe("stopped");
      expect(probe.connection.pager).toBeUndefined();
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );
  it("drops the answer of a cancelled page change with A1 on screen", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    probe.connection.table.oncancel();
    const D2 = [{ id: "x1", name: "Other" }];
    await probe.answer(1, A1({ draw: 2, data: D2 }));
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.connection.pager?.offset).toBe(0);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-36")
describe("CONN-36", () => {
  const rows: [
    string,
    Partial<ConnectionParamsOptions>,
    (probe: Mounted) => Promise<void> | void,
    // the signal of request 1: none sent when the sort is refused
    { status: string; errors: number; aborted: boolean | undefined },
  ][] = [
    // the options, what runs before the cancel, and the state that stays
    [
      "A1 on screen",
      {},
      (probe) => probe.answer(0, A1()),
      { status: "ready", errors: 0, aborted: false },
    ],
    [
      "request 1 rejected",
      {},
      (probe) => probe.fail(0, new Error("x")),
      { status: "failed", errors: 1, aborted: false },
    ],
    [
      "mount, cancelled",
      {},
      ({ connection }) => connection.table.oncancel(),
      { status: "stopped", errors: 0, aborted: true },
    ],
    [
      "A1 on screen, pager.onpage(10), cancelled",
      {},
      async (probe) => {
        await probe.answer(0, A1());
        probe.connection.pager?.onpage(10);
        probe.connection.table.oncancel();
      },
      { status: "ready", errors: 0, aborted: false },
    ],
    [
      "mount with a sort no entry serves",
      { columns: MNoCode, query: { sort: [codeAsc], limit: 10 } },
      () => {},
      { status: "failed", errors: 1, aborted: undefined },
    ],
  ];
  it.each(rows)(
    "changes nothing and sends nothing after %s",
    async (_row, options, before, stays) => {
      const probe = mount(options);
      await before(probe);
      const sent = probe.send.mock.calls.length;
      probe.connection.table.oncancel();
      await tick();
      expect(probe.connection.table).toMatchObject({
        status: stays.status,
        busy: false,
      });
      expect(probe.onerror).toHaveBeenCalledTimes(stays.errors);
      expect(probe.send).toHaveBeenCalledTimes(sent);
      expect(signalOf(probe, 0)?.aborted).toBe(stays.aborted);
      // The rows and the page stay as they were: A1's on its page, none before an answer
      if (stays.status === "ready") expect(probe.connection.table.rows).toBe(D);
      else expect(probe.connection.table.rows).toEqual([]);
      expect(probe.connection.pager?.offset).toBe(
        stays.status === "ready" ? 0 : undefined,
      );
    },
  );
});

// @spec("CONN-57")
describe("CONN-57", () => {
  // A fresh Q0 per test: the rows edit its lists in place, and the shared Q0 of the harness must stay as it is
  const q0 = (): { sort: DataTableSortEntry[]; limit: number } => ({
    sort: [{ id: "name", direction: "asc" }],
    limit: 10,
  });
  // A sort entry or filter state edited in place, as an application's own object allows
  const edit = (target: object, change: object): void => {
    Object.assign(target, change);
  };
  // The probe with A1 settled; each later request is answered with the draw it carries (a draw that is not the one sent
  // is refused, CONN-18), so the helper stays ready and no error is reported
  const settled = async (options: Partial<ConnectionParamsOptions>) => {
    const probe = mount(options);
    await probe.answer(0, A1());
    return probe;
  };
  // The request of the latest call of `send`
  const requestAfter = (probe: Awaited<ReturnType<typeof settled>>) => {
    const n = probe.send.mock.calls.length;
    expect(probe.onerror).not.toHaveBeenCalled();
    return probe.send.mock.calls[n - 1]?.[0]?.request;
  };
  // The request `pager.onpage(10)` sends next
  const nextPage = (probe: Awaited<ReturnType<typeof settled>>) => {
    const before = probe.send.mock.calls.length;
    probe.connection.pager?.onpage(10);
    expect(probe.send).toHaveBeenCalledTimes(before + 1);
    return requestAfter(probe);
  };
  it("keeps the sort list of options.query: a push into it changes neither the request nor query.sort", async () => {
    const options = q0();
    const probe = await settled({ query: options });
    options.sort.push(codeDesc);
    const request = nextPage(probe);
    expect(request?.get("order[0][column]")).toBe("0");
    expect(request?.get("order[0][dir]")).toBe("asc");
    expect(request?.has("order[1][column]")).toBe(false);
    expect(probe.connection.query.sort).toEqual([nameAsc]);
  });
  it("keeps the sort entry of options.query: a changed direction changes not the request", async () => {
    const options = q0();
    const probe = await settled({ query: options });
    edit(options.sort[0], { direction: "desc" });
    expect(nextPage(probe)?.get("order[0][dir]")).toBe("asc");
  });
  it("keeps the filters of a written query: a pushed value and an added filter change not the request", async () => {
    const probe = await settled({ query: q0() });
    const selected = ["active"];
    const filters: Record<string, DataTableFilterState> = {
      status: { kind: "categorical", selected },
    };
    probe.connection.query = { filters, limit: 10 };
    await probe.answer(1, A1({ draw: 2 }));
    selected.push("inactive");
    filters.name = text("x");
    const request = nextPage(probe);
    expect(request?.get("columns[2][search][value]")).toBe("^(active)$");
    expect(request?.get("columns[0][search][value]")).toBe("");
    expect(probe.connection.query.filters).toEqual({
      status: { kind: "categorical", selected: ["active"] },
    });
  });
  it("keeps the list table.onsort receives: a push into it changes not the request", async () => {
    const probe = await settled({ query: q0() });
    const list: DataTableSortEntry[] = [{ ...codeDesc }];
    probe.connection.table.onsort(list);
    await probe.answer(1, A1({ draw: 2 }));
    list.push({ id: "name", direction: "asc" });
    const request = nextPage(probe);
    expect(request?.get("order[0][column]")).toBe("1");
    expect(request?.has("order[1][column]")).toBe(false);
  });
  it("keeps the record table.onfilters receives: an edit of a filter changes not the request", async () => {
    const probe = await settled({ query: q0() });
    const filters = { name: text("a") };
    probe.connection.table.onfilters(filters);
    await probe.answer(1, A1({ draw: 2 }));
    filters.name.text = "b";
    expect(nextPage(probe)?.get("columns[0][search][value]")).toBe("a");
  });
  it("restores the initial sort on table.onreset after the initial list's entry is edited", async () => {
    const options = q0();
    const probe = await settled({ query: options });
    probe.connection.table.onsort([codeDesc]);
    await probe.answer(1, A1({ draw: 2 }));
    edit(options.sort[0], { direction: "desc" });
    probe.connection.table.onreset();
    const request = requestAfter(probe);
    expect(probe.send).toHaveBeenCalledTimes(3);
    expect(request?.get("order[0][column]")).toBe("0");
    expect(request?.get("order[0][dir]")).toBe("asc");
  });
  it("restores the initial sort on table.onreset after the sort a reset showed is edited", async () => {
    const probe = await settled({ query: q0() });
    probe.connection.table.onsort([codeDesc]);
    await probe.answer(1, A1({ draw: 2 }));
    // The reset shows the initial sort again, now the sort the reset rule gave
    probe.connection.table.onreset();
    await probe.answer(2, A1({ draw: 3 }));
    edit(probe.connection.table.sort[0], { direction: "desc" });
    probe.connection.table.onsort([codeDesc]);
    await probe.answer(3, A1({ draw: 4 }));
    probe.connection.table.onreset();
    const request = requestAfter(probe);
    expect(probe.send).toHaveBeenCalledTimes(5);
    expect(request?.get("order[0][column]")).toBe("0");
    expect(request?.get("order[0][dir]")).toBe("asc");
  });
  // The sort shown at creation edited in place in the script, before any answer; a real change, then the reset
  it("restores the initial sort on table.onreset after the sort shown at creation is edited", async () => {
    const probe = mount({ query: q0() }, undefined, {
      inScript: (connection) =>
        edit(connection.table.sort[0], { direction: "desc" }),
    });
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onreset();
    const request = requestAfter(probe);
    expect(request?.get("order[0][column]")).toBe("0");
    expect(request?.get("order[0][dir]")).toBe("asc");
  });
  it("reads an entry's and a filter state's inherited fields, as the type checks read them", async () => {
    const probe = await settled({ query: q0() });
    // A class whose fields are accessors on its prototype, as Svelte 5 compiles `$state` fields
    class Entry {
      get id(): string {
        return "code";
      }
      get direction(): "desc" {
        return "desc";
      }
    }
    probe.connection.table.onsort([new Entry()]);
    const sorted = requestAfter(probe);
    expect(sorted?.get("order[0][column]")).toBe("1");
    expect(sorted?.get("order[0][dir]")).toBe("desc");
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onfilters({
      name: Object.create(text("a")) as DataTableFilterState,
    });
    expect(requestAfter(probe)?.get("columns[0][search][value]")).toBe("a");
  });
});

// @spec("CONN-59")
describe("CONN-59", () => {
  it("keeps the name Error on an A1 with error 'x'", async () => {
    const probe = mount();
    await probe.answer(0, A1({ error: "x" }));
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).name).toBe("Error");
  });
  it("keeps the name TypeError on a send that rejects with a TypeError", async () => {
    const probe = mount();
    await probe.fail(0, new TypeError("offline"));
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).name).toBe("TypeError");
  });
});
