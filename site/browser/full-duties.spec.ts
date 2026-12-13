// The full page's Shift range, its row and cell class rules and its footer row (spec/site.md section 6: FULL-10 to
// FULL-12), on site/full.html: the second fixed list (site/src/full-list.ts), a box and a details column before Name.
import { expect, test, type Locator, type Page } from "./fixture.ts";

const bodyRows = (page: Page) => page.locator("table tbody tr");
const box = (page: Page, id: string) =>
  page.getByRole("checkbox", { name: `Select ${id}`, exact: true });
// The row whose box is named for `id`; its data cells (Name, Code, Date) follow the box and details columns
const rowOf = (page: Page, id: string) =>
  bodyRows(page).filter({ has: box(page, id) });
const cellsOf = (row: Locator) => row.locator(":scope > td, :scope > th");
const NAME = 2;
const DATE = 4;

// The press of a row's box itself (Firefox forwards a Shift-click only on the box), with Shift or without
async function press(page: Page, id: string, shift = false): Promise<void> {
  await box(page, id).click(shift ? { modifiers: ["Shift"] } : {});
}
// The selected rows, read from the checked row boxes
async function expectSelected(page: Page, ids: string[]): Promise<void> {
  for (const id of ids) await expect(box(page, id)).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: /^Select r\d+$/, checked: true }),
  ).toHaveCount(ids.length);
}

// @spec("FULL-10")
test.describe("FULL-10, a press of a row's box with Shift selects the range from the anchor", () => {
  test("r3, Shift r6: r3 to r6", async ({ page }) => {
    await page.goto("/full.html");
    await press(page, "r3");
    await press(page, "r6", true);
    await expectSelected(page, ["r3", "r4", "r5", "r6"]);
  });

  test("r6, Shift r3: r3 to r6", async ({ page }) => {
    await page.goto("/full.html");
    await press(page, "r6");
    await press(page, "r3", true);
    await expectSelected(page, ["r3", "r4", "r5", "r6"]);
  });

  test("r3, Shift r6, Shift r4: r4 to r6 are cleared", async ({ page }) => {
    await page.goto("/full.html");
    await press(page, "r3");
    await press(page, "r6", true);
    await press(page, "r4", true);
    await expectSelected(page, ["r3"]);
  });

  test("r3, r6, r3, Shift r5: r3 to r6 (the anchor is r3, though its press cleared it)", async ({
    page,
  }) => {
    await page.goto("/full.html");
    await press(page, "r3");
    await press(page, "r6");
    await press(page, "r3");
    await press(page, "r5", true);
    await expectSelected(page, ["r3", "r4", "r5", "r6"]);
  });

  test("Shift r4 with no anchor: r4 only", async ({ page }) => {
    await page.goto("/full.html");
    await press(page, "r4", true);
    await expectSelected(page, ["r4"]);
  });

  test("Name ascending, r1, Shift r13: the rows shown between them", async ({
    page,
  }) => {
    await page.goto("/full.html");
    const header = page.getByRole("columnheader", { name: /^Name/ });
    await header.getByRole("button", { name: /^Name/ }).click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    // The rows shown in the sorted order before the presses: Ash is r1, r2, r13
    await expect(
      bodyRows(page)
        .nth(2)
        .filter({ has: box(page, "r13") }),
    ).toHaveCount(1);
    await press(page, "r1");
    await press(page, "r13", true);
    await expectSelected(page, ["r1", "r2", "r13"]);
  });

  test("pageSize=3, r2, the next page, Shift r5: r2 and r5", async ({
    page,
  }) => {
    await page.goto("/full.html?pageSize=3");
    await press(page, "r2");
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await expect(box(page, "r5")).toBeVisible();
    await press(page, "r5", true);
    // r2 is on the page before: the one row shown that is checked is r5
    await expect(
      page.getByRole("checkbox", { name: /^Select r\d+$/, checked: true }),
    ).toHaveCount(1);
    await expect(box(page, "r5")).toBeChecked();
    await expect(box(page, "r4")).not.toBeChecked();
    await page
      .getByRole("button", { name: "Previous page", exact: true })
      .click();
    await expectSelected(page, ["r2"]);
  });
});

// @spec("FULL-11")
test.describe("FULL-11, rowClass italicises the Oak rows and cellClass underlines the Date cells of 1 to 7 April", () => {
  const OAK = ["r3", "r14", "r23"];
  const APRIL_1_TO_7 = ["r30", "r13", "r26", "r9", "r22", "r5", "r18"];

  for (const id of OAK)
    test(`${id} (Oak): every data cell is italic`, async ({ page }) => {
      await page.goto("/full.html");
      const cells = cellsOf(rowOf(page, id));
      for (const at of [2, 3, 4])
        await expect(cells.nth(at)).toHaveCSS("font-style", "italic");
    });

  test("r1 (Ash): no data cell is italic", async ({ page }) => {
    await page.goto("/full.html");
    const cells = cellsOf(rowOf(page, "r1"));
    for (const at of [2, 3, 4])
      await expect(cells.nth(at)).not.toHaveCSS("font-style", "italic");
  });

  for (const id of APRIL_1_TO_7)
    test(`${id} (1 to 7 April): the Date cell is underlined, the Name and Code cells are not`, async ({
      page,
    }) => {
      await page.goto("/full.html");
      const cells = cellsOf(rowOf(page, id));
      await expect(cells.nth(DATE)).toHaveCSS(
        "text-decoration-line",
        "underline",
      );
      for (const at of [NAME, NAME + 1])
        await expect(cells.nth(at)).not.toHaveCSS(
          "text-decoration-line",
          "underline",
        );
    });

  test("r1 (8 April): the Date cell is not underlined", async ({ page }) => {
    await page.goto("/full.html");
    await expect(cellsOf(rowOf(page, "r1")).nth(DATE)).not.toHaveCSS(
      "text-decoration-line",
      "underline",
    );
  });
});

// @spec("FULL-12")
test.describe("FULL-12, the full page ends its table with a footer row holding April 2026 under Date", () => {
  // Each URL with the first row it shows, so the page asked for is the one read
  for (const { url, first } of [
    { url: "/full.html", first: "r1" },
    { url: "/full.html?pageSize=3&page=2", first: "r4" },
  ])
    test(`${url}: one footer row, "April 2026" under Date, the other cells empty`, async ({
      page,
    }) => {
      await page.goto(url);
      await expect(
        bodyRows(page)
          .first()
          .filter({ has: box(page, first) }),
      ).toHaveCount(1);
      const row = page.locator("table tfoot tr");
      await expect(row).toHaveCount(1);
      const cells = cellsOf(row);
      await expect(cells).toHaveCount(5);
      await expect(cells.nth(DATE)).toHaveText("April 2026");
      for (const at of [0, 1, 2, 3]) await expect(cells.nth(at)).toHaveText("");
    });
});
