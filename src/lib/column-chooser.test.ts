import { fireEvent, render, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { createSubscriber } from "svelte/reactivity";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { columnOrder, movedColumnState, nextColumnState } from "./columns.js";
import { watchAdditions } from "../../test/watch-additions.ts";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableProps,
} from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}

// No marker: the chooser's statements (COL-02, COL-03, COL-05, COL-06, COL-26 to COL-28) are real-browser ones
// (site/browser/columns.spec.ts); these rows pin the rule of the next state and the chooser's handlers in the simulated
// DOM, where unit tests, the coverage gate and the mutation run can see them. The simulated DOM never opens a popover
// and has no showPopover or hidePopover, so a row sends the events a browser would, as filter-dialog-focus.test.ts does.
// The shared Popover's own cases are pinned there and in filter-dialog.test.ts; these rows pin where the chooser
// attaches its handlers, one row per element and event.
describe("nextColumnState, the next state of a press on a chooser box (COL-05)", () => {
  // The plain presses (hide, show, a second hidden, no state given) are COL-05's rows in the simulated DOM below
  it.each<[string, DataTableColumnState | null | undefined, string, unknown]>([
    ["no state, Code", null, "code", { hidden: ["code"] }],
    [
      "an id naming no column stays when another is hidden",
      { hidden: ["gone"] },
      "code",
      { hidden: ["gone", "code"] },
    ],
    [
      "an id naming no column stays when another is shown",
      { hidden: ["gone", "code"] },
      "code",
      { hidden: ["gone"] },
    ],
    [
      "a column named twice is shown by removing every place",
      { hidden: ["code", "date", "code"] },
      "code",
      { hidden: ["date"] },
    ],
  ])("%s", (_, state, id, expected) => {
    expect(nextColumnState(state, state?.hidden ?? [], id)).toEqual(expected);
  });

  it("passes the other keys on as given and leaves the given state alone", () => {
    const widths = { name: 120 };
    const order = ["date", "name", "code"];
    const state = Object.freeze({
      hidden: Object.freeze(["code"]) as string[],
      order,
      widths,
    });
    const next = nextColumnState(state, state.hidden, "date");
    expect(next).toEqual({ hidden: ["code", "date"], order, widths });
    expect(next.order).toBe(order);
    expect(next.widths).toBe(widths);
    expect(state.hidden).toEqual(["code"]);
  });
});

describe("columnOrder, the display order of the given ids (COL-09)", () => {
  it.each<[string, readonly string[] | undefined, string[]]>([
    ["not given", undefined, ["name", "code", "date"]],
    ["every id", ["date", "name", "code"], ["date", "name", "code"]],
    [
      "one id, the rest follow in the given order",
      ["code"],
      ["code", "name", "date"],
    ],
    [
      "an id that names no column is skipped",
      ["gone", "date"],
      ["date", "name", "code"],
    ],
    [
      "a column named twice keeps its first place",
      ["date", "name", "date"],
      ["date", "name", "code"],
    ],
    ["an empty list", [], ["name", "code", "date"]],
  ])("%s", (_, order, expected) => {
    const ids = Object.freeze(["name", "code", "date"]);
    expect(columnOrder(ids, order && Object.freeze([...order]))).toEqual(
      expected,
    );
  });
});

describe("movedColumnState, the next state of a move: a press on a move button or a grip's drop (COL-08, COL-14)", () => {
  const shown = ["name", "code", "date"];
  // `to` is the index of `order` the column takes: it is taken out and put in at that index
  it.each<
    [
      string,
      DataTableColumnState | null | undefined,
      string[],
      string,
      number,
      unknown,
    ]
  >([
    // The plain moves (later, earlier, to the start, to the end, a drop on another column's place) are COL-08's rows
    // in the simulated DOM below
    // The order is the one shown: ['gone', 'date'] shows Date, Name, Code, and Date goes to Name's place
    [
      "an order that names a gone column and Date, Date to index 1",
      { hidden: [], order: ["gone", "date"] },
      ["date", "name", "code"],
      "date",
      1,
      { hidden: [], order: ["name", "date", "code"] },
    ],
    [
      "no state",
      null,
      shown,
      "name",
      1,
      { hidden: [], order: ["code", "name", "date"] },
    ],
    [
      "an undefined state",
      undefined,
      shown,
      "name",
      1,
      { hidden: [], order: ["code", "name", "date"] },
    ],
    // Hidden columns move with the rest: they keep their place in the list
    [
      "Code hidden, Name to Date's place",
      { hidden: ["code"] },
      shown,
      "name",
      2,
      { hidden: ["code"], order: ["code", "date", "name"] },
    ],
    [
      "Code hidden, Date to Name's place",
      { hidden: ["code"] },
      shown,
      "date",
      0,
      { hidden: ["code"], order: ["date", "name", "code"] },
    ],
  ])("%s", (_, state, order, id, to, expected) => {
    expect(movedColumnState(state, Object.freeze(order), id, to)).toEqual(
      expected,
    );
  });

  // Unlike a press on a box (COL-05), a move does not read `hidden`: a list naming every column goes on as given, and
  // so does every other key
  it("passes hidden, even naming every column, and the other keys on as given, and leaves the given state alone", () => {
    const widths = { name: 120 };
    const hidden = Object.freeze(["name", "gone", "code", "date"]) as string[];
    const state = Object.freeze({
      hidden,
      order: Object.freeze(["date"]) as string[],
      widths,
    });
    const next = movedColumnState(state, shown, "name", 1);
    expect(next).toEqual({
      hidden: ["name", "gone", "code", "date"],
      order: ["code", "name", "date"],
      widths,
    });
    expect(next.hidden).toBe(hidden);
    expect(next.widths).toBe(widths);
    expect(state.order).toEqual(["date"]);
  });
});

const columns: DataTableColumn<Item>[] = (
  [
    ["name", "Name"],
    ["code", "Code"],
    ["date", "Date"],
  ] as const
).map(([id, label]) => ({ id, label, value: ({ row }) => row[id] }));

function mount(extra: Partial<DataTableProps<Item>> = {}) {
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  const view = render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Alpha", code: "A-1", date: "2026-01-01" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    columnState: { hidden: [] },
    oncolumnstate,
    ...extra,
  });
  return { ...view, oncolumnstate };
}

type Table = ReturnType<typeof mount>;

// The table holds no filter, so the chooser's dialog is its one popover
const dialogOf = (table: Table) => {
  const dialog = table.container.querySelector<HTMLElement>("[popover]");
  if (!dialog) throw new Error("no dialog");
  return dialog;
};
const button = (table: Table) =>
  within(table.container).getByRole("button", { name: "Columns" });
const box = (table: Table, label: string) =>
  within(dialogOf(table)).getByLabelText<HTMLInputElement>(label, {
    exact: true,
  });

// A button of the chooser's entries, by its name. `hidden`: the simulated DOM never shows the popover, so its content
// has no accessible tree
const entryButton = (table: Table, name: string) =>
  within(dialogOf(table)).getByRole<HTMLButtonElement>("button", {
    name,
    hidden: true,
  });

// An entry's "More actions" (COL-41)
const moreOf = (table: Table, label: string) =>
  entryButton(table, `More actions ${label}`);
const LINE_WORDS = ["Move to start", "Move to end", "Narrower", "Wider"];
// The button `name`: one of the line "More actions" opens has its entry's line opened first when it is absent; any
// other button is found as it is
async function lineButton(
  table: Table,
  name: string,
): Promise<HTMLButtonElement> {
  const words = LINE_WORDS.find((each) => name.startsWith(`${each} `));
  if (words === undefined) return entryButton(table, name);
  const found = () =>
    within(dialogOf(table)).queryByRole<HTMLButtonElement>("button", {
      name,
      hidden: true,
    });
  if (found() === null) {
    moreOf(table, name.slice(words.length + 1)).click();
    await tick();
  }
  const opened = found();
  if (opened === null)
    throw new Error(`could not check: "More actions" opened no "${name}"`);
  return opened;
}
// Opens each entry's line in turn (one at a time) and runs `check` with the line open, which is asserted first so a
// check of what a line holds or lacks cannot pass on a closed one; a chooser without the entry's "More actions" fails
async function eachLine(
  table: Table,
  labels: string[],
  check: (label: string) => void | Promise<void>,
) {
  for (const label of labels) {
    if (moreOf(table, label).getAttribute("aria-expanded") !== "true") {
      moreOf(table, label).click();
      await tick();
    }
    expect(
      moreOf(table, label).getAttribute("aria-expanded"),
      `could not check: the line of ${label} is not open`,
    ).toBe("true");
    await check(label);
  }
}

// The names of the buttons the entry's "More actions" controls
const lineNames = (table: Table, label: string) => {
  const id = moreOf(table, label).getAttribute("aria-controls");
  return [
    ...(dialogOf(table)
      .querySelector(`[id="${id ?? ""}"]`)
      ?.querySelectorAll("button") ?? []),
  ].map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim());
};

// What a browser sends just before and once it has shown or hidden the popover
async function beforeToggle(table: Table, to: string) {
  dialogOf(table).dispatchEvent(
    Object.assign(new Event("beforetoggle"), { newState: to }),
  );
  await tick();
}
async function toggled(table: Table, to: string) {
  dialogOf(table).dispatchEvent(
    Object.assign(new Event("toggle"), { newState: to }),
  );
  await tick();
}

// The simulated DOM has no hidePopover, so a row gives the dialog one that records its calls
function stubHide(table: Table) {
  const hide = vi.fn();
  Object.assign(dialogOf(table), { hidePopover: hide });
  return hide;
}

// What a key press sends to `target`; returns whether an application listener on `document` received it, and whether
// one on the element around the table did (the container it is rendered in, as an application's own modal would listen)
function press(target: Element, key: string) {
  const reached = vi.fn();
  const around = vi.fn();
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  const container = target.closest("body > div")!;
  document.addEventListener("keydown", reached);
  container.addEventListener("keydown", around);
  try {
    target.dispatchEvent(event);
  } finally {
    document.removeEventListener("keydown", reached);
    container.removeEventListener("keydown", around);
  }
  return {
    event,
    reached: reached.mock.calls.length > 0,
    around: around.mock.calls.length > 0,
  };
}

describe("COL-05, a press on a chooser box in the simulated DOM", () => {
  it.each<
    [string, DataTableColumnState | undefined, string, DataTableColumnState]
  >([
    ["Code", { hidden: [] }, "Code", { hidden: ["code"] }],
    ["Code, no columnState given", undefined, "Code", { hidden: ["code"] }],
    ["Code shown again", { hidden: ["code"] }, "Code", { hidden: [] }],
    ["Date", { hidden: ["code"] }, "Date", { hidden: ["code", "date"] }],
  ])("%s emits once with the next state", async (_, state, label, next) => {
    const table = mount({ columnState: state });
    await beforeToggle(table, "open");
    box(table, label).click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([[next]]);
  });
});

describe("COL-25, a given hidden list naming every column, in the chooser in the simulated DOM", () => {
  // The id that names no column is passed on, as in every other state (COL-05)
  it("checks every box, marks none, and a press on Code hides Code alone", async () => {
    const table = mount({
      columnState: { hidden: ["name", "gone", "code", "date"] },
    });
    await beforeToggle(table, "open");
    for (const label of ["Name", "Code", "Date"]) {
      expect(box(table, label).checked).toBe(true);
      expect(box(table, label).hasAttribute("aria-disabled")).toBe(false);
    }
    box(table, "Code").click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: ["gone", "code"] }],
    ]);
  });
});

describe("COL-06, a press on a chooser box changes nothing until columnState does", () => {
  it("puts the box back to the shown state of its column", async () => {
    const table = mount({ columnState: { hidden: ["code"] } });
    await beforeToggle(table, "open");
    const code = box(table, "Code");
    const name = box(table, "Name");
    // The controls: the press reached the callback, and the other box shows its own column
    expect(code.checked).toBe(false);
    expect(name.checked).toBe(true);
    code.click();
    await tick();
    expect(table.oncolumnstate).toHaveBeenCalledOnce();
    expect(code.checked).toBe(false);
    name.click();
    await tick();
    expect(table.oncolumnstate).toHaveBeenCalledTimes(2);
    expect(name.checked).toBe(true);
  });
});

describe("COL-03, the last shown column in the simulated DOM", () => {
  it("has a box marked aria-disabled, which a press neither emits from nor unchecks", async () => {
    const table = mount({ columnState: { hidden: ["code", "date"] } });
    await beforeToggle(table, "open");
    const name = box(table, "Name");
    expect(name.getAttribute("aria-disabled")).toBe("true");
    expect(name.disabled).toBe(false);
    // Its label carries the class the stylesheet greys (THEME-16), the other labels do not
    expect(name.closest("label")?.classList.contains("sdt-locked")).toBe(true);
    for (const label of ["Code", "Date"])
      expect(
        box(table, label).closest("label")?.classList.contains("sdt-locked"),
      ).toBe(false);
    name.click();
    await tick();
    expect(table.oncolumnstate).not.toHaveBeenCalled();
    expect(name.checked).toBe(true);
    // The controls: the boxes of the hidden columns are not disabled and a press on one emits
    for (const label of ["Code", "Date"])
      expect(box(table, label).hasAttribute("aria-disabled")).toBe(false);
    box(table, "Code").click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([[{ hidden: ["date"] }]]);
  });

  it("marks no box while two columns are shown", async () => {
    const table = mount({ columnState: { hidden: ["date"] } });
    await beforeToggle(table, "open");
    for (const label of ["Name", "Code", "Date"]) {
      expect(box(table, label).hasAttribute("aria-disabled")).toBe(false);
      expect(
        box(table, label).closest("label")?.classList.contains("sdt-locked"),
      ).toBe(false);
    }
  });
});

describe("the chooser's aria-expanded and first focus (COL-26) in the simulated DOM", () => {
  it("follows the dialog's beforetoggle", async () => {
    const table = mount();
    expect(button(table).getAttribute("aria-expanded")).toBe("false");
    await beforeToggle(table, "open");
    expect(button(table).getAttribute("aria-expanded")).toBe("true");
    await beforeToggle(table, "closed");
    expect(button(table).getAttribute("aria-expanded")).toBe("false");
  });

  // The simulated DOM refuses focus inside a popover it never shows, so the row watches the box's focus call
  it("a toggle to open focuses the first box, a toggle to closed nothing", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const focus = vi.spyOn(box(table, "Name"), "focus");
    await toggled(table, "closed");
    expect(focus).not.toHaveBeenCalled();
    await toggled(table, "open");
    expect(focus).toHaveBeenCalledOnce();
  });
});

describe("COL-27 and COL-28, Escape on the open chooser in the simulated DOM", () => {
  it.each([
    { on: "the dialog", target: (table: Table) => dialogOf(table) },
    { on: "the button", target: (table: Table) => button(table) },
  ])(
    "Escape on $on closes the dialog, focuses the button and goes no further",
    async (row) => {
      const table = mount();
      const hide = stubHide(table);
      await beforeToggle(table, "open");
      const { event, reached, around } = press(row.target(table), "Escape");
      expect(hide).toHaveBeenCalledOnce();
      expect(event.defaultPrevented).toBe(true);
      expect(reached).toBe(false);
      expect(around).toBe(false);
      expect(document.activeElement).toBe(button(table));
    },
  );

  it("Escape on the button of the closed chooser is left to the application", () => {
    const table = mount();
    const hide = stubHide(table);
    const { event, reached, around } = press(button(table), "Escape");
    expect(hide).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toBe(true);
    expect(around).toBe(true);
  });
});

describe("COL-27, focus leaving the open chooser in the simulated DOM", () => {
  // What a browser sends when focus leaves `from` for `to` (null: focus went to no element, as on a window switch)
  const leave = (from: Element, to: Element | null) =>
    from.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true, relatedTarget: to }),
    );

  it.each([
    {
      from: "a box",
      to: "an element outside",
      hides: 1,
      leaving: (table: Table) => box(table, "Date"),
      going: (table: Table) =>
        table.container.appendChild(document.createElement("a")),
    },
    {
      from: "the button",
      to: "an element outside",
      hides: 1,
      leaving: button,
      going: (table: Table) =>
        table.container.appendChild(document.createElement("a")),
    },
    {
      from: "a box",
      to: "the button",
      hides: 0,
      leaving: (table: Table) => box(table, "Name"),
      going: button,
    },
  ])("from $from to $to: hidePopover called $hides times", async (row) => {
    const table = mount();
    const hide = stubHide(table);
    await beforeToggle(table, "open");
    leave(row.leaving(table), row.going(table));
    expect(hide).toHaveBeenCalledTimes(row.hides);
  });

  it("focus leaving the button of the closed chooser hides nothing", () => {
    const table = mount();
    const hide = stubHide(table);
    leave(
      button(table),
      table.container.appendChild(document.createElement("a")),
    );
    expect(hide).not.toHaveBeenCalled();
  });
});

describe("COL-27, a press on the button of the open chooser in the simulated DOM", () => {
  it.each([
    { state: "open", focused: 1 },
    { state: "closed", focused: 0 },
  ])(
    "chooser $state: a press focuses the button $focused times",
    async (row) => {
      const table = mount();
      await beforeToggle(table, row.state);
      const focus = vi.spyOn(button(table), "focus");
      button(table).click();
      expect(focus).toHaveBeenCalledTimes(row.focused);
    },
  );
});

describe("FILT-65, Enter on a chooser box in the simulated DOM", () => {
  it("is default-prevented, so a form the table sits in is not submitted", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    expect(press(box(table, "Name"), "Enter").event.defaultPrevented).toBe(
      true,
    );
  });

  // Only a field's Enter is held back: Enter on a button keeps its default, which presses the button
  it("is not default-prevented on a move button, so Enter still presses it", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    expect(
      press(entryButton(table, "Move later Name"), "Enter").event
        .defaultPrevented,
    ).toBe(false);
  });
});

// The chooser's move buttons in the simulated DOM, where the announcement's additions can be counted. The simulated DOM
// has no engine focus or layout: the real-browser rows (COL-08 to COL-12) own what a user does
describe("COL-12, move announcements in the simulated DOM", () => {
  const MOVED = "Name moved to position 2 of 3";
  const follows: DataTableColumnState = {
    hidden: [],
    order: ["code", "name", "date"],
  };
  // Presses "Move later Name" on a table in the given order and checks that it emitted the move
  async function pressMoveLater(table: Table): Promise<void> {
    table.oncolumnstate.mockClear();
    entryButton(table, "Move later Name").click();
    await tick();
    expect(
      table.oncolumnstate.mock.calls,
      "could not check: the press did not emit the move once",
    ).toEqual([[follows]]);
  }

  it("a fault ends the move words and does not add them again", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const seen = watchAdditions(table.container, MOVED);
    await pressMoveLater(table);
    await table.rerender({ columnState: follows });
    expect(seen.inRegion(), "could not check: no announcement").toBe(true);
    expect(
      seen.added(),
      "could not check: the announcement was not added once",
    ).toBe(1);
    // The fault: a caption that is empty, and back
    await table.rerender({ columnState: follows, caption: " " });
    expect(table.container.querySelector('[role="alert"]')).not.toBeNull();
    expect(seen.inRegion()).toBe(false);
    await table.rerender({ columnState: follows, caption: "Orders" });
    expect(table.container.querySelector('[role="alert"]')).toBeNull();
    expect(seen.inRegion()).toBe(false);
    expect(seen.added()).toBe(1);
  });

  it("a later state of the application's own leaves the announcement as it is", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const seen = watchAdditions(table.container, MOVED);
    await pressMoveLater(table);
    await table.rerender({ columnState: follows });
    await table.rerender({ columnState: { ...follows } });
    expect(seen.inRegion()).toBe(true);
    expect(seen.added()).toBe(1);
  });

  // The state that answers the move comes with a `columns` that is not a list: the order cannot be read
  it("a move pending when the input turns invalid: the alert, and nothing announced", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => errors.mockRestore());
    const table = mount();
    await beforeToggle(table, "open");
    const seen = watchAdditions(table.container, "moved to position");
    await pressMoveLater(table);
    const invalid = {
      columns: "name",
      columnState: follows,
    } as unknown as Partial<DataTableProps<Item>>;
    await table.rerender(invalid);
    expect(
      within(table.container)
        .getAllByRole("alert")
        .map((alert) => alert.textContent),
    ).toEqual(["This table cannot be shown."]);
    expect(seen.added()).toBe(0);
    expect(errors).toHaveBeenCalledOnce();
  });

  it("a new columnState that does not show the move announces nothing", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    // Any column's move words: a wrong announcement would name the column now at position 2
    const seen = watchAdditions(table.container, "moved to position");
    await pressMoveLater(table);
    await table.rerender({ columnState: { hidden: [] } });
    expect(seen.inRegion()).toBe(false);
    expect(seen.added()).toBe(0);
  });

  it("a move to the last place, answered with fewer columns, announces nothing", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const seen = watchAdditions(table.container, "moved to position");
    (await lineButton(table, "Move to end Name")).click();
    await tick();
    expect(
      table.oncolumnstate,
      "could not check: the press did not emit the move once",
    ).toHaveBeenCalledOnce();
    await table.rerender({
      columns: columns.slice(0, 2),
      columnState: { hidden: [], order: ["code", "name"] },
    });
    expect(
      within(table.container).getAllByRole("columnheader"),
      "could not check: the table does not show two columns",
    ).toHaveLength(2);
    expect(seen.added()).toBe(0);
  });

  // The words of the second move equal the first's, so only a new element puts them in the region again
  it("the same move made again, after the application put the order back, is added again", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const seen = watchAdditions(table.container, MOVED);
    await pressMoveLater(table);
    await table.rerender({ columnState: follows });
    expect(seen.added(), "could not check: no first announcement").toBe(1);
    await table.rerender({ columnState: { hidden: [] } });
    await pressMoveLater(table);
    await table.rerender({ columnState: { ...follows } });
    expect(seen.added()).toBe(2);
  });
});

// The chooser's move buttons (COL-08, COL-10, COL-11): real-browser statements (site/browser/columns-order.spec.ts);
// these rows pin the buttons' handler, their ends and the focus that follows a move in the simulated DOM, where focus
// inside a popover it never shows does not move, so a row watches the button's focus calls
describe("COL-08, a press on a move button in the simulated DOM", () => {
  it.each<[string, string[]]>([
    ["Move later Name", ["code", "name", "date"]],
    ["Move earlier Code", ["code", "name", "date"]],
    ["Move later Code", ["name", "date", "code"]],
    ["Move earlier Date", ["name", "date", "code"]],
    ["Move to start Code", ["code", "name", "date"]],
    ["Move to start Date", ["date", "name", "code"]],
    ["Move to end Name", ["code", "date", "name"]],
    ["Move to end Code", ["name", "date", "code"]],
  ])(
    "%s: not aria-disabled, emits once with the order",
    async (name, order) => {
      const table = mount();
      await beforeToggle(table, "open");
      const target = await lineButton(table, name);
      expect(target.hasAttribute("aria-disabled")).toBe(false);
      target.click();
      await tick();
      expect(table.oncolumnstate.mock.calls).toEqual([[{ hidden: [], order }]]);
    },
  );
});

describe("COL-08, the move buttons' order in each entry, in the simulated DOM", () => {
  it("each entry holds Move earlier, Move later and More actions, in that order, and its line Move to start and Move to end", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const names = within(dialogOf(table))
      .getAllByRole("button", { hidden: true })
      .map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(names).toEqual(
      ["Name", "Code", "Date"].flatMap((label) =>
        ["Move earlier", "Move later", "More actions"].map(
          (words) => `${words} ${label}`,
        ),
      ),
    );
    await eachLine(table, ["Name", "Code", "Date"], (label) => {
      expect(lineNames(table, label)).toEqual([
        `Move to start ${label}`,
        `Move to end ${label}`,
      ]);
    });
  });

  // Sticky columns stay first and have no move buttons (STK-07); start and end are those of the columns that can move
  it("with Name and Code sticky: no move button or More actions of theirs, Date's buttons all at their end and aria-disabled but More actions", async () => {
    const table = mount({
      columns: columns.map((column) =>
        column.id === "date" ? column : { ...column, sticky: true },
      ),
    });
    await beforeToggle(table, "open");
    const dialog = dialogOf(table);
    const states = () =>
      within(dialog)
        .getAllByRole("button", { hidden: true })
        .map((el) => [
          (el.textContent ?? "").replace(/\s+/g, " ").trim(),
          el.getAttribute("aria-disabled"),
        ]);
    expect(states()).toEqual([
      ["Move earlier Date", "true"],
      ["Move later Date", "true"],
      ["More actions Date", null],
    ]);
    await eachLine(table, ["Date"], () => {
      expect(states().slice(3)).toEqual([
        ["Move to start Date", "true"],
        ["Move to end Date", "true"],
      ]);
    });
    for (const words of ["Move to start", "Move to end"]) {
      (await lineButton(table, `${words} Date`)).click();
      await tick();
    }
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("with Name sticky, Move to start Date puts Date first after Name, and Move to end Code puts Code last", async () => {
    const table = mount({
      columns: columns.map((column) =>
        column.id === "name" ? { ...column, sticky: true } : column,
      ),
    });
    await beforeToggle(table, "open");
    expect(
      (await lineButton(table, "Move to start Code")).getAttribute(
        "aria-disabled",
      ),
    ).toBe("true");
    (await lineButton(table, "Move to start Date")).click();
    await tick();
    (await lineButton(table, "Move to end Code")).click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["name", "date", "code"] }],
      [{ hidden: [], order: ["name", "date", "code"] }],
    ]);
  });
});

describe("COL-10, the move buttons at the ends in the simulated DOM", () => {
  it.each([
    "Move to start Name",
    "Move earlier Name",
    "Move later Date",
    "Move to end Date",
  ])("%s: aria-disabled, a press emits nothing", async (name) => {
    const table = mount();
    await beforeToggle(table, "open");
    const target = await lineButton(table, name);
    expect(target.getAttribute("aria-disabled")).toBe("true");
    expect(target.disabled).toBe(false);
    target.click();
    await tick();
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });
});

describe("COL-10, COL-32 and COL-41, a press on a move, width or More actions button focuses it without scrolling, in the simulated DOM", () => {
  // The focus that stays on the button is a browser row; here the call that keeps the page from scrolling to it
  it.each([
    "Move later Name",
    "Move earlier Name",
    "Move to start Code",
    "Move to end Code",
    "Wider Name",
    "More actions Name",
  ])("%s", async (name) => {
    const table = mount({
      columnState: { hidden: [], widths: { name: 200 } },
    });
    await beforeToggle(table, "open");
    const target = await lineButton(table, name);
    const focus = vi.spyOn(target, "focus");
    target.click();
    await tick();
    expect(focus.mock.calls[0]).toEqual([{ preventScroll: true }]);
  });
});

describe("COL-11, focus back on the moved column's button in the simulated DOM", () => {
  const follows: DataTableColumnState = {
    hidden: [],
    order: ["code", "name", "date"],
  };

  it("once the next order is drawn, the pressed button that lost focus is focused, without scrolling", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const pressed = entryButton(table, "Move later Name");
    pressed.click();
    await tick();
    expect(
      document.activeElement,
      "could not check: the simulated DOM focused the button inside the popover",
    ).not.toBe(pressed);
    const focus = vi.spyOn(pressed, "focus");
    await table.rerender({ columnState: follows });
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it("is not taken back once focus has gone elsewhere", async () => {
    const table = mount();
    await beforeToggle(table, "open");
    const pressed = entryButton(table, "Move later Name");
    pressed.click();
    await tick();
    expect(
      table.oncolumnstate.mock.calls,
      "could not check: the press did not emit the move",
    ).toEqual([[follows]]);
    const elsewhere = document.createElement("input");
    document.body.append(elsewhere);
    try {
      elsewhere.focus();
      expect(
        document.activeElement,
        "could not check: no focus elsewhere",
      ).toBe(elsewhere);
      const focus = vi.spyOn(pressed, "focus");
      await table.rerender({ columnState: follows });
      expect(focus).not.toHaveBeenCalled();
    } finally {
      elsewhere.remove();
    }
  });
});

// The chooser's width buttons (COL-21's chooser row, COL-32, COL-34, COL-35, COL-36): real-browser statements
// (site/browser/columns-widths.spec.ts); these rows pin the buttons' handler in the simulated DOM. Name 200, Code 120,
// Date 120, with another key and an invalid entry that every emitted state passes on as given (as COL-22's rows). The
// focus a press keeps is a browser row: the simulated DOM gives no focus inside a popover it has not shown
const sized = (name: number, rest: object = {}): DataTableColumnState =>
  ({
    hidden: [],
    x: 1,
    ...rest,
    widths: { name, code: 120, date: "wide" } as unknown,
  }) as DataTableColumnState;
// `hidden`: the simulated DOM never shows the popover, so its content has no accessible tree
const widthButtons = (table: Table) =>
  within(dialogOf(table))
    .queryAllByRole("button", { hidden: true })
    .filter((element) =>
      /^(Narrower|Wider) /.test((element.textContent ?? "").trim()),
    );
const sizeButton = (table: Table, name: string) => lineButton(table, name);

describe("COL-21, the chooser holds no Narrower or Wider while the columns are not resizable", () => {
  it.each<[string, DataTableColumnState]>([
    ["widths not given", { hidden: [] }],
    ["widths null", { hidden: [], widths: null }],
  ])("%s: none; resizable: one of each per entry", async (_, state) => {
    const table = mount({ columnState: state });
    await beforeToggle(table, "open");
    expect(
      within(dialogOf(table)).getAllByRole("checkbox", { hidden: true }),
      "could not check: the chooser is not open",
    ).toHaveLength(3);
    // Each line shown holds its move buttons (so an empty list is no hidden line) and no width button
    await eachLine(table, ["Name", "Code", "Date"], (label) => {
      expect(lineNames(table, label)).toEqual([
        `Move to start ${label}`,
        `Move to end ${label}`,
      ]);
      expect(widthButtons(table)).toEqual([]);
    });
    await table.rerender({ columnState: sized(200) });
    const found: string[] = [];
    await eachLine(table, ["Name", "Code", "Date"], (label) => {
      found.push(
        ...widthButtons(table).map((element) =>
          (element.textContent ?? "").trim(),
        ),
      );
      expect(lineNames(table, label)).toEqual([
        `Move to start ${label}`,
        `Move to end ${label}`,
        `Narrower ${label}`,
        `Wider ${label}`,
      ]);
    });
    expect(found).toEqual(
      ["Name", "Code", "Date"].flatMap((label) => [
        `Narrower ${label}`,
        `Wider ${label}`,
      ]),
    );
  });
});

describe("COL-32, a press on Narrower or Wider in the simulated DOM", () => {
  it.each<[string, number, string, number]>([
    ["200, Wider Name", 200, "Wider Name", 210],
    ["200, Narrower Name", 200, "Narrower Name", 190],
    ["55, Narrower Name", 55, "Narrower Name", 50],
    ["995, Wider Name", 995, "Wider Name", 1000],
  ])("%s: emits once, with the next width", async (_, from, name, next) => {
    const table = mount({ columnState: sized(from) });
    await beforeToggle(table, "open");
    const target = await sizeButton(table, name);
    expect(target.hasAttribute("aria-disabled")).toBe(false);
    target.click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ ...sized(from), widths: { name: next, code: 120, date: "wide" } }],
    ]);
  });

  it.each<[string, number, string, string]>([
    ["50, Narrower Name", 50, "Narrower Name", "Wider Name"],
    ["1000, Wider Name", 1000, "Wider Name", "Narrower Name"],
  ])("%s: aria-disabled, no call", async (_, from, name, other) => {
    const table = mount({ columnState: sized(from) });
    await beforeToggle(table, "open");
    const target = await sizeButton(table, name);
    expect(target.getAttribute("aria-disabled")).toBe("true");
    expect(target.disabled).toBe(false);
    target.click();
    await tick();
    expect(table.oncolumnstate).not.toHaveBeenCalled();
    // The control: the other button of the entry is not at its bound
    expect((await sizeButton(table, other)).hasAttribute("aria-disabled")).toBe(
      false,
    );
  });
});

// The words of a press on Narrower or Wider (#1759), once `columnState` shows the column at the width the press asked
// for. A real page's share (the words once, heard and not shown) is site/browser/columns-widths.spec.ts
describe("resize announcements in the simulated DOM", () => {
  // Any column's resize words, so a wrong announcement is seen whatever it names
  const ANY = "pixels";

  // Presses the chooser's button and checks that it emitted the column at the asked width
  async function press(
    table: Table,
    name: string,
    asked: number,
  ): Promise<void> {
    table.oncolumnstate.mockClear();
    (await sizeButton(table, name)).click();
    await tick();
    expect(
      table.oncolumnstate.mock.calls.map(([next]) => next.widths?.name),
      "could not check: the press did not emit the width once",
    ).toEqual([asked]);
  }
  async function opened(
    width: number,
    extra: Partial<DataTableProps<Item>> = {},
  ): Promise<Table> {
    const table = mount({ columnState: sized(width), ...extra });
    await beforeToggle(table, "open");
    return table;
  }

  it.each<[number, string, number, string]>([
    [200, "Wider Name", 210, "Name width 210 pixels"],
    [200, "Narrower Name", 190, "Name width 190 pixels"],
    [995, "Wider Name", 1000, "Name width 1,000 pixels"],
  ])(
    "%s, %s, columnState follows: the words, added once",
    async (from, name, asked, words) => {
      const table = await opened(from);
      const seen = watchAdditions(table.container, words);
      await press(table, name, asked);
      expect(seen.added(), "could not check: words before the answer").toBe(0);
      await table.rerender({ columnState: sized(asked) });
      expect(seen.inRegion()).toBe(true);
      // A later state with the same width adds nothing
      await table.rerender({ columnState: sized(asked) });
      expect(seen.added()).toBe(1);
    },
  );

  it("a press for a column that is not the first names that column", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, "Code width 130 pixels");
    (await sizeButton(table, "Wider Code")).click();
    await tick();
    const [[next]] = table.oncolumnstate.mock.calls;
    await table.rerender({ columnState: next });
    expect(seen.added()).toBe(1);
  });

  it("an answer without widths, which ends the resizing: nothing", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, ANY);
    await press(table, "Wider Name", 210);
    await table.rerender({ columnState: { hidden: [] } });
    expect(seen.added()).toBe(0);
  });

  it.each<[string, number]>([
    ["the width it had", 200],
    ["another width", 205],
  ])(
    "a first columnState with %s: nothing, also once a later one shows the asked width",
    async (_, shown) => {
      const table = await opened(200);
      const seen = watchAdditions(table.container, ANY);
      await press(table, "Wider Name", 210);
      await table.rerender({ columnState: sized(shown) });
      await table.rerender({ columnState: sized(210) });
      expect(seen.inRegion()).toBe(false);
      expect(seen.added()).toBe(0);
    },
  );

  it("a press the application does not answer announces nothing", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, ANY);
    await press(table, "Wider Name", 210);
    await table.rerender({ caption: "Orders of today" });
    expect(seen.added()).toBe(0);
  });

  it("the same step made again, after the application put the width back, is added again", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, "Name width 210 pixels");
    await press(table, "Wider Name", 210);
    await table.rerender({ columnState: sized(210) });
    expect(seen.added(), "could not check: no first announcement").toBe(1);
    await table.rerender({ columnState: sized(200) });
    await press(table, "Wider Name", 210);
    await table.rerender({ columnState: sized(210) });
    expect(seen.added()).toBe(2);
  });

  it.each<[number, string]>([
    [50, "Narrower Name"],
    [1000, "Wider Name"],
  ])("%s, %s, at the bound: nothing", async (width, name) => {
    const table = await opened(width);
    const seen = watchAdditions(table.container, ANY);
    const target = await sizeButton(table, name);
    expect(
      target.getAttribute("aria-disabled"),
      "could not check: the button is not at its bound",
    ).toBe("true");
    target.click();
    await tick();
    await table.rerender({ columnState: sized(width) });
    expect(seen.added()).toBe(0);
  });

  it("a fault ends the resize words and does not add them again", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, "Name width 210 pixels");
    await press(table, "Wider Name", 210);
    const follows = sized(210);
    await table.rerender({ columnState: follows });
    expect(seen.added(), "could not check: no announcement").toBe(1);
    // The fault: a caption that is empty, and back
    await table.rerender({ columnState: follows, caption: " " });
    expect(
      table.container.querySelector('[role="alert"]'),
      "could not check: no fault",
    ).not.toBeNull();
    expect(seen.inRegion()).toBe(false);
    await table.rerender({ columnState: follows, caption: "Orders" });
    expect(table.container.querySelector('[role="alert"]')).toBeNull();
    expect(seen.inRegion()).toBe(false);
    expect(seen.added()).toBe(1);
  });

  // The state that answers the press comes with a `columns` that is not a list: no column can be looked up
  it("a resize pending when the input turns invalid: the alert, and nothing announced", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => errors.mockRestore());
    const table = await opened(200);
    const seen = watchAdditions(table.container, ANY);
    await press(table, "Wider Name", 210);
    const invalid = {
      columns: "name",
      columnState: sized(210),
    } as unknown as Partial<DataTableProps<Item>>;
    await table.rerender(invalid);
    expect(within(table.container).getAllByRole("alert")).toHaveLength(1);
    expect(seen.added()).toBe(0);
  });

  // As an application's own deep $state object, of which it assigns one width or splices the order: `columnState`, its
  // `widths` and its `order` stay the same objects, and only the entries tell their readers
  it("a columnState whose entries the application changes in place is announced: a width, then a move", async () => {
    // The object, and the call that tells the readers of its entries alone
    const told = <T extends object>(held: T): [T, () => void] => {
      let changed = (): void => {};
      const subscribe = createSubscriber((update) => {
        changed = update;
      });
      const get = (target: T, key: string | symbol): unknown => {
        subscribe();
        return Reflect.get(target, key);
      };
      return [new Proxy(held, { get }), () => changed()];
    };
    const widths = { name: 200 };
    const order = ["name", "code", "date"];
    const [toldWidths, widthsChanged] = told(widths);
    const [toldOrder, orderChanged] = told(order);
    const table = await opened(200, {
      columnState: { hidden: [], widths: toldWidths, order: toldOrder },
    });
    const resized = watchAdditions(table.container, "Name width 210 pixels");
    await press(table, "Wider Name", 210);
    widths.name = 210;
    widthsChanged();
    await tick();
    expect(resized.added()).toBe(1);
    const moved = watchAdditions(table.container, "Name moved to position 2");
    entryButton(table, "Move later Name").click();
    await tick();
    order.splice(0, 2, "code", "name");
    orderChanged();
    await tick();
    expect(moved.added()).toBe(1);
  });

  it("the words of a move replace those of a resize, and the reverse", async () => {
    const table = await opened(200);
    const resized = watchAdditions(table.container, ANY);
    const moved = watchAdditions(table.container, "moved to position");
    await press(table, "Wider Name", 210);
    await table.rerender({ columnState: sized(210) });
    expect(resized.inRegion(), "could not check: no resize words").toBe(true);
    entryButton(table, "Move later Name").click();
    await tick();
    const order = ["code", "name", "date"];
    await table.rerender({ columnState: sized(210, { order }) });
    expect(moved.inRegion(), "could not check: no move words").toBe(true);
    expect(resized.inRegion()).toBe(false);
    await press(table, "Wider Name", 220);
    await table.rerender({ columnState: sized(220, { order }) });
    expect(resized.inRegion()).toBe(true);
    expect(moved.inRegion()).toBe(false);
  });

  it("a width changed by a key on the separator is not announced", async () => {
    const table = await opened(200);
    const seen = watchAdditions(table.container, ANY);
    const separator = within(table.container).getByRole("separator", {
      name: "Name width",
    });
    await fireEvent.keyDown(separator, { key: "ArrowRight" });
    expect(
      table.oncolumnstate.mock.calls,
      "could not check: the key did not emit the width",
    ).toEqual([[sized(210)]]);
    await table.rerender({ columnState: sized(210) });
    expect(seen.added()).toBe(0);
  });

  it("messages.columnResized replaces the words, called with the label and the width as a number", async () => {
    const table = await opened(995, {
      messages: {
        columnResized: ({
          label,
          width,
        }: Readonly<{ label: string; width: number }>) =>
          `${label} is now ${typeof width} ${String(width)}`,
      },
    });
    const seen = watchAdditions(table.container, "Name is now number 1000");
    await press(table, "Wider Name", 1000);
    await table.rerender({ columnState: sized(1000) });
    expect(seen.inRegion()).toBe(true);
    expect(seen.added()).toBe(1);
  });
});

describe("COL-32, a press from a column's default width in the simulated DOM", () => {
  // Date's entry is not a number and Code has none: each is drawn at 150 (COL-21), and a press steps from there
  it.each<[string, string, Record<string, unknown>]>([
    ["an invalid entry, Wider Date", "Wider Date", { date: 160 }],
    ["no entry, Wider Code", "Wider Code", { code: 160 }],
  ])("%s: 160", async (_, name, change) => {
    const given = {
      hidden: [],
      widths: { name: 200, date: "wide" },
    } as unknown as DataTableColumnState;
    const table = mount({ columnState: given });
    await beforeToggle(table, "open");
    (await sizeButton(table, name)).click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], widths: { name: 200, date: "wide", ...change } }],
    ]);
  });
});

describe("COL-34, a hidden column's width in the simulated DOM", () => {
  it("is passed on by a press on Wider Name, and its entry holds the buttons", async () => {
    const state = {
      hidden: ["code"],
      widths: { name: 200, code: 300 },
    };
    const table = mount({ columnState: state });
    await beforeToggle(table, "open");
    (await sizeButton(table, "Wider Name")).click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: ["code"], widths: { name: 210, code: 300 } }],
    ]);
    (await sizeButton(table, "Wider Code")).click();
    await tick();
    expect(table.oncolumnstate.mock.calls[1]).toEqual([
      { hidden: ["code"], widths: { name: 200, code: 310 } },
    ]);
  });
});

describe("COL-35, a press on Wider changes nothing until columnState does, in the simulated DOM", () => {
  it("leaves the separator's value and the buttons as columnState gives them", async () => {
    const table = mount({ columnState: sized(995) });
    await beforeToggle(table, "open");
    const separator = within(table.container).getByRole("separator", {
      name: "Name width",
    });
    (await sizeButton(table, "Wider Name")).click();
    await tick();
    expect(
      table.oncolumnstate,
      "could not check: the press emitted nothing",
    ).toHaveBeenCalledOnce();
    expect(separator.getAttribute("aria-valuenow")).toBe("995");
    expect(
      (await sizeButton(table, "Wider Name")).hasAttribute("aria-disabled"),
    ).toBe(false);
  });
});

describe("COL-36, the width buttons' words in the simulated DOM", () => {
  it("come from narrower and wider, the label after them", async () => {
    const table = mount({
      columnState: sized(200),
      messages: { narrower: "Schmaler", wider: "Breiter" },
    });
    await beforeToggle(table, "open");
    // The line opens by "More actions", whose words the test leaves at their default
    moreOf(table, "Name").click();
    await tick();
    expect(await sizeButton(table, "Schmaler Name")).toBeTruthy();
    expect(await sizeButton(table, "Breiter Name")).toBeTruthy();
    expect(
      within(dialogOf(table)).queryAllByRole("button", {
        name: /^(Narrower|Wider) /,
        hidden: true,
      }),
    ).toEqual([]);
  });
});

// COL-44 to COL-46: real-browser statements (site/browser/chooser-find.spec.ts); these rows pin the field's count, its
// narrowing, its status element and its reset in the simulated DOM, where the mutation run can see them. The simulated
// DOM cannot focus inside a popover it never shows, so no row asserts focus.
describe("COL-44 to COL-46, the chooser's find field in the simulated DOM", () => {
  // Name, Code, Date, then Extra 1 to Extra `count - 3`
  const listOf = (count: number): DataTableColumn<Item>[] => [
    ...columns,
    ...Array.from({ length: count - 3 }, (_, index) => ({
      id: `extra-${String(index + 1)}`,
      label: `Extra ${String(index + 1)}`,
      value: () => "x",
    })),
  ];
  const withColumns = (
    count: number,
    extra: Partial<DataTableProps<Item>> = {},
  ) => mount({ columns: listOf(count), ...extra });
  const findOf = (table: Table) =>
    dialogOf(table).querySelector<HTMLInputElement>('input[type="search"]');
  const statusOf = (table: Table) =>
    dialogOf(table).querySelector('[role="status"]');
  const shown = (table: Table) =>
    [...dialogOf(table).querySelectorAll(".sdt-option label")].map((label) =>
      label.textContent.trim(),
    );
  async function type(table: Table, text: string) {
    const find = findOf(table);
    if (!find) throw new Error("could not check: no find field");
    await fireEvent.input(find, { target: { value: text } });
  }

  it.each<[string, number, string[], boolean]>([
    ["10 entries: no find field", 10, [], false],
    [
      "11 entries: a find field, named Find columns, before the first box",
      11,
      [],
      true,
    ],
    [
      "11 entries, three hidden: a find field, named Find columns, before the first box",
      11,
      ["code", "date", "extra-1"],
      true,
    ],
  ])("%s", async (_, count, hidden, present) => {
    const table = withColumns(count, { columnState: { hidden } });
    await beforeToggle(table, "open");
    const find = findOf(table);
    expect(find !== null).toBe(present);
    if (find) {
      expect(find.getAttribute("aria-label")).toBe("Find columns");
      expect(dialogOf(table).querySelector("input")).toBe(find);
    }
  });

  it("narrows by label, ignoring case, and emits nothing", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    await type(table, "NAME");
    expect(shown(table)).toEqual(["Name"]);
    await type(table, "extra 1");
    expect(shown(table)).toEqual(["Extra 1"]);
    await type(table, "a");
    expect(shown(table)).not.toContain("Code");
    expect(shown(table)).toHaveLength(10);
    await type(table, "");
    expect(shown(table)).toHaveLength(11);
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("holds the words of an empty match in a status element that is there before them", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    const region = statusOf(table);
    expect(region?.textContent.trim()).toBe("");
    await type(table, "a");
    expect(region?.textContent.trim()).toBe("");
    await type(table, "xyz");
    expect(shown(table)).toEqual([]);
    expect(statusOf(table)).toBe(region);
    expect(region?.textContent.trim()).toBe("No columns match.");
    await type(table, "");
    expect(region?.textContent.trim()).toBe("");
  });

  it("has no status element without the field", async () => {
    const table = withColumns(10);
    await beforeToggle(table, "open");
    expect(statusOf(table)).toBeNull();
  });

  it("drops the text when the chooser is closed and opened again", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    await type(table, "extra 1");
    await beforeToggle(table, "closed");
    await beforeToggle(table, "open");
    expect(findOf(table)?.value).toBe("");
    expect(shown(table)).toHaveLength(11);
  });

  it("hides an entry's open line with its entry and shows it again with it", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    moreOf(table, "Code").click();
    await tick();
    const far = () =>
      within(dialogOf(table)).queryByRole("button", {
        name: "Move to start Code",
        hidden: true,
      });
    expect(far(), "could not check: Code's line did not open").not.toBeNull();
    await type(table, "name");
    expect(far()).toBeNull();
    await type(table, "code");
    expect(far()).not.toBeNull();
  });

  it("a box pressed in a narrowed list hides its column among all of them", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    await type(table, "date");
    box(table, "Date").click();
    await tick();
    expect(table.oncolumnstate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ hidden: ["date"] }),
    );
  });

  it("shows every entry again when the columns drop to 10 with text typed", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    await type(table, "extra 1");
    await table.rerender({ columns: listOf(10) });
    expect(findOf(table)).toBeNull();
    expect(shown(table)).toHaveLength(10);
  });

  it("a move button of a narrowed list moves in the whole order", async () => {
    const table = withColumns(11);
    await beforeToggle(table, "open");
    await type(table, "extra 1");
    const earlier = entryButton(table, "Move earlier Extra 1");
    expect(earlier.getAttribute("aria-disabled")).toBeNull();
    earlier.click();
    await tick();
    expect(table.oncolumnstate).toHaveBeenCalledOnce();
    const [next] = table.oncolumnstate.mock.calls[0];
    expect(next.order?.slice(0, 5)).toEqual([
      "name",
      "code",
      "extra-1",
      "date",
      "extra-2",
    ]);
  });
});

// COL-41 and COL-43 are real-browser statements (site/browser/columns-more.spec.ts, chooser-icons.spec.ts); these rows
// pin what the simulated DOM can see of an entry's buttons and its line, where the mutation run can see them (#828)
describe("COL-41 and COL-43, an entry's glyphs, titles and line in the simulated DOM", () => {
  const mountResizable = () =>
    mount({ columnState: { hidden: [], widths: {} } });
  // A button of an entry's open line, by its name, or null while that line is closed
  const lineOf = (table: Table, name: string) =>
    within(dialogOf(table)).queryByRole("button", { name, hidden: true });
  // Code's buttons, its line open: Move earlier, Move later, More actions, Move to start, Move to end, Narrower, Wider
  async function codeButtons(table: Table) {
    await beforeToggle(table, "open");
    await lineButton(table, "Move to start Code");
    const buttons = within(dialogOf(table))
      .getAllByRole("button", { hidden: true })
      .filter((el) => (el.textContent ?? "").trim().endsWith(" Code"));
    expect(buttons, "could not check: Code has not seven buttons").toHaveLength(
      7,
    );
    return buttons;
  }

  it("each of Code's seven buttons draws a glyph, and no two alike", async () => {
    const buttons = await codeButtons(mountResizable());
    const paths = buttons.map((el) => el.querySelector("svg path"));
    for (const path of paths) {
      expect(path?.getAttribute("d")).toBeTruthy();
      // The width is the glyph's look, left to the eye (COL-43); the row asks only that the component sets one, as the
      // engine's default of 1 would draw it thinner: the mutation run's check of the default, not a look check
      expect(path?.getAttribute("stroke-width")).toBeTruthy();
    }
    expect(new Set(paths.map((path) => path?.getAttribute("d"))).size).toBe(7);
  });

  // The three dots of More actions are points, which a line's width would leave too faint to see: their stroke is
  // heavier than the arrows', whatever the two widths are
  it("the dots of More actions are drawn heavier than the lines of Code's other glyphs", async () => {
    const table = mountResizable();
    const buttons = await codeButtons(table);
    const more = moreOf(table, "Code");
    const width = (el: HTMLElement) =>
      Number(el.querySelector("svg path")?.getAttribute("stroke-width"));
    const others = buttons.filter((el) => el !== more).map(width);
    expect(others).toHaveLength(6);
    expect(width(more)).toBeGreaterThan(Math.max(...others));
  });

  it("each of Code's seven buttons has its name as its title", async () => {
    const buttons = await codeButtons(mountResizable());
    for (const el of buttons)
      expect(el.getAttribute("title")).toBe(
        (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      );
  });

  it("More actions controls its line by an id the document finds", async () => {
    const table = mountResizable();
    await beforeToggle(table, "open");
    await lineButton(table, "Move to start Code");
    const id = moreOf(table, "Code").getAttribute("aria-controls") ?? "";
    expect(
      document
        .getElementById(id)
        ?.contains(entryButton(table, "Move to start Code")),
    ).toBe(true);
  });

  it("a second press on More actions closes its line", async () => {
    const table = mountResizable();
    await beforeToggle(table, "open");
    moreOf(table, "Code").click();
    await tick();
    expect(
      moreOf(table, "Code").getAttribute("aria-expanded"),
      "could not check: the line did not open",
    ).toBe("true");
    moreOf(table, "Code").click();
    await tick();
    expect(moreOf(table, "Code").getAttribute("aria-expanded")).toBe("false");
    expect(lineOf(table, "Move to start Code")).toBeNull();
  });

  it("a chooser opened again shows every line closed", async () => {
    const table = mountResizable();
    await beforeToggle(table, "open");
    moreOf(table, "Code").click();
    await tick();
    expect(
      moreOf(table, "Code").getAttribute("aria-expanded"),
      "could not check: the line did not open",
    ).toBe("true");
    await beforeToggle(table, "closed");
    await beforeToggle(table, "open");
    expect(moreOf(table, "Code").getAttribute("aria-expanded")).toBe("false");
    expect(lineOf(table, "Move to start Code")).toBeNull();
  });

  it("a sticky column's line opens while the columns are resizable and closes when they stop being", async () => {
    const stickyName = columns.map((column) =>
      column.id === "name" ? { ...column, sticky: true } : column,
    );
    const table = mount({
      columns: stickyName,
      columnState: { hidden: [], widths: {} },
    });
    await beforeToggle(table, "open");
    moreOf(table, "Name").click();
    await tick();
    expect(moreOf(table, "Name").getAttribute("aria-expanded")).toBe("true");
    await table.rerender({ columnState: { hidden: [] } });
    expect(
      within(dialogOf(table)).queryByRole("button", {
        name: "More actions Name",
        hidden: true,
      }),
    ).toBeNull();
    // No line is left open, not even an empty one: its class is the line's styling hook (docs/styling.md)
    expect(dialogOf(table).querySelector(".sdt-sizes")).toBeNull();
  });
});
