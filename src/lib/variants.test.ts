import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// THEME-61: the variants `striped` and `hover` (spec/table.md section 18). Their surfaces are the real-browser tests'
// (site/browser/variants.spec.ts); this file reads the classes that carry them and the faults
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
const variantClasses = (): string[] =>
  [...screen.getByRole("table").classList].filter((token) =>
    ["sdt-striped", "sdt-hover"].includes(token),
  );

// @spec("THEME-61")
describe("THEME-61", () => {
  it.each<[string, Record<string, unknown>]>([
    ["striped 'yes'", { striped: "yes" }],
    ["striped 1", { striped: 1 }],
    ["hover 'yes'", { hover: "yes" }],
    ["hover 1", { hover: 1 }],
    ["hover 0", { hover: 0 }],
    ["hover ''", { hover: "" }],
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
  it.each<[string, Record<string, unknown>, string[]]>([
    ["neither given", {}, ["sdt-striped", "sdt-hover"]],
    [
      "each undefined",
      { striped: undefined, hover: undefined },
      ["sdt-striped", "sdt-hover"],
    ],
    ["each null", { striped: null, hover: null }, ["sdt-striped", "sdt-hover"]],
    ["each true", { striped: true, hover: true }, ["sdt-striped", "sdt-hover"]],
    ["striped false", { striped: false }, ["sdt-hover"]],
    ["hover false", { hover: false }, ["sdt-striped"]],
    ["each false", { striped: false, hover: false }, []],
  ])(
    "%s: the table, with the classes its row names, and no line",
    (_row, variants, classes) => {
      mount(variants);
      expect(variantClasses()).toEqual(classes);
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

const hasCellBorders = (): boolean =>
  screen.getByRole("table").classList.contains("sdt-cell-borders");
const isCompact = (): boolean =>
  screen.getByRole("table").classList.contains("sdt-compact");
const DENSITY_LINE = "SvelteDT: densityInvalid: The density is not valid.";

// @spec("THEME-38")
describe("THEME-38", () => {
  it.each<[string, Record<string, unknown>]>([
    ["cellBorders 'yes'", { cellBorders: "yes" }],
    ["cellBorders 1", { cellBorders: 1 }],
    ["cellBorders 0", { cellBorders: 0 }],
    ["cellBorders ''", { cellBorders: "" }],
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
  it.each<[string, Record<string, unknown>]>([
    ["orderColumn 'yes'", { orderColumn: "yes" }],
    ["orderColumn 1", { orderColumn: 1 }],
    ["orderColumn 0", { orderColumn: 0 }],
    ["orderColumn ''", { orderColumn: "" }],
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
    ["not given", {}, false],
    ["undefined", { cellBorders: undefined }, false],
    ["null", { cellBorders: null }, false],
    ["false", { cellBorders: false }, false],
    ["true", { cellBorders: true }, true],
  ])(
    "cellBorders %s: the table, with the cell borders' class as its row says, and no line",
    (_row, variants, on) => {
      mount(variants);
      expect(hasCellBorders()).toBe(on);
      expect(errors()).toEqual([]);
    },
  );
  // THEME-38's order after THEME-55's groups, as THEME-61's for `striped`; one variant fault is one line
  it("a column's align 'left' and cellBorders 'yes': the alignment fault is named", () => {
    mount({ cellBorders: "yes" }, [
      { ...name, align: "left" as unknown as "start" },
    ]);
    expect(errors()).toEqual([
      "SvelteDT: alignInvalid: A column alignment is not valid.",
    ]);
  });
  it("striped 'yes' and cellBorders 'yes': one variantInvalid line", () => {
    mount({ striped: "yes", cellBorders: "yes" });
    expect(errors()).toEqual([VARIANT_LINE]);
  });
  it.each<[string, Record<string, unknown>]>([
    ["density 'dense'", { density: "dense" }],
    ["density 5", { density: 5 }],
    ["density ''", { density: "" }],
    ["density true", { density: true }],
  ])(
    "%s: only the fixed alert, no table, the densityInvalid line",
    (_row, variants) => {
      const { container } = mount(variants);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([DENSITY_LINE]);
    },
  );
  it.each<[string, Record<string, unknown>, boolean]>([
    ["not given", {}, false],
    ["undefined", { density: undefined }, false],
    ["null", { density: null }, false],
    ["'normal'", { density: "normal" }, false],
    ["'compact'", { density: "compact" }, true],
  ])(
    "density %s: the table, compact as its row says, and no line",
    (_row, variants, compact) => {
      mount(variants);
      expect(isCompact()).toBe(compact);
      expect(errors()).toEqual([]);
    },
  );
  // A guard: passes before the prop exists, and keeps null as not given once it does
  it("orderColumn null with the other variants null: the table, no alert, no line", () => {
    mount({ orderColumn: null, cellBorders: null, density: null });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(errors()).toEqual([]);
  });
  it("density null and cellBorders null: no alert, the normal density and no cell borders", () => {
    mount({ density: null, cellBorders: null });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(isCompact()).toBe(false);
    expect(hasCellBorders()).toBe(false);
  });
  // THEME-61's fault, of striped and hover, comes before THEME-38's; THEME-38's density row before its variants row
  it.each<[string, Record<string, unknown>]>([
    ["striped 'yes'", { striped: "yes" }],
    ["hover 1", { hover: 1 }],
  ])("%s and density 'dense': the variant fault is named", (_row, variant) => {
    mount({ density: "dense", ...variant });
    expect(errors()).toEqual([VARIANT_LINE]);
  });
  it("density 'dense' and cellBorders 'yes': the density fault is named", () => {
    mount({ density: "dense", cellBorders: "yes" });
    expect(errors()).toEqual([DENSITY_LINE]);
  });
  it("a column's align 'left' and density 'dense': the alignment fault is named", () => {
    mount({ density: "dense" }, [
      { ...name, align: "left" as unknown as "start" },
    ]);
    expect(errors()).toEqual([
      "SvelteDT: alignInvalid: A column alignment is not valid.",
    ]);
  });
});

// @spec("THEME-25")
describe("THEME-25", () => {
  // The class the browser rows of THEME-25 paint, for a fourth sorted column, which the full page cannot reach (it has
  // three sortable columns): the third and every later place in the order is rank 3; false paints none. In both kinds
  // of body cell: td, and th scope row (THEME-67), whose class lists the markup writes apart
  const ranked = [
    "sdt-sorted-1",
    "sdt-sorted-2",
    "sdt-sorted-3",
    "sdt-sorted-3",
    undefined,
  ];
  const none = [undefined, undefined, undefined, undefined, undefined];
  it.each<[unknown, boolean, (string | undefined)[]]>([
    [true, false, ranked],
    [false, false, none],
    [true, true, ranked],
    [false, true, none],
  ])(
    "orderColumn %s, rowHeader %s, sorted by c1 to c4 of five columns: each body cell's rank class",
    (orderColumn, rowHeader, ranks) => {
      const columns = ["c1", "c2", "c3", "c4", "c5"].map(
        (id): DataTableColumn<Item> => ({
          ...name,
          id,
          label: id,
          sortable: ["asc", "desc"],
          rowHeader,
        }),
      );
      mount(
        {
          orderColumn,
          onsort: () => {},
          sort: ["c1", "c2", "c3", "c4"].map((id) => ({
            id,
            direction: "asc",
          })),
        },
        columns,
      );
      const cells = [...screen.getAllByRole("row")[1].children];
      expect(
        cells.map((cell) =>
          [...cell.classList].find((token) => token.startsWith("sdt-sorted")),
        ),
      ).toEqual(ranks);
      expect(errors()).toEqual([]);
    },
  );
});
