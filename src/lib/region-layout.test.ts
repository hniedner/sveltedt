import { fireEvent, render, screen } from "@testing-library/svelte";
import { hydrate, tick, unmount } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { plant, serverBody } from "../../test/server-html.ts";
import SnippetsTable from "../../test/SnippetsTable.svelte";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// `stickyHeader="region"` (#1826) as far as a simulated DOM shows it; the layout is in sticky-region.spec.ts
interface Item {
  id: string;
  name: string;
}
const rowsOf = (...ids: string[]): Item[] =>
  ids.map((id) => ({ id, name: `Name ${id}` }));
const FIRST = rowsOf("r1", "r2");
const NEXT = rowsOf("r3", "r4");
const columns: DataTableColumn<Item>[] = [
  {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
    sortable: ["asc", "desc"],
    filter: { kind: "text" },
  },
];
const REGION = "region" as const;

type Props = Partial<DataTableProps<Item>>;
const base = {
  rows: FIRST,
  columns,
  getRowId: ({ row }: { row: Item }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
  onsort: () => undefined,
  onfilters: () => undefined,
  onsearch: () => undefined,
  stickyHeader: REGION,
};
const PAGE = { offset: 0, limit: 10, total: 40 };
const selection = {
  isSelected: () => false,
  name: ({ row }: { row: Item }) => `Select ${row.name}`,
};

const errors = useConsoleErrors();

it('stickyHeader="region" shows the table, with a stickyTop too, and no alert', () => {
  render(DataTable<Item>, { props: { ...base, stickyTop: 48 } });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("table")).toBeTruthy();
  expect(errors()).toEqual([]);
});

it('stickyHeader="region" ignores the offset, not its check: stickyTop -1 is still refused', () => {
  render(DataTable<Item>, { props: { ...base, stickyTop: -1 } });
  expect(screen.queryByRole("table")).toBeNull();
  expect(errors()).toEqual([
    "SvelteDT: stickyTopInvalid: The sticky top offset is not a valid number.",
  ]);
});

it("a bad row, then a good one: the application's button on the line above the region is the same element and keeps focus", async () => {
  const { rerender } = render(SnippetsTable, {
    ...base,
    withActions: true,
  });
  expect(screen.getByRole("table")).toBeTruthy();
  const own = screen.getByRole("button", { name: "Export" });
  own.focus();
  await rerender({ rows: rowsOf("r1", "r1") });
  expect(screen.queryByRole("table"), "could not check: no fault").toBeNull();
  await rerender({ rows: FIRST });
  expect(screen.getByRole("button", { name: "Export" })).toBe(own);
  expect(document.activeElement).toBe(own);
  expect(errors()).toEqual([
    "SvelteDT: rowIdDuplicate: Two rows share an id: rows[0] and rows[1].",
  ]);
});

// The server's page has no script yet: what lays the table out must be in its HTML, or hydration moves it
it("the server's HTML holds the table, and hydration keeps every element with its classes", async () => {
  const given = { ...base, withActions: true };
  const target = document.body.appendChild(document.createElement("div"));
  plant(target, await serverBody("SnippetsTable.svelte", given));
  expect(
    target.querySelector("table"),
    "no table in the server's HTML",
  ).not.toBe(null);
  const elements = [...target.querySelectorAll("*")];
  const shape = () =>
    [...target.querySelectorAll("*")].map(
      (element) =>
        `${element.localName} ${element.getAttribute("class") ?? ""}`,
    );
  const served = shape();
  const app = hydrate(SnippetsTable, { target, props: given });
  onTestFinished(async () => {
    await unmount(app);
    target.remove();
  });
  await tick();
  expect(shape()).toEqual(served);
  expect(elements.filter((element) => !element.isConnected)).toEqual([]);
});

// The region's scroll position, which jsdom does not keep: set by either property or any of the three scroll methods
function scrollable(element: HTMLElement) {
  const at = { top: 0, left: 0 };
  const to = (x?: ScrollToOptions | number, y?: number): void => {
    const next = typeof x === "object" ? x : { left: x, top: y };
    at.top = next.top ?? at.top;
    at.left = next.left ?? at.left;
  };
  for (const side of ["top", "left"] as const)
    Object.defineProperty(
      element,
      side === "top" ? "scrollTop" : "scrollLeft",
      {
        get: () => at[side],
        set: (value: number) => (at[side] = value),
      },
    );
  Object.assign(element, {
    scrollTo: to,
    scroll: to,
    scrollBy: (by: ScrollToOptions) =>
      to({ top: at.top + (by.top ?? 0), left: at.left + (by.left ?? 0) }),
  });
  return at;
}

// Pending effects and two frames: a scroll that comes late has come
async function settle(): Promise<void> {
  await tick();
  await new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );
}

// A drawn table of page 1, its region scrolled down 300 and sideways 40
async function scrolled(props: Props = {}, target?: HTMLElement) {
  const view = render(DataTable<Item>, {
    target,
    props: { ...base, pageInfo: PAGE, ...props },
  });
  await settle();
  const at = scrollable(screen.getByRole("region", { name: "Orders table" }));
  at.top = 300;
  at.left = 40;
  return { at, rerender: view.rerender };
}

describe("the region goes back to its top once the rows of a new query are drawn", () => {
  it.each<[string, Props]>([
    ["the page", { pageInfo: { ...PAGE, offset: 10 } }],
    ["the page size", { pageInfo: { ...PAGE, limit: 25 } }],
    ["the sort", { sort: [{ id: "name", direction: "desc" }] }],
    ["a column filter", { filters: { name: { kind: "text", text: "a" } } }],
    ["the search", { search: "a" }],
  ])(
    "a change of %s: not while busy, then block axis only",
    async (_, query) => {
      const { at, rerender } = await scrolled();
      await rerender({ ...query, busy: true });
      await settle();
      expect(at, "while the old rows are shown").toEqual({
        top: 300,
        left: 40,
      });
      await rerender({ busy: false, rows: NEXT });
      await vi.waitFor(() => expect(at).toEqual({ top: 0, left: 40 }));
    },
  );

  it("with the header's sort button focused", async () => {
    const { at, rerender } = await scrolled();
    screen.getByRole("button", { name: /^Name/ }).focus();
    await rerender({
      sort: [{ id: "name", direction: "desc" }],
      rows: NEXT,
    });
    await vi.waitFor(() => expect(at.top).toBe(0));
  });

  it("with its header's sort button focused, inside a row of another table", async () => {
    const outer = document.body.appendChild(document.createElement("table"));
    onTestFinished(() => outer.remove());
    const { at, rerender } = await scrolled(
      {},
      outer.createTBody().insertRow().insertCell(),
    );
    screen.getByRole("button", { name: /^Name/ }).focus();
    await rerender({ sort: [{ id: "name", direction: "desc" }], rows: NEXT });
    await vi.waitFor(() => expect(at.top).toBe(0));
  });

  it("without a throw where the DOM cannot scroll, as jsdom's", async () => {
    const { rerender } = render(DataTable<Item>, { props: base });
    await rerender({ search: "a", rows: NEXT });
    await settle();
    expect(screen.getByRole("cell", { name: "Name r3" })).toBeTruthy();
  });

  it("without a throw when the table goes before the next frame", async () => {
    const thrown = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("error", thrown);
    onTestFinished(() => window.removeEventListener("error", thrown));
    const { rerender, unmount } = render(DataTable<Item>, { props: base });
    await settle();
    await rerender({ search: "a", rows: NEXT });
    unmount();
    await settle();
    expect(thrown).not.toHaveBeenCalled();
  });

  it.each(["loading", "failed"] as const)(
    "after the status %s under the new query, once ready",
    async (status) => {
      const { at, rerender } = await scrolled();
      await rerender({ search: "a", status });
      await settle();
      await rerender({ status: "ready", rows: NEXT });
      await vi.waitFor(() => expect(at.top).toBe(0));
    },
  );
});

describe("the region stays where it is", () => {
  it.each<[string, Props[]]>([
    [
      "a refresh under the same query",
      [{ busy: true }, { busy: false, rows: NEXT }],
    ],
    [
      "a selected row",
      [{ selection: { ...selection, isSelected: () => true } }],
    ],
    ["opened details", [{ expanded: ["r1"] }]],
    [
      "a new column width",
      [{ columnState: { hidden: [], widths: { name: 300 } } }],
    ],
    [
      "a cancelled change of the search",
      [
        { search: "a", busy: true },
        { search: "", busy: false },
      ],
    ],
    ["a failed change of the search", [{ search: "a", status: "failed" }]],
  ])("after %s", async (_, steps) => {
    const { at, rerender } = await scrolled({
      search: "",
      selection,
      onselectrow: () => undefined,
      onselectpage: () => undefined,
      detail: (() => undefined) as never,
      detailName: ({ row }) => row.name,
      onexpand: () => undefined,
      columnState: { hidden: [] },
      oncolumnstate: () => undefined,
    });
    for (const step of steps) {
      await rerender(step);
      await settle();
    }
    expect(at).toEqual({ top: 300, left: 40 });
  });

  it("after a change of the sort while focus is on a body row's box", async () => {
    const { at, rerender } = await scrolled({
      selection,
      onselectrow: () => undefined,
      onselectpage: () => undefined,
    });
    const box = screen.getByRole("checkbox", { name: "Select Name r1" });
    box.focus();
    await fireEvent.focusIn(box);
    await rerender({ sort: [{ id: "name", direction: "desc" }] });
    await settle();
    expect(document.activeElement).toBe(box);
    expect(at).toEqual({ top: 300, left: 40 });
  });

  // An application's own cap on the region scrolls its rows without the new layout too, and keeps its place
  it.each([false, true])(
    "after a change of the page with stickyHeader %s",
    async (stickyHeader) => {
      const { at, rerender } = await scrolled({ stickyHeader });
      await rerender({ pageInfo: { ...PAGE, offset: 10 }, rows: NEXT });
      await settle();
      expect(at).toEqual({ top: 300, left: 40 });
    },
  );
});

it("a switch between the layouts while the table is shown keeps the table; a text typed and not yet searched for is lost, as the guide says", async () => {
  const { rerender } = render(DataTable<Item>, {
    props: { ...base, stickyHeader: false, search: "applied" },
  });
  const field = screen.getByRole("searchbox");
  await fireEvent.input(field, { target: { value: "typed" } });
  await rerender({ stickyHeader: REGION });
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("applied");
  expect(screen.getAllByRole("row")).toHaveLength(3);
});
