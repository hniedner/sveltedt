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
    "shows only the one fixed alert, no table, and logs rowsUndrawn, when %s",
    async (_case, props) => {
      const { container } = await show(props);
      expect(alerts()).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()[0]).toBe(LINE);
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

  it.each<[string, Partial<DataTableProps<Item>>]>([
    ["new rows holding r1 only", { rows: [r1] }],
    ["new columns without the one that throws", { columns: [name] }],
  ])(
    "keeps the alert for the same arrays without calling the value again, and draws the table for %s",
    async (_case, next) => {
      const value = vi.fn(bad.value);
      const props = { ...base, columns: [name, { ...bad, value }] };
      const { container, rerender } = await show(props);
      expect(alerts()).toEqual([FIXED]);
      const calls = value.mock.calls.length;
      await rerender({ ...props, caption: "Orders again" });
      await tick();
      expect(alerts()).toEqual([FIXED]);
      expect(value).toHaveBeenCalledTimes(calls);
      await rerender({ ...props, ...next });
      await tick();
      expect(screen.queryAllByRole("alert")).toEqual([]);
      expect(container.querySelectorAll("tbody tr").length).toBeGreaterThan(0);
    },
  );

  it("draws rows given again after other rows, once their value no longer throws", async () => {
    let failing = true;
    const columns = [
      name,
      {
        ...bad,
        value: (context: { row: Item }) =>
          failing ? (bad.value?.(context) ?? "") : "ok",
      },
    ];
    const rows = [r1, r2];
    const { container, rerender } = await show({ rows, columns });
    expect(alerts()).toEqual([FIXED]);
    await rerender({ ...base, rows: [r1], columns });
    await tick();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
    failing = false;
    await rerender({ ...base, rows, columns });
    await tick();
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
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

// @spec("RND-09")
describe("RND-09: rows that cannot be drawn", () => {
  it("keeps the thrown text out of the alert and the line; in development the error itself follows the line", async () => {
    await show();
    // The alert and the line are fixed texts, so "token-9" is in neither
    expect(alerts()).toEqual([FIXED]);
    expect(errors()).toEqual([LINE, thrown]);
    expect(errors()[1]).toBe(thrown);
  });
});

// @spec("RND-17")
describe("RND-17: rows that cannot be drawn", () => {
  it("writes a second line when new rows throw again", async () => {
    const { rerender } = await show();
    await rerender({ ...base, rows: [r2, r1] });
    await tick();
    expect(errors()).toEqual([LINE, thrown, LINE, thrown]);
  });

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
    vi.restoreAllMocks();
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
  });
});
