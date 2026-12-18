// The local page against the site's own server, in each engine of playwright.config.ts:
// the page pages, sorts, searches and filters the items it holds, through the wrapper of
// `@coding_doc/sveltedt/local`, with no data request.
import { expect, test, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { axeClean, openBy, settled } from "./reads.ts";

const names = (numbers: number[]) => numbers.map((n) => `Item ${n}`);
const FIRST_PAGE = names([1, 8, 15, 22, 4, 11, 18, 25, 7, 14]);
const NORTH = names([8, 4, 24, 16, 12]);

// The page's data requests (a request of any of the site's routes under /api/), collected from now on: call it before the page
// is opened, so no request is missed
function dataRequests(page: Page): URL[] {
  const requests: URL[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) requests.push(url);
  });
  return requests;
}
// The "Name" cells of the body rows, in order
const firstCells = (page: Page) =>
  page
    .getByRole("table", { name: "Items" })
    .locator("tbody")
    .getByRole("row")
    .getByRole("cell", { name: /^Item \d+$/ });
const pager = (page: Page) =>
  page.getByRole("navigation", { name: "Items pages" });
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search", exact: true });

// @spec("LPAGE-01")
test("LPAGE-01: the local page shows the first 10 items in their given order, with no data request", async ({
  page,
}) => {
  const requests = dataRequests(page);
  await open(page, "/local.html");
  await expect(firstCells(page)).toHaveText(FIRST_PAGE);
  await expect(pager(page)).toContainText("Showing 1 to 10 of 25 rows");
  await settled(page);
  expect(requests).toHaveLength(0);
});

const SORTS: { presses: string[]; cells: string[]; label: string }[] = [
  {
    label: "Name",
    presses: ["Name"],
    cells: names([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  },
  {
    label: "Name, then Page 2",
    presses: ["Name", "Page 2"],
    cells: names([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]),
  },
  {
    label: "Amount",
    presses: ["Amount"],
    cells: names([25, 3, 6, 9, 12, 15, 18, 21, 24, 2]),
  },
];
for (const { label, presses, cells } of SORTS) {
  // @spec("LPAGE-02")
  test(`LPAGE-02: pressing ${label} shows the first cells in that order`, async ({
    page,
  }) => {
    await open(page, "/local.html");
    for (const press of presses)
      await page.getByRole("button", { name: press, exact: true }).click();
    await expect(firstCells(page)).toHaveText(cells);
  });
}

// The rows of LPAGE-03: the text typed, the first cells and the pager's line
const SEARCHES = [
  {
    text: "north",
    cells: NORTH,
    line: "Showing 1 to 5 of 5 rows (filtered from 25 total rows)",
  },
  {
    text: "37.50",
    cells: names([4, 6, 5]),
    line: "Showing 1 to 3 of 3 rows (filtered from 25 total rows)",
  },
];
for (const { text, cells, line } of SEARCHES) {
  // @spec("LPAGE-03")
  test(`LPAGE-03: typing ${text} in Search shows only the items that hold it, and the pager says how many of all`, async ({
    page,
  }) => {
    await open(page, "/local.html");
    await search(page).fill(text);
    await expect(firstCells(page)).toHaveText(cells);
    await expect(pager(page)).toContainText(line);
  });
}

// @spec("LPAGE-04")
test("LPAGE-04: the (empty) option of the Region filter shows only the items with no region", async ({
  page,
}) => {
  await open(page, "/local.html");
  await openBy(
    page.getByRole("button", { name: "Filter Region", exact: true }),
  );
  await page
    .getByRole("dialog", { name: "Region filter", exact: true })
    .getByRole("checkbox", { name: "(empty)", exact: true })
    .click();
  await expect(firstCells(page)).toHaveText(names([15, 25, 10, 20, 5]));
  await expect(pager(page)).toContainText(
    "Showing 1 to 5 of 5 rows (filtered from 25 total rows)",
  );
});

// @spec("LPAGE-05")
test("LPAGE-05: the local page raises no violation and has no axe violation, opened and after a search", async ({
  page,
}, testInfo) => {
  await open(page, "/local.html");
  await expect(firstCells(page)).toHaveText(FIRST_PAGE);
  await expect(pager(page)).toBeVisible();
  const opened = await axeClean(page, testInfo);
  expect(opened.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
  await search(page).fill("north");
  await expect(firstCells(page)).toHaveText(NORTH);
  const searched = await axeClean(page, testInfo);
  expect(searched.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
  await expectNoPolicyBreak(page);
});

// The rows of LPAGE-06: the presses after opening, the first cells they show, then the items whose row is marked and
// those whose Amount cell is
const MARKS = [
  {
    label: "opened",
    presses: [],
    cells: FIRST_PAGE,
    rows: [15, 25],
    amounts: [22, 7],
  },
  {
    label: "after Name",
    presses: ["Name"],
    cells: names([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    rows: [5, 10],
    amounts: [7, 10],
  },
  {
    label: "on Page 2",
    presses: ["Page 2"],
    cells: names([21, 3, 10, 17, 24, 6, 13, 20, 2, 9]),
    rows: [10, 20],
    amounts: [10, 13],
  },
];
for (const { label, presses, cells, rows, amounts } of MARKS) {
  // @spec("LPAGE-06")
  test(`LPAGE-06: ${label}, the rows with no region and the amounts of 250 or more are marked`, async ({
    page,
  }) => {
    await open(page, "/local.html");
    for (const press of presses)
      await page.getByRole("button", { name: press, exact: true }).click();
    // The rows the presses show, before the one-shot read of their styles
    await expect(firstCells(page)).toHaveText(cells);
    // The mark's colour, from an element given the class
    const amber = await page.evaluate(() => {
      const element = document.createElement("div");
      element.className = "bg-amber-100";
      document.body.append(element);
      const colour = getComputedStyle(element).backgroundColor;
      element.remove();
      return colour;
    });
    // Per body row: its item, its cells' backgrounds (a reader sees the cells, which cover the row) and font weights
    const read = await page
      .getByRole("table", { name: "Items" })
      .locator("tbody tr")
      .evaluateAll((trs: HTMLTableRowElement[]) =>
        trs.map((tr) => ({
          item: Number(tr.cells[0]?.textContent?.match(/Item (\d+)/)?.[1]),
          backgrounds: [...tr.cells].map(
            (td) => getComputedStyle(td).backgroundColor,
          ),
          weights: [...tr.querySelectorAll("td")].map(
            (td) => getComputedStyle(td).fontWeight,
          ),
        })),
      );
    expect(amber, "the page has the class's rule").not.toBe("rgba(0, 0, 0, 0)");
    expect(
      read.map(({ item, backgrounds }) => [
        item,
        backgrounds.map((colour) => colour === amber),
      ]),
    ).toEqual(
      read.map(({ item }) => [item, Array(3).fill(rows.includes(item))]),
    );
    // Name, Region, Amount: only a marked item's Amount cell is bold
    expect(read.map(({ item, weights }) => [item, weights])).toEqual(
      read.map(({ item }) => [
        item,
        ["400", "400", amounts.includes(item) ? "700" : "400"],
      ]),
    );
    expect(
      read
        .filter(({ weights }) => weights[2] === "700")
        .map(({ item }) => item),
    ).toEqual(amounts);
  });
}

// @spec("LPAGE-07")
test("LPAGE-07: the column chooser hides and shows Name, and the rows keep their order", async ({
  page,
}) => {
  await open(page, "/local.html");
  const table = page.getByRole("table", { name: "Items" });
  const headers = table.getByRole("columnheader");
  const columns = page.getByRole("button", { name: "Columns", exact: true });
  const dialog = page.getByRole("dialog", { name: "Columns", exact: true });
  // Presses "Columns", the box "Name" and Escape, and waits for the chooser to close
  const toggleName = async () => {
    await openBy(columns);
    await dialog.getByRole("checkbox", { name: "Name", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  };
  // The body rows' cells, row by row
  const rows = () =>
    table
      .locator("tbody tr")
      .evaluateAll((trs: HTMLTableRowElement[]) =>
        trs.map((tr) => [...tr.cells].map((cell) => cell.textContent.trim())),
      );
  const descending = names([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
  const name = page.getByRole("button", { name: "Name", exact: true });
  await name.click();
  await expect(firstCells(page).first()).toHaveText("Item 1");
  await name.click();
  // Descending: an order the items' given order does not have, so a sort lost on hiding shows
  await expect(firstCells(page)).toHaveText(descending);
  const before = await rows();
  await toggleName();
  await expect(headers).toHaveCount(2);
  await expect(headers.nth(0)).toContainText("Region");
  await expect(headers.nth(1)).toContainText("Amount");
  const summary = page.getByText("Sort: Name (hidden column) descending", {
    exact: true,
  });
  await expect(summary).toHaveCount(1);
  await expect
    .poll(
      async () =>
        summary.evaluate(
          (element, other) =>
            Boolean(
              other &&
              element.compareDocumentPosition(other) &
                Node.DOCUMENT_POSITION_FOLLOWING,
            ),
          await table.elementHandle(),
        ),
      "the summary comes before the table",
    )
    .toBe(true);
  // The rows keep their order: a sort lost a frame after hiding must not pass, so read once after two frames
  await settled(page);
  await expect(readOnce(rows)).resolves.toEqual(
    before.map(([, ...rest]) => rest),
  );
  await toggleName();
  await expect(headers).toHaveCount(3);
  await expect(headers.nth(0)).toContainText("Name");
  await expect(firstCells(page)).toHaveText(descending);
  await expect(page.getByText(/^Sort:/)).toHaveCount(0);
});

// @spec("LPAGE-08")
test("LPAGE-08: the rows-per-page select starts the line above the table and pages the items", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await open(page, "/local.html");
  await expect(firstCells(page)).toHaveText(FIRST_PAGE);
  await expect(pager(page)).toContainText("Showing 1 to 10 of 25 rows");
  const select = page.getByRole("combobox", { name: "rows per page" });
  // The label, the table's root, the search field's element and the region, read in one pass
  const read = await select.evaluate((element) => {
    const label = element.parentElement?.getBoundingClientRect();
    const field = document
      .querySelector('input[type="search"]')
      ?.parentElement?.getBoundingClientRect();
    const region = document
      .querySelector('[role="region"][aria-label="Items table"]')
      ?.getBoundingClientRect();
    const root = region && element.closest(".sdt")?.getBoundingClientRect();
    if (!label || !field || !region || !root) return null;
    const centre = (box: DOMRect) => (box.top + box.bottom) / 2;
    return {
      fromStart: Math.abs(label.left - root.left),
      offLine: Math.abs(centre(label) - centre(field)),
      aboveRegion: label.bottom <= region.top + 1,
    };
  });
  expect(read, "could not check: a box is missing").not.toBeNull();
  expect(read?.fromStart).toBeLessThanOrEqual(1);
  expect(read?.offLine).toBeLessThanOrEqual(1);
  expect(read?.aboveRegion).toBe(true);
  await expect(pager(page).getByRole("combobox")).toHaveCount(0);
  await select.selectOption("5");
  await expect(select).toHaveValue("5");
  await expect(firstCells(page)).toHaveText(names([1, 8, 15, 22, 4]));
  await expect(pager(page)).toContainText("Showing 1 to 5 of 25 rows");
});
