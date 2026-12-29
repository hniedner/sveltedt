import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import RowControlsTable from "../../test/RowControlsTable.svelte";
import RowsEffectTable from "../../test/RowsEffectTable.svelte";
import StateTable from "../../test/StateTable.svelte";
import type { DataTableProps } from "./types.ts";

// The focus hand-offs of A11Y-28, A11Y-30 and CHILD-13 must hold however an adopter compiles the component, with
// Svelte's `experimental.async` on or off (#616). Both runs of the gate's test step run this file: vitest.config.ts
// compiles as the repository does, vitest.async.config.ts with async on. These are the simulated-DOM rows of the three
// hand-offs; slow-load.test.ts and child-rows.test.ts keep only the rows that need the fake clock throughout, or that
// no change of this file's mount reaches.
// No marker: the statements are real-browser ones (site/browser/slow-load.spec.ts, select.spec.ts)

interface Item {
  id: string;
  name: string;
}
const r1: Item = { id: "r1", name: "Beta" };
const r2: Item = { id: "r2", name: "alpha" };
const r3: Item = { id: "r3", name: "Gamma" };
const r4: Item = { id: "r4", name: "Delta" };
const r5: Item = { id: "r5", name: "Eta" };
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
// or rerenders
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
// The header cells the next change takes out of the head row, as removedRows for the body
function removedCells(container: HTMLElement): () => Node[] {
  const removed: Node[] = [];
  const keep = (records: MutationRecord[]): void => {
    for (const record of records) removed.push(...record.removedNodes);
  };
  const observer = new MutationObserver(keep);
  observer.observe(container.querySelector("thead tr") as Node, {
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

// The table has focus for the hand-off only: it leaves no Tab stop behind once focus has gone on
function leaveTable(): void {
  expect(tableEl().getAttribute("tabindex")).toBe("-1");
  (focused() as HTMLElement).blur();
  expect(tableEl().hasAttribute("tabindex")).toBe(false);
}

// The data row that shows this name
const rowNamed = (name: string): HTMLElement =>
  screen
    .getAllByRole("row", { name: new RegExp(name) })
    .find((row) => row.matches(".sdt-row")) as HTMLElement;

const selecting = {
  selection: {
    isSelected: () => true,
    name: ({ row }: { row: Item }) => "Select row " + row.name,
  },
  onselectrow: () => {},
  onselectpage: () => {},
};
const box = (name: string): HTMLElement =>
  screen.getByRole("checkbox", { name: "Select row " + name });

// One rule: the row now in its place takes focus, else the last row, else the table. The row and never a control in it,
// as typing, or a held Enter on "Delete", would go on in another record
describe("a control in a row goes", () => {
  const three = [r1, r2, r3];

  // The box and details button the table draws, a control of the application's in a cell, and one in the open details
  const controls: [string, (name: string) => HTMLElement][] = [
    ["its box", box],
    ["its details button", (name) => button("Details for " + name)],
    ["the application's button in a cell", (name) => button("Copy " + name)],
    ["a link in its open details", (name) => link("Open " + name)],
  ];
  const changes: [string, Item[], string, Item[], string | null][] = [
    ["the first row goes", three, "Beta", [r2, r3], "alpha"],
    ["a middle row goes", three, "alpha", [r1, r3], "Gamma"],
    ["the last row goes", three, "Gamma", [r1, r2], "alpha"],
    [
      "a row and the one after it go",
      [...three, r4],
      "alpha",
      [r1, r4],
      r4.name,
    ],
    ["an answer brings other rows only", three, "alpha", [r4, r5], r5.name],
    ["no row is left", three, "alpha", [], null],
  ];
  it.each(
    controls.flatMap(([on, control]) =>
      changes.map(([title, ...rest]) => [on, title, control, ...rest] as const),
    ),
  )(
    "focus on %s, %s: the row in its place takes focus, scrolls nothing and keeps no Tab stop",
    async (_on, _title, control, before, from, after, to) => {
      const props = {
        ...state({ rows: before, expanded: before.map(({ id }) => id) }),
        ...selecting,
      };
      const view = render(RowControlsTable<Item>, props);
      control(from).focus();
      expect(focused()).toBe(control(from));
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      onTestFinished(() => focus.mockRestore());
      await view.rerender({ ...props, rows: after });
      const taker = to === null ? tableEl() : rowNamed(to);
      expect(focused()).toBe(taker);
      expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
      expect(taker.getAttribute("tabindex")).toBe("-1");
      taker.blur();
      expect(taker.hasAttribute("tabindex")).toBe(false);
    },
  );

  it("a button given aria-disabled while its request runs, as the guide says, keeps focus until its row goes", async () => {
    const props = { ...state({ rows: three }), ...selecting };
    const view = render(RowControlsTable<Item>, props);
    const pressed = button("Copy alpha");
    pressed.focus();
    pressed.setAttribute("aria-disabled", "true");
    await view.rerender({ ...props, busy: true });
    await tick();
    expect(focused()).toBe(pressed);
    await view.rerender({ ...props, rows: [r1, r3] });
    await tick();
    expect(focused()).toBe(rowNamed("Gamma"));
  });

  // As browsers do; the simulated DOM leaves focus on a disabled button. The user may have left it since, which the table
  // cannot know: so it stays where the browser put it
  it("a button disabled while its request runs loses focus to the page: once its row goes, nothing takes it", async () => {
    const props = { ...state({ rows: three }), ...selecting };
    const view = render(RowControlsTable<Item>, props);
    const pressed = button("Copy alpha") as HTMLButtonElement;
    pressed.focus();
    pressed.disabled = true;
    pressed.blur();
    await view.rerender({ ...props, rows: [r1, r3] });
    expect(focused()).toBe(document.body);
  });

  it.each(["leaves it for the page", "goes to a control outside the table"])(
    "focus %s, then the control and rows go: focus stays",
    async (how) => {
      const outside = document.body.appendChild(
        document.createElement("button"),
      );
      onTestFinished(() => {
        outside.remove();
      });
      const props = { ...state({ rows: three }), ...selecting };
      const view = render(RowControlsTable<Item>, props);
      const pressed = button("Copy alpha");
      pressed.focus();
      if (how === "leaves it for the page") pressed.blur();
      else {
        (pressed as HTMLButtonElement).disabled = true;
        outside.focus();
      }
      const there = focused();
      await tick();
      pressed.remove();
      await tick();
      expect(focused()).toBe(there);
      await view.rerender({ ...props, rows: [r1, r3] });
      await tick();
      expect(focused()).toBe(there);
      // Nor does it take focus back at a later change, once nothing has it
      outside.blur();
      await view.rerender({ ...props, rows: [r3] });
      await tick();
      expect(focused()).toBe(document.body);
    },
  );

  it("mounted from the page into a frame's document: the row in its place takes focus there", async () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    try {
      const inner = frame.contentDocument as Document;
      const view = render(DetailTable<Item>, {
        target: inner.body,
        props: state({ rows: three }),
      });
      const inFrame = within(inner.body);
      inFrame.getByRole("button", { name: "Details for alpha" }).focus();
      await view.rerender(state({ rows: [r1, r3] }));
      await tick();
      expect(inner.activeElement).toBe(
        inFrame.getByRole("row", { name: /Gamma/ }),
      );
    } finally {
      frame.remove();
    }
  });

  // The simulated frame keeps its own active element, as Firefox's does, and never "has focus" once it lost it
  const inFrame = (props: object) => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    const field = document.body.appendChild(document.createElement("input"));
    onTestFinished(() => {
      frame.remove();
      field.remove();
    });
    const inner = frame.contentDocument as Document;
    const all = { ...state({ rows: three }), ...selecting, ...props };
    const view = render(RowControlsTable<Item>, {
      target: inner.body,
      props: all,
    });
    const pressed = within(inner.body).getByRole<HTMLButtonElement>("button", {
      name: "Copy alpha",
    });
    pressed.focus();
    const go = async () => {
      await view.rerender({ ...all, rows: [r1, r3] });
      await tick();
    };
    return { frame, field, inner, pressed, go };
  };

  it("mounted into a frame: a control there had focus, then a field of the page around it: the field keeps it as the row goes", async () => {
    const { field, inner, go } = inFrame({});
    field.focus();
    await go();
    // A row that took focus here would take it from the field in a browser
    expect(inner.activeElement).toBe(inner.body);
  });

  // As in Firefox, whose frame keeps its active element while a field of the page around it has focus
  it("mounted into a frame that keeps its active element while the page around it has focus: nothing in the table takes it as the row goes", async () => {
    const { field, inner, go } = inFrame({});
    const active = vi
      .spyOn(document, "activeElement", "get")
      .mockReturnValue(field);
    await go();
    active.mockRestore();
    expect(inner.activeElement).toBe(inner.body);
  });

  it("mounted into a popup that is closed as the row with focus goes: no error", async () => {
    const { inner, pressed, go } = inFrame({});
    const view = vi.spyOn(inner, "defaultView", "get").mockReturnValue(null);
    await go();
    view.mockRestore();
    expect(pressed.isConnected).toBe(false);
  });

  // Another site's page around the frame cannot be asked: the frame's window then names no element it stands in.
  // Its window is in the background
  const inFrameOfAnotherSite = () => {
    const mounted = inFrame({});
    const view = mounted.inner.defaultView as Window;
    Object.defineProperty(view, "frameElement", { value: null });
    vi.spyOn(mounted.inner, "hasFocus").mockReturnValue(false);
    return mounted;
  };

  // WebKit writes a line to the console each time a frame of another site asks for the frame it is in
  it("mounted into a frame, nothing in it with focus: a change of the rows does not ask for the frame", async () => {
    const { frame, inner, pressed, go } = inFrame({});
    pressed.blur();
    await tick();
    const asked = vi.fn(() => frame);
    Object.defineProperty(inner.defaultView, "frameElement", { get: asked });
    await go();
    expect(asked).not.toHaveBeenCalled();
  });

  it("mounted into a frame of another site, in the background: the row in its place takes focus as the row that has it goes", async () => {
    const { inner, go } = inFrameOfAnotherSite();
    await go();
    expect(inner.activeElement).toBe(
      within(inner.body).getByRole("row", { name: /Gamma/ }),
    );
  });

  it("mounted into a frame inside a web component: the row in its place takes focus", async () => {
    const { frame, inner, go } = inFrame({});
    const host = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => {
      host.remove();
    });
    const root = host.attachShadow({ mode: "open" });
    // As a browser tells it: the document names the host, the shadow root the frame
    vi.spyOn(document, "activeElement", "get").mockReturnValue(host);
    vi.spyOn(root, "activeElement", "get").mockReturnValue(frame);
    vi.spyOn(frame, "getRootNode").mockReturnValue(root);
    await go();
    vi.restoreAllMocks();
    expect(inner.activeElement).toBe(
      within(inner.body).getByRole("row", { name: /Gamma/ }),
    );
  });

  it("mounted into a frame: the focus scroll waits for the frame's own window", () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    try {
      const inner = frame.contentDocument as Document;
      const asked = vi.fn(() => 1);
      (inner.defaultView as Window).requestAnimationFrame = asked;
      render(RowControlsTable<Item>, {
        target: inner.body,
        props: { ...state({ rows: three }), ...selecting, stickyHeader: true },
      });
      within(inner.body).getByRole("button", { name: "Copy alpha" }).focus();
      expect(asked).toHaveBeenCalledOnce();
    } finally {
      frame.remove();
    }
  });

  it("the application stops and shows no row: the table takes focus", async () => {
    const table = mount({ rows: [r1] });
    button("Details for Beta").focus();
    await table.change({ status: "stopped", rows: [] });
    expect(focused()).toBe(tableEl());
    leaveTable();
  });

  it("the row that took focus goes too, and another moves: the row in its place, then the same row", async () => {
    const table = mount({ rows: [r1, r2, r3, r4] });
    button("Details for Beta").focus();
    await table.change({ rows: [r2, r3, r4] });
    expect(focused()).toBe(rowNamed("alpha"));
    await table.change({ rows: [r3, r4] });
    expect(focused()).toBe(rowNamed("Gamma"));
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    onTestFinished(() => focus.mockRestore());
    await table.change({ rows: [r4, r3] });
    expect(focused()).toBe(rowNamed("Gamma"));
    // The row that moved scrolls nothing into view, unlike a control in it
    expect(focus.mock.calls).not.toContainEqual([]);
  });

  it("the selection is taken away while a row's box has focus: its row takes focus", async () => {
    const props = { ...state({ rows: three }), ...selecting };
    const view = render(RowControlsTable<Item>, props);
    box("alpha").focus();
    await view.rerender({ ...props, selection: undefined });
    expect(focused()).toBe(rowNamed("alpha"));
  });

  it("inside a shadow root: the row in its place takes focus", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, {
        target,
        props: state({ rows: three }),
      });
      const shadow = within(target as unknown as HTMLElement);
      shadow.getByRole("button", { name: "Details for alpha" }).focus();
      await view.rerender(state({ rows: [r1, r3] }));
      expect(target.activeElement).toBe(
        shadow.getByRole("row", { name: /Gamma/ }),
      );
    } finally {
      host.remove();
    }
  });

  it("the application's own $effect moves focus to a button outside the table in the same change: it stays there", async () => {
    const view = render(RowsEffectTable<Item>, state({ rows: three }));
    button("Details for alpha").focus();
    const outside = button("Outside the table");
    await view.rerender(state({ rows: [r1, r3] }));
    expect(focused()).toBe(outside);
  });

  it("focus is outside the table: it is not touched", async () => {
    const table = mount({ rows: three });
    const outside = document.body.appendChild(document.createElement("button"));
    try {
      button("Details for alpha").focus();
      outside.focus();
      const seen = watchFocusIn(table.container);
      await table.change({ rows: [r1, r3] });
      expect(focused()).toBe(outside);
      expect(seen).toEqual([]);
    } finally {
      outside.remove();
    }
  });

  it("focus left the row for the page body before it goes: nothing in the table takes it", async () => {
    const table = mount({ rows: three });
    button("Details for alpha").focus();
    button("Details for alpha").blur();
    const seen = watchFocusIn(table.container);
    await table.change({ rows: [r1, r3] });
    expect(focused()).toBe(document.body);
    expect(seen).toEqual([]);
  });

  it("focus is in a row that stays: it stays on that control", async () => {
    const table = mount({ rows: three });
    const details = button("Details for Gamma");
    details.focus();
    await table.change({ rows: [r1, r3] });
    expect(focused()).toBe(details);
  });
});

// Back to an address without the filter, or any change of `filters` that no press made
describe("a focused filter badge or Clear column filters goes without a press", () => {
  const columns = (["name", "id"] as const).map((id) => ({
    id,
    label: id === "name" ? "Name" : "Code",
    value: ({ row }: { row: Item }) => row[id],
    filter: { kind: "text" as const },
  }));
  const name = { kind: "text" as const, text: "a" };
  const code = { kind: "text" as const, text: "r" };
  const nameBadge = "Clear filter Name: contains “a”";
  const codeBadge = "Clear filter Code: contains “r”";
  const clear = "Clear column filters";
  const both = { name, id: code };
  const mountFiltered = (filters: DataTableProps<Item>["filters"]) =>
    mount({ columns, filters, onfilters: () => {} });
  const change = (
    table: ReturnType<typeof mount>,
    filters: DataTableProps<Item>["filters"],
  ) => table.change({ columns, filters, onfilters: () => {} });

  it.each<
    [
      string,
      DataTableProps<Item>["filters"],
      string,
      DataTableProps<Item>["filters"],
    ]
  >([
    ["the only badge", { name }, nameBadge, {}],
    [
      "a badge whose filter goes while another stays",
      both,
      nameBadge,
      { id: code },
    ],
    ["Clear column filters, as the last filters go", both, clear, {}],
  ])(
    "%s has focus: the table takes it and keeps no Tab stop",
    async (_row, before, on, after) => {
      const table = mountFiltered(before);
      button(on).focus();
      expect(focused()).toBe(button(on));
      await change(table, after);
      expect(focused()).toBe(tableEl());
      leaveTable();
    },
  );

  it.each<[string, string]>([
    ["a badge that stays", codeBadge],
    ["Clear column filters while a filter is left", clear],
  ])("%s keeps focus", async (_row, on) => {
    const table = mountFiltered(both);
    const control = button(on);
    control.focus();
    await change(table, { id: code });
    expect(focused()).toBe(control);
  });
});

// The application gives the columns another order, not a press
type Column = NonNullable<Props["columns"]>[number];
describe("the columns change their order while a sort button has focus", () => {
  const given = (["name", "id", "date"] as const).map((id): Column => ({
    id,
    label: { name: "Name", id: "Code", date: "Date" }[id],
    value: ({ row }: { row: Item }) => row.name,
    sortable: ["asc", "desc"],
  }));
  const initial: Props = { columns: given, onsort: () => {} };
  const reorders: [string, Props][] = [
    ["columns", { columns: [given[1], given[2], given[0]] }],
    [
      "columnState.order",
      { columnState: { hidden: [], order: ["id", "date", "name"] } },
    ],
  ];

  it("the button's column is hidden: the table takes focus", async () => {
    const table = mount(initial);
    button("Name").focus();
    await table.change({ ...initial, columnState: { hidden: ["name"] } });
    expect(focused()).toBe(tableEl());
  });

  it.each(reorders)("by %s: the table takes focus", async (_row, next) => {
    const table = mount(initial);
    const sort = button("Name");
    sort.focus();
    const removed = removedCells(table.container);
    await table.change({ ...initial, ...next });
    expect(removed(), "could not check: Name's cell did not move").toContain(
      sort.closest("th"),
    );
    expect(focused()).toBe(tableEl());
  });

  it("inside a shadow root: the table takes focus", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, { target, props: state(initial) });
      const sort = within(target as unknown as HTMLElement).getByRole(
        "button",
        { name: "Name" },
      );
      sort.focus();
      await view.rerender(state({ ...initial, ...reorders[0]?.[1] }));
      expect(target.activeElement).toBe(
        within(target as unknown as HTMLElement).getByRole("table"),
      );
    } finally {
      host.remove();
    }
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
