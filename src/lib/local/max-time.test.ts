// @vitest-environment node
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import {
  createLocalQuery,
  isQueryRefusal,
  type LocalColumns,
} from "./query.ts";
import type { DataTableQuery } from "../types.ts";

// The clock only the test moves. It does not start at 0, so a reading taken for a duration shows
let now = 0;
beforeEach(() => {
  now = 1_000_000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Row {
  readonly n: number;
  readonly amber: string;
  readonly cobalt: string;
}
const COUNT = 200;
// In no order; every text is marked "secret", so a message that holds one shows
const ROWS: readonly Row[] = Array.from({ length: COUNT }, (_, at) => {
  const n = (at * 73) % COUNT;
  const tail = String(1000 + n);
  return { n, amber: `amber-secret-${tail}`, cobalt: `cobalt-secret-${tail}` };
});
const LOWEST = [0, 1, 2];
const asc = (id: string) => ({ id, direction: "asc" as const });
const text = (id: string, t: string) => ({
  [id]: { kind: "text" as const, text: t },
});
const selection = (id: string, selected: string[]) => ({
  [id]: { kind: "categorical" as const, selected },
});

/** A column function: each call moves the clock by `step`, the first one by `jump` too. */
function slow(column: "amber" | "cobalt", step = 0) {
  const clock = { step, jump: 0, calls: 0 };
  const read = ({ row }: { readonly row: Row }): string => {
    clock.calls++;
    now += clock.step + clock.jump;
    clock.jump = 0;
    return row[column];
  };
  return { clock, read };
}

const make = (
  columns: LocalColumns<Row>,
  maxTime = 500,
  rows: readonly Row[] = ROWS,
) => createLocalQuery({ rows, columns, locale: "en", maxTime });

function stopped(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  return expect.unreachable("the query was answered, not stopped");
}

function expectStop(error: Error, column: string, limit = /500/): void {
  expect(error).toBeInstanceOf(Error);
  expect(isQueryRefusal(error)).toBe(false);
  for (const part of [column, "sortValue", "filterValue", "maxTime"])
    expect(error.message).toContain(part);
  expect(error.message).toMatch(limit);
  expect(error.message).not.toContain("secret");
}

// 10 ms a call: the 51st passes 500 ms, and the stop may come some calls late
const SOON = 70;

describe("a query that passes maxTime is stopped, naming the column", () => {
  it.each([
    ["a sort reading sortValue", "sortValue", { sort: [asc("cobalt")] }],
    ["a sort reading value", "value", { sort: [asc("cobalt")] }],
    [
      "a text filter reading filterValue",
      "filterValue",
      { filters: text("cobalt", "secret") },
    ],
    [
      "a text filter reading value",
      "value",
      { filters: text("cobalt", "secret") },
    ],
    [
      "a filter by selected values reading filterValue",
      "filterValue",
      { filters: selection("cobalt", ["cobalt-secret-1001"]) },
    ],
    [
      "a filter by selected values reading value",
      "value",
      { filters: selection("cobalt", ["cobalt-secret-1001"]) },
    ],
  ])("%s", (_name, field, asked) => {
    const { clock, read } = slow("cobalt", 10);
    const query = make({ amber: {}, cobalt: { [field]: read } });
    expectStop(
      stopped(() => query({ limit: 3, ...asked })),
      "cobalt",
    );
    expect(clock.calls).toBeLessThanOrEqual(SOON);
  });

  // The three weigh differently: a short text, one of a single piece, one compared piece by piece
  it.each([
    ["short texts", 0],
    ["texts of 900 characters", 880],
    ["texts of 5,000 characters", 4_980],
  ])("a sort comparing %s, at the second of two columns", (_name, more) => {
    const compare = Object.getOwnPropertyDescriptor(
      Intl.Collator.prototype,
      "compare",
    )!;
    let step = 10;
    let compared = 0;
    Object.defineProperty(Intl.Collator.prototype, "compare", {
      configurable: true,
      get(this: Intl.Collator) {
        const real = compare.get!.call(this) as Intl.Collator["compare"];
        return (a: string, b: string) => {
          compared++;
          now += step;
          return real(a, b);
        };
      },
    });
    onTestFinished(() => {
      Object.defineProperty(Intl.Collator.prototype, "compare", compare);
    });
    // amber holds numbers, which no collator compares
    const query = make(
      { amber: { value: ({ row }) => row.n }, cobalt: {} },
      500,
      ROWS.map((row) => ({ ...row, cobalt: row.cobalt + "-".repeat(more) })),
    );
    const asked = { limit: 3, sort: [asc("cobalt"), asc("amber")].reverse() };
    expectStop(
      stopped(() => query(asked)),
      "cobalt",
    );
    expect(compared).toBeLessThanOrEqual(SOON);
    step = 0;
    expect(query(asked).rows.map(({ n }) => n)).toEqual(LOWEST);
  });

  it.each([
    ["the first", "amber", "cobalt"],
    ["the second", "cobalt", "amber"],
  ] as const)(
    "a search, where %s column's function takes the time",
    (_which, taking, other) => {
      const { clock, read } = slow(taking, 10);
      const query = make({
        amber: {},
        cobalt: {},
        [taking]: { filterValue: read },
        [other]: {},
      });
      expectStop(
        stopped(() => query({ limit: 3, search: "secret" })),
        taking,
      );
      expect(clock.calls).toBeLessThanOrEqual(SOON);
    },
  );

  it("a search, at a column that only tableColumns names", () => {
    const { clock, read } = slow("cobalt", 10);
    const query = createLocalQuery({
      rows: ROWS,
      columns: { amber: {} },
      tableColumns: [{ id: "cobalt", value: read }],
      locale: "en",
      maxTime: 500,
    });
    expectStop(
      stopped(() => query({ limit: 3, search: "secret" })),
      "cobalt",
    );
    expect(clock.calls).toBeLessThanOrEqual(SOON);
  });

  // The clock moves only while the word is looked for in cobalt's texts: no function of the map takes time
  it.each([
    ["a search", { search: "zebra" }],
    [
      "the second of two text filters",
      { filters: { ...text("amber", "amber"), ...text("cobalt", "zebra") } },
    ],
  ])("%s testing rows", (_name, asked) => {
    const builtIn = Object.getOwnPropertyDescriptor(RegExp.prototype, "test")!;
    const real = builtIn.value as (this: RegExp, tested: string) => boolean;
    let matched = 0;
    RegExp.prototype.test = function (this: RegExp, tested: string) {
      if (this.source === "zebra" && real.call(/^cobalt/, tested)) {
        matched++;
        now += 10;
      }
      return real.call(this, tested);
    };
    onTestFinished(() => {
      RegExp.prototype.test = real;
    });
    const query = make({ amber: {}, cobalt: {} });
    expectStop(
      stopped(() => query({ limit: 3, ...asked })),
      "cobalt",
    );
    expect(matched).toBeLessThanOrEqual(SOON);
  });

  it("a filter by selected values, stopped once every text is read", () => {
    const { clock, read } = slow("cobalt");
    const last = (cell: { readonly row: Row }): string => {
      if (clock.calls === COUNT - 1) clock.jump = 501;
      return read(cell);
    };
    const query = make({ amber: {}, cobalt: { filterValue: last } });
    const filters = selection("cobalt", ["cobalt-secret-1001"]);
    expectStop(
      stopped(() => query({ limit: 3, filters })),
      "cobalt",
    );
    expect(clock.calls).toBe(COUNT);
  });

  // The clock moves only while a text that starts as the selected one does is put in capitals to be compared
  it("a filter by selected values comparing texts", () => {
    const real = Object.getOwnPropertyDescriptor(
      String.prototype,
      "toUpperCase",
    )!.value as (this: string) => string;
    let compared = 0;
    String.prototype.toUpperCase = function (this: string) {
      if (this.startsWith("cobalt-secret-1")) {
        compared++;
        now += 10;
      }
      return real.call(this);
    };
    onTestFinished(() => {
      String.prototype.toUpperCase = real;
    });
    const query = make({ amber: {}, cobalt: {} });
    const filters = selection("cobalt", ["cobalt-secret-1001"]);
    expectStop(
      stopped(() => query({ limit: 3, filters })),
      "cobalt",
    );
    expect(compared).toBeLessThanOrEqual(SOON);
  });

  it("but a search of no column, which takes no time, is answered", () => {
    const { clock, read } = slow("amber");
    // Numbers, which are sorted without a look at the clock, so only the search could stop the query
    const last = (cell: { readonly row: Row }): number => {
      if (clock.calls === COUNT - 1) clock.jump = 501;
      return read(cell).length;
    };
    const query = make({
      amber: { sortValue: last, searchable: false },
      cobalt: { searchable: false },
    });
    const asked = { limit: 3, search: "secret", sort: [asc("amber")] };
    expect(query(asked).total).toBe(0);
  });

  it("counts the time of the whole query, not of each column", () => {
    // 400 ms each
    const query = make({
      amber: { sortValue: slow("amber", 2).read },
      cobalt: { filterValue: slow("cobalt", 2).read },
    });
    const error = stopped(() =>
      query({
        limit: 3,
        sort: [asc("amber")],
        filters: text("cobalt", "secret"),
      }),
    );
    expect(error.message).toContain("maxTime");
  });
});

describe("after a stopped query", () => {
  it.each([
    ["a sort", "sortValue", { sort: [asc("cobalt")] }],
    ["a text filter", "filterValue", { filters: text("cobalt", "secret") }],
    [
      "a filter by selected values",
      "filterValue",
      {
        filters: selection(
          "cobalt",
          LOWEST.map((n) => `cobalt-secret-${1000 + n}`),
        ),
      },
    ],
    ["a search", "filterValue", { search: "secret" }],
  ])(
    "%s on the same column is answered, with an allowance of its own",
    (_name, field, asked) => {
      const { clock, read } = slow("cobalt", 10);
      const columns = { amber: {}, cobalt: { [field]: read } };
      const query = make(columns);
      stopped(() => query({ limit: 3, ...asked }));
      clock.step = 0;
      clock.jump = 450;
      const unhurried = createLocalQuery({
        rows: ROWS,
        columns: { amber: {}, cobalt: {} },
        locale: "en",
      });
      expect(query({ limit: 3, ...asked })).toEqual(
        unhurried({ limit: 3, ...asked }),
      );
    },
  );
});

describe("the limit", () => {
  const numbered = (count: number): Row[] =>
    Array.from({ length: count }, (_, n) => ({ n, amber: "", cobalt: "" }));
  // A sort that takes `spent` milliseconds, all of them at its first row
  const sorting = (
    spent: number,
    option: { maxTime?: number | undefined },
    count = COUNT,
  ) => {
    const query = createLocalQuery({
      rows: numbered(count),
      columns: {
        amber: {
          sortValue: ({ row }) => {
            if (row.n === 0) now += spent;
            return row.n;
          },
        },
      },
      locale: "en",
      ...option,
    });
    const asked: DataTableQuery = { limit: 3, sort: [asc("amber")] };
    return () => query(asked).rows.map(({ n }) => n);
  };

  it.each([499, 500])("answers a query that took %i of 500 ms", (spent) => {
    expect(sorting(spent, { maxTime: 500 })()).toEqual(LOWEST);
  });

  it.each([
    ["left out", 200, {}],
    ["given as undefined", 200, { maxTime: undefined }],
    ["left out", 100_000, {}],
  ])(
    "on a server, %s, with %i rows is 10,000 ms and 0.1 ms a row",
    (_given, count, option) => {
      expect(typeof window).toBe("undefined");
      const limit = 10_000 + count / 10;
      expect(sorting(limit - 1, option, count)()).toEqual(LOWEST);
      expectStop(
        stopped(sorting(limit + 1, option, count)),
        "amber",
        new RegExp(String(limit).replace(/(?=\d{3}$)/, ",?")),
      );
    },
  );

  it.each([
    ["left out", {}],
    ["given as undefined", { maxTime: undefined }],
  ])("is none where there is a window, %s", (_given, option) => {
    vi.stubGlobal("window", {});
    expect(sorting(1e12, option)()).toEqual(LOWEST);
  });

  it.each([
    ["on a server", false],
    ["where there is a window", true],
  ])("stops a query that took 501 of 500 ms, %s", (_where, window) => {
    if (window) vi.stubGlobal("window", {});
    const error = stopped(sorting(501, { maxTime: 500 }));
    expect(error.message).toContain("amber");
    expectStop(error, "amber");
  });

  // Reading the clock for each row and column was half the time of a search in Chromium, for a limit that never ends it
  it.each([
    ["in a browser by default", true, undefined],
    ["on a server given Infinity", false, Infinity],
  ])(
    "costs next to nothing where there is none: one look at the clock a query, %s",
    (_where, window, maxTime) => {
      if (window) vi.stubGlobal("window", {});
      const clock = vi.spyOn(performance, "now");
      const answer = createLocalQuery({
        rows: ROWS,
        columns: { amber: {}, cobalt: {} },
        locale: "en",
        maxTime,
      });
      const { total } = answer({
        offset: 0,
        limit: 10,
        sort: [asc("amber")],
        search: "secret",
        filters: {
          ...text("amber", "amber"),
          ...selection("cobalt", [ROWS[0].cobalt]),
        },
      });
      expect(total).toBe(1);
      expect(clock).toHaveBeenCalledOnce();
    },
  );

  it("is switched off on a server by Infinity", () => {
    expect(sorting(1e12, { maxTime: Infinity })()).toEqual(LOWEST);
  });

  it.each([0, -1, -Infinity, NaN, "5", null])(
    "is refused at creation as %o, naming maxTime",
    (maxTime) => {
      expect(() =>
        createLocalQuery({
          rows: ROWS,
          columns: {},
          locale: "en",
          maxTime: maxTime as never,
        }),
      ).toThrow(/maxTime/);
    },
  );

  it("may be any number above 0", () => {
    expect(sorting(0, { maxTime: 0.5 })()).toEqual(LOWEST);
  });
});

it("the guide's lower limit, 2,000 ms, leaves ordinary rows alone: 10,000 of 20 columns", () => {
  vi.restoreAllMocks();
  const ids = Array.from({ length: 20 }, (_, c) => `c${c}`);
  const query = createLocalQuery({
    rows: Array.from({ length: 10_000 }, (_, n) =>
      Object.fromEntries(ids.map((id) => [id, `Item ${(n * 7919) % 10_000}`])),
    ),
    columns: Object.fromEntries(ids.map((id) => [id, {}])),
    locale: "en",
    maxTime: 2_000,
  });
  const sort = [asc("c0"), asc("c1")];
  expect(query({ limit: 1, search: "item 9999", sort }).total).toBe(1);
});
