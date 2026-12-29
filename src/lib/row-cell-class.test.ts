import { fireEvent, render, screen } from "@testing-library/svelte";
import { SvelteSet } from "svelte/reactivity";
import { flushSync, tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { flag } from "../../test/flag.svelte.ts";
import HookHost from "../../test/HookHost.svelte";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// The function class hooks: r1 and r2, and the columns Name and Code
interface Item {
  id: string;
  name: string;
  code: string;
}
const r1: Item = { id: "r1", name: "Beta", code: "B-2" };
const r2: Item = { id: "r2", name: "alpha", code: "A-1" };
const rows: Item[] = [r1, r2];
const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};
const code: DataTableColumn<Item> = {
  id: "code",
  label: "Code",
  value: ({ row }) => row.code,
};

// The hooks are passed as unknown values, as a plain JavaScript caller may pass anything (cast: no type is asserted)
type Hooks = { rowClass?: unknown; cellClass?: unknown };
const mount = (
  hooks: Hooks,
  props: Partial<DataTableProps<Item>> = {},
  columns: DataTableColumn<Item>[] = [name, code],
) =>
  render(DataTable<Item>, {
    rows,
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...props,
    ...(hooks as Partial<DataTableProps<Item>>),
  });

// The data rows' class token lists, sorted (THEME-24 states no order), and a column's data cells' token lists in their
// order (THEME-28 states one), read from the page by role
const trs = (): string[][] =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((tr) => [...tr.classList].sort());
const cells = (label: string): string[][] => {
  const index = screen
    .getAllByRole("columnheader")
    .findIndex((th) => th.textContent?.trim() === label);
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((tr) => [...(tr.querySelectorAll("td")[index]?.classList ?? [])]);
};

const errors = useConsoleErrors({ faultsOnly: true });

// @spec("THEME-24")
describe("THEME-24", () => {
  it.each<[string, (context: { row: Item }) => string | undefined | null]>([
    ["''", ({ row }) => (row.name === "Beta" ? "hot" : "")],
    ["undefined", ({ row }) => (row.name === "Beta" ? "hot" : undefined)],
    ["null", ({ row }) => (row.name === "Beta" ? "hot" : null)],
  ])(
    "a result of %s for r2: r1's tr holds hot and sdt-row, r2's sdt-row only, no alert",
    (_row, rowClass) => {
      mount({ rowClass });
      expect(trs()).toEqual([["hot", "sdt-row"], ["sdt-row"]]);
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
  it("'x  y' lands as x and y on both rows, beside sdt-row", () => {
    mount({ rowClass: () => "x  y" });
    expect(trs()).toEqual([
      ["sdt-row", "x", "y"],
      ["sdt-row", "x", "y"],
    ]);
  });
  it("is called for each data row, each call with one object holding the row", () => {
    const rowClass = vi.fn<(context: { row: Item }) => string>(() => "");
    mount({ rowClass });
    const calls = rowClass.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call).toHaveLength(1);
    expect(new Set(calls.map(([{ row }]) => row.id))).toEqual(
      new Set(["r1", "r2"]),
    );
  });
  it("is not called with status ready and no rows", () => {
    const rowClass = vi.fn(() => "");
    mount({ rowClass }, { rows: [], status: "ready" });
    expect(rowClass).not.toHaveBeenCalled();
  });
  // Rows given, as a page keeps its last rows while it loads again: no data row is shown, so none is marked
  it.each(["loading", "failed", "stopped"] as const)(
    "is not called with status %s, which shows no data row",
    (status) => {
      const rowClass = vi.fn(() => "");
      mount({ rowClass }, { status });
      expect(screen.queryByText("Beta")).toBeNull();
      expect(rowClass).not.toHaveBeenCalled();
    },
  );
  it.each([undefined, null])("%s counts as not given", (rowClass) => {
    mount({ rowClass });
    expect(trs()).toEqual([["sdt-row"], ["sdt-row"]]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// @spec("THEME-28")
describe("THEME-28", () => {
  const low =
    (empty: string | undefined) =>
    ({ row, column }: { row: Item; column: DataTableColumn<Item> }) =>
      column.id === "code" && row.code.startsWith("A") ? "low" : empty;
  const numCode = { ...code, class: "num" };

  it.each<[string, string | undefined]>([
    ["''", ""],
    ["undefined", undefined],
  ])(
    "result %s elsewhere: r2's Code cell holds num before low, the other cells no low, no alert",
    (_row, empty) => {
      mount({ cellClass: low(empty) }, {}, [name, numCode]);
      expect(cells("Code")).toEqual([
        ["sdt-cell", "num"],
        ["sdt-cell", "num", "low"],
      ]);
      expect(cells("Name")).toEqual([["sdt-cell"], ["sdt-cell"]]);
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
  it("is called with one object holding one of the 4 pairs, each pair at least once", () => {
    const cellClass = vi.fn<
      (context: { row: Item; column: DataTableColumn<Item> }) => string
    >(() => "");
    mount({ cellClass }, {}, [name, numCode]);
    const calls = cellClass.mock.calls;
    for (const call of calls) expect(call).toHaveLength(1);
    const pairs = calls.map(([{ row, column }]) => `${row.id}/${column.id}`);
    expect(new Set(pairs)).toEqual(
      new Set(["r1/name", "r1/code", "r2/name", "r2/code"]),
    );
  });
  it("sees the column definition given, the same object", () => {
    const seen: DataTableColumn<Item>[] = [];
    mount(
      {
        cellClass: ({ column }: { column: DataTableColumn<Item> }) => {
          seen.push(column);
          return "";
        },
      },
      {},
      [name, numCode],
    );
    expect(seen.length).toBeGreaterThan(0);
    for (const column of seen) expect([name, numCode]).toContain(column);
  });
  it.each([undefined, null])("%s counts as not given", (cellClass) => {
    mount({ cellClass });
    expect(cells("Code")).toEqual([["sdt-cell"], ["sdt-cell"]]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// The host whose reactive state the hooks read, with its setters typed (cast: the component instance's exports)
const host = (hook: string) => {
  const { component } = render(HookHost, { initialRows: rows, hook });
  return component as unknown as {
    setHot(id: string): void;
    setRows(next: Item[]): void;
  };
};
const hotClass = (list: string[][]): boolean[] =>
  list.map((tokens) => tokens.includes("hot"));

// @spec("THEME-29")
describe("THEME-29", () => {
  it("rowClass reading hot: hot becoming r2 moves hot from r1's tr to r2's", () => {
    const component = host("rowHot");
    expect(hotClass(trs())).toEqual([true, false]);
    component.setHot("r2");
    flushSync();
    expect(hotClass(trs())).toEqual([false, true]);
  });
  it("cellClass reading hot: hot becoming r2 moves hot from r1's Code cell to r2's", () => {
    const component = host("cellHot");
    expect(hotClass(cells("Code"))).toEqual([true, false]);
    component.setHot("r2");
    flushSync();
    expect(hotClass(cells("Code"))).toEqual([false, true]);
    expect(hotClass(cells("Name"))).toEqual([false, false]);
  });
  it("rowClass: r2 replaced by a new object, r1 the same: r1's tr keeps hot, r2's gains new", () => {
    const component = host("rowNew");
    expect(trs()).toEqual([["hot", "sdt-row"], ["sdt-row"]]);
    component.setRows([r1, { id: "r2", name: "gamma", code: "A-1" }]);
    flushSync();
    expect(trs()).toEqual([
      ["hot", "sdt-row"],
      ["new", "sdt-row"],
    ]);
  });
  it("cellClass: r2 replaced by a new object: r1's Name cell holds no new, r2's gains it", () => {
    const component = host("cellNew");
    expect(cells("Name")).toEqual([["sdt-cell"], ["sdt-cell"]]);
    component.setRows([r1, { id: "r2", name: "gamma", code: "A-1" }]);
    flushSync();
    expect(cells("Name")).toEqual([["sdt-cell"], ["sdt-cell", "new"]]);
  });
});

const FIXED = "This table cannot be shown.";
const CLASS_INVALID = "SvelteDT: classInvalid: A class setting is not valid.";
// A thrown error's message, which must reach neither the alert nor the console
const BOOM = "boom-7f3a-secret";
const forR1 =
  (bad: () => string) =>
  ({ row }: { row: Item }) =>
    row.id === "r1" ? bad() : "";
// Beyond the spec's rows: a result that is bad for r2 alone, or for one column alone, is found too
const forR2 =
  (bad: () => string) =>
  ({ row }: { row: Item }) =>
    row.id === "r2" ? bad() : "";
const throws = (): string => {
  throw new Error(BOOM);
};

// A cellClass that throws for one column's cells
const throwsFor =
  (id: string) =>
  ({ column }: { column: DataTableColumn<Item> }): string => {
    if (column.id === id) throw new Error(BOOM);
    return "";
  };

// THEME-28: the hooks are called for the cells and rows the table draws; a change that only the selection reads (a
// press on a row's box) calls neither again, for the check of THEME-56 or for the markup
// @spec("THEME-28")
describe("THEME-28, the hooks on a press of a row's box", () => {
  it("calls neither cellClass nor rowClass, nor getRowId for every row", async () => {
    const selected = new SvelteSet<string>();
    const rowClass = vi.fn(() => "");
    const cellClass = vi.fn(() => "");
    const getRowId = vi.fn(({ row }: { row: Item }) => row.id);
    mount(
      { rowClass, cellClass },
      {
        getRowId,
        selection: {
          isSelected: ({ row }) => selected.has(row.id),
          name: ({ row }) => `Select ${row.name}`,
        },
        onselectrow: ({ rowId, selected: next }) => {
          if (next) selected.add(String(rowId));
          else selected.delete(String(rowId));
        },
        onselectpage: vi.fn(),
      },
    );
    rowClass.mockClear();
    cellClass.mockClear();
    getRowId.mockClear();
    await fireEvent.click(
      screen.getByRole("checkbox", { name: "Select Beta" }),
    );
    await tick();
    expect(selected.has("r1")).toBe(true);
    expect(cellClass).not.toHaveBeenCalled();
    expect(rowClass).not.toHaveBeenCalled();
    // Not for every row: at most the pressed row's id is read
    expect(getRowId.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

// Each hook has a check of its own, so state read by one hook alone calls the other for no row and no cell (#1804)
describe("the hooks on a change of state that only one of them reads", () => {
  const marked = (id: string) => (flag.on === (id === "r1") ? "hot" : "");
  it.each<[string, "rowClass" | "cellClass", "rowClass" | "cellClass"]>([
    ["rowClass reads it: cellClass is not called", "rowClass", "cellClass"],
    ["cellClass reads it: rowClass is not called", "cellClass", "rowClass"],
  ])("%s", (_row, reads, other) => {
    flag.on = true;
    const reading = vi.fn(({ row }: { row: Item }) => marked(row.id));
    const still = vi.fn(() => "");
    mount({ [reads]: reading, [other]: still });
    const shown = () => hotClass(reads === "rowClass" ? trs() : cells("Code"));
    expect(shown()).toEqual([true, false]);
    expect(still).toHaveBeenCalled();
    still.mockClear();
    flag.on = false;
    flushSync();
    expect(shown()).toEqual([false, true]);
    expect(still).not.toHaveBeenCalled();
  });
  // A `value` may format a number or a date, and a hover may change what `cellClass` reads: no text is made again
  it.each([true, false])(
    "cellClass reads it: no column's value is called (row header: %s)",
    (rowHeader) => {
      flag.on = true;
      const value = vi.fn(({ row }: { row: Item }) => row.code);
      const cellClass = ({ row }: { row: Item }) => marked(row.id);
      mount({ cellClass }, {}, [name, { ...code, rowHeader, value }]);
      const code1 = screen.getByText("B-2");
      expect(code1.classList.contains("hot")).toBe(true);
      value.mockClear();
      flag.on = false;
      flushSync();
      expect(code1.classList.contains("hot")).toBe(false);
      expect(value).not.toHaveBeenCalled();
    },
  );
});

// @spec("THEME-56")
describe("THEME-56", () => {
  it.each<[string, Hooks]>([
    ["rowClass 'hot' (not a function)", { rowClass: "hot" }],
    ["cellClass 'hot' (not a function)", { cellClass: "hot" }],
    ["rowClass throwing for r1", { rowClass: forR1(throws) }],
    ["cellClass throwing for r1", { cellClass: forR1(throws) }],
    ["rowClass throwing for r2", { rowClass: forR2(throws) }],
    [
      "cellClass throwing for Code only",
      {
        cellClass: ({ column }: { column: DataTableColumn<Item> }) =>
          column.id === "code" ? throws() : "",
      },
    ],
    ["rowClass '' (given, not a function)", { rowClass: "" }],
  ])(
    "%s: only the fixed alert, no table, the classInvalid line, and no given value in either",
    (_row, hooks) => {
      const { container } = mount(hooks);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      // Every call and every argument: one line, so no given value and no thrown error is written
      expect(vi.mocked(console.error).mock.calls).toEqual([[CLASS_INVALID]]);
    },
  );
  it("with a column align 'left' as well, the line names classInvalid", () => {
    mount({ rowClass: "hot" }, {}, [
      { ...name, align: "left" as unknown as "start" },
      code,
    ]);
    expect(errors()).toEqual([CLASS_INVALID]);
  });
  // The hook is called for the cells the table draws: a hidden column's are not drawn, so its results are not read
  it("cellClass throwing for a hidden column only: no alert, the table drawn, the hook never called for it", () => {
    const cellClass = vi.fn(({ column }: { column: DataTableColumn<Item> }) => {
      if (column.id === "code") throw new Error(BOOM);
      return "";
    });
    const { container } = mount(
      { cellClass },
      { columnState: { hidden: ["code"] }, oncolumnstate: vi.fn() },
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelector("table")).not.toBeNull();
    expect(
      cellClass.mock.calls.filter(([{ column }]) => column.id === "code"),
    ).toEqual([]);
  });
  // Where Code is drawn, its throwing cellClass is the fault: a state that hides every column hides none (COL-25), an
  // id that names no column hides nothing, and a hidden Code shown again is checked before its cells are drawn
  it.each([
    ["every column hidden", ["name", "code"]],
    ["an id that names no column hidden", ["nope"]],
  ])(
    "cellClass throwing for Code, %s: the fixed alert, no table",
    (_row, hidden) => {
      const { container } = mount(
        { cellClass: throwsFor("code") },
        { columnState: { hidden }, oncolumnstate: vi.fn() },
      );
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
    },
  );
  it("cellClass throwing for a hidden Code shown again: the fixed alert, no table", async () => {
    const props = (hidden: string[]) => ({
      rows,
      columns: [name, code],
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      cellClass: throwsFor("code"),
      columnState: { hidden },
      oncolumnstate: vi.fn(),
    });
    const { container, rerender } = render(DataTable<Item>, props(["code"]));
    expect(container.querySelector("table")).not.toBeNull();
    await rerender(props([]));
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
    expect(container.querySelector("table")).toBeNull();
  });
  it("a hook that is not a function is a fault in every status, loading too, where no hook is called", () => {
    mount({ cellClass: "hot" }, { status: "loading" });
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
    expect(errors()).toEqual([CLASS_INVALID]);
  });
});

// Beyond THEME-56's rows: a hook that starts throwing after a change of the state it reads is the same fault, shown
// by the alert, with no uncaught error
describe("a hook that starts throwing after a state change", () => {
  it("shows the fixed alert in place of the table and logs classInvalid", () => {
    const component = host("rowThrowsLater");
    expect(screen.queryByRole("alert")).toBeNull();
    component.setHot("r2");
    flushSync();
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
    expect(screen.queryByRole("table")).toBeNull();
    // Every call and every argument: one line, so neither the thrown error nor its text is written
    expect(vi.mocked(console.error).mock.calls).toEqual([[CLASS_INVALID]]);
  });
});
