import { render, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

interface Item {
  id: string;
  name: string;
}

// No marker: the opening, closing and focus statements are real-browser ones (site/browser/filter-dialog-focus.spec.ts);
// these rows pin the dialog's handlers in the simulated DOM, where red-check and the mutation step can see them. The
// simulated DOM never opens a popover and has no showPopover or hidePopover, so a row sends the events a browser would.
const columns: DataTableColumn<Item>[] = [
  {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
    filter: { kind: "text" },
  },
  {
    id: "status",
    label: "Status",
    value: ({ row }) => row.name,
    filter: {
      kind: "categorical",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  },
];

function mount(extra: Partial<DataTableProps<Item>> = {}) {
  return render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Alpha" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    onfilter: () => undefined,
    onclearfilter: () => undefined,
    onclearfilters: () => undefined,
    ...extra,
  });
}

type Table = ReturnType<typeof mount>;

const dialogOf = (table: Table, index: number) => {
  const dialog =
    table.container.querySelectorAll<HTMLElement>("[popover]")[index];
  if (!dialog) throw new Error(`no dialog ${index}`);
  return dialog;
};

// What a browser sends just before it shows or hides a popover
async function beforeToggle(table: Table, index: number, to: string) {
  dialogOf(table, index).dispatchEvent(
    Object.assign(new Event("beforetoggle"), { newState: to }),
  );
  await tick();
}

describe("FILT-11, aria-expanded in the simulated DOM", () => {
  it("follows the dialog's beforetoggle", async () => {
    const table = mount();
    const button = within(table.container).getByRole("button", {
      name: "Filter Name",
    });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await beforeToggle(table, 0, "open");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await beforeToggle(table, 0, "closed");
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });
});
