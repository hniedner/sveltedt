import { render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSortEntry,
} from "./types.ts";

// Section 12's examples: Name, Code and Date, in that order, all three sortable, `onsort` passed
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
  ])("hidden %s shows exactly the other columns", (_, props, shown, cells) => {
    mount(props);
    expect(headers()).toEqual(shown);
    expect(cellsOf(0)).toEqual(cells);
    expect(cellsOf(1)).toHaveLength(shown.length);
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
