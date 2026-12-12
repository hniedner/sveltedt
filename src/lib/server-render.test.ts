// @vitest-environment node
import { render } from "svelte/server";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import PageSize from "./PageSize.svelte";
import Pagination from "./Pagination.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

interface Item {
  id: string;
}

const errors = useConsoleErrors();

// @spec("RND-17")
describe("RND-17", () => {
  it("writes no console line when the table with invalid input is rendered on the server", () => {
    const { body } = render(DataTable<Item>, {
      props: {
        rows: [],
        columns: [],
        getRowId: ({ row }: { row: Item }): string => row.id,
        caption: "Orders",
        regionLabel: "Orders table",
      },
    });
    expect(body).toContain("This table cannot be shown.");
    expect(errors()).toEqual([]);
  });
});

// @spec("PAGE-41")
describe("PAGE-41", () => {
  it("writes no console line when the pager with invalid input is rendered on the server", () => {
    const { body } = render(Pagination, {
      props: {
        offset: 0,
        limit: 10,
        total: -1,
        label: "Pages of orders",
        onpage: () => {},
      },
    });
    expect(body).toContain("Page navigation cannot be shown.");
    expect(errors()).toEqual([]);
  });

  it("writes no console line when PageSize with invalid input is rendered on the server", () => {
    const { body } = render(PageSize, {
      props: { limit: 0, sizes: [10, 25], onsize: () => {} },
    });
    expect(body).toContain("Rows per page cannot be shown.");
    expect(errors()).toEqual([]);
  });
});

// No marker: STATE-15 is a real-browser statement (site/browser/slow-load.spec.ts); this row pins in the server render
// the class that keeps the status line's room, which a table that loads must have from its first byte
describe("STATE-15, the status line's class in the server render", () => {
  const html = (props: Partial<DataTableProps<Item>>): string =>
    render(DataTable<Item>, {
      props: {
        rows: [],
        columns: [
          { id: "id", label: "Id", value: ({ row }) => row.id },
        ] satisfies DataTableColumn<Item>[],
        getRowId: ({ row }: { row: Item }): string => row.id,
        caption: "Orders",
        regionLabel: "Orders table",
        ...props,
      },
    }).body;

  it("holds the class in the server render of a loading table and not of a table that never loads", () => {
    expect(html({ status: "loading" })).toContain('class="sdt-status"');
    expect(html({ status: "ready", busy: true })).toContain(
      'class="sdt-status"',
    );
    expect(html({ status: "ready" })).not.toContain("sdt-status");
    expect(errors()).toEqual([]);
  });
});

// No marker: the search field is a component-layer statement (FILT-40, FILT-44); this row pins in the server render
// that the field is there from the first byte and shows the applied search, since the server never runs an effect
// (PRD-B2, record 004)
describe("The search field in the server render", () => {
  it("shows the field with the applied search and writes no console line", () => {
    const { body } = render(DataTable<Item>, {
      props: {
        rows: [],
        columns: [
          { id: "id", label: "Id", value: ({ row }) => row.id },
        ] satisfies DataTableColumn<Item>[],
        getRowId: ({ row }: { row: Item }): string => row.id,
        caption: "Orders",
        regionLabel: "Orders table",
        onsearch: () => undefined,
        search: "beta",
      },
    });
    expect(body).toContain('type="search"');
    expect(body).toContain('value="beta"');
    expect(errors()).toEqual([]);
  });
});

// No marker: the column statements are real-browser ones; this row pins the server markup of a resizable table with the
// chooser, where THEME-07's static ban cannot see every form: no `style` attribute (the widths come through the CSSOM
// once hydrated), the button "Columns" and one separator per column
describe("The column controls in the server render", () => {
  it("holds Columns and a separator per column, no style attribute, and writes no console line", () => {
    const { body } = render(DataTable<Item>, {
      props: {
        rows: [{ id: "r1" }],
        columns: ["a", "b", "c"].map((id) => ({
          id,
          label: id.toUpperCase(),
          value: ({ row }: { row: Item }) => row.id,
        })),
        getRowId: ({ row }: { row: Item }): string => row.id,
        caption: "Orders",
        regionLabel: "Orders table",
        columnState: { hidden: [], widths: { a: 200 } },
        oncolumnstate: () => undefined,
      },
    });
    expect(body).toContain(">Columns</button>");
    expect(body.match(/role="separator"/g)).toHaveLength(3);
    expect(body).not.toContain("style=");
    expect(errors()).toEqual([]);
  });
});

// No marker: A11Y-05 is a component-layer statement; this row pins in the server render that the count is there at once
describe("The live count in the server render", () => {
  it("holds the count of a ready table with two rows in the HTML", () => {
    const { body } = render(DataTable<Item>, {
      props: {
        rows: [{ id: "r1" }, { id: "r2" }],
        columns: [
          { id: "name", label: "Name", value: ({ row }) => row.id },
        ] satisfies DataTableColumn<Item>[],
        getRowId: ({ row }: { row: Item }): string => row.id,
        caption: "Orders",
        regionLabel: "Orders table",
        status: "ready",
      },
    });
    expect(body).toMatch(/aria-live="polite"[^>]*>\s*2 rows displayed\s*</);
  });
});
