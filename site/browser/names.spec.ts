// The accessible names the component gives its own controls are unique within it (spec/table.md A11Y-44), on
// site/full.html with every dialog opened in turn. Read per role: a chooser box shares its column's label with the
// column's sort button (COL-02), and a screen reader's list of controls says the role with the name. The page's
// Pagination is a component of its own, after the table's root: its names are not the table's and are not read.
import { expect, test, type Page } from "@playwright/test";
import { openBy, settled } from "./reads.ts";

const ROLES =
  "button|link|checkbox|searchbox|textbox|combobox|spinbutton|separator";
// One line of an ARIA snapshot: `- button "Name"`, or the whole entry in single quotes where YAML needs it (a colon
// in the name, among others), with each of its own single quotes doubled
const LINE = new RegExp(`^\\s*- '?(${ROLES}) "((?:[^"\\\\]|\\\\.)*)"`);
// The names the application gives (selection.name, detailName, the categorical options' labels), which A11Y-44
// leaves out
const APPLICATION = /^(Select r\d+|Details for r\d+|K-\d)$/;

// Every control of the table's root as "role name", the names the application gives left out
async function controls(page: Page): Promise<string[]> {
  const snapshot = await page.locator("main > .sdt").ariaSnapshot();
  return snapshot.split("\n").flatMap((line) => {
    const quoted = /^\s*- '/.test(line);
    const match = LINE.exec(quoted ? line.replaceAll("''", "'") : line);
    if (!match) return [];
    const name = JSON.parse(`"${match[2]}"`) as string;
    return APPLICATION.test(name) ? [] : [`${match[1]} ${name}`];
  });
}

// The row's own controls are among those read (else the row would hold trivially), and none is read twice
async function expectUnique(
  page: Page,
  row: string,
  held: string[],
): Promise<void> {
  const found = await controls(page);
  expect(found, `could not check: ${row}`).toEqual(
    expect.arrayContaining(held),
  );
  const twice = found.filter((entry, index) => found.indexOf(entry) !== index);
  expect(twice, row).toEqual([]);
}

// A text and a categorical filter applied (two badges and "Clear column filters"), the first row's details open
// and the page selected
async function everything(page: Page): Promise<void> {
  await page.goto("/full.html?pageSize=3");
  await page.getByRole("button", { name: "Filter Name", exact: true }).click();
  await page.getByLabel("Filter Name text").fill("a");
  await page.keyboard.press("Escape");
  await openBy(page.getByRole("button", { name: "Filter Code", exact: true }));
  await page.getByRole("checkbox", { name: "K-2", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /^Clear filter (Name|Code)/ }),
    "could not check: no two badges",
  ).toHaveCount(2);
  // The filter empties the live count for A11Y-05's 400 ms: wait for the pager's line it then says (A11Y-53)
  await expect(page.locator('[aria-live="polite"]:not([role])')).toHaveText(
    /^Showing .+ of .+ rows?/,
  );
  await settled(page);
  await page
    .getByRole("button", { name: /^Details for / })
    .first()
    .click();
  await page
    .getByRole("checkbox", { name: "Select all rows on this page" })
    .check();
  await expect(
    page.getByRole("button", { name: /^Details for / }).first(),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("checkbox", { name: /^Select r/ }).first(),
  ).toBeChecked();
}

// @spec("A11Y-44")
test.describe("A11Y-44, the names the component gives its own controls are unique within it", () => {
  test("the table as served", async ({ page }) => {
    await page.goto("/full.html");
    await expect(page.getByRole("button", { name: "Columns" })).toBeVisible();
    await expectUnique(page, "as served", [
      "link Skip past table",
      "button Reset table",
      "searchbox Search",
      "separator Name width",
      "checkbox Select all rows on this page",
    ]);
  });

  test("filters applied, a row's details open, the page selected", async ({
    page,
  }) => {
    await everything(page);
    await expectUnique(page, "filtered, details open, selected", [
      "button Clear filter Name: contains “a”",
      "button Clear filter Code: K-2",
      "button Clear column filters",
    ]);
  });

  // "Filter Code" holds only the application's option labels; its row holds its opener
  for (const [name, held] of [
    ["Filter Name", ["searchbox Filter Name text"]],
    ["Filter Code", ["button Filter Code"]],
    ["Columns", ["checkbox Name", "button More actions Date"]],
  ] as const)
    test(`the dialog of "${name}" open`, async ({ page }) => {
      await everything(page);
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator(":popover-open input:focus")).toHaveCount(1);
      await expectUnique(page, `"${name}" open`, [...held]);
    });

  for (const label of ["Name", "Code", "Date"])
    test(`the chooser open with the line of "More actions ${label}" open`, async ({
      page,
    }) => {
      await everything(page);
      await openBy(page.getByRole("button", { name: "Columns", exact: true }));
      await page
        .getByRole("button", { name: `More actions ${label}`, exact: true })
        .click();
      await expect(
        page
          .getByRole("button", { name: `Wider ${label}`, exact: true })
          .first(),
        "could not check: the line is not open",
      ).toBeVisible();
      await expectUnique(page, `"More actions ${label}" open`, [
        `button Wider ${label}`,
      ]);
    });

  for (const [status, button] of [
    ["loading", "Cancel"],
    ["stopped", "Try again"],
  ] as const)
    test(`${status}, with "${button}"`, async ({ page }) => {
      await page.goto(`/full.html?status=${status}`);
      // "Cancel" shows once loading has run long enough (STATE-17)
      await expect(
        page.getByRole("button", { name: button, exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      await expectUnique(page, status, [`button ${button}`]);
    });
});
