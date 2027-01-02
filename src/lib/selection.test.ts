import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import SelectPageHost from "../../test/SelectPageHost.svelte";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSelectRowEvent,
} from "./types.ts";

// The selection statements' examples: r1 Beta and r2 alpha, in that order; boxes named "Select row " and the row's
// name; both callbacks passed. Name, Code and Date are the three given columns
interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}
const r1: Item = { id: "r1", name: "Beta", code: "B-2", date: "2026-01-02" };
const r2: Item = { id: "r2", name: "alpha", code: "A-1", date: "2026-01-01" };

type Id = "name" | "code" | "date";
const column = (id: Id, label: string): DataTableColumn<Item> => ({
  id,
  label,
  value: ({ row }) => row[id],
});
const columns = [
  column("name", "Name"),
  column("code", "Code"),
  column("date", "Date"),
];
const getRowId = ({ row }: { row: Item }): string | number => row.id;

type Props = Partial<DataTableProps<Item>>;
// The table with `selection` selecting the rows of `selected`, and spies for both callbacks
function mount(selected: readonly string[] = [], props: Props = {}) {
  const onselectrow = vi.fn<(event: DataTableSelectRowEvent) => void>();
  const onselectpage = vi.fn<(selected: boolean) => void>();
  const view = render(DataTable<Item>, {
    rows: [r1, r2],
    columns,
    getRowId,
    caption: "Orders",
    regionLabel: "Orders table",
    selection: {
      isSelected: ({ row }: { row: Item }) => selected.includes(row.id),
      name: ({ row }: { row: Item }) => "Select row " + row.name,
    },
    onselectrow,
    onselectpage,
    ...props,
  });
  return { ...view, onselectrow, onselectpage };
}

// Invalid input in tests the types do not allow
const cast = (value: unknown): never => value as never;

// The props of a selection with `isSelectable` (PRD-B34), selecting the rows of `selected`
type Selectable = (context: { row: Item }) => unknown;
const refusing = (
  isSelectable: Selectable,
  selected: string[] = [],
): Props => ({
  selection: {
    isSelected: ({ row }: { row: Item }) => selected.includes(row.id),
    name: ({ row }: { row: Item }) => "Select row " + row.name,
    isSelectable: cast(isSelectable),
  },
});
// Refusing the rows of `ids`
const not =
  (...ids: string[]): Selectable =>
  ({ row }) =>
    !ids.includes(row.id);

const PAGE = "Select all rows on this page";
const box = (name: string): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>("checkbox", { name });
const headerBox = (): HTMLInputElement => box(PAGE);
const bodyBoxes = (): HTMLInputElement[] =>
  within(document.querySelector("tbody") as HTMLElement).queryAllByRole(
    "checkbox",
  );
// A box's shown state, as the selection statements define "mixed"
const stateOf = (input: HTMLInputElement): string =>
  input.indeterminate && !input.checked
    ? "mixed"
    : input.checked
      ? "checked"
      : "not checked";

// @spec("SEL-01")
describe("SEL-01", () => {
  it("shows a first column whose header cell is a th with scope col, with one box and no visible text", () => {
    mount();
    const first = screen.getAllByRole("columnheader")[0];
    expect(first.tagName).toBe("TH");
    expect(first.getAttribute("scope")).toBe("col");
    expect(within(first).getAllByRole("checkbox")).toEqual([headerBox()]);
    expect(first.textContent.trim()).toBe("");
  });

  it("puts one box in each body row's first cell", () => {
    mount();
    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows).toHaveLength(2);
    for (const row of bodyRows) {
      const [first, ...rest] = within(row).getAllByRole("cell");
      expect(within(first).getAllByRole("checkbox")).toHaveLength(1);
      for (const cell of rest)
        expect(within(cell).queryAllByRole("checkbox")).toEqual([]);
    }
  });

  it("without selection shows no checkbox", () => {
    mount([], {
      selection: undefined,
      onselectrow: undefined,
      onselectpage: undefined,
    });
    expect(screen.queryAllByRole("checkbox")).toEqual([]);
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
  });
});

// @spec("SEL-06")
describe("SEL-06", () => {
  it("names each row's box by selection.name, in row order", () => {
    mount();
    expect(
      bodyBoxes().map((input) => input.getAttribute("aria-label")),
    ).toEqual(["Select row Beta", "Select row alpha"]);
    expect(box("Select row Beta")).toBe(bodyBoxes()[0]);
  });
});

// @spec("SEL-02")
describe("SEL-02", () => {
  it.each<[string, Item[], string[], string, boolean]>([
    ["r1, r2; none selected", [r1, r2], [], "not checked", false],
    ["r1, r2; r1 selected", [r1, r2], ["r1"], "mixed", false],
    ["r1, r2; r1 and r2 selected", [r1, r2], ["r1", "r2"], "checked", false],
    ["r1, r2; only r9 selected", [r1, r2], ["r9"], "not checked", false],
    ["no rows", [], [], "not checked", true],
  ])(
    "%s: the header box shows its state",
    (_, rows, selected, state, disabled) => {
      mount(selected, { rows });
      expect(stateOf(headerBox())).toBe(state);
      expect(headerBox().getAttribute("aria-disabled")).toBe(
        disabled ? "true" : null,
      );
    },
  );

  // Refused rows count in neither state, and a page of refused rows has nothing to select (PRD-B34)
  it.each<[string, string[], string[], string, boolean]>([
    ["r1 refused; none selected", ["r1"], [], "not checked", false],
    ["r1 refused; r2 selected", ["r1"], ["r2"], "checked", false],
    ["r1 refused; r1 selected", ["r1"], ["r1"], "not checked", false],
    [
      "both refused; both selected",
      ["r1", "r2"],
      ["r1", "r2"],
      "not checked",
      true,
    ],
  ])(
    "%s: the header box shows its state",
    (_, refused, selected, state, disabled) => {
      mount([], refusing(not(...refused), selected));
      expect(stateOf(headerBox())).toBe(state);
      expect(headerBox().getAttribute("aria-disabled")).toBe(
        disabled ? "true" : null,
      );
    },
  );

  // Rows are shown only while the status is 'ready' (STATE-01, STATE-20): no rows are on the page while loading, and
  // `rows` may be left out then (STATE-08)
  it.each<[string, Props]>([
    ["loading, rows left out", { status: "loading", rows: undefined }],
    ["stopped, r1 and r2 given", { status: "stopped" }],
    ["failed, r1 and r2 given", { status: "failed" }],
  ])(
    "%s, both selected: the header box is not checked and aria-disabled",
    (_, props) => {
      mount(["r1", "r2"], props);
      expect(
        screen.queryAllByRole("alert").map((a) => a.textContent),
      ).not.toContain("This table cannot be shown.");
      expect(stateOf(headerBox())).toBe("not checked");
      expect(headerBox().getAttribute("aria-disabled")).toBe("true");
    },
  );
});

// @spec("SEL-13")
describe("SEL-13", () => {
  it.each<[string, Props, string]>([
    ["rows []", { rows: [] }, "No data."],
    [
      "status 'stopped', rows r1 and r2",
      { status: "stopped" },
      "Loading stopped",
    ],
  ])("%s: one body cell spans the box column too", (_, props, text) => {
    mount([], props);
    const cells = within(
      document.querySelector("tbody") as HTMLElement,
    ).getAllByRole("cell");
    expect(cells).toHaveLength(1);
    expect(cells[0].getAttribute("colspan")).toBe("4");
    expect(cells[0].textContent.trim()).toBe(text);
    expect(bodyBoxes()).toEqual([]);
  });
});

// @spec("SEL-03")
describe("SEL-03", () => {
  it.each<[string, string[], Props, DataTableSelectRowEvent]>([
    ["not selected", [], {}, { rowId: "r1", selected: true }],
    ["selected", ["r1"], {}, { rowId: "r1", selected: false }],
    [
      "not selected, getRowId giving the number 7 for r1",
      [],
      { getRowId: ({ row }) => (row.id === "r1" ? 7 : row.id) },
      { rowId: 7, selected: true },
    ],
  ])(
    "r1 %s: a press emits onselectrow once",
    async (_, selected, props, event) => {
      const { onselectrow, onselectpage } = mount(selected, props);
      await fireEvent.click(box("Select row Beta"));
      expect(onselectrow.mock.calls).toEqual([[event]]);
      expect(onselectpage).not.toHaveBeenCalled();
      // The callback changes nothing, so the box keeps the state it showed (SEL-05)
      expect(box("Select row Beta").checked).toBe(!event.selected);
    },
  );

  // The box's next state is the opposite of what it shows: an answer of `isSelected` that changed without telling the
  // table (state it does not track) is not read at the press
  it("a press asks for the opposite of what the box shows, also after an untold answer", async () => {
    let held = false;
    const { onselectrow } = mount([], {
      selection: {
        isSelected: () => held,
        name: ({ row }: { row: Item }) => "Select row " + row.name,
      },
    });
    held = true;
    expect(box("Select row Beta").checked).toBe(false);
    await fireEvent.click(box("Select row Beta"));
    expect(onselectrow.mock.calls).toEqual([[{ rowId: "r1", selected: true }]]);
  });
});

// @spec("SEL-07")
describe("SEL-07", () => {
  // The callbacks change nothing, so the box keeps the state it showed (SEL-05's real-browser rows prove the same)
  it.each<[string, string[], boolean, string]>([
    ["none", [], true, "not checked"],
    ["r1", ["r1"], true, "mixed"],
    ["r1, r2", ["r1", "r2"], false, "checked"],
  ])(
    "shown rows selected %s: a press emits onselectpage once",
    async (_, selected, next, state) => {
      const { onselectrow, onselectpage } = mount(selected);
      await fireEvent.click(headerBox());
      expect(onselectpage.mock.calls).toEqual([[next]]);
      expect(onselectrow).not.toHaveBeenCalled();
      expect(stateOf(headerBox())).toBe(state);
    },
  );

  // null: no call, the header box being aria-disabled (SEL-02)
  it.each<[string, string[], string[], boolean | null]>([
    ["r2, with r1 refused", ["r1"], ["r2"], false],
    ["none, with r1 refused", ["r1"], [], true],
    ["r1 and r2, both refused", ["r1", "r2"], [], null],
  ])(
    "shown rows selected %s: a press on the header box",
    async (_, refused, selected, next) => {
      const { onselectrow, onselectpage } = mount(
        [],
        refusing(not(...refused), selected),
      );
      await fireEvent.click(headerBox());
      expect(onselectpage.mock.calls).toEqual(next === null ? [] : [[next]]);
      expect(onselectrow).not.toHaveBeenCalled();
    },
  );

  it("no rows on the page: a press on the aria-disabled header box calls nothing", async () => {
    const { onselectrow, onselectpage } = mount([], { rows: [] });
    expect(headerBox().getAttribute("aria-disabled")).toBe("true");
    await fireEvent.click(headerBox());
    expect(onselectpage).not.toHaveBeenCalled();
    expect(onselectrow).not.toHaveBeenCalled();
    // The press is a dead one: the box does not take the state the browser would give it (SEL-05)
    expect(stateOf(headerBox())).toBe("not checked");
  });
});

// @spec("SEL-08")
describe("SEL-08", () => {
  it("a press on the text Beta in r1, on its row, or on a box's cell beside the box calls no callback", async () => {
    const { onselectrow, onselectpage } = mount();
    expect(bodyBoxes()).toHaveLength(2);
    await fireEvent.click(screen.getByText("Beta"));
    await fireEvent.click(
      screen.getByText("Beta").closest("tr") as HTMLElement,
    );
    await fireEvent.click(box("Select row Beta").closest("td") as HTMLElement);
    await fireEvent.click(headerBox().closest("th") as HTMLElement);
    expect(onselectrow).not.toHaveBeenCalled();
    expect(onselectpage).not.toHaveBeenCalled();
  });
});

// @spec("SEL-15")
describe("SEL-15", () => {
  // A box's state, then ", aria-disabled" while it carries aria-disabled="true"
  const read = (input: HTMLInputElement): string =>
    stateOf(input) +
    (input.getAttribute("aria-disabled") === "true" ? ", aria-disabled" : "");

  it.each<[string, Props, string[]]>([
    ["isSelectable not given", {}, ["not checked", "not checked"]],
    [
      "isSelectable null, as not given",
      refusing(cast(null)),
      ["not checked", "not checked"],
    ],
    [
      "true for r2 only",
      refusing(not("r1")),
      ["not checked, aria-disabled", "not checked"],
    ],
    [
      "true for r2 only, r1 selected",
      refusing(not("r1"), ["r1"]),
      ["checked, aria-disabled", "not checked"],
    ],
    [
      "returns 1 for r1 and 0 for r2",
      refusing(({ row }) => (row.id === "r1" ? 1 : 0)),
      ["not checked", "not checked, aria-disabled"],
    ],
    [
      "returns undefined for r1 and true for r2",
      refusing(({ row }) => (row.id === "r1" ? undefined : true)),
      ["not checked, aria-disabled", "not checked"],
    ],
  ])("%s: the row boxes", (_, props, expected) => {
    mount([], props);
    expect(bodyBoxes().map(read)).toEqual(expected);
    // Still a Tab stop: neither disabled nor taken out of the Tab order
    for (const input of bodyBoxes()) {
      expect(input.hasAttribute("disabled")).toBe(false);
      expect(input.hasAttribute("tabindex")).toBe(false);
    }
  });

  it("a refused row the application holds selected keeps its row's sdt-selected", () => {
    mount([], refusing(not("r1"), ["r1"]));
    expect(box("Select row Beta").closest("tr")?.classList).toContain(
      "sdt-selected",
    );
  });

  it("the application's name can say why a box is refused", () => {
    const { selection } = refusing(not("r1"));
    mount([], {
      selection: cast({
        ...selection,
        name: ({ row }: { row: Item }) =>
          row.name + " cannot be selected: archived",
      }),
    });
    expect(
      box("Beta cannot be selected: archived").getAttribute("aria-disabled"),
    ).toBe("true");
  });
});

// The component row of SEL-16; its keyboard, Shift and label rows run in a real browser (site/browser/select.spec.ts)
// @spec("SEL-16")
describe("SEL-16", () => {
  it.each<[string, string[]]>([
    ["not selected", []],
    ["selected", ["r1"]],
  ])(
    "r1 refused and %s: a press on its box emits nothing and leaves the box as isSelected says",
    async (_, selected) => {
      const { onselectrow, onselectpage } = mount(
        [],
        refusing(not("r1"), selected),
      );
      await fireEvent.click(box("Select row Beta"));
      expect(onselectrow).not.toHaveBeenCalled();
      expect(onselectpage).not.toHaveBeenCalled();
      expect(box("Select row Beta").checked).toBe(selected.length > 0);
    },
  );
});

// The component rows of SEL-04; its Shift and Space row runs in a real browser (#98)
// @spec("SEL-04")
describe("SEL-04", () => {
  const alpha = () => box("Select row alpha");
  it.each<[string, boolean, DataTableSelectRowEvent]>([
    ["Shift and click", true, { rowId: "r2", selected: true, range: true }],
    ["click", false, { rowId: "r2", selected: true }],
  ])("%s on Select row alpha: one call", async (_, shiftKey, event) => {
    const { onselectrow } = mount();
    await fireEvent.click(alpha(), { shiftKey });
    expect(onselectrow.mock.calls).toEqual([[event]]);
  });

  // The boxes share the sort buttons' Shift (press-shift.ts), which multiSort false leaves alone (#1872)
  it("Shift and click with multiSort false: one call with range", async () => {
    const { onselectrow } = mount([], { multiSort: false });
    await fireEvent.click(alpha(), { shiftKey: true });
    expect(onselectrow.mock.calls).toEqual([
      [{ rowId: "r2", selected: true, range: true }],
    ]);
  });

  // What an engine does for Shift+Space on a box: a Shift keydown of Space, then a click with no pointer (detail 0)
  // that need not carry Shift, as the sort buttons' key-click rows (SORT-02). The engines' own Shift+Space row is
  // #98's, in a real browser
  it("a Shift keydown of Space, then a click with no pointer: one call with range", async () => {
    const { onselectrow } = mount();
    await fireEvent.keyDown(alpha(), { key: " ", shiftKey: true });
    await fireEvent.click(alpha(), { detail: 0 });
    expect(onselectrow.mock.calls).toEqual([
      [{ rowId: "r2", selected: true, range: true }],
    ]);
  });

  it("a Shift keydown of Space, a blur, then a click with no pointer: no range", async () => {
    const { onselectrow } = mount();
    await fireEvent.keyDown(alpha(), { key: " ", shiftKey: true });
    await fireEvent.blur(alpha());
    await fireEvent.click(alpha(), { detail: 0 });
    expect(onselectrow.mock.calls).toEqual([[{ rowId: "r2", selected: true }]]);
  });

  // WebKit sends no blur as a box that holds focus leaves the page, so the key's Shift would wait for the next box
  it("a Shift keydown of Space on a box that leaves the page, then a click with no pointer on another: no range", async () => {
    const { onselectrow } = mount();
    await fireEvent.keyDown(box("Select row Beta"), {
      key: " ",
      shiftKey: true,
    });
    await fireEvent.click(alpha(), { detail: 0 });
    expect(onselectrow.mock.calls).toEqual([[{ rowId: "r2", selected: true }]]);
  });

  // Enter presses no box, so a Shift+Enter keydown leaves no Shift for a later click with no key, as a screen reader's
  it("a Shift keydown of Enter, then a click with no pointer: no range", async () => {
    const { onselectrow } = mount();
    await fireEvent.keyDown(alpha(), { key: "Enter", shiftKey: true });
    await fireEvent.click(alpha(), { detail: 0 });
    expect(onselectrow.mock.calls).toEqual([[{ rowId: "r2", selected: true }]]);
  });
});

const errors = useConsoleErrors();
const LINE = "SvelteDT: selectionInvalid: The row selection is not valid.";
const isSelected = ({ row }: { row: Item }): boolean => row.id === "r9";
const name = ({ row }: { row: Item }): string => "Select row " + row.name;
// A `selection.name` or `isSelected` that misbehaves for r1 only
const forRow =
  <T>(id: string, bad: () => T, good: (context: { row: Item }) => unknown) =>
  ({ row }: { row: Item }): unknown =>
    row.id === id ? bad() : good({ row });
const forR1 = <T>(bad: () => T, good: (context: { row: Item }) => unknown) =>
  forRow("r1", bad, good);
const fail = (): never => {
  throw new Error("token-9");
};

// @spec("SEL-10")
describe("SEL-10", () => {
  it.each<[string, Props]>([
    ["selection 5", { selection: cast(5) }],
    ["selection a text", { selection: cast("x") }],
    ["selection a list", { selection: cast([]) }],
    ["selection true", { selection: cast(true) }],
    [
      "isSelected not a function",
      { selection: cast({ isSelected: true, name }) },
    ],
    ["isSelected left out", { selection: cast({ name }) }],
    ["name not a function", { selection: cast({ isSelected, name: "Row" }) }],
    ["name left out", { selection: cast({ isSelected }) }],
    ["onselectrow left out", { onselectrow: undefined }],
    ["onselectpage left out", { onselectpage: undefined }],
    ["onselectrow not a function", { onselectrow: cast("x") }],
    ["onselectpage not a function", { onselectpage: cast("x") }],
    [
      "name throwing for r1",
      { selection: { isSelected, name: cast(forR1(fail, name)) } },
    ],
    [
      "name throwing for r1, status 'stopped' (the rows given are read in every state, as their ids)",
      {
        status: "stopped",
        selection: { isSelected, name: cast(forR1(fail, name)) },
      },
    ],
    [
      "isSelected throwing for r1",
      { selection: { isSelected: cast(forR1(fail, isSelected)), name } },
    ],
    [
      "isSelectable not a function",
      { selection: { isSelected, name, isSelectable: cast(true) } },
    ],
    [
      "isSelectable not a function, no rows to call it on",
      { rows: [], selection: { isSelected, name, isSelectable: cast(true) } },
    ],
    [
      "isSelectable throwing for r1",
      {
        selection: {
          isSelected,
          name,
          isSelectable: cast(forR1(fail, () => true)),
        },
      },
    ],
  ])(
    "%s shows only the fixed alert, no table, and logs the code",
    (_, props) => {
      const { container } = mount([], props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual(["This table cannot be shown."]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([LINE]);
    },
  );

  it("holds no value from a thrown error in the alert or the line", () => {
    const { container } = mount([], {
      selection: { isSelected, name: cast(forR1(fail, name)) },
    });
    expect(container.textContent).not.toContain("token-9");
    expect(errors().join(" ")).not.toContain("token-9");
  });

  // The header box reads the selection again after `onselectpage` (SEL-05): an application whose callback turns the
  // selection invalid at once gets the alert and the line, and no error escapes the press
  it("isSelected throwing once onselectpage has run: the press throws nothing, then the alert and the line show", async () => {
    const uncaught: unknown[] = [];
    const record = (event: ErrorEvent): void => {
      uncaught.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", record);
    try {
      render(SelectPageHost<Item>, {
        rows: [r1, r2],
        columns,
        getRowId,
        caption: "Orders",
        regionLabel: "Orders table",
      });
      await fireEvent.click(headerBox());
    } finally {
      window.removeEventListener("error", record);
    }
    expect(uncaught).toEqual([]);
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual(["This table cannot be shown."]);
    expect(errors()).toEqual([LINE]);
  });

  // With several faults at once the faults of RND-05, SORT-15, FILT-32 and COL-25 come first (SEL-10), and the
  // selection's before a class fault (THEME-55's selection row; the whole of THEME-55 is tested by the last of its
  // groups)
  it.each<[string, Props, string]>([
    [
      "an empty caption",
      { caption: "" },
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ],
    [
      "a sort that names an unknown column",
      {
        columns: [{ ...columns[0], sortable: ["asc"] }, columns[1], columns[2]],
        onsort: () => {},
        sort: [{ id: "gone", direction: "asc" }],
      },
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
    [
      "a column filter with no kind",
      {
        columns: [{ ...columns[0], filter: cast({}) }, columns[1], columns[2]],
        onfilters: () => {},
      },
      "SvelteDT: filterInvalid: A column filter is not valid: columns[0].",
    ],
    [
      "a column state that is a text",
      { columnState: cast("x") },
      "SvelteDT: columnStateInvalid: The column state is not valid.",
    ],
    [
      "a column class of 5",
      { columns: [{ ...columns[0], class: cast(5) }, columns[1], columns[2]] },
      LINE,
    ],
  ])("with %s, the line names the first fault", (_, props, line) => {
    mount([], { ...props, selection: cast(5) });
    expect(errors()).toEqual([line]);
  });

  // "Reset table" stays beside the alert: a selection fault comes after RND-05's checks of the columns (FILT-30)
  it("keeps Reset table", () => {
    mount([], {
      selection: cast(5),
      columns: [{ ...columns[0], sortable: ["asc", "desc"] }, columns[1]],
      onsort: () => {},
      onreset: () => {},
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "This table cannot be shown.",
    );
    expect(screen.getByRole("button", { name: "Reset table" })).toBeTruthy();
    expect(errors()).toEqual([LINE]);
  });

  // Not given: null and undefined, with neither callback; the table shows, without boxes
  it.each([null, undefined])(
    "selection %s with no callbacks is no fault",
    (selection) => {
      mount([], {
        selection: cast(selection),
        onselectrow: undefined,
        onselectpage: undefined,
      });
      expect(screen.getByRole("table")).toBeTruthy();
      expect(screen.queryAllByRole("checkbox")).toEqual([]);
      expect(errors()).toEqual([]);
    },
  );
});

// @spec("SEL-11")
describe("SEL-11", () => {
  it("messages.selectPage names the header box, and the English default is gone", () => {
    mount([], {
      messages: { selectPage: "Alle Zeilen dieser Seite auswählen" },
    });
    expect(box("Alle Zeilen dieser Seite auswählen")).toBe(
      within(screen.getAllByRole("columnheader")[0]).getByRole("checkbox"),
    );
    expect(screen.queryByRole("checkbox", { name: PAGE })).toBeNull();
  });
});

// @spec("THEME-54")
describe("THEME-54", () => {
  it("puts cellClass's classes on every data cell and on no box cell, and never calls it with the box column", () => {
    const cellClass = vi.fn(() => "low");
    mount([], { cellClass });
    expect(bodyBoxes()).toHaveLength(2);
    for (const row of screen.getAllByRole("row").slice(1)) {
      const [boxCell, ...data] = within(row).getAllByRole("cell");
      expect(boxCell.classList.contains("low")).toBe(false);
      expect(data.map((cell) => cell.classList.contains("low"))).toEqual([
        true,
        true,
        true,
      ]);
    }
    for (const [context] of cellClass.mock.calls as unknown as [
      { column: DataTableColumn<Item> },
    ][])
      expect(columns).toContain(context.column);
  });
});

it("a callback that throws leaves no box showing a selection there is not", () => {
  const thrown: string[] = [];
  const caught = (event: ErrorEvent) => {
    event.preventDefault();
    thrown.push((event.error as Error).message);
  };
  window.addEventListener("error", caught);
  const fail = () => {
    throw new Error("planned");
  };
  mount([], { onselectrow: fail, onselectpage: fail });
  const boxes = screen.getAllByRole<HTMLInputElement>("checkbox");
  for (const box of boxes) box.click();
  window.removeEventListener("error", caught);
  expect(thrown).toEqual(["planned", "planned", "planned"]);
  expect(boxes.map((box) => box.checked)).toEqual([false, false, false]);
});
