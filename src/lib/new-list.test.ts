import { tick } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import { render, screen } from "@testing-library/svelte";
import { expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import EditableTable from "../../test/EditableTable.svelte";
import { flag } from "../../test/flag.svelte.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn } from "./types.ts";

// A new list that holds the rows drawn before, the same objects, as a search gives that every row matches: what the
// table does again for those rows, and what it does not
interface Item {
  id: string;
  name: string;
}
const make = (count: number): Item[] =>
  Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `n-${i}` }));
const table = (rows: Item[], columns: DataTableColumn<Item>[]) => ({
  rows,
  columns,
  getRowId: ({ row }: { row: Item }) => row.id,
  caption: "Items",
  regionLabel: "Items table",
});
const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};

it("a text cell holds its text and no other node", () => {
  render(DataTable<Item>, table(make(1), [name]));
  const cell = screen.getByRole("cell", { name: "n-0" });
  expect([...cell.childNodes].map((node) => node.nodeType)).toEqual([
    Node.TEXT_NODE,
  ]);
});

// Not under `experimental.async`, where Svelte 5.61.1 runs the blocks of kept rows again all the same
it.skipIf(process.env["SVELTEDT_ASYNC"] === "1")(
  "does not go through the cells of the rows it keeps: 40 kept rows read a column's id as often as 20",
  async () => {
    // How often the table reads the column's id as a new list with the same rows comes
    const reads = async (count: number): Promise<number> => {
      const id = vi.fn(() => "name");
      const column = Object.defineProperty({ ...name }, "id", {
        get: id,
        enumerable: true,
      });
      const rows = make(count);
      // The rows are state of their own, as in an application: Testing Library's `rerender` changes every prop
      const held = new SvelteMap([["rows", rows]]);
      const props = Object.defineProperty(table(rows, [column]), "rows", {
        get: () => held.get("rows"),
        enumerable: true,
      });
      const { unmount } = render(DataTable<Item>, props);
      expect(screen.getAllByRole("cell")).toHaveLength(count);
      id.mockClear();
      held.set("rows", [...rows]);
      await tick();
      const { length } = id.mock.calls;
      unmount();
      expect(length).toBeGreaterThan(0);
      return length;
    };
    expect(await reads(40)).toBe(await reads(20));
  },
);

// A page may give a column its `cell` for inline editing only. The cell must stay: its sticky offset is set on the element
it("a column that gets a cell snippet, and loses it, keeps its cell's element", async () => {
  flag.on = false;
  render(EditableTable, { rows: make(1) });
  const cell = screen.getByRole("cell", { name: "n-0" });
  flag.on = true;
  await tick();
  expect(screen.getByRole("cell", { name: "Edit n-0" })).toBe(cell);
  flag.on = false;
  await tick();
  expect(screen.getByRole("cell", { name: "n-0" })).toBe(cell);
});

it("reports the id getRowId now gives for a row it keeps", async () => {
  const rows = make(2);
  let asText = false;
  const onexpand = vi.fn();
  const props = {
    ...table(rows, [name]),
    getRowId: ({ row }: { row: Item }) => {
      const id = Number(row.id.slice(1));
      return asText ? String(id) : id;
    },
    detailName: ({ row }: { row: Item }) => `Details of ${row.name}`,
    expanded: [],
    onexpand,
  };
  const { rerender } = render(DetailTable<Item>, props);
  asText = true;
  await rerender({ rows: [...rows] });
  screen.getByRole("button", { name: "Details of n-1" }).click();
  expect(onexpand).toHaveBeenCalledWith(["1"]);
});

// `isSelected` and `name` are promised to be called again for new rows given (types.ts), so an application whose set is
// not reactive shows a change of it with a new list
it("asks isSelected and name again for a row it keeps", async () => {
  const rows = make(2);
  const selected = new Set<string>();
  const props = {
    ...table(rows, [name]),
    selection: {
      isSelected: ({ row }: { row: Item }) => selected.has(row.id),
      name: ({ row }: { row: Item }) =>
        `${selected.has(row.id) ? "Clear" : "Select"} ${row.name}`,
    },
    onselectrow: vi.fn(),
    onselectpage: vi.fn(),
  };
  const { rerender } = render(DataTable<Item>, props);
  const checked = (box: string): boolean =>
    screen.getByRole<HTMLInputElement>("checkbox", { name: box }).checked;
  expect(checked("Select n-1")).toBe(false);
  selected.add("r1");
  await rerender({ rows: [...rows] });
  expect(checked("Clear n-1")).toBe(true);
});

// As a list that comes in pieces does (docs/guides/local-rows.md)
it("keeps the ticked row, its element and its place as rows join at the end", async () => {
  const rows = make(2);
  const props = {
    ...table(rows, [name]),
    selection: {
      isSelected: ({ row }: { row: Item }) => row.id === "r1",
      name: ({ row }: { row: Item }) => `Select ${row.name}`,
    },
    onselectrow: vi.fn(),
    onselectpage: vi.fn(),
  };
  const { rerender } = render(DataTable<Item>, props);
  const boxes = () => screen.getAllByRole<HTMLInputElement>("checkbox");
  const [, first, ticked] = boxes();
  await rerender({ rows: make(4) });
  expect(boxes()[1]).toBe(first);
  expect(boxes()[2]).toBe(ticked);
  expect(boxes().map(({ checked }) => checked)).toEqual([
    false,
    false,
    true,
    false,
    false,
  ]);
});
