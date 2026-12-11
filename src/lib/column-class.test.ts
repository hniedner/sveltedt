import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// Section 17 of spec/table.md: r1 and r2, and the columns Name and Code
interface Item {
  id: string;
  name: string;
  code: string;
}
const rows: Item[] = [
  { id: "r1", name: "Beta", code: "B-2" },
  { id: "r2", name: "alpha", code: "A-1" },
];
const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};
const code = (extra: Record<string, unknown> = {}): DataTableColumn<Item> => ({
  id: "code",
  label: "Code",
  value: ({ row }) => row.code,
  ...extra,
});
const mount = (
  columns: DataTableColumn<Item>[],
  props: Partial<DataTableProps<Item>> = {},
) =>
  render(DataTable<Item>, {
    rows,
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...props,
  });

// A column's header cell and its data cells, found by role and name, as their class token lists
const header = (label: string): string[] => [
  ...screen.getByRole("columnheader", { name: label }).classList,
];
const dataCells = (label: string): string[][] => {
  const index = screen
    .getAllByRole("columnheader")
    .findIndex((th) => th.textContent?.trim() === label);
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((tr) => [...(tr.children[index]?.classList ?? [])]);
};

// @spec("THEME-23")
describe("THEME-23", () => {
  it("'num wide' lands, as given, on Code's header cell and both data cells, and on no Name cell", () => {
    mount([name, code({ class: "num wide" })]);
    expect(header("Code")).toEqual(["sdt-th", "num", "wide"]);
    expect(dataCells("Code")).toEqual([
      ["sdt-cell", "num", "wide"],
      ["sdt-cell", "num", "wide"],
    ]);
    expect(header("Name")).toEqual(["sdt-th"]);
    expect(dataCells("Name")).toEqual([["sdt-cell"], ["sdt-cell"]]);
  });
  it.each<[string, Record<string, unknown>]>([
    ["''", { class: "" }],
    ["not given", {}],
    ["undefined", { class: undefined }],
    ["null", { class: null }],
  ])("%s leaves only sdt-th and sdt-cell", (_row, extra) => {
    mount([name, code(extra)]);
    expect(header("Code")).toEqual(["sdt-th"]);
    expect(dataCells("Code")).toEqual([["sdt-cell"], ["sdt-cell"]]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// @spec("THEME-27")
describe("THEME-27", () => {
  it("headerClass lands on Code's header cell only, after its class", () => {
    mount([name, code({ class: "num", headerClass: "head-num" })]);
    expect(header("Code")).toEqual(["sdt-th", "num", "head-num"]);
    expect(dataCells("Code")).toEqual([
      ["sdt-cell", "num"],
      ["sdt-cell", "num"],
    ]);
  });
  it.each([undefined, null, ""])(
    "headerClass %s adds nothing",
    (headerClass) => {
      mount([name, code({ class: "num", headerClass })]);
      expect(header("Code")).toEqual(["sdt-th", "num"]);
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
});

// THEME-26's alignment is its real-browser test; this test reads only the alignment classes, so the markup's mutants
// can be killed (the Queries convention of spec/table.md)
const ALIGNS = ["sdt-center", "sdt-end"];
const aligned = (classes: string[]): string[] =>
  classes.filter((name) => ALIGNS.includes(name));
// In both kinds of body cell: td, and th scope row (THEME-67), whose class lists the markup writes apart
describe.each([false, true])(
  "a column's align as its classes, rowHeader %s",
  (rowHeader) => {
    it.each<[unknown, string[]]>([
      [undefined, []],
      [null, []],
      ["start", []],
      ["center", ["sdt-center"]],
      ["end", ["sdt-end"]],
    ])("align %s gives Code's cells %j, and Name's none", (align, added) => {
      mount([{ ...name, rowHeader }, code({ align, rowHeader })]);
      expect(aligned(header("Code"))).toEqual(added);
      expect(dataCells("Code").map(aligned)).toEqual([added, added]);
      expect(aligned(header("Name"))).toEqual([]);
      expect(dataCells("Name").map(aligned)).toEqual([[], []]);
    });
  },
);

// @spec("THEME-67")
describe("THEME-67", () => {
  // Name with the given extra settings, taken loosely as code() takes them, so the rows can pass `null` and `"yes"`
  const nameWith = (extra: Record<string, unknown>): DataTableColumn<Item> => ({
    ...name,
    ...extra,
  });
  // A column's data cells in the body rows, by the column's place
  const bodyCells = (at: number): Element[] =>
    [...document.querySelectorAll("tbody tr")]
      .filter((tr) => tr.querySelector(".sdt-cell") !== null)
      .map((tr) => tr.children[at]);
  const tags = (cells: Element[]) => cells.map((cell) => cell.tagName);
  const scopes = (cells: Element[]) =>
    cells.map((cell) => cell.getAttribute("scope"));

  it("Name rowHeader true: Name's cells are th scope row, rowheaders named Beta and alpha; Code's are td cells", () => {
    mount([nameWith({ rowHeader: true }), code()]);
    expect(tags(bodyCells(0))).toEqual(["TH", "TH"]);
    expect(scopes(bodyCells(0))).toEqual(["row", "row"]);
    expect(
      screen.getAllByRole("rowheader").map((cell) => cell.textContent?.trim()),
    ).toEqual(["Beta", "alpha"]);
    expect(tags(bodyCells(1))).toEqual(["TD", "TD"]);
    expect(scopes(bodyCells(1))).toEqual([null, null]);
    expect(
      screen.getAllByRole("cell").map((cell) => cell.textContent?.trim()),
    ).toEqual(["B-2", "A-1"]);
  });
  it("Name and Code rowHeader true: both columns' cells are th scope row", () => {
    mount([nameWith({ rowHeader: true }), code({ rowHeader: true })]);
    for (const at of [0, 1]) {
      expect(tags(bodyCells(at))).toEqual(["TH", "TH"]);
      expect(scopes(bodyCells(at))).toEqual(["row", "row"]);
    }
  });
  it.each<[string, Record<string, unknown>]>([
    ["not given", {}],
    ["false", { rowHeader: false }],
    ["null", { rowHeader: null }],
    ["'yes'", { rowHeader: "yes" }],
  ])("Name rowHeader %s: every data cell is a td", (_row, extra) => {
    mount([nameWith(extra), code()]);
    expect(tags(bodyCells(0))).toEqual(["TD", "TD"]);
    expect(tags(bodyCells(1))).toEqual(["TD", "TD"]);
    expect(screen.queryAllByRole("rowheader")).toEqual([]);
  });
  it("a row header keeps a data cell's hooks and never gets sdt-th", () => {
    mount(
      [
        nameWith({
          rowHeader: true,
          class: "lead",
          align: "end",
        }),
        code(),
      ],
      {
        cellClass: ({ column }) => (column.id === "name" ? "c-x" : undefined),
      },
    );
    for (const cell of bodyCells(0)) {
      expect(cell.tagName).toBe("TH");
      expect(cell.classList.contains("sdt-th")).toBe(false);
      expect([...cell.classList].sort()).toEqual(
        ["c-x", "lead", "sdt-cell", "sdt-end"].sort(),
      );
      expect(cell.getAttribute("data-sdt-column")).toBe("name");
    }
    expect(tags(bodyCells(1))).toEqual(["TD", "TD"]);
  });
  it("Name's header cell stays th scope col", () => {
    mount([nameWith({ rowHeader: true }), code()]);
    const head = screen.getByRole("columnheader", { name: "Name" });
    expect(head.tagName).toBe("TH");
    expect(head.getAttribute("scope")).toBe("col");
  });
  it("with rows [] the empty message's cell stays one td", () => {
    mount([nameWith({ rowHeader: true }), code()], { rows: [] });
    const cells = [...document.querySelectorAll("tbody td, tbody th")];
    expect(cells.map((cell) => cell.tagName)).toEqual(["TD"]);
    expect(screen.queryAllByRole("rowheader")).toEqual([]);
  });
});

const FIXED = "This table cannot be shown.";
const LINES = {
  classInvalid: "SvelteDT: classInvalid: A class setting is not valid.",
  alignInvalid: "SvelteDT: alignInvalid: A column alignment is not valid.",
};
const errors = useConsoleErrors();

// @spec("THEME-31")
describe("THEME-31", () => {
  it.each<[string, Record<string, unknown>, keyof typeof LINES]>([
    ["class 5", { class: 5 }, "classInvalid"],
    ["class true", { class: true }, "classInvalid"],
    ["headerClass 5", { headerClass: 5 }, "classInvalid"],
    ["headerClass ['a']", { headerClass: ["a"] }, "classInvalid"],
    ["align 'left'", { align: "left" }, "alignInvalid"],
    ["align 5", { align: 5 }, "alignInvalid"],
  ])(
    "%s: only the fixed alert, no table, and the line of its code",
    (_row, extra, key) => {
      const { container } = mount([name, code(extra)]);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([LINES[key]]);
    },
  );
  it("an alignment fault on Name and a class fault on Code: the class fault is named", () => {
    mount([
      { ...name, align: "left" as unknown as "start" },
      code({ class: 5 }),
    ]);
    expect(errors()).toEqual([LINES.classInvalid]);
  });
  // The earlier groups' faults are named first: SORT-15's, FILT-32's and the search's
  it.each<[string, Partial<DataTableProps<Item>>, string]>([
    [
      "a sort fault",
      { sort: [{ id: "zzz", direction: "asc" }], onsort: () => {} },
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
    [
      "a filter fault",
      { filters: { zzz: { kind: "text", text: "x" } }, onfilters: () => {} },
      "SvelteDT: filterStateInvalid: An applied filter is not valid.",
    ],
    [
      "a search fault",
      { search: 5 as unknown as string, onsearch: () => {} },
      "SvelteDT: searchInvalid: The applied search is not valid.",
    ],
  ])(
    "%s and a class fault: the earlier fault is named",
    (_row, props, line) => {
      mount([name, code({ class: 5 })], props);
      expect(errors()).toEqual([line]);
    },
  );
  it("an RND-05 fault and an alignment fault: the RND-05 fault is named", () => {
    mount([name, code({ align: "left" })], { caption: " " });
    expect(errors()).toEqual([
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ]);
  });
});
