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
    .map((tr) => [...(tr.querySelectorAll("td")[index]?.classList ?? [])]);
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
describe("a column's align as its classes", () => {
  it.each<[unknown, string[]]>([
    [undefined, []],
    [null, []],
    ["start", []],
    ["center", ["sdt-center"]],
    ["end", ["sdt-end"]],
  ])("align %s gives Code's cells %j, and Name's none", (align, added) => {
    mount([name, code({ align })]);
    expect(aligned(header("Code"))).toEqual(added);
    expect(dataCells("Code").map(aligned)).toEqual([added, added]);
    expect(aligned(header("Name"))).toEqual([]);
    expect(dataCells("Name").map(aligned)).toEqual([[], []]);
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
