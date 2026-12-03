import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import Pagination from "./Pagination.svelte";
import type { DataTableColumn } from "./types.ts";

interface Item {
  id: string;
  name: string;
}

// Name sortable at order [] and a pager at offset 20, limit 10, total 95; one recorder for every callback, so a call
// of either component on the other's button would show too
function mount() {
  const emits = vi.fn<(...args: unknown[]) => void>();
  const name: DataTableColumn<Item> = {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
    sortable: ["asc", "desc"],
  };
  render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Beta" }],
    columns: [name],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Items",
    regionLabel: "Items table",
    sort: [],
    onsort: (next) => emits("onsort", next),
  });
  render(Pagination, {
    offset: 20,
    limit: 10,
    total: 95,
    label: "Items pages",
    onpage: (offset) => emits("onpage", offset),
    onsize: (size) => emits("onsize", size),
  });
  return emits;
}

// @spec("A11Y-18")
describe("A11Y-18, a press released off the button emits nothing", () => {
  it.each([
    ["Name", ["onsort", [{ id: "name", direction: "asc" }]]],
    ["Next page", ["onpage", 30]],
    ["Page 5", ["onpage", 40]],
  ])(
    "%s: pointer down on it and up elsewhere emits nothing; a full press then emits",
    async (label, emit) => {
      const emits = mount();
      const button = screen.getByRole("button", { name: label });
      const elsewhere = document.body;
      // The events a browser sends for a press that slides off the button: no click, as down and up differ in target
      await fireEvent.pointerDown(button, { button: 0, buttons: 1 });
      await fireEvent.mouseDown(button, { button: 0, buttons: 1 });
      await fireEvent.pointerMove(button, { buttons: 1 });
      await fireEvent.pointerOut(button, {
        buttons: 1,
        relatedTarget: elsewhere,
      });
      await fireEvent.pointerLeave(button, { buttons: 1 });
      await fireEvent.mouseOut(button, {
        buttons: 1,
        relatedTarget: elsewhere,
      });
      await fireEvent.mouseLeave(button, { buttons: 1 });
      await fireEvent.pointerMove(elsewhere, { buttons: 1 });
      await fireEvent.pointerUp(elsewhere, { button: 0 });
      await fireEvent.mouseUp(elsewhere, { button: 0 });
      expect(emits).not.toHaveBeenCalled();
      await fireEvent.click(button, { button: 0, detail: 1 });
      expect(emits.mock.calls).toEqual([emit]);
    },
  );
});
