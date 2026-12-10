// The "Skip past table" link of spec/table.md section 16 (A11Y-36, A11Y-48, A11Y-46): on site/table.html for its
// place before the snippets' controls, and on the full page (spec/site.md FULL-01), whose `Pagination` follows the
// table, for where its press leaves focus and how it shows.
import { expect, test, type Page } from "./fixture.ts";
import { open } from "./csp.ts";
import { tabKey } from "./reads.ts";

const skip = (page: Page) =>
  page.getByRole("link", { name: "Skip past table", exact: true });

// The text of the link or button that has focus, or "the body"
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (element === null || element === document.body) return "the body";
    return (element.textContent ?? "").trim();
  });

// The full page with its 30 rows, focus on the heading before the table, the pointer outside the component
async function full(page: Page): Promise<void> {
  await open(page, "/full.html");
  await expect(page.locator("table tbody tr")).toHaveCount(30);
  await page.locator("h1").click();
  await page.mouse.move(0, 0);
}

// @spec("A11Y-36")
test.describe("A11Y-36, the skip link is the component's first focusable element", () => {
  test('Tab from before the component: "Skip past table", then "All orders", then "Export"', async ({
    page,
    browserName,
  }) => {
    await open(page, "/table.html?cols=2&rows=2&heading");
    await expect(page.getByRole("button", { name: "Export" })).toBeVisible();
    expect(
      await focused(page),
      "could not check: focus is not on the body",
    ).toBe("the body");
    const reached: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press(tabKey(browserName));
      reached.push(await focused(page));
    }
    expect(reached).toEqual(["Skip past table", "All orders", "Export"]);
  });
});

// @spec("A11Y-48")
test.describe("A11Y-48, the skip link moves focus to a target at the end of the table that only script can focus", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("Enter: focus on the target after the region, then Tab to the first control after the component; the URL and history unchanged", async ({
    page,
    browserName,
  }) => {
    await full(page);
    const before = await page.evaluate(() => ({
      hash: location.hash,
      length: history.length,
    }));
    await page.keyboard.press(tabKey(browserName));
    await expect(skip(page)).toBeFocused();
    await page.keyboard.press("Enter");
    const target = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const root = document.querySelector(".sdt");
      const region = root?.querySelector('[role="region"]');
      return {
        tabindex: element.getAttribute("tabindex"),
        inside: !!root?.contains(element) && element !== root,
        afterRegion:
          !!region &&
          !!(
            region.compareDocumentPosition(element) &
            Node.DOCUMENT_POSITION_FOLLOWING
          ) &&
          !region.contains(element),
        holds: element.querySelectorAll("*").length,
      };
    });
    expect(target).toEqual({
      tabindex: "-1",
      inside: true,
      afterRegion: true,
      holds: 0,
    });
    expect(
      await page.evaluate(() => ({
        hash: location.hash,
        length: history.length,
      })),
    ).toEqual(before);
    // The first focusable element after the component: the pager's first control
    const first = page
      .getByRole("navigation", { name: "Trees pages" })
      .locator("button, select, input, a[href]")
      .first();
    await expect(
      first,
      "could not check: no control in the pager",
    ).toBeVisible();
    await page.keyboard.press(tabKey(browserName));
    await expect(first).toBeFocused();
  });
});

// The link's box and the computed properties A11Y-46 reads
const look = (page: Page) =>
  skip(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      width: box.width,
      height: box.height,
      inside:
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= innerWidth &&
        box.bottom <= innerHeight,
      clip: style.clip,
      clipPath: style.clipPath,
      opacity: style.opacity,
    };
  });

// @spec("A11Y-46")
test.describe("A11Y-46, the skip link is visible exactly while it has focus", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("not focused: outside the viewport or at most 1 by 1 CSS px", async ({
    page,
  }) => {
    await full(page);
    const seen = await look(page);
    expect(
      !seen.inside || (seen.width <= 1 && seen.height <= 1),
      JSON.stringify(seen),
    ).toBe(true);
  });

  test("focused: inside the viewport, at least 24 by 24 CSS px, its text drawn", async ({
    page,
    browserName,
  }) => {
    await full(page);
    await page.keyboard.press(tabKey(browserName));
    await expect(skip(page)).toBeFocused();
    const seen = await look(page);
    expect(seen, JSON.stringify(seen)).toMatchObject({
      inside: true,
      clip: "auto",
      clipPath: "none",
    });
    expect(seen.width).toBeGreaterThanOrEqual(24);
    expect(seen.height).toBeGreaterThanOrEqual(24);
    expect(seen.opacity).not.toBe("0");
  });
});
