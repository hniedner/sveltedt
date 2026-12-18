import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import KeyedDetailTable from "../../test/KeyedDetailTable.svelte";
import RowsEffectTable from "../../test/RowsEffectTable.svelte";
import StateTable from "../../test/StateTable.svelte";
import type { DataTableProps } from "./types.ts";

// The focus hand-offs of A11Y-28, A11Y-30 and CHILD-13 must hold however an adopter compiles the component, with
// Svelte's `experimental.async` on or off (#616). Both runs of the gate's test step run this file: vitest.config.ts
// compiles as the repository does, vitest.async.config.ts with async on. These are the simulated-DOM rows of the three
// hand-offs; slow-load.test.ts and child-rows.test.ts keep only the rows that need the default compile's fake clock
// throughout, or that no change of this file's mount reaches.
// No marker: the statements are real-browser ones (site/browser/slow-load.spec.ts, select.spec.ts)

interface Item {
  id: string;
  name: string;
}
const r1: Item = { id: "r1", name: "Beta" };
const r2: Item = { id: "r2", name: "alpha" };
const r3: Item = { id: "r3", name: "Gamma" };
const r4: Item = { id: "r4", name: "Delta" };
const twoRows = [r1, r2];

type Props = Partial<DataTableProps<Item>>;
function state(props: Props): DataTableProps<Item> {
  return {
    rows: twoRows,
    columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
    getRowId: ({ row }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    detailName: ({ row }) => "Details for " + row.name,
    status: "ready",
    busy: false,
    expanded: [],
    onexpand: () => {},
    ...props,
  };
}

const focused = (): Element | null => document.activeElement;
const button = (name: string): HTMLElement =>
  screen.getByRole("button", { name });
const link = (name: string): HTMLElement => screen.getByRole("link", { name });
const tableEl = (): HTMLElement => screen.getByRole("table");
// Mounts the table; a test that needs the fake clock starts it before and returns to the real one before it focuses
// or rerenders: under async Svelte's tick() waits on a race of requestAnimationFrame and setTimeout, which a fake
// clock never ends (measured)
function mount(props: Props) {
  const view = render(DetailTable<Item>, state(props));
  return {
    ...view,
    change: (next: Props): Promise<void> => view.rerender(state(next)),
  };
}

// Every element that takes focus in the container from now on: a focus call on a button that then goes is seen by the
// application as a focus event, and in a browser may scroll
function watchFocusIn(container: HTMLElement): (EventTarget | null)[] {
  const seen: (EventTarget | null)[] = [];
  container.addEventListener("focusin", (e) => seen.push(e.target));
  return seen;
}

// The rows the next change takes out of the body. A move takes a row out and puts it back, so a test asserts its row is
// among them: a change in which rows Svelte moves cannot let the test pass without a move. Read once, after the change
function removedRows(container: HTMLElement): () => Node[] {
  const removed: Node[] = [];
  const keep = (records: MutationRecord[]): void => {
    for (const record of records) removed.push(...record.removedNodes);
  };
  const observer = new MutationObserver(keep);
  observer.observe(container.querySelector("tbody") as Node, {
    childList: true,
  });
  return () => {
    keep(observer.takeRecords());
    observer.disconnect();
    return removed;
  };
}
const rowOf = (element: HTMLElement): Node => element.closest("tr") as Node;

// What the code under test writes to console.error and console.warn while `run` runs (nothing reaches the output)
async function consoleOutput(run: () => Promise<void>): Promise<unknown[]> {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    await run();
    return [...error.mock.calls, ...warn.mock.calls];
  } finally {
    error.mockRestore();
    warn.mockRestore();
  }
}

const oncancel = (): void => {};
const onretry = (): void => {};

// Mounted loading with Cancel shown (after 1 s and 5 s) and focused; the fake clock is back to the real one on return
async function mountCancelFocused(): Promise<ReturnType<typeof mount>> {
  vi.useFakeTimers();
  const table = mount({ status: "loading", rows: [], oncancel });
  await vi.advanceTimersByTimeAsync(6000);
  vi.useRealTimers();
  const cancel = button("Cancel");
  cancel.focus();
  expect(focused()).toBe(cancel);
  return table;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("A11Y-28, a focused Cancel goes", () => {
  const mountLoading = () => mountCancelFocused();

  it.each<[string, Props]>([
    ["ready with two rows", { rows: twoRows }],
    ["stopped", { status: "stopped", rows: [] }],
    ["failed", { status: "failed", rows: [] }],
    ["loading without oncancel", { status: "loading", rows: [] }],
  ])(
    "moves focus to the table without scrolling when the consumer passes %s",
    async (_row, next) => {
      const table = await mountLoading();
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      try {
        await table.change({
          ...next,
          oncancel: next.status === "loading" ? undefined : oncancel,
        });
        expect(focused()).toBe(tableEl());
        expect(tableEl().getAttribute("tabindex")).toBe("-1");
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      } finally {
        focus.mockRestore();
      }
    },
  );

  it("leaves focus alone when a Cancel without focus goes", async () => {
    const table = await mountLoading();
    const outside = document.body.appendChild(document.createElement("button"));
    try {
      outside.focus();
      await table.change({ rows: twoRows, oncancel });
      expect(focused()).toBe(outside);
      expect(tableEl().hasAttribute("tabindex")).toBe(false);
    } finally {
      outside.remove();
    }
  });
});

describe("A11Y-30, a focused Try again goes", () => {
  it.each<[string, "stopped" | "failed", Props]>([
    ["stopped, then loading", "stopped", { status: "loading" }],
    ["failed, then loading", "failed", { status: "loading" }],
    ["stopped, then ready with two rows", "stopped", { rows: twoRows }],
  ])(
    "moves focus to the table without scrolling: %s",
    async (_row, first, next) => {
      const table = mount({ status: first, rows: [], onretry });
      const retry = button("Try again");
      retry.focus();
      expect(focused()).toBe(retry);
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      try {
        await table.change({ rows: [], ...next, onretry });
        expect(focused()).toBe(tableEl());
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      } finally {
        focus.mockRestore();
      }
    },
  );

  it("leaves focus alone when a Try again without focus goes", async () => {
    const table = mount({ status: "stopped", rows: [], onretry });
    const outside = document.body.appendChild(document.createElement("button"));
    try {
      outside.focus();
      await table.change({ status: "loading", rows: [], onretry });
      expect(focused()).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});

describe("CHILD-13, a closing detail row holds focus and its row stays", () => {
  it.each<[string, (string | number)[], string, (string | number)[], string]>([
    ["r1 closes", ["r1"], "Open Beta", [], "Details for Beta"],
    [
      "r1 stays, r2 closes",
      ["r1", "r2"],
      "Open alpha",
      ["r1"],
      "Details for alpha",
    ],
  ])(
    "%s: focus moves to the row's details button",
    async (_row, before, inside, after, name) => {
      const table = mount({ expanded: before });
      link(inside).focus();
      await table.change({ expanded: after });
      expect(focused()).toBe(button(name));
    },
  );

  it("r1's id changes from 7 to '7' as its detail closes: focus moves to Details for Beta", async () => {
    const asNumber = ({ row }: { row: Item }): string | number =>
      row.id === "r1" ? 7 : row.id;
    const asText = ({ row }: { row: Item }): string | number =>
      row.id === "r1" ? "7" : row.id;
    const table = mount({ expanded: [7], getRowId: asNumber });
    link("Open Beta").focus();
    await table.change({ expanded: [], getRowId: asText });
    expect(focused()).toBe(button("Details for Beta"));
  });

  // Svelte's keyed each moves a row's nodes with insertBefore, which drops focus inside them to the page body
  it.each<[string, Item[], Item[]]>([
    ["moved later", [r1, r2], [r2, r1]],
    ["moved earlier", [r2, r3, r1], [r1, r2, r3]],
    ["moved, a row added", [r1, r2], [r2, r4, r1]],
  ])(
    "r1 closes and its row is %s at once: focus moves to Details for Beta",
    async (_row, before, after) => {
      const table = mount({ rows: before, expanded: ["r1"] });
      const details = button("Details for Beta");
      link("Open Beta").focus();
      const removed = removedRows(table.container);
      const seen = watchFocusIn(table.container);
      await table.change({ rows: after, expanded: [] });
      expect(removed(), "could not check: r1's row did not move").toContain(
        rowOf(details),
      );
      expect(focused()).toBe(details);
      // The hand-off before the move, then the return after it
      expect(seen).toEqual([details, details]);
    },
  );

  it("another row's detail closes: focus stays where it is", async () => {
    const table = mount({ expanded: ["r1", "r2"] });
    const inside = link("Open alpha");
    inside.focus();
    await table.change({ expanded: ["r2"] });
    expect(focused()).toBe(inside);
  });

  it("the row goes with its detail: nothing in the table takes focus", async () => {
    const table = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    const seen = watchFocusIn(table.container);
    await table.change({ rows: [r2], expanded: [] });
    expect(seen).toEqual([]);
  });

  it("the application sets expanded [] from its own $effect: focus moves to Details for Beta", async () => {
    const view = render(StateTable<Item>, {
      ...state({ expanded: ["r1"] }),
      onstate: () => {},
    });
    link("Open Beta").focus();
    await view.rerender({ closing: true });
    expect(focused()).toBe(button("Details for Beta"));
  });

  it("the application splices its own rows and sets expanded [] at once: focus moves to Details for alpha", async () => {
    let own: { rows: Item[]; expanded: (string | number)[] } | undefined;
    render(StateTable<Item>, {
      ...state({ expanded: ["r2"] }),
      onstate: (s: NonNullable<typeof own>) => (own = s),
    });
    link("Open alpha").focus();
    own?.rows.splice(0, 1);
    if (own) own.expanded = [];
    await tick();
    expect(focused()).toBe(button("Details for alpha"));
  });

  it.each<[string, () => HTMLElement]>([
    [
      "Details for alpha, a control of another row",
      () => button("Details for alpha"),
    ],
    [
      "a button outside the table",
      () => document.body.appendChild(document.createElement("button")),
    ],
  ])(
    "focus is on %s while r1's detail closes: focus stays and nothing in the table takes it",
    async (_row, place) => {
      const table = mount({ expanded: ["r1"] });
      const outside = place();
      try {
        outside.focus();
        expect(focused()).toBe(outside);
        const seen = watchFocusIn(table.container);
        await table.change({ expanded: [] });
        expect(screen.queryByText("More about Beta")).toBeNull();
        expect(focused()).toBe(outside);
        expect(seen).toEqual([]);
      } finally {
        if (!table.container.contains(outside)) outside.remove();
      }
    },
  );

  it("the input turns invalid while focus is in r1's detail row: nothing in the table takes focus and nothing throws", async () => {
    const table = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    const seen = watchFocusIn(table.container);
    // The fault's own console.error (RND-17) is not the claim here
    const output = await consoleOutput(() =>
      table.change({ columns: [], expanded: ["r1"] }),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "This table cannot be shown.",
    );
    expect(screen.queryByRole("link", { name: "Open Beta" })).toBeNull();
    expect(seen).toEqual([]);
    // Only the fault's own line (RND-17), once: no warning and no second error from the hand-off
    expect(output).toHaveLength(1);
  });

  // Inside a shadow root document.activeElement is the host, so the row that holds focus is found by :focus-within
  it("inside a shadow root: focus moves to Details for Beta", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, {
        target,
        props: state({ expanded: ["r1"] }),
      });
      const shadow = within(target as unknown as HTMLElement);
      shadow.getByRole("link", { name: "Open Beta" }).focus();
      await view.rerender(state({ expanded: [] }));
      expect(target.activeElement).toBe(
        shadow.getByRole("button", { name: "Details for Beta" }),
      );
    } finally {
      host.remove();
    }
  });

  it("inside a shadow root, r1 closes and its row moves later at once: focus moves to Details for Beta", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, {
        target,
        props: state({ expanded: ["r1"] }),
      });
      const shadow = within(target as unknown as HTMLElement);
      shadow.getByRole("link", { name: "Open Beta" }).focus();
      await view.rerender(state({ rows: [r2, r1], expanded: [] }));
      expect(target.activeElement).toBe(
        shadow.getByRole("button", { name: "Details for Beta" }),
      );
    } finally {
      host.remove();
    }
  });
});

describe("a row moves while focus is inside it", () => {
  const moved = [r2, r3, r1];
  const three = [r1, r2, r3];
  const selection = {
    isSelected: () => false,
    name: ({ row }: { row: Item }) => "Select row " + row.name,
  };

  it.each<[string, Props, () => HTMLElement]>([
    ["Details for Beta", {}, () => button("Details for Beta")],
    [
      "the box Select row Beta",
      { selection, onselectrow: () => {}, onselectpage: () => {} },
      () => screen.getByRole("checkbox", { name: "Select row Beta" }),
    ],
    [
      "Open Beta in r1's open detail row",
      { expanded: ["r1"] },
      () => link("Open Beta"),
    ],
  ])(
    "focus is on %s while rows [r1, r2, r3] become [r2, r3, r1]: focus stays on it",
    async (_row, props, find) => {
      const table = mount({ rows: three, ...props });
      const inside = find();
      inside.focus();
      expect(focused()).toBe(inside);
      const removed = removedRows(table.container);
      const seen = watchFocusIn(table.container);
      await table.change({ rows: moved, ...props });
      expect(removed(), "could not check: r1's row did not move").toContain(
        rowOf(button("Details for Beta")),
      );
      expect(focused()).toBe(inside);
      // One focus event: the return after the move
      expect(seen).toEqual([inside]);
    },
  );

  it("r3 goes and r1 moves in the same change, focus on Details for Beta: focus stays on it", async () => {
    const table = mount({ rows: three });
    const details = button("Details for Beta");
    details.focus();
    const removed = removedRows(table.container);
    await table.change({ rows: [r2, r1] });
    expect(removed(), "could not check: r1's row did not move").toContain(
      rowOf(details),
    );
    expect(focused()).toBe(details);
  });

  it("the row with focus goes: focus falls to the page body and nothing in the table takes it", async () => {
    const table = mount({ rows: three });
    button("Details for Beta").focus();
    expect(focused()).toBe(button("Details for Beta"));
    const seen = watchFocusIn(table.container);
    await table.change({ rows: [r2, r3] });
    expect(focused()).toBe(document.body);
    expect(seen).toEqual([]);
  });

  it("inside a shadow root, focus on Details for Beta while rows [r1, r2] become [r2, r1]: focus stays on it", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, { target, props: state({}) });
      const details = within(target as unknown as HTMLElement).getByRole(
        "button",
        { name: "Details for Beta" },
      );
      details.focus();
      expect(target.activeElement).toBe(details);
      const removed = removedRows(target as unknown as HTMLElement);
      await view.rerender(state({ rows: [r2, r1] }));
      expect(removed(), "could not check: r1's row did not move").toContain(
        rowOf(details),
      );
      expect(target.activeElement).toBe(details);
    } finally {
      host.remove();
    }
  });

  it("focus left Details for Beta for the page body before the move: it stays there and nothing in the table takes it", async () => {
    const table = mount({ rows: three });
    const details = button("Details for Beta");
    details.focus();
    details.blur();
    expect(focused()).toBe(document.body);
    const seen = watchFocusIn(table.container);
    await table.change({ rows: moved });
    expect(focused()).toBe(document.body);
    expect(seen).toEqual([]);
  });

  // The "focus is lost" check is held by this guard in the async run only: in the default compile the table's effect
  // runs before the application's, so focus is still inside the table when the table looks
  it("the application's own $effect moves focus to a button outside the table: focus stays on that button", async () => {
    const view = render(RowsEffectTable<Item>, state({ rows: three }));
    const details = button("Details for Beta");
    details.focus();
    const outside = button("Outside the table");
    await view.rerender(state({ rows: moved }));
    expect(focused()).toBe(outside);
  });
});

describe("a callback replaced while its button stays", () => {
  it("Try again: it keeps focus, and a press calls the new onretry, not the old one", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const table = mount({ status: "stopped", rows: [], onretry: first });
    const retry = button("Try again");
    retry.focus();
    await table.change({ status: "stopped", rows: [], onretry: second });
    expect(focused()).toBe(retry);
    await fireEvent.click(button("Try again"));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("Cancel: it keeps focus, and a press calls the new oncancel, not the old one", async () => {
    const first = vi.fn();
    const second = vi.fn();
    vi.useFakeTimers();
    const table = mount({ status: "loading", rows: [], oncancel: first });
    await vi.advanceTimersByTimeAsync(6000);
    vi.useRealTimers();
    const cancel = button("Cancel");
    cancel.focus();
    await table.change({ status: "loading", rows: [], oncancel: second });
    expect(focused()).toBe(cancel);
    await fireEvent.click(button("Cancel"));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});

// A stated limit (docs/features.md): focus on an element the application's snippet draws anew falls to the page body,
// and the table moves it nowhere
describe("focus on an element the detail snippet draws anew", () => {
  it("falls to the page body, and nothing in the table takes it", async () => {
    const view = render(KeyedDetailTable<Item>, {
      ...state({ expanded: ["r1"] }),
      stamp: 1,
    });
    link("Open Beta").focus();
    expect(focused()).toBe(link("Open Beta"));
    const seen = watchFocusIn(view.container);
    await view.rerender({ ...state({ expanded: ["r1"] }), stamp: 2 });
    expect(focused()).toBe(document.body);
    expect(seen).toEqual([]);
  });
});
