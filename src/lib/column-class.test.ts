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

// THEME-26's alignment is its real-browser test; this row reads the alignment classes, so the markup's mutants can be
// killed (the Queries convention of spec/table.md)
describe("THEME-26's classes", () => {
  it.each<[unknown, string[]]>([
    [undefined, []],
    [null, []],
    ["start", []],
    ["center", ["sdt-center"]],
    ["end", ["sdt-end"]],
  ])("align %s gives Code's cells %j, and Name's none", (align, added) => {
    mount([name, code({ align })]);
    expect(header("Code")).toEqual(["sdt-th", ...added]);
    expect(dataCells("Code")).toEqual([
      ["sdt-cell", ...added],
      ["sdt-cell", ...added],
    ]);
    expect(header("Name")).toEqual(["sdt-th"]);
    expect(dataCells("Name")).toEqual([["sdt-cell"], ["sdt-cell"]]);
  });
  it("a class and an alignment sit side by side", () => {
    mount([name, code({ class: "num", headerClass: "h", align: "end" })]);
    expect(header("Code")).toEqual(["sdt-th", "num", "h", "sdt-end"]);
    expect(dataCells("Code")[0]).toEqual(["sdt-cell", "num", "sdt-end"]);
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
    ["headerClass 5", { headerClass: 5 }, "classInvalid"],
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
  it("a class fault and an alignment fault: the class fault is named", () => {
    mount([name, code({ class: 5, align: "left" })]);
    expect(errors()).toEqual([LINES.classInvalid]);
  });
  it("a filter fault and a class fault: the filter fault is named", () => {
    mount([name, code({ class: 5 })], {
      filters: { zzz: { kind: "text", text: "x" } },
      onfilter: () => {},
    });
    expect(errors()).toHaveLength(1);
    expect(errors()[0]).not.toBe(LINES.classInvalid);
    expect(String(errors()[0])).toMatch(/^SvelteDT: filter/);
  });
  it("an RND-05 fault and an alignment fault: the RND-05 fault is named", () => {
    mount([name, code({ align: "left" })], { caption: " " });
    expect(errors()).toEqual([
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ]);
  });
});
