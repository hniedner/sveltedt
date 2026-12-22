import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import CriteriaTable from "../../test/CriteriaTable.svelte";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSortEntry,
} from "./types.ts";

// The column statements' examples: Name, Code and Date, in that order, all three sortable, `onsort` passed
interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}

const rows: Item[] = [
  { id: "r1", name: "Beta", code: "B-2", date: "2026-01-02" },
  { id: "r2", name: "Alpha", code: "A-1", date: "2026-01-01" },
];

type Id = "name" | "code" | "date";
const column = (id: Id, label: string): DataTableColumn<Item> => ({
  id,
  label,
  value: ({ row }) => row[id],
  sortable: ["asc", "desc"],
});
const columns = [
  column("name", "Name"),
  column("code", "Code"),
  column("date", "Date"),
];

const getRowId = ({ row }: { row: Item }): string => row.id;

type Props = Partial<DataTableProps<Item>>;
function mount(props: Props = {}) {
  const onsort = vi.fn<(next: DataTableSortEntry[]) => void>();
  const view = render(DataTable<Item>, {
    rows,
    columns,
    getRowId,
    caption: "Orders",
    regionLabel: "Orders table",
    sort: [],
    onsort,
    ...props,
  });
  return { ...view, onsort };
}

const headers = (): string[] =>
  screen.getAllByRole("columnheader").map((cell) => cell.textContent.trim());
const cellsOf = (rowIndex: number): string[] =>
  within(screen.getAllByRole("row")[rowIndex + 1])
    .getAllByRole("cell")
    .map((cell) => cell.textContent.trim());

// @spec("COL-01")
describe("COL-01", () => {
  // The second data row, r2, by its column labels: its cells are compared by text too
  const r2Cells: Record<string, string> = {
    Name: "Alpha",
    Code: "A-1",
    Date: "2026-01-01",
  };
  it.each<[string, Props, string[], string[]]>([
    ["none given", {}, ["Name", "Code", "Date"], ["Beta", "B-2", "2026-01-02"]],
    [
      "['code']",
      { columnState: { hidden: ["code"] } },
      ["Name", "Date"],
      ["Beta", "2026-01-02"],
    ],
    [
      "['name', 'date']",
      { columnState: { hidden: ["name", "date"] } },
      ["Code"],
      ["B-2"],
    ],
    // A given list naming every column hides none (COL-25), with an unknown id among them too; a list as long as the
    // columns that names a column twice does not name every column
    [
      "['name', 'code', 'date']",
      { columnState: { hidden: ["name", "code", "date"] } },
      ["Name", "Code", "Date"],
      ["Beta", "B-2", "2026-01-02"],
    ],
    [
      "['date', 'gone', 'name', 'code']",
      { columnState: { hidden: ["date", "gone", "name", "code"] } },
      ["Name", "Code", "Date"],
      ["Beta", "B-2", "2026-01-02"],
    ],
    [
      "['code', 'code', 'name']",
      { columnState: { hidden: ["code", "code", "name"] } },
      ["Date"],
      ["2026-01-02"],
    ],
  ])("hidden %s: the columns shown", (_, props, shown, cells) => {
    mount(props);
    expect(headers()).toEqual(shown);
    expect(cellsOf(0)).toEqual(cells);
    expect(cellsOf(1)).toEqual(shown.map((label) => r2Cells[label]));
  });

  // The one cell of an empty or a stopped table spans the shown columns
  it.each<[string, Props]>([
    ["empty", { rows: [] }],
    ["stopped", { status: "stopped" }],
  ])("the %s table's cell spans the shown columns", (_, props) => {
    mount({ ...props, columnState: { hidden: ["code"] } });
    expect(cellsOf(0)).toHaveLength(1);
    expect(screen.getAllByRole("cell")[0]?.getAttribute("colspan")).toBe("2");
  });
});

// Invalid input in tests the types do not allow
const cast = (value: unknown): never => value as never;
const errors = useConsoleErrors({ faultsOnly: true });
const LINE = "SvelteDT: columnStateInvalid: The column state is not valid.";

// @spec("COL-25")
describe("COL-25", () => {
  it.each<[string, unknown]>([
    ["hidden null", { hidden: null }],
    ["hidden a text", { hidden: "code" }],
    ["hidden an object", { hidden: {} }],
    ["hidden left out", {}],
    // A hole (`[, 'code']`, plain JavaScript) names no column; a chooser press would pass it back as undefined
    ["hidden with a hole", { hidden: Object.assign([], { 1: "code" }) }],
    ["columnState a text", "x"],
    ["columnState a list", []],
    ["columnState a number", 5],
    ["order a text", { hidden: [], order: "x" }],
    ["order a number", { hidden: [], order: 5 }],
    ["order an object", { hidden: [], order: {} }],
    ["widths a list", { hidden: [], widths: [] }],
    ["widths a number", { hidden: [], widths: 5 }],
  ])(
    "%s shows only the fixed alert, no table, and logs the code",
    (_, columnState) => {
      const { container } = mount({ columnState: cast(columnState) });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual(["This table cannot be shown."]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([LINE]);
    },
  );

  // An id that names no column, a column named twice, and null for the state or its widths are no fault
  it.each<[string, unknown]>([
    ["columnState null", null],
    ["an unknown id", { hidden: ["gone"] }],
    ["a column named twice", { hidden: ["code", "code"] }],
    ["hidden naming every given column", { hidden: ["date", "name", "code"] }],
    [
      "hidden naming every given column and an unknown id",
      { hidden: ["date", "gone", "name", "code"] },
    ],
    ["order null", { hidden: [], order: null }],
    ["widths null", { hidden: [], widths: null }],
    ["order and widths given", { hidden: [], order: [], widths: {} }],
  ])("%s is no fault", (_, columnState) => {
    mount({ columnState: cast(columnState) });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(errors()).toEqual([]);
  });

  // A stored state that hides every column shows every column, so nothing marks one as hidden: no sort summary, no
  // marked badge (SORT-08, FILT-23)
  it("hidden naming every given column shows every column, none marked hidden", () => {
    const { container } = mount({
      ...filtered(),
      filters: texts("Beta", "x1"),
      sort: [{ id: "code", direction: "asc" }],
      columnState: { hidden: ["name", "code", "date"] },
    });
    // The header cells; COL-01's row checks the labels. Code, the lead, is shown, so its header carries aria-sort
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    expect(
      screen
        .getByRole("columnheader", { name: /^Code/ })
        .getAttribute("aria-sort"),
    ).toBe("ascending");
    expect(badgeWords()).toEqual([
      "Name: contains “Beta”",
      "Code: contains “x1”",
    ]);
    expect(container.textContent).not.toContain("Sort:");
    expect(errors()).toEqual([]);
  });

  it("a one-column table whose only column is named shows that column", () => {
    mount({
      columns: [column("name", "Name")],
      columnState: { hidden: ["name"] },
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(headers()).toEqual(["Name"]);
    expect(cellsOf(0)).toEqual(["Beta"]);
    expect(errors()).toEqual([]);
  });

  // The faults of RND-05, SORT-15 and FILT-32 come first; the class faults of THEME-31 after (THEME-55)
  it.each<[string, Props, string]>([
    [
      "an empty caption",
      { caption: " " },
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ],
    [
      "a sort fault",
      { sort: [{ id: "gone", direction: "asc" }] },
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
    [
      "a filter fault",
      { filters: cast("x") },
      "SvelteDT: filterStateInvalid: An applied filter is not valid.",
    ],
    [
      "a column class of 5",
      { columns: [{ ...column("name", "Name"), class: cast(5) }] },
      LINE,
    ],
  ])("with %s the line names the first fault", (_, props, line) => {
    mount({ ...props, columnState: cast({ hidden: "code" }) });
    expect(errors()).toEqual([line]);
  });

  // "Reset table" stays beside the alert: the way back from a stored state the table cannot show (FILT-30). An order
  // that is not a list is read by nothing before the alert, so the table builds and keeps the button
  it.each<[string, unknown]>([
    ["a state that is a text", "x"],
    ["an order that is an object", { hidden: [], order: {} }],
    ["an order that is a number", { hidden: [], order: 5 }],
  ])("keeps Reset table for %s", (_, columnState) => {
    mount({ columnState: cast(columnState), onreset: () => {} });
    expect(screen.getByRole("alert").textContent).toBe(
      "This table cannot be shown.",
    );
    expect(screen.getByRole("button", { name: "Reset table" })).toBeTruthy();
    expect(errors()).toEqual([LINE]);
  });

  // RND-05's fault comes first, and nothing reads the order of columns that are no list: the alert still shows
  it("shows the alert of RND-05 for columns that are no list while columnState holds an order", () => {
    const { container } = mount({
      columns: cast(undefined),
      columnState: { hidden: [], order: ["date", "name"] },
    });
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual(["This table cannot be shown."]);
    expect(container.querySelector("table")).toBeNull();
    expect(errors()).toEqual(["SvelteDT: noColumns: Table has no columns."]);
  });
});

// Name and Code with text filters, and onfilters
const filtered = (): Props => ({
  columns: columns.map((entry) =>
    entry.id === "date" ? entry : { ...entry, filter: { kind: "text" } },
  ),
  onfilters: () => {},
});
const texts = (name: string, code: string): Props["filters"] => ({
  name: { kind: "text", text: name },
  code: { kind: "text", text: code },
});
// The badges: the buttons whose name starts "Clear filter", in document order
const badgeWords = (): string[] =>
  screen
    .getAllByRole("button", { name: /^Clear filter / })
    .map((badge) => badge.textContent.trim());

// @spec("FILT-23")
describe("FILT-23", () => {
  it.each<[string, string[], string[]]>([
    [
      "Code hidden",
      ["code"],
      ["Name: contains “Beta”", "Code (hidden column): contains “x1”"],
    ],
    // A hidden column given first still comes last
    [
      "Name hidden",
      ["name"],
      ["Code: contains “x1”", "Name (hidden column): contains “Beta”"],
    ],
  ])("%s: its badge comes last, marked", (_, hidden, badges) => {
    mount({
      ...filtered(),
      filters: texts("Beta", "x1"),
      columnState: { hidden },
    });
    expect(badgeWords()).toEqual(badges);
  });

  // A categorical filter's badge is marked too; two hidden columns keep their column order, after the shown ones
  it("Date (categorical) and Code hidden: Name, then Code, then Date, both marked", () => {
    const base = filtered();
    mount({
      ...base,
      columns: (base.columns ?? []).map((entry) =>
        entry.id === "date"
          ? {
              ...entry,
              filter: {
                kind: "categorical",
                options: [{ value: "2026", label: "This year" }],
              },
            }
          : entry,
      ),
      filters: {
        ...texts("Beta", "x1"),
        date: { kind: "categorical", selected: ["2026"] },
      },
      columnState: { hidden: ["date", "code"] },
    });
    expect(badgeWords()).toEqual([
      "Name: contains “Beta”",
      "Code (hidden column): contains “x1”",
      "Date (hidden column): This year",
    ]);
  });
});

// @spec("COL-38")
describe("COL-38", () => {
  // Name and Date have a text filter; Beta and x1 apply
  const named = (): Props => ({
    columns: columns.map((entry) =>
      entry.id === "code" ? entry : { ...entry, filter: { kind: "text" } },
    ),
    filters: {
      name: { kind: "text", text: "Beta" },
      date: { kind: "text", text: "x1" },
    },
    onfilters: () => {},
  });
  const ORDER = ["date", "name", "code"];

  it.each<[string, string[], string[]]>([
    [
      "no column hidden: Date's badge, then Name's",
      [],
      ["Date: contains “x1”", "Name: contains “Beta”"],
    ],
    [
      "Date hidden too: Name's badge, then Date's (hidden column)",
      ["date"],
      ["Name: contains “Beta”", "Date (hidden column): contains “x1”"],
    ],
    [
      "Date and Name hidden: both last, Date's first as the order has it",
      ["date", "name"],
      [
        "Date (hidden column): contains “x1”",
        "Name (hidden column): contains “Beta”",
      ],
    ],
  ])("order %s", (_, hidden, badges) => {
    mount({ ...named(), columnState: { hidden, order: ORDER } });
    expect(badgeWords()).toEqual(badges);
  });

  // The control: with no order the badges keep the given order, so the rows above show the order's effect
  it("no order given: Name's badge, then Date's", () => {
    mount({ ...named(), columnState: { hidden: [] } });
    expect(badgeWords()).toEqual([
      "Name: contains “Beta”",
      "Date: contains “x1”",
    ]);
  });
});

const CODE_THEN_NAME: DataTableSortEntry[] = [
  { id: "code", direction: "asc" },
  { id: "name", direction: "desc" },
];

// @spec("SORT-08")
describe("SORT-08", () => {
  it("states the whole order, marking the hidden column, before the region", () => {
    mount({ sort: CODE_THEN_NAME, columnState: { hidden: ["code"] } });
    const summary = screen.getByText(
      "Sort: Code (hidden column) ascending, then Name descending",
    );
    expect(
      summary.compareDocumentPosition(screen.getByRole("region")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("writes a reworded hiddenColumn in the summary as in the badges", () => {
    mount({
      sort: CODE_THEN_NAME,
      columnState: { hidden: ["code"] },
      messages: { hiddenColumn: (label) => `${label} (ausgeblendet)` },
    });
    expect(
      screen.getByText(
        "Sort: Code (ausgeblendet) ascending, then Name descending",
      ),
    ).toBeTruthy();
  });

  it("calls sortSummary with every entry of the order, hidden or not", () => {
    const sortSummary = vi.fn(() => "Order");
    mount({
      sort: CODE_THEN_NAME,
      columnState: { hidden: ["code"] },
      messages: { sortSummary },
    });
    expect(screen.getByText("Order")).toBeTruthy();
    expect(sortSummary).toHaveBeenLastCalledWith({
      entries: [
        {
          id: "code",
          direction: "asc",
          label: "Code",
          displayLabel: "Code (hidden column)",
          hidden: true,
        },
        {
          id: "name",
          direction: "desc",
          label: "Name",
          displayLabel: "Name",
          hidden: false,
        },
      ],
    });
  });

  // "Nothing": before the region, where the summary goes, the table holds only the words of its live count, whatever
  // text a summary would hold
  const beforeRegion = (container: HTMLElement): string => {
    const range = document.createRange();
    // From after the skip link (A11Y-36), which comes first
    range.setStartAfter(
      within(container).getByRole("link", { name: "Skip past table" }),
    );
    range.setEndBefore(within(container).getByRole("region"));
    return range.toString().replace(/\s+/g, " ").trim();
  };
  it.each<[string, Props]>([
    ["nothing hidden", {}],
    [
      "only Date, not in the order, hidden",
      { columnState: { hidden: ["date"] } },
    ],
  ])("states nothing with %s", (_, props) => {
    const { container } = mount({ sort: CODE_THEN_NAME, ...props });
    expect(beforeRegion(container)).toBe("2 rows displayed");
  });
});

// Code's header is gone: the set-up of the statements that hold once hiding works
const codeHidden = (): void =>
  expect(screen.queryByRole("columnheader", { name: "Code" })).toBeNull();
const header = (label: string): HTMLElement =>
  screen.getByRole("columnheader", { name: label });
const sortButton = (label: string): HTMLElement =>
  screen.getByRole("button", { name: label });

// @spec("COL-04")
describe("COL-04", () => {
  it("hiding Code keeps its sort and its filter and calls nothing", async () => {
    const onfilters = vi.fn();
    const props: Props = {
      ...filtered(),
      onfilters,
      sort: [{ id: "code", direction: "asc" }],
      filters: { code: { kind: "text", text: "x1" } },
    };
    const { onsort, rerender } = mount(props);
    await rerender({ ...props, columnState: { hidden: ["code"] } });
    codeHidden();
    for (const callback of [onsort, onfilters])
      expect(callback).not.toHaveBeenCalled();
    expect(
      screen.getByText("Sort: Code (hidden column) ascending"),
    ).toBeTruthy();
    expect(badgeWords()).toEqual(["Code (hidden column): contains “x1”"]);
    // Showing it again: the header back, its sort and filter as before, still no call
    await rerender({ ...props, columnState: { hidden: [] } });
    expect(header("Code").getAttribute("aria-sort")).toBe("ascending");
    expect(screen.queryByText(/^Sort:/)).toBeNull();
    expect(badgeWords()).toEqual(["Code: contains “x1”"]);
    for (const callback of [onsort, onfilters])
      expect(callback).not.toHaveBeenCalled();
  });
});

// @spec("SORT-07")
describe("SORT-07", () => {
  it("Name's rank counts the hidden Code", () => {
    mount({
      sort: [
        { id: "code", direction: "asc" },
        { id: "name", direction: "asc" },
      ],
      columnState: { hidden: ["code"] },
    });
    codeHidden();
    expect(within(header("Name")).getByText("2")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Name",
        description: /^sorted ascending, priority 2/,
      }),
    ).toBeTruthy();
  });
});

// @spec("SORT-26")
describe("SORT-26", () => {
  it.each<[string, string, DataTableSortEntry[], DataTableSortEntry[]]>([
    [
      "[code asc, name asc]",
      "Name",
      [
        { id: "code", direction: "asc" },
        { id: "name", direction: "asc" },
      ],
      [
        { id: "code", direction: "asc" },
        { id: "name", direction: "desc" },
      ],
    ],
    [
      "[code asc]",
      "Date",
      [{ id: "code", direction: "asc" }],
      [
        { id: "code", direction: "asc" },
        { id: "date", direction: "asc" },
      ],
    ],
  ])("%s, Shift and %s keeps Code in place", async (_, label, sort, next) => {
    const { onsort } = mount({ sort, columnState: { hidden: ["code"] } });
    codeHidden();
    await fireEvent.click(sortButton(label), { shiftKey: true });
    expect(onsort.mock.calls).toEqual([[next]]);
  });
});

// @spec("SORT-27")
describe("SORT-27", () => {
  it("[code asc] with Code hidden; Name emits [name asc]", async () => {
    const { onsort } = mount({
      sort: [{ id: "code", direction: "asc" }],
      columnState: { hidden: ["code"] },
    });
    codeHidden();
    await fireEvent.click(sortButton("Name"));
    expect(onsort.mock.calls).toEqual([[[{ id: "name", direction: "asc" }]]]);
  });
});

// @spec("A11Y-35")
describe("A11Y-35", () => {
  it("with the lead Code hidden no header carries aria-sort", async () => {
    const props: Props = { sort: CODE_THEN_NAME };
    const { rerender } = mount(props);
    // The control: shown, the lead carries it
    expect(header("Code").getAttribute("aria-sort")).toBe("ascending");
    await rerender({ ...props, columnState: { hidden: ["code"] } });
    codeHidden();
    for (const label of ["Name", "Date"])
      expect(header(label).hasAttribute("aria-sort")).toBe(false);
  });
});

// @spec("FILT-51")
describe("FILT-51", () => {
  it("shows Clear column filters while only the hidden Code is filtered", () => {
    mount({
      ...filtered(),
      filters: { code: { kind: "text", text: "x1" } },
      columnState: { hidden: ["code"] },
    });
    codeHidden();
    expect(
      screen.getByRole("button", { name: "Clear column filters" }),
    ).toBeTruthy();
  });
});

// @spec("COL-24")
describe("COL-24", () => {
  it.each<{ name: string; props: Props; buttons: number }>([
    { name: "given", props: { oncolumnstate: vi.fn() }, buttons: 1 },
    { name: "not given", props: {}, buttons: 0 },
    {
      name: "given, with filters naming a column that is not configured (the alert of RND-05)",
      props: {
        oncolumnstate: vi.fn(),
        filters: { zzz: { kind: "text", text: "x" } },
      },
      buttons: 0,
    },
  ])("oncolumnstate $name: $buttons buttons Columns", (row) => {
    mount(row.props);
    expect(screen.queryAllByRole("button", { name: "Columns" })).toHaveLength(
      row.buttons,
    );
  });

  // The control of the third row: the same filters fault does show the alert, so the missing button is the alert's
  it("shows the alert in the row of the filters fault", () => {
    mount({
      oncolumnstate: vi.fn(),
      filters: { zzz: { kind: "text", text: "x" } },
    });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
});

// @spec("COL-29")
describe("COL-29", () => {
  // The buttons before the region, by their text, then the region
  const order = (container: HTMLElement): string[] => {
    const found: string[] = [];
    for (const element of container.querySelectorAll(
      'button, [role="region"]',
    )) {
      if (element.getAttribute("role") === "region")
        return [...found, "region"];
      found.push(element.textContent.trim());
    }
    return found;
  };

  // The row type of the fixture CriteriaTable
  interface Criteria {
    id: string;
    code: string;
  }

  it("puts Columns after Reset table and before the panels and the region", () => {
    const { container } = render(CriteriaTable, {
      rows: [
        {
          id: "r1",
          name: "Alpha",
          code: "A-1",
          status: "active",
          note: "",
        },
      ],
      columns: [
        {
          id: "code",
          label: "Code",
          value: ({ row }: { row: Criteria }) => row.code,
          sortable: ["asc", "desc"],
        },
      ],
      getRowId: ({ row }: { row: Criteria }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      onsort: vi.fn(),
      onreset: vi.fn(),
      oncolumnstate: vi.fn(),
      withPanels: true,
    });
    // The fixture always holds the button of its criteria snippet, which FILT-31 puts before "Reset table"
    expect(order(container)).toEqual([
      "Clear my criteria",
      "Reset table",
      "Columns",
      "Apply search",
      "region",
    ]);
  });
});
