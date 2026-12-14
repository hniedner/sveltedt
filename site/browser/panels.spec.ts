// The panels page's statements (spec/site.md section 9), against site/panels.html: a button in the actions snippet
// that opens a panel in the panels snippet, reached and pressed by keyboard.
import { expect, test, type Page } from "./fixture.ts";
import { tabKey } from "./reads.ts";

const toggle = (page: Page) =>
  page.getByRole("button", { name: "Advanced search" });
// The element the toggle's aria-controls names, read from the attribute so the test follows what the button says
async function panel(page: Page) {
  await expect(
    toggle(page),
    "could not check: the toggle has no aria-controls",
  ).toHaveAttribute("aria-controls", /./);
  const id = await toggle(page).getAttribute("aria-controls");
  return page.locator(`[id="${id}"]`);
}
// The panel hidden: in the document, so aria-controls names an element, and not shown
async function expectHidden(page: Page): Promise<void> {
  await expect(await panel(page)).toBeAttached();
  await expect(await panel(page)).toBeHidden();
}
// Opens the page and moves focus to the toggle with the key that moves to the next stop: past the table's skip link
// (A11Y-36), the toggle
async function tabToToggle(page: Page, browserName: string): Promise<void> {
  await page.goto("/panels.html");
  await expect(page.getByRole("region", { name: "Items table" })).toBeVisible();
  expect(
    await page.evaluate(() => document.activeElement === document.body),
    "could not check: focus is not on the body",
  ).toBe(true);
  await page.keyboard.press(tabKey(browserName));
  await expect(
    page.getByRole("link", { name: "Skip past table" }),
    "could not check: the skip link is not the first stop",
  ).toBeFocused();
  await page.keyboard.press(tabKey(browserName));
  await expect(toggle(page)).toBeFocused();
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
  await expectHidden(page);
}

// @spec("PANEL-01")
test.describe("PANEL-01, Enter and Space on the toggle show and hide its panel", () => {
  for (const key of ["Enter", "Space"])
    test(`${key} shows the panel, then hides it`, async ({
      page,
      browserName,
    }) => {
      await tabToToggle(page, browserName);
      await page.keyboard.press(key);
      await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
      await expect(await panel(page)).toBeVisible();
      await expect(toggle(page)).toBeFocused();
      await page.keyboard.press(key);
      await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
      await expectHidden(page);
      await expect(toggle(page)).toBeFocused();
    });
});

// @spec("PANEL-02")
test.describe("PANEL-02, the panel's Close puts focus back on the toggle", () => {
  for (const key of ["Enter", "Space"])
    test(`${key} on Close`, async ({ page, browserName }) => {
      await tabToToggle(page, browserName);
      await page.keyboard.press("Enter");
      await expect(await panel(page)).toBeVisible();
      await page.keyboard.press(tabKey(browserName));
      const close = (await panel(page)).getByRole("button", { name: "Close" });
      await expect(
        close,
        "could not check: Close is not the next stop",
      ).toBeFocused();
      await page.keyboard.press(key);
      await expectHidden(page);
      await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
      await expect(toggle(page)).toBeFocused();
    });
});
