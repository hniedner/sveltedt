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

const table = (page: Page) => page.getByRole("table", { name: /^Items/ });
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

// The search option of #1738: "Match", by meaning or by words, declared only where the server has search by meaning.
// By words the page's stand-in finds no name holding "greek letters"; by meaning the recorded answers rank the rows
const match = (page: Page) =>
  page.getByRole("combobox", { name: "Match", exact: true });
const caption = (page: Page) => table(page).locator("caption");

test("Match by words sends the words mode and Match by meaning the ranked request again; the select keeps focus, and the caption says best match first only by meaning", async ({
  page,
}) => {
  await openRanked(page);
  await expect(match(page)).toHaveValue("meaning");
  await expect(caption(page)).toContainText("Items, best match first");
  // Focused first, as a user's choice is: the request and its answer leave focus on the select
  await match(page).focus();
  await match(page).selectOption("words");
  await expect(table(page)).toContainText("No matching rows.");
  await expect(match(page)).toBeFocused();
  await expect(match(page)).toHaveValue("words");
  await expect(caption(page)).not.toContainText("best match first");
  await match(page).selectOption("meaning");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await expect(match(page)).toBeFocused();
  await expect(caption(page)).toContainText("Items, best match first");
  await expectNoPolicyBreak(page);
});

test("a change of Match returns to the ranked order from a sort by name, and its count is spoken", async ({
  page,
}) => {
  await openRanked(page);
  await nameButton(page).click();
  await expect(firstCells(page)).toHaveText(BY_NAME);
  await match(page).selectOption("words");
  await expect(table(page)).toContainText("No matching rows.");
  await match(page).selectOption("meaning");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await expect(table(page).locator("th[aria-sort]")).toHaveCount(0);
  await expect(page.locator('[aria-live="polite"]:not([role])')).toHaveText(
    "Showing 1 to 3 of 3 rows (filtered from 10 total rows)",
  );
});

test("text typed and not applied stays when Match changes, and goes out on Enter by the new mode", async ({
  page,
}) => {
  await openRanked(page);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("beta");
  await match(page).selectOption("words");
  await expect(table(page)).toContainText("No matching rows.");
  await expect(search).toHaveValue("beta");
  await search.press("Enter");
  await expect(firstCells(page)).toHaveText(["Beta"]);
});

test("Reset table restores Match by meaning with the starting order", async ({
  page,
}) => {
  await openRanked(page);
  await match(page).selectOption("words");
  await expect(table(page)).toContainText("No matching rows.");
  await page.getByRole("button", { name: "Reset table" }).click();
  await expect(match(page)).toHaveValue("meaning");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
});

test("Cancel during a change of Match returns the select to meaning with the rows on screen", async ({
  page,
}) => {
  await page.clock.install();
  await open(page, "/ranked.html?delay=60000");
  await page.clock.runFor(60_000);
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await match(page).selectOption("words");
  await expect(match(page)).toHaveValue("words");
  // The still-loading text, and Cancel with it, shows 5 s after the indicator appears
  await page.clock.runFor(6000);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await expect(match(page)).toHaveValue("meaning");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await page.clock.runFor(60_000);
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
});

test("the caption says best match first only once the rows on screen stand in that order", async ({
  page,
}) => {
  await page.clock.install();
  await open(page, "/ranked.html?delay=60000");
  await page.clock.runFor(60_000);
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await match(page).selectOption("words");
  await expect(table(page)).toHaveAttribute("aria-busy", "true");
  await expect(caption(page)).toContainText("best match first");
  await page.clock.runFor(60_000);
  await expect(table(page)).toContainText("No matching rows.");
  await expect(caption(page)).not.toContainText("best match first");
  await match(page).selectOption("meaning");
  await expect(table(page)).toHaveAttribute("aria-busy", "true");
  await expect(caption(page)).not.toContainText("best match first");
  await page.clock.runFor(60_000);
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await expect(caption(page)).toContainText("best match first");
});

test("without search by meaning on the server (?semantic=off) there is no Match select, and the request is the ranked one as before", async ({
  page,
}) => {
  await open(page, "/ranked.html?semantic=off");
  await expect(firstCells(page)).toHaveText(BEST_FIRST);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expectNoPolicyBreak(page);
});

test("the Match select stays beside the search field while the field shows its text-too-long alert", async ({
  page,
}) => {
  await openRanked(page);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("x".repeat(256));
  await expect(page.getByRole("alert")).toContainText("255");
  await expect(match(page)).toBeVisible();
  await expect(match(page)).toHaveValue("meaning");
});

test("with no search text a press on Name orders the rows by name too", async ({
  page,
}) => {
  await openRanked(page);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("");
  await search.press("Enter");
  await nameButton(page).click();
  await expect(nameHeader(page)).toHaveAttribute("aria-sort", "ascending");
  await expect(firstCells(page)).toHaveText(BY_NAME);
});
