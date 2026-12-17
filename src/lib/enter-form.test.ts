import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import DataTable from "./DataTable.svelte";
import PageSize from "./PageSize.svelte";
import type { DataTableColumn } from "./types.ts";

// No marker: SEL-18 and PAGE-44 are real-browser statements (site/browser/select.spec.ts), where an engine submits the
// form; these rows pin in the simulated DOM, where unit tests, the coverage gate and the mutation run can see them,
// which keys of the three controls are held back from a form: Enter, but not an Enter that ends a composition (FILT-66)
// and not Space, which presses a box.
interface Item {
  id: string;
}
const columns: DataTableColumn<Item>[] = [
  { id: "id", label: "Id", value: ({ row }) => row.id },
];

// Whether the press kept its default: the form's own submit is the default of an Enter
function kept(target: Element, init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return !event.defaultPrevented;
}

const controls: [string, () => HTMLElement][] = [
  [
    "the header box",
    () => {
      render(DataTable<Item>, {
        rows: [{ id: "r1" }],
        columns,
        getRowId: ({ row }: { row: Item }) => row.id,
        caption: "Items",
        regionLabel: "Items table",
        selection: {
          isSelected: () => false,
          name: ({ row }: { row: Item }) => `Select ${row.id}`,
        },
        onselectrow: () => undefined,
        onselectpage: () => undefined,
      });
      return screen.getByRole("checkbox", {
        name: "Select all rows on this page",
      });
    },
  ],
  [
    "a row's box",
    () => {
      render(DataTable<Item>, {
        rows: [{ id: "r1" }],
        columns,
        getRowId: ({ row }: { row: Item }) => row.id,
        caption: "Items",
        regionLabel: "Items table",
        selection: {
          isSelected: () => false,
          name: ({ row }: { row: Item }) => `Select ${row.id}`,
        },
        onselectrow: () => undefined,
        onselectpage: () => undefined,
      });
      return screen.getByRole("checkbox", { name: "Select r1" });
    },
  ],
  [
    "the page-size select",
    () => {
      render(PageSize, { limit: 10, sizes: [10, 25], onsize: () => undefined });
      return screen.getByRole("combobox");
    },
  ],
];

describe("SEL-18 and PAGE-44, the keys held back from a form in the simulated DOM", () => {
  for (const [name, mount] of controls)
    describe(name, () => {
      it("holds back Enter", () => {
        expect(kept(mount(), { key: "Enter" })).toBe(false);
      });
      it("leaves an Enter that ends a composition to the input method", () => {
        const target = mount();
        expect(kept(target, { key: "Enter", isComposing: true })).toBe(true);
        expect(kept(target, { key: "Enter", keyCode: 229 })).toBe(true);
      });
      it("leaves Space alone", () => {
        expect(kept(mount(), { key: " " })).toBe(true);
      });
    });
});
