// The example page against the site's own server, in each engine of playwright.config.ts:
// the table the README shows, the staff in the order of their names under the light example token set.
import { expect, test, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { axeClean, settled } from "./reads.ts";

const FIRST_PAGE = [
  "Aiko Ashford",
  "Aiko Ellison",
  "Aiko Lindqvist",
  "Amara Dalton",
  "Amara Kimura",
  "Amara Okafor",
  "Ben Castillo",
  "Ben Haddad",
  "Ben Novak",
  "Carlos Brooks",
];

const table = (page: Page) => page.getByRole("table", { name: "Staff" });
// The "Name" cells of the body rows, in order: each row's first cell
const firstCells = (page: Page) =>
  table(page).locator("tbody tr").locator("td:first-child");

// @spec("EXPAGE-01")
test("EXPAGE-01: the example page shows the first 10 staff by name, under the light token set, with no data request", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      requests.push(request.url());
  });
  await open(page, "/example.html");
  await expect(table(page).locator("thead th")).toHaveText([
    /Name/,
    /Position/,
    /Office/,
    /Age/,
    /Start date/,
    /Salary/,
  ]);
  await expect(firstCells(page)).toHaveText(FIRST_PAGE);
  await expect(table(page).locator("tbody tr").first()).toContainText(
    "$48,000",
  );
  await expect(
    page.getByRole("navigation", { name: "Staff pages" }),
  ).toContainText("Showing 1 to 10 of 48 rows");
  const surface = await page
    .locator(".sdt")
    .evaluate((root) =>
      getComputedStyle(root).getPropertyValue("--sdt-surface").trim(),
    );
  expect(surface).toBe("#fff");
  await settled(page);
  expect(requests).toEqual([]);
});

// @spec("EXPAGE-02")
test("EXPAGE-02: the example page raises no axe violation, opened and after a press on Salary", async ({
  page,
}, testInfo) => {
  await open(page, "/example.html");
  await expect(firstCells(page)).toHaveText(FIRST_PAGE);
  const opened = await axeClean(page, testInfo, "color-contrast");
  expect(opened.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
  await table(page)
    .getByRole("button", { name: /^Salary/ })
    .click();
  await expect(firstCells(page).first()).toHaveText("Aiko Ashford");
  await expect(firstCells(page).nth(1)).toHaveText("Amara Kimura");
  await expect(firstCells(page).nth(2)).toHaveText("Ben Castillo");
  const sorted = await axeClean(page, testInfo, "color-contrast");
  expect(sorted.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
});
