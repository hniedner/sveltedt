import { DEV } from "esm-env";
import { flushSync, hydrate, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import RowsPage from "../../test/RowsPage.svelte";
import { fixture } from "../../test/rows-flag.svelte.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { mountSync, press, unmountAll } from "../../test/props.svelte.ts";
import { plant, serverBody } from "../../test/server-html.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableProps, DataTableStatus } from "./types.ts";

// A large page's frames and the waits for them are fake here: Vitest's fake timers also fake requestAnimationFrame
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
// Props change and clicks go through flushSync, never Testing Library's `rerender` and `fireEvent`, which await Svelte's
// tick(): under `experimental.async` it races frames and timers, hangs under fake timers and leaves callbacks of its own
afterEach(unmountAll);

interface Item {
  id: string;
}

// `count` rows with ids `<prefix>1` to `<prefix>count`, in that order
function make(prefix: string, count: number, from = 1): Item[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${from + index}`,
  }));
}
const cellText = (row: Element): string =>
  [...row.querySelectorAll("td")].at(-1)?.textContent.trim() ?? "";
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

// The text of the last cell of each body row drawn in the element, top to bottom: the row ids, as the id column follows
// the control columns of selection and detail (a tag read, as the spec's Queries allow; a role query over 600 rows is
// too slow in the simulated DOM)
function drawnIds(root: ParentNode): string[] {
  return (
    [...root.querySelectorAll("tbody tr")]
      .map((row) => cellText(row))
      // The one row of an empty table holds its message, which is no row of the given rows
      .filter((text) => text !== "No data.")
  );
}
const drawn = (root: ParentNode): string => runs(drawnIds(root));

// Records every body row added to the element from now on, also inside an added subtree (a mount adds the table whole),
// as a browser does work for each: the rows drawn and then removed again in the same flush are seen here, and not in
// the DOM read right after the change. Read right after the change and again once the frames have run, so a later part
// that adds a row twice, or adds one again, is seen too; every watch stops after its test
const watching: MutationObserver[] = [];
afterEach(() => {
  for (const observer of watching.splice(0)) observer.disconnect();
});
function watchAdded(root: Element) {
  const added: string[] = [];
  const collect = (records: MutationRecord[]): void => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        const rows = node.matches("tr") ? [node] : [];
        for (const row of [...rows, ...node.querySelectorAll("tr")])
          if (row.closest("tbody") && cellText(row) !== "No data.")
            added.push(cellText(row));
      }
  };
  const observer = new MutationObserver(collect);
  observer.observe(root, { childList: true, subtree: true });
  watching.push(observer);
  return {
    // The ids of the rows added since the watch began, sorted, as a run list
    ids: (): string => {
      collect(observer.takeRecords());
      return runs([...added].sort(byNumber));
    },
  };
}
const byNumber = (a: string, b: string): number =>
  a.localeCompare(b, "en", { numeric: true });
// The rows drawn after a change that were not drawn before it: the only rows the change may add
const newRows = (before: string[], after: string[]): string => {
  const had = new Set(before);
  return runs(after.filter((id) => !had.has(id)).sort(byNumber));
};

// Every frame and timer of the table has run
const frames = () => vi.runAllTimersAsync();

// @spec("ROWS-03")
describe("ROWS-03", () => {
  it.each<{
    name: string;
    before: Item[];
    // The rows are there at the mount, with the watch installed before it, not given to a mounted empty table
    mount?: true;
    status?: DataTableStatus;
    then: Item[];
    right: string;
    once: number;
  }>([
    {
      name: "a mount with 250 rows draws 250 at once",
      before: [],
      mount: true,
      then: make("a", 250),
      right: ids(make("a", 250)),
      once: 250,
    },
    {
      name: "a mount with 251 rows draws the first 100",
      before: [],
      mount: true,
      then: make("a", 251),
      right: ids(make("a", 100)),
      once: 251,
    },
    {
      name: "100 rows drawn at once and 250 rows with new ids come at once: 350",
      before: make("a", 100),
      then: [...make("a", 100), ...make("b", 250)],
      right: ids([...make("a", 100), ...make("b", 250)]),
      once: 350,
    },
    {
      name: "350 rows and 250 rows with new ids come at once: 600",
      before: make("a", 350),
      then: [...make("a", 350), ...make("b", 250)],
      right: ids([...make("a", 350), ...make("b", 250)]),
      once: 600,
    },
    {
      name: "350 rows and 251 rows with new ids: the 350 and the first 100 new rows",
      before: make("a", 350),
      then: [...make("a", 350), ...make("b", 251)],
      right: ids([...make("a", 350), ...make("b", 100)]),
      once: 601,
    },
    {
      name: "600 rows that come back from the failed state are new rows: the first 100",
      before: make("a", 600),
      status: "failed",
      then: make("a", 600),
      right: ids(make("a", 100)),
      once: 600,
    },
  ])("draws $name", async ({ before, mount, status, then, right, once }) => {
    // The first part is read at once; the parts that follow come with the frames, and each new row is added once
    const parts = async (
      container: Element,
      watch: ReturnType<typeof watchAdded>,
      seen: string[],
    ): Promise<void> => {
      // The change adds only the new rows among those drawn: not every new row, to remove all but the first part again
      expect(drawn(container)).toBe(right);
      expect(watch.ids()).toBe(newRows(seen, drawnIds(container)));
      await frames();
      expect(drawn(container)).toBe(ids(then));
      expect(watch.ids()).toBe(newRows(seen, drawnIds(container)));
      expect(drawnIds(container)).toHaveLength(once);
    };
    const target = document.body.appendChild(document.createElement("div"));
    if (mount) {
      // A mount, watched from before it: the table is added whole, as a browser does work for each row of it
      const watch = watchAdded(target);
      const { container } = mountSync(
        DataTable<Item>,
        { ...base, rows: then },
        target,
      );
      await parts(container, watch, []);
      return;
    }
    const { container, rerender } = mountSync(
      DataTable<Item>,
      { ...base, rows: before },
      target,
    );
    await frames();
    expect(drawn(container)).toBe(ids(before));
    if (status) {
      rerender({ status });
      expect(drawn(container)).toBe(ids([]));
    }
    const seen = drawnIds(container);
    const watch = watchAdded(container);
    rerender({ rows: then, status: "ready" });
    await parts(container, watch, seen);
  });

  // Each part after a frame, well before the 100 ms of a page that gives none: Vitest's fake frames come every 16 ms,
  // and 17 ms runs a frame and the part it starts
  it("draws a mount of 600 rows 100 at first, 350 after one frame and 600 after the next", async () => {
    const { container } = mountSync(DataTable<Item>, {
      ...base,
      rows: make("a", 600),
    });
    expect(drawn(container)).toBe(ids(make("a", 100)));
    await vi.advanceTimersByTimeAsync(17);
    expect(drawn(container)).toBe(ids(make("a", 350)));
    await vi.advanceTimersByTimeAsync(17);
    expect(drawn(container)).toBe(ids(make("a", 600)));
  });

  // A hidden page gets no frame: the next part comes from a timer
  it("draws the first 100 of 251 rows in a page that gives no frame, and 251 after 100 ms", async () => {
    const frame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 0);
    try {
      const { container } = mountSync(DataTable<Item>, {
        ...base,
        rows: make("a", 251),
      });
      expect(drawn(container)).toBe(ids(make("a", 100)));
      await vi.advanceTimersByTimeAsync(99);
      expect(drawn(container)).toBe(ids(make("a", 100)));
      await vi.advanceTimersByTimeAsync(1);
      expect(drawn(container)).toBe(ids(make("a", 251)));
    } finally {
      frame.mockRestore();
    }
  });

  // Each part is one step, whichever of the frame and the 100 ms timer comes first: a page whose frames come late, run
  // by hand
  describe("on a page whose frames come late", () => {
    let late: ReturnType<typeof handFrames>;
    beforeEach(() => {
      late = handFrames();
    });
    afterEach(() => late.restore());

    it("draws 1000 rows 100 at first, 350 after a frame at 10 ms, and 600 at 110 ms with no further frame, not before", async () => {
      const { container } = mountSync(DataTable<Item>, {
        ...base,
        rows: make("a", 1000),
      });
      expect(drawn(container)).toBe(ids(make("a", 100)));
      await vi.advanceTimersByTimeAsync(10);
      late.run();
      await vi.advanceTimersByTimeAsync(0);
      expect(drawn(container)).toBe(ids(make("a", 350)));
      await vi.advanceTimersByTimeAsync(99);
      expect(drawn(container)).toBe(ids(make("a", 350)));
      await vi.advanceTimersByTimeAsync(1);
      expect(drawn(container)).toBe(ids(make("a", 600)));
    });

    it("draws 1000 rows 100 at first, and 350 when a frame and the 100 ms timer come at the same moment, until the next frame", async () => {
      // Started before the mount, so at 100 ms the frame runs first and the part it starts waits behind the timer
      setTimeout(() => late.run(), 100);
      const { container } = mountSync(DataTable<Item>, {
        ...base,
        rows: make("a", 1000),
      });
      expect(drawn(container)).toBe(ids(make("a", 100)));
      await vi.advanceTimersByTimeAsync(100);
      expect(drawn(container)).toBe(ids(make("a", 350)));
      await vi.advanceTimersByTimeAsync(50);
      expect(drawn(container)).toBe(ids(make("a", 350)));
      late.run();
      await vi.advanceTimersByTimeAsync(0);
      expect(drawn(container)).toBe(ids(make("a", 600)));
    });
  });
});

// Frames that come only when the test runs them: `run` runs every frame callback requested and not cancelled, as one
// frame of a browser runs them all
function handFrames() {
  const pending = new Map<number, FrameRequestCallback>();
  let last = 0;
  const request = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((callback) => {
      pending.set(++last, callback);
      return last;
    });
  const cancel = vi
    .spyOn(window, "cancelAnimationFrame")
    .mockImplementation((id) => void pending.delete(id));
  return {
    pending: (): number => pending.size,
    run: (): void => {
      const now = [...pending.values()];
      pending.clear();
      for (const callback of now) callback(performance.now());
    },
    restore: (): void => {
      request.mockRestore();
      cancel.mockRestore();
    },
  };
}

// A mount of 600 rows, its first part drawn and no frame run yet
function mountedInParts() {
  const mounted = mountSync(DataTable<Item>, { ...base, rows: make("a", 600) });
  // The precondition of ROWS-05 and ROWS-06: the rows are being added in parts
  expect(drawn(mounted.container)).toBe(ids(make("a", 100)));
  return mounted;
}

// @spec("ROWS-05")
describe("ROWS-05", () => {
  // `frame`: the rows drawn one frame after the change, which an older list's part left running would overtake
  it.each([
    {
      name: "400 rows with other new ids",
      then: make("b", 400),
      right: make("b", 100),
      frame: make("b", 350),
    },
    {
      name: "the first 300 of the 600",
      then: make("a", 300),
      right: make("a", 300),
      frame: make("a", 300),
    },
    {
      name: "the 600 and 300 rows with new ids",
      then: [...make("a", 600), ...make("c", 300)],
      right: make("a", 200),
      frame: make("a", 450),
    },
  ])(
    "ends with exactly the newest rows drawn when rows becomes $name",
    async ({ then, right, frame }) => {
      const { container, rerender } = mountedInParts();
      const seen = drawnIds(container);
      const added = watchAdded(container);
      rerender({ rows: then });
      expect(drawn(container)).toBe(ids(right));
      expect(added.ids()).toBe(newRows(seen, drawnIds(container)));
      await vi.advanceTimersByTimeAsync(17);
      expect(drawn(container)).toBe(ids(frame));
      await frames();
      expect(drawn(container)).toBe(ids(then));
      expect(added.ids()).toBe(newRows(seen, drawnIds(container)));
    },
  );
});

// @spec("ROWS-06")
describe("ROWS-06", () => {
  const errors = useConsoleErrors();

  // Timers and animation frames both: a callback left behind is counted by getTimerCount
  it("leaves no timer or animation frame callback pending after an unmount right after the first part, and none runs later", async () => {
    const { container, unmount: remove } = mountedInParts();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    remove();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(0);
    // After the microtasks too, where a part's timer would start
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    await frames();
    expect(errors()).toEqual([]);
  });

  it("leaves no timer or animation frame callback pending after an unmount once the first frame came", async () => {
    // Frames run by hand, so the unmount falls between a frame and the part it starts
    const pending: FrameRequestCallback[] = [];
    const frame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => pending.push(callback));
    try {
      const { unmount: remove } = mountedInParts();
      await vi.advanceTimersByTimeAsync(0);
      expect(pending).toHaveLength(1);
      pending[0]?.(0);
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      remove();
      expect(vi.getTimerCount()).toBe(0);
      await frames();
      expect(errors()).toEqual([]);
    } finally {
      frame.mockRestore();
    }
  });

  it("leaves no timer or animation frame callback pending after an unmount that follows a part the 100 ms timer added", async () => {
    const late = handFrames();
    try {
      const { container, unmount: remove } = mountedInParts();
      // No frame came: the timer added the second part
      await vi.advanceTimersByTimeAsync(100);
      expect(drawn(container)).toBe(ids(make("a", 350)));
      expect(late.pending()).toBeGreaterThan(0);
      remove();
      expect([late.pending(), vi.getTimerCount()]).toEqual([0, 0]);
      late.run();
      await frames();
      expect(errors()).toEqual([]);
    } finally {
      late.restore();
    }
  });
});

// ROWS-07 and ROWS-08's change: the 600 rows a1..a600 and 400 rows with new ids, one new row after each of the
// first 400 of the 600
const interleaved = (): Item[] => [
  ...make("a", 400).flatMap((row, index) => [row, ...make("b", 1, index + 1)]),
  ...make("a", 200, 401),
];
// The rows of `list` that are drawn right after the change: the 600 and the first 100 new ones, in the given order
const firstPart = (list: Item[]): Item[] =>
  list.filter(
    (row) => row.id.startsWith("a") || Number(row.id.slice(1)) <= 100,
  );
// The body's row elements by the id in their last cell
const elementsOf = (root: ParentNode): Map<string, Element> =>
  new Map(
    [...root.querySelectorAll("tbody tr")].map((row) => [cellText(row), row]),
  );

// @spec("ROWS-07")
describe("ROWS-07", () => {
  it("keeps each of 600 drawn rows as the same element, removes none and keeps the given order at each step while 400 new rows come in parts", async () => {
    const { container, rerender } = mountSync(DataTable<Item>, {
      ...base,
      rows: make("a", 600),
    });
    await frames();
    expect(drawn(container)).toBe(ids(make("a", 600)));
    const before = elementsOf(container);
    expect(before.size).toBe(600);
    const removed: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) removed.push(...record.removedNodes);
    });
    observer.observe(container.querySelector("tbody") as Element, {
      childList: true,
      subtree: true,
    });
    const then = interleaved();
    // Each step: the 600 are the elements they were, none was removed, and the drawn rows are given rows in order
    const check = (expected: Item[]): void => {
      removed.push(
        ...observer.takeRecords().flatMap((r) => [...r.removedNodes]),
      );
      expect(removed.map((node) => node.nodeName)).toEqual([]);
      const now = elementsOf(container);
      const replaced = [...before].filter(([id, row]) => now.get(id) !== row);
      expect(replaced.map(([id]) => id)).toEqual([]);
      expect(drawn(container)).toBe(ids(expected));
    };
    try {
      rerender({ rows: then });
      // More than one part: 700 of the 1000 right after the change
      check(firstPart(then));
      for (
        let frame = 0;
        frame < 10 && elementsOf(container).size < 1000;
        frame++
      ) {
        await vi.advanceTimersByTimeAsync(17);
        // The body read once per step: read per row, 1000 reads of 1000 rows ran past the test timeout in CI
        const now = elementsOf(container);
        check(then.filter((row) => now.has(row.id)));
      }
      await frames();
      check(then);
    } finally {
      observer.disconnect();
    }
  });
});

// ROWS-08's selection: the table over 600 rows right after a mount, 100 drawn, where `selected` ids are selected
function mountedSelecting(isSelected: (id: string) => boolean) {
  const onselectpage = vi.fn<(selected: boolean) => void>();
  const view = mountSync(DataTable<Item>, {
    ...base,
    rows: make("a", 600),
    selection: {
      isSelected: ({ row }: { row: Item }) => isSelected(row.id),
      name: ({ row }: { row: Item }) => "Select row " + row.id,
    },
    onselectrow: vi.fn(),
    onselectpage,
  });
  expect(drawn(view.container)).toBe(ids(make("a", 100)));
  const box = view.container.querySelector(
    "thead input[type=checkbox]",
  ) as HTMLInputElement;
  expect(box.getAttribute("aria-label")).toBe("Select all rows on this page");
  return { ...view, box, onselectpage };
}

// The detail rows (the only rows with an id) and the ids of the data rows drawn
const dataRows = (root: ParentNode): string[] =>
  [...root.querySelectorAll("tbody tr:not([id])")].map(cellText);
const detailRows = (root: ParentNode): Element[] => [
  ...root.querySelectorAll("tbody tr[id]"),
];

// @spec("ROWS-08")
describe("ROWS-08", () => {
  it("states 600 rows displayed while 100 are drawn", () => {
    const { container } = mountSync(DataTable<Item>, {
      ...base,
      rows: make("a", 600),
    });
    expect(drawn(container)).toBe(ids(make("a", 100)));
    expect(
      container
        .querySelector('[aria-live="polite"]:not([role])')
        ?.textContent.trim(),
    ).toBe("600 rows displayed");
  });

  it("checks the header box when all 600 rows are selected, and a press asks to clear them", () => {
    const { box, onselectpage } = mountedSelecting(() => true);
    expect(box.checked).toBe(true);
    expect(box.indeterminate).toBe(false);
    press(box);
    expect(onselectpage.mock.calls).toEqual([[false]]);
  });

  it("shows the header box mixed when the 600th row, not drawn yet, is the one not selected, and a press asks to select all", () => {
    const { box, onselectpage } = mountedSelecting((id) => id !== "a600");
    expect(box.checked).toBe(false);
    expect(box.indeterminate).toBe(true);
    press(box);
    expect(onselectpage.mock.calls).toEqual([[true]]);
  });

  it("shows the header box mixed when only the 500 rows not drawn yet are selected, and a press asks to select all", () => {
    const { box, onselectpage } = mountedSelecting(
      (id) => Number(id.slice(1)) > 100,
    );
    expect(box.checked).toBe(false);
    expect(box.indeterminate).toBe(true);
    press(box);
    expect(onselectpage.mock.calls).toEqual([[true]]);
  });

  it("follows each open row with its detail row, named by its button's aria-controls, at each step while 400 new rows come in parts", async () => {
    interface Named extends Item {
      name: string;
    }
    const named = (list: Item[]): Named[] =>
      list.map((row) => ({ ...row, name: row.id }));
    const { container, rerender } = mountSync(DetailTable<Named>, {
      caption: base.caption,
      regionLabel: base.regionLabel,
      columns: [
        { id: "id", label: "Id", value: ({ row }: { row: Named }) => row.id },
      ],
      getRowId: ({ row }: { row: Named }) => row.id,
      rows: named(make("a", 600)),
      detailName: ({ row }: { row: Named }) => "Details for " + row.name,
      // b300 is a new row of the change's second part
      expanded: ["a1", "a600", "b300"],
      onexpand: vi.fn(),
    });
    await frames();
    expect(detailRows(container)).toHaveLength(2);
    // Each open row drawn has its detail row next, the one its button's aria-controls names, and every detail row
    // follows an open row drawn: b300 has none until its row comes
    const check = (): void => {
      const rows = [...container.querySelectorAll("tbody tr")];
      let followed = 0;
      for (const [at, row] of rows.entries()) {
        const controls = row
          .querySelector("button")
          ?.getAttribute("aria-controls");
        if (controls === undefined || controls === null) continue;
        // Named by the open row's id, so a failure shows which row's button is wrong
        expect([cellText(row), rows[at + 1]?.id]).toEqual([
          cellText(row),
          controls,
        ]);
        followed++;
      }
      expect(followed).toBe(detailRows(container).length);
      expect(detailRows(container).length).toBe(
        ["a1", "a600", "b300"].filter((id) => dataRows(container).includes(id))
          .length,
      );
    };
    rerender({ rows: named(interleaved()) });
    check();
    expect(dataRows(container)).not.toContain("b300");
    for (
      let frame = 0;
      frame < 10 && dataRows(container).length < 1000;
      frame++
    ) {
      await vi.advanceTimersByTimeAsync(17);
      check();
    }
    await frames();
    check();
    expect(dataRows(container)).toHaveLength(1000);
    expect(detailRows(container)).toHaveLength(3);
  });
});

// @spec("ROWS-09")
describe("ROWS-09", () => {
  it.each<{ name: string; before?: Item[]; then: Item[]; wait: number }>([
    {
      name: "a mount with 250 rows, drawn at once",
      then: make("a", 250),
      wait: 0,
    },
    {
      name: "100 rows and then 250 rows with new ids, drawn at once",
      before: make("a", 100),
      then: [...make("a", 100), ...make("b", 250)],
      wait: 0,
    },
    // Two frames: 17 ms runs a frame and the part it starts; 100 + 250 + 250, so the last part ends on the last row
    {
      name: "a mount with 600 rows, drawn after two frames",
      then: make("a", 600),
      wait: 34,
    },
  ])(
    "leaves no timer or animation frame callback pending once all rows are drawn: $name",
    async ({ before, then, wait }) => {
      const { container, rerender } = mountSync(DataTable<Item>, {
        ...base,
        rows: before ?? then,
      });
      if (before) {
        await frames();
        rerender({ rows: then });
      }
      await vi.advanceTimersByTimeAsync(wait);
      expect(drawn(container)).toBe(ids(then));
      // A new count after mount starts the live count's settle delay (A11Y-05), which ends 400 ms later
      expect(vi.getTimerCount()).toBe(before ? 1 : 0);
      await vi.advanceTimersByTimeAsync(400);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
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
  fixture.second = false;
  fixture.fresh = false;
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
  const headers = [...element.querySelectorAll('tbody th[scope="row"]')];
  expect(headers).toHaveLength(600);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    app = hydrate(RowsPage, { target: element });
    flushSync();
    await frames();
    return {
      element,
      sent,
      headers,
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

describe("scroll anchoring, which would follow a kept row down the page while rows come in above it (#1848)", () => {
  const sortable = [
    { ...base.columns[0], sortable: ["asc", "desc"] },
  ] as const satisfies DataTableProps<Item>["columns"];
  const by = (direction: "asc" | "desc") =>
    ({
      ...base,
      columns: sortable,
      onsort: () => undefined,
      sort: [{ id: "id", direction }],
    }) satisfies DataTableProps<Item>;
  const anchor = (root: Element): string =>
    root.querySelector("table")!.style.overflowAnchor;

  it("is off from the first to the last part of another query's rows, and on again two frames later", async () => {
    const kept = make("z", 10);
    const { container, rerender } = mountSync(DataTable<Item>, {
      ...by("asc"),
      rows: kept,
    });
    await frames();
    expect(anchor(container)).toBe("");
    rerender({ ...by("desc"), rows: [...make("a", 600), ...kept] });
    const steps = [
      [container.querySelectorAll("tbody tr").length, anchor(container)],
    ];
    for (let n = 0; n < 3; n++) {
      await vi.advanceTimersByTimeAsync(17);
      steps.push([
        container.querySelectorAll("tbody tr").length,
        anchor(container),
      ]);
    }
    expect(steps).toEqual([
      [110, "none"],
      [360, "none"],
      [610, "none"],
      [610, "none"],
    ]);
    await frames();
    expect(anchor(container)).toBe("");
  });

  it("stays on when rows of the same query change, and is on again when another query's rows give way to these", async () => {
    const { container, rerender } = mountSync(DataTable<Item>, {
      ...by("asc"),
      rows: make("a", 10),
    });
    await frames();
    rerender({ ...by("asc"), rows: make("a", 20) });
    expect(anchor(container)).toBe("");
    rerender({ ...by("desc"), rows: make("b", 600) });
    expect(anchor(container)).toBe("none");
    rerender({ ...by("desc"), rows: make("b", 20) });
    await frames();
    expect(anchor(container)).toBe("");
  });
});

// @spec("ROWS-04")
describe("ROWS-04", () => {
  // A server bundle that resolves the `browser` condition, as a Cloudflare Workers build does: esm-env's BROWSER is true
  // there, and there is no document and no window (without the condition esm-env would read the missing window)
  it("holds the 600 rows in a server render whose bundle resolves the browser condition, with no document", async () => {
    vi.useRealTimers();
    vi.stubGlobal("document", undefined);
    vi.stubGlobal("window", undefined);
    let body: string;
    try {
      body = await serverBody("RowsPage.svelte", {}, [
        "workerd",
        "worker",
        "browser",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
    const element = document.body.appendChild(document.createElement("div"));
    target = element;
    plant(element, body);
    expect(drawn(element)).toBe(ids(make("r", 600)));
  });

  it("keeps each row element the server sent through hydration, and its row header cell, adding and removing none", async () => {
    const { element, sent, headers, console } = await hydrated();
    const after = [...element.querySelectorAll("tbody tr")];
    expect(after).toHaveLength(600);
    for (const [at, row] of sent.entries()) expect(after[at]).toBe(row);
    for (const [at, cell] of headers.entries())
      expect(after[at].querySelector('th[scope="row"]')).toBe(cell);
    expect(console).toEqual([]);
  });

  it("draws 100 rows of a second table that the page mounts after hydration, and 600 once the frames have run", async () => {
    const { element, sent } = await hydrated();
    fixture.second = true;
    flushSync();
    expect(drawn(table(element, "table-2"))).toBe(ids(make("r", 100)));
    await frames();
    expect(drawn(table(element, "table-2"))).toBe(ids(make("r", 600)));
    // The first table is as it was
    const first = [...table(element, "table-1").querySelectorAll("tbody tr")];
    expect(first).toHaveLength(600);
    for (const [at, row] of sent.entries()) expect(first[at]).toBe(row);
  });

  it("adds a hydrated table's next 600 rows with new ids in parts: 100 right after the change, 600 once the frames have run", async () => {
    const { element } = await hydrated();
    const seen = drawnIds(table(element, "table-1"));
    const added = watchAdded(table(element, "table-1"));
    fixture.fresh = true;
    flushSync();
    expect(drawn(table(element, "table-1"))).toBe(ids(make("n", 100)));
    expect(added.ids()).toBe(
      newRows(seen, drawnIds(table(element, "table-1"))),
    );
    await frames();
    expect(drawn(table(element, "table-1"))).toBe(ids(make("n", 600)));
    expect(added.ids()).toBe(
      newRows(seen, drawnIds(table(element, "table-1"))),
    );
  });
});
