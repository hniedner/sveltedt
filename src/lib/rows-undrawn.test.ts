import { render, screen } from "@testing-library/svelte";
import { flushSync, hydrate, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import { inProduction, useConsoleErrors } from "../../test/console-spy.ts";
import { plant, serverBody } from "../../test/server-html.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// RND-05's rows that cannot be drawn: a consumer's function that throws while the body rows are drawn gives the alert,
// found by the boundary around the rows, not by the check before the markup. Svelte calls the boundary's onerror in a
// microtask, so each test lets it run (tick) before it reads

interface Item {
  id: string;
  name: string;
}

const FIXED = "This table cannot be shown.";
const LINE = "SvelteDT: rowsUndrawn: The rows could not be drawn.";
const thrown = new Error("token-9");
const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};
const bad: DataTableColumn<Item> = {
  id: "bad",
  label: "Bad",
  // Throws for the row with id "r2" only
  value: ({ row }) => {
    if (row.id === "r2") throw thrown;
    return row.name;
  },
};
const r1 = { id: "r1", name: "Beta" };
const r2 = { id: "r2", name: "Gamma" };
const base: DataTableProps<Item> = {
  rows: [r1, r2],
  columns: [name, bad],
  getRowId: ({ row }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
};
const errors = useConsoleErrors();
const alerts = (): string[] =>
  screen.getAllByRole("alert").map((alert) => alert.textContent);

async function show(props: Partial<DataTableProps<Item>> = {}) {
  const view = render(DataTable<Item>, { ...base, ...props });
  await tick();
  return view;
}

// A snippet that throws when the table renders it: a snippet is a function Svelte calls to render it
const throwing = (() => {
  throw thrown;
}) as unknown as never;

// @spec("RND-05")
// @spec("RND-09")
// @spec("RND-17")
describe("RND-05: rows that cannot be drawn", () => {
  it.each<[string, Partial<DataTableProps<Item>>]>([
    ["a column's value throws for the second row", {}],
    [
      "a column's cell snippet throws",
      {
        columns: [
          name,
          {
            id: "link",
            label: "Link",
            cell: throwing,
          },
        ],
      },
    ],
  ])(
    "shows only the one fixed alert, no table, and logs the line, then in development the error as it is, when %s",
    async (_case, props) => {
      const { container } = await show(props);
      // RND-09: the alert and the line are fixed texts, so "token-9" is in neither
      expect(alerts()).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([LINE, thrown]);
      expect(errors()[1]).toBe(thrown);
    },
  );

  it.each<[string, Partial<DataTableProps<Item>>]>([
    ["new rows hold a row whose value throws", { rows: [r1] }],
    [
      "new columns hold a value that throws for a drawn row",
      { columns: [name] },
    ],
  ])(
    "shows the alert when, after a valid table was drawn, %s",
    async (_case, valid) => {
      const { container, rerender } = await show(valid);
      expect(container.querySelectorAll("tbody tr").length).toBeGreaterThan(0);
      await rerender(base);
      await tick();
      expect(alerts()).toEqual([FIXED]);
      expect(errors()).toEqual([LINE, thrown]);
    },
  );

  it("shows the alert when a row's detail snippet throws as the row is expanded", async () => {
    const props = {
      ...base,
      columns: [name],
      detail: throwing,
      detailName: ({ row }: { row: Item }) => `Details for ${row.name}`,
      onexpand: () => {},
      expanded: [] as string[],
    };
    const { container, rerender } = render(DetailTable<Item>, props);
    await tick();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    await rerender({ ...props, expanded: ["r1"] });
    await tick();
    expect(alerts()).toEqual([FIXED]);
    expect(errors()[0]).toBe(LINE);
  });

  it("draws the table again for new rows, and keeps the alert for the same rows and columns", async () => {
    const { container, rerender } = await show();
    expect(alerts()).toEqual([FIXED]);
    // The same arrays: the fault holds
    await rerender({ ...base, caption: "Orders again" });
    await tick();
    expect(container.querySelector("table")).toBeNull();
    await rerender({ ...base, rows: [r1] });
    await tick();
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("draws the table, with no line, while the column whose value throws is hidden", async () => {
    const { container } = await show({
      columnState: { hidden: ["bad"] },
      oncolumnstate: () => {},
    });
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(errors()).toEqual([]);
  });

  it("shows Reset table beside the alert while onreset is given and a column is sortable (FILT-30)", async () => {
    await show({
      columns: [{ ...name, sortable: ["asc", "desc"] }, bad],
      onsort: () => {},
      onreset: () => {},
    });
    expect(alerts()).toEqual([FIXED]);
    expect(errors()[0]).toBe(LINE);
    expect(screen.getAllByRole("button", { name: "Reset table" })).toHaveLength(
      1,
    );
  });
});

// @spec("RND-17")
describe("RND-17: rows that cannot be drawn, in production", () => {
  it("writes only the code in production, and nothing of the error", async () => {
    await inProduction(async () => {
      const { render: renderAgain, cleanup } =
        await import("@testing-library/svelte");
      const { default: Table } = await import("./DataTable.svelte");
      renderAgain(Table<Item>, base);
      await tick();
      cleanup();
    });
    expect(errors()).toEqual(["SvelteDT: rowsUndrawn"]);
  });
});

// A server render whose rows the browser cannot draw: the value throws only once the page hydrates
// @spec("RND-05")
describe("RND-05: a hydrated table", () => {
  let app: ReturnType<typeof hydrate> | undefined;
  afterEach(() => {
    if (app) void unmount(app);
    app = undefined;
    document.body.replaceChildren();
  });

  it("replaces the server's rows with the alert, and Svelte reports no mismatch", async () => {
    // The server draws the same columns, with a value that does not throw
    const body = await serverBody("../src/lib/DataTable.svelte", {
      ...base,
      columns: [name, { ...bad, value: name.value }],
    });
    const element = document.body.appendChild(document.createElement("div"));
    plant(element, body);
    expect(element.querySelectorAll("tbody tr")).toHaveLength(2);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    app = hydrate(DataTable<Item>, { target: element, props: base });
    flushSync();
    await tick();
    expect(element.querySelector("table")).toBeNull();
    expect(element.querySelectorAll("tr")).toHaveLength(0);
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    expect(errors()).toEqual([LINE, thrown]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
