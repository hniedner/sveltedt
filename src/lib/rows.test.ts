import { render } from "@testing-library/svelte";
import { DEV } from "esm-env";
import { flushSync, hydrate, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RowsPage from "../../test/RowsPage.svelte";
import { second } from "../../test/rows-flag.svelte.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { plant, serverBody } from "../../test/server-html.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableProps, DataTableStatus } from "./types.ts";

// The spec's frames and waits for them (section 19) are fake here: Vitest's fake timers also fake requestAnimationFrame
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

interface Item {
  id: string;
}

// `count` rows with ids `<prefix>1` to `<prefix>count`, in that order
function make(prefix: string, count: number, from = 1): Item[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${from + index}`,
  }));
}
const ids = (rows: Item[]): string => runs(rows.map((row) => row.id));

const base: DataTableProps<Item> = {
  rows: [],
  columns: [{ id: "id", label: "Id", value: ({ row }) => row.id }],
  getRowId: ({ row }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
};

// A list of row ids as runs, so a failure shows "a1..a250, b1..b3" and not 600 lines: ids that follow each other by one
// number under one prefix join into one run, so two lists are equal exactly when their ids and order are
function runs(list: string[]): string {
  const out: string[] = [];
  let last: [string, number] | undefined;
  for (const id of list) {
    const [, prefix = id, digits = ""] = /^(\D+)(\d+)$/.exec(id) ?? [];
    const number = Number(digits);
    if (last && last[0] === prefix && last[1] + 1 === number) {
      out[out.length - 1] = `${out[out.length - 1]?.split("..")[0]}..${id}`;
    } else out.push(id);
    last = [prefix, number];
  }
  return `${list.length} rows: ${out.join(", ") || "none"}`;
}

// The text of the first cell of each body row drawn in the element, top to bottom: the row ids (a tag read, as the
// spec's Queries allow; a role query over 600 rows is too slow in the simulated DOM)
function drawn(root: ParentNode): string {
  return runs(
    [...root.querySelectorAll("tbody tr")]
      .map((row) => row.querySelector("td")?.textContent.trim() ?? "")
      // The one row of an empty table holds its message, which is no row of the given rows
      .filter((text) => text !== "No data."),
  );
}

// Every frame and timer of the table has run
const frames = () => vi.runAllTimersAsync();

// @spec("ROWS-03")
describe("ROWS-03", () => {
  it.each<{
    name: string;
    before: Item[];
    status?: DataTableStatus;
    then: Item[];
    right: string;
    once: number;
  }>([
    {
      name: "a mount with 250 rows draws 250 at once",
      before: [],
      then: make("a", 250),
      right: ids(make("a", 250)),
      once: 250,
    },
    {
      name: "a mount with 251 rows draws the first 250",
      before: [],
      then: make("a", 251),
      right: ids(make("a", 250)),
      once: 251,
    },
    {
      name: "350 rows and 250 rows with new ids come at once: 600",
      before: make("a", 350),
      then: [...make("a", 350), ...make("b", 250)],
      right: ids([...make("a", 350), ...make("b", 250)]),
      once: 600,
    },
    {
      name: "350 rows and 251 rows with new ids: the 350 and the first 250 new rows",
      before: make("a", 350),
      then: [...make("a", 350), ...make("b", 251)],
      right: ids([...make("a", 350), ...make("b", 250)]),
      once: 601,
    },
    {
      name: "600 rows that come back from the failed state are new rows: the first 250",
      before: make("a", 600),
      status: "failed",
      then: make("a", 600),
      right: ids(make("a", 250)),
      once: 600,
    },
  ])("draws $name", async ({ before, status, then, right, once }) => {
    const { container, rerender } = render(DataTable<Item>, {
      ...base,
      rows: before,
    });
    await frames();
    expect(drawn(container)).toBe(ids(before));
    if (status) {
      await rerender({ status });
      expect(drawn(container)).toBe(ids([]));
    }
    await rerender({ rows: then, status: "ready" });
    // Right after the update, before any frame
    expect(drawn(container)).toBe(right);
    await frames();
    expect(drawn(container)).toMatch(new RegExp(`^${once} rows`));
    expect(drawn(container)).toBe(ids(then));
  });

  // A hidden page gets no frame: the next part comes from a timer
  it("draws the first 250 of 251 rows in a page that gives no frame, and 251 after 100 ms", async () => {
    const frame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 0);
    try {
      const { container } = render(DataTable<Item>, {
        ...base,
        rows: make("a", 251),
      });
      expect(drawn(container)).toBe(ids(make("a", 250)));
      await vi.advanceTimersByTimeAsync(99);
      expect(drawn(container)).toBe(ids(make("a", 250)));
      await vi.advanceTimersByTimeAsync(1);
      expect(drawn(container)).toBe(ids(make("a", 251)));
    } finally {
      frame.mockRestore();
    }
  });
});

// A mount of 600 rows, its first part drawn and no frame run yet
function mountedInParts() {
  const mounted = render(DataTable<Item>, { ...base, rows: make("a", 600) });
  // The precondition of ROWS-05 and ROWS-06: the rows are being added in parts
  expect(drawn(mounted.container)).toBe(ids(make("a", 250)));
  return mounted;
}

// @spec("ROWS-05")
describe("ROWS-05", () => {
  it.each([
    ["400 rows with other new ids", make("b", 400)],
    ["the first 300 of the 600", make("a", 300)],
  ])(
    "ends with exactly the newest rows drawn when rows becomes %s",
    async (_name, then) => {
      const { container, rerender } = mountedInParts();
      await rerender({ rows: then });
      await frames();
      expect(drawn(container)).toBe(ids(then));
    },
  );
});

// @spec("ROWS-06")
describe("ROWS-06", () => {
  const errors = useConsoleErrors();

  it("leaves no timer or animation frame callback pending after an unmount during the parts, and none runs later", async () => {
    const { container, unmount: remove } = mountedInParts();
    remove();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(0);
    // Timers and animation frames both: a callback left behind is counted here
    expect(vi.getTimerCount()).toBe(0);
    await frames();
    expect(errors()).toEqual([]);
  });
});

// Hydration as ROWS-04 states it: the server's body is put into the document and hydrated in development mode, with
// Svelte's console lines kept
let target: HTMLElement | undefined;
let app: ReturnType<typeof hydrate> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = undefined;
  target = undefined;
  second.on = false;
});

// Hydrates the fixture's server render and runs every frame and timer; returns the document element that holds it, its
// body rows as the server sent them, and every console line Svelte wrote meanwhile
async function hydrated() {
  // Svelte's development mode, in which it reports a hydration mismatch
  expect(DEV).toBe(true);
  // The server's render first: the Vite server it needs does not work under fake timers
  vi.useRealTimers();
  const body = await serverBody("RowsPage.svelte");
  vi.useFakeTimers();
  const element = document.body.appendChild(document.createElement("div"));
  target = element;
  plant(element, body);
  const sent = [...element.querySelectorAll("tbody tr")];
  expect(sent).toHaveLength(600);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    app = hydrate(RowsPage, { target: element });
    flushSync();
    await frames();
    return {
      element,
      sent,
      console: [...warn.mock.calls, ...error.mock.calls],
    };
  } finally {
    warn.mockRestore();
    error.mockRestore();
  }
}

// The wrapper of one of the fixture's tables
const table = (element: Element, name: string): Element =>
  element.querySelector(`[data-instance="${name}"]`) as Element;

// @spec("ROWS-04")
describe("ROWS-04", () => {
  it("keeps each row element the server sent through hydration, adding and removing none", async () => {
    const { element, sent, console } = await hydrated();
    const after = [...element.querySelectorAll("tbody tr")];
    expect(after).toHaveLength(600);
    for (const [at, row] of sent.entries()) expect(after[at]).toBe(row);
    expect(console).toEqual([]);
  });

  it("draws 250 rows of a second table that the page mounts after hydration, and 600 once the frames have run", async () => {
    const { element, sent } = await hydrated();
    second.on = true;
    flushSync();
    expect(drawn(table(element, "table-2"))).toBe(ids(make("r", 250)));
    await frames();
    expect(drawn(table(element, "table-2"))).toBe(ids(make("r", 600)));
    // The first table is as it was
    const first = [...table(element, "table-1").querySelectorAll("tbody tr")];
    expect(first).toHaveLength(600);
    for (const [at, row] of sent.entries()) expect(first[at]).toBe(row);
  });
});
