import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { expect, it, onTestFinished, vi } from "vitest";
import { DataTable } from "./index.js";
import EditableTable from "../../test/EditableTable.svelte";
import { useConsoleErrors } from "../../test/console-spy.ts";

useConsoleErrors({ faultsOnly: true });

interface Row {
  id: string;
}

// jsdom has no observer, whose first report sets the offsets; its widths are 0
function stubObserver(): void {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly report: () => void;
      constructor(report: () => void) {
        this.report = report;
      }
      observe = () => queueMicrotask(this.report);
      unobserve = () => {};
      disconnect = () => {};
    },
  );
  onTestFinished(() => void vi.unstubAllGlobals());
}
const offsets = () =>
  [...document.querySelectorAll<HTMLElement>(".sdt-sticky")].map((cell) =>
    cell.style.getPropertyValue("inset-inline-start"),
  );

// A refused property takes the table off the page and a valid one draws it anew, header cells included
it.each([
  ["at first valid", "id"],
  ["at first refused", "none"],
])(
  "the sticky cells get their offset each time a refused sort is put right, %s",
  async (_name, start) => {
    stubObserver();
    const rows = [{ id: "a" }, { id: "b" }];
    const sortedBy = (id: string) => ({
      sort: [{ id, direction: "asc" }] as const,
    });
    const { rerender } = render(DataTable<Row>, {
      rows,
      columns: ["id", "other"].map((id, index) => ({
        id,
        label: id,
        value: ({ row }: { row: Row }) => row.id,
        sortable: ["asc", "desc"] as const,
        sticky: index === 0,
      })),
      getRowId: ({ row }: { row: Row }) => row.id,
      caption: "Rows",
      regionLabel: "Rows",
      status: "ready",
      onsort: () => {},
      ...sortedBy(start),
    });
    const placed = ["0px", "0px", "0px"];
    if (start === "id")
      await vi.waitFor(() => expect(offsets()).toEqual(placed));
    for (const id of ["other", "id", "other"]) {
      await rerender(sortedBy("none"));
      await tick();
      expect(offsets()).toEqual([]);
      await rerender(sortedBy(id));
      await vi.waitFor(() => expect(offsets()).toEqual(placed));
    }
  },
);

// The page's own $state columns: either change draws the column's cells anew
it.each([
  ["cell", "Edit a"],
  ["rowHeader", "a"],
] as const)(
  "the sticky cells keep their offset as a column gets a %s in place",
  async (what, text) => {
    stubObserver();
    const { component } = render(EditableTable, {
      rows: [{ id: "a", name: "a" }],
      own: true,
    });
    const placed = ["0px", "0px"];
    await vi.waitFor(() => expect(offsets()).toEqual(placed));
    // The host's export (cast: the types know no component instance)
    (component as unknown as { change(what: string): void }).change(what);
    await tick();
    expect(document.querySelector("tbody .sdt-sticky")?.textContent).toBe(text);
    await vi.waitFor(() => expect(offsets()).toEqual(placed));
  },
);
