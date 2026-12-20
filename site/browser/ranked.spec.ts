// The ranked search page (#1732), in each engine of playwright.config.ts: the server guide's ranked-search recipe
// against datatables-backend 1.6.0's recorded answers to a ranked list of row keys. The page's transport answers only
// a request equal to a recorded one and rejects any other, so rows on screen also prove the request sent: the
// list's order is recorded for the request with no order (`order: []`), the order by name for the request ordered by
// name ascending.
import { expect, test, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { settled } from "./reads.ts";

// "greek letters" ranks r07, r03, r99, r01; r99 is no row
const BEST_FIRST = ["Epsilon", "Gamma", "Beta"];
const BY_NAME = ["Beta", "Epsilon", "Gamma"];

const table = (page: Page) =>
  page.getByRole("table", { name: /^Items, best match first until sorted/ });
const firstCells = (page: Page) =>
  table(page).locator("tbody tr").locator(":scope > :first-child");
const nameHeader = (page: Page) =>
  table(page).getByRole("columnheader", { name: /^Name/ });
const nameButton = (page: Page) =>
  table(page).getByRole("button", { name: "Name", exact: true });
const pager = (page: Page) =>
  page.getByRole("navigation", { name: "Ranked items pages" });

// The page opened, with its first answer shown: the search sent with no order, its rows best first
async function openRanked(page: Page): Promise<void> {
  await open(page, "/ranked.html");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
}

test("a search sent with no order shows the rows in the ranked list's order, and no header claims an order", async ({
  page,
}) => {
  await openRanked(page);
  await expect(table(page).locator("th[aria-sort]")).toHaveCount(0);
  await expect(pager(page)).toContainText(
    "Showing 1 to 3 of 3 rows (filtered from 10 total rows)",
  );
  await expectNoPolicyBreak(page);
});

for (const by of ["pointer", "keyboard"] as const) {
  test(`by ${by}: a press on Name orders the rows by name, and the press past its one direction returns them to the ranked order`, async ({
    page,
  }) => {
    await openRanked(page);
    const press = async () => {
      if (by === "pointer") await nameButton(page).click();
      else {
        await nameButton(page).focus();
        await page.keyboard.press("Enter");
      }
    };
    await press();
    await expect(firstCells(page)).toHaveText(BY_NAME);
    await expect(nameHeader(page)).toHaveAttribute("aria-sort", "ascending");
    await press();
    await expect(firstCells(page)).toHaveText(BEST_FIRST);
    await expect(table(page).locator("th[aria-sort]")).toHaveCount(0);
    await settled(page);
    await expectNoPolicyBreak(page);
  });
}

test("a new search text is sent only on Enter and clears the order: a list with no key shows no matching row, and the next text its rows best first", async ({
  page,
}) => {
  // The page's clock, so the search delay can be run past at once
  await page.clock.install();
  await openRanked(page);
  await nameButton(page).click();
  await expect(firstCells(page)).toHaveText(BY_NAME);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("nothing alike");
  // searchOnEnter: the text alone sends nothing, even well past the search delay (400 ms by default)
  await page.clock.runFor(1000);
  await settled(page);
  await expect(firstCells(page)).toHaveText(BY_NAME);
  await search.press("Enter");
  await expect(table(page)).toContainText("No matching rows.");
  await expect(pager(page)).toContainText("(filtered from 10 total rows)");
  await expect(table(page).locator("th[aria-sort]")).toHaveCount(0);
  await search.fill("greek letters");
  await search.press("Enter");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await expect(table(page).locator("th[aria-sort]")).toHaveCount(0);
  await expectNoPolicyBreak(page);
});
