import { render } from "@testing-library/svelte";
import { hydrate, tick, unmount } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import Probe from "../../../test/ConnectionProbe.svelte";
import PerUserProbe from "../../../test/PerUserProbe.svelte";
import {
  A1,
  A1without,
  D,
  M,
  mount,
  Q0,
} from "../../../test/connection-harness.ts";
import { plant, serverBody } from "../../../test/server-html.ts";
import type { ConnectionParamsOptions } from "./index.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

// The options a test builds, with `answer` added (given as the value passed, `undefined` included)
const withAnswer = <Options extends object>(
  options: Options,
  answer: unknown,
): Options => ({ ...options, answer });

const FAILED = "The data could not be loaded.";
const MNoCode = M.map((column, i) =>
  i === 1 ? { data: column.data, name: column.name } : column,
);
// The pairs of a request, as the test compares them
const pairs = (request: URLSearchParams | undefined) =>
  Object.fromEntries(request ?? []);
// What the page shows: the names in its body rows and the pager's line
// The Name cell of each body row (Status shows the name too, so only the first cell is read)
const names = (root: ParentNode = document.body): string[] =>
  [...root.querySelectorAll("tbody tr")]
    .map((tr) => tr.querySelector("td")?.textContent.trim() ?? "")
    .filter((text) => /^Row \d+$/.test(text));
const line = (root: ParentNode = document.body): string =>
  [...root.querySelectorAll("nav span")]
    .map((span) => span.textContent.trim())
    .filter((text) => text.startsWith("Showing"))
    .join("");
const NAMES = D.map((row) => row.name);
const PAGER_LINE =
  "Showing 1 to 10 of 57 rows (filtered from 1,000 total rows)";

// @spec("CONN-39")
describe("CONN-39", () => {
  it("reads a count of -0, which JSON can hold, as 0", () => {
    const { connection } = mount(
      withAnswer(
        { query: Q0 },
        { data: [], ...JSON.parse('{"recordsFiltered":-0,"recordsTotal":-0}') },
      ),
    );
    expect(Object.is(connection.pager?.total, 0)).toBe(true);
    expect(Object.is(connection.pager?.unfilteredTotal, 0)).toBe(true);
  });
  const rows: [string, unknown, number][] = [
    ["A1, Q0", A1(), 0],
    ["A1 with draw 7, Q0", A1({ draw: 7 }), 0],
    [
      "A1 with the counts as text, Q0",
      A1({ recordsFiltered: "57", recordsTotal: "1000" }),
      0,
    ],
    ["A1 with draw 'abc', Q0", A1({ draw: "abc" }), 0],
    ["A1, Q0 with offset 20", A1(), 20],
  ];
  it.each(rows)(
    "starts ready with the given page and the pager of its totals, sending nothing: %s",
    (_row, answer, offset) => {
      const { send, onerror, connection } = mount(
        withAnswer({ query: { ...Q0, offset } }, answer),
      );
      const { table, pager } = connection;
      expect(table.rows).toBe(D);
      expect([table.status, table.busy]).toEqual(["ready", false]);
      expect({
        offset: pager?.offset,
        limit: pager?.limit,
        total: pager?.total,
        unfilteredTotal: pager?.unfilteredTotal,
      }).toEqual({ offset, limit: 10, total: 57, unfilteredTotal: 1000 });
      expect(document.querySelector("nav")).not.toBeNull();
      expect(send).not.toHaveBeenCalled();
      expect(onerror).not.toHaveBeenCalled();
    },
  );
  it("loads on mount, as without it, when answer is given as undefined", () => {
    const { send, onerror, connection } = mount(withAnswer({}, undefined));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0].request.get("draw")).toBe("1");
    expect(connection.table.status).toBe("loading");
    expect(connection.pager).toBeUndefined();
    expect(onerror).not.toHaveBeenCalled();
  });
});

// @spec("CONN-40")
describe("CONN-40", () => {
  // The request of Q0 as a probe without `answer` sends it, with its draw
  const q0 = (draw: string) => ({
    ...pairs(mount().send.mock.calls[0]?.[0]?.request),
    draw,
  });
  const sent = (probe: ReturnType<typeof mount>) =>
    probe.send.mock.calls.map(([call]) => pairs(call.request));
  it("sends draw 2 for the first page change, with its start and the lead sort", () => {
    const probe = mount(withAnswer({}, A1()));
    probe.connection.pager?.onpage(10);
    expect(sent(probe)).toEqual([
      expect.objectContaining({
        draw: "2",
        start: "10",
        length: "10",
        "order[0][column]": "0",
      }),
    ]);
  });
  it("counts on to draw 3 for the next request", async () => {
    const probe = mount(withAnswer({}, A1()));
    probe.connection.pager?.onpage(10);
    await probe.answer(0, A1({ draw: 2 }));
    probe.connection.table.onsort([{ id: "code", direction: "desc" }]);
    expect(sent(probe)).toEqual([
      expect.objectContaining({ draw: "2", start: "10" }),
      expect.objectContaining({
        draw: "3",
        start: "0",
        "order[0][column]": "1",
        "order[0][dir]": "desc",
      }),
    ]);
  });
  it("sends the request of Q0 as draw 2 on reload()", () => {
    const probe = mount(withAnswer({}, A1()));
    probe.connection.reload();
    expect(sent(probe)).toEqual([q0("2")]);
  });
  it("sends nothing on table.oncancel() and stays ready with the given page", () => {
    const probe = mount(withAnswer({}, A1()));
    probe.connection.table.oncancel();
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.table.rows).toBe(D);
  });
  it("returns to the given page's own query on table.oncancel(), with no default in it", () => {
    const sort = [{ id: "code", direction: "desc" }] as const;
    const probe = mount(
      withAnswer(
        { query: { sort, search: "b", offset: 20, limit: 5 } },
        A1({ data: D.slice(0, 5) }),
      ),
    );
    probe.connection.pager?.onpage(25);
    probe.connection.table.oncancel();
    const { table, pager } = probe.connection;
    expect([pager?.offset, pager?.limit]).toEqual([20, 5]);
    expect([table.sort, table.search]).toEqual([sort, "b"]);
    probe.connection.reload();
    expect(sent(probe)[1]).toEqual(
      expect.objectContaining({
        draw: "3",
        start: "20",
        length: "5",
        "search[value]": "b",
        "order[0][column]": "1",
        "order[0][dir]": "desc",
      }),
    );
  });
  it("returns to the given page and its pager on table.oncancel() of the first request", () => {
    const probe = mount(withAnswer({}, A1()));
    probe.connection.pager?.onpage(10);
    probe.connection.table.oncancel();
    expect(sent(probe)).toEqual([expect.objectContaining({ draw: "2" })]);
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.table.rows).toBe(D);
    expect(probe.connection.pager?.offset).toBe(0);
  });
});

// @spec("CONN-41")
describe("CONN-41", () => {
  const codeAsc = { id: "code", direction: "asc" } as const;
  const rows: [
    string,
    unknown,
    Partial<ConnectionParamsOptions>,
    string,
    string | null,
    boolean,
  ][] = [
    [
      "null",
      null,
      {},
      "The answer does not match the request: it is not an object.",
      null,
      true,
    ],
    [
      "A1 without data",
      A1without("data"),
      {},
      "data is not a list.",
      null,
      true,
    ],
    [
      "A1 without recordsTotal",
      A1without("recordsTotal"),
      {},
      "recordsTotal is not a count.",
      null,
      true,
    ],
    [
      "an error answer",
      { error: "SQL near WHERE", errorCode: "E" },
      {},
      "The answer reports an error.",
      "E",
      true,
    ],
    [
      "A1, M without the id of code, sort code asc",
      A1(),
      { columns: MNoCode, query: { ...Q0, sort: [codeAsc] } },
      "code",
      null,
      false,
    ],
    [
      "A1, M without the id of code, a filter on code",
      A1(),
      {
        columns: MNoCode,
        query: { ...Q0, filters: { code: { kind: "text", text: "B" } } },
      },
      "code",
      null,
      false,
    ],
  ];
  it.each(rows)(
    "starts failed with no pager, sends nothing and calls onerror once at mount: %s",
    (_row, answer, options, message, code, served) => {
      const probe = mount(withAnswer(options, answer));
      expect(probe.errorsAtConnect()).toBe(0);
      expect(probe.connection.table.status).toBe("failed");
      expect(probe.connection.pager).toBeUndefined();
      expect(probe.send).not.toHaveBeenCalled();
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      const error: unknown = probe.onerror.mock.calls[0]?.[0];
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain(message);
      if (code !== null) expect(error).toHaveProperty("code", code);
      expect(document.body.textContent).toContain(FAILED);
      expect(document.body.textContent).not.toContain("SQL near WHERE");
      expect(names()).toEqual([]);
      if (served) {
        probe.connection.table.onretry();
        expect(probe.send).toHaveBeenCalledTimes(1);
        expect(probe.send.mock.calls[0]?.[0].request.get("draw")).toBe("2");
      }
    },
  );
});

// What a server render of the probe is given: options with a recording send and onerror
const serverOptions = (answer: unknown) => {
  const send = vi.fn<ConnectionParamsOptions["send"]>();
  const onerror = vi.fn<ConnectionParamsOptions["onerror"]>();
  return {
    send,
    onerror,
    options: withAnswer({ send, onerror, columns: M, query: Q0 }, answer),
  };
};

// @spec("CONN-42")
describe("CONN-42", () => {
  const rows: [string, unknown, boolean, string][] = [
    ["A1", A1(), true, ""],
    ["null", null, false, ""],
    ["an error answer", { error: "SQL near WHERE" }, false, "SQL near WHERE"],
  ];
  it.each(rows)(
    "writes the given page or the failed message, calling neither send nor onerror: %s",
    async (_row, answer, shown, leak) => {
      const { send, onerror, options } = serverOptions(answer);
      const body = await serverBody("ConnectionProbe.svelte", {
        options,
        onconnect: () => undefined,
      });
      const target = document.body.appendChild(document.createElement("div"));
      onTestFinished(() => target.remove());
      plant(target, body);
      expect(names(target)).toEqual(shown ? NAMES : []);
      expect(line(target)).toBe(shown ? PAGER_LINE : "");
      expect(target.textContent.includes(FAILED)).toBe(!shown);
      expect(target.querySelector("nav") === null).toBe(!shown);
      if (leak !== "") expect(target.textContent).not.toContain(leak);
      expect(send).not.toHaveBeenCalled();
      expect(onerror).not.toHaveBeenCalled();
    },
  );
});

// @spec("CONN-43")
describe("CONN-43", () => {
  const rows: [string, unknown, boolean][] = [
    ["A1", A1(), true],
    ["null", null, false],
  ];
  it.each(rows)(
    "keeps the server's elements through hydration and sends nothing: %s",
    async (_row, answer, shown) => {
      const body = await serverBody("ConnectionProbe.svelte", {
        options: serverOptions(answer).options,
        onconnect: () => undefined,
      });
      const target = document.body.appendChild(document.createElement("div"));
      onTestFinished(() => target.remove());
      plant(target, body);
      const node = (): Element | null =>
        target.querySelector(shown ? "tbody tr" : '[role="alert"]');
      const kept = node();
      expect(kept).not.toBeNull();
      const { send, onerror, options } = serverOptions(answer);
      const app = hydrate(Probe, {
        target,
        props: { options, onconnect: () => undefined },
      });
      onTestFinished(() => unmount(app));
      await tick();
      expect(names(target)).toEqual(shown ? NAMES : []);
      expect(line(target)).toBe(shown ? PAGER_LINE : "");
      expect(target.textContent.includes(FAILED)).toBe(!shown);
      expect(node()).toBe(kept);
      expect(send).not.toHaveBeenCalled();
      expect(onerror).toHaveBeenCalledTimes(shown ? 0 : 1);
    },
  );
});

// The guide's advice for a page that stays while its user changes ("The first page from the server")
it.each([
  [true, "shows the next user's first page", []],
  [false, "keeps the rows it has: an answer is read once", NAMES],
])(
  "another user on the same page, the table made anew: %s; it %s",
  async (perUser, _title, shown) => {
    const answerOf = (answer: unknown) =>
      withAnswer(
        {
          send: () => new Promise(() => {}),
          columns: M,
          query: Q0,
          onerror: () => {},
        },
        answer,
      );
    const page = render(PerUserProbe, {
      user: "ann",
      perUser,
      options: answerOf(A1()),
    });
    expect(names()).toEqual(NAMES);
    await page.rerender({
      user: "bob",
      options: answerOf({ data: [], recordsTotal: 0, recordsFiltered: 0 }),
    });
    expect(names()).toEqual(shown);
  },
);
