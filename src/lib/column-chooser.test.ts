import { render, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { nextColumnState } from "./columns.js";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableProps,
} from "./types.ts";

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
  it.each<[string, DataTableColumnState | null | undefined, string, unknown]>([
    ["none hidden, Code", { hidden: [] }, "code", { hidden: ["code"] }],
    ["Code hidden, Code", { hidden: ["code"] }, "code", { hidden: [] }],
    [
      "Code hidden, Date",
      { hidden: ["code"] },
      "date",
      { hidden: ["code", "date"] },
    ],
    ["no state, Code", null, "code", { hidden: ["code"] }],
    ["an undefined state, Code", undefined, "code", { hidden: ["code"] }],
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

  // The chooser passes the list the table applies: none while the given one names every column (COL-25), so a press
  // builds on that, not on the given list
  it("builds on the applied list, not the given one", () => {
    const order = ["date"];
    expect(
      nextColumnState({ hidden: ["name", "code", "date"], order }, [], "code"),
    ).toEqual({ hidden: ["code"], order });
  });

  it("passes the other keys on as given and leaves the given state alone", () => {
    const widths = { name: 120 };
    const order = ["date", "name", "code"];
    const state = Object.freeze({
      hidden: Object.freeze(["code"]) as string[],
      order,
      widths,
    });
    // The type of the column state does not hold the order and the widths yet; the function passes them on
    const next = nextColumnState(
      state,
      state.hidden,
      "date",
    ) as unknown as Record<string, unknown>;
    expect(next).toEqual({ hidden: ["code", "date"], order, widths });
    expect(next.order).toBe(order);
    expect(next.widths).toBe(widths);
    expect(state.hidden).toEqual(["code"]);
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

// What a key press sends to `target`; returns the event and whether an application listener on `document` received it
function press(target: Element, key: string) {
  const reached = vi.fn();
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  document.addEventListener("keydown", reached);
  try {
    target.dispatchEvent(event);
  } finally {
    document.removeEventListener("keydown", reached);
  }
  return { event, reached: reached.mock.calls.length > 0 };
}

describe("COL-05, a press on a chooser box in the simulated DOM", () => {
  it.each<[string, DataTableColumnState, string, DataTableColumnState]>([
    ["Code", { hidden: [] }, "Code", { hidden: ["code"] }],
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
  it("checks every box, marks none, and a press on Code emits Code alone", async () => {
    const table = mount({ columnState: { hidden: ["name", "code", "date"] } });
    await beforeToggle(table, "open");
    for (const label of ["Name", "Code", "Date"]) {
      expect(box(table, label).checked).toBe(true);
      expect(box(table, label).hasAttribute("aria-disabled")).toBe(false);
    }
    box(table, "Code").click();
    await tick();
    expect(table.oncolumnstate.mock.calls).toEqual([[{ hidden: ["code"] }]]);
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
    for (const label of ["Name", "Code", "Date"])
      expect(box(table, label).hasAttribute("aria-disabled")).toBe(false);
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
      const { event, reached } = press(row.target(table), "Escape");
      expect(hide).toHaveBeenCalledOnce();
      expect(event.defaultPrevented).toBe(true);
      expect(reached).toBe(false);
      expect(document.activeElement).toBe(button(table));
    },
  );

  it("Escape on the button of the closed chooser is left to the application", () => {
    const table = mount();
    const hide = stubHide(table);
    const { event, reached } = press(button(table), "Escape");
    expect(hide).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toBe(true);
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
});
