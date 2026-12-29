import { tick } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  onTestFinished,
  vi,
} from "vitest";
import { inProduction, useConsoleErrors } from "../../../test/console-spy.ts";
import { A1, M, mount, Q0 } from "../../../test/connection-harness.ts";
import { serverBody } from "../../../test/server-html.ts";

// A server that caps the page length by itself answers fewer rows than asked although more follow, and the reader
// never sees the rest. A short page is shown and stays, whatever its cause. In development the helper then asks quietly
// for the one row after it, and a row there that the page does not show is named in the console, once for each table;
// it proves no fault of the server, as a sort with equal values can order two requests differently

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

const missing = (asked: number, received: number, offset: number) =>
  `SvelteDT: this page may leave out rows: ${asked} were asked for and ${received} received, and the server has one at offset ${offset} that the page does not show. Does the server cap "length"? Then offer no larger page size. Or its sort has equal values: end it with a unique column. Shown in development only.`;
let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});
const warnings = (): unknown[] =>
  warn.mock.calls.map(([line]): unknown => line);

const rows = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` }));
// The answer to request `draw`: `count` rows, and a filtered total of `total`
const page = (count: number, total: number | string, draw = 1) =>
  A1({ draw, data: rows(count), recordsFiltered: total });
// The answer to the question for the row after the page: one row, or none
const after = (count: number, draw = 2) =>
  A1({
    draw,
    data: Array.from({ length: count }, (_, i) => ({
      id: `n${i}`,
      name: `Next ${i}`,
    })),
    recordsFiltered: 57,
  });
const query = (offset: number, limit = 10) => ({ ...Q0, offset, limit });
type Mounted = ReturnType<typeof mount>;
const messages = (probe: Mounted) =>
  probe.onerror.mock.calls.map(([error]) => (error as Error).message);
const sent = (probe: Mounted, n: number) =>
  Object.fromEntries(probe.send.mock.calls[n]?.[0].request ?? []);
const calls = (probe: Mounted, count: number) =>
  vi.waitFor(() => expect(probe.send).toHaveBeenCalledTimes(count));
const state = (probe: Mounted) => {
  const { status, busy, rows } = probe.connection.table;
  return { status, busy, rows: rows.length };
};
const shown = (count: number) => ({
  status: "ready",
  busy: false,
  rows: count,
});
// A first page of 9 rows where 10 were asked and 57 counted, with the question after it still unanswered
const asked = async () => {
  const probe = mount();
  await probe.answer(0, page(9, 57));
  await calls(probe, 2);
  return probe;
};

describe("a short page", () => {
  it.each([
    ["one row short", 0, 10, 9, 57],
    ["two rows", 20, 10, 2, 57],
    ["one that ends exactly at the total", 47, 10, 9, 57],
    ["the whole result, smaller than the limit", 0, 25, 10, 20],
    ["the last page", 50, 10, 6, 57],
    ["one with the total as decimal text", 0, 10, 9, "57"],
  ])(
    "is shown at once, and the one row after it is asked for: %s",
    async (_name, offset, limit, count, total) => {
      const probe = mount({ query: query(offset, limit) });
      await probe.answer(0, page(count, total));
      expect(state(probe)).toEqual(shown(count));
      await calls(probe, 2);
      const next = offset + count;
      expect(sent(probe, 1)).toEqual({
        ...sent(probe, 0),
        draw: "2",
        start: String(next),
        length: "1",
      });
      // `send` may build from `query` instead, which therefore says the same
      const [first, second] = probe.send.mock.calls.map(([call]) => call);
      expect(second?.query).toEqual({
        ...first?.query,
        offset: next,
        limit: 1,
      });
      expect(second?.signal.aborted).toBe(false);
      expect(state(probe)).toEqual(shown(count));
      expect(probe.connection.query).toMatchObject({ offset, limit });
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );

  it("stays where there is a row after it, which the console names, once for each table", async () => {
    const probe = mount({ query: query(0, 25) });
    await probe.answer(0, page(25, 100));
    probe.connection.pager?.onpage(25);
    await probe.answer(1, page(10, 100, 2));
    await calls(probe, 3);
    expect(sent(probe, 2)).toMatchObject({ start: "35", length: "1" });
    await probe.answer(2, after(1, 3));
    expect(state(probe)).toEqual(shown(10));
    expect(warnings()).toEqual([missing(25, 10, 35)]);
    expect(probe.onerror).not.toHaveBeenCalled();

    // The next short page asks nothing more
    probe.connection.pager?.onpage(50);
    await probe.answer(3, page(10, 100, 4));
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(4);

    const other = await asked();
    await other.answer(1, after(1));
    expect(warnings()).toEqual([missing(25, 10, 35), missing(10, 9, 9)]);
  });

  it("is named too where the server ignores the length asked for and answers with several rows", async () => {
    const probe = await asked();
    await probe.answer(1, after(10));
    expect(state(probe)).toEqual(shown(9));
    expect(warnings()).toEqual([missing(10, 9, 9)]);
  });

  it("asks nothing in production", async () => {
    await inProduction(async () => {
      const harness = await import("../../../test/connection-harness.ts");
      const probe = harness.mount();
      await probe.answer(0, page(9, 57));
      await tick();
      expect(state(probe)).toEqual(shown(9));
      expect(probe.send).toHaveBeenCalledTimes(1);
      expect(warnings()).toEqual([]);
    });
  });

  it.each([
    [
      "holds only a row the page shows already, as of a server that takes rows out after it cut the page",
      (probe: Mounted) => probe.answer(1, page(1, 57, 2)),
    ],
    [
      "holds a row that cannot be compared",
      (probe: Mounted) =>
        probe.answer(
          1,
          A1({ draw: 2, data: [{ id: 1n }], recordsFiltered: 57 }),
        ),
    ],
    ["holds no row", (probe: Mounted) => probe.answer(1, after(0))],
    [
      "reports an error",
      (probe: Mounted) => probe.answer(1, { ...after(1), error: "boom" }),
    ],
    ["cannot be read", (probe: Mounted) => probe.answer(1, null)],
    ["is rejected", (probe: Mounted) => probe.fail(1, new Error("boom"))],
  ])(
    "has nothing named and nothing asked again where the answer about the row after it %s",
    async (_name, settle) => {
      const probe = await asked();
      await settle(probe);
      await tick();
      expect(state(probe)).toEqual(shown(9));
      expect(warnings()).toEqual([]);
      expect(probe.onerror).not.toHaveBeenCalled();
      expect(probe.send).toHaveBeenCalledTimes(2);
    },
  );

  // The page: 9 rows of 10, one taken out after the server cut it, so the row at offset 9 is its last
  const late = (extra: (i: number) => object) =>
    rows(9).map((row, i) => ({ ...row, status: "open", ...extra(i) }));
  it.each<[string, object[], object]>([
    [
      "a field new in every answer, such as a signed address",
      late((i) => ({ photo: `/p/${i}?sig=a${i}` })),
      { id: "r8", name: "Row 8", status: "open", photo: "/p/8?sig=b" },
    ],
    [
      "more fields than the page's rows keep, as after a server render",
      rows(9),
      { id: "r8", name: "Row 8", status: "open", cost: 3 },
    ],
    [
      "its fields in another order",
      late(() => ({})),
      { status: "open", name: "Row 8", id: "r8" },
    ],
    [
      "no field that tells the page's rows apart",
      Array.from({ length: 9 }, () => ({ status: "open" })),
      { status: "closed" },
    ],
    [
      "no field in common with them",
      Array.from({ length: 9 }, (_, i) => ({ key: i })),
      { id: "r8" },
    ],
  ])(
    "has nothing named where the row after it is one it shows or may show: %s",
    async (_name, data, found) => {
      const probe = mount();
      await probe.answer(0, A1({ draw: 1, data, recordsFiltered: 57 }));
      await calls(probe, 2);
      await probe.answer(
        1,
        A1({ draw: 2, data: [found], recordsFiltered: 57 }),
      );
      expect(state(probe)).toEqual(shown(9));
      expect(warnings()).toEqual([]);
    },
  );

  it("is named where the row after it shares only what many rows share", async () => {
    const probe = mount();
    await probe.answer(
      0,
      A1({ draw: 1, data: late(() => ({})), recordsFiltered: 57 }),
    );
    await calls(probe, 2);
    const next = { id: "r9", name: "Row 9", status: "open" };
    await probe.answer(1, A1({ draw: 2, data: [next], recordsFiltered: 57 }));
    expect(warnings()).toEqual([missing(10, 9, 9)]);
  });

  it("stays, with nothing reported, where send throws on the question about the row after it", async () => {
    const probe = mount();
    probe.send.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    await probe.answer(0, page(9, 57));
    await calls(probe, 2);
    await tick();
    expect(state(probe)).toEqual(shown(9));
    expect(probe.onerror).not.toHaveBeenCalled();
  });

  it.each([
    ["a page change", (p: Mounted) => p.connection.pager?.onpage(10)],
    ["a page size", (p: Mounted) => p.connection.pager?.onsize(25)],
    [
      "a sort",
      (p: Mounted) =>
        p.connection.table.onsort([{ id: "code", direction: "asc" }]),
    ],
    [
      "a filter",
      (p: Mounted) =>
        p.connection.table.onfilters({ code: { kind: "text", text: "a" } }),
    ],
    ["a search", (p: Mounted) => p.connection.table.onsearch("a")],
    ["a reset", (p: Mounted) => p.connection.table.onreset()],
    [
      "a written query",
      (p: Mounted) => {
        p.connection.query = query(10);
      },
    ],
    ["a reload", (p: Mounted) => p.connection.reload()],
    ["the unmount", (p: Mounted) => p.unmount()],
  ])("is no longer asked about after %s", async (_name, act) => {
    const probe = await asked();
    act(probe);
    expect(probe.send.mock.calls[1]?.[0].signal.aborted).toBe(true);
    await probe.answer(1, after(1));
    expect(probe.onerror).not.toHaveBeenCalled();
  });

  it("is asked about no more after a cancel brings it back; a cancel with nothing to cancel leaves the question", async () => {
    const probe = await asked();
    const [, question] = probe.send.mock.calls.map(([call]) => call.signal);
    probe.connection.table.oncancel();
    expect(question?.aborted).toBe(false);
    probe.connection.pager?.onpage(10);
    expect(question?.aborted).toBe(true);
    probe.connection.table.oncancel();
    await tick();
    expect(state(probe)).toEqual(shown(9));
    expect(probe.send).toHaveBeenCalledTimes(3);
    await probe.answer(1, after(1));
    expect(warnings()).toEqual([]);
  });

  it("of one row is shown and not asked about: with one row, nothing tells which of its fields is its own", async () => {
    const probe = mount();
    await probe.answer(0, page(1, 57));
    await tick();
    expect(state(probe)).toEqual(shown(1));
    expect(probe.send).toHaveBeenCalledTimes(1);
  });

  it("is not asked about beside a load that onerror starts at mount", async () => {
    const probe = mount(
      { answer: page(9, 57), searchOptions: "none" as never },
      (connection) => connection.reload(),
    );
    await tick();
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(sent(probe, 0)).toMatchObject({ start: "0", length: "10" });
  });

  it("is asked about after mount where the server render gave it, never during that render", async () => {
    const send = vi.fn(() => new Promise<never>(() => {}));
    const onerror = vi.fn();
    const body = await serverBody("ConnectionProbe.svelte", {
      options: {
        send,
        onerror,
        columns: M,
        query: Q0,
        answer: page(9, 57),
      },
      onconnect: () => undefined,
    });
    expect(body).toContain("Row 8");
    expect(send).not.toHaveBeenCalled();

    const probe = mount({ answer: page(9, 57) });
    onTestFinished(probe.unmount);
    await calls(probe, 1);
    expect(state(probe)).toEqual(shown(9));
    expect(sent(probe, 0)).toMatchObject({
      draw: "2",
      start: "9",
      length: "1",
    });
    await probe.answer(0, after(1));
    expect(state(probe)).toEqual(shown(9));
    expect(warnings()).toEqual([missing(10, 9, 9)]);
  });

  // Guards, green before the change, but for the short last page, which the first form refused
  it.each([
    ["a full page", 0, 10, 57],
    ["a full last page", 50, 7, 57],
    ["a whole result smaller than the limit", 0, 4, 4],
    ["no rows within the total", 20, 0, 57],
    ["a full page with the total as decimal text", 0, 10, "57"],
  ])("is not what %s is: nothing more is asked", async (_n, at, count, of) => {
    const probe = mount({ query: query(at) });
    await probe.answer(0, page(count, of));
    await tick();
    expect(state(probe)).toEqual(shown(count));
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(probe.onerror).not.toHaveBeenCalled();
    expect(warnings()).toEqual([]);
  });

  it("is not asked about where the answer reports its own error, or its request was superseded", async () => {
    const failed = mount();
    await failed.answer(0, { ...page(3, 57), error: "boom" });
    expect(messages(failed)).toEqual(["The answer reports an error."]);
    expect(failed.send).toHaveBeenCalledTimes(1);

    const superseded = mount();
    superseded.connection.reload();
    await superseded.answer(0, page(3, 57));
    expect(superseded.send).toHaveBeenCalledTimes(2);
  });
});

// A count kept from before, or one of the page's own rows, ends the pager early: the reader cannot reach the rest
describe("a filtered total below the rows that came", () => {
  const low = (total: number, received: number, offset: number) =>
    `SvelteDT: recordsFiltered is ${total}, but the page at offset ${offset} has ${received} rows. The pager ends at that count, so rows after it cannot be reached. Does the server count too few? Then send the number of all rows that match. Or does it ignore "start"? Then answer with the rows from there on. Shown in development only.`;

  it.each([
    ["on the first page, one row over", 0, 10, 9],
    ["on a page across the total", 10, 10, 18],
    ["on a page past the total", 20, 10, 18],
    ["of 0", 0, 1, 0],
  ])(
    "is named in the console, once for each table, and the page stays: %s",
    async (_name, offset, count, total) => {
      const probe = mount({ query: query(offset) });
      await probe.answer(0, page(count, total));
      expect(state(probe)).toEqual(shown(count));
      expect(warnings()).toEqual([low(total, count, offset)]);
      probe.connection.reload();
      await probe.answer(1, page(count, total, 2));
      expect(warnings()).toHaveLength(1);
      expect(probe.send).toHaveBeenCalledTimes(2);
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["the first page", 0],
    ["a later page", 20],
  ])("is not what an empty result is: %s", async (_name, offset) => {
    const probe = mount({ query: query(offset) });
    await probe.answer(0, page(0, 0));
    expect(state(probe)).toEqual(shown(0));
    expect(warnings()).toEqual([]);
  });

  it("is not named in production", async () => {
    await inProduction(async () => {
      const harness = await import("../../../test/connection-harness.ts");
      const probe = harness.mount();
      await probe.answer(0, page(10, 9));
      expect(state(probe)).toEqual(shown(10));
      expect(warnings()).toEqual([]);
    });
  });
});

// A server that ignores `length`: its rows are drawn as they come, as before 1.5.0, and its developer is told
describe("an answer with more rows than the limit", () => {
  const surplus = (limit: number, received: number, offset: number) =>
    `SvelteDT: ${limit} rows were asked for at offset ${offset} and ${received} received. The table draws them all, and the pager counts ${limit} to a page. Does the server ignore "length"? Then let it answer with that many rows at most. Shown in development only.`;

  it.each([
    ["one over, on the first page", 0, 11, 57],
    ["every row there is", 0, 57, 57],
    ["every row there is, on a later page", 20, 57, 57],
    ["over it on a page past the total", 60, 11, 57],
  ])(
    "is drawn whole and named in the console, once for each table: %s",
    async (_name, offset, count, total) => {
      const probe = mount({ query: query(offset) });
      await probe.answer(0, page(count, total));
      expect(state(probe)).toEqual(shown(count));
      expect(probe.connection.pager).toMatchObject({
        offset,
        limit: 10,
        total,
      });
      probe.connection.reload();
      await probe.answer(1, page(count, total, 2));
      expect(state(probe)).toEqual(shown(count));
      expect(warnings()).toEqual([surplus(10, count, offset)]);
      expect(probe.send).toHaveBeenCalledTimes(2);
      expect(probe.onerror).not.toHaveBeenCalled();
    },
  );

  it("is drawn whole after Try again", async () => {
    const probe = mount();
    await probe.answer(0, { ...page(57, 57), error: "boom" });
    expect(probe.connection.table.status).toBe("failed");
    probe.connection.table.onretry();
    await probe.answer(1, page(57, 57, 2));
    expect(state(probe)).toEqual(shown(57));
  });

  it("is drawn whole as a first answer from the server render too, and named at mount", () => {
    const probe = mount({ answer: page(11, 57) });
    expect(state(probe)).toEqual(shown(11));
    expect(warnings()).toEqual([surplus(10, 11, 0)]);
    expect(probe.send).not.toHaveBeenCalled();
    expect(probe.onerror).not.toHaveBeenCalled();
  });

  it("is not named in production", async () => {
    await inProduction(async () => {
      const harness = await import("../../../test/connection-harness.ts");
      const probe = harness.mount();
      await probe.answer(0, page(57, 57));
      expect(state(probe)).toEqual(shown(57));
      expect(warnings()).toEqual([]);
    });
  });
});
