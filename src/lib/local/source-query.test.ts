import { fireEvent, render, screen } from "@testing-library/svelte";
import { hydrate, tick, unmount } from "svelte";
import { describe, expect, it, vi } from "vitest";
import Probe from "../../../test/LocalSourceProbe.svelte";
import type {
  ProbeHandoff,
  ProbeOptions as Options,
  ProbeRow as Row,
} from "../../../test/local-probe.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import { plant, serverBody } from "../../../test/server-html.ts";
import { wanted } from "../../../test/wanted.svelte.ts";
import type { LocalSource } from "./index.ts";
import type { DataTableQuery, DataTableSortEntry } from "../types.ts";
import { NULLS, UNCLEAR } from "../../../test/unclear-queries.ts";

// The tests of the local source's query, read and written (LOCAL-52 to LOCAL-56), and the two
// example rows of LOCAL-35 and LOCAL-37 that name it. Each row first asserts what only the source's own `query` gives
// (its defaults filled, or the page a write shows), so it is red while `query` is a plain property of the source.
const R = (n = 25): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));
// The refused queries make the table write its fault line (RND-17); any other line fails the test
useConsoleErrors({ faultsOnly: true });

function mount(options: Options = {}, initial: Row[] = R()) {
  const onerror = vi.fn<(error: unknown) => void>();
  const view = render(Probe, {
    initial,
    options: { query: { limit: 10 }, onerror, ...options },
  });
  return { ...view, onerror, probe: view.component as unknown as ProbeHandoff };
}

// A query with every field, its defaults filled
const full = (query: DataTableQuery): Required<DataTableQuery> => ({
  sort: [],
  filters: {},
  search: "",
  offset: 0,
  ...query,
});
const idDesc: DataTableSortEntry = { id: "id", direction: "desc" };
const objAsc: DataTableSortEntry = { id: "obj", direction: "asc" };
// A query that breaks its type, as one parsed from an address would
const broken = (query: unknown): DataTableQuery => query as DataTableQuery;

// What the page shows: the ids of the rows and the pager's line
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
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const page = (n: number) => click(`Page ${n}`);
const message = (error: unknown): string => (error as Error).message;

// Writes `query` to the source and lets the page update
async function write(probe: ProbeHandoff, query: unknown): Promise<void> {
  probe.source().query = broken(query);
  await tick();
}

// @spec("LOCAL-52")
describe("LOCAL-52", () => {
  it("gives every field with its default, the sort being the table's own", () => {
    const { probe } = mount();
    const { query, table } = probe.source();
    expect(query).toEqual(full({ limit: 10 }));
    expect(query.sort).toBe(table.sort);
  });
  it("gives a new object with the page asked for, then the same object for the same page again", async () => {
    const { probe } = mount();
    const created = probe.source().query;
    expect(created).toEqual(full({ limit: 10 }));
    await page(2);
    const second = probe.source().query;
    expect(second).toEqual(full({ limit: 10, offset: 10 }));
    expect(second).not.toBe(created);
    probe.source().pager?.onpage(10);
    await tick();
    expect(ids()).toEqual(range(10, 19));
    expect(probe.source().query).toBe(second);
  });
  it("runs an effect that reads it once per change, also for a request held though refused, not for a refused page or an equal write", async () => {
    const watch = vi.fn<(query: Required<DataTableQuery>) => void>();
    const { probe, onerror } = mount({ watch });
    await tick();
    expect(watch).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenLastCalledWith(full({ limit: 10 }));
    await page(2);
    expect(watch).toHaveBeenCalledTimes(2);
    expect(watch).toHaveBeenLastCalledWith(full({ limit: 10, offset: 10 }));
    probe.source().pager?.onpage(-1);
    await write(probe, { offset: 10, limit: 10 });
    probe.source().pager?.onpage(10);
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenCalledTimes(2);
    await click("Obj");
    await tick();
    expect(onerror).toHaveBeenCalledTimes(2);
    expect(watch).toHaveBeenCalledTimes(3);
    expect(watch).toHaveBeenLastCalledWith(full({ sort: [objAsc], limit: 10 }));
    await write(probe, { sort: [objAsc], limit: 10 });
    expect(onerror).toHaveBeenCalledTimes(2);
    expect(watch).toHaveBeenCalledTimes(3);
  });
  // A new list that keeps the offset is answered with the held query itself: no copy, so no effect runs again
  it("gives the same object after a new list that keeps the offset, and an effect that reads it does not run again", async () => {
    const watch = vi.fn<(query: Required<DataTableQuery>) => void>();
    const { probe } = mount({ watch });
    await page(2);
    const held = probe.source().query;
    const calls = watch.mock.calls.length;
    probe.setRows(R());
    await tick();
    expect(probe.source().query).toBe(held);
    expect(watch).toHaveBeenCalledTimes(calls);
  });
  it("gives the same object for a write whose offset past the total starts at the page held", async () => {
    const { probe, onerror } = mount();
    const before = probe.source().query;
    const rowsBefore = probe.source().table.rows;
    expect(before).toEqual(full({ limit: 10 }));
    await write(probe, { offset: 30, limit: 10 });
    expect(onerror).not.toHaveBeenCalled();
    expect(ids()).toEqual(range(0, 9));
    expect(probe.source().query).toBe(before);
    expect(probe.source().table.rows).toBe(rowsBefore);
  });
  it("gives the refused request after a refused intent, as one object", async () => {
    const { probe, onerror } = mount();
    expect(probe.source().query).toEqual(full({ limit: 10 }));
    await click("Obj");
    expect(onerror).toHaveBeenCalledTimes(1);
    const held = probe.source().query;
    expect(held).toEqual(full({ sort: [objAsc], limit: 10 }));
    // Asked for once more, as by "Reset table" where the initial sort is the one refused
    probe.source().table.onsort([objAsc]);
    expect(onerror).toHaveBeenCalledTimes(2);
    expect(probe.source().query).toBe(held);
  });
});

// @spec("LOCAL-53")
describe("LOCAL-53", () => {
  const rows: [string, unknown, string[], string, Partial<DataTableQuery>][] = [
    [
      "a limit and a search",
      { limit: 5, search: "r1" },
      ["r1", ...range(10, 13)],
      "Showing 1 to 5 of 11 rows (filtered from 25 total rows)",
      { limit: 5, search: "r1", sort: [] },
    ],
    [
      "a sort and an offset",
      { sort: [idDesc], offset: 20, limit: 10 },
      range(4, 0),
      "Showing 21 to 25 of 25 rows",
      { sort: [idDesc], offset: 20, limit: 10 },
    ],
    [
      "an offset past the total",
      { offset: 30, limit: 10 },
      range(0, 9),
      "Showing 1 to 10 of 25 rows",
      { offset: 0, limit: 10 },
    ],
    [
      "an offset at the total",
      { offset: 25, limit: 10 },
      range(0, 9),
      "Showing 1 to 10 of 25 rows",
      { offset: 0, limit: 10 },
    ],
    [
      "an offset at the total of the rows the search keeps",
      { search: "r1", offset: 11, limit: 5 },
      ["r1", ...range(10, 13)],
      "Showing 1 to 5 of 11 rows (filtered from 25 total rows)",
      { search: "r1", offset: 0, limit: 5 },
    ],
    [
      "sort, filters, search and offset each undefined",
      {
        sort: undefined,
        filters: undefined,
        search: undefined,
        offset: undefined,
        limit: 10,
      },
      range(0, 9),
      "Showing 1 to 10 of 25 rows",
      { limit: 10 },
    ],
  ];
  it.each(rows)(
    "answers %s at once, the page 2 shown before replaced",
    async (_row, written, shown, info, held) => {
      const { probe, onerror } = mount();
      await page(2);
      expect(ids()).toEqual(range(10, 19));
      await write(probe, written);
      expect(probe.source().query).toEqual(full(held as DataTableQuery));
      expect(ids()).toEqual(shown);
      expect(line()).toBe(info);
      expect(probe.source().table.status).toBe("ready");
      expect(onerror).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["sorted by obj", { sort: [objAsc], limit: 10 }],
    ["with the filters { id: null }", { filters: { id: null }, limit: 10 }],
  ])(
    "answers a query written after a creation failure that was created %s, with creation's onerror the only one",
    async (_row, created) => {
      const { probe, onerror } = mount({ query: broken(created) });
      expect(probe.source().table.status).toBe("failed");
      expect(onerror).toHaveBeenCalledTimes(1);
      await write(probe, { limit: 10 });
      expect(probe.source().query).toEqual(full({ limit: 10 }));
      expect(ids()).toEqual(range(0, 9));
      expect(probe.source().table.status).toBe("ready");
      expect(onerror).toHaveBeenCalledTimes(1);
    },
  );
  it.each(NULLS)(
    "reads %s as none, at creation and written",
    async (_row, given) => {
      const { probe, onerror } = mount({ query: broken(given) });
      expect(probe.source().query).toEqual(full({ limit: 10 }));
      expect(ids()).toEqual(range(0, 9));
      await write(probe, { search: "r1", limit: 10 });
      await write(probe, given);
      expect(probe.source().query).toEqual(full({ limit: 10 }));
      expect(ids()).toEqual(range(0, 9));
      expect(onerror).not.toHaveBeenCalled();
    },
  );
  it.each(UNCLEAR)("fails at creation with %s", (_row, created, field) => {
    const { probe, onerror } = mount({ query: broken(created) });
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(message(onerror.mock.calls[0]?.[0])).toContain(field);
    expect(probe.source().table.status).toBe("failed");
    expect(probe.source().pager).toBeUndefined();
  });
  it("answers a query written in the probe's script at once, with no onerror", () => {
    const { probe, onerror } = mount({
      oncreate: (source) => {
        source.query = { limit: 5 };
      },
    });
    expect(probe.source().query).toEqual(full({ limit: 5 }));
    expect(ids()).toEqual(range(0, 4));
    expect(onerror).not.toHaveBeenCalled();
  });
  it("shows the script's query in the server render and keeps it through hydration, with no onerror", async () => {
    const oncreate: Options["oncreate"] = (source) => {
      source.query = { limit: 5 };
    };
    const body = await serverBody("LocalSourceProbe.svelte", {
      initial: R(),
      options: { query: { limit: 10 }, oncreate },
    });
    const target = document.body.appendChild(document.createElement("div"));
    const onerror = vi.fn();
    let app: ReturnType<typeof hydrate> | undefined;
    try {
      plant(target, body);
      expect(ids(target)).toEqual(range(0, 4));
      const kept = target.querySelector("tbody tr");
      app = hydrate(Probe, {
        target,
        props: {
          initial: R(),
          options: { query: { limit: 10 }, onerror, oncreate },
        },
      });
      await tick();
      expect(ids(target)).toEqual(range(0, 4));
      expect(target.querySelector("tbody tr")).toBe(kept);
      expect(onerror).not.toHaveBeenCalled();
    } finally {
      if (app) await unmount(app);
      target.remove();
    }
  });
});

describe("LOCAL-53, the whole query and its timing", () => {
  it("gives each field left out its default, not its current value", async () => {
    const { probe } = mount();
    probe.source().table.onsort([idDesc]);
    probe.source().table.onsearch("r1");
    await tick();
    expect(probe.source().query).toEqual(
      full({ sort: [idDesc], search: "r1", limit: 10 }),
    );
    await write(probe, { limit: 10 });
    expect(probe.source().query).toEqual(full({ limit: 10 }));
    expect(ids()).toEqual(range(0, 9));
  });
  it("is answered before the assignment returns: the query, the status and the pager", () => {
    const { probe } = mount({ query: { sort: [objAsc], limit: 10 } });
    expect(probe.source().table.status).toBe("failed");
    probe.source().query = { offset: 10, limit: 10 };
    const { query, table, pager } = probe.source();
    expect(query).toEqual(full({ offset: 10, limit: 10 }));
    expect(table.status).toBe("ready");
    expect(table.rows.map((row) => row.id)).toEqual(range(10, 19));
    expect(pager?.offset).toBe(10);
  });
  it("is answered over a new list given in the same step, not over the one before", async () => {
    const { probe, onerror } = mount({ query: { limit: 10 } }, R(5));
    probe.setRows(R(25));
    probe.source().query = { offset: 20, limit: 10 };
    expect(probe.source().query.offset).toBe(20);
    await tick();
    expect(ids()).toEqual(range(20, 24));
    expect(line()).toBe("Showing 21 to 25 of 25 rows");
    expect(onerror).not.toHaveBeenCalled();
  });
  it("reports a failure to read a new list given in the same step once", async () => {
    let broken = false;
    const { probe, onerror } = mount({
      rows: (list) => {
        if (broken) throw new Error("no rows");
        return list;
      },
    });
    broken = true;
    probe.touch();
    await write(probe, { offset: 10, limit: 10 });
    expect(onerror.mock.calls.map(([error]) => message(error))).toHaveLength(1);
  });
});

// @spec("LOCAL-54")
describe("LOCAL-54", () => {
  const rows: [string, unknown, RegExp][] = [
    ["null", null, /object/],
    ["a null filter", { filters: { id: null }, limit: 10 }, /filter/],
    [
      "a sort direction that is no direction",
      { sort: [{ id: "id", direction: "asc,(select 1)" }], limit: 10 },
      /sort/,
    ],
    ["the limit 0", { limit: 0 }, /limit/],
    ["a sort that is no list", { sort: "id", limit: 10 }, /sort/],
    [
      "a sort that names a column twice",
      { sort: [idDesc, { id: "id", direction: "asc" }], limit: 10 },
      /sort/,
    ],
    ...UNCLEAR.map(([row, query, field]): [string, unknown, RegExp] => [
      row,
      query,
      new RegExp(field),
    ]),
  ];
  it.each(rows)(
    "calls onerror once for %s and changes nothing",
    async (_row, written, named) => {
      const { probe, onerror } = mount();
      await page(2);
      const before = probe.source().query;
      expect(before).toEqual(full({ limit: 10, offset: 10 }));
      await write(probe, written);
      expect(onerror).toHaveBeenCalledTimes(1);
      expect(onerror.mock.calls[0]?.[0]).toBeInstanceOf(Error);
      expect(message(onerror.mock.calls[0]?.[0])).toMatch(named);
      expect(probe.source().query).toBe(before);
      expect(ids()).toEqual(range(10, 19));
      expect(line()).toBe("Showing 11 to 20 of 25 rows");
      expect(probe.source().table.status).toBe("ready");
    },
  );
  // A query of its type that the rows cannot answer is held, and no row is shown for it (#1864)
  const words = Array.from({ length: 256 }, (_, i) => `w${i}`).join(" ");
  const heldRows: [string, DataTableQuery, RegExp][] = [
    [
      "a sort on an id the map lacks",
      { sort: [{ id: "nope", direction: "asc" }], limit: 10 },
      /nope/,
    ],
    [
      "a filter on an id the map lacks",
      { filters: { nope: { kind: "text", text: "x" } }, limit: 10 },
      /nope/,
    ],
    ["a sort no order covers", { sort: [objAsc], limit: 10 }, /"obj"/],
    ["a search of 256 words", { search: words, limit: 10 }, /255/],
  ];
  it.each(heldRows)(
    "calls onerror once for %s, holds it and fails, until a query that can be answered",
    async (_row, written, named) => {
      const { probe, onerror } = mount();
      await page(2);
      await write(probe, written);
      expect(onerror).toHaveBeenCalledTimes(1);
      expect(message(onerror.mock.calls[0]?.[0])).toMatch(named);
      expect(probe.source().query).toEqual(full(written));
      expect(probe.source().table.status).toBe("failed");
      expect(probe.source().table.rows).toEqual([]);
      expect(probe.source().pager).toBeUndefined();
      expect(ids()).toEqual([]);
      // The same query again does nothing, as for any query held
      await write(probe, written);
      expect(onerror).toHaveBeenCalledTimes(1);
      await write(probe, { offset: 10, limit: 10 });
      expect(probe.source().table.status).toBe("ready");
      expect(ids()).toEqual(range(10, 19));
      expect(onerror).toHaveBeenCalledTimes(1);
    },
  );
  it("calls onerror once before the script ends for a sort on an unknown id written there, and holds it with no rows", () => {
    let atScript = -1;
    const onerror = vi.fn<(error: unknown) => void>();
    const { probe } = mount({
      onerror,
      oncreate: (source) => {
        source.query = {
          sort: [{ id: "nope", direction: "asc" }],
          limit: 10,
        };
        atScript = onerror.mock.calls.length;
      },
    });
    expect(probe.source().query).toEqual(
      full({ sort: [{ id: "nope", direction: "asc" }], limit: 10 }),
    );
    expect(atScript).toBe(1);
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(probe.source().table.status).toBe("failed");
    expect(ids()).toEqual([]);
  });
});

describe("LOCAL-54, a refusal leaves nothing behind", () => {
  it("answers a valid query written after a refused one", async () => {
    const { probe, onerror } = mount();
    await write(probe, { limit: 0 });
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(probe.source().query).toEqual(full({ limit: 10 }));
    await write(probe, { offset: 10, limit: 5 });
    expect(probe.source().query).toEqual(full({ offset: 10, limit: 5 }));
    expect(ids()).toEqual(range(10, 14));
    expect(onerror).toHaveBeenCalledTimes(1);
  });
});

// @spec("LOCAL-55")
describe("LOCAL-55", () => {
  // Rows whose `id` getter counts its reads
  function counted() {
    const state = { reads: 0 };
    class Counted {
      readonly name: string;
      constructor(name: string) {
        this.name = name;
      }
      get id(): string {
        state.reads += 1;
        return this.name;
      }
    }
    return { state, list: R().map((row) => new Counted(row.id as string)) };
  }
  const text = { kind: "text", text: "r1" } as const;
  const none = { kind: "categorical", selected: [] } as const;

  it("does nothing for a copy of the query held, a default given as undefined: no row read, the same objects", async () => {
    const { state, list } = counted();
    const { probe, onerror } = mount({}, list);
    await page(2);
    const { query, table } = probe.source();
    expect(query).toEqual(full({ limit: 10, offset: 10 }));
    const rowsBefore = table.rows;
    const reads = state.reads;
    await write(probe, { offset: 10, limit: 10, search: undefined });
    expect(state.reads).toBe(reads);
    expect(onerror).not.toHaveBeenCalled();
    expect(probe.source().query).toBe(query);
    expect(probe.source().table.rows).toBe(rowsBefore);
  });
  it("does nothing for the same filters in another key order", async () => {
    const { state, list } = counted();
    const { probe, onerror } = mount(
      { query: { filters: { id: text, obj: none }, limit: 10 } },
      list,
    );
    const { query, table } = probe.source();
    expect(query).toEqual(
      full({ filters: { id: text, obj: none }, limit: 10 }),
    );
    const rowsBefore = table.rows;
    const reads = state.reads;
    await write(probe, { filters: { obj: none, id: text }, limit: 10 });
    expect(state.reads).toBe(reads);
    expect(onerror).not.toHaveBeenCalled();
    expect(probe.source().query).toBe(query);
    expect(probe.source().table.rows).toBe(rowsBefore);
  });
  it("does nothing for the query held when it is of its type but failed: reported once", async () => {
    const created = { sort: [objAsc], limit: 10 };
    const { probe, onerror } = mount({ query: created });
    expect(probe.source().query).toEqual(full(created));
    expect(onerror).toHaveBeenCalledTimes(1);
    await write(probe, created);
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(probe.source().table.status).toBe("failed");
  });
  it("does nothing for the query held when its two sort entries are of their type but failed: reported once", async () => {
    const created = { sort: [idDesc, objAsc], limit: 10 };
    const { probe, onerror } = mount({ query: created });
    expect(probe.source().query).toEqual(full(created));
    expect(onerror).toHaveBeenCalledTimes(1);
    await write(probe, created);
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(probe.source().table.status).toBe("failed");
  });
  it("answers the query held when it fails again: the limit 0 is reported once more", async () => {
    const created = { limit: 0 };
    const { probe, onerror } = mount({ query: created });
    expect(probe.source().query).toEqual(full(created));
    expect(onerror).toHaveBeenCalledTimes(1);
    await write(probe, created);
    expect(onerror).toHaveBeenCalledTimes(2);
    expect(probe.source().table.status).toBe("failed");
  });
  it("answers the query held when its sort names a column twice: reported once more", async () => {
    const created = {
      sort: [idDesc, { id: "id", direction: "asc" }],
      limit: 10,
    };
    const { probe, onerror } = mount({ query: broken(created) });
    expect(probe.source().query).toEqual(full(broken(created)));
    expect(onerror).toHaveBeenCalledTimes(1);
    await write(probe, created);
    expect(onerror).toHaveBeenCalledTimes(2);
    expect(probe.source().table.status).toBe("failed");
  });
});

// @spec("LOCAL-56")
describe("LOCAL-56", () => {
  it("does not run the writing effect again on a sort, which stays, and still follows its own state", async () => {
    wanted.search = "";
    const follow = vi.fn(() => ({ limit: 10, search: wanted.search }));
    const { probe } = mount({ follow });
    await tick();
    expect(probe.source().query).toEqual(full({ limit: 10 }));
    expect(follow).toHaveBeenCalledTimes(1);
    probe.source().table.onsort([idDesc]);
    await tick();
    expect(follow).toHaveBeenCalledTimes(1);
    expect(probe.source().table.sort).toEqual([idDesc]);
    expect(ids()).toEqual(range(24, 15));
    wanted.search = "r1";
    await tick();
    expect(follow).toHaveBeenCalledTimes(2);
    expect(probe.source().query).toEqual(full({ limit: 10, search: "r1" }));
  });
  // Its own state read in the effect, then the intent; a page turned later stays turned (#1755)
  const intents: [string, (source: LocalSource<Row>) => void][] = [
    ["table.onsearch", (source) => source.table.onsearch(wanted.search)],
    ["table.onsort", (source) => source.table.onsort([idDesc])],
    ["table.onfilters", (source) => source.table.onfilters({})],
    ["table.onreset", (source) => source.table.onreset()],
  ];
  it.each(intents)(
    "does not run an effect that calls %s again on a page turned or on new rows",
    async (_name, call) => {
      wanted.search = "";
      const inEffect = vi.fn((source: LocalSource<Row>) => {
        void wanted.search;
        call(source);
      });
      const { probe } = mount({ inEffect });
      await tick();
      expect(inEffect).toHaveBeenCalledTimes(1);
      probe.source().pager?.onpage(10);
      await tick();
      expect(probe.source().query.offset).toBe(10);
      probe.setRows(R(30));
      await tick();
      expect(probe.source().query.offset).toBe(10);
      expect(inEffect).toHaveBeenCalledTimes(1);
      wanted.search = "r";
      await tick();
      expect(inEffect).toHaveBeenCalledTimes(2);
      expect(probe.source().query.offset).toBe(0);
    },
  );
});

// @spec("LOCAL-35")
describe("LOCAL-35, a reset after a write over a failed creation", () => {
  it.each([
    ["a text", "name"],
    ["an array-like object", { 0: idDesc, length: 1 }],
    ["one naming a column twice", [idDesc, { id: "id", direction: "asc" }]],
    ["one with an entry of its type and one not", [idDesc, { id: "obj" }]],
    ["a list with a hole", new Array(1)],
    [
      "an entry of its type, then a hole",
      Object.assign(new Array(2), { 0: idDesc }),
    ],
  ])(
    "shows the first page for an initial sort that is %s, the sort restored being none, with no onerror after creation's",
    async (_sort, sort) => {
      const { probe, onerror } = mount({
        query: broken({ sort, limit: 10 }),
      });
      expect(probe.source().table.status).toBe("failed");
      expect(onerror).toHaveBeenCalledTimes(1);
      await write(probe, { limit: 10 });
      expect(probe.source().query).toEqual(full({ limit: 10 }));
      await page(2);
      expect(ids()).toEqual(range(10, 19));
      await click("Reset table");
      expect(ids()).toEqual(range(0, 9));
      expect(probe.source().query).toEqual(full({ limit: 10 }));
      expect(onerror).toHaveBeenCalledTimes(1);
    },
  );
});

// @spec("LOCAL-37")
describe("LOCAL-37, a query that is null", () => {
  it("is held as {} and calls onerror once, before creation ends, with an Error naming the limit", () => {
    // Creation must not throw: the failure goes to onerror
    let mounted: ReturnType<typeof mount> | undefined;
    expect(() => {
      mounted = mount({ query: broken(null) });
    }).not.toThrow();
    const { probe, onerror } = mounted as ReturnType<typeof mount>;
    expect(probe.source().query).toEqual(full(broken({ limit: undefined })));
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(onerror.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(message(onerror.mock.calls[0]?.[0])).toMatch(/limit/);
    expect(probe.afterCreation()).toBe(1);
    expect(probe.source().table.status).toBe("failed");
  });
});
