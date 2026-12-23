import { render, screen, within } from "@testing-library/svelte";
import type { Snippet } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import CellSnippetTable from "../../test/CellSnippetTable.svelte";
import { inProduction, useConsoleErrors } from "../../test/console-spy.ts";
import KindsTable from "../../test/KindsTable.svelte";
import SnippetsTable from "../../test/SnippetsTable.svelte";
import {
  defaultMessages,
  defaultPagerMessages,
  mergeMessages,
} from "./messages.js";
import DataTable from "./DataTable.svelte";
import Pagination from "./Pagination.svelte";
import type {
  DataTableColumn,
  DataTableMessages,
  DataTablePageInfo,
  DataTableProps,
  DataTableStatus,
  PageSizeProps,
  PaginationProps,
} from "./types.ts";

interface Item {
  id: string;
  name: string;
}

const idColumn: DataTableColumn<Item> = {
  id: "id",
  label: "Id",
  value: ({ row }) => row.id,
};
const nameColumn: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};

const noteColumn: DataTableColumn<Item> = {
  id: "note",
  label: "Note",
  value: () => "",
};

// The text of the first cell of each body row, top to bottom
function firstCells(): string[] {
  return screen
    .getAllByRole("row")
    .filter((row) => within(row).queryAllByRole("cell").length > 0)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");
}

// The text of every cell of each body row, top to bottom
function cellTexts(): string[][] {
  return screen
    .getAllByRole("row")
    .map((row) =>
      within(row)
        .queryAllByRole("cell")
        .map((cell) => cell.textContent.trim()),
    )
    .filter((cells) => cells.length > 0);
}

// The props every mount starts from: one row, one column
const base: DataTableProps<Item> = {
  rows: [{ id: "r1", name: "Beta" }],
  columns: [nameColumn],
  getRowId: ({ row }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
};

// Mounts the table with the given props over the base; returns the element that holds the component
function show(props: Partial<DataTableProps<Item>> = {}): HTMLElement {
  return render(DataTable<Item>, { ...base, ...props }).container;
}

// As show, through the fixture that declares the heading and actions snippets in markup; the flags pick which
function showWithSnippets(
  props: Partial<Omit<DataTableProps<Item>, "heading" | "actions">> & {
    withHeading?: boolean;
    withActions?: boolean;
    withQuietActions?: boolean;
  },
): HTMLElement {
  return render(SnippetsTable, { ...base, ...props }).container;
}

// The alert of RND-05 is one fixed text; the cause of each fault is the console line of RND-17: its code and its text
// in development (RND-05's table)
const FIXED = "This table cannot be shown.";
const FAULT_TEXTS = {
  captionEmpty: "Table caption must not be empty",
  regionLabelEmpty: "Table region label must not be empty",
  noColumns: "Table has no columns",
  columnIdEmpty: "A column id is empty",
  columnIdDuplicate: "Two columns share an id",
  columnLabelEmpty: "A column label is empty",
  columnLabelDuplicate: "Two columns share a label",
  columnContentMissing: "A column has no value and no cell",
  statusUnknown: "Table status is not known",
  rowsNotList: "Table has no list of rows",
  pageInfoInvalid: "The page position is not valid",
  rowIdEmpty: "A row id is empty",
  rowIdDuplicate: "Two rows share an id",
  rowIdUnreadable: "A row id could not be read",
};
type FaultCode = keyof typeof FAULT_TEXTS;
// The place of RND-05 (`columns[1]`, `rows[0] and rows[1]`) ends the text of a fault that has one
const line = (code: FaultCode, place = ""): string =>
  `SvelteDT: ${code}: ${FAULT_TEXTS[code]}${place === "" ? "" : `: ${place}`}.`;
// The texts passed to console.error since the test began
const errors = useConsoleErrors({ faultsOnly: true });

const LOADING = "Loading data…";
const EMPTY = "No data.";

const FAILED = "The data could not be loaded.";

const threeRows: Item[] = [
  { id: "r1", name: "Beta" },
  { id: "r2", name: "Gamma" },
  { id: "r3", name: "Delta" },
];

// The props a rerender passes in full, so no prop of an earlier state stays behind
function state(props: Partial<DataTableProps<Item>>): DataTableProps<Item> {
  return { ...base, status: "ready", busy: false, ...props };
}

// Rows r0 to r(count - 1), named "Name 0" onward
function manyRows(count: number): Item[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `r${index}`,
    name: `Name ${index}`,
  }));
}

// The live count, found as the spec's glossary says: the polite live region with no role
function liveCount(component: HTMLElement): Element | null {
  return component.querySelector('[aria-live="polite"]:not([role])');
}

const codeColumn: DataTableColumn<Item> = {
  id: "code",
  label: "Code",
  value: ({ row }) => row.id,
};

// The five states of RND-14 and of EXP-01 and EXP-02
const fiveStates: [string, Partial<DataTableProps<Item>>][] = [
  ["status 'loading'", { status: "loading" }],
  ["status 'failed'", { status: "failed" }],
  ["status 'ready', no rows", { rows: [] }],
  ["status 'ready', with rows", {}],
  ["the alert of RND-05", { columns: [] }],
];

// The stopped state the slow-load group adds to the five of RND-14, EXP-01 and EXP-02; kept apart because A11Y-14 and
// RND-12 list the five states and not stopped: fold the two lists together if their statements are widened
const stoppedState: [string, Partial<DataTableProps<Item>>][] = [
  ["status 'stopped'", { status: "stopped" }],
  [
    "status 'stopped', onretry passed",
    { status: "stopped", onretry: () => {} },
  ],
];
const sixStates = [...fiveStates, ...stoppedState];

// @spec("A11Y-01")
describe("A11Y-01", () => {
  it("names a table that shows a sort button by the caption text, a space and the hint of SORT-28", () => {
    show({
      columns: [{ ...nameColumn, sortable: ["asc", "desc"] }],
      onsort: () => {},
    });
    expect(
      screen.getByRole("table", {
        name: "Orders Column names that are buttons sort the table.",
      }).isConnected,
    ).toBe(true);
  });

  it("is a native table named by the caption it holds as its first child", () => {
    show();
    const table = screen.getByRole("table", { name: "Orders" });
    const caption = within(table).getByText("Orders");
    expect(caption.tagName).toBe("CAPTION");
    expect(table.firstElementChild).toBe(caption);
  });
});

// @spec("A11Y-09")
describe("A11Y-09", () => {
  it("sits inside a region named by regionLabel", () => {
    show();
    const region = screen.getByRole("region", { name: "Orders table" });
    expect(
      within(region).getByRole("table", { name: "Orders" }).isConnected,
    ).toBe(true);
  });
});

// @spec("A11Y-02")
describe("A11Y-02", () => {
  it("makes every column header a th with scope col", () => {
    show({ columns: [idColumn, nameColumn, noteColumn] });
    expect(
      screen
        .getAllByRole("columnheader")
        .map((th) => [th.tagName, th.getAttribute("scope")]),
    ).toEqual([
      ["TH", "col"],
      ["TH", "col"],
      ["TH", "col"],
    ]);
  });
});

// @spec("RND-08")
describe("RND-08", () => {
  it("shows what value returns for { row } as the text of a cell of a column without a cell snippet", () => {
    const value = vi.fn(({ row }: { row: Item }) => row.name);
    show({ columns: [idColumn, { ...nameColumn, value }] });
    expect(screen.getByRole("cell", { name: "Beta" }).textContent).toBe("Beta");
    // Each column's own value: the id cell holds r1, not the first column's value repeated
    expect(cellTexts()).toEqual([["r1", "Beta"]]);
    // Every call received one object holding the given row itself
    expect(value.mock.calls.length).toBeGreaterThan(0);
    for (const call of value.mock.calls) {
      expect(call).toHaveLength(1);
      expect(Object.keys(call[0])).toEqual(["row"]);
      expect(call[0].row).toBe(base.rows[0]);
    }
  });
});

// @spec("RND-02")
describe("RND-02", () => {
  it("renders the cell snippet, called with one object { row, column }, in each of its cells", () => {
    render(CellSnippetTable, {
      rows: [
        { id: "r1", name: "Beta" },
        { id: "r2", name: "Gamma" },
      ],
    });
    for (const name of ["Open Beta in name", "Open Gamma in name"]) {
      const shown = screen.getByRole("cell", { name });
      expect(within(shown).getByRole("link", { name }).isConnected).toBe(true);
    }
    // Only the snippet's own column renders it; the id column keeps its value
    expect(cellTexts()).toEqual([
      ["r1", "Open Beta in name"],
      ["r2", "Open Gamma in name"],
    ]);
  });
});

const twentyFive: Item[] = Array.from({ length: 25 }, (_, index) => {
  const id = `r${String(index + 1).padStart(2, "0")}`;
  return { id, name: `Name ${id}` };
});

// @spec("RND-01")
describe("RND-01", () => {
  it.each([
    [
      "r3, r1, r2",
      [
        { id: "r3", name: "Gamma" },
        { id: "r1", name: "Alpha" },
        { id: "r2", name: "Beta" },
      ],
    ],
    [
      "two equal names and an empty one",
      [
        { id: "r1", name: "Beta" },
        { id: "r2", name: "Beta" },
        { id: "r3", name: "" },
      ],
    ],
    ["25 rows", twentyFive],
  ])("shows the rows %s in exactly the order given", (_rows, rows) => {
    show({ rows, columns: [idColumn, nameColumn] });
    expect(firstCells()).toEqual(rows.map((row) => row.id));
  });
});

// The body row that has a cell named by the given id
function bodyRow(id: string): HTMLElement {
  const row = screen.getByRole("cell", { name: id }).closest("tr");
  if (!row) throw new Error(`no row for ${id}`);
  return row;
}

// @spec("RND-15")
describe("RND-15", () => {
  it("renders each row by the same element after new row objects arrive with the same ids in another order", async () => {
    const make = (ids: string[]): Item[] =>
      ids.map((id) => ({ id, name: `Name ${id}` }));
    const { rerender } = render(DataTable<Item>, {
      ...base,
      rows: make(["r1", "r2", "r3"]),
      columns: [idColumn],
    });
    const before = new Map(["r1", "r2", "r3"].map((id) => [id, bodyRow(id)]));
    await rerender({ rows: make(["r3", "r1", "r2"]) });
    expect(firstCells()).toEqual(["r3", "r1", "r2"]);
    for (const [id, element] of before) expect(bodyRow(id)).toBe(element);
  });
});

// @spec("RND-16")
describe("RND-16", () => {
  const cityColumn: DataTableColumn<Item> = {
    id: "city",
    label: "City",
    value: ({ row }) => `City ${row.id}`,
  };
  // The header cell, then the cell in each body row (every row after the header row), of the column with the given label
  function columnElements(label: string): HTMLElement[] {
    const header = screen.getByRole("columnheader", { name: label });
    const columnIndex = [...(header.parentElement?.children ?? [])].indexOf(
      header,
    );
    const cells = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => {
        const cell = within(row).getAllByRole("cell")[columnIndex];
        if (!cell) throw new Error(`no ${label} cell in a body row`);
        return cell;
      });
    return [header, ...cells];
  }

  it("renders each column's header cell and cells by the same elements after new column objects arrive in another order", async () => {
    const { rerender } = render(DataTable<Item>, {
      ...base,
      rows: [
        { id: "r1", name: "Alpha" },
        { id: "r2", name: "Beta" },
      ],
      columns: [{ ...nameColumn }, { ...cityColumn }],
    });
    const before = ["Name", "City"].map((label) => columnElements(label));
    await rerender({ columns: [{ ...cityColumn }, { ...nameColumn }] });
    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual(["City", "Name"]);
    expect(cellTexts()).toEqual([
      ["City r1", "Alpha"],
      ["City r2", "Beta"],
    ]);
    ["Name", "City"].forEach((label, column) => {
      columnElements(label).forEach((element, position) => {
        expect(element).toBe(before[column]?.[position]);
      });
    });
  });
});

// @spec("STATE-03")
describe("STATE-03", () => {
  it.each([false, true])(
    "with status ready, busy %s and no rows, shows the empty message in one cell spanning every column",
    (busy) => {
      show({
        rows: [],
        columns: [idColumn, nameColumn, noteColumn],
        status: "ready",
        busy,
      });
      expect(screen.getAllByRole("cell")).toHaveLength(1);
      expect(
        screen.getByRole("cell", { name: "No data." }).getAttribute("colspan"),
      ).toBe("3");
    },
  );
});

// @spec("STATE-30")
describe("STATE-30", () => {
  const filterColumns: DataTableColumn<Item>[] = [
    idColumn,
    { ...nameColumn, filter: { kind: "text" } },
    {
      ...noteColumn,
      filter: {
        kind: "categorical",
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ],
      },
    },
  ];
  const noRows = (
    props: Partial<DataTableProps<Item>>,
  ): Partial<DataTableProps<Item>> => ({
    rows: [],
    columns: filterColumns,
    status: "ready",
    onfilters: vi.fn(),
    ...props,
  });

  it.each<[string, string, Partial<DataTableProps<Item>>]>([
    ["search 'zz'", "No matching rows.", { search: "zz" }],
    [
      "filters with Name's text 'zz'",
      "No matching rows.",
      { filters: { name: { kind: "text", text: "zz" } } },
    ],
    [
      "filters with Note's selection ['a']",
      "No matching rows.",
      { filters: { note: { kind: "categorical", selected: ["a"] } } },
    ],
    [
      "filters with Name's text '  ' first and Note's selection ['a']",
      "No matching rows.",
      {
        filters: {
          name: { kind: "text", text: "  " },
          note: { kind: "categorical", selected: ["a"] },
        },
      },
    ],
    [
      "a blank search and a blank Name text",
      "No data.",
      {
        search: "  ",
        filters: { name: { kind: "text", text: "  " } },
      },
    ],
    [
      "Note's selection empty",
      "No data.",
      { filters: { note: { kind: "categorical", selected: [] } } },
    ],
    ["neither search nor filters", "No data.", {}],
  ])(
    "with status ready, no rows and %s, shows %s in one cell spanning every column",
    (_applied, text, props) => {
      show(noRows(props));
      expect(screen.getAllByRole("cell")).toHaveLength(1);
      expect(screen.getByRole("cell").getAttribute("colspan")).toBe("3");
      expect(screen.getByRole("cell").textContent.trim()).toBe(text);
    },
  );

  it.each<[DataTableStatus, string]>([
    ["failed", FAILED],
    ["loading", LOADING],
  ])(
    "with search 'zz' and status %s, shows %s and neither the no-match nor the empty message",
    (status, text) => {
      show(noRows({ search: "zz", status }));
      expect(
        screen.getByRole(status === "failed" ? "alert" : "status").textContent,
      ).toContain(text);
      expect(screen.queryByText("No matching rows.")).toBeNull();
      expect(screen.queryByText(EMPTY)).toBeNull();
    },
  );
});

// @spec("STATE-20")
describe("STATE-20", () => {
  it.each<[string, Item[], string[], DataTableColumn<Item>[]]>([
    ["no rows", [], [], [idColumn, nameColumn, noteColumn]],
    [
      "three rows",
      threeRows,
      ["Beta", "Gamma", "Delta"],
      [idColumn, nameColumn, noteColumn],
    ],
    // The span follows the column count, so it cannot be a fixed number
    ["no rows and two columns", [], [], [idColumn, nameColumn]],
  ])(
    "with status stopped and %s, shows the stopped message in one cell spanning every column",
    (_rows, rows, absent, columns) => {
      show({ rows, columns, status: "stopped" });
      const table = screen.getByRole("table");
      expect(within(table).getAllByRole("columnheader")).toHaveLength(
        columns.length,
      );
      expect(within(table).getAllByRole("cell")).toHaveLength(1);
      expect(
        within(table)
          .getByRole("cell", { name: "Loading stopped" })
          .getAttribute("colspan"),
      ).toBe(String(columns.length));
      for (const name of absent)
        expect(within(table).queryByRole("cell", { name })).toBeNull();
    },
  );
});

// @spec("STATE-21")
describe("STATE-21", () => {
  it.each<[string, Item[]]>([
    ["no rows", []],
    ["two rows", threeRows.slice(0, 2)],
  ])("with status stopped and %s, shows no empty message", (_rows, rows) => {
    const component = show({ rows, status: "stopped" });
    // The stopped message is there, so an empty page cannot pass
    expect(
      within(screen.getByRole("table")).getByText("Loading stopped")
        .isConnected,
    ).toBe(true);
    expect(component.textContent).not.toContain(EMPTY);
  });
});

// @spec("RND-03")
describe("RND-03", () => {
  const places: [
    string,
    (text: string) => Partial<DataTableProps<Item>>,
    (text: string) => HTMLElement,
  ][] = [
    [
      "caption",
      (text) => ({ caption: text }),
      (text) => screen.getByRole("table", { name: text }),
    ],
    [
      "a column label",
      (text) => ({ columns: [{ ...nameColumn, label: text }] }),
      (text) => screen.getByRole("columnheader", { name: text }),
    ],
    [
      "a default cell",
      (text) => ({ rows: [{ id: "r1", name: text }] }),
      (text) => screen.getByRole("cell", { name: text }),
    ],
    [
      "the loading message",
      (text) => ({ status: "loading", messages: { loading: text } }),
      (text) => screen.getByText(text),
    ],
    [
      "the failed message",
      (text) => ({ status: "failed", messages: { failed: text } }),
      (text) => screen.getByText(text),
    ],
    [
      "the empty message",
      (text) => ({ rows: [], messages: { empty: text } }),
      (text) => screen.getByText(text),
    ],
    [
      "the text rowCount returns",
      (text) => ({ messages: { rowCount: () => text } }),
      (text) => screen.getByText(text),
    ],
    [
      "the no-match message",
      (text) => ({
        rows: [],
        search: "zz",
        onsearch: vi.fn(),
        messages: { noMatch: text },
      }),
      (text) => screen.getByText(text),
    ],
    [
      "the alert word invalidInput",
      (text) => ({ columns: [], messages: { invalidInput: text } }),
      (text) => screen.getByText(text),
    ],
  ];
  const texts = ["<img src=x onerror=alert(1)>", "<none>"];

  it.each(
    places.flatMap(([place, props, find]) =>
      texts.map((text) => [place, text, props, find] as const),
    ),
  )("renders %s %s as text, never as markup", (_place, text, props, find) => {
    const component = show(props(text));
    expect(find(text).isConnected).toBe(true);
    expect(component.querySelector("img, none")).toBeNull();
  });
});

const twoRows: Item[] = [
  { id: "r1", name: "Alpha" },
  { id: "r2", name: "Beta" },
];

function column(id: string, label: string): DataTableColumn<Item> {
  return { id, label, value: ({ row }) => row.name };
}

function unreadable(): string {
  throw new Error("unreadable");
}

// The rows of RND-05's table: the invalid input, and the code of its fault
const rnd05Rows: [string, Partial<DataTableProps<Item>>, FaultCode, string][] =
  [
    ["caption is empty", { caption: " " }, "captionEmpty", ""],
    // The "not a string" rows: a caller the type does not reach (plain JavaScript, untyped server JSON) passes one
    ["caption is not a string", { caption: undefined }, "captionEmpty", ""],
    ["regionLabel is empty", { regionLabel: "" }, "regionLabelEmpty", ""],
    ["columns is empty", { columns: [] }, "noColumns", ""],
    ["columns is not an array", { columns: undefined }, "noColumns", ""],
    ...[null, "name"].map(
      (value): [string, Partial<DataTableProps<Item>>, FaultCode, string] => [
        `a column is not an object (${String(value)})`,
        {
          columns: [
            column("ok", "Ok"),
            value as unknown as DataTableColumn<Item>,
          ],
        },
        "columnIdEmpty",
        "columns[1]",
      ],
    ),
    // A hole, which plain JavaScript can leave (`[, column]`), is no column, as null is
    [
      "the column list has a hole",
      {
        columns: Object.assign([], {
          1: column("ok", "Ok"),
        }),
      },
      "columnIdEmpty",
      "columns[0]",
    ],
    [
      "a column id is empty",
      { columns: [column("ok", "Ok"), column("", "Name")] },
      "columnIdEmpty",
      "columns[1]",
    ],
    [
      "a column id is not a string",
      { columns: [column("ok", "Ok"), column(7 as unknown as string, "Name")] },
      "columnIdEmpty",
      "columns[1]",
    ],
    [
      "two columns share an id",
      { columns: [column("c", "Name"), column("c", "Code")] },
      "columnIdDuplicate",
      "columns[0] and columns[1]",
    ],
    [
      "a column label is empty",
      { columns: [column("ok", "Ok"), column("a", "")] },
      "columnLabelEmpty",
      "columns[1]",
    ],
    [
      "a column label is not a string",
      {
        columns: [
          column("ok", "Ok"),
          column("a", undefined as unknown as string),
        ],
      },
      "columnLabelEmpty",
      "columns[1]",
    ],
    [
      "two column labels are equal after trimming",
      { columns: [column("a", "Name"), column("b", "Name ")] },
      "columnLabelDuplicate",
      "columns[0] and columns[1]",
    ],
    [
      "a column has neither value nor cell",
      // A caller the type does not reach (plain JavaScript): a column with neither value nor cell
      {
        columns: [
          column("ok", "Ok"),
          { id: "a", label: "Name" } as unknown as DataTableColumn<Item>,
        ],
      },
      "columnContentMissing",
      "columns[1]",
    ],
    [
      "a column's value is not a function and it has no cell",
      {
        columns: [
          column("ok", "Ok"),
          {
            id: "a",
            label: "Name",
            value: "name",
          } as unknown as DataTableColumn<Item>,
        ],
      },
      "columnContentMissing",
      "columns[1]",
    ],
    [
      "a column's cell is not a snippet and it has no value",
      {
        columns: [
          column("ok", "Ok"),
          {
            id: "a",
            label: "Name",
            cell: "name",
          } as unknown as DataTableColumn<Item>,
        ],
      },
      "columnContentMissing",
      "columns[1]",
    ],
    ...["done", null].map(
      (status): [string, Partial<DataTableProps<Item>>, FaultCode, string] => [
        `status is outside its type (${String(status)})`,
        { status: status as unknown as DataTableStatus },
        "statusUnknown",
        "",
      ],
    ),
    ["a row id is empty", { getRowId: () => "" }, "rowIdEmpty", "rows[0]"],
    [
      "two rows share an id",
      { rows: twoRows, getRowId: () => "same" },
      "rowIdDuplicate",
      "rows[0] and rows[1]",
    ],
    [
      'two rows share an id in its text form, 1 and "1"',
      { rows: twoRows, getRowId: ({ row }) => (row.id === "r1" ? 1 : "1") },
      "rowIdDuplicate",
      "rows[0] and rows[1]",
    ],
    ["getRowId throws", { getRowId: unreadable }, "rowIdUnreadable", "rows[0]"],
    [
      "getRowId returns NaN",
      { getRowId: () => Number.NaN },
      "rowIdUnreadable",
      "rows[0]",
    ],
    [
      "getRowId returns Infinity",
      { getRowId: () => Number.POSITIVE_INFINITY },
      "rowIdUnreadable",
      "rows[0]",
    ],
    [
      "getRowId returns null",
      { getRowId: () => null as unknown as string },
      "rowIdUnreadable",
      "rows[0]",
    ],
    [
      "several faults: an empty caption and two rows sharing an id",
      { caption: "", rows: twoRows, getRowId: () => "same" },
      "captionEmpty",
      "",
    ],
    [
      "several faults: two empty column ids",
      { columns: [column("", "Name"), column("", "Code")] },
      "columnIdEmpty",
      "columns[0]",
    ],
    [
      "several faults: two empty column labels",
      { columns: [column("a", ""), column("b", "")] },
      "columnLabelEmpty",
      "columns[0]",
    ],
    [
      "several faults: two empty row ids",
      { rows: twoRows, getRowId: () => "" },
      "rowIdEmpty",
      "rows[0]",
    ],
    [
      "several faults: an empty row id, then a row id that throws",
      {
        rows: twoRows,
        getRowId: ({ row }) => (row.id === "r2" ? unreadable() : ""),
      },
      "rowIdEmpty",
      "rows[0]",
    ],
    // Rows that are no list are a fault only while ready, so an unknown status with `rows` left out holds the one fault
    [
      "an unknown status with rows left out: statusUnknown alone, nothing throws",
      { status: "done" as unknown as DataTableStatus, rows: undefined },
      "statusUnknown",
      "",
    ],
    // The pairs below are adjacent in RND-05's order of faults: each fails if its two checks swap order
    [
      "several faults: an empty caption and an empty region label",
      { caption: "", regionLabel: "" },
      "captionEmpty",
      "",
    ],
    [
      "several faults: an empty region label and no columns",
      { regionLabel: "", columns: [] },
      "regionLabelEmpty",
      "",
    ],
    [
      "several faults: two columns sharing an id, one with an empty label",
      { columns: [column("c", "Name"), column("c", "")] },
      "columnIdDuplicate",
      "columns[0] and columns[1]",
    ],
    [
      "several faults: two columns sharing a label, one with neither value nor cell",
      {
        columns: [
          column("a", "Name"),
          { id: "b", label: "Name" } as unknown as DataTableColumn<Item>,
        ],
      },
      "columnLabelDuplicate",
      "columns[0] and columns[1]",
    ],
    [
      "several faults: a column with neither value nor cell and an empty row id",
      {
        columns: [
          { id: "a", label: "Name" } as unknown as DataTableColumn<Item>,
        ],
        getRowId: () => "",
      },
      "columnContentMissing",
      "columns[0]",
    ],
    [
      "several faults: a column with neither value nor cell and status 'done'",
      {
        columns: [
          { id: "a", label: "Name" } as unknown as DataTableColumn<Item>,
        ],
        status: "done" as unknown as DataTableStatus,
      },
      "columnContentMissing",
      "columns[0]",
    ],
    [
      "several faults: two rows sharing an id, then a row id that throws",
      {
        rows: [...twoRows, { id: "r3", name: "Gamma" }],
        getRowId: ({ row }) => (row.id === "r3" ? unreadable() : "same"),
      },
      "rowIdDuplicate",
      "rows[0] and rows[1]",
    ],
    [
      "rows is not an array, with status ready",
      { rows: undefined, status: "ready" },
      "rowsNotList",
      "",
    ],
    [
      "rows is not an array and pageInfo is not valid: the rows' fault first",
      { rows: undefined, pageInfo: { offset: 0, limit: 0, total: 57 } },
      "rowsNotList",
      "",
    ],
    [
      "pageInfo is not valid and a row id is empty: the page position's fault first",
      { getRowId: () => "", pageInfo: { offset: 0, limit: 0, total: 57 } },
      "pageInfoInvalid",
      "",
    ],
    // The places of RND-05: the first pair is the first index whose id an earlier one has, with that earlier one; a
    // row's index counts the rows whose id cannot be read
    [
      "two pairs of columns share an id (a, b, b, a)",
      {
        columns: [
          column("a", "One"),
          column("b", "Two"),
          column("b", "Three"),
          column("a", "Four"),
        ],
      },
      "columnIdDuplicate",
      "columns[1] and columns[2]",
    ],
    [
      "a row id that throws, then two rows sharing an id",
      {
        rows: [...twoRows, { id: "r3", name: "Gamma" }],
        getRowId: ({ row }) => (row.id === "r1" ? unreadable() : "same"),
      },
      "rowIdDuplicate",
      "rows[1] and rows[2]",
    ],
    [
      "two columns share an id, apart (a, b, a)",
      {
        columns: [column("a", "One"), column("b", "Two"), column("a", "Three")],
      },
      "columnIdDuplicate",
      "columns[0] and columns[2]",
    ],
    [
      "two columns share a label, after one that does not (One, Name, Name )",
      {
        columns: [
          column("a", "One"),
          column("b", "Name"),
          column("c", "Name "),
        ],
      },
      "columnLabelDuplicate",
      "columns[1] and columns[2]",
    ],
    [
      "a readable row id, then one that throws",
      {
        rows: twoRows,
        getRowId: ({ row }) => (row.id === "r2" ? unreadable() : "ok"),
      },
      "rowIdUnreadable",
      "rows[1]",
    ],
    [
      "two row ids that throw, then two rows sharing an id",
      {
        rows: [
          ...twoRows,
          { id: "r3", name: "Gamma" },
          { id: "r4", name: "Delta" },
        ],
        getRowId: ({ row }) =>
          row.id === "r1" || row.id === "r2" ? unreadable() : "same",
      },
      "rowIdDuplicate",
      "rows[2] and rows[3]",
    ],
    [
      "a row id that throws, then an empty row id",
      {
        rows: twoRows,
        getRowId: ({ row }) => (row.id === "r1" ? unreadable() : ""),
      },
      "rowIdEmpty",
      "rows[1]",
    ],
  ];

const info = (
  offset: number,
  limit: number,
  total: number,
  unfilteredTotal?: number,
) => ({ offset, limit, total, unfilteredTotal });

// @spec("RND-05")
describe("RND-05", () => {
  // After mount, a getRowId that changes is read only on the rows given with it: the rows drawn before are never read
  // again, so a getRowId that throws or goes shows the alert, and one swapped with its rows draws the new rows
  it("shows the alert, and throws nothing, when getRowId starts to throw after mount", async () => {
    const { rerender } = render(DataTable<Item>, state({}));
    expect(cellTexts()).toEqual([["Beta"]]);
    await rerender(state({ getRowId: unreadable }));
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
    expect(errors()).toEqual([line("rowIdUnreadable", "rows[0]")]);
  });
  it("shows the alert, and throws nothing, when getRowId is taken away after mount", async () => {
    const { rerender } = render(DataTable<Item>, state({}));
    await rerender(
      state({
        getRowId: undefined,
      }),
    );
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
  });
  it("draws the new rows when rows and a getRowId that cannot read the old rows change together", async () => {
    interface Kind {
      order?: { id: string };
      customer?: { id: string };
    }
    const idOf = (row: Kind): string => (row.order ?? row.customer)?.id ?? "";
    const orderId = ({ row }: { row: Kind }): string => row.order!.id;
    const customerId = ({ row }: { row: Kind }): string => row.customer!.id;
    const first: DataTableProps<Kind> = {
      caption: base.caption,
      regionLabel: base.regionLabel,
      columns: [{ id: "id", label: "Id", value: ({ row }) => idOf(row) }],
      rows: [{ order: { id: "o1" } }],
      getRowId: orderId,
    };
    const { rerender } = render(DataTable<Kind>, first);
    expect(cellTexts()).toEqual([["o1"]]);
    await rerender({
      ...first,
      rows: [{ customer: { id: "c1" } }],
      getRowId: customerId,
    });
    expect(cellTexts()).toEqual([["c1"]]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  const open = [["", "order"], ["More"]];
  it.each([
    ["cell", open, [["", "Customer customer"], ["More"]]],
    ["detail", open, [["", "customer"], ["Customer customer"]]],
    ["getRowId", open, [["", "customer"], ["More"]]],
    ["first detail", [["order"]], [["", "customer"], ["Customer customer"]]],
    ["first selection", [["order"]], [["", "customer"]]],
  ] as const)(
    "draws the new rows, from markup snippets, when rows and a %s that cannot read the old rows change together",
    async (reads, before, after) => {
      const { rerender } = render(KindsTable, { kind: "order", reads });
      expect(cellTexts()).toEqual(before);
      await rerender({ kind: "customer" });
      expect(cellTexts()).toEqual(after);
    },
  );
  it.each(rnd05Rows)(
    "shows only the one fixed alert, no table, and logs the code, when %s",
    (_fault, props, code, place) => {
      const component = show(props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(component.querySelector("table")).toBeNull();
      expect(errors()).toEqual([line(code, place)]);
    },
  );

  it.each<[string, unknown]>([
    ["total is not a count", info(0, 10, -1)],
    ["offset is not a count", info(0.5, 10, 57)],
    ["limit is 0", info(0, 0, 57)],
    ["unfilteredTotal is not a count", info(0, 10, 57, -1)],
    ["pageInfo is not an object", "Showing 1 to 10"],
  ])(
    "shows the one fixed alert, no table, and logs pageInfoInvalid, when pageInfo is given and %s",
    (_name, pageInfo) => {
      // Not of its type, as a plain JavaScript caller may give it
      const component = show({
        ...base,
        pageInfo: pageInfo as DataTablePageInfo,
      });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(component.querySelector("table")).toBeNull();
      expect(errors()).toEqual([
        "SvelteDT: pageInfoInvalid: The page position is not valid.",
      ]);
    },
  );

  it.each(["loading", "failed", "stopped"] as const)(
    "shows the one fixed alert and logs pageInfoInvalid for an invalid pageInfo with status '%s' too",
    (status) => {
      const component = show({
        ...base,
        status,
        pageInfo: info(0, 0, 57),
      });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(component.querySelector("table")).toBeNull();
      expect(errors()).toEqual([
        "SvelteDT: pageInfoInvalid: The page position is not valid.",
      ]);
    },
  );

  it.each<[string, unknown]>([
    ["valid", info(10, 10, 57, 100)],
    ["the first page of an empty answer", info(0, 10, 0)],
    [
      "valid with unfilteredTotal null",
      { ...info(10, 10, 57), unfilteredTotal: null },
    ],
    [
      "valid with the pager's other keys",
      { ...info(10, 10, 57), onpage: () => {}, onsize: () => {}, sizes: [10] },
    ],
    ["null", null],
    ["undefined", undefined],
  ])("shows the table and no alert when pageInfo is %s", (_name, pageInfo) => {
    const component = show({
      ...base,
      pageInfo: pageInfo as DataTablePageInfo | null | undefined,
    });
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(component.querySelector("table")).not.toBeNull();
    expect(errors()).toEqual([]);
  });

  it("takes finite numbers as row ids: the table and no alert", () => {
    show({ rows: twoRows, getRowId: ({ row }) => (row.id === "r1" ? 0 : 1) });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(firstCells()).toEqual(["Alpha", "Beta"]);
  });

  it("takes status given as undefined as its default, ready: the table and no alert", () => {
    const component = show({ status: undefined });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(component.querySelector("table")).not.toBeNull();
    expect(firstCells()).toEqual(["Beta"]);
  });

  it("renders a value function beside a cell that is the text name by RND-08", () => {
    show({
      columns: [
        { ...nameColumn, cell: "name" } as unknown as DataTableColumn<Item>,
      ],
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(cellTexts()).toEqual([["Beta"]]);
  });

  it("renders a cell snippet beside a value that is the text name by RND-02", () => {
    render(CellSnippetTable, {
      rows: [{ id: "r1", name: "Beta" }],
      nameValue: "name",
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(cellTexts()).toEqual([["r1", "Open Beta in name"]]);
  });

  it("follows the props: the alert gives way to the table and comes back", async () => {
    const { rerender } = render(DataTable<Item>, { ...base, columns: [] });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    await rerender({ columns: [nameColumn] });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(firstCells()).toEqual(["Beta"]);
    await rerender({ caption: "" });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    expect(screen.queryByRole("table")).toBeNull();
  });
});

// @spec("RND-09")
describe("RND-09", () => {
  it.each<[string, Partial<DataTableProps<Item>>, FaultCode, string]>([
    [
      "two rows with id r2, the second named Hidden-77",
      {
        rows: [
          { id: "r2", name: "Alpha" },
          { id: "r2", name: "Hidden-77" },
        ],
      },
      "rowIdDuplicate",
      "rows[0] and rows[1]",
    ],
    [
      "a getRowId that throws an error saying token-9",
      {
        getRowId: () => {
          throw new Error("token-9");
        },
      },
      "rowIdUnreadable",
      "rows[0]",
    ],
    [
      "two columns with id col-x9",
      { columns: [column("col-x9", "Name"), column("col-x9", "Code")] },
      "columnIdDuplicate",
      "columns[0] and columns[1]",
    ],
    [
      "a column with id col-y7 and an empty label",
      { columns: [column("col-y7", "")] },
      "columnLabelEmpty",
      "columns[0]",
    ],
  ])(
    "keeps the value out of the alert and the console line, which names the place, for %s",
    (_input, props, code, place) => {
      show(props);
      const texts = [screen.getByRole("alert").textContent ?? "", ...errors()];
      // The equality is the proof: the alert is the fixed text and the console line holds the code and the place, so
      // no value the input holds (its id, name or error text) can be in either
      expect(texts).toEqual([FIXED, line(code, place)]);
    },
  );
});

// @spec("RND-10")
describe("RND-10", () => {
  it("still renders the heading snippet beside the alert", () => {
    const component = showWithSnippets({ columns: [], withHeading: true });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    expect(screen.getByRole("heading", { name: "Orders" }).isConnected).toBe(
      true,
    );
    expect(component.querySelector("table")).toBeNull();
  });
});

// @spec("EXP-02")
describe("EXP-02", () => {
  it.each(sixStates)("renders the actions snippet in %s", (_state, props) => {
    showWithSnippets({ ...props, withActions: true });
    expect(screen.getByRole("button", { name: "Export" }).isConnected).toBe(
      true,
    );
  });
});

// @spec("STATE-01")
describe("STATE-01", () => {
  it("with status loading and no rows, shows the loading message and not the empty message", () => {
    show({ status: "loading", rows: [] });
    expect(screen.getByText(LOADING).isConnected).toBe(true);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});

// @spec("STATE-02")
describe("STATE-02", () => {
  it("with status failed and no rows, shows the failed message and not the empty message", () => {
    show({ status: "failed", rows: [] });
    expect(screen.getByText(FAILED).isConnected).toBe(true);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});

// @spec("STATE-06")
describe("STATE-06", () => {
  it.each([false, true])(
    "with status loading and busy %s, shows the loading message and none of the rows",
    (busy) => {
      show({ status: "loading", busy, rows: threeRows });
      expect(screen.getByText(LOADING).isConnected).toBe(true);
      for (const name of ["Beta", "Gamma", "Delta"])
        expect(screen.queryByRole("cell", { name })).toBeNull();
    },
  );
});

// @spec("STATE-07")
describe("STATE-07", () => {
  it("with status failed, shows the failed message and none of the rows", () => {
    show({ status: "failed", rows: threeRows });
    expect(screen.getByText(FAILED).isConnected).toBe(true);
    for (const name of ["Beta", "Gamma", "Delta"])
      expect(screen.queryByRole("cell", { name })).toBeNull();
  });
});

// @spec("STATE-04")
describe("STATE-04", () => {
  it.each<[DataTableStatus, boolean, string]>([
    ["ready", false, "false"],
    ["ready", true, "true"],
    ["loading", false, "true"],
    ["failed", false, "false"],
    ["stopped", false, "false"],
  ])(
    "with status %s and busy %s, the table's aria-busy is %s and the region has none",
    (status, busy, expected) => {
      show({ status, busy });
      expect(screen.getByRole("table").getAttribute("aria-busy")).toBe(
        expected,
      );
      expect(screen.getByRole("region").hasAttribute("aria-busy")).toBe(false);
    },
  );

  it("turns true into false when busy ends", async () => {
    const { rerender } = render(DataTable<Item>, state({ busy: true }));
    const table = screen.getByRole("table");
    expect(table.getAttribute("aria-busy")).toBe("true");
    await rerender(state({}));
    expect(table.getAttribute("aria-busy")).toBe("false");
  });
});

// @spec("STATE-05")
describe("STATE-05", () => {
  it("with status ready and busy, keeps showing the 25 rows it was given", () => {
    show({ status: "ready", busy: true, rows: manyRows(25) });
    expect(firstCells()).toHaveLength(25);
  });
});

// @spec("A11Y-05")
describe("A11Y-05", () => {
  it.each<[DataTableStatus, boolean, number, string]>([
    ["ready", false, 2, "2 rows displayed"],
    ["ready", false, 0, "0 rows displayed"],
    ["ready", true, 2, ""],
    ["ready", true, 0, ""],
    ["loading", false, 2, ""],
    ["failed", false, 0, ""],
    ["stopped", false, 0, ""],
  ])(
    "with status %s, busy %s and %i rows, the live count says %j",
    (status, busy, count, text) => {
      const component = show({ status, busy, rows: manyRows(count) });
      const live = liveCount(component);
      expect(live).not.toBeNull();
      expect(live?.textContent.trim()).toBe(text);
    },
  );

  // After mount the count is empty from a trigger until 400 ms pass with no newer trigger, then it speaks
  describe("the settle delay", () => {
    const sortable: DataTableColumn<Item> = {
      ...nameColumn,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    };
    const byName = (direction: "asc" | "desc") => [{ id: "name", direction }];
    const textFilter = (text: string) => ({
      name: { kind: "text" as const, text },
    });
    // The props of a table whose query the application owns, over two rows
    const query = (
      props: Partial<DataTableProps<Item>> = {},
    ): DataTableProps<Item> =>
      state({
        columns: [sortable],
        rows: twoRows,
        sort: byName("asc"),
        filters: textFilter("a"),
        search: "a",
        onsort: () => {},
        onfilters: () => {},
        onsearch: () => {},
        ...props,
      });
    const said = (): string =>
      liveCount(document.body)?.textContent.trim() ?? "";
    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
    // The text the region held after each batch of changes
    function watchTexts(): { texts: () => string[]; stop: () => void } {
      const seen: string[] = [];
      const region = liveCount(document.body) as Node;
      const watch = new MutationObserver(() => seen.push(said()));
      watch.observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      return {
        texts: () => {
          watch.takeRecords().forEach(() => seen.push(said()));
          return seen;
        },
        stop: () => watch.disconnect(),
      };
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("holds the count at once at mount and starts no timer", () => {
      render(DataTable<Item>, query());
      expect(said()).toBe("2 rows displayed");
      expect(vi.getTimerCount()).toBe(0);
    });

    it("after a sort, a filter and a search change 100 ms apart, speaks the count once, 400 ms after the last", async () => {
      const { rerender } = render(DataTable<Item>, query());
      const watch = watchTexts();
      await rerender(query({ sort: byName("desc") }));
      await wait(100);
      await rerender(query({ sort: byName("desc"), filters: textFilter("b") }));
      await wait(100);
      await rerender(
        query({
          sort: byName("desc"),
          filters: textFilter("b"),
          search: "b",
        }),
      );
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("2 rows displayed");
      expect(watch.texts().filter((text) => text !== "")).toEqual([
        "2 rows displayed",
      ]);
      watch.stop();
    });

    it.each<[string, Partial<DataTableProps<Item>>]>([
      ["sort", { sort: byName("desc") }],
      ["filters", { filters: textFilter("b") }],
      ["search", { search: "b" }],
    ])(
      "after a change of %s alone, empties the count at once and speaks it 400 ms later",
      async (_name, changed) => {
        const { rerender } = render(DataTable<Item>, query());
        await rerender(query(changed));
        expect(said()).toBe("");
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("2 rows displayed");
      },
    );

    // The same values in a new object, or a field left out and then given as its default (DataTableQuery): the query
    // has not changed
    type Props = Partial<DataTableProps<Item>>;
    it.each<[string, Props, Props]>([
      ["sort, the same again", {}, { sort: byName("asc") }],
      ["filters, the same again", {}, { filters: textFilter("a") }],
      ["search, the same again", {}, { search: "a" }],
      ["sort left out, then []", { sort: undefined }, { sort: [] }],
      ["filters left out, then {}", { filters: undefined }, { filters: {} }],
      ["search left out, then ''", { search: undefined }, { search: "" }],
    ])("after a %s, never empties the count", async (_name, before, same) => {
      const { rerender } = render(DataTable<Item>, query(before));
      const watch = watchTexts();
      await rerender(query(structuredClone(same)));
      await wait(1000);
      expect(watch.texts()).toEqual([]);
      expect(said()).toBe("2 rows displayed");
      watch.stop();
    });

    it("without pageInfo, after the rows are replaced by another count, empties the count at once and speaks the new one 400 ms later", async () => {
      const { rerender } = render(DataTable<Item>, query());
      await rerender(query({ rows: manyRows(3) }));
      expect(said()).toBe("");
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("3 rows displayed");
    });

    it("after a count whose text is empty, speaks the next count at once", async () => {
      const messages = {
        rowCount: (count: number) => (count === 0 ? "" : `${count} rows`),
      };
      const { rerender } = render(DataTable<Item>, query({ messages }));
      expect(said()).toBe("2 rows");
      await rerender(query({ messages, rows: [] }));
      expect(said()).toBe("");
      await rerender(query({ messages, rows: manyRows(3) }));
      expect(said()).toBe("3 rows");
    });

    it("keeps the timer of a sort when the rows are replaced inside the delay, and speaks the new count 400 ms after the sort", async () => {
      const { rerender } = render(DataTable<Item>, query());
      await rerender(query({ sort: byName("desc") }));
      await wait(300);
      await rerender(query({ sort: byName("desc"), rows: manyRows(3) }));
      expect(said()).toBe("");
      await wait(99);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("3 rows displayed");
    });

    it("after a delay has ended, a new count empties the count again and speaks it 400 ms later", async () => {
      const { rerender } = render(DataTable<Item>, query());
      await rerender(query({ sort: byName("desc") }));
      await wait(400);
      expect(said()).toBe("2 rows displayed");
      await rerender(query({ sort: byName("desc"), rows: manyRows(3) }));
      expect(said()).toBe("");
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("3 rows displayed");
    });

    it("never writes a new count into the region before its delay ends", async () => {
      const { rerender } = render(DataTable<Item>, query());
      const region = liveCount(document.body) as Node;
      // Every text the region held: each change's old value and each node it added
      const written: string[] = [];
      const note = (records: MutationRecord[]): void => {
        for (const record of records)
          written.push(
            record.oldValue ?? "",
            ...[...record.addedNodes].map((node) => node.textContent ?? ""),
          );
      };
      const watch = new MutationObserver(note);
      watch.observe(region, {
        childList: true,
        characterData: true,
        characterDataOldValue: true,
        subtree: true,
      });
      await rerender(query({ rows: manyRows(3) }));
      await rerender(query({ rows: manyRows(3), busy: true }));
      await rerender(query({ rows: manyRows(3), busy: false }));
      note(watch.takeRecords());
      watch.disconnect();
      expect(written.filter((text) => text.includes("3"))).toEqual([]);
    });

    it("keeps the count empty while busy and speaks it 400 ms after busy ends", async () => {
      const { rerender } = render(DataTable<Item>, query({ busy: true }));
      expect(said()).toBe("");
      await rerender(query({ busy: false }));
      expect(said()).toBe("");
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("2 rows displayed");
    });

    it("empties the count when busy starts again inside the delay and restarts the delay at the next ready", async () => {
      const { rerender } = render(DataTable<Item>, query({ busy: true }));
      await rerender(query({ busy: false }));
      await wait(300);
      await rerender(query({ busy: true }));
      expect(said()).toBe("");
      await wait(1000);
      expect(said()).toBe("");
      await rerender(query({ busy: false }));
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("2 rows displayed");
    });

    it("when a sort and busy come in one tick and the answer 700 ms later, speaks the new count once, 400 ms after the answer", async () => {
      const { rerender } = render(DataTable<Item>, query());
      const watch = watchTexts();
      await rerender(query({ sort: byName("desc"), busy: true }));
      await wait(700);
      expect(said()).toBe("");
      await rerender(
        query({ sort: byName("desc"), busy: false, rows: manyRows(3) }),
      );
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("3 rows displayed");
      expect(watch.texts().filter((text) => text !== "")).toEqual([
        "3 rows displayed",
      ]);
      watch.stop();
    });

    it("speaks the count 400 ms after the status turns from loading to ready", async () => {
      const { rerender } = render(
        DataTable<Item>,
        query({ status: "loading" }),
      );
      expect(said()).toBe("");
      await rerender(query({ status: "ready" }));
      expect(said()).toBe("");
      await wait(399);
      expect(said()).toBe("");
      await wait(1);
      expect(said()).toBe("2 rows displayed");
    });

    it("when unmounted inside the delay, leaves no timer and throws nothing", async () => {
      const { rerender, unmount } = render(DataTable<Item>, query());
      await rerender(query({ sort: byName("desc") }));
      await wait(100);
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      unmount();
      expect(vi.getTimerCount()).toBe(0);
      await wait(1000);
    });

    it("when invalid input turns valid again, restores the count at once and starts no timer", async () => {
      const { rerender } = render(DataTable<Item>, query());
      await rerender(query({ columns: [] }));
      expect(said()).toBe("");
      await rerender(query());
      expect(said()).toBe("2 rows displayed");
      expect(vi.getTimerCount()).toBe(0);
    });

    it("when invalid input with a changed sort turns valid again, restores the count at once and starts no timer", async () => {
      const { rerender } = render(DataTable<Item>, query());
      await rerender(query({ columns: [] }));
      await rerender(query({ columns: [], sort: byName("desc") }));
      await rerender(query({ sort: byName("desc"), rows: manyRows(3) }));
      expect(said()).toBe("3 rows displayed");
      expect(vi.getTimerCount()).toBe(0);
    });

    const paged = (
      pageInfo: unknown,
      props: Partial<DataTableProps<Item>> = {},
      extra: Record<string, unknown> = {},
    ): DataTableProps<Item> => ({
      ...query({ rows: manyRows(10), ...props }),
      // Given as an application past the types can: extra keys, null, invalid values
      pageInfo: pageInfo as DataTablePageInfo,
      ...extra,
    });
    const noop = () => {};
    // The visible information line of a pager rendered beside the table: its one span that starts with `start`
    function pagerLine(
      props: Partial<PaginationProps>,
      start = "Showing",
    ): string | undefined {
      const { container } = render(Pagination, {
        offset: 0,
        limit: 10,
        total: 57,
        label: "Pages",
        onpage: noop,
        ...props,
      });
      return [...container.querySelectorAll("span")]
        .map((span) => span.textContent.trim())
        .find((text) => text.startsWith(start));
    }

    // @spec("A11Y-53")
    describe("A11Y-53", () => {
      it("holds the pager's line at mount, at once and with no timer", () => {
        render(DataTable<Item>, paged(info(0, 10, 57)));
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
        expect(vi.getTimerCount()).toBe(0);
      });

      // Each change below keeps the line's text, so only the offset or limit trigger can empty it
      it.each<
        [
          string,
          ReturnType<typeof info>,
          ReturnType<typeof info>,
          number,
          string,
        ]
      >([
        [
          "the offset changes past the end",
          info(60, 10, 57),
          info(70, 10, 57),
          0,
          "Showing 0 to 0 of 57 rows",
        ],
        [
          "the limit changes",
          info(0, 10, 5),
          info(0, 25, 5),
          5,
          "Showing 1 to 5 of 5 rows",
        ],
      ])(
        "after %s with the same line, empties it and speaks it again 400 ms later",
        async (_name, before, after, rows, text) => {
          const { rerender } = render(
            DataTable<Item>,
            paged(before, { rows: manyRows(rows) }),
          );
          expect(said()).toBe(text);
          await rerender(paged(after, { rows: manyRows(rows) }));
          expect(said()).toBe("");
          await wait(399);
          expect(said()).toBe("");
          await wait(1);
          expect(said()).toBe(text);
        },
      );

      it("restarts the delay of a sort when the offset changes inside it", async () => {
        const rows = { rows: manyRows(0) };
        const { rerender } = render(
          DataTable<Item>,
          paged(info(60, 10, 57), rows),
        );
        await rerender(
          paged(info(60, 10, 57), { ...rows, sort: byName("desc") }),
        );
        await wait(300);
        await rerender(
          paged(info(70, 10, 57), { ...rows, sort: byName("desc") }),
        );
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 0 to 0 of 57 rows");
      });

      it("says nothing while loading or busy, and the line 400 ms after the answer", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        for (const waiting of [
          { status: "loading" as const },
          { busy: true },
        ]) {
          await rerender(paged(info(10, 10, 57), waiting));
          await wait(1000);
          expect(said()).toBe("");
          await rerender(paged(info(10, 10, 57)));
          await wait(399);
          expect(said()).toBe("");
          await wait(1);
          expect(said()).toBe("Showing 11 to 20 of 57 rows");
        }
      });

      it("after pageInfo is given as a new object with the same values, never empties the line", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(10, 10, 57)));
        expect(said()).toBe("Showing 11 to 20 of 57 rows");
        const watch = watchTexts();
        await rerender(paged(info(10, 10, 57)));
        await wait(1000);
        expect(watch.texts()).toEqual([]);
        expect(said()).toBe("Showing 11 to 20 of 57 rows");
        watch.stop();
      });

      it.each<[string, number | undefined, string]>([
        [
          "names the unfiltered total when it differs",
          100,
          "Showing 1 to 10 of 57 rows (filtered from 100 total rows)",
        ],
        [
          "names nothing when it equals the total",
          57,
          "Showing 1 to 10 of 57 rows",
        ],
        [
          "names nothing when it is not given",
          undefined,
          "Showing 1 to 10 of 57 rows",
        ],
      ])("%s", (_name, unfilteredTotal, text) => {
        render(DataTable<Item>, paged(info(0, 10, 57, unfilteredTotal)));
        expect(said()).toBe(text);
      });

      it.each<[string, ReturnType<typeof info>, number, string]>([
        ["an empty answer", info(0, 10, 0), 0, "Showing 0 to 0 of 0 rows"],
        [
          "an empty filtered answer",
          info(0, 10, 0, 25),
          0,
          "Showing 0 to 0 of 0 rows (filtered from 25 total rows)",
        ],
        [
          "a page past the end",
          info(60, 10, 57),
          0,
          "Showing 0 to 0 of 57 rows",
        ],
      ])(
        "with %s, says the pager's words and not '0 rows displayed'",
        (_name, page, rows, text) => {
          render(DataTable<Item>, paged(page, { rows: manyRows(rows) }));
          expect(said()).toBe(text);
        },
      );

      it("says what the pager shows for the same four numbers, also past the end", () => {
        for (const [offset, total, unfiltered] of [
          [10, 57, undefined],
          [60, 57, undefined],
          [0, 0, 25],
        ] as const) {
          const { unmount } = render(
            DataTable<Item>,
            paged(info(offset, 10, total, unfiltered), { rows: manyRows(0) }),
          );
          const table = said();
          unmount();
          const pager = pagerLine({
            offset,
            total,
            unfilteredTotal: unfiltered,
          });
          expect(pager).toMatch(/^Showing \d+ to \d+ of \d+ rows/);
          expect(table).toBe(pager);
        }
      });

      it.each([null, undefined])(
        "with pageInfo %s, says the row count",
        (none) => {
          render(DataTable<Item>, paged(none));
          expect(said()).toBe("10 rows displayed");
        },
      );

      it("ignores the pager's other keys: the line, and no fault", () => {
        render(
          DataTable<Item>,
          paged({
            ...info(10, 10, 57),
            onpage: noop,
            onsize: noop,
            // Faults of a pager (a blank label, a limit not in sizes) are not the table's
            sizes: [25],
            label: "",
          }),
        );
        expect(said()).toBe("Showing 11 to 20 of 57 rows");
        expect(screen.queryByRole("alert")).toBeNull();
      });

      it("after a sort that keeps the line, empties it and speaks the same line again", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        const watch = watchTexts();
        await rerender(paged(info(0, 10, 57), { sort: byName("desc") }));
        expect(said()).toBe("");
        await wait(400);
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
        expect(watch.texts()).toEqual(["", "Showing 1 to 10 of 57 rows"]);
        watch.stop();
      });

      it("when rows and total change with no trigger, empties the line, stays empty, and speaks the new line at the next sort", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
        await rerender(paged(info(0, 10, 58)));
        expect(said()).toBe("");
        expect(vi.getTimerCount()).toBe(0);
        await wait(2000);
        expect(said()).toBe("");
        await rerender(paged(info(0, 10, 58), { sort: byName("desc") }));
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 1 to 10 of 58 rows");
      });

      // Every way out of the hold the total change above starts: each speaks the line 400 ms after the trigger
      it.each<[string, Partial<DataTableProps<Item>>[]]>([
        ["a filter", [{ filters: textFilter("b") }]],
        ["a search", [{ search: "b" }]],
        ["a load", [{ busy: true }, { busy: false }]],
        ["a status turning ready", [{ status: "loading" }, {}]],
      ])("ends the hold at %s", async (_name, steps) => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 58)));
        await wait(2000);
        // 300 ms between steps, so the last step's restart of the delay is what the timing shows
        for (const step of steps) {
          await rerender(paged(info(0, 10, 58), step));
          if (step !== steps.at(-1)) await wait(300);
        }
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 1 to 10 of 58 rows");
      });

      it("ends the hold at a page change", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 58)));
        await rerender(paged(info(10, 10, 58)));
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 11 to 20 of 58 rows");
      });

      it("ends the hold when pageInfo is taken away: the row count 400 ms later", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 58)));
        await rerender(paged(null));
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("10 rows displayed");
      });

      // The hold runs no timer, so an unmount inside it has none to leave behind
      it("holds no timer, so an unmount inside the hold leaves none", async () => {
        const { rerender, unmount } = render(
          DataTable<Item>,
          paged(info(0, 10, 57)),
        );
        await rerender(paged(info(0, 10, 58)));
        expect(said()).toBe("");
        expect(vi.getTimerCount()).toBe(0);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
      });

      it("when the rows are replaced by another count with no trigger, starts no delay", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        expect(vi.getTimerCount()).toBe(0);
        await rerender(paged(info(0, 10, 57), { rows: manyRows(12) }));
        expect(vi.getTimerCount()).toBe(0);
        await rerender(paged(info(0, 10, 58), { rows: manyRows(12) }));
        expect(vi.getTimerCount()).toBe(0);
        expect(said()).toBe("");
      });

      it("an answer later than the delay without busy: the old line is said, the new one held empty", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 57), { sort: byName("desc") }));
        await wait(400);
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
        await wait(300);
        await rerender(paged(info(0, 10, 58), { sort: byName("desc") }));
        expect(said()).toBe("");
        await wait(2000);
        expect(said()).toBe("");
      });

      it("given pageInfo where it had none, says the line 400 ms later", async () => {
        const { rerender } = render(DataTable<Item>, paged(null));
        await rerender(paged(info(0, 10, 57)));
        await wait(399);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
      });

      it("a total changed inside a sort's delay is said at the delay's end", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 57), { sort: byName("desc") }));
        await wait(300);
        await rerender(paged(info(0, 10, 58), { sort: byName("desc") }));
        await wait(99);
        expect(said()).toBe("");
        await wait(1);
        expect(said()).toBe("Showing 1 to 10 of 58 rows");
      });

      it("a fault that begins inside a sort's delay ends it: the line at once when it clears", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 57), { sort: byName("desc") }));
        await wait(100);
        await rerender(
          paged(info(0, 10, 57), { sort: byName("desc"), columns: [] }),
        );
        await wait(100);
        await rerender(paged(info(0, 10, 57), { sort: byName("desc") }));
        expect(said()).toBe("Showing 1 to 10 of 57 rows");
        expect(vi.getTimerCount()).toBe(0);
      });

      it("when a fault clears after a total change with no trigger, says the line at once", async () => {
        const { rerender } = render(DataTable<Item>, paged(info(0, 10, 57)));
        await rerender(paged(info(0, 10, 58)));
        expect(said()).toBe("");
        await rerender(paged(info(0, 10, 58), { columns: [] }));
        await rerender(paged(info(0, 10, 58)));
        expect(said()).toBe("Showing 1 to 10 of 58 rows");
        expect(vi.getTimerCount()).toBe(0);
      });
    });

    // @spec("I18N-04")
    describe("I18N-04 (the live count's line)", () => {
      const words: Partial<DataTableMessages> & Record<string, unknown> = {
        info: ({
          first,
          last,
          total,
        }: {
          first: number;
          last: number;
          total: number;
        }) => `Zeilen ${first} bis ${last} von ${total}`,
        infoFiltered: (total: number) => `(gefiltert aus ${total})`,
      };

      it("builds the line from messages.info and messages.infoFiltered", () => {
        render(
          DataTable<Item>,
          paged(info(10, 10, 57, 100), {}, { messages: words }),
        );
        expect(said()).toBe("Zeilen 11 bis 20 von 57 (gefiltert aus 100)");
      });

      it("gives the same text as the pager when one messages object goes to both", () => {
        render(
          DataTable<Item>,
          paged(info(10, 10, 57, 100), {}, { messages: words }),
        );
        const pager = pagerLine(
          {
            offset: 10,
            total: 57,
            unfilteredTotal: 100,
            messages: words,
          },
          "Zeilen",
        );
        expect(pager).toBe("Zeilen 11 bis 20 von 57 (gefiltert aus 100)");
        expect(said()).toBe(pager);
      });
    });
  });
});

// @spec("A11Y-14")
describe("A11Y-14", () => {
  it("rerendered from ready to loading, shows the loading message in the status element that was there before", async () => {
    const { rerender } = render(DataTable<Item>, state({}));
    const status = screen.getByRole("status");
    await rerender(state({ status: "loading" }));
    expect(screen.getByRole("status")).toBe(status);
    expect(status.textContent.trim()).toBe(LOADING);
  });

  it("rerendered from the alert to loading, shows the loading message in the status element that was there before", async () => {
    const { rerender } = render(DataTable<Item>, state({ columns: [] }));
    const status = screen.getByRole("status");
    await rerender(state({ status: "loading" }));
    expect(screen.getByRole("status")).toBe(status);
    expect(status.textContent.trim()).toBe(LOADING);
  });

  it.each(fiveStates.filter(([name]) => name !== "status 'loading'"))(
    "holds nothing in the status element: %s",
    (_name, props) => {
      show(props);
      expect(screen.getByRole("status").textContent.trim()).toBe("");
    },
  );

  it("mounted with status loading, the status element holds the loading message", () => {
    show({ status: "loading" });
    expect(screen.getByRole("status").textContent.trim()).toBe(LOADING);
  });
});

// @spec("A11Y-15")
describe("A11Y-15", () => {
  it("rerendered from loading to failed, holds the failed message in the alert", async () => {
    const { rerender } = render(DataTable<Item>, state({ status: "loading" }));
    await rerender(state({ status: "failed" }));
    expect(screen.getByRole("alert").textContent.trim()).toBe(FAILED);
  });
});

// @spec("A11Y-21")
describe("A11Y-21", () => {
  it.each<[string, Partial<DataTableProps<Item>> | null]>([
    ["mounted stopped", null],
    ["rerendered from loading", { status: "loading" }],
    ["rerendered from failed", { status: "failed" }],
  ])("keeps the stopped message out of any alert: %s", async (_from, first) => {
    const columns = [nameColumn, codeColumn];
    const { rerender } = render(
      DataTable<Item>,
      state({ columns, ...(first ?? { status: "stopped" }) }),
    );
    if (first) await rerender(state({ columns, status: "stopped" }));
    // The message is on the page, so a page without it cannot pass
    expect(
      within(screen.getByRole("table")).getByText("Loading stopped")
        .isConnected,
    ).toBe(true);
    for (const alert of screen.queryAllByRole("alert"))
      expect(alert.textContent).not.toContain("Loading stopped");
  });
});

// @spec("A11Y-22")
describe("A11Y-22", () => {
  it.each<[string, Partial<DataTableProps<Item>>[], boolean[]]>([
    [
      "failed, loading, failed",
      [{ status: "failed" }, { status: "loading" }, { status: "failed" }],
      [true, false, true],
    ],
    [
      "failed, ready with two rows, loading, failed",
      [
        { status: "failed" },
        { status: "ready", rows: twoRows },
        { status: "loading" },
        { status: "failed" },
      ],
      [true, false, false, true],
    ],
    [
      "failed, stopped, failed",
      [{ status: "failed" }, { status: "stopped" }, { status: "failed" }],
      [true, false, true],
    ],
  ])(
    "holds the failed message exactly while failed: %s",
    async (_steps, steps, held) => {
      const columns = [nameColumn, codeColumn];
      const { container, rerender } = render(
        DataTable<Item>,
        state({ columns, ...steps[0] }),
      );
      for (const [index, step] of steps.entries()) {
        if (index > 0) await rerender(state({ columns, ...step }));
        // textContent includes hidden text, so a message only hidden still counts
        if (held[index])
          expect(screen.getByRole("alert").textContent.trim()).toBe(FAILED);
        else expect(container.textContent).not.toContain(FAILED);
      }
    },
  );
});

// @spec("STATE-08")
describe("STATE-08", () => {
  it.each<[DataTableStatus, unknown, string]>([
    ["loading", undefined, LOADING],
    ["loading", null, LOADING],
    ["failed", undefined, FAILED],
  ])(
    "with status %s and rows %s, shows that state's message and not the alert",
    (status, rows, text) => {
      // A caller the type does not reach: a pending fetch passes no list yet
      const component = show({
        status,
        rows: rows as Item[],
        columns: [nameColumn, codeColumn],
      });
      expect(screen.getByText(text).isConnected).toBe(true);
      expect(component.textContent).not.toContain(FIXED);
    },
  );
});

// @spec("STATE-28")
describe("STATE-28", () => {
  it.each<[string, Partial<DataTableProps<Item>>[], boolean[]]>([
    [
      "stopped, loading, stopped",
      [{ status: "stopped" }, { status: "loading" }, { status: "stopped" }],
      [true, false, true],
    ],
    [
      "stopped, ready with two rows, failed, stopped",
      [
        { status: "stopped" },
        { status: "ready", rows: threeRows.slice(0, 2) },
        { status: "failed" },
        { status: "stopped" },
      ],
      [true, false, false, true],
    ],
  ])(
    "holds the stopped message exactly while stopped: %s",
    async (_steps, steps, held) => {
      const columns = [nameColumn, codeColumn];
      const { container, rerender } = render(
        DataTable<Item>,
        state({ columns, ...steps[0] }),
      );
      for (const [index, step] of steps.entries()) {
        if (index > 0) await rerender(state({ columns, ...step }));
        // textContent includes hidden text, so a message only hidden still counts
        if (held[index])
          expect(
            within(screen.getByRole("table")).getByText("Loading stopped")
              .isConnected,
          ).toBe(true);
        else expect(container.textContent).not.toContain("Loading stopped");
      }
    },
  );
});

// @spec("STATE-23")
describe("STATE-23", () => {
  it.each<[DataTableStatus, boolean, boolean, boolean]>([
    ["stopped", false, true, true],
    ["failed", false, true, true],
    ["stopped", true, true, true],
    ["failed", true, true, true],
    ["stopped", false, false, false],
    ["failed", false, false, false],
    ["loading", false, true, false],
    ["ready", false, true, false],
    ["ready", true, true, false],
  ])(
    "with status %s, busy %s and onretry passed %s, shows Try again: %s",
    (status, busy, passed, shown) => {
      show({
        status,
        busy,
        rows: status === "ready" ? threeRows.slice(0, 2) : [],
        ...(passed ? { onretry: () => {} } : {}),
      });
      // The state is drawn first, so an absent button is not an absent page
      if (status === "stopped")
        expect(
          within(screen.getByRole("table")).getByText("Loading stopped")
            .isConnected,
        ).toBe(true);
      if (status === "failed")
        expect(screen.getByRole("alert").textContent.trim()).toBe(FAILED);
      if (status === "loading")
        expect(screen.getByRole("status").textContent.trim()).toBe(LOADING);
      if (status === "ready") expect(firstCells()).toEqual(["Beta", "Gamma"]);
      expect(
        screen.queryAllByRole("button", { name: "Try again", hidden: true }),
      ).toHaveLength(shown ? 1 : 0);
    },
  );
});

// @spec("STATE-24")
describe("STATE-24", () => {
  it.each<DataTableStatus>(["stopped", "failed"])(
    "with status %s and invalid input, shows the one alert, no table and no Try again",
    (status) => {
      show({ status, columns: [], onretry: () => {} });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(screen.queryByRole("table")).toBeNull();
      expect(
        screen.queryAllByRole("button", { name: "Try again", hidden: true }),
      ).toHaveLength(0);
    },
  );
});

// @spec("STATE-25")
describe("STATE-25", () => {
  it.each<DataTableStatus>(["stopped", "failed"])(
    "with status %s, puts Try again outside the region and after it",
    (status) => {
      show({ status, onretry: () => {} });
      const region = screen.getByRole("region");
      const button = screen.getByRole("button", { name: "Try again" });
      expect(region.contains(button)).toBe(false);
      expect(
        region.compareDocumentPosition(button) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );
});

// @spec("A11Y-23")
describe("A11Y-23", () => {
  it("puts Try again outside the failed notice and after it", () => {
    show({ status: "failed", onretry: () => {} });
    const notice = screen.getByRole("alert");
    const button = screen.getByRole("button", { name: "Try again" });
    expect(notice.textContent.trim()).toBe(FAILED);
    expect(notice.contains(button)).toBe(false);
    expect(
      notice.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

// @spec("STATE-22")
describe("STATE-22", () => {
  it.each<[string, unknown]>([
    ["undefined", undefined],
    ["null", null],
  ])(
    "with status stopped and rows %s, shows the stopped message and no alert",
    (_rows, rows) => {
      // A caller the type does not reach: a load ended before any answer passes no list
      show({
        status: "stopped",
        rows: rows as Item[],
        columns: [nameColumn, codeColumn],
      });
      expect(
        within(screen.getByRole("table")).getByText("Loading stopped")
          .isConnected,
      ).toBe(true);
      expect(screen.queryAllByRole("alert")).toHaveLength(0);
    },
  );
});

// @spec("RND-06")
describe("RND-06", () => {
  // Only the words of RND-06: the other statements own the rest (SORT-17, STATE-26, FILT-47)
  const foreign: Pick<
    DataTableMessages,
    "loading" | "failed" | "empty" | "noMatch" | "rowCount" | "invalidInput"
  > = {
    loading: "Laden…",
    failed: "Laden fehlgeschlagen.",
    empty: "Keine Daten.",
    noMatch: "Keine passenden Zeilen.",
    rowCount: (count) => (count === 1 ? "1 Zeile" : `${count} Zeilen`),
    invalidInput: "Diese Tabelle kann nicht gezeigt werden.",
  };
  const english = [
    LOADING,
    FAILED,
    EMPTY,
    "No matching rows.",
    "rows displayed",
    "row displayed",
    FIXED,
  ];
  const status = (): string => screen.getByRole("status").textContent;
  const alert = (): string => screen.getByRole("alert").textContent;
  const cell = (): string => screen.getByRole("cell").textContent;
  const live = (): string => liveCount(document.body)?.textContent ?? "";

  it.each<[string, Partial<DataTableProps<Item>>, () => string, string]>([
    ["loading", { status: "loading" }, status, "Laden…"],
    ["failed", { status: "failed" }, alert, "Laden fehlgeschlagen."],
    ["empty", { rows: [] }, cell, "Keine Daten."],
    ["noMatch", { rows: [], search: "zz" }, cell, "Keine passenden Zeilen."],
    ["rowCount, 2 rows", { rows: twoRows }, live, "2 Zeilen"],
    ["rowCount, 1 row", {}, live, "1 Zeile"],
    [
      "invalidInput",
      { columns: [] },
      alert,
      "Diese Tabelle kann nicht gezeigt werden.",
    ],
  ])(
    "shows the given %s word where its statement says, and no English default",
    (_message, props, where, text) => {
      show({ ...props, messages: foreign });
      expect(where().trim()).toBe(text);
      const page = [
        document.body.textContent,
        ...[...document.body.querySelectorAll("*")].flatMap((element) =>
          [...element.attributes].map((attribute) => attribute.value),
        ),
      ].join("\n");
      for (const word of english) expect(page).not.toContain(word);
    },
  );

  it.each<[string, Partial<DataTableProps<Item>>, () => string, string]>([
    [
      "invalidInput",
      { columns: [], messages: { invalidInput: undefined } },
      alert,
      FIXED,
    ],
    [
      "rowCount",
      { messages: { rowCount: undefined } },
      live,
      "1 row displayed",
    ],
    [
      "loading",
      { status: "loading", messages: { loading: undefined } },
      status,
      LOADING,
    ],
  ])(
    "keeps the English default of %s when its entry is given as undefined, as a lookup that misses gives it",
    (_message, props, where, text) => {
      show(props);
      expect(where().trim()).toBe(text);
    },
  );

  // A caller the type does not reach: untyped translation data
  it.each<
    [string, unknown, Partial<DataTableProps<Item>>, () => string, string]
  >([
    ["invalidInput", null, { columns: [] }, alert, FIXED],
    ["loading", 5, { status: "loading" }, status, LOADING],
    ["rowCount", "Zeilen", {}, live, "1 row displayed"],
    ["invalidInput", "", { columns: [] }, alert, FIXED],
    ["loading", "  ", { status: "loading" }, status, LOADING],
  ])(
    "keeps the English default of %s when its entry is %j",
    (key, entry, props, where, text) => {
      show({
        ...props,
        messages: { [key]: entry } as unknown as Partial<DataTableMessages>,
      });
      expect(where().trim()).toBe(text);
    },
  );

  // A function entry whose call gives no text (a translation lookup that misses inside it, untyped data): that call
  // takes the English default, never "undefined"; an empty text is the consumer's choice for display text
  it.each<[string, unknown]>([
    ["undefined", undefined],
    ["null", null],
    ["the number 5", 5],
  ])(
    "says the English default of rowCount for a call that returns %s",
    (_row, returned) => {
      show({
        messages: {
          rowCount: () => returned,
        } as unknown as Partial<DataTableMessages>,
      });
      expect(live().trim()).toBe("1 row displayed");
    },
  );
  it.each(["", "  "])(
    "says nothing for rowCount when a call returns %j, the consumer's choice",
    (returned) => {
      show({ messages: { rowCount: () => returned } });
      expect(live().trim()).toBe("");
    },
  );
  const pageInfo = { offset: 0, limit: 10, total: 1, unfilteredTotal: 5 };
  it("says the English unfiltered note when infoFiltered returns undefined, never the word undefined", () => {
    show({
      pageInfo,
      messages: {
        infoFiltered: () => undefined,
      } as unknown as Partial<DataTableMessages>,
    });
    expect(live()).toBe("Showing 1 to 1 of 1 row (filtered from 5 total rows)");
  });
  it.each(["", "  "])(
    "says no unfiltered note and no trailing space when infoFiltered returns %j",
    (returned) => {
      show({ pageInfo, messages: { infoFiltered: () => returned } });
      expect(live()).toBe("Showing 1 to 1 of 1 row");
    },
  );
  it("says the unfiltered note with no space before it when info returns an empty text", () => {
    show({ pageInfo, messages: { info: () => "" } });
    expect(live()).toBe("(filtered from 5 total rows)");
  });
  // Each function whose text is an accessible name or a control's or an alert's only text, through the merge the three
  // components share: an empty or blank call takes that call's default; a display function keeps it
  const nameCalls: [string, object, unknown[]][] = [
    ["filterButton", defaultMessages, ["Name"]],
    ["filterDialog", defaultMessages, ["Name"]],
    ["filterText", defaultMessages, ["Name"]],
    ["findOptions", defaultMessages, ["Name"]],
    ["clearFilter", defaultMessages, ["Name: B"]],
    ["columnWidth", defaultMessages, ["Name"]],
    ["columnWidthValue", defaultMessages, [1000]],
    ["badgeText", defaultMessages, [{ label: "Name", text: "B" }]],
    ["badgeOptions", defaultMessages, [{ label: "Status", options: ["A"] }]],
    ["hiddenColumn", defaultMessages, ["Name"]],
    ["textTooLong", defaultMessages, [100]],
    ["pageLabel", defaultPagerMessages, [6]],
    ["pageNumber", defaultPagerMessages, [6]],
    ["sizeOption", defaultPagerMessages, [1000]],
  ];
  const call = (words: object, key: string, args: unknown[]): unknown =>
    (words as Record<string, (...a: unknown[]) => unknown>)[key]?.(...args);
  it.each(
    nameCalls.flatMap(([key, words, args]) =>
      ["", "  "].map((given) => [key, given, words, args] as const),
    ),
  )(
    "gives the English default of %s for a call that returns %j",
    (key, given, words, args) => {
      const merged = mergeMessages(words, { [key]: () => given });
      expect(call(merged, key, args)).toBe(call(words, key, args));
    },
  );
  it("keeps an empty call of a display function, the consumer's choice", () => {
    const merged = mergeMessages(defaultMessages, { sortRank: () => "" });
    expect(merged.sortRank(2)).toBe("");
  });
  // A name never ends up empty: the filter button's name takes the default for an empty or blank text too
  it.each(["", "  "])(
    "names the filter button by the English default when filterButton returns %j",
    (returned) => {
      show({
        columns: [{ ...nameColumn, filter: { kind: "text" } }],
        onfilters: () => {},
        messages: { filterButton: () => returned },
      });
      expect(
        screen.getByRole("button", { name: "Filter Name" }).isConnected,
      ).toBe(true);
    },
  );
});

// @spec("RND-13")
describe("RND-13", () => {
  it.each<[DataTableStatus, boolean, string[]]>([
    ["loading", false, [LOADING]],
    ["failed", false, [FAILED]],
    ["ready", false, [EMPTY]],
    ["ready", true, []],
    ["stopped", false, ["Loading stopped"]],
  ])(
    "with columns [], status %s and busy %s, shows only the alert",
    (status, busy, hidden) => {
      const component = show({ columns: [], rows: [], status, busy });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      for (const text of hidden)
        expect(component.textContent).not.toContain(text);
      // Both live elements stay in the document, empty, beside the alert
      expect(liveCount(component)?.textContent.trim()).toBe("");
      expect(screen.getByRole("status").textContent.trim()).toBe("");
    },
  );

  it("shows no progress indicator and no still-loading text beside the alert at 6000 ms", async () => {
    vi.useFakeTimers();
    try {
      const component = show({
        columns: [],
        rows: [],
        status: "loading",
        oncancel: () => {},
      });
      await vi.advanceTimersByTimeAsync(6000);
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(component.querySelector("[data-sdt-progress]")).toBeNull();
      expect(component.textContent).not.toContain("Still loading");
      // hidden: true, so a button inside a hidden element counts too
      expect(
        screen.queryAllByRole("button", { name: "Cancel", hidden: true }),
      ).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows no progress indicator beside the alert when the input turns invalid inside the 500 ms minimum", async () => {
    vi.useFakeTimers();
    try {
      const { container, rerender } = render(
        DataTable<Item>,
        state({ status: "loading" }),
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect(container.querySelector("[data-sdt-progress]")).not.toBeNull();
      await vi.advanceTimersByTimeAsync(100);
      await rerender(state({ columns: [], status: "loading" }));
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(screen.getByRole("alert").textContent).toBe(FIXED);
      expect(container.querySelector("[data-sdt-progress]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

// @spec("RND-17")
describe("RND-17", () => {
  const bad: Partial<DataTableProps<Item>> = { columns: [] };

  it("writes nothing for valid input", () => {
    show();
    expect(errors()).toEqual([]);
  });

  it("writes one line, once, when the same fault is rerendered", async () => {
    const { rerender } = render(DataTable<Item>, { ...base, ...bad });
    await rerender({ ...bad, caption: "Orders again" });
    await rerender({ ...bad, busy: true });
    expect(errors()).toEqual([line("noColumns")]);
  });

  it("writes one line for each change of the fault: a fault, then another fault", async () => {
    const { rerender } = render(DataTable<Item>, { ...base, ...bad });
    await rerender({ columns: [nameColumn], caption: "" });
    expect(errors()).toEqual([line("noColumns"), line("captionEmpty")]);
  });

  // Columns a, a, b, then a, b, b: the same code in another place
  const movedDuplicate = [
    [column("a", "One"), column("a", "Two"), column("b", "Three")],
    [column("a", "One"), column("b", "Two"), column("b", "Three")],
  ];

  it("writes a line again when the fault moves to other columns, in development", async () => {
    const { rerender } = render(DataTable<Item>, {
      ...base,
      columns: movedDuplicate[0],
    });
    await rerender({ columns: movedDuplicate[1] });
    expect(errors()).toEqual([
      line("columnIdDuplicate", "columns[0] and columns[1]"),
      line("columnIdDuplicate", "columns[1] and columns[2]"),
    ]);
  });

  it("writes one line when the fault moves to other columns, in production", async () => {
    await inProduction(async () => {
      const { render: renderAgain, cleanup } =
        await import("@testing-library/svelte");
      const { default: Table } = await import("./DataTable.svelte");
      onTestFinished(cleanup);
      const { rerender } = renderAgain(Table<Item>, {
        ...base,
        columns: movedDuplicate[0],
      });
      await rerender({ columns: movedDuplicate[1] });
    });
    expect(errors()).toEqual(["SvelteDT: columnIdDuplicate"]);
  });

  it("writes the same line again after a valid state", async () => {
    const { rerender } = render(DataTable<Item>, { ...base, ...bad });
    await rerender({ columns: [nameColumn] });
    await rerender({ columns: [] });
    expect(errors()).toEqual([line("noColumns"), line("noColumns")]);
  });

  it("writes one line for each mounted table", () => {
    show(bad);
    show({ caption: "" });
    expect(errors()).toEqual([line("noColumns"), line("captionEmpty")]);
  });

  it("writes one line naming the first fault that applies", () => {
    show({ caption: "", columns: [] });
    expect(errors()).toEqual([line("captionEmpty")]);
  });

  // The code alone in production: a test-side mock of the constant that esm-env's export conditions decide (CON-14
  // proves the bundler's own production condition)
  it.each(rnd05Rows)(
    "writes only the code in production when %s",
    async (_fault, props, code) => {
      await inProduction(async () => {
        const { render: renderAgain, cleanup } =
          await import("@testing-library/svelte");
        const { default: Table } = await import("./DataTable.svelte");
        onTestFinished(cleanup);
        renderAgain(Table<Item>, { ...base, ...props });
      });
      expect(errors()).toEqual([`SvelteDT: ${code}`]);
    },
  );
});

// @spec("RND-14")
describe("RND-14", () => {
  it.each(sixStates)(
    "renders the heading before the region, or before the alert, in %s",
    (_state, props) => {
      showWithSnippets({ ...props, withHeading: true });
      const heading = screen.getByRole("heading", { name: "Orders" });
      const next = screen.queryByRole("region") ?? screen.getByRole("alert");
      expect(
        heading.compareDocumentPosition(next) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );
});

// @spec("EXP-01")
describe("EXP-01", () => {
  it.each(sixStates)(
    "offers no export or download control of its own in %s",
    (_state, props) => {
      showWithSnippets({ ...props, withQuietActions: true });
      for (const role of ["button", "link", "menuitem"] as const)
        expect(
          screen.queryAllByRole(role, { name: /export|download/i }),
        ).toHaveLength(0);
    },
  );
});

// @spec("RND-07")
describe("RND-07", () => {
  it("shows no sort button for the columns Name and Note, neither sortable", () => {
    show({ columns: [nameColumn, noteColumn] });
    expect(
      screen.queryAllByRole("button", { name: /^(Name|Note)$/ }),
    ).toHaveLength(0);
    for (const header of screen.getAllByRole("columnheader"))
      expect(within(header).queryAllByRole("button")).toHaveLength(0);
  });
});

// @spec("RND-11")
describe("RND-11", () => {
  it("shows no filter button for the columns Name and Note, neither with a filter", () => {
    show({ columns: [nameColumn, noteColumn] });
    expect(screen.queryAllByRole("button", { name: /^Filter/ })).toHaveLength(
      0,
    );
  });
});

// @spec("RND-12")
describe("RND-12", () => {
  it.each<[string, Partial<DataTableProps<Item>>]>([
    ...fiveStates,
    ["status 'ready', busy", { busy: true }],
  ])(
    "shows no Reset table button with two plain columns and onreset passed in %s",
    (_state, props) => {
      show({ columns: [nameColumn, noteColumn], onreset: () => {}, ...props });
      expect(screen.queryByRole("button", { name: "Reset table" })).toBeNull();
    },
  );

  // The positive anchor: the same props with a sortable column show the button, so onreset alone is not what hides it
  it("shows the Reset table button once a column is sortable, onreset passed", () => {
    show({
      columns: [{ ...nameColumn, sortable: ["asc", "desc"] }, noteColumn],
      onsort: () => {},
      onreset: () => {},
    });
    expect(
      screen.queryByRole("button", { name: "Reset table" }),
    ).not.toBeNull();
  });
});

// @spec("A11Y-04")
describe("A11Y-04", () => {
  it("has no grid role and no focusable row or cell, 25 rows with a link in a cell snippet", () => {
    const { container } = render(CellSnippetTable, { rows: manyRows(25) });
    expect(
      container.querySelectorAll(
        '[role="grid"], [role="treegrid"], [role="gridcell"]',
      ),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll("tr[tabindex], th[tabindex], td[tabindex]"),
    ).toHaveLength(0);
    expect(within(screen.getByRole("table")).getAllByRole("link")).toHaveLength(
      25,
    );
  });
});

// True when A and B are the same type, read-only modifiers included
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
// True when A can be passed where B is expected
type Fits<A, B> = [A] extends [B] ? true : false;
// True when every field of every member of the union T is read-only: the fields are read from the type itself, so a
// field added later is checked too, and a renamed one cannot drop out. Each member is flattened first (a homomorphic
// map keeps the modifiers), as the identity check tells an intersection from its flattened form
type AllReadOnly<T> = Same<
  T extends unknown ? Same<{ [K in keyof T]: T[K] }, Readonly<T>> : never,
  true
>;

describe("DataTableColumn's type", () => {
  it("keeps every field read-only", () => {
    // Compiles only while every field is read-only: `pnpm run static`'s svelte-check checks it
    const every: AllReadOnly<DataTableColumn<Item>> = true;
    expect(every).toBe(true);
  });

  it("requires value or cell", () => {
    // Compiles only while a column with neither is refused: `pnpm run static`'s svelte-check checks it
    const neither: Fits<
      { id: string; label: string },
      DataTableColumn<Item>
    > = false;
    expect(neither).toBe(false);
  });
});

// Compiles only while T is never; an error prints T, here the keys the guard found
type None<T extends never> = T;
// A stand-in row: a parameter of exactly this type is the row itself
interface RowMark {
  readonly rowMark: true;
}
// The keys, at any depth, whose function or snippet breaks RND-18: two or more parameters, the row itself, or an
// argument object that is not read-only
type Broken<T> = T extends (...args: infer A) => unknown
  ? A["length"] extends 0 | 1
    ? A extends [infer P]
      ? [P] extends [RowMark]
        ? true
        : P extends readonly unknown[]
          ? never
          : P extends object
            ? Same<P, Readonly<P>> extends true
              ? never
              : true
            : never
      : never
    : true
  : T extends readonly (infer E)[]
    ? Broken<E>
    : T extends object
      ? {
          [K in keyof T]-?: [Broken<NonNullable<T[K]>>] extends [never]
            ? never
            : K;
        }[keyof T]
      : never;

// @spec("RND-18")
describe("RND-18", () => {
  const given: Item[] = [
    { id: "r1", name: "Beta" },
    { id: "r2", name: "Gamma" },
  ];

  it("passes getRowId one object holding the given row itself", () => {
    const getRowId = vi.fn(({ row }: { row: Item }) => row.id);
    render(DataTable<Item>, { ...base, rows: given, getRowId });
    expect(getRowId.mock.calls.length).toBeGreaterThan(0);
    for (const call of getRowId.mock.calls) {
      expect(call).toHaveLength(1);
      expect(Object.keys(call[0])).toEqual(["row"]);
      expect(given).toContain(call[0].row);
    }
    for (const row of given)
      expect(getRowId.mock.calls.some(([arg]) => arg.row === row)).toBe(true);
  });

  it("passes the cell snippet the given row and the given column themselves", () => {
    render(CellSnippetTable, { rows: given, identity: true });
    expect(screen.getAllByText("given row and column")).toHaveLength(2);
  });

  it("types every function and snippet of the props with at most one argument, read-only if an object", () => {
    // Each line compiles only while its check holds: `pnpm run static`'s svelte-check checks it, and an error prints
    // the keys
    const found: [
      None<Broken<DataTableProps<RowMark>>>[],
      None<Broken<PaginationProps>>[],
      None<Broken<PageSizeProps>>[],
    ] = [[], [], []];
    // Each planted break is found: a guard that finds nothing makes these lines type errors
    const canaries: [
      Same<Broken<{ on: (a: string, b: number) => void }>, "on">,
      Same<Broken<{ value: (row: RowMark) => string }>, "value">,
      Same<Broken<{ cell: Snippet<[RowMark, string]> }>, "cell">,
      Same<Broken<{ f: (x: { a: string }) => void }>, "f">,
      // Found at depth: in a list, in an optional property, and in a nested object
      Same<
        Broken<{ c: readonly { v: (a: string, b: number) => void }[] }>,
        "c"
      >,
      Same<Broken<{ f?: (r: RowMark) => void }>, "f">,
      Same<Broken<{ m: { n: { f: (a: string, b: number) => void } } }>, "m">,
      // Not found: the shapes RND-18 allows
      Same<Broken<{ a: Snippet<[]>; b: (n: number) => void }>, never>,
      Same<Broken<{ f: (x: { readonly row: RowMark }) => void }>, never>,
      Same<Broken<{ f: (xs: string[]) => void }>, never>,
      Same<
        Broken<{ s: Snippet<[{ readonly row: RowMark; readonly c: string }]> }>,
        never
      >,
    ] = [true, true, true, true, true, true, true, true, true, true, true];
    // The type step is what proves the guard; the call only keeps both values in use
    expect([found, canaries]).toHaveLength(2);
  });
});
