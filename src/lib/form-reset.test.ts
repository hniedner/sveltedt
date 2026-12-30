import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import type { DataTableProps } from "./types.ts";

// A form's `reset` puts its controls back to their defaults and tells the table nothing, so the defaults are what the
// table shows: else a row stayed selected under an empty box, and a search applied under an empty field
interface Row {
  id: string;
}
const rows: Row[] = [{ id: "a" }, { id: "b" }];
const form = document.createElement("form");
afterEach(() => form.remove());

function mount(selected: readonly string[], search: string) {
  document.body.append(form);
  const props: DataTableProps<Row> = {
    rows,
    columns: [{ id: "id", label: "Id", value: ({ row }) => row.id }],
    getRowId: ({ row }) => row.id,
    caption: "Rows",
    regionLabel: "Rows table",
    search,
    onsearch: vi.fn(),
    selection: {
      name: ({ row }) => `Select ${row.id}`,
      isSelected: ({ row }) => selected.includes(row.id),
    },
    onselectrow: vi.fn(),
    onselectpage: vi.fn(),
  };
  return render(DataTable<Row>, { props }, { baseElement: form });
}
const boxes = () =>
  screen.getAllByRole<HTMLInputElement>("checkbox").map((box) => box.checked);
const field = () => screen.getByRole<HTMLInputElement>("searchbox").value;

it("keeps the boxes and the search field at what the table applies when a form around it is reset", async () => {
  const { rerender } = mount(["a"], "one");
  form.reset();
  await tick();
  expect([boxes(), field()]).toEqual([[false, true, false], "one"]);
  await rerender({
    search: "two",
    selection: {
      name: ({ row }: { row: Row }) => `Select ${row.id}`,
      isSelected: () => true,
    },
  });
  form.reset();
  await tick();
  expect([boxes(), field()]).toEqual([[true, true, true], "two"]);
});
