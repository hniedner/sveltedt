import { render, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

interface Item {
  id: string;
  name: string;
}

// No marker: the opening, closing and focus statements are real-browser ones (site/browser/filter-dialog-focus.spec.ts);
// these rows pin the dialog's handlers in the simulated DOM, where unit tests and the mutation run can see them. The
// simulated DOM never opens a popover and has no showPopover or hidePopover, so a row sends the events a browser would.
const columns: DataTableColumn<Item>[] = [
  {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
    filter: { kind: "text" },
  },
  {
    id: "status",
    label: "Status",
    value: ({ row }) => row.name,
    filter: {
      kind: "categorical",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  },
];

function mount(extra: Partial<DataTableProps<Item>> = {}) {
  return render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Alpha" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    onfilters: () => undefined,
    ...extra,
  });
}

type Table = ReturnType<typeof mount>;

const dialogOf = (table: Table, index: number) => {
  const dialog =
    table.container.querySelectorAll<HTMLElement>("[popover]")[index];
  if (!dialog) throw new Error(`no dialog ${index}`);
  return dialog;
};

const nameButton = (table: Table) =>
  within(table.container).getByRole("button", { name: "Filter Name" });

// What a browser sends just before it shows or hides a popover
async function beforeToggle(table: Table, index: number, to: string) {
  dialogOf(table, index).dispatchEvent(
    Object.assign(new Event("beforetoggle"), { newState: to }),
  );
  await tick();
}

describe("FILT-11, the filter button's state in the simulated DOM", () => {
  it("is the dialog's alone: the button names it by popovertarget and carries no aria-expanded", async () => {
    const table = mount();
    const button = within(table.container).getByRole("button", {
      name: "Filter Name",
    });
    expect(button.getAttribute("popovertarget")).toBe(dialogOf(table, 0).id);
    await beforeToggle(table, 0, "open");
    expect(button.hasAttribute("aria-expanded")).toBe(false);
  });
});

// What a browser sends once it has shown or hidden a popover
async function toggled(table: Table, index: number, to: string) {
  dialogOf(table, index).dispatchEvent(
    Object.assign(new Event("toggle"), { newState: to }),
  );
  await tick();
}

// The simulated DOM refuses focus inside a popover it never shows, so these rows watch the field's focus call
describe("FILT-12, the first field takes focus in the simulated DOM", () => {
  it.each([
    { index: 0, field: "Filter Name text" },
    { index: 1, field: "Active" },
  ])("dialog $index: its toggle to open focuses $field", async (row) => {
    const table = mount();
    await beforeToggle(table, row.index, "open");
    const focus = vi.spyOn(
      within(table.container).getByLabelText(row.field, { exact: true }),
      "focus",
    );
    await toggled(table, row.index, "open");
    expect(focus).toHaveBeenCalledOnce();
  });

  it("Kind's dialog of 11 options: its toggle to open focuses the find field", async () => {
    const table = mount({
      columns: [
        {
          id: "kind",
          label: "Kind",
          value: ({ row }) => row.name,
          filter: {
            kind: "categorical",
            options: Array.from({ length: 11 }, (_, index) => ({
              value: `k${String(index + 1)}`,
              label: `Kind ${String(index + 1)}`,
            })),
          },
        },
      ],
    });
    await beforeToggle(table, 0, "open");
    const focus = vi.spyOn(
      within(table.container).getByLabelText("Find Kind options"),
      "focus",
    );
    await toggled(table, 0, "open");
    expect(focus).toHaveBeenCalledOnce();
  });

  it("a toggle to open that comes after an answer took the dialog away does nothing", async () => {
    const table = mount();
    await beforeToggle(table, 0, "open");
    const dialog = dialogOf(table, 0);
    const errors: unknown[] = [];
    const caught = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.error);
    };
    window.addEventListener("error", caught);
    onTestFinished(() => {
      window.removeEventListener("error", caught);
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    // Two rows with one id: the alert in place of the table
    await table.rerender({
      rows: [
        { id: "r1", name: "Alpha" },
        { id: "r1", name: "Beta" },
      ],
    });
    expect(within(table.container).getByRole("alert")).toBeTruthy();
    dialog.dispatchEvent(
      Object.assign(new Event("toggle"), { newState: "open" }),
    );
    expect(errors).toEqual([]);
  });

  it("a toggle to closed focuses nothing", async () => {
    const table = mount();
    await beforeToggle(table, 0, "open");
    const focus = vi.spyOn(
      within(table.container).getByLabelText("Filter Name text"),
      "focus",
    );
    await toggled(table, 0, "closed");
    expect(focus).not.toHaveBeenCalled();
  });
});

// What a key press sends to `target`; returns whether an application listener on `document` received it, and whether
// one on the element around the table did (the container it is rendered in, as an application's own modal would listen)
function press(
  target: Element,
  key: string,
  composing: { isComposing?: boolean; keyCode?: number } = {},
) {
  const reached = vi.fn();
  const around = vi.fn();
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...composing,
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

// The simulated DOM has no hidePopover, so each row gives the dialog one that records its calls
function stubHide(table: Table, index: number) {
  const hide = vi.fn();
  Object.assign(dialogOf(table, index), { hidePopover: hide });
  return hide;
}

describe("FILT-07 and FILT-36, Escape on an open filter dialog in the simulated DOM", () => {
  it.each([
    {
      on: "the field",
      target: (table: Table) =>
        within(table.container).getByLabelText("Filter Name text"),
    },
    { on: "the dialog", target: (table: Table) => dialogOf(table, 0) },
    {
      on: "the filter button",
      target: (table: Table) =>
        within(table.container).getByRole("button", { name: "Filter Name" }),
    },
  ])(
    "Escape on $on closes the dialog, focuses its button and goes no further",
    async (row) => {
      const table = mount();
      const hide = stubHide(table, 0);
      await beforeToggle(table, 0, "open");
      const button = within(table.container).getByRole("button", {
        name: "Filter Name",
      });
      // Without scrolling the window (A11Y-38)
      const focus = vi.spyOn(button, "focus");
      const { event, reached, around } = press(row.target(table), "Escape");
      expect(hide).toHaveBeenCalledOnce();
      expect(event.defaultPrevented).toBe(true);
      expect(reached).toBe(false);
      expect(around).toBe(false);
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      expect(document.activeElement).toBe(button);
    },
  );

  it("Escape on the filter button of a closed dialog is left to the application", () => {
    const table = mount();
    const hide = stubHide(table, 0);
    const { event, reached, around } = press(
      within(table.container).getByRole("button", { name: "Filter Name" }),
      "Escape",
    );
    expect(hide).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toBe(true);
    expect(around).toBe(true);
  });

  // An input method composing text takes Escape to cancel the composition, not to close the dialog; WebKit sends that
  // keydown after the composition ended, marked only by keyCode 229
  it.each([
    { engines: "Chromium and Firefox", composing: { isComposing: true } },
    { engines: "WebKit", composing: { keyCode: 229 } },
  ])(
    "Escape that cancels composed text in the open dialog's field ($engines) is left alone",
    async (row) => {
      const table = mount();
      const hide = stubHide(table, 0);
      await beforeToggle(table, 0, "open");
      const { event, reached } = press(
        within(table.container).getByLabelText("Filter Name text"),
        "Escape",
        row.composing,
      );
      expect(hide).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
      expect(reached).toBe(true);
    },
  );

  it("another key in the open dialog's field is left alone", async () => {
    const table = mount();
    const hide = stubHide(table, 0);
    await beforeToggle(table, 0, "open");
    const { event, reached } = press(
      within(table.container).getByLabelText("Filter Name text"),
      "a",
    );
    expect(hide).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toBe(true);
  });
});

// What a browser sends when focus leaves `from` for `to` (null: focus went to no element, as on a window switch)
function leave(from: Element, to: Element | null) {
  from.dispatchEvent(
    new FocusEvent("focusout", { bubbles: true, relatedTarget: to }),
  );
}

describe("FILT-20 and FILT-21, focus leaving an open filter dialog in the simulated DOM", () => {
  const field = (table: Table) =>
    within(table.container).getByLabelText("Filter Name text");
  const statusButton = (table: Table) =>
    within(table.container).getByRole("button", { name: "Filter Status" });

  it.each([
    {
      from: "the field",
      to: "the next filter button",
      hides: 1,
      leaving: field,
      going: statusButton,
    },
    {
      from: "the filter button",
      to: "the next filter button",
      hides: 1,
      leaving: nameButton,
      going: statusButton,
    },
    {
      from: "the field",
      to: "its own filter button",
      hides: 0,
      leaving: field,
      going: nameButton,
    },
    {
      from: "the filter button",
      to: "the field",
      hides: 0,
      leaving: nameButton,
      going: field,
    },
    {
      from: "the field",
      to: "the dialog itself",
      hides: 0,
      leaving: field,
      going: (table: Table) => dialogOf(table, 0),
    },
    {
      from: "the field",
      to: "no element",
      hides: 0,
      leaving: field,
      going: () => null,
    },
  ])("from $from to $to: hidePopover called $hides times", async (row) => {
    const table = mount();
    const hide = stubHide(table, 0);
    await beforeToggle(table, 0, "open");
    leave(row.leaving(table), row.going(table));
    expect(hide).toHaveBeenCalledTimes(row.hides);
  });

  it("focus leaving the filter button of a closed dialog hides nothing", () => {
    const table = mount();
    const hide = stubHide(table, 0);
    leave(nameButton(table), statusButton(table));
    expect(hide).not.toHaveBeenCalled();
  });
});

describe("FILT-63, a press on the filter button of its open dialog in the simulated DOM", () => {
  it.each([
    { state: "open", focused: 1 },
    { state: "closed", focused: 0 },
  ])(
    "dialog $state: a press focuses the button $focused times",
    async (row) => {
      const table = mount();
      await beforeToggle(table, 0, row.state);
      const button = nameButton(table);
      const focus = vi.spyOn(button, "focus");
      button.click();
      expect(focus).toHaveBeenCalledTimes(row.focused);
    },
  );
});

describe("FILT-24, a badge press in the simulated DOM", () => {
  // Status, second of two filtered columns: focus goes by the pressed badge's column
  it("Status's badge moves focus to Filter Status", () => {
    const clear = vi.fn();
    const table = mount({
      filters: {
        name: { kind: "text", text: "Beta" },
        status: { kind: "categorical", selected: ["active"] },
      },
      onfilters: clear,
    });
    // Without scrolling the window (A11Y-38)
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      within(table.container)
        .getByRole("button", { name: "Clear filter Status: Active" })
        .click();
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    } finally {
      focus.mockRestore();
    }
    expect(clear).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(
      within(table.container).getByRole("button", { name: "Filter Status" }),
    );
  });

  // With Name hidden, Status is the first header: its own filter button, not the one Name's place would give
  it("Status's badge moves focus to Filter Status while Name is hidden", () => {
    const table = mount({
      filters: {
        name: { kind: "text", text: "Beta" },
        status: { kind: "categorical", selected: ["active"] },
      },
      columnState: { hidden: ["name"] },
    });
    within(table.container)
      .getByRole("button", { name: "Clear filter Status: Active" })
      .click();
    expect(document.activeElement).toBe(
      within(table.container).getByRole("button", { name: "Filter Status" }),
    );
  });

  // #470: the box column's cell before the data cells of every row (SEL-01) shifts no focus
  it("Status's badge moves focus to Filter Status behind the box column", () => {
    const table = mount({
      filters: {
        name: { kind: "text", text: "Beta" },
        status: { kind: "categorical", selected: ["active"] },
      },
      selection: {
        isSelected: () => false,
        name: ({ row }) => `Select ${row.name}`,
      },
      onselectrow: () => undefined,
      onselectpage: () => undefined,
    });
    expect(within(table.container).getAllByRole("checkbox")).toHaveLength(2);
    within(table.container)
      .getByRole("button", { name: "Clear filter Status: Active" })
      .click();
    expect(document.activeElement).toBe(
      within(table.container).getByRole("button", { name: "Filter Status" }),
    );
  });

  // FILT-50 is a real-browser statement (site/browser/filter-dialog-focus.spec.ts): a hidden column has no filter
  // button, so focus goes to the region, which takes it by script with tabindex -1 until it loses it
  it("a hidden column's badge moves focus to the region, FILT-50", () => {
    const table = mount({
      filters: { name: { kind: "text", text: "Beta" } },
      columnState: { hidden: ["name"] },
    });
    // Without scrolling the window (A11Y-38)
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      within(table.container)
        .getByRole("button", {
          name: "Clear filter Name (hidden column): contains “Beta”",
        })
        .click();
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    } finally {
      focus.mockRestore();
    }
    const region = within(table.container).getByRole("region");
    expect(document.activeElement).toBe(region);
    expect(region.getAttribute("tabindex")).toBe("-1");
    region.blur();
    expect(region.hasAttribute("tabindex")).toBe(false);
  });

  it("an onfilters that moves focus itself on a badge press keeps its choice", () => {
    const own = document.body.appendChild(document.createElement("button"));
    onTestFinished(() => own.remove());
    const table = mount({
      filters: { name: { kind: "text", text: "Beta" } },
      onfilters: () => own.focus(),
    });
    within(table.container)
      .getByRole("button", { name: "Clear filter Name: contains “Beta”" })
      .click();
    expect(document.activeElement).toBe(own);
  });
});

// A11Y-37 and A11Y-38 are real-browser statements (site/browser/focus-scroll.spec.ts); these rows pin the hand-off of
// "Clear column filters", which goes with the badges, where the unit tests and the mutation run see it
describe('"Clear column filters" in the simulated DOM', () => {
  const filters = { name: { kind: "text" as const, text: "Beta" } };
  const clearAll = (table: Table) =>
    within(table.container).getByRole("button", {
      name: "Clear column filters",
    });

  it("a focused press emits no filters and moves focus to the table without scrolling", () => {
    const clear = vi.fn();
    const table = mount({ filters, onfilters: clear });
    const button = clearAll(table);
    button.focus();
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      button.click();
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    } finally {
      focus.mockRestore();
    }
    expect(clear).toHaveBeenCalledExactlyOnceWith({});
    expect(document.activeElement).toBe(
      within(table.container).getByRole("table"),
    );
  });

  it("a press without focus on the button leaves focus where it is", () => {
    const own = document.body.appendChild(document.createElement("button"));
    try {
      own.focus();
      const table = mount({ filters });
      clearAll(table).click();
      expect(document.activeElement).toBe(own);
    } finally {
      own.remove();
    }
  });
});
