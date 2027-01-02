import { fireEvent, render, screen } from "@testing-library/svelte";
import { hydrate, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import Probe from "../../../test/LocalSourceProbe.svelte";
import FetchProbe from "../../../test/LocalFetchProbe.svelte";
import type {
  ProbeHandoff,
  ProbeOptions as Options,
  ProbeRow as Row,
} from "../../../test/local-probe.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import { plant, serverBody } from "../../../test/server-html.ts";
import { flag } from "../../../test/flag.svelte.ts";
import { unit } from "../../../test/unit-flag.svelte.ts";
import type { DataTableQuery, DataTableSortEntry } from "../types.ts";
import { isQueryRefusal } from "./query.ts";

// The examples: R, the map and the locale 'en' are the probe's
const R = (n = 25): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));
const errors = useConsoleErrors({ faultsOnly: true });

function mount(options: Options = {}, initial: Row[] = R(), deep = false) {
  const onerror = vi.fn<(error: unknown) => void>();
  const view = render(Probe, {
    initial,
    deep,
    options: { query: { limit: 10 }, onerror, ...options },
  });
  return { ...view, onerror, probe: view.component as unknown as ProbeHandoff };
}

// What the page shows: the ids of the rows, the pager's line, the live count
const range = (from: number, to: number): string[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => {
    return `r${from + (to < from ? -i : i)}`;
  });
const ids = (root: ParentNode = document.body): string[] =>
  [...root.querySelectorAll("tbody tr")]
    .map((tr) => tr.querySelector("td")?.textContent ?? "")
    .filter((text) => /^r\d+$/.test(text));
const line = (root: ParentNode = document.body): string =>
  [...root.querySelectorAll("nav span")]
    .map((span) => span.textContent.trim())
    .filter((text) => text.startsWith("Showing"))
    .join("");
// The live count's text, null while empty; a missing region throws, so an empty reading is never vacuous
const live = (): string | null => {
  const region = document.querySelector("[aria-live=polite]");
  if (!region) throw new Error("no live region");
  return region.textContent || null;
};
// The precondition of a test that drives the pager: the first page is there, so a missing control is not the red
const firstPage = (): void => {
  expect(line()).toMatch(/^Showing 1 to /);
};
const FAILED = "The data could not be loaded.";

// The intents, driven through the table's and the pager's own controls
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const sortBy = (label: string) => click(label);
const page = (n: number) => click(`Page ${n}`);
const size = (n: number) =>
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: String(n) },
  });
const search = (text: string) =>
  fireEvent.input(screen.getByRole("searchbox"), { target: { value: text } });
// The filter dialog is a popover that the simulated DOM never opens: open it as the browser's toggle does
async function filterId(text: string) {
  document
    .querySelector("[popover]")
    ?.dispatchEvent(
      Object.assign(new Event("beforetoggle"), { newState: "open" }),
    );
  await tick();
  await fireEvent.input(
    document.querySelector('[popover] input[type="search"]') as Element,
    { target: { value: text } },
  );
}

// @spec("LOCAL-33")
describe("LOCAL-33", () => {
  const rows: [
    string,
    DataTableQuery,
    (() => Promise<unknown>) | null,
    string[],
    string,
    string,
  ][] = [
    [
      "R, limit 10",
      { limit: 10 },
      null,
      range(0, 9),
      "Showing 1 to 10 of 25 rows",
      "",
    ],
    [
      "limit 10, offset undefined, then size 25",
      { limit: 10, offset: undefined },
      () => size(25),
      range(0, 24),
      "Showing 1 to 25 of 25 rows",
      "",
    ],
    [
      "sort id desc, search r1, limit 5",
      { sort: [{ id: "id", direction: "desc" }], search: "r1", limit: 5 },
      null,
      range(19, 15),
      "Showing 1 to 5 of 11 rows (filtered from 25 total rows)",
      "r1",
    ],
  ];
  it.each(rows)(
    "gives the first page of %s",
    async (_row, query, act, shown, info, searched) => {
      const { probe } = mount({ query });
      firstPage();
      await act?.();
      expect(ids()).toEqual(shown);
      expect(line()).toBe(info);
      expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe(
        searched,
      );
      const { table } = probe.source();
      expect(table.status).toBe("ready");
      expect(table.busy).toBe(false);
      expect(table.searchDelay).toBe(0);
      expect(table).not.toHaveProperty("oncancel");
      expect(table).not.toHaveProperty("onretry");
    },
  );
  it("shows the first row as the given object, the live count and no Cancel or Try again", () => {
    const list = R();
    const { probe } = mount({}, list);
    const { table } = probe.source();
    expect(table.rows[0]).toBe(list[0]);
    expect([table.sort, table.filters, table.search]).toEqual([[], {}, ""]);
    expect(live()).toBe("Showing 1 to 10 of 25 rows");
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

// @spec("LOCAL-34")
describe("LOCAL-34", () => {
  const rows: [string, DataTableQuery, boolean][] = [
    ["a first page", { limit: 10 }, true],
    [
      "a failed query",
      { sort: [{ id: "obj", direction: "asc" }], limit: 10 },
      false,
    ],
  ];
  it.each(rows)(
    "keeps the server render of %s through hydration",
    async (_row, query, answered) => {
      const body = await serverBody("LocalSourceProbe.svelte", {
        initial: R(),
        options: { query },
      });
      // The server render has no onerror here, so a refused query goes to the console
      expect(errors()).toEqual(answered ? [] : [expect.any(Error)]);
      const target = document.body.appendChild(document.createElement("div"));
      onTestFinished(() => target.remove());
      plant(target, body);
      const shown = (): unknown =>
        answered
          ? [ids(target), line(target)]
          : [
              target.textContent.includes(FAILED),
              target.querySelector("nav"),
              target.textContent.includes("Try again"),
            ];
      const expected = answered
        ? [range(0, 9), "Showing 1 to 10 of 25 rows"]
        : [true, null, false];
      expect(shown()).toEqual(expected);
      const node = (): Element | null =>
        target.querySelector(answered ? "tbody tr" : '[role="alert"]');
      const kept = node();
      const onerror = vi.fn();
      const app = hydrate(Probe, {
        target,
        props: { initial: R(), options: { query, onerror } },
      });
      onTestFinished(() => unmount(app));
      await tick();
      expect(shown()).toEqual(expected);
      expect(onerror).toHaveBeenCalledTimes(answered ? 0 : 1);
      expect(node()).toBe(kept);
    },
  );
});

// @spec("LOCAL-35")
describe("LOCAL-35", () => {
  const steps: [string, () => Promise<unknown>, string[], string][] = [
    ["page 3", () => page(3), range(20, 24), "Showing 21 to 25 of 25 rows"],
    [
      "sort id descending",
      async () => {
        await sortBy("Id");
        await sortBy("Id");
      },
      range(24, 15),
      "Showing 1 to 10 of 25 rows",
    ],
    ["page 2", () => page(2), range(14, 5), "Showing 11 to 20 of 25 rows"],
    ["size 25", () => size(25), range(24, 0), "Showing 1 to 25 of 25 rows"],
    [
      "text filter id r1",
      () => filterId("r1"),
      range(19, 1).filter((id) => id.includes("1")),
      "Showing 1 to 11 of 11 rows (filtered from 25 total rows)",
    ],
    [
      "clear all filters",
      () => click("Clear column filters"),
      range(24, 0),
      "Showing 1 to 25 of 25 rows",
    ],
    [
      "text filter id r1",
      () => filterId("r1"),
      range(19, 1).filter((id) => id.includes("1")),
      "Showing 1 to 11 of 11 rows (filtered from 25 total rows)",
    ],
    [
      "search r19",
      () => search("r19"),
      ["r19"],
      "Showing 1 to 1 of 1 row (filtered from 25 total rows)",
    ],
    [
      "clear the filter",
      () => click(/^Clear filter /),
      ["r19"],
      "Showing 1 to 1 of 1 row (filtered from 25 total rows)",
    ],
    [
      "reset",
      () => click("Reset table"),
      range(0, 24),
      "Showing 1 to 25 of 25 rows",
    ],
  ];
  it("changes the held query by each intent and shows its answer at once", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mount();
    firstPage();
    for (const [intent, act, shown, info] of steps) {
      // The sort before it is spoken after A11Y-05's settle delay
      if (intent === "page 2") await vi.advanceTimersByTimeAsync(400);
      if (intent === "page 2")
        expect(live()).toBe("Showing 1 to 10 of 25 rows");
      await act();
      if (intent === "page 2") {
        expect(live()).toBeNull();
        await vi.advanceTimersByTimeAsync(399);
        expect(live()).toBeNull();
        await vi.advanceTimersByTimeAsync(1);
        expect(live()).toBe(info);
      }
      expect({ intent, ids: ids(), line: line() }).toEqual({
        intent,
        ids: shown,
        line: info,
      });
    }
  });
  it.each([
    ["search r1", () => search("r1")],
    ["text filter id r1", () => filterId("r1")],
  ])(
    "empties the live count after a %s that still fills the page and states it again 400 ms later",
    async (_intent, act) => {
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      mount();
      expect(live()).toBe("Showing 1 to 10 of 25 rows");
      await act();
      expect(ids()).toEqual(["r1", ...range(10, 18)]);
      expect(line()).toBe(
        "Showing 1 to 10 of 11 rows (filtered from 25 total rows)",
      );
      expect(live()).toBeNull();
      await vi.advanceTimersByTimeAsync(399);
      expect(live()).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(live()).toBe(
        "Showing 1 to 10 of 11 rows (filtered from 25 total rows)",
      );
    },
  );
  // The steps above clear Id's filter while the search alone already narrows to one row: here the clear shows
  it("shows every row again on a badge press that clears the only filter", async () => {
    mount();
    await filterId("r1");
    expect(line()).toBe(
      "Showing 1 to 10 of 11 rows (filtered from 25 total rows)",
    );
    await click(/^Clear filter /);
    expect(ids()).toEqual(range(0, 9));
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
  });
  it("resets to the initial sort, read once at creation", async () => {
    const query = { sort: [{ id: "id", direction: "desc" }], limit: 10 };
    mount({ query: query as DataTableQuery });
    await filterId("r1");
    query.sort = [];
    await click("Reset table");
    expect(ids()).toEqual(range(24, 15));
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
  });
});

// @spec("LOCAL-35")
describe("LOCAL-35, a sort or filters given as null or undefined", () => {
  // As the connection helper's (CONN-16, CONN-29): only plain JavaScript passes them
  it.each([
    ["onsort", null],
    ["onsort", undefined],
    ["onfilters", null],
    ["onfilters", undefined],
  ] as const)(
    "table.%s(%s) clears it and shows the first page",
    async (name, value) => {
      const { probe, onerror } = mount({
        query: {
          sort: [{ id: "id", direction: "desc" }],
          filters: { id: { kind: "text", text: "r1" } },
          offset: 5,
          limit: 5,
        },
      });
      const table = probe.source().table as unknown as Record<
        string,
        (value: unknown) => void
      >;
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      onTestFinished(() => warn.mockRestore());
      table[name](value);
      await tick();
      expect(warn.mock.calls).toEqual(
        name === "onfilters" && value === null
          ? [[expect.stringMatching(/onfilters.*null.*cleared.*\{\}/)]]
          : [],
      );
      const query = probe.source().query;
      expect(onerror).not.toHaveBeenCalled();
      expect(query.offset).toBe(0);
      if (name === "onsort") {
        expect(query.sort).toEqual([]);
        expect(ids()).toEqual(["r1", ...range(10, 13)]);
      } else {
        expect(query.filters).toEqual({});
        expect(ids()).toEqual(range(24, 20));
      }
    },
  );
});

// @spec("LOCAL-36")
describe("LOCAL-36", () => {
  const rows: [string, (probe: ProbeHandoff) => unknown, string][] = [
    // A page or size the pager's numbers do not allow, which plain JavaScript or a caller's arithmetic can pass
    ...(
      [
        ["page", -1, "offset"],
        ["page", 1.5, "offset"],
        ["page", undefined, "offset"],
        ["page", null, "offset"],
        ["size", 0, "limit"],
        ["size", Number.NaN, "limit"],
        ["size", undefined, "limit"],
      ] as const
    ).map(
      ([kind, value, named]): [
        string,
        (probe: ProbeHandoff) => unknown,
        string,
      ] => [
        `pager.on${kind}(${String(value)})`,
        (probe) => {
          const pager = probe.source().pager as unknown as Record<
            string,
            (value: unknown) => void
          >;
          pager[`on${kind}`](value);
        },
        named,
      ],
    ),
  ];
  it.each(rows)(
    "calls onerror once and changes nothing on %s",
    async (_row, intent, named) => {
      const { probe, onerror } = mount();
      firstPage();
      await page(2);
      await intent(probe);
      await tick();
      expect(onerror).toHaveBeenCalledTimes(1);
      expect(onerror.mock.calls[0]?.[0]).toBeInstanceOf(Error);
      expect((onerror.mock.calls[0]?.[0] as Error).message).toContain(named);
      expect(ids()).toEqual(range(10, 19));
      expect(line()).toBe("Showing 11 to 20 of 25 rows");
      expect(probe.source().table.status).toBe("ready");
      expect(probe.source().table.sort).toEqual([]);
    },
  );

  // A request of its type that the rows cannot answer is held, and no row is shown for it (#1864)
  const words = Array.from({ length: 256 }, (_, i) => `w${i}`).join(" ");
  const refused: [
    string,
    NonNullable<Options["columns"]>[string],
    (probe: ProbeHandoff) => unknown,
    DataTableQuery,
  ][] = [
    [
      "a search a filterValue throws for",
      { filterValue: failsAlways },
      () => search("r1"),
      { limit: 10, search: "r1" },
    ],
    [
      "a text filter a value throws for",
      { value: failsAlways },
      () => filterId("r1"),
      { limit: 10, filters: { id: { kind: "text", text: "r1" } } },
    ],
    [
      "a sort a sortValue throws for",
      { sortValue: failsAlways },
      () => sortBy("Id"),
      { limit: 10, sort: [{ id: "id", direction: "asc" }] },
    ],
    [
      "a sort of values no sort orders",
      {},
      () => sortBy("Obj"),
      { limit: 10, sort: [{ id: "obj", direction: "asc" }] },
    ],
    [
      "a search of 256 words",
      {},
      (probe) => probe.source().table.onsearch(words),
      { limit: 10, search: words },
    ],
    [
      "a sort on an id the map lacks",
      {},
      (probe) =>
        probe.source().table.onsort([{ id: "nope", direction: "asc" }]),
      { limit: 10, sort: [{ id: "nope", direction: "asc" }] },
    ],
    [
      "a filter on an id the map lacks",
      {},
      (probe) =>
        probe.source().table.onfilters({ nope: { kind: "text", text: "x" } }),
      { limit: 10, filters: { nope: { kind: "text", text: "x" } } },
    ],
  ];
  it.each(refused)(
    "fails, holds the request and calls onerror once, after the status changed, on %s",
    async (_row, column, intent, asked) => {
      const { probe, onerror } = mount({
        columns: {
          id: column,
          obj: { value: () => () => 0, searchable: false },
        },
      });
      const heard: string[] = [];
      onerror.mockImplementation(() => {
        heard.push(probe.source().table.status);
      });
      await page(2);
      await intent(probe);
      await tick();
      const { table, pager, query } = probe.source();
      const held = { sort: [], filters: {}, search: "", offset: 0, ...asked };
      expect({
        heard,
        status: table.status,
        rows: table.rows,
        pager,
        pageInfo: table.pageInfo,
        query,
        sort: table.sort,
        filters: table.filters,
        search: table.search,
      }).toEqual({
        heard: ["failed"],
        status: "failed",
        rows: [],
        pager: undefined,
        pageInfo: undefined,
        query: held,
        sort: held.sort,
        filters: held.filters,
        search: held.search,
      });
      expect(onerror.mock.calls[0]?.[0]).toBeInstanceOf(Error);
      expect(ids()).toEqual([]);
      expect(screen.queryByRole("navigation")).toBeNull();
    },
  );
});

// A column function that throws for every row, which alone refuses a query (one bad row: unreadable-row.test.ts)
function failsAlways(): string {
  throw new Error("boom");
}
// One that reads only the rows marked so, as the next list of a test has them
function failsUnmarked({ row }: { row: Row }): string {
  if (!(row as { readable?: boolean }).readable) throw new Error("boom");
  return String(row.id);
}

describe("a search the rows cannot answer", () => {
  const columns: Options["columns"] = { id: { filterValue: failsUnmarked } };
  const alerts = (): string[] =>
    screen.queryAllByRole("alert").map((alert) => alert.textContent.trim());
  const field = (): string =>
    screen.getByRole<HTMLInputElement>("searchbox").value;

  it("says that the data could not be loaded, keeps the text, and brings the rows back when the field is cleared or the table is reset", async () => {
    const { onerror } = mount({
      columns,
      query: { sort: [{ id: "id", direction: "desc" }], limit: 10 },
    });
    const first = range(24, 15);
    expect(ids()).toEqual(first);

    await search("lung");
    await tick();
    expect(alerts()).toEqual([FAILED]);
    expect(ids()).toEqual([]);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(field()).toBe("lung");
    expect(onerror).toHaveBeenCalledTimes(1);

    await search("");
    await tick();
    expect(alerts()).toEqual([]);
    expect(ids()).toEqual(first);
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    expect(field()).toBe("");

    // Another sort before the search that fails, so the reset has the initial one to restore
    await sortBy("Id");
    await search("lung");
    await tick();
    expect(alerts()).toEqual([FAILED]);
    await click("Reset table");
    await tick();
    expect(alerts()).toEqual([]);
    expect(ids()).toEqual(first);
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    expect(field()).toBe("");
    expect(onerror).toHaveBeenCalledTimes(2);
  });

  it("is kept under the next change, and new rows that can answer it are shown", async () => {
    const { probe, onerror } = mount({ columns });
    await search("r1");
    await tick();
    // Each click builds on the held search: the sort ascending, then descending
    await sortBy("Id");
    await sortBy("Id");
    expect(probe.source().query).toMatchObject({
      search: "r1",
      sort: [{ id: "id", direction: "desc" }],
    });
    expect(probe.source().table.status).toBe("failed");
    expect(onerror).toHaveBeenCalledTimes(3);
    probe.setRows(
      R()
        .filter((row) => row.id !== "r3")
        .map((row) => ({ ...row, readable: true })),
    );
    await tick();
    expect(alerts()).toEqual([]);
    expect(ids()).toEqual(range(19, 10));
    expect(line()).toBe(
      "Showing 1 to 10 of 11 rows (filtered from 24 total rows)",
    );
    expect(field()).toBe("r1");
    expect(onerror).toHaveBeenCalledTimes(3);
  });
});

// @spec("LOCAL-57")
describe("LOCAL-57", () => {
  const num = (offset: number, limit: number, total: number) => ({
    offset,
    limit,
    total,
    unfilteredTotal: 25,
  });
  const steps: [string, (p: ProbeHandoff) => unknown, object][] = [
    ["creation", () => undefined, num(0, 10, 25)],
    ["page 3", () => page(3), num(20, 10, 25)],
    ["size 25", () => size(25), num(0, 25, 25)],
    [
      "sort id descending",
      async () => {
        await sortBy("Id");
        await sortBy("Id");
      },
      num(0, 25, 25),
    ],
    ["search r1", () => search("r1"), num(0, 25, 11)],
    ["text filter id r19", () => filterId("r19"), num(0, 25, 1)],
    [
      "query = { limit: 5, offset: 5 }",
      (p) => {
        p.source().query = { limit: 5, offset: 5 };
      },
      num(5, 5, 25),
    ],
  ];
  it("holds the pager's four numbers after each step, and undefined once rows throws", async () => {
    let throwing = false;
    const { probe } = mount({
      rows: (list) => {
        if (throwing) throw new Error("down");
        return list;
      },
    });
    for (const [step, act, numbers] of steps) {
      await act(probe);
      await tick();
      const { pageInfo } = probe.source().table;
      expect({ step, pageInfo }).toEqual({ step, pageInfo: numbers });
    }
    throwing = true;
    probe.touch();
    await tick();
    const { table, pager } = probe.source();
    expect([table.status, pager, table.pageInfo]).toEqual([
      "failed",
      undefined,
      undefined,
    ]);
  });
});

// @spec("LOCAL-37")
describe("LOCAL-37", () => {
  // No sort orders a function
  const unsortable = (): Row[] => R().map(() => ({ id: () => 0 }));
  const rows: [string, Options, (e: unknown) => void][] = [
    [
      "a locale that is no tag",
      { locale: "x-invalid-tag-!!" },
      (e) => expect(e).toBeInstanceOf(Error),
    ],
    [
      "the limit 0",
      { query: { limit: 0 } },
      (e) => expect(e).toBeInstanceOf(Error),
    ],
    [
      "a sort no order covers",
      { query: { sort: [{ id: "obj", direction: "asc" }], limit: 10 } },
      (e) => expect(e).toBeInstanceOf(Error),
    ],
    [
      "rows that throw a string",
      {
        rows: () => {
          const down: unknown = "down";
          throw down;
        },
      },
      (e) => expect(e).toBe("down"),
    ],
    [
      "rows that return text",
      { rows: () => "abc" as never },
      (e) => expect(e).toBeInstanceOf(Error),
    ],
    [
      "rows that set state",
      {
        rows: (list) => {
          flag.on = true;
          return list;
        },
      },
      (e) => expect(String(e)).toContain("state_unsafe_mutation"),
    ],
    [
      "a new list of unsortable ids",
      {
        rows: unsortable,
        query: { sort: [{ id: "id", direction: "asc" }], limit: 10 },
      },
      (e) => expect(e).toBeInstanceOf(Error),
    ],
  ];
  it.each(rows)(
    "shows the failed notice and calls onerror once, before creation ends, for %s",
    (_row, options, received) => {
      const { probe, onerror } = mount(options);
      expect(screen.queryAllByText(FAILED).length).toBeGreaterThan(0);
      expect(ids()).toEqual([]);
      expect(screen.queryByRole("navigation")).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(probe.source().pager).toBeUndefined();
      expect(probe.source().table.pageInfo).toBeUndefined();
      expect(probe.source().table.status).toBe("failed");
      expect(probe.source().table.rows).toEqual([]);
      expect(onerror).toHaveBeenCalledTimes(1);
      expect(probe.afterCreation()).toBe(1);
      received(onerror.mock.calls[0]?.[0]);
    },
  );
  it("writes the failure with one console.error without an onerror", () => {
    render(Probe, { initial: R(), options: { locale: "x-invalid-tag-!!" } });
    expect(errors()).toEqual([expect.any(Error)]);
  });
});

// @spec("LOCAL-38")
describe("LOCAL-38", () => {
  it("reads no row when rows returns the list of creation again", async () => {
    let reads = 0;
    const all = R().map((row) => ({
      get id() {
        reads += 1;
        return row.id;
      },
    }));
    const rows = vi.fn((l: readonly Row[]) => l);
    const { probe } = mount(
      { query: { sort: [{ id: "id", direction: "desc" }], limit: 10 }, rows },
      all,
    );
    const created = reads;
    expect(created).toBeGreaterThan(0);
    // `rows` runs again and returns the list it returned at creation
    probe.touch();
    await tick();
    expect(rows).toHaveBeenCalledTimes(2);
    expect(reads).toBe(created);
  });
  it("answers a new list with the held query and reads no row for the same list", async () => {
    let reads = 0;
    class Counted {
      readonly name: string;
      constructor(name: string) {
        this.name = name;
      }
      get id(): string {
        reads += 1;
        return this.name;
      }
    }
    const all = R().map((row) => new Counted(row.id as string));
    const query: DataTableQuery = {
      sort: [{ id: "id", direction: "desc" }],
      filters: { id: { kind: "text", text: "r1" } },
      limit: 10,
    };
    const list = all.slice(0, 15);
    const rows = vi.fn((l: readonly Row[]) => l);
    const { probe } = mount({ query, rows }, all);
    expect(rows).toHaveBeenCalledTimes(1);
    const created = reads;
    probe.setRows([...list]);
    await tick();
    expect(reads).toBeGreaterThan(created);
    expect(ids()).toEqual(["r14", "r13", "r12", "r11", "r10", "r1"]);
    expect(line()).toBe(
      "Showing 1 to 6 of 6 rows (filtered from 15 total rows)",
    );
    // A new list with the same rows is answered (its rows read again); `rows` run again with that same list reads none
    const kept = [...list];
    const beforeKept = reads;
    probe.setRows(kept);
    await tick();
    expect(reads).toBeGreaterThan(beforeKept);
    const before = reads;
    probe.touch();
    await tick();
    expect(reads).toBe(before);
  });
});

// @spec("LOCAL-39")
describe("LOCAL-39", () => {
  const rows: [number, number, number | null, number, number?][] = [
    [25, 30, null, 0],
    [25, 25, null, 0],
    [25, 20, null, 20],
    [25, 5, null, 5],
    [0, 0, null, 0],
    [30, 20, 20, 10],
    [30, 20, 25, 20],
    [30, 20, 18, 10],
    [40, 30, 25, 20],
    [25, 5, 12, 5],
    [30, 20, 0, 0],
    [60, 50, 25, 0, 50],
  ];
  it.each(rows)(
    "%i rows, offset %i, new list %s: offset %i",
    async (count, offset, next, after, limit = 10) => {
      const { probe } = mount({ query: { offset, limit } }, R(count));
      if (next !== null) {
        probe.setRows(R(next));
        await tick();
      }
      expect(probe.source().pager?.offset).toBe(after);
      const total = next ?? count;
      const last = Math.min(after + limit, total);
      expect(ids()).toEqual(total === 0 ? [] : range(after, last - 1));
      expect(line()).toBe(
        `Showing ${total === 0 ? 0 : after + 1} to ${last} of ${total} rows`,
      );
    },
  );
});

// Rows that arrive later (#1757): the list is empty while they are on their way, so no offset can be placed yet
describe("a starting offset on a list that is still empty", () => {
  const start = { offset: 40, limit: 10 };
  const arrive = async (probe: ProbeHandoff, count: number) => {
    probe.setRows(R(count));
    await tick();
  };
  const offsets = (probe: ProbeHandoff) => [
    probe.source().query.offset,
    probe.source().pager?.offset,
    probe.source().table.pageInfo?.offset,
  ];

  it("keeps the offset over empty lists, never giving the query another, and starts the page there", async () => {
    const seen: number[] = [];
    const { probe, onerror } = mount(
      { query: start, watch: (query) => seen.push(query.offset) },
      R(0),
    );
    await tick();
    expect(offsets(probe)).toEqual([40, 40, 40]);
    expect(line()).toBe("Showing 0 to 0 of 0 rows");
    expect(probe.source().table.status).toBe("ready");
    // Another empty list is still no rows to place the offset in
    await arrive(probe, 0);
    expect(offsets(probe)).toEqual([40, 40, 40]);
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([40, 40, 40]);
    expect(ids()).toEqual(range(40, 49));
    expect(line()).toBe("Showing 41 to 50 of 100 rows");
    // What a page mirroring the query into its address was given
    expect(seen).toEqual([40]);
    expect(onerror).not.toHaveBeenCalled();
  });

  it("starts at the first page when the first rows end before the offset", async () => {
    const { probe } = mount({ query: start }, R(0));
    await arrive(probe, 30);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    expect(ids()).toEqual(range(0, 9));
    expect(line()).toBe("Showing 1 to 10 of 30 rows");
  });

  it("keeps the offset when the query held is written back while the list is empty", async () => {
    const { probe } = mount({ query: start }, R(0));
    probe.source().query = { ...start };
    await tick();
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([40, 40, 40]);
    expect(ids()).toEqual(range(40, 49));
  });

  // Every change keeps all 100 rows, so an old offset that came back would show
  const changes: [string, (p: ProbeHandoff) => unknown, number][] = [
    ["a search", () => search("r"), 0],
    ["a sort", () => sortBy("Id"), 0],
    ["a filter", () => filterId("r"), 0],
    ["a reset", (p) => p.source().table.onreset(), 0],
    ["a written query", (p) => (p.source().query = { limit: 10 }), 0],
    ["the pager's Previous", () => click("Previous page"), 0],
    ["a page size", () => size(25), 25],
  ];
  it.each(changes)(
    "gives way to %s made while the list is empty",
    async (_change, act, offset) => {
      const { probe } = mount({ query: start }, R(0));
      // The precondition: the starting offset is still held when the change is made
      expect(probe.source().query.offset).toBe(40);
      await act(probe);
      await tick();
      expect(offsets(probe)).toEqual([offset, offset, offset]);
      await arrive(probe, 100);
      expect(offsets(probe)).toEqual([offset, offset, offset]);
    },
  );

  it("holds an offset written while the list is empty, as an effect that restores a saved query does, and places it", async () => {
    const { probe } = mount({ query: { limit: 10 } }, R(0));
    probe.source().query = start;
    expect(offsets(probe)).toEqual([40, 40, 40]);
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([40, 40, 40]);
    expect(ids()).toEqual(range(40, 49));
  });

  it("waits on when the first rows cannot be answered, and lets the corrected ones place it", async () => {
    const onerror = vi.fn();
    const { probe } = mount(
      {
        query: { ...start, sort: [{ id: "n", direction: "asc" }] },
        columns: {
          id: {},
          n: { value: ({ row }) => (row as { n?: unknown }).n },
        },
        onerror,
      },
      R(0),
    );
    probe.setRows(R(100).map((row) => ({ ...row, n: () => 0 })));
    await tick();
    expect(probe.source().table.status).toBe("failed");
    expect(onerror).toHaveBeenCalledTimes(1);
    await arrive(probe, 30);
    expect(offsets(probe)).toEqual([0, 0, 0]);
  });

  it("does not wait when there are rows and the initial search matches none", async () => {
    const { probe } = mount({ query: { ...start, search: "none" } }, R(100));
    await tick();
    expect(offsets(probe)).toEqual([0, 0, 0]);
  });

  it("is placed once: a later empty list and a refill start at the first page", async () => {
    const { probe } = mount({ query: start }, R(0));
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([40, 40, 40]);
    await arrive(probe, 0);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    expect(ids()).toEqual(range(0, 9));
  });

  it("starts a refill at the first page, also where another was asked for while the rows were gone", async () => {
    const { probe } = mount({}, R(100));
    await arrive(probe, 0);
    probe.source().pager?.onpage(20);
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    expect(ids()).toEqual(range(0, 9));
  });

  it("does not return to rows present at creation that empty and fill again", async () => {
    const { probe } = mount({ query: start }, R(100));
    await arrive(probe, 0);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    await arrive(probe, 100);
    expect(offsets(probe)).toEqual([0, 0, 0]);
    expect(ids()).toEqual(range(0, 9));
  });
});

// @spec("LOCAL-40")
describe("LOCAL-40", () => {
  const unsortable = (): Row[] => R().map(() => ({ id: () => 0 }));
  const byId: DataTableQuery = {
    sort: [{ id: "id", direction: "asc" }],
    limit: 10,
  };
  it("fails on a new list that fails and answers the next list that works", async () => {
    const { probe, onerror } = mount({ query: byId });
    probe.setRows(unsortable());
    await tick();
    expect(screen.queryAllByText(FAILED).length).toBeGreaterThan(0);
    expect(ids()).toEqual([]);
    expect(probe.source().pager).toBeUndefined();
    expect(probe.source().table.status).toBe("failed");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    probe.touch();
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    probe.setRows(R());
    await tick();
    expect(ids()).toEqual(range(0, 9));
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    expect(probe.source().table.pageInfo).toEqual({
      offset: 0,
      limit: 10,
      total: 25,
      unfilteredTotal: 25,
    });
    expect(probe.source().table.status).toBe("ready");
  });
  it("answers an intent that works while failed", async () => {
    const { probe } = mount({
      query: { sort: [{ id: "obj", direction: "asc" }], limit: 10 },
    });
    expect(probe.source().table.status).toBe("failed");
    probe.source().table.onsort([{ id: "id", direction: "asc" }]);
    await tick();
    expect(ids()).toEqual(range(0, 9));
    expect(probe.source().table.status).toBe("ready");
  });
  const intents: [string, (t: ProbeHandoff) => void][] = [
    [
      "onsort",
      (p) => p.source().table.onsort([{ id: "id", direction: "asc" }]),
    ],
    [
      "onfilters",
      (p) => p.source().table.onfilters({ id: { kind: "text", text: "r" } }),
    ],
    ["onfilters {}", (p) => p.source().table.onfilters({})],
    ["onsearch", (p) => p.source().table.onsearch("r")],
    ["onreset", (p) => p.source().table.onreset()],
  ];
  it.each(intents)(
    "calls onerror once for %s on a table that cannot be created and stays failed",
    async (_name, intent) => {
      const { probe, onerror } = mount({ locale: "x-invalid-tag-!!" });
      onerror.mockClear();
      intent(probe);
      await tick();
      expect(onerror).toHaveBeenCalledTimes(1);
      expect(probe.source().table.status).toBe("failed");
    },
  );
  it("reports rows that start throwing once, into a state list, with no update loop", async () => {
    let throwing = false;
    const { probe, onerror } = mount({
      rows: (list) => {
        if (throwing) throw new Error("down");
        return list;
      },
    });
    throwing = true;
    probe.touch();
    await tick();
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("failures").textContent).toBe("1");
    throwing = false;
    probe.touch();
    await tick();
    expect(ids()).toEqual(range(0, 9));
    expect(probe.source().table.status).toBe("ready");
  });
  it("answers the rows an onerror at creation switches to", () => {
    flag.on = false;
    mount({
      rows: (list) => (flag.on ? list : [{ id: () => 0 }]),
      query: { sort: [{ id: "id", direction: "asc" }], limit: 10 },
      onerror: () => (flag.on = true),
    });
    expect(ids()).toEqual(range(0, 9));
    expect(screen.queryAllByText(FAILED)).toHaveLength(0);
  });
});

// @spec("LOCAL-41")
describe("LOCAL-41", () => {
  it("does not read a deep list's entries reactively", async () => {
    const list = R();
    const { probe } = mount({}, list, true);
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    probe.push({ id: "r25" });
    await tick();
    expect(screen.getByTestId("length").textContent).toBe("26");
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    expect(probe.source().table.rows).toHaveLength(10);
  });
});

// @spec("LOCAL-43")
describe("LOCAL-43", () => {
  // The probe's `load`, settled by the test
  function mountFetch() {
    const onerror = vi.fn<(error: unknown) => void>();
    let settle:
      | { resolve: (rows: Row[]) => void; reject: (error: unknown) => void }
      | undefined;
    const load = () =>
      new Promise<Row[]>((resolve, reject) => {
        settle = { resolve, reject };
      });
    render(FetchProbe, { load, onerror });
    // The probe calls `load` once it is mounted
    if (!settle) throw new Error("The probe did not call load");
    return { onerror, settle };
  }
  const loadingShown = (): void => {
    expect(screen.getByRole("status").textContent).toContain("Loading data…");
    expect(live()).toBeNull();
    expect(ids()).toEqual([]);
    expect(screen.queryByRole("navigation")).toBeNull();
  };
  it("shows the loading state, then the first page once the rows arrive", async () => {
    // Fake timers: the settle delay below is advanced, not waited for in real time
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { onerror, settle } = mountFetch();
    await tick();
    loadingShown();
    settle.resolve(R());
    await vi.advanceTimersByTimeAsync(0);
    expect(ids()).toEqual(range(0, 9));
    expect(screen.getByRole("navigation")).toBeTruthy();
    expect(line()).toBe("Showing 1 to 10 of 25 rows");
    // Spoken after A11Y-05's settle delay that follows the load's end
    await vi.advanceTimersByTimeAsync(400);
    expect(live()).toBe("Showing 1 to 10 of 25 rows");
    expect(screen.queryByText("Loading data…")).toBeNull();
    expect(onerror).not.toHaveBeenCalled();
  });
  it("shows the failed notice when the rows never arrive", async () => {
    const { onerror, settle } = mountFetch();
    await tick();
    loadingShown();
    settle.reject(new Error("down"));
    await vi.waitFor(() => {
      expect(screen.getByText(FAILED)).toBeTruthy();
    });
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(live()).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(onerror).not.toHaveBeenCalled();
  });
});

// @spec("LOCAL-61")
describe("LOCAL-61", () => {
  // The rows R2 and a table column whose `value` reads `unit` besides its row. The probe's map holds no `len`, so the
  // column joins the search by its text alone (LOCAL-59); LOCAL-61's own map { id: {}, len: {} } would give the same rows.
  type LenRow = Row & { len: number };
  const R2 = (): LenRow[] => [
    { id: "a", len: 1 },
    { id: "b", len: 2 },
  ];
  const tableColumns = [
    {
      id: "len",
      value: ({ row }: { row: Row }) => `${(row as LenRow).len} ${unit.value}`,
    },
  ];
  // The ids the table shows: the first cell of each body row that holds one of R2's ids (not the empty state's notice)
  const shown = (): string[] =>
    [...document.querySelectorAll("tbody tr")]
      .map((tr) => tr.querySelector("td")?.textContent ?? "")
      .filter((text) => text === "a" || text === "b");
  const mountLen = (over: Options = {}) =>
    mount({ query: { limit: 10 }, tableColumns, ...over }, R2());
  afterEach(() => {
    unit.value = "cm";
  });

  // Guard: the query reads the table column's text for the search; a source that keeps `tableColumns` from the query
  // function finds none
  it("searches the table column's text, and a change of the state it reads alone answers nothing again", async () => {
    const { onerror } = mountLen();
    expect(shown()).toEqual(["a", "b"]);
    await search("cm");
    expect(shown()).toEqual(["a", "b"]);
    // Planted break: the wrapper reads `value` inside its reactive read (not untracked): the search would run again
    // with 'in' and the table would empty here
    unit.value = "in";
    await tick();
    expect(shown()).toEqual(["a", "b"]);
    // The next search reads the text again: "1 in", "2 in"
    await search("in");
    expect(shown()).toEqual(["a", "b"]);
    await search("cm");
    expect(shown()).toEqual([]);
    expect(onerror).not.toHaveBeenCalled();
  });
  // The source reads the list once too: a list changed after creation and then a new rows list search as created.
  // Planted break: the wrapper hands the list it was given to each new query function
  it("reads `tableColumns` once, at creation, whatever a later new rows list brings", async () => {
    const given = [{ ...tableColumns[0] }];
    const { probe } = mountLen({ tableColumns: given });
    given[0] = { id: "len", value: () => "zzz" };
    given.push({ id: "other", value: () => "zzz" });
    probe.setRows(R2());
    await tick();
    await search("cm");
    expect(shown()).toEqual(["a", "b"]);
    await search("zzz");
    expect(shown()).toEqual([]);
  });
  // Each item is read once too: an item's `value` replaced in place, then a new rows list, searches as created.
  // Planted break: the wrapper copies the list but keeps each item, so the new query function reads the new `value`
  it("reads each item of `tableColumns` once, at creation, whatever is set on it later", async () => {
    const item = { ...tableColumns[0] };
    const { probe } = mountLen({ tableColumns: [item] });
    item.value = () => "zzz";
    probe.setRows(R2());
    await tick();
    await search("cm");
    expect(shown()).toEqual(["a", "b"]);
    await search("zzz");
    expect(shown()).toEqual([]);
  });
  // A throwing getter on an item is a failure at creation like a refused option (LOCAL-37): onerror, not a throw out of
  // createLocalSource
  it("reports a table column whose getter throws through onerror, with the failed state", () => {
    const thrown = new Error("s3cr3t");
    const bad = [
      {
        get id(): string {
          throw thrown;
        },
      },
    ];
    const { onerror, probe } = mountLen({ tableColumns: bad });
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(onerror).toHaveBeenCalledWith(thrown);
    expect(probe.source().table.status).toBe("failed");
  });
  it("answers again when `rows` reads the same state and returns a new list", async () => {
    mountLen({
      rows: () => {
        void unit.value;
        return R2().slice();
      },
    });
    await search("cm");
    expect(shown()).toEqual(["a", "b"]);
    unit.value = "in";
    await tick();
    expect(shown()).toEqual([]);
  });
});

// @spec("LOCAL-62")
describe("LOCAL-62", () => {
  const desc = (): DataTableSortEntry[] => [{ id: "id", direction: "desc" }];
  // A sort entry or filter state the test edits in place, as an application's own object allows
  const edit = (target: object, change: object): void => {
    Object.assign(target, change);
  };
  // The source after the change; each row looks at the page `page(2)` shows next
  const nextPage = async () => {
    await page(2);
    await tick();
  };
  it("keeps the sort list of the query at creation: a changed entry changes neither the page nor query.sort", async () => {
    const S = desc();
    const { probe } = mount({ query: { sort: S, limit: 10 } });
    edit(S[0], { direction: "asc" });
    await nextPage();
    expect(ids()).toEqual(range(14, 5));
    expect(probe.source().query.sort).toEqual(desc());
  });
  it("keeps the filters of a written query: a changed filter state changes not the page", async () => {
    const F = { id: { kind: "text", text: "r1" } } as const;
    const { probe } = mount();
    probe.source().query = { filters: F, limit: 10 };
    await tick();
    edit(F.id, { text: "r2" });
    await nextPage();
    expect(ids()).toEqual(["r19"]);
    expect(line()).toBe(
      "Showing 11 to 11 of 11 rows (filtered from 25 total rows)",
    );
  });
  it("keeps the list table.onsort receives: a changed entry changes not the page", async () => {
    const L = desc();
    const { probe } = mount();
    probe.source().table.onsort(L);
    await tick();
    edit(L[0], { direction: "asc" });
    await nextPage();
    expect(ids()).toEqual(range(14, 5));
  });
  it("keeps the record table.onfilters receives: a changed filter state changes not the page", async () => {
    const F = { id: { kind: "text", text: "r1" } } as const;
    const { probe } = mount();
    probe.source().table.onfilters(F);
    await tick();
    edit(F.id, { text: "r2" });
    await nextPage();
    expect(ids()).toEqual(["r19"]);
  });
  // Read from the source itself: the probe's table gives Id a text filter, so it would show a categorical state's alert
  it("keeps the selected list of a filter table.onfilters receives: a push into it changes neither the answer nor query.filters", async () => {
    const S = ["r1", "r2"];
    const { probe } = mount();
    const answered = () => probe.source().table.rows.map((row) => row.id);
    probe
      .source()
      .table.onfilters({ id: { kind: "categorical", selected: S } });
    await tick();
    expect(answered()).toEqual(["r1", "r2"]);
    S.push("r3");
    // A new list is answered with the held query (LOCAL-38), which must still select r1 and r2 only
    probe.setRows(R());
    await tick();
    expect(answered()).toEqual(["r1", "r2"]);
    expect(probe.source().query.filters).toEqual({
      id: { kind: "categorical", selected: ["r1", "r2"] },
    });
  });
  // The sort shown at creation edited in place, in the script; then a real change (the sort cleared), so the reset
  // must bring back the creation sort, not the edited one
  it("restores the creation sort on table.onreset after the sort shown at creation is changed in place", async () => {
    const { probe } = mount({
      query: { sort: desc(), limit: 10 },
      oncreate: (source) => edit(source.table.sort[0], { direction: "asc" }),
    });
    probe.source().table.onsort([]);
    await tick();
    probe.source().table.onreset();
    await tick();
    expect(ids()).toEqual(range(24, 15));
  });
  it("restores the creation sort on table.onreset after the given list's entry is changed", async () => {
    const S = desc();
    const { probe } = mount({ query: { sort: S, limit: 10 } });
    probe.source().table.onsort([{ id: "id", direction: "asc" }]);
    await tick();
    edit(S[0], { direction: "asc" });
    probe.source().table.onreset();
    await tick();
    expect(ids()).toEqual(range(24, 15));
  });
  it("restores the creation sort on table.onreset after the sort a reset showed is changed", async () => {
    const { probe } = mount({ query: { sort: desc(), limit: 10 } });
    probe.source().table.onsort([{ id: "id", direction: "asc" }]);
    await tick();
    // The reset shows the creation sort again, now the sort the reset rule gave
    probe.source().table.onreset();
    await tick();
    edit(probe.source().table.sort[0], { direction: "asc" });
    // A page change, so the reset differs from the held query whatever the edit reached
    await nextPage();
    probe.source().table.onreset();
    await tick();
    expect(ids()).toEqual(range(24, 15));
  });
  it("reads the column map once: a changed entry reaches no query function built for new rows", async () => {
    const C = {
      id: { searchable: true },
      obj: { value: () => () => 0, searchable: false },
    };
    const { probe } = mount({ columns: C });
    edit(C.id, { searchable: false });
    probe.setRows(R());
    await tick();
    await search("r1");
    expect(ids()).toEqual(["r1", ...range(10, 18)]);
    expect(line()).toBe(
      "Showing 1 to 10 of 11 rows (filtered from 25 total rows)",
    );
  });
});

// @spec("LOCAL-64")
describe("LOCAL-64", () => {
  it("calls onerror once with a refusal isQueryRefusal accepts, on a sort by a column the map lacks", async () => {
    const { probe, onerror } = mount();
    probe.source().table.onsort([{ id: "city", direction: "asc" }]);
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    const error = onerror.mock.calls[0]?.[0] as Error;
    expect(error.name).toBe("QueryRefusal");
    expect(isQueryRefusal(error)).toBe(true);
  });
});

describe("a change in the same step as a new list is answered from that list", () => {
  type Numbered = Row & { n: unknown };
  const N = (values: unknown[]): Numbered[] =>
    values.map((n, i) => ({ id: `r${i}`, n }));
  // No sort orders a function
  const bad = () => 0;
  const byN: DataTableSortEntry[] = [{ id: "id", direction: "asc" }];
  const columns = {
    id: { value: ({ row }: { row: Row }) => (row as Numbered).n },
  };
  const start = (values: unknown[], query: DataTableQuery = { limit: 10 }) =>
    mount({ columns, query }, N(values));

  it("a written query without the sort that the new list cannot answer keeps its page", async () => {
    const { probe, onerror } = start([5, 4, 3, 2, 1], {
      limit: 10,
      sort: byN,
    });
    probe.setRows(N(range(0, 24).map(() => bad)));
    probe.source().query = { limit: 10, offset: 20 };
    await tick();
    expect(probe.source().query).toMatchObject({ offset: 20, sort: [] });
    expect(ids()).toEqual(range(20, 24));
    expect(line()).toBe("Showing 21 to 25 of 25 rows");
    expect(onerror).not.toHaveBeenCalled();
  });

  it("a sort that only the list before could not answer is applied", async () => {
    const { probe, onerror } = start([bad]);
    probe.setRows(N([2, 1]));
    probe.source().table.onsort(byN);
    await tick();
    expect(ids()).toEqual(["r1", "r0"]);
    expect(onerror).not.toHaveBeenCalled();
  });

  it("a sort that only the new list cannot answer is held, and no row is shown", async () => {
    const { probe, onerror } = start([2, 1]);
    probe.setRows(N([bad, bad, bad]));
    probe.source().table.onsort(byN);
    await tick();
    expect(ids()).toEqual([]);
    expect(probe.source().table).toMatchObject({
      status: "failed",
      sort: byN,
    });
    expect(onerror).toHaveBeenCalledTimes(1);
  });

  it("so is a sort in a written query", async () => {
    const { probe, onerror } = start([2, 1]);
    probe.setRows(N([bad, bad, bad]));
    probe.source().query = { limit: 10, sort: byN };
    await tick();
    expect(ids()).toEqual([]);
    expect(probe.source().table).toMatchObject({
      status: "failed",
      sort: byN,
    });
    expect(onerror).toHaveBeenCalledTimes(1);
  });

  it("a page past the end of a shorter list becomes its last page", async () => {
    const { probe } = start(range(0, 24));
    probe.setRows(N(range(0, 11)));
    probe.source().pager?.onpage(20);
    expect(probe.source().query.offset).toBe(10);
    await tick();
    expect(ids()).toEqual(range(10, 11));
  });

  it("so does one asked for after another change of the same step", async () => {
    const { probe } = start(range(0, 24));
    probe.setRows(N(range(0, 11)));
    probe.source().table.onsort(byN);
    probe.source().pager?.onpage(20);
    await tick();
    expect(probe.source().query.offset).toBe(10);
    expect(ids()).toHaveLength(2);
  });

  it("a page asked for with a list that cannot be read says so once", async () => {
    const failure = new Error("no list");
    let fails = false;
    const { probe, onerror } = mount({
      rows: (list) => {
        if (fails) throw failure;
        return list;
      },
    });
    fails = true;
    probe.touch();
    probe.source().pager?.onpage(10);
    await tick();
    expect(probe.source().table.status).toBe("failed");
    expect(onerror.mock.calls).toEqual([[failure]]);
  });
});
