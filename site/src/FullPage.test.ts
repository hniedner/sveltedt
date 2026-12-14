import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import FullPage from "./FullPage.svelte";
import { fullList, type FullRow } from "./full-list.ts";

// The full page's body rows, top to bottom, as the cells of their three data columns (after the box and details
// columns): Name, Code (its lines) and Date (the cell's first word, before the cell actions of FULL-15)
function bodyRows(): { name: string; code: string[]; date: string }[] {
  const table = screen.getByRole("table");
  return [...table.querySelectorAll("tbody > tr")].map((tr) => {
    const cells = [...tr.querySelectorAll(":scope > td, :scope > th")];
    const [name, code, date] = cells.slice(-3);
    return {
      name: name?.textContent?.trim() ?? "",
      code: [...(code?.querySelectorAll(".line") ?? [])].map(
        (line) => line.textContent?.trim() ?? "",
      ),
      date: date?.textContent?.trim().split(/\s/)[0] ?? "",
    };
  });
}
// The ids of the body rows shown, top to bottom, read from their Date (each day is one row's)
const shownIds = (): string[] =>
  bodyRows().map(
    ({ date }) => fullList.find((row) => row.date === date)?.id ?? date,
  );
const ids = (rows: FullRow[]): string[] => rows.map((row) => row.id);
const byName = (a: FullRow, b: FullRow): number =>
  a.name.localeCompare(b.name, "en");

describe("the second fixed list", () => {
  it("holds 30 rows r1 to r30, 10 Names three times each, the smallest on r1 and r2", () => {
    expect(ids(fullList)).toEqual(
      Array.from({ length: 30 }, (_, i) => `r${i + 1}`),
    );
    const counts = new Map<string, number>();
    for (const { name } of fullList)
      counts.set(name, (counts.get(name) ?? 0) + 1);
    expect([...counts.values()]).toEqual(Array.from({ length: 10 }, () => 3));
    const smallest = fullList.map((row) => row.name).toSorted()[0];
    expect([fullList[0]?.name, fullList[1]?.name]).toEqual([
      smallest,
      smallest,
    ]);
    expect(new Set(fullList.map((row) => row.date)).size).toBe(30);
  });
});

// @spec("FULL-01")
describe("FULL-01", () => {
  it("rows: 30 body rows, r1 to r30, in the list's order; r2's Code cell holds five lines", () => {
    render(FullPage);
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(bodyRows()).toEqual(
      fullList.map((row) => ({
        name: row.name,
        code: [row.code, ...row.lines],
        date: row.date,
      })),
    );
    expect(bodyRows()[1]?.code).toHaveLength(5);
  });

  it('sort: "Name", "Code" and "Date"', () => {
    render(FullPage);
    for (const name of ["Name", "Code", "Date"])
      expect(screen.getByRole("button", { name })).toBeTruthy();
  });

  it("pager: 30 rows per page of 30 in all, offering the page sizes 3 and 30", () => {
    render(FullPage);
    const pager = screen.getByRole("navigation");
    expect(within(pager).getByText(/^Showing /).textContent).toBe(
      "Showing 1 to 30 of 30 rows",
    );
    const size = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "rows per page",
    });
    expect([
      size.value,
      within(size)
        .getAllByRole("option")
        .map((option) => option.getAttribute("value")),
    ]).toEqual(["30", ["3", "30"]]);
  });

  it('filters: "Filter Name text", a categorical filter on Code and the search field', async () => {
    render(FullPage);
    // The text field shows in the filter's dialog once it opens: the event a browser sends before it shows the
    // popover, which the simulated DOM never sends
    expect(screen.getByRole("button", { name: "Filter Name" })).toBeTruthy();
    const dialog = document.querySelector(
      '[popover][aria-label="Name filter"]',
    );
    dialog?.dispatchEvent(
      Object.assign(new Event("beforetoggle"), { newState: "open" }),
    );
    await tick();
    expect(screen.getByLabelText("Filter Name text")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter Code" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filter Date" })).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Search" })).toBeTruthy();
  });

  it('reset and chooser: "Reset table" and "Columns", with resizable columns', () => {
    render(FullPage);
    // A separator ends each data column's header cell (section 16: the chooser with resizable columns)
    expect(screen.getAllByRole("separator")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Reset table" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Columns" })).toBeTruthy();
  });

  it("selection: a row box on each row and the header box, which the page's selection follows", async () => {
    render(FullPage);
    const table = screen.getByRole("table");
    const boxes = within(table).getAllByRole("checkbox");
    expect(boxes).toHaveLength(31);
    expect(
      fullList.map((row) =>
        within(table).queryByRole("checkbox", { name: `Select ${row.id}` }),
      ),
    ).not.toContain(null);
    const box = within(table).getByRole<HTMLInputElement>("checkbox", {
      name: "Select r1",
    });
    await fireEvent.click(box);
    expect(box.checked).toBe(true);
  });

  it("child rows: a details button on each row, all closed", () => {
    render(FullPage);
    const buttons = fullList.map((row) =>
      screen.getByRole("button", { name: `Details for ${row.id}` }),
    );
    expect(
      buttons.map((button) => button.getAttribute("aria-expanded")),
    ).toEqual(fullList.map(() => "false"));
  });
});

// @spec("FULL-02")
// Ties keep the list's order ascending and its reverse descending (LOCAL-13)
describe("FULL-02", () => {
  const press = (name: string, shiftKey = false) =>
    fireEvent.click(screen.getByRole("button", { name }), { shiftKey });

  it('"Name": by Name ascending', async () => {
    render(FullPage);
    await press("Name");
    expect(shownIds()).toEqual(ids(fullList.toSorted(byName)));
  });

  it('"Name" twice: by Name descending, the exact reverse of ascending (LOCAL-13)', async () => {
    render(FullPage);
    await press("Name");
    await press("Name");
    expect(shownIds()).toEqual(ids(fullList.toSorted(byName).toReversed()));
  });

  it('"Name", then "Code" with Shift: by Name ascending, then by Code ascending among equal Names', async () => {
    render(FullPage);
    await press("Name");
    await press("Code", true);
    const expected = ids(
      fullList.toSorted(
        (a, b) => byName(a, b) || a.code.localeCompare(b.code, "en"),
      ),
    );
    // The second key moves rows: a sort by Name alone would not pass
    expect(expected).not.toEqual(ids(fullList.toSorted(byName)));
    expect(shownIds()).toEqual(expected);
  });
});
