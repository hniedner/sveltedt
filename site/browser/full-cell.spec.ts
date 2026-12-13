// The full page's cell actions (spec/site.md FULL-15), on site/full.html: each Date cell holds, after the date, the link
// "Open rk" and the button "Actions for rk", which opens the page's own menu, a popover of two buttons. Each test ends
// with the policy listener's list read empty (the statement's last row).
import { expect, test, type Page } from "./fixture.ts";
import { listOf, open } from "./csp.ts";
import { tabKey } from "./reads.ts";
import { fullList } from "../src/full-list.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page) =>
  page.getByRole("link", { name: "Open r1", exact: true });
const actions = (page: Page) => button(page, "Actions for r1");
const menu = (page: Page) => page.locator("#menu-r1");
const isOpen = (page: Page) =>
  menu(page).evaluate((element) => element.matches(":popover-open"));

async function start(page: Page, path = "/full.html"): Promise<void> {
  await open(page, path);
  await expect(page.locator("table tbody tr").first()).toBeVisible();
}
async function openMenu(page: Page): Promise<void> {
  await actions(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => isOpen(page)).toBe(true);
}

// @spec("FULL-15")
test.describe("FULL-15, the full page's Date cells hold a link and the page's own menu", () => {
  test.afterEach(async ({ page }) => {
    const list = await listOf(page);
    expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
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
    await expect(
      page.getByRole("checkbox", { name: "Select r2", exact: true }),
    ).toBeFocused();
  });

  test('Enter on "Actions for r1": the menu open inside the viewport, then Tab through its two items', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await openMenu(page);
    const box = await menu(page).boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (box && viewport) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Show details of r1")).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Add r1 to selection")).toBeFocused();
  });

  test('Escape in the open menu: the menu closed, focus on "Actions for r1"', async ({
    page,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(page)).toBe(false);
    await expect(actions(page)).toBeFocused();
  });

  test('Enter on "Show details of r1": the details open, the menu closed, focus back; opened again it offers "Hide details of r1"', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(page)).toBe(false);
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

  test('Space on "Add r1 to selection": "Select r1" checked, the menu closed, focus back', async ({
    page,
    browserName,
  }) => {
    await start(page);
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press("Space");
    await expect.poll(() => isOpen(page)).toBe(false);
    await expect(actions(page)).toBeFocused();
    await expect(
      page.getByRole("checkbox", { name: "Select r1", exact: true }),
    ).toBeChecked();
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
      expect(await text()).toBe(before);
    }
    await openMenu(page);
    await page.keyboard.press(tabKey(browserName));
    const open = await text();
    await page.keyboard.press("a");
    await expect(button(page, "Show details of r1")).toBeFocused();
    expect(await isOpen(page)).toBe(true);
    expect(await text()).toBe(open);
    expect(await calls()).toEqual([]);
  });

  test.describe("the 320 view", () => {
    test.use({ viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 });
    test('"Open r1" half under Name, then Tab from "Details for r1": the link clear of Name', async ({
      page,
      browserName,
    }) => {
      await start(page);
      const name = page
        .locator("table tbody tr")
        .first()
        .locator(".sdt-sticky")
        .last();
      const region = page.getByRole("region", { name: "Trees table" });
      // Scroll the region so that the link's centre lies on Name's inline-end side
      await region.evaluate(
        (element, [nameRight, linkLeft, linkWidth]) => {
          element.scrollLeft += linkLeft + linkWidth / 2 - nameRight;
        },
        await Promise.all([
          name.evaluate((element) => element.getBoundingClientRect().right),
          link(page).evaluate(
            (element) => element.getBoundingClientRect().left,
          ),
          link(page).evaluate(
            (element) => element.getBoundingClientRect().width,
          ),
        ]),
      );
      const [nameRight, linkLeft] = await Promise.all([
        name.evaluate((element) => element.getBoundingClientRect().right),
        link(page).evaluate((element) => element.getBoundingClientRect().left),
      ]);
      expect(
        linkLeft,
        "could not check: the link is not under Name",
      ).toBeLessThan(nameRight - 2);
      await button(page, "Details for r1").evaluate((element: HTMLElement) =>
        element.focus({ preventScroll: true }),
      );
      await page.keyboard.press(tabKey(browserName));
      await expect(link(page)).toBeFocused();
      await expect
        .poll(async () => {
          const [right, left] = await Promise.all([
            name.evaluate((element) => element.getBoundingClientRect().right),
            link(page).evaluate(
              (element) => element.getBoundingClientRect().left,
            ),
          ]);
          return left - right;
        })
        .toBeGreaterThanOrEqual(-1);
    });
  });
});
