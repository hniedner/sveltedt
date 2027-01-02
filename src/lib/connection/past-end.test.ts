import { screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { A1, D, M, mount, Q0 } from "../../../test/connection-harness.ts";

// An answer without rows whose filtered total says there are some: the page asked for lies past the last one
const none = (draw: number, recordsFiltered: number) =>
  A1({ draw, data: [], recordsFiltered });
// Whichever words the table has for no rows
const NO_ROWS = /^No (data|matching rows|rows on this page)\.$/;

describe("a page past the last one", () => {
  type Mounted = ReturnType<typeof mount>;
  // What was sent as call `n`, by its pair
  const sent = (probe: Mounted, n: number, key: string) =>
    probe.send.mock.calls[n]?.[0]?.request.get(key);
  // The rows and the pager of A1's 57 rows, then "Last page" pressed while a search that finds 34 still loads
  const pastEnd = async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onsearch("row");
    probe.connection.pager?.onpage(50);
    expect(sent(probe, 2, "start")).toBe("50");
    expect(sent(probe, 2, "search[value]")).toBe("row");
    return probe;
  };

  it("asks for the last page of the new result when the page pressed during a search lies past it", async () => {
    const probe = await pastEnd();
    await probe.answer(2, none(3, 34));
    expect(probe.send).toHaveBeenCalledTimes(4);
    expect(sent(probe, 3, "start")).toBe("30");
    expect(sent(probe, 3, "length")).toBe("10");
    expect(sent(probe, 3, "search[value]")).toBe("row");
    expect(probe.connection.query.offset).toBe(30);
    await probe.answer(
      3,
      A1({ draw: 4, data: D.slice(0, 4), recordsFiltered: 34 }),
    );
    expect(probe.connection.table.rows).toHaveLength(4);
    expect(probe.connection.pager).toMatchObject({ offset: 30, total: 34 });
    expect(probe.onerror).not.toHaveBeenCalled();
  });

  it("keeps the rows on screen and stays busy until that page is there, and never says that there are no rows", async () => {
    const probe = await pastEnd();
    await probe.answer(2, none(3, 34));
    const { table } = probe.connection;
    expect(table.rows).toBe(D);
    expect([table.status, table.busy]).toEqual(["ready", true]);
    expect(screen.queryByText(NO_ROWS)).toBeNull();
  });

  it("returns to the rows on screen and their query on Cancel while that page loads", async () => {
    const probe = await pastEnd();
    await probe.answer(2, none(3, 34));
    probe.connection.table.oncancel();
    expect(probe.send.mock.calls[3]?.[0]?.signal.aborted).toBe(true);
    expect(probe.connection.query).toMatchObject({ offset: 0, search: "" });
    expect(probe.connection.table.busy).toBe(false);
  });

  it.each([
    ["one row left on the page before", 20, 20, "10"],
    ["the total one past a full page", 40, 21, "20"],
    ["a single row", 10, 1, "0"],
  ])(
    "asks for the last page when rows were removed: %s",
    async (_row, offset, total, start) => {
      const probe = mount();
      await probe.answer(0, A1());
      probe.connection.pager?.onpage(offset);
      await probe.answer(1, none(2, total));
      expect(probe.send).toHaveBeenCalledTimes(3);
      expect(sent(probe, 2, "start")).toBe(start);
    },
  );

  it("asks for the last page as the first load of a page kept in an address", async () => {
    const probe = mount({ query: { ...Q0, offset: 400 } });
    await probe.answer(0, none(1, 57));
    expect(sent(probe, 1, "start")).toBe("50");
    expect(probe.connection.table.status).toBe("loading");
    await probe.answer(1, A1({ draw: 2 }));
    expect(probe.connection.table.status).toBe("ready");
    expect(probe.connection.pager?.offset).toBe(50);
  });

  it("starts by loading the last page when the page given from the server lies past it, and never says there are no rows", async () => {
    const probe = mount({
      query: { ...Q0, offset: 400 },
      answer: none(1, 57),
    });
    expect(probe.connection.table.status).toBe("loading");
    expect(screen.queryByText(NO_ROWS)).toBeNull();
    expect(probe.send).toHaveBeenCalledTimes(1);
    expect(sent(probe, 0, "start")).toBe("50");
    await probe.answer(0, A1({ draw: 2 }));
    expect(probe.connection.table.rows).toBe(D);
  });

  // A column map changed in place once the first answer is on screen: the one way a load is refused while a request runs
  it("asks for no last page of a query that is no longer the one held", async () => {
    const columns = M.map((column) => ({ ...column }));
    const probe = mount({ columns });
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(50);
    delete (columns[0] as { id?: string }).id;
    probe.connection.pager?.onpage(10);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    await probe.answer(1, none(2, 34));
    expect(probe.connection.query.offset).toBe(10);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send).toHaveBeenCalledTimes(2);
  });

  // A search engine answers no rows past its window (10,000 rows, say), however many it counts
  it("says of a page without rows within the total that none is shown, until another page is asked for", async () => {
    const line = () =>
      screen
        .getByRole("navigation", { name: "Rows pages" })
        .textContent.match(/Showing [\d,]+ to [\d,]+ of 57 rows/)?.[0];
    const probe = mount();
    await probe.answer(0, A1());
    expect(line()).toBe("Showing 1 to 10 of 57 rows");
    probe.connection.pager?.onpage(20);
    await probe.answer(1, none(2, 57));
    expect(line()).toBe("Showing 0 to 0 of 57 rows");
    expect(probe.connection.pager).toMatchObject({ offset: 20, total: 57 });
    probe.connection.pager?.onpage(10);
    await tick();
    expect(line()).toBe("Showing 11 to 20 of 57 rows");
    await probe.answer(2, A1({ draw: 3 }));
    expect(line()).toBe("Showing 11 to 20 of 57 rows");
  });

  it("does not call the first page of a search that finds nothing an empty page", async () => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.table.onsearch("zz");
    await probe.answer(1, none(2, 0));
    expect(probe.connection.pager).toMatchObject({ offset: 0, total: 0 });
    expect(probe.connection.pager).not.toHaveProperty("emptyPage");
  });

  it("drops the answer to a page when a later page is refused, so its rows never stand under the later page's number", async () => {
    const columns = M.map((column) => ({ ...column }));
    const probe = mount({ columns });
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(50);
    delete (columns[0] as { id?: string }).id;
    probe.connection.pager?.onpage(10);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    expect(probe.send.mock.calls[1]?.[0]?.signal.aborted).toBe(true);
    await probe.answer(1, A1({ draw: 2, data: D.slice(0, 7) }));
    const { table } = probe.connection;
    expect([table.status, table.busy]).toEqual(["failed", false]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
  });

  it("asks only once: a last page that is empty too is shown as it is", async () => {
    const probe = await pastEnd();
    await probe.answer(2, none(3, 34));
    await probe.answer(3, none(4, 12));
    await tick();
    expect(probe.send).toHaveBeenCalledTimes(4);
    expect(probe.connection.table.rows).toEqual([]);
    expect(screen.getByText(NO_ROWS).textContent).toBe("No rows on this page.");
    expect(probe.connection.table.busy).toBe(false);
    expect(probe.connection.pager).toMatchObject({ offset: 30, total: 12 });
    // The total counts no row there, so this is no empty page within it
    expect(probe.connection.pager?.emptyPage).toBeUndefined();
  });

  it.each([
    ["nothing matches", 20, none(2, 0)],
    [
      "the page lies within the total, as past a search engine's window",
      50,
      none(2, 51),
    ],
    ["the page past the total has rows", 60, A1({ draw: 2 })],
  ])("sends no second request when %s", async (_row, offset, body) => {
    const probe = mount();
    await probe.answer(0, A1());
    probe.connection.pager?.onpage(offset);
    await probe.answer(1, body);
    expect(probe.send).toHaveBeenCalledTimes(2);
    expect(probe.connection.table.busy).toBe(false);
    expect(probe.connection.pager?.offset).toBe(offset);
  });
});

it("keeps a search that the application starts as Cancel aborts a request, and can still abort it", async () => {
  const probe = mount();
  await probe.answer(0, A1());
  probe.connection.pager?.onpage(10);
  probe.send.mock.calls[1]?.[0]?.signal.addEventListener("abort", () =>
    probe.connection.table.onsearch("other"),
  );
  probe.connection.table.oncancel();
  expect(probe.connection.query).toMatchObject({ search: "other", offset: 0 });
  expect(probe.connection.table.busy).toBe(true);
  expect(probe.send).toHaveBeenCalledTimes(3);
  probe.connection.table.oncancel();
  expect(probe.send.mock.calls[2]?.[0]?.signal.aborted).toBe(true);
  expect(probe.connection.query.search).toBe("");
});

// An application whose `abort` listener starts a load of its own
describe("a search that the application starts as a new page takes the place of the running request", () => {
  const superseded = async () => {
    const probe = mount();
    await probe.answer(0, A1());
    const { table, pager } = probe.connection;
    pager?.onpage(10);
    probe.send.mock.calls[1]?.[0]?.signal.addEventListener("abort", () =>
      table.onsearch("other"),
    );
    pager?.onpage(20);
    return probe;
  };

  it("is sent once, and the page is not asked for any more", async () => {
    const probe = await superseded();
    expect(
      probe.send.mock.calls.map(([{ query }]) => [query.search, query.offset]),
    ).toEqual([
      ["", 0],
      ["", 10],
      ["other", 0],
    ]);
  });

  it("never shows its rows under a later search", async () => {
    const probe = await superseded();
    const { table } = probe.connection;
    table.onsearch("final");
    const calls = probe.send.mock.calls.map(([{ request }]) => request);
    const other = [{ id: "x", name: "Other" }];
    for (const [n, request] of calls.entries())
      if (request.get("search[value]") === "other")
        await probe.answer(
          n,
          A1({ draw: Number(request.get("draw")), data: other }),
        );
    expect(table.search).toBe("final");
    expect(table.rows).toBe(D);
    expect(table.busy).toBe(true);
  });
});

it("sends once what the application asks for as the development question after a short page is dropped", async () => {
  const probe = mount();
  await probe.answer(0, A1({ data: D.slice(0, 5) }));
  expect(probe.send).toHaveBeenCalledTimes(2);
  probe.send.mock.calls[1]?.[0]?.signal.addEventListener("abort", () =>
    probe.connection.table.onsearch("other"),
  );
  probe.connection.pager?.onpage(10);
  expect(probe.connection.query).toMatchObject({ search: "other", offset: 0 });
  expect(probe.send).toHaveBeenCalledTimes(3);
});

it("keeps loading the page asked for when the application answers the dropped development question with Cancel", async () => {
  const probe = mount();
  await probe.answer(0, A1({ data: D.slice(0, 5) }));
  probe.send.mock.calls[1]?.[0]?.signal.addEventListener("abort", () =>
    probe.connection.table.oncancel(),
  );
  probe.connection.pager?.onpage(10);
  expect(probe.connection.table).toMatchObject({ status: "ready", busy: true });
  expect(probe.connection.query.offset).toBe(10);
});

it("reports the refusal of a changed query before the application hears the abort of the request it replaces", async () => {
  const columns = M.map((column) => ({ ...column }));
  const seen: unknown[] = [];
  const probe = mount({ columns }, ({ table, query }) =>
    seen.push([table.status, query.sort.length]),
  );
  await probe.answer(0, A1());
  probe.connection.pager?.onpage(50);
  probe.send.mock.calls[1]?.[0]?.signal.addEventListener("abort", () =>
    probe.connection.table.onsort([]),
  );
  delete (columns[0] as { id?: string }).id;
  probe.connection.pager?.onpage(10);
  expect(seen).toEqual([["failed", 1]]);
  // The listener's repair is on its way
  expect(probe.connection.table.status).toBe("loading");
  expect(probe.connection.query.sort).toEqual([]);
});

it("does not show an answer whose reading made the application ask for another page", async () => {
  const probe = mount();
  await probe.answer(0, A1());
  probe.connection.pager?.onpage(50);
  await probe.answer(1, {
    ...A1({ draw: 2 }),
    get data() {
      if (probe.connection.query.offset === 50)
        probe.connection.pager?.onpage(10);
      return D.slice(0, 7);
    },
  });
  expect(probe.connection.table.rows).toBe(D);
  expect(probe.connection.table.busy).toBe(true);
  probe.connection.table.oncancel();
  expect(probe.connection.query.offset).toBe(0);
});

it.each([
  ["a replaced request", D, 10],
  ["the dropped development question", D.slice(0, 5), undefined],
])(
  "leaves a late answer of %s unread, so its reading cannot cancel the request that runs",
  async (_which, first, replaced) => {
    const probe = mount();
    await probe.answer(0, A1({ data: first }));
    if (replaced !== undefined) probe.connection.pager?.onpage(replaced);
    expect(probe.send).toHaveBeenCalledTimes(2);
    probe.connection.pager?.onpage(20);
    await probe.answer(1, {
      ...A1({ draw: 2 }),
      get data() {
        probe.connection.table.oncancel();
        return D;
      },
    });
    expect(probe.send.mock.calls[2]?.[0]?.signal.aborted).toBe(false);
    expect(probe.connection.query.offset).toBe(20);
  },
);
