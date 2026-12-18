import { render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import FooterTable from "../../test/FooterTable.svelte";
import SnippetsTable from "../../test/SnippetsTable.svelte";
import DataTable from "./DataTable.svelte";
import PageSize from "./PageSize.svelte";
import Pagination from "./Pagination.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
  name: string;
}

const column = (id: string): DataTableColumn<Item> => ({
  id,
  label: id,
  value: ({ row }) => row.name,
});
const rows = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `r${index}`,
    name: `Name ${index}`,
  }));
const base: DataTableProps<Item> = {
  rows: rows(3),
  columns: [column("a"), column("b")],
  getRowId: ({ row }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
};

// The elements of the page that carry a class
const withClass = (name: string): Element[] => [
  ...document.querySelectorAll(`.${name}`),
];
const counts = (names: string[]): number[] =>
  names.map((name) => withClass(name).length);

const PUBLIC = [
  "sdt",
  "sdt-table",
  "sdt-head-row",
  "sdt-th",
  "sdt-row",
  "sdt-cell",
  "sdt-pager",
  "sdt-control",
  "sdt-box",
];

// @spec("THEME-09")
describe("THEME-09", () => {
  const rowsOfTable = [
    ["status 'ready', 3 rows, 2 columns", {}, [1, 1, 1, 2, 3, 6, 0, 0, 0]],
    [
      "status 'ready', 0 rows, 2 columns",
      { rows: [] },
      [1, 1, 1, 2, 0, 1, 0, 0, 0],
    ],
    [
      "2 rows, a heading and an actions snippet",
      { rows: rows(2), withHeading: true, withActions: true },
      [1, 1, 1, 2, 2, 4, 0, 0, 0],
    ],
    [
      "columns [], a heading snippet",
      { columns: [], withHeading: true },
      [1, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  ] as const;

  it.each(rowsOfTable)("counts the classes for %s", (_, props, expected) => {
    render(SnippetsTable, { ...base, ...props });
    expect(counts(PUBLIC)).toEqual(expected);
  });

  it("puts each class on the element the spec names", () => {
    render(SnippetsTable, { ...base, withHeading: true, withActions: true });
    const root = withClass("sdt")[0];
    expect(root?.contains(screen.getByRole("heading"))).toBe(true);
    expect(root?.contains(screen.getByRole("button", { name: "Export" }))).toBe(
      true,
    );
    expect(root?.contains(screen.getByRole("region"))).toBe(true);
    expect(withClass("sdt-table")[0]).toBe(screen.getByRole("table"));
    const headRow = screen.getAllByRole("row")[0];
    expect(withClass("sdt-head-row")[0]).toBe(headRow);
    expect(withClass("sdt-th")).toEqual(screen.getAllByRole("columnheader"));
    expect(withClass("sdt-cell")).toEqual(screen.getAllByRole("cell"));
    expect(withClass("sdt-row")).toEqual(
      screen.getAllByRole("row").filter((row) => row !== headRow),
    );
  });

  it("puts sdt-control on the cells of the box and details columns and sdt-box on the labels around the boxes", () => {
    render(FooterTable, { withBox: true, withDetails: true });
    const table = screen.getByRole("table");
    // The header cells of both control columns and, in each of the two rows, a cell of each
    expect(withClass("sdt-control")).toHaveLength(6);
    expect(withClass("sdt-control").every((cell) => table.contains(cell))).toBe(
      true,
    );
    expect(
      withClass("sdt-control").map((cell) => cell.tagName.toLowerCase()),
    ).toEqual(["th", "th", "td", "td", "td", "td"]);
    // The header box's label and each row's; each holds the box itself
    expect(withClass("sdt-box")).toHaveLength(3);
    for (const label of withClass("sdt-box")) {
      expect(label.tagName).toBe("LABEL");
      expect(label.querySelector(':scope > input[type="checkbox"]')).not.toBe(
        null,
      );
    }
  });

  it("holds the alert of RND-13 inside the sdt element", () => {
    render(SnippetsTable, { ...base, columns: [] });
    expect(withClass("sdt")[0]?.contains(screen.getByRole("alert"))).toBe(true);
  });

  it("puts sdt-pager on the nav of a Pagination and nowhere else", () => {
    render(Pagination, {
      offset: 0,
      limit: 10,
      total: 25,
      label: "Pages of orders",
      onpage: () => undefined,
      onsize: () => undefined,
    });
    expect(withClass("sdt-pager")).toEqual([
      screen.getByRole("navigation", { name: "Pages of orders" }),
    ]);
    expect(counts(PUBLIC.slice(0, 6))).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

// @spec("THEME-48")
describe("THEME-48", () => {
  const FOUR = ["sdt-region", "sdt-caption", "sdt-sr-only", "sdt-empty"];

  it("puts the four classes on the region, the caption and the live count", () => {
    render(DataTable<Item>, { ...base, rows: rows(2) });
    expect(withClass("sdt-region")).toEqual([screen.getByRole("region")]);
    expect(withClass("sdt-caption")).toEqual([
      screen.getByRole("table").querySelector("caption"),
    ]);
    expect(withClass("sdt-sr-only")).toEqual([
      document.querySelector('[aria-live="polite"]:not([role])'),
    ]);
    expect(counts(FOUR)).toEqual([1, 1, 1, 0]);
  });

  it("puts sdt-empty on the cell of the empty message and on no other", () => {
    render(DataTable<Item>, { ...base, rows: [] });
    expect(withClass("sdt-empty")).toEqual([
      screen.getByRole("cell", { name: "No data." }),
    ]);
  });
});

// @spec("THEME-49")
describe("THEME-49", () => {
  it("puts sdt-cell on the one cell that holds the stopped message", () => {
    render(SnippetsTable, { ...base, rows: rows(2), status: "stopped" });
    expect(counts(PUBLIC)).toEqual([1, 1, 1, 2, 0, 1, 0, 0, 0]);
    expect(withClass("sdt-cell")).toEqual([
      within(screen.getByRole("table")).getByRole("cell", {
        name: "Loading stopped",
      }),
    ]);
  });
});

// @spec("THEME-50")
describe("THEME-50", () => {
  const FIVE = [
    "sdt-button",
    "sdt-sort",
    "sdt-field",
    "sdt-dialog",
    "sdt-option",
  ];
  const sortable = (id: string, filter: DataTableColumn<Item>["filter"]) => ({
    ...column(id),
    sortable: ["asc", "desc"] as const,
    filter,
  });
  const controls: Partial<DataTableProps<Item>> = {
    rows: rows(2),
    columns: [
      sortable("a", { kind: "text" }),
      sortable("b", {
        kind: "categorical",
        options: Array.from({ length: 11 }, (_, index) => ({
          value: `v${index}`,
          label: `Option ${index}`,
        })),
      }),
    ],
    filters: {
      a: { kind: "text", text: "x" },
      b: { kind: "categorical", selected: ["v1"] },
    },
    onfilters: () => undefined,
    onreset: () => undefined,
    onsort: () => undefined,
    onsearch: () => undefined,
  };
  // Every button carries exactly one of the two button classes, so the buttons number the two classes' sum, and
  // sdt-sort sits on the sort buttons only
  const buttonsHoldOneClass = (sortButtons: Element[] = []) => {
    const buttons = [...document.querySelectorAll("button")];
    expect(
      buttons.every(
        (button) =>
          button.classList.contains("sdt-button") !==
          button.classList.contains("sdt-sort"),
      ),
    ).toBe(true);
    expect(buttons).toHaveLength(
      withClass("sdt-button").length + withClass("sdt-sort").length,
    );
    expect(withClass("sdt-sort")).toEqual(sortButtons);
  };
  const sortButtons = () => [
    screen.getByRole("button", { name: "a" }),
    screen.getByRole("button", { name: "b" }),
  ];

  it("classes the controls of a ready table with sort, filters, reset and search", () => {
    render(DataTable<Item>, { ...base, ...controls });
    expect(counts(FIVE)).toEqual([6, 2, 1, 2, 0]);
    buttonsHoldOneClass(sortButtons());
    expect(withClass("sdt-field")).toEqual([screen.getByRole("searchbox")]);
  });

  it("puts sdt-search on the global search's element only, not on a text filter's in its dialog", async () => {
    const table = render(DataTable<Item>, { ...base, ...controls });
    for (const dialog of table.container.querySelectorAll("[popover]"))
      dialog.dispatchEvent(
        Object.assign(new Event("beforetoggle"), { newState: "open" }),
      );
    await tick();
    expect(
      document.querySelectorAll('input[type="search"]'),
      "could not check: the dialogs' search fields are not rendered",
    ).toHaveLength(3);
    expect(withClass("sdt-search")).toEqual([
      screen.getByRole("searchbox", { name: "Search" }).parentElement,
    ]);
  });

  // The filter dialogs are the elements with the role dialog, each named for its column; a closed popover is hidden
  const filterDialogs = () => screen.getAllByRole("dialog", { hidden: true });
  const labelsInDialogs = () =>
    filterDialogs().flatMap((dialog) => [
      ...dialog.querySelectorAll("label:has(input[type=checkbox])"),
    ]);

  it("puts sdt-dialog on each filter dialog, closed ones included, and nowhere else", () => {
    render(DataTable<Item>, { ...base, ...controls });
    expect(filterDialogs().map((dialog) => dialog.ariaLabel)).toEqual([
      "a filter",
      "b filter",
    ]);
    expect(withClass("sdt-dialog")).toEqual(filterDialogs());
  });

  it("classes the fields of both open filter dialogs, and each option label inside them", async () => {
    const table = render(DataTable<Item>, { ...base, ...controls });
    // The simulated DOM never opens a popover: send what a browser sends before it shows one
    for (const dialog of table.container.querySelectorAll("[popover]"))
      dialog.dispatchEvent(
        Object.assign(new Event("beforetoggle"), { newState: "open" }),
      );
    await tick();
    expect(counts(FIVE)).toEqual([6, 2, 3, 2, 11]);
    buttonsHoldOneClass(sortButtons());
    expect(withClass("sdt-field")).toEqual([
      ...document.querySelectorAll('input[type="search"]'),
    ]);
    // The 11 options of "b" are the option labels there are, and each carries sdt-option; no other element does
    expect(labelsInDialogs()).toHaveLength(11);
    expect(withClass("sdt-option")).toEqual(labelsInDialogs());
    expect(withClass("sdt-dialog")).toEqual(filterDialogs());
  });

  it('classes "Try again"', () => {
    render(DataTable<Item>, { ...base, status: "failed", onretry: () => {} });
    expect(counts(FIVE)).toEqual([1, 0, 0, 0, 0]);
    buttonsHoldOneClass();
    expect(withClass("sdt-button")).toEqual([
      screen.getByRole("button", { name: "Try again" }),
    ]);
  });

  it('classes "Cancel" at 6000 ms of loading', async () => {
    vi.useFakeTimers();
    try {
      render(DataTable<Item>, {
        ...base,
        status: "loading",
        oncancel: () => {},
      });
      await vi.advanceTimersByTimeAsync(6000);
      expect(counts(FIVE)).toEqual([1, 0, 0, 0, 0]);
      buttonsHoldOneClass();
      expect(withClass("sdt-button")).toEqual([
        screen.getByRole("button", { name: "Cancel" }),
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("classes the pager's buttons and its page-size select", () => {
    render(Pagination, {
      label: "Pages of orders",
      offset: 0,
      limit: 10,
      total: 25,
      sizes: [10, 25],
      onpage: () => undefined,
      onsize: () => undefined,
    });
    expect(counts(FIVE)).toEqual([7, 0, 1, 0, 0]);
    buttonsHoldOneClass();
    expect(withClass("sdt-button")).toEqual(screen.getAllByRole("button"));
    expect(withClass("sdt-field")).toEqual([screen.getByRole("combobox")]);
    expect(withClass("sdt-size")).toEqual([
      screen.getByRole("combobox").parentElement,
    ]);
    expect(withClass("sdt-size")[0].tagName).toBe("LABEL");
  });

  it("classes PageSize's select and its label", () => {
    render(PageSize, { limit: 10, sizes: [10, 25], onsize: () => undefined });
    expect(counts(FIVE)).toEqual([0, 0, 1, 0, 0]);
    const select = screen.getByRole("combobox", { name: "rows per page" });
    expect(withClass("sdt-field")).toEqual([select]);
    expect(withClass("sdt-size")).toEqual([select.parentElement]);
    expect(withClass("sdt-size")[0].tagName).toBe("LABEL");
  });

  it("puts sdt-size on no element of a table with every control", () => {
    render(DataTable<Item>, { ...base, ...controls });
    expect(withClass("sdt-size")).toEqual([]);
  });

  it("puts sdt-box on the label around each box and nowhere else; none without selection", () => {
    const without = render(DataTable<Item>, { ...base, ...controls });
    expect(withClass("sdt-box")).toEqual([]);
    without.unmount();
    render(DataTable<Item>, {
      ...base,
      rows: rows(2),
      selection: {
        isSelected: () => false,
        name: ({ row }: { row: Item }) => `Select ${row.id}`,
      },
      onselectrow: () => {},
      onselectpage: () => {},
    });
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    expect(withClass("sdt-box")).toEqual(boxes.map((box) => box.parentElement));
    for (const label of withClass("sdt-box"))
      expect(label.tagName).toBe("LABEL");
  });
});
