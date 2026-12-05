import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// THEME-61: the variant `striped` (spec/table.md section 18). Its surface is the real-browser test's
// (site/browser/variants.spec.ts); this file reads the class that carries it and the faults
interface Item {
  id: string;
  name: string;
}
const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};
// The variants are passed as unknown values, as a plain JavaScript caller may pass anything (cast: no type is asserted)
const mount = (
  variants: Record<string, unknown>,
  columns: DataTableColumn<Item>[] = [name],
) =>
  render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Beta" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...(variants as Partial<DataTableProps<Item>>),
  });

const FIXED = "This table cannot be shown.";
const VARIANT_LINE =
  "SvelteDT: variantInvalid: A table variant setting is not valid.";
const errors = useConsoleErrors();
const isStriped = (): boolean =>
  screen.getByRole("table").classList.contains("sdt-striped");

// @spec("THEME-61")
describe("THEME-61", () => {
  it.each<[string, Record<string, unknown>]>([
    ["striped 'yes'", { striped: "yes" }],
    ["striped 1", { striped: 1 }],
  ])(
    "%s: only the fixed alert, no table, the variantInvalid line",
    (_row, variants) => {
      const { container } = mount(variants);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([VARIANT_LINE]);
    },
  );
  it.each<[string, Record<string, unknown>, boolean]>([
    ["not given", {}, true],
    ["undefined", { striped: undefined }, true],
    ["null", { striped: null }, true],
    ["true", { striped: true }, true],
    ["false", { striped: false }, false],
  ])(
    "striped %s: the table, striped as its row says, and no line",
    (_row, variants, on) => {
      mount(variants);
      expect(isStriped()).toBe(on);
      expect(errors()).toEqual([]);
    },
  );
  // THEME-55's order: every earlier group's fault is named first
  it.each<
    [string, Partial<DataTableProps<Item>>, DataTableColumn<Item>, string]
  >([
    [
      "a column class 5",
      {},
      { ...name, class: 5 as unknown as string },
      "SvelteDT: classInvalid: A class setting is not valid.",
    ],
    [
      "a sort naming an unknown column",
      { sort: [{ id: "zzz", direction: "asc" }], onsort: () => {} },
      name,
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
  ])(
    "%s and striped 'yes': the earlier fault is named",
    (_row, props, column, line) => {
      mount({ striped: "yes", ...props }, [column]);
      expect(errors()).toEqual([line]);
    },
  );
  it("a column's align 'left' and striped 'yes': the alignment fault is named", () => {
    mount({ striped: "yes" }, [
      { ...name, align: "left" as unknown as "start" },
    ]);
    expect(errors()).toEqual([
      "SvelteDT: alignInvalid: A column alignment is not valid.",
    ]);
  });
});
