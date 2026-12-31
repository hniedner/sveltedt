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

it("keeps the find fields and the boxes of the open dialogs when a form around the table is reset", async () => {
  document.body.append(form);
  const many = Array.from({ length: 11 }, (_, i) => `c${i}`);
  render(
    DataTable<Row>,
    {
      props: {
        rows,
        columns: many.map((id) => ({
          id,
          label: `Column ${id}`,
          value: ({ row }: { row: Row }) => row.id,
          ...(id === "c0" && {
            filter: {
              kind: "categorical" as const,
              options: many.map((value) => ({ value, label: value })),
            },
          }),
        })),
        getRowId: ({ row }: { row: Row }) => row.id,
        caption: "Rows",
        regionLabel: "Rows table",
        filters: { c0: { kind: "categorical" as const, selected: ["c10"] } },
        onfilters: vi.fn(),
        columnState: { hidden: ["c1"] },
        oncolumnstate: vi.fn(),
      },
    },
    { baseElement: form },
  );
  const shown = () =>
    [...form.querySelectorAll<HTMLInputElement>('[role="dialog"] input')].map(
      (input) => (input.type === "checkbox" ? input.checked : input.value),
    );
  // The simulated DOM opens no popover: its event does what an opening does here
  for (const dialog of form.querySelectorAll('[role="dialog"]'))
    dialog.dispatchEvent(
      Object.assign(new Event("beforetoggle"), { newState: "open" }),
    );
  await tick();
  for (const find of form.querySelectorAll<HTMLInputElement>(
    '[role="dialog"] input[type="search"]',
  )) {
    find.value = "c1";
    find.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await tick();
  // "Columns": c1 hidden, c10 shown; the filter: c1 not selected, c10 selected
  const before = ["c1", false, true, "c1", false, true];
  expect(shown()).toEqual(before);
  form.reset();
  await tick();
  expect(shown()).toEqual(before);
});
