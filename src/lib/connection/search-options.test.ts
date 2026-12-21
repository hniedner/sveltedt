import { describe, expect, it } from "vitest";
import {
  A1,
  M,
  mount,
  mountJson,
  Q0,
} from "../../../test/connection-harness.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import type { DataTableSearchOption } from "../types.ts";
import { createConnectionRequest, isQueryRefusal } from "./index.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

// The tests of the search options in the helper (#1736): declared, held in the query, handed to `send`.
const mode: DataTableSearchOption = {
  id: "mode",
  label: "Matching",
  choices: [
    { value: "plain", label: "Plain" },
    { value: "ranked", label: "Ranked" },
  ],
};
const scope: DataTableSearchOption = {
  id: "scope",
  label: "Scope",
  choices: [
    { value: "all", label: "All fields" },
    { value: "name", label: "Name only" },
  ],
};
const searchOptions = [mode, scope];
const DEFAULTS = { mode: "plain", scope: "all" };
// A value the types forbid, as plain JavaScript or text parsed from an address gives it
const untyped = (value: unknown) => value as Readonly<Record<string, string>>;
const sent = (probe: ReturnType<typeof mount>) =>
  probe.send.mock.calls.map(([call]) => Object.fromEntries(call.request));

// @spec("SOPT-01")
describe("search options: without searchOptions nothing changes", () => {
  it("holds no searchSettings, offers none on the table and sends the request createConnectionRequest builds", async () => {
    const probe = mount({ query: { ...Q0, search: "b" } });
    expect(probe.connection.query).not.toHaveProperty("searchSettings");
    expect(probe.connection.table.searchSettings).toBeUndefined();
    expect(probe.connection.table.searchOptions).toBeUndefined();
    expect(probe.send.mock.calls[0]?.[0].request.toString()).toBe(
      createConnectionRequest(
        { columns: M },
        { ...Q0, search: "b" },
      ).toString(),
    );
    await probe.answer(0, A1());
    probe.connection.query = { ...Q0, search: "c" };
    expect(probe.connection.query).not.toHaveProperty("searchSettings");
  });
});

// @spec("SOPT-02")
describe("search options: declared, defaults filled", () => {
  it("passes the declared options on and holds every declared id at its first choice", () => {
    const { connection } = mount({ searchOptions });
    expect(connection.table.searchOptions).toEqual(searchOptions);
    expect(connection.query.searchSettings).toEqual(DEFAULTS);
    expect(connection.table.searchSettings).toEqual(DEFAULTS);
  });
  it("takes {} and {mode: first} as the same query: writing the other sends nothing", async () => {
    const probe = mount({ searchOptions });
    await probe.answer(0, A1());
    const before = probe.connection.query;
    expect(before.searchSettings).toEqual(DEFAULTS);
    probe.connection.query = { ...Q0, searchSettings: { mode: "plain" } };
    probe.connection.query = { ...Q0, searchSettings: {} };
    expect(probe.connection.query).toBe(before);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("sends the same request whatever the settings: the helper writes nothing new into it", async () => {
    const probe = mount({
      searchOptions,
      query: { ...Q0, searchSettings: { mode: "ranked" } },
    });
    expect(probe.send.mock.calls[0]?.[0].request.toString()).toBe(
      createConnectionRequest({ columns: M }, Q0).toString(),
    );
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ mode: "plain", scope: "name" });
    expect(probe.send.mock.calls[1]?.[0].request.get("draw")).toBe("2");
    const [first, second] = sent(probe).map(({ draw, ...rest }) => ({
      ...rest,
      draw: draw === undefined ? "missing" : "given",
    }));
    expect(second).toEqual(first);
  });
});

// How a query with settings reaches the helper: as the initial query, written, or through onsearchsettings
type Way = (settings: Readonly<Record<string, string>>) => Promise<{
  probe: ReturnType<typeof mount>;
  sentBefore: number;
}>;
const ways: [string, Way][] = [
  [
    "the initial query",
    (searchSettings) => {
      const probe = mount({ searchOptions, query: { ...Q0, searchSettings } });
      return Promise.resolve({ probe, sentBefore: 0 });
    },
  ],
  [
    "a written query",
    async (searchSettings) => {
      const probe = mount({ searchOptions });
      await probe.answer(0, A1());
      probe.connection.query = { ...Q0, searchSettings };
      return { probe, sentBefore: 1 };
    },
  ],
  [
    "onsearchsettings",
    async (searchSettings) => {
      const probe = mount({ searchOptions });
      await probe.answer(0, A1());
      probe.connection.table.onsearchsettings(searchSettings);
      return { probe, sentBefore: 1 };
    },
  ],
];

// @spec("SOPT-03")
describe.each(ways)("search options: stale values in %s", (_name, way) => {
  it("drops an entry that names no declared option", async () => {
    const { probe } = await way({ ghost: "x", mode: "ranked" });
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
    expect(probe.connection.table.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("takes null as no settings: every option at its first choice, as a field given null takes its default", async () => {
    const { probe } = await way(untyped(null));
    expect(probe.connection.query.searchSettings).toEqual(DEFAULTS);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it("takes a string that is no choice of its option as the first choice", async () => {
    const { probe } = await way({ mode: "ranked", scope: "bogus" });
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
    expect(probe.onerror).not.toHaveBeenCalled();
  });
  it.each([
    ["a string", "ranked"],
    ["a number", 7],
    ["an entry that is no string", { mode: 3 }],
  ])(
    "refuses %s: a QueryRefusal, nothing sent, nothing changed",
    async (_label, bad) => {
      const { probe, sentBefore } = await way(untyped(bad));
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect(isQueryRefusal(probe.onerror.mock.calls[0]?.[0])).toBe(true);
      expect(probe.send).toHaveBeenCalledTimes(sentBefore);
      if (sentBefore > 0)
        expect(probe.connection.query.searchSettings).toEqual(DEFAULTS);
    },
  );
});

// @spec("SOPT-04")
describe("search options: a change", () => {
  it("sends one request from the first row, keeping the sort and the search", async () => {
    const probe = mount({
      searchOptions,
      query: { ...Q0, search: "b", sort: [{ id: "code", direction: "desc" }] },
    });
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(10);
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onsearchsettings({ mode: "ranked" });
    expect(probe.send).toHaveBeenCalledTimes(3);
    expect(sent(probe)[2]).toEqual(
      expect.objectContaining({
        draw: "3",
        start: "0",
        "search[value]": "b",
        "order[0][column]": "1",
        "order[0][dir]": "desc",
      }),
    );
    expect(probe.connection.query).toEqual(
      expect.objectContaining({
        offset: 0,
        search: "b",
        sort: [{ id: "code", direction: "desc" }],
        searchSettings: { mode: "ranked", scope: "all" },
      }),
    );
    expect(probe.connection.table.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
  });
  it("sends nothing for settings equal to the held ones", async () => {
    const probe = mount({ searchOptions });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({});
    probe.connection.table.onsearchsettings({ mode: "plain", scope: "all" });
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// @spec("SOPT-05")
describe("search options: Reset table", () => {
  it("restores the initial settings", async () => {
    const probe = mount({
      searchOptions,
      query: { ...Q0, searchSettings: { mode: "ranked", scope: "name" } },
    });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ mode: "plain" });
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onreset();
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "name",
    });
    expect(probe.connection.table.searchSettings).toEqual({
      mode: "ranked",
      scope: "name",
    });
  });
  it("restores the initial settings normalised: a stale value comes back as the first choice", async () => {
    const probe = mount({
      searchOptions,
      query: {
        ...Q0,
        searchSettings: { ghost: "x", mode: "ranked", scope: "bogus" },
      },
    });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ mode: "plain", scope: "name" });
    await probe.answer(1, A1({ draw: 2 }));
    probe.connection.table.onreset();
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
  });
  it("restores the defaults when the initial settings were refused", () => {
    const probe = mount({
      searchOptions,
      query: { ...Q0, searchSettings: untyped({ mode: 3 }) },
    });
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    probe.connection.table.onsearchsettings({ mode: "ranked" });
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
    probe.connection.table.onreset();
    expect(probe.connection.query.searchSettings).toEqual(DEFAULTS);
    expect(probe.connection.table.searchSettings).toEqual(DEFAULTS);
  });
});

// @spec("SOPT-06")
describe("search options: Cancel", () => {
  it("with an answer on screen rolls the settings back with the rest of the query", async () => {
    const probe = mount({ searchOptions });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ mode: "ranked" });
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
    probe.connection.table.oncancel();
    expect(probe.connection.query.searchSettings).toEqual(DEFAULTS);
    expect(probe.connection.table.searchSettings).toEqual(DEFAULTS);
    expect(probe.send.mock.calls[1]?.[0].signal.aborted).toBe(true);
  });
});

// @spec("SOPT-07")
describe("search options: what send receives", () => {
  it("gets the held query of the request in its context, params form", async () => {
    const probe = mount({ searchOptions });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ mode: "ranked" });
    expect(probe.send.mock.calls[0]?.[0].query).toEqual({
      ...Q0,
      sort: Q0.sort,
      filters: {},
      search: "",
      offset: 0,
      searchSettings: DEFAULTS,
    });
    expect(probe.send.mock.calls[1]?.[0].query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
  });
  it("gets the held query of the request in its context, json form", async () => {
    const probe = mountJson({ searchOptions });
    await probe.answer(0, A1());
    probe.connection.table.onsearchsettings({ scope: "name" });
    expect(probe.send.mock.calls[0]?.[0].query.searchSettings).toEqual(
      DEFAULTS,
    );
    expect(probe.send.mock.calls[1]?.[0].query.searchSettings).toEqual({
      mode: "plain",
      scope: "name",
    });
  });
});

// @spec("SOPT-08")
describe("search options: invalid definitions", () => {
  const ok = (id: string) => ({
    id,
    label: id,
    choices: [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ],
  });
  const rows: [string, unknown][] = [
    ["not a list", { id: "mode" }],
    ["a repeated id", [ok("mode"), ok("mode")]],
    [
      "fewer than two choices",
      [{ ...ok("mode"), choices: [{ value: "a", label: "A" }] }],
    ],
    ["a blank label", [{ ...ok("mode"), label: "  " }]],
    [
      "a repeated choice value",
      [
        {
          ...ok("mode"),
          choices: [
            { value: "a", label: "A" },
            { value: "a", label: "Again" },
          ],
        },
      ],
    ],
  ];
  it.each(rows)(
    "refuses %s at mount as a QueryRefusal and holds no settings",
    (_label, definition) => {
      const probe = mount({
        searchOptions: definition as readonly DataTableSearchOption[],
      });
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      expect(isQueryRefusal(probe.onerror.mock.calls[0]?.[0])).toBe(true);
      expect(probe.connection.query).not.toHaveProperty("searchSettings");
      expect(probe.connection.table.searchSettings).toBeUndefined();
      for (const [call] of probe.send.mock.calls)
        expect(call.query).not.toHaveProperty("searchSettings");
    },
  );
  it("accepts a valid definition: no refusal", () => {
    const probe = mount({ searchOptions: [ok("mode"), ok("scope")] });
    expect(probe.onerror).not.toHaveBeenCalled();
  });
});

// @spec("SOPT-09")
describe("search options: a given first page", () => {
  it.each([
    ["no settings", undefined],
    ["{}", {}],
    ["each first choice written out", DEFAULTS],
  ])(
    "answers the query with %s: no request on mount, the page is kept",
    async (_label, searchSettings) => {
      const probe = mount({
        searchOptions,
        answer: A1(),
        query: { ...Q0, ...(searchSettings && { searchSettings }) },
      });
      await Promise.resolve();
      expect(probe.send).not.toHaveBeenCalled();
      expect(probe.onerror).not.toHaveBeenCalled();
      expect(probe.connection.table.status).toBe("ready");
      expect(probe.connection.query.searchSettings).toEqual(DEFAULTS);
    },
  );
  // The given page is the server load's answer to the initial query, whatever its settings (CONN-52: only a different
  // query written before mount drops it)
  it("answers an initial query whose settings are not the defaults too: no request on mount", () => {
    const probe = mount({
      searchOptions,
      answer: A1(),
      query: { ...Q0, searchSettings: { mode: "ranked" } },
    });
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
  });
  it("drops the given page when settings that differ are written before mount", () => {
    const probe = mount({ searchOptions, answer: A1(), query: Q0 }, undefined, {
      inScript: (connection) => {
        connection.query = { ...Q0, searchSettings: { mode: "ranked" } };
      },
    });
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.send.mock.calls[0]?.[0].query.searchSettings).toEqual({
      mode: "ranked",
      scope: "all",
    });
  });
});
