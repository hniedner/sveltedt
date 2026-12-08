import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ListPage from "./ListPage.svelte";

// The site's fixed list of LIST-02, as its names
const FIXED = [
  "07",
  "03",
  "15",
  "01",
  "20",
  "11",
  "05",
  "18",
  "09",
  "13",
  "02",
  "17",
  "06",
  "14",
  "10",
  "19",
  "04",
  "12",
  "16",
  "08",
].map((number) => `Order ${number}`);
// The long list of LIST-01: the fixed list, then "Order 21" to "Order 1200" in ascending order
const LONG = [
  ...FIXED,
  ...Array.from({ length: 1180 }, (_, i) => `Order ${String(i + 21)}`),
];
// "Order k" for k from `from` to `to`, two digits at least, counting down when `to` is below `from`
const numbered = (from: number, to: number): string[] =>
  Array.from(
    { length: Math.abs(to - from) + 1 },
    (_, i) => `Order ${String(from + (to < from ? -i : i)).padStart(2, "0")}`,
  );

// The text of the first cell of each body row, top to bottom
function firstCells(): string[] {
  return screen
    .getAllByRole("row")
    .filter((row) => within(row).queryAllByRole("cell").length > 0)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");
}

// @spec("LIST-01")
describe("LIST-01", () => {
  it("shows one table, named by its caption, with the first 25 rows of the long list", () => {
    render(ListPage);
    expect(screen.getAllByRole("table")).toHaveLength(1);
    const table = screen.getByRole("table", {
      name: "Orders Column names that are buttons sort the table.",
    });
    expect(within(table).getByText("Orders").tagName).toBe("CAPTION");
    expect(firstCells()).toEqual([...FIXED, ...numbered(21, 25)]);
  });
});

// @spec("LIST-02")
describe("LIST-02", () => {
  it("shows the rows in the order of the fixed list", () => {
    render(ListPage);
    expect(firstCells().slice(0, 20)).toEqual(FIXED);
  });
});

// @spec("LIST-03")
describe("LIST-03", () => {
  it("sorts the Order column by number ascending, descending, then back to the given order on three presses", async () => {
    render(ListPage);
    const press = () =>
      fireEvent.click(screen.getByRole("button", { name: "Order" }));
    await press();
    expect(firstCells()).toEqual(numbered(1, 25));
    await press();
    expect(firstCells()).toEqual(numbered(1200, 1176));
    await press();
    expect(firstCells()).toEqual(LONG.slice(0, 25));
  });
});

// @spec("LIST-04")
describe("LIST-04", () => {
  it("pages its rows, back to page 1 on a sort, on a size change to the page that holds the first row shown", async () => {
    render(ListPage);
    const pager = screen.getByRole("navigation", { name: "Orders pages" });
    // The pager comes after the table
    expect(
      screen.getByRole("table").compareDocumentPosition(pager) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const size = within(pager).getByRole<HTMLSelectElement>("combobox", {
      name: "rows per page",
    });
    const shown = (): [string[], string] => [
      firstCells(),
      within(pager).getByText(/^Showing /).textContent ?? "",
    ];
    expect(shown()).toEqual([
      LONG.slice(0, 25),
      "Showing 1 to 25 of 1,200 rows",
    ]);
    expect([
      size.value,
      within(size)
        .getAllByRole("option")
        .map((option) => option.getAttribute("value")),
    ]).toEqual(["25", ["5", "10", "25", "100", "1000"]]);
    await fireEvent.change(size, { target: { value: "5" } });
    expect(shown()).toEqual([
      FIXED.slice(0, 5),
      "Showing 1 to 5 of 1,200 rows",
    ]);
    await fireEvent.click(
      within(pager).getByRole("button", { name: "Page 4" }),
    );
    expect(shown()).toEqual([
      FIXED.slice(15, 20),
      "Showing 16 to 20 of 1,200 rows",
    ]);
    await fireEvent.change(size, { target: { value: "10" } });
    expect(shown()).toEqual([
      FIXED.slice(10, 20),
      "Showing 11 to 20 of 1,200 rows",
    ]);
    await fireEvent.click(screen.getByRole("button", { name: "Order" }));
    expect(shown()).toEqual([numbered(1, 10), "Showing 1 to 10 of 1,200 rows"]);
  });
});
