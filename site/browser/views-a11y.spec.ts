// The views statements of spec/table.md section 16 on the full page (spec/site.md FULL-01): every feature on, 30 rows,
// no dialog open unless a test opens one. This part: the focus indicator of every control (A11Y-45). The pointer
// targets' size, the clipping check, the spacing view, right to left and the loading states come later.
import { expect, test, type Page } from "./fixture.ts";
import { tabKey } from "./reads.ts";
import { walk } from "./tab-walk.ts";

const DEFAULT = { viewport: { width: 1280, height: 800 } };

// The dialogs: the text filter's, the categorical filter's and the column chooser
const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

async function start(page: Page): Promise<void> {
  await page.goto("/full.html");
  await expect(page.locator("table tbody tr")).toHaveCount(30);
}

const trigger = (page: Page, name: (typeof DIALOGS)[number]) =>
  page.getByRole("button", { name, exact: true });

// The page's walks run through the page's main element: the table and its pager (a `Pagination`, outside the table's
// root), each control of the package
// @spec("A11Y-45")
test.describe("A11Y-45: every control but the region shows a visible focus indicator when focused by keyboard", () => {
  test.use(DEFAULT);

  test("plain rows: Tab through every control", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.locator("h1").click();
    expect(await walk(page, page.locator("main"), tabKey(browserName))).toEqual(
      { failures: [], missed: [] },
    );
  });

  // The walk's list of controls to reach holds the selected row's box and details button
  test("the first row selected: Tab through every control", async ({
    page,
    browserName,
  }) => {
    await start(page);
    const box = page.getByRole("checkbox", { name: "Select r1", exact: true });
    await box.check();
    await expect(box).toBeChecked();
    await page.locator("h1").click();
    expect(await walk(page, page.locator("main"), tabKey(browserName))).toEqual(
      { failures: [], missed: [] },
    );
    await expect(box).toBeChecked();
  });

  for (const name of DIALOGS)
    test(`the dialog of "${name}" open: Tab through its controls`, async ({
      page,
      browserName,
    }) => {
      await start(page);
      await trigger(page, name).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // Opening moves focus into the dialog; a walk started before that would Tab away from the trigger
      await expect
        .poll(() =>
          dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);
      expect(await walk(page, dialog, tabKey(browserName))).toEqual({
        failures: [],
        missed: [],
      });
    });
});
