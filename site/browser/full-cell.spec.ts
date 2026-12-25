// The full page's cell actions (FULL-15), on site/full.html: each Date cell holds, after the date, the link
// "Open rk" and the button "Actions for rk", which opens the page's own menu, a popover of two buttons. The menu is
// read through its items: an open popover's buttons are visible, a closed one's are not. Each test ends with the policy
// listener's list read empty (the statement's last row).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { settled, tabKey } from "./reads.ts";
import { fullList } from "../src/full-list.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page) =>
  page.getByRole("link", { name: "Open r1", exact: true });
const actions = (page: Page) => button(page, "Actions for r1");
const showDetails = (page: Page) => button(page, "Show details of r1");
const addToSelection = (page: Page) => button(page, "Add r1 to selection");
const rowBox = (page: Page, id: string) =>
  page.getByRole("checkbox", { name: `Select ${id}`, exact: true });

async function start(page: Page, path = "/full.html"): Promise<void> {
  await open(page, path);
  await expect(page.locator("table tbody tr").first()).toBeVisible();
}
async function openMenu(page: Page): Promise<void> {
  await actions(page).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: /^(Show|Hide) details of r1$/ }),
  ).toBeVisible();
}
// The topmost element at the centre of `item` is the item: nothing, the region's clip included, covers it
const onTop = (item: Locator) =>
  item.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return (
      document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      ) === element
    );
  });

// @spec("FULL-15")
test.describe("FULL-15, the full page's Date cells hold a link and the page's own menu", () => {
  test.afterEach(async ({ page }) => {
    await expectNoPolicyBreak(page);
  });

  test('Tab from "Details for r1": "Open r1", then "Actions for r1", then "Select r2"', async ({
    page,
    browserName,
  }) => {
    await start(page, "/full.html?pageSize=3");
    await button(page, "Details for r1").focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(link(page)).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(actions(page)).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(rowBox(page, "r2")).toBeFocused();
  });

  test('Enter on "Actions for r1": the menu open, wholly inside the viewport and on top, then Tab through its two items', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await expect(showDetails(page)).toBeHidden();
    await openMenu(page);
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    for (const item of [showDetails(page), addToSelection(page)]) {
      await expect(item).toBeVisible();
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      if (box && viewport) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      }
      await expect.poll(() => onTop(item)).toBe(true);
    }
    await page.keyboard.press(tabKey(browserName));
    await expect(showDetails(page)).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(addToSelection(page)).toBeFocused();
  });

  test('Escape in the open menu: the menu closed, focus on "Actions for r1"', async ({
    page,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press("Escape");
    await expect(showDetails(page)).toBeHidden();
    await expect(actions(page)).toBeFocused();
  });

  test('Enter on "Show details of r1": the details open, the menu closed, focus back; opened again it offers "Hide details of r1"', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await expect(showDetails(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(showDetails(page)).toBeHidden();
    await expect(actions(page)).toBeFocused();
    await expect(button(page, "Details for r1")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const [r1] = fullList;
    await expect(
      page.getByText(`${r1?.name}, ${r1?.code}, ${r1?.date}`),
    ).toBeVisible();
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Hide details of r1")).toBeFocused();
  });

  test('Space on "Add r1 to selection": "Select r1" checked, the menu closed, focus back; then Space on "Remove r1 from selection" clears it', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press(tabKey(browserName));
    await expect(addToSelection(page)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(addToSelection(page)).toBeHidden();
    await expect(actions(page)).toBeFocused();
    await expect(rowBox(page, "r1")).toBeChecked();
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press(tabKey(browserName));
    const remove = button(page, "Remove r1 from selection");
    await expect(remove).toBeFocused();
    await page.keyboard.press("Space");
    await expect(remove).toBeHidden();
    await expect(actions(page)).toBeFocused();
    await expect(rowBox(page, "r1")).not.toBeChecked();
  });

  test('"a" on "Open r1", on "Actions for r1" and on the open menu\'s first item: nothing changes, the menu stays open', async ({
    page,
    browserName,
  }) => {
    await start(page);
    const text = () => page.evaluate(() => document.body.innerText);
    const calls = () =>
      page.evaluate(() => [
        ...(window as unknown as { __calls: string[] }).__calls,
      ]);
    const before = await text();
    for (const target of [link(page), actions(page)]) {
      await target.focus();
      await page.keyboard.press("a");
      await expect(target).toBeFocused();
      await settled(page);
      await expect(readOnce(text)).resolves.toBe(before);
    }
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await expect(showDetails(page)).toBeFocused();
    const whileOpen = await text();
    await page.keyboard.press("a");
    await expect(showDetails(page)).toBeFocused();
    await expect(showDetails(page)).toBeVisible();
    await settled(page);
    await expect(readOnce(text)).resolves.toBe(whileOpen);
    await expect(readOnce(calls)).resolves.toEqual([]);
  });

  test.describe("the 340 view", () => {
    // 1360 by 1024 at 400 % zoom: at 320 px Name lets go, past 70 % of the width
    test.use({ viewport: { width: 340, height: 256 }, deviceScaleFactor: 4 });
    test('"Open r1" half under Name, then Tab from "Details for r1": the link clear of Name', async ({
      page,
      browserName,
    }) => {
      await start(page);
      // r1's Name cell, the third of its row after the box and details cells (FULL-01)
      const name = page
        .locator("table tbody tr")
        .first()
        .locator(":scope > td, :scope > th")
        .nth(2);
      await expect(name).toHaveText(fullList[0]?.name ?? "");
      const right = (target: Locator) =>
        target.evaluate((element) => element.getBoundingClientRect().right);
      const left = (target: Locator) =>
        target.evaluate((element) => element.getBoundingClientRect().left);
      const width = (target: Locator) =>
        target.evaluate((element) => element.getBoundingClientRect().width);
      // Scroll the region so that the link's centre lies on Name's inline-end side
      const shift =
        (await left(link(page))) +
        (await width(link(page))) / 2 -
        (await right(name));
      await page
        .getByRole("region", { name: "Trees table" })
        .evaluate((element, by) => {
          element.scrollLeft += by;
        }, shift);
      await expect
        .poll(
          async () => (await right(name)) - 2 - (await left(link(page))),
          "could not check: the link is not under Name",
        )
        .toBeGreaterThan(0);
      await button(page, "Details for r1").evaluate((element: HTMLElement) =>
        element.focus({ preventScroll: true }),
      );
      await page.keyboard.press(tabKey(browserName));
      await expect(link(page)).toBeFocused();
      await expect
        .poll(async () => (await left(link(page))) - (await right(name)))
        .toBeGreaterThanOrEqual(-1);
    });
  });
});
