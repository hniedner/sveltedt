import { hydrate, tick, unmount } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  A1,
  D,
  M,
  mount,
  mountJson,
  Q0,
} from "../../../test/connection-harness.ts";
import type { Row } from "../../../test/connection-harness.ts";
import Probe from "../../../test/ConnectionProbe.svelte";
import { plant, serverBody } from "../../../test/server-html.ts";
import { failures, wanted } from "../../../test/wanted.svelte.ts";
import type { DataTableQuery, DataTableSortEntry } from "../types.ts";
import type { Connection, ConnectionParamsOptions } from "./index.ts";
import { createConnectionRequest } from "./index.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import { NULLS, UNCLEAR } from "../../../test/unclear-queries.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

// The tests of the query, read and written. Each row first asserts what only the
// helper's own `query` gives (its defaults filled), so it is red while `query` is no accessor of the helper.

// A query with every field, its defaults filled
const full = (query: DataTableQuery): Required<DataTableQuery> => ({
  sort: [],
  filters: {},
  search: "",
  offset: 0,
  ...query,
});
const codeAsc: DataTableSortEntry = { id: "code", direction: "asc" };
const codeDesc: DataTableSortEntry = { id: "code", direction: "desc" };
const MNoCode = M.map((column, i) =>
  i === 1 ? { data: column.data, name: column.name } : column,
);
const FAILED = "The data could not be loaded.";
const LOADING = "Loading data…";
// The pairs of each request sent, in order
const sent = (probe: ReturnType<typeof mount>) =>
  probe.send.mock.calls.map(([call]) => Object.fromEntries(call.request));
const withAnswer = (answer: unknown): Partial<ConnectionParamsOptions> => ({
  answer,
});

// @spec("CONN-46")
describe("CONN-46", () => {
  it("gives every field with its default when the query gives only the limit", () => {
    const { connection } = mount({ query: { limit: 10 } });
    expect(connection.query).toEqual(full({ limit: 10 }));
  });
  it("gives the props' own values at mount, before the first answer", () => {
    const { connection } = mount();
    const { query, table } = connection;
    expect(query).toEqual(full(Q0));
    expect(query.sort).toBe(table.sort);
    expect(query.filters).toBe(table.filters);
    expect(query.search).toBe(table.search);
  });
  it("gives the page asked for after a page change, as the pager does", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(probe.connection.query).toEqual(full({ ...Q0, offset: 10 }));
    expect(probe.connection.query.offset).toBe(probe.connection.pager?.offset);
    expect(probe.connection.query.limit).toBe(probe.connection.pager?.limit);
  });
  it("gives the same object while the query is unchanged, an answer settling included", async () => {
    const probe = mount();
    const before = probe.connection.query;
    expect(before).toEqual(full(Q0));
    await probe.answer(0, A1());
    expect(probe.connection.query).toBe(before);
  });
  it("gives the same object after an intent that changes no field, which still sends its request", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    const before = probe.connection.query;
    expect(before).toEqual(full(Q0));
    probe.connection.pager?.onpage(0);
    expect(probe.connection.query).toBe(before);
    expect(sent(probe)[1]).toEqual(
      expect.objectContaining({ draw: "2", start: "0" }),
    );
  });
  it("gives the answered query again after a cancel returns to it (CONN-33)", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    expect(probe.connection.query).toEqual(full({ ...Q0, sort: [codeDesc] }));
    probe.connection.table.oncancel();
    expect(probe.connection.query).toEqual(full(Q0));
    expect(probe.connection.query.sort).toBe(probe.connection.table.sort);
  });
});

// @spec("CONN-47")
describe("CONN-47", () => {
  it("takes a written query with its defaults, not the current values, and sends one request for it", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.query = { limit: 25, search: "b" };
    expect(probe.connection.query).toEqual(full({ limit: 25, search: "b" }));
    expect(probe.connection.table.sort).toEqual([]);
    expect(probe.connection.table.search).toBe("b");
    const requests = sent(probe);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(
      expect.objectContaining({
        draw: "2",
        start: "0",
        length: "25",
        "search[value]": "b",
      }),
    );
    expect(requests[1]).not.toHaveProperty(["order[0][column]"]);
  });
  it("aborts the running request and sends the written one, the offset as given", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    probe.connection.query = { sort: [codeDesc], offset: 7, limit: 10 };
    expect(probe.connection.query).toEqual(
      full({ sort: [codeDesc], offset: 7, limit: 10 }),
    );
    expect(probe.send.mock.calls[1]?.[0].signal.aborted).toBe(true);
    expect(sent(probe)[2]).toEqual(
      expect.objectContaining({
        draw: "3",
        start: "7",
        length: "10",
        "order[0][column]": "1",
        "order[0][dir]": "desc",
      }),
    );
  });
  it("restores the sort of the initial query on a reset after a write", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.query = { sort: [codeDesc], limit: 10 };
    expect(probe.connection.query).toEqual(
      full({ sort: [codeDesc], limit: 10 }),
    );
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onreset();
    expect(probe.connection.query.sort).toEqual(Q0.sort);
    expect(sent(probe)[2]).toEqual(
      expect.objectContaining({
        draw: "3",
        "order[0][column]": "0",
        "order[0][dir]": "asc",
      }),
    );
  });
  it("sends the written query in the JSON form", async () => {
    const probe = mountJson();
    await probe.answer(0, A1());
    probe.connection.query = { limit: 25, search: "b" };
    expect(probe.connection.query).toEqual(full({ limit: 25, search: "b" }));
    expect(probe.send.mock.calls[1]?.[0].request).toEqual(
      expect.objectContaining({
        draw: 2,
        start: 0,
        length: 25,
        search: { value: "b", regex: false },
        order: [],
      }),
    );
  });
});

// @spec("CONN-48")
describe("CONN-48", () => {
  const rows: [string, DataTableQuery][] = [
    ["a sort on code", { sort: [codeAsc], limit: 10 }],
    [
      "a filter on code",
      { filters: { code: { kind: "text", text: "B" } }, limit: 10 },
    ],
  ];
  it.each(rows)(
    "refuses %s: nothing sent, nothing changed, onerror once naming the id",
    async (_row, written) => {
      const probe = mount({ columns: MNoCode });
      await probe.answer(0, A1());
      const before = probe.connection.query;
      expect(before).toEqual(full(Q0));
      probe.connection.query = written;
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
        "code",
      );
      expect(probe.connection.query).toBe(before);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.connection.table.status).toBe("ready");
      expect(probe.connection.table.busy).toBe(false);
    },
  );
  it("leaves a running request running and busy", async () => {
    const probe = mount({ columns: MNoCode });
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    const before = probe.connection.query;
    expect(before).toEqual(full({ ...Q0, offset: 10 }));
    probe.connection.query = { sort: [codeAsc], limit: 10 };
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send.mock.calls[1]?.[0].signal.aborted).toBe(false);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.connection.table.busy).toBe(true);
    expect(probe.connection.query).toBe(before);
  });
});

// @spec("CONN-49")
describe("CONN-49", () => {
  it("does nothing for a copy of the query with a default given as undefined", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    const before = probe.connection.query;
    expect(before).toEqual(full(Q0));
    probe.connection.query = { ...Q0, offset: undefined };
    expect(probe.connection.query).toBe(before);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("does nothing for the same filters in another key order", async () => {
    const name = { kind: "text", text: "a" } as const;
    const code = { kind: "text", text: "b" } as const;
    const probe = mount({ query: { ...Q0, filters: { name, code } } });
    await probe.answer(0, A1());
    const before = probe.connection.query;
    expect(before).toEqual(full({ ...Q0, filters: { name, code } }));
    probe.connection.query = { ...Q0, filters: { code, name } };
    expect(probe.connection.query).toBe(before);
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
  it("does nothing while a request for the same query runs: it is not aborted", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(probe.connection.query).toEqual(full({ ...Q0, offset: 10 }));
    probe.connection.query = { ...Q0, offset: 10 };
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.send.mock.calls[1]?.[0].signal.aborted).toBe(false);
  });
  it("does nothing while failed: reload() is the retry", async () => {
    const probe = mount();
    await probe.fail(0, new Error("down"));
    expect(probe.connection.table.status).toBe("failed");
    expect(probe.connection.query).toEqual(full(Q0));
    probe.connection.query = { ...Q0 };
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.status).toBe("failed");
  });
  it("sends nothing on mount when a first page is given and an effect writes its query at mount", async () => {
    const follow = vi.fn(() => Q0);
    const probe = mount(withAnswer(A1()), undefined, { follow });
    await tick();
    expect(follow).toHaveBeenCalledTimes(1);
    expect(probe.connection.query).toEqual(full(Q0));
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.rows).toBe(D);
  });
});

// @spec("CONN-49")
describe("CONN-49, a query that differs in one field", () => {
  const status = {
    kind: "categorical",
    selected: ["active", "inactive"],
  } as const;
  const name = { kind: "text", text: "a" } as const;
  const base: DataTableQuery = {
    sort: [{ id: "name", direction: "asc" }, codeAsc],
    filters: { status, name },
    search: "x",
    offset: 10,
    limit: 10,
  };
  const rows: [string, Partial<DataTableQuery>][] = [
    [
      "a sort direction",
      { sort: [{ id: "name", direction: "desc" }, codeAsc] },
    ],
    ["the sort's order", { sort: [codeAsc, { id: "name", direction: "asc" }] }],
    [
      "the selected values' order",
      {
        filters: {
          status: { kind: "categorical", selected: ["inactive", "active"] },
          name,
        },
      },
    ],
    [
      "a filter's kind",
      { filters: { status: { kind: "text", text: "active" }, name } },
    ],
    [
      "a filter's text",
      { filters: { status, name: { kind: "text", text: "b" } } },
    ],
    ["the search", { search: "y" }],
    ["the offset", { offset: 20 }],
    ["the limit", { limit: 25 }],
  ];
  it.each(rows)(
    "sends a request for a write that differs in %s",
    async (_row, change) => {
      const probe = mount({ query: base });
      await probe.answer(0, A1());
      expect(probe.connection.query).toEqual(full(base));
      probe.connection.query = { ...base, ...change };
      expect(probe.connection.query).toEqual(full({ ...base, ...change }));
      expect(probe.send).toHaveBeenCalledTimes(2);
    },
  );
});

// @spec("CONN-50")
describe("CONN-50", () => {
  it("does not run the writing effect again on a sort, which stays", async () => {
    wanted.search = "";
    const follow = vi.fn(() => ({ limit: 10, search: wanted.search }));
    const probe = mount({ query: { limit: 10 } }, undefined, { follow });
    await tick();
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    await probe.answer(0, A1());
    probe.connection.table.onsort([codeDesc]);
    await tick();
    expect(follow).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.sort).toEqual([codeDesc]);
    expect(probe.send).toHaveBeenCalledTimes(2);
    // The effect still follows its own state
    wanted.search = "b";
    await tick();
    expect(follow).toHaveBeenCalledTimes(2);
    expect(probe.connection.query).toEqual(full({ limit: 10, search: "b" }));
    expect(sent(probe)[2]).toEqual(
      expect.objectContaining({ draw: "3", "search[value]": "b" }),
    );
  });
  it("calls onerror once for a refused write whose onerror sets state, with no update loop", async () => {
    failures.list = [];
    const onerror = vi.fn((error: unknown) => {
      failures.list.push(error);
    });
    const probe = mount(
      { columns: MNoCode, query: { limit: 10 }, onerror },
      undefined,
      {
        follow: () => ({ sort: [codeAsc], limit: 10 }),
      },
    );
    await tick();
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(failures.list).toHaveLength(1);
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
});

// @spec("CONN-50")
describe("CONN-50, reload() and the intents called from an effect", () => {
  // The probe with an effect of an application's own, whose only state is `wanted.version`: each run hands `act` that
  // version. It stops calling after 8 runs, so an effect that keeps running again ends
  const inApp = (act: (c: Connection<Row>, version: number) => void) => {
    wanted.version = 0;
    let runs = 0;
    return mount({}, undefined, {
      inEffect: (connection) => {
        const { version } = wanted;
        if (++runs <= 8) act(connection, version);
      },
    });
  };
  const trigger = async () => {
    wanted.version += 1;
    await tick();
  };
  it("sends no further request when the answer to a reload() from an effect arrives", async () => {
    const probe = inApp((c) => c.reload());
    await tick();
    // The mount's request and the effect's
    expect(probe.send).toHaveBeenCalledTimes(2);
    await probe.answer(1, A1({ draw: 2 }));
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(2);
    await trigger();
    expect(probe.send).toHaveBeenCalledTimes(3);
  });
  it("sends no further request when a reload() from an effect fails", async () => {
    const probe = inApp((c) => c.reload());
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(2);
    await probe.fail(1, new Error("down"));
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    await trigger();
    expect(probe.send).toHaveBeenCalledTimes(3);
  });
  it("sends one request per trigger for table.onretry() from an effect after a failure, and none when it fails", async () => {
    const probe = inApp((c, version) => {
      if (version > 0) c.table.onretry();
    });
    await probe.fail(0, new Error("down"));
    await trigger();
    expect(probe.send).toHaveBeenCalledTimes(2);
    await probe.fail(1, new Error("down"));
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(2);
    await trigger();
    expect(probe.send).toHaveBeenCalledTimes(3);
  });
  it("runs an effect that calls table.oncancel() once per trigger, not again when the next request starts", async () => {
    const calls = vi.fn();
    const probe = inApp((c, version) => {
      calls();
      if (version > 0) c.table.oncancel();
    });
    await probe.answer(0, A1());
    const shown = probe.connection.query;
    probe.connection.table.onsort([codeDesc]);
    await trigger();
    expect(probe.connection.table.busy).toBe(false);
    expect(probe.connection.query).toBe(shown);
    expect(calls).toHaveBeenCalledTimes(2);
    probe.connection.table.onsort([codeDesc]);
    await tick();
    expect(calls).toHaveBeenCalledTimes(2);
    expect(probe.connection.table.busy).toBe(true);
  });
  // The pager is read outside the effect: reading `connection.pager` there is the application's own read of the answer
  let pager: Connection<Row>["pager"];
  it.each<[string, (c: Connection<Row>, version: number) => void]>([
    ["reload()", (c) => c.reload()],
    ["table.onretry()", (c) => c.table.onretry()],
    ["table.onsearch()", (c, version) => c.table.onsearch(`term ${version}`)],
    ["table.onsort()", (c) => c.table.onsort([codeDesc])],
    ["table.onfilters()", (c) => c.table.onfilters({})],
    ["table.onreset()", (c) => c.table.onreset()],
    ["pager.onpage()", (_c, version) => pager?.onpage(version * 10)],
    ["pager.onsize()", (_c, version) => pager?.onsize(version * 25)],
  ])(
    "sends one request per trigger for %s from an effect, and none for a later sort",
    async (_name, call) => {
      const probe = inApp((c, version) => {
        if (version > 0) call(c, version);
      });
      await probe.answer(0, A1());
      pager = probe.connection.pager;
      await trigger();
      expect(probe.send).toHaveBeenCalledTimes(2);
      // A full page, so no row after it is asked for
      const { limit } = probe.connection.query;
      const data = Array.from({ length: limit ?? 0 }, (_, i) => ({
        id: `r${i}`,
        name: `Row ${i}`,
      }));
      await probe.answer(1, A1({ draw: 2, data }));
      await tick();
      expect(probe.send).toHaveBeenCalledTimes(2);
      probe.connection.table.onsort([codeDesc]);
      await tick();
      expect(probe.send).toHaveBeenCalledTimes(3);
      await trigger();
      expect(probe.send).toHaveBeenCalledTimes(4);
    },
  );
});

// @spec("CONN-51")
describe("CONN-51", () => {
  it("only sets a query written in the script, and mount sends it", () => {
    let atScript: unknown;
    const probe = mount({}, undefined, {
      inScript: (connection) => {
        connection.query = { limit: 25 };
        atScript = { ...connection.query };
      },
    });
    expect(atScript).toEqual(full({ limit: 25 }));
    // One request: the mount's, none from the script
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "1", start: "0", length: "25" }),
    ]);
    expect(sent(probe)[0]).not.toHaveProperty(["order[0][column]"]);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("refuses an unserved query written in the script at mount, not before", () => {
    let atScript: unknown;
    const probe = mount({ columns: MNoCode }, undefined, {
      inScript: (connection: Connection<Row>) => {
        connection.query = { sort: [codeAsc], limit: 10 };
        atScript = { ...connection.query };
      },
    });
    expect(atScript).toEqual(full({ sort: [codeAsc], limit: 10 }));
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "code",
    );
    expect(probe.connection.table.status).toBe("failed");
    expect(probe.send).not.toHaveBeenCalled();
  });
  // Before mount (in the script, or during a server render) reload(), Try again and every intent send nothing: an
  // intent only sets the query, as a write does, and the mount sends it
  it.each<[string, (c: Connection<Row>) => void, Record<string, string>]>([
    ["reload()", (c) => c.reload(), {}],
    ["table.onretry()", (c) => c.table.onretry?.(), {}],
    [
      "table.onsort([code desc])",
      (c) => c.table.onsort?.([codeDesc]),
      { "order[0][column]": "1", "order[0][dir]": "desc" },
    ],
    [
      "table.onsearch('b')",
      (c) => c.table.onsearch?.("b"),
      { "search[value]": "b" },
    ],
    ["table.onreset()", (c) => c.table.onreset?.(), {}],
  ])(
    "sends nothing for %s in the script, and mount sends the query it set",
    (_row, act, fields) => {
      const probe = mount({}, undefined, { inScript: act });
      expect(sent(probe)).toEqual([
        expect.objectContaining({ draw: "1", ...fields }),
      ]);
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );
  it("reports a refused intent in the script at mount, not before, and mount sends the query unchanged", () => {
    const probe = mount({ columns: MNoCode }, undefined, {
      inScript: (connection) => connection.table.onsort?.([codeAsc]),
    });
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "code",
    );
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "1" })]);
    expect(probe.connection.table.sort).not.toContainEqual(codeAsc);
  });
  // After unmount nothing is left to show an answer: reload(), Try again and every intent send nothing too
  it.each<[string, (c: Connection<Row>) => void]>([
    ["reload()", (c) => c.reload()],
    ["table.onretry()", (c) => c.table.onretry?.()],
    ["table.onsort([code desc])", (c) => c.table.onsort?.([codeDesc])],
    ["table.onsearch('b')", (c) => c.table.onsearch?.("b")],
    ["table.onreset()", (c) => c.table.onreset?.()],
    ["pager.onpage(10)", (c) => c.pager?.onpage(10)],
  ])(
    "sends nothing and calls no onerror for %s after unmount",
    async (_row, act) => {
      const probe = mount();
      await probe.answer(0, A1());
      const connection = probe.connection;
      probe.unmount();
      act(connection);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );
  // A refused intent after unmount is not reported either: nothing is left to tell
  it.each<[string, (c: Connection<Row>) => void]>([
    [
      "table.onsort([code asc]), code not served",
      (c) => c.table.onsort?.([codeAsc]),
    ],
    ["pager.onpage(-1)", (c) => c.pager?.onpage(-1)],
  ])("calls no onerror for a refused %s after unmount", async (_row, act) => {
    const probe = mount({ columns: MNoCode });
    await probe.answer(0, A1());
    const connection = probe.connection;
    probe.unmount();
    act(connection);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("only sets a query written after unmount", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.unmount();
    probe.connection.query = { limit: 25 };
    expect(probe.connection.query).toEqual(full({ limit: 25 }));
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  // Only a query that breaks its type is stopped then: no column id is checked, as nothing is sent
  it("holds a query written after unmount whose sort names a column no entry serves", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.unmount();
    const written = {
      sort: [{ id: "zzz", direction: "asc" as const }],
      limit: 10,
    };
    probe.connection.query = written;
    expect(probe.connection.query).toEqual(full(written));
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-52")
describe("CONN-52", () => {
  it("drops a given first page for a different query written in the script, and mount sends it as draw 2", () => {
    let atScript: unknown[] = [];
    const probe = mount(withAnswer(A1()), undefined, {
      inScript: (connection) => {
        connection.query = { limit: 10, offset: 10 };
        atScript = [
          connection.table.status,
          connection.table.rows,
          connection.pager,
        ];
      },
    });
    expect(atScript).toEqual(["loading", [], undefined]);
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "2", start: "10", length: "10" }),
    ]);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("keeps a given first page for a refused intent in the script, reports it at mount and sends nothing", () => {
    const probe = mount({ ...withAnswer(A1()), columns: MNoCode }, undefined, {
      inScript: (connection) => connection.table.onsort?.([codeAsc]),
    });
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.send).not.toHaveBeenCalled();
  });
  it("drops a given first page for an intent in the script that changes the query, as for a write", () => {
    const probe = mount(withAnswer(A1()), undefined, {
      inScript: (connection) => connection.table.onsearch?.("b"),
    });
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "2", "search[value]": "b" }),
    ]);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("drops a first page that cannot be read, reports it at mount, and mount sends the written query", () => {
    const probe = mount(withAnswer(null), undefined, {
      inScript: (connection) => {
        connection.query = { limit: 5 };
      },
    });
    expect(probe.connection.query).toEqual(full({ limit: 5 }));
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "2", length: "5" }),
    ]);
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "not an object",
    );
  });
  it("reports no refusal of the initial query once a written query replaced it", () => {
    const probe = mount(
      {
        ...withAnswer(A1()),
        columns: MNoCode,
        query: { sort: [codeAsc], limit: 10 },
      },
      undefined,
      {
        inScript: (connection) => {
          expect(connection.table.status).toBe("failed");
          connection.query = { limit: 10 };
        },
      },
    );
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(probe.onerror).not.toHaveBeenCalled();
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "2" })]);
  });
  it("reports a first page that cannot be read at mount, also when a written query replaced a refused initial one", () => {
    const probe = mount(
      {
        ...withAnswer(null),
        columns: MNoCode,
        query: { sort: [codeAsc], limit: 10 },
      },
      undefined,
      {
        inScript: (connection) => {
          connection.query = { limit: 10 };
        },
      },
    );
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "not an object",
    );
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "2" })]);
  });
  it("reports one fault at mount for an unreadable page under a refused initial query nothing replaced: the refusal", () => {
    const probe = mount({
      ...withAnswer(null),
      columns: MNoCode,
      query: { sort: [codeAsc], limit: 10 },
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "code",
    );
    expect(probe.send).not.toHaveBeenCalled();
  });
  it("keeps the given page for a copy of its query written in the script", () => {
    const probe = mount(withAnswer(A1()), undefined, {
      inScript: (connection) => {
        connection.query = { ...Q0 };
      },
    });
    expect(probe.connection.query).toEqual(full(Q0));
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.send).not.toHaveBeenCalled();
  });
  const rows: [string, unknown][] = [
    ["A1", A1()],
    ["null", null],
  ];
  it.each(rows)(
    "renders the loading state on the server, calling neither send nor onerror: %s",
    async (_row, answer) => {
      const send = vi.fn<ConnectionParamsOptions["send"]>();
      const onerror = vi.fn<ConnectionParamsOptions["onerror"]>();
      let read: unknown;
      const body = await serverBody("ConnectionProbe.svelte", {
        options: { send, onerror, columns: M, query: Q0, answer },
        onconnect: (connection: Connection<Row>) => {
          connection.query = { limit: 10, offset: 10 };
          read = { ...connection.query };
        },
      });
      const target = document.body.appendChild(document.createElement("div"));
      onTestFinished(() => target.remove());
      plant(target, body);
      expect(read).toEqual(full({ limit: 10, offset: 10 }));
      expect(target.textContent).toContain(LOADING);
      expect(target.textContent).not.toContain(FAILED);
      expect(target.querySelector("nav")).toBeNull();
      expect(target.textContent).not.toContain("Row 0");
      expect(send).not.toHaveBeenCalled();
      expect(onerror).not.toHaveBeenCalled();
    },
  );
  // An intent, reload() and a refused intent in the script on the server: neither send nor onerror (CONN-51)
  it("renders on the server with an intent, reload() and a refused intent in the script, calling neither send nor onerror", async () => {
    const send = vi.fn<ConnectionParamsOptions["send"]>();
    const onerror = vi.fn<ConnectionParamsOptions["onerror"]>();
    let read: unknown;
    await serverBody("ConnectionProbe.svelte", {
      options: { send, onerror, columns: MNoCode, query: Q0 },
      onconnect: (connection: Connection<Row>) => {
        connection.table.onsearch?.("b");
        connection.reload();
        connection.table.onsort?.([codeAsc]);
        read = connection.query.search;
      },
    });
    expect(read).toBe("b");
    expect(send).not.toHaveBeenCalled();
    expect(onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-53")
describe("CONN-53", () => {
  const rows: [string, unknown, string][] = [
    [
      "a direction other than asc and desc",
      { sort: [{ id: "name", direction: "asc,(select 1)" }], limit: 10 },
      "sort",
    ],
    ["a sort that is not a list", { sort: "name", limit: 10 }, "sort"],
    [
      "a search that is an object",
      { search: { $ne: "" }, limit: 10 },
      "search",
    ],
    [
      "a filter given as null",
      { filters: { name: null }, limit: 10 },
      "filters",
    ],
    [
      "selected values given as a text",
      {
        filters: { status: { kind: "categorical", selected: "a" } },
        limit: 10,
      },
      "filters",
    ],
    [
      "a text filter whose text is an object",
      { filters: { name: { kind: "text", text: { $ne: "" } } }, limit: 10 },
      "filters",
    ],
    [
      "a filter of an unknown kind",
      { filters: { name: { kind: "regex", selected: [] } }, limit: 10 },
      "filters",
    ],
    [
      "selected values holding a number",
      {
        filters: { status: { kind: "categorical", selected: ["a", 1] } },
        limit: 10,
      },
      "filters",
    ],
    ["filters given as a number", { filters: 5, limit: 10 }, "filters"],
    ...UNCLEAR,
    ["a sort list with a hole", { sort: new Array(1), limit: 10 }, "sort"],
    ["an offset of -1", { offset: -1, limit: 10 }, "offset"],
    ["an offset given as text", { offset: "10", limit: 10 }, "offset"],
    ["a limit of 0", { limit: 0 }, "limit"],
    ["a limit that is not a number", { limit: Number.NaN }, "limit"],
    ["null", null, "not an object"],
    // Two neighbouring fields broken at once: the first in the order sort, filters, search, offset, limit is named
    [
      "a sort and filters both broken",
      { sort: "name", filters: 5, limit: 10 },
      "sort",
    ],
    [
      "filters and a search both broken",
      { filters: 5, search: { $ne: "" }, limit: 10 },
      "filters",
    ],
    [
      "a search and an offset both broken",
      { search: { $ne: "" }, offset: -1, limit: 10 },
      "search",
    ],
    ["an offset and a limit both broken", { offset: -1, limit: 0 }, "offset"],
  ];
  it.each(rows)(
    "refuses %s: nothing sent, nothing changed, onerror once naming the field",
    async (_row, written, field) => {
      const probe = mount();
      await probe.answer(0, A1());
      const before = probe.connection.query;
      expect(before).toEqual(full(Q0));
      probe.connection.query = written as DataTableQuery;
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
        field,
      );
      expect(probe.connection.query).toBe(before);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.connection.table.status).toBe("ready");
    },
  );
  // A page or size the pager's numbers do not allow, which plain JavaScript or a caller's own arithmetic can pass, is
  // refused as a written query with that offset or limit is
  it.each([
    ["pager.onpage(-1)", "offset", (c: Connection<Row>) => c.pager?.onpage(-1)],
    [
      "pager.onpage(1.5)",
      "offset",
      (c: Connection<Row>) => c.pager?.onpage(1.5),
    ],
    ["pager.onsize(0)", "limit", (c: Connection<Row>) => c.pager?.onsize(0)],
    [
      "pager.onsize(NaN)",
      "limit",
      (c: Connection<Row>) => c.pager?.onsize(Number.NaN),
    ],
    // No page given (plain JavaScript): not the first page
    [
      "pager.onpage(undefined)",
      "offset",
      (c: Connection<Row>) => c.pager?.onpage(undefined as unknown as number),
    ],
    [
      "pager.onpage(null)",
      "offset",
      (c: Connection<Row>) => c.pager?.onpage(null as unknown as number),
    ],
    [
      "pager.onsize(undefined)",
      "limit",
      (c: Connection<Row>) => c.pager?.onsize(undefined as unknown as number),
    ],
  ])(
    "refuses %s as a written %s is: nothing sent, the query and the pager kept, no alert",
    async (_row, field, act) => {
      const probe = mount();
      await probe.answer(0, A1());
      const before = probe.connection.query;
      const pager = { ...probe.connection.pager };
      act(probe.connection);
      await tick();
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toBe(
        `The query has a ${field} its type does not allow.`,
      );
      expect(probe.connection.query).toBe(before);
      expect({ ...probe.connection.pager }).toEqual(pager);
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(probe.connection.table.status).toBe("ready");
      expect(document.querySelector('[role="alert"]')).toBeNull();
    },
  );
  it("takes a query with every field at its emptiest, and one with sort and search given as null", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    expect(probe.connection.query).toEqual(full(Q0));
    const emptiest: DataTableQuery = {
      sort: [],
      filters: {
        status: { kind: "categorical", selected: [] },
        name: { kind: "text", text: "" },
      },
      search: "",
      offset: 0,
      limit: 10,
    };
    probe.connection.query = emptiest;
    expect(probe.connection.query).toEqual(emptiest);
    probe.connection.query = {
      sort: null,
      search: null,
      offset: null,
      limit: 25,
    } as unknown as DataTableQuery;
    expect(probe.connection.query).toEqual(full({ limit: 25 }));
    expect(probe.send).toHaveBeenCalledTimes(3);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("changes nothing and calls no onerror for a refused write after unmount", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.unmount();
    const before = probe.connection.query;
    expect(before).toEqual(full(Q0));
    probe.connection.query = { limit: -5 };
    expect(probe.connection.query).toBe(before);
    expect(probe.onerror).not.toHaveBeenCalled();
    expect(probe.send).toHaveBeenCalledTimes(1);
  });
  it("keeps a given first page for a refused write in the script and reports it at mount", () => {
    const probe = mount(withAnswer(A1()), undefined, {
      inScript: (connection) => {
        connection.query = { limit: -5 };
      },
    });
    expect(probe.connection.query).toEqual(full(Q0));
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });
  it("reports at mount, in order, an unreadable first page and each refused write in the script", () => {
    const probe = mount(withAnswer(null), undefined, {
      inScript: (connection) => {
        connection.query = { limit: -5 };
        connection.query = { offset: -1, limit: 10 };
      },
    });
    expect(probe.errorsAtConnect()).toBe(0);
    expect(
      probe.onerror.mock.calls.map(([error]) => (error as Error).message),
    ).toEqual([
      expect.stringContaining("not an object"),
      expect.stringContaining("limit"),
      expect.stringContaining("offset"),
    ]);
    expect(probe.send).not.toHaveBeenCalled();
  });
  it("reports a refusal written in the script at mount, keeping the query", () => {
    let atScript: unknown;
    const probe = mount({}, undefined, {
      inScript: (connection) => {
        connection.query = { limit: -5 };
        atScript = connection.query;
      },
    });
    expect(atScript).toEqual(full(Q0));
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).message).toContain(
      "limit",
    );
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "1", length: "10" }),
    ]);
  });
  it("calls no onerror for a refused write during a server render", async () => {
    const send = vi.fn<ConnectionParamsOptions["send"]>();
    const onerror = vi.fn<ConnectionParamsOptions["onerror"]>();
    let read: unknown;
    await serverBody("ConnectionProbe.svelte", {
      options: { send, onerror, columns: M, query: Q0 },
      onconnect: (connection: Connection<Row>) => {
        connection.query = { limit: -5 };
        read = { ...connection.query };
      },
    });
    expect(read).toEqual(full(Q0));
    expect(send).not.toHaveBeenCalled();
    expect(onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-54")
describe("CONN-54", () => {
  // The table's alert tells the two apart by its text: the invalid-input alert where the refused field is one of the
  // table's props (sort, search, filters), the failed notice where it is not (the limit)
  const INVALID = "This table cannot be shown.";
  const FAILED = "The data could not be loaded.";
  const rows: [string, unknown, string, string][] = [
    [
      "a direction other than asc and desc",
      { sort: [{ id: "name", direction: "asc,(select 1)" }], limit: 10 },
      "sort",
      INVALID,
    ],
    [
      "a search that is an object",
      { search: { $ne: "" }, limit: 10 },
      "search",
      INVALID,
    ],
    ["a sort that is not a list", { sort: "name", limit: 10 }, "sort", INVALID],
    [
      "a filter given as null",
      { filters: { name: null }, limit: 10 },
      "filters",
      INVALID,
    ],
    ["a limit of 0", { limit: 0 }, "limit", FAILED],
    // A query that is no object is named as such, as createConnectionRequest and a written query name it
    ["null", null, "not an object", FAILED],
    ["a number", 5, "not an object", FAILED],
    ["a text", "limit=10", "not an object", FAILED],
    ["a list", [], "not an object", FAILED],
  ];
  it.each(NULLS)("starts from a query with %s as without it", (_row, query) => {
    const probe = mount({ query: query as unknown as DataTableQuery });
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  // The refusal createConnectionRequest throws for the same query, with the same columns (CONN-54's closing sentence)
  const thrownFor = (query: unknown): string => {
    try {
      createConnectionRequest({ columns: M }, query as DataTableQuery);
    } catch (error) {
      return (error as Error).message;
    }
    throw new Error("could not check: createConnectionRequest threw nothing");
  };
  it.each(rows)(
    "refuses an initial query with %s: nothing sent, failed, onerror once at mount, and again on reload()",
    (_row, query, field, alert) => {
      const probe = mount({ query: query as DataTableQuery });
      expect(probe.errorsAtConnect()).toBe(0);
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      const message = (probe.onerror.mock.calls[0]?.[0] as Error).message;
      expect(message).toContain(field);
      expect(message).toBe(thrownFor(query));
      expect(probe.send).not.toHaveBeenCalled();
      expect(probe.connection.table.status).toBe("failed");
      expect(document.querySelector('[role="alert"]')?.textContent).toContain(
        alert,
      );
      // Read as given, its defaults filled; a query that is no object is held as the empty one
      expect(probe.connection.query).toEqual(
        full(
          (typeof query === "object" && query !== null && !Array.isArray(query)
            ? query
            : {}) as DataTableQuery,
        ),
      );
      probe.connection.reload();
      expect(probe.onerror).toHaveBeenCalledTimes(2);
      expect(probe.send).not.toHaveBeenCalled();
    },
  );
  it("an initial query refused for its offset alone is repaired by a sort, which starts at 0: one request, no new onerror", () => {
    const probe = mount({
      query: { offset: -1, limit: 10 } as unknown as DataTableQuery,
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onsort([{ id: "name", direction: "asc" }]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(sent(probe)).toEqual([
      expect.objectContaining({ start: "0", length: "10" }),
    ]);
  });
  it("an initial query that is no object is replaced by a valid query written after mount: one request, no new onerror", () => {
    const probe = mount({ query: null as unknown as DataTableQuery });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.query = { limit: 25 };
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "1", length: "25" }),
    ]);
  });
  it("takes a valid query written in the script over a refused initial one", () => {
    const probe = mount(
      { query: { sort: "name", limit: 10 } as unknown as DataTableQuery },
      undefined,
      {
        inScript: (connection) => {
          connection.query = { limit: 25 };
        },
      },
    );
    expect(probe.connection.query).toEqual(full({ limit: 25 }));
    expect(probe.onerror).not.toHaveBeenCalled();
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "1", length: "25" }),
    ]);
  });
  it("drops a given first page and its refused query for a valid query written in the script", () => {
    const probe = mount(
      {
        ...withAnswer(A1()),
        query: { search: { $ne: "" }, limit: 10 } as unknown as DataTableQuery,
      },
      undefined,
      {
        inScript: (connection) => {
          connection.query = { limit: 10 };
        },
      },
    );
    expect(probe.onerror).not.toHaveBeenCalled();
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "2" })]);
  });
  it("takes a valid query written after mount over a refused initial one, and a page change after it", async () => {
    const probe = mount({
      query: {
        filters: { name: null },
        limit: 10,
      } as unknown as DataTableQuery,
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.query = { limit: 10 };
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "1" })]);
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    expect(sent(probe)[1]).toEqual(
      expect.objectContaining({ draw: "2", start: "10" }),
    );
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });
  it("takes a Reset and a valid write over refused filters given as a list, whose text equals no filters", () => {
    const probe = mount({
      query: { filters: [], limit: 10 } as unknown as DataTableQuery,
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onreset();
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "1" })]);
    const other = mount({
      query: { filters: [], limit: 10 } as unknown as DataTableQuery,
    });
    other.connection.query = { limit: 10 };
    expect(other.connection.query).toEqual(full({ limit: 10 }));
    expect(sent(other)).toEqual([expect.objectContaining({ draw: "1" })]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(other.onerror).toHaveBeenCalledTimes(1);
  });
  it("restores no sort on a reset when the initial sort was refused", () => {
    const probe = mount({
      query: { sort: "name", limit: 10 } as unknown as DataTableQuery,
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onreset();
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "1" })]);
    expect(sent(probe)[0]).not.toHaveProperty(["order[0][column]"]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });
  it("restores no sort on a reset when the initial sort names a column twice", () => {
    const probe = mount({
      query: {
        sort: [
          { id: "name", direction: "asc" },
          { id: "name", direction: "desc" },
        ],
        limit: 10,
      },
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onreset();
    expect(probe.connection.query).toEqual(full({ limit: 10 }));
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "1" })]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });
  it("clears a refused filter on a reset, which sends the valid initial sort", () => {
    const nameAsc: DataTableSortEntry = { id: "name", direction: "asc" };
    const probe = mount({
      query: {
        sort: [nameAsc],
        filters: { name: null },
        limit: 10,
      } as unknown as DataTableQuery,
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onreset();
    expect(probe.connection.query).toEqual(
      full({ sort: [nameAsc], limit: 10 }),
    );
    expect(sent(probe)).toEqual([
      expect.objectContaining({
        draw: "1",
        "order[0][column]": "0",
        "order[0][dir]": "asc",
      }),
    ]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });
  it("starts failed with a given first page whose query breaks its type, and reports it at mount", () => {
    let atScript: unknown;
    const probe = mount(
      {
        ...withAnswer(A1()),
        query: { search: { $ne: "" }, limit: 10 } as unknown as DataTableQuery,
      },
      undefined,
      {
        inScript: (connection) => {
          atScript = connection.table.status;
        },
      },
    );
    expect(atScript).toBe("failed");
    expect(probe.errorsAtConnect()).toBe(0);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      INVALID,
    );
    expect(document.body.textContent).not.toContain("Row 0");
    probe.connection.reload();
    expect(probe.onerror).toHaveBeenCalledTimes(2);
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.status).toBe("failed");
  });
  it("keeps the server's alert through hydration for such a query with a first page, reporting it once in the browser", async () => {
    const options = () => ({
      send: vi.fn<ConnectionParamsOptions["send"]>(),
      onerror: vi.fn<ConnectionParamsOptions["onerror"]>(),
      columns: M,
      query: { search: { $ne: "" }, limit: 10 } as unknown as DataTableQuery,
      answer: A1(),
    });
    const server = options();
    const body = await serverBody("ConnectionProbe.svelte", {
      options: server,
      onconnect: () => undefined,
    });
    const target = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => target.remove());
    plant(target, body);
    const kept = target.querySelector('[role="alert"]');
    expect(kept?.textContent).toContain(INVALID);
    expect(target.textContent).not.toContain("Row 0");
    const browser = options();
    const app = hydrate(Probe, {
      target,
      props: { options: browser, onconnect: () => undefined },
    });
    onTestFinished(() => unmount(app));
    await tick();
    expect(target.querySelector('[role="alert"]')).toBe(kept);
    expect(browser.onerror).toHaveBeenCalledTimes(1);
    expect(browser.send).not.toHaveBeenCalled();
    expect(server.onerror).not.toHaveBeenCalled();
    expect(server.send).not.toHaveBeenCalled();
  });
});

// @spec("CONN-59")
describe("CONN-59", () => {
  it("gives onerror a QueryRefusal for a written query whose sort is 'id'", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.query = {
      sort: "id",
      limit: 10,
    } as unknown as DataTableQuery;
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect((probe.onerror.mock.calls[0]?.[0] as Error).name).toBe(
      "QueryRefusal",
    );
  });
});

it("sends a query that `onerror` writes for a write refused in the script once", () => {
  const probe = mount(
    {},
    (connection) => (connection.query = { ...Q0, search: "right" }),
    {
      inScript: (connection) => {
        connection.query = { ...Q0, limit: 0 };
      },
    },
  );
  expect(probe.onerror).toHaveBeenCalledTimes(1);
  expect(
    probe.send.mock.calls.map(([{ request }]) => request.get("search[value]")),
  ).toEqual(["right"]);
  expect(probe.send.mock.calls[0]?.[0].signal.aborted).toBe(false);
});
