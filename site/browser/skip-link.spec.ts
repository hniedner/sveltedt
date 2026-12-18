// The "Skip past table" link of spec/table.md section 16 (A11Y-36, A11Y-48, A11Y-46): on site/table.html for its
// place before the snippets' controls, and on the full page (spec/site.md FULL-01), whose `Pagination` follows the
// table, for where its press leaves focus and how it shows.
import { expect, test, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { alike } from "./forced-checks.ts";
import { readOnce } from "./exempt.ts";
import { settled, tabKey } from "./reads.ts";
import { pressTab } from "./tab-walk.ts";

const skip = (page: Page) =>
  page.getByRole("link", { name: "Skip past table", exact: true });

// The text of the link or button that has focus, or "the body"
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (element === null || element === document.body) return "the body";
    return (element.textContent ?? "").trim();
  });

// A page with its rows drawn, focus on the body (the full page: on its heading before the table), the pointer outside
// the component
async function start(page: Page, address: string): Promise<void> {
  await open(page, address);
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  if (address === "/full.html") {
    await expect(page.locator("table tbody tr")).toHaveCount(30);
    await page.locator("h1").click();
  }
  await page.mouse.move(0, 0);
}
const full = (page: Page) => start(page, "/full.html");

// Where focus is: its tabindex, whether it lies inside the component, whether it follows the scrolling region without
// being in it, and how many elements it holds
const endTarget = (page: Page) =>
  page.evaluate(() => {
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
// The skip link's target: after the region, `tabindex="-1"`, inside the component, empty
const AT_END = {
  tabindex: "-1",
  inside: true,
  afterRegion: true,
  holds: 0,
};

// @spec("A11Y-36")
test.describe("A11Y-36, the skip link is the component's first focusable element", () => {
  test('Tab from before the component: "Skip past table", then "All orders", then "Export"', async ({
    page,
    browserName,
  }) => {
    await open(page, "/table.html?cols=2&rows=2&heading");
    await expect(page.getByRole("button", { name: "Export" })).toBeVisible();
    await expect
      .poll(() => focused(page), {
        message: "could not check: focus is not on the body",
      })
      .toBe("the body");
    const reached: string[] = [];
    for (const stop of ["Skip past table", "All orders", "Export"]) {
      await pressTab(page, tabKey(browserName), stop);
      reached.push(await focused(page));
    }
    expect(reached).toEqual(["Skip past table", "All orders", "Export"]);
  });
});

// @spec("A11Y-48")
test.describe("A11Y-48, the skip link moves focus to a target at the end of the table that only script can focus", () => {
  // Too short for the table, so the press has to bring its end into view
  test.use({ viewport: { width: 1280, height: 400 } });

  // Whether the focused element's box lies in the viewport
  const inView = (page: Page) =>
    page.evaluate(() => {
      const box = (document.activeElement as Element).getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    });

  test("Enter: focus on the target after the region, in view, then Tab to the first control after the component; the URL and history unchanged", async ({
    page,
    browserName,
  }) => {
    await full(page);
    const before = await page.evaluate(() => ({
      hash: location.hash,
      length: history.length,
    }));
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              document.querySelector(".sdt")!.getBoundingClientRect().bottom >
              innerHeight,
          ),
        {
          message:
            "could not check: the table's end is in view before the press",
        },
      )
      .toBe(true);
    await page.keyboard.press(tabKey(browserName));
    await expect(skip(page)).toBeFocused();
    await page.keyboard.press("Enter");
    // WebKit scrolls the focused target into view on a timer, which can run after the press returns
    await expect.poll(() => inView(page)).toBe(true);
    await expect(endTarget(page)).resolves.toEqual(AT_END);
    // Two frames for a late hash or history change, then the URL and history
    await settled(page);
    await expect
      .poll(() =>
        page.evaluate(() => ({
          hash: location.hash,
          length: history.length,
        })),
      )
      .toEqual(before);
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

  test('status "stopped" with onretry: the next Tab after the press does not reach "Try again"', async ({
    page,
    browserName,
  }) => {
    await open(page, "/slow.html?status=stopped");
    await expect(
      page.getByRole("button", { name: "Try again" }),
      "could not check: no Try again",
    ).toBeVisible();
    await page.keyboard.press(tabKey(browserName));
    await expect(skip(page)).toBeFocused();
    await page.keyboard.press("Enter");
    // The press moved focus to the target at the table's end: without it the Tab below would land on the next stop
    await expect.poll(() => endTarget(page)).toEqual(AT_END);
    await page.keyboard.press(tabKey(browserName));
    await settled(page);
    // Past the page's last stop the engines differ (the window's controls, or the page's first stop again), but never a
    // stop of the table's own after the link: its heading link, "Export" or "Try again"
    await expect(readOnce(() => focused(page))).resolves.not.toMatch(
      /^(All orders|Export|Try again)$/,
    );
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

  // The full page, whose line above the region holds controls, and the sort page, whose region starts the component
  for (const address of ["/full.html", "/sort.html"]) {
    test(`${address}, not focused: outside the viewport or at most 1 by 1 CSS px, and nothing of it drawn`, async ({
      page,
    }) => {
      await start(page, address);
      const seen = await look(page);
      expect(
        !seen.inside || (seen.width <= 1 && seen.height <= 1),
        JSON.stringify(seen),
      ).toBe(true);
      // The viewport, which shows the component's start, and the page's scroll width (text spilled past an edge would
      // widen it), with the link and without it
      const width = () =>
        page.evaluate(() => document.documentElement.scrollWidth);
      const shown = await page.screenshot({ animations: "disabled" });
      const wide = await width();
      await skip(page).evaluate((el) =>
        (el as HTMLElement).style.setProperty("display", "none"),
      );
      const gone = await page.screenshot({ animations: "disabled" });
      expect(alike(shown, gone)).toBe(true);
      await expect.poll(width).toBe(wide);
    });

    test(`${address}, focused: inside the viewport, at least 24 by 24 CSS px, its text drawn and on top, nothing else moved`, async ({
      page,
      browserName,
    }) => {
      await start(page, address);
      // The boxes of the root's other children
      const boxes = () =>
        page.evaluate(() =>
          [...document.querySelector(".sdt")!.children]
            .filter((el) => !el.matches(".sdt-skip"))
            .map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return [x, y, width, height];
            }),
        );
      const before = await boxes();
      await page.keyboard.press(tabKey(browserName));
      await expect(skip(page)).toBeFocused();
      // Two frames for a late layout change, then the boxes
      await settled(page);
      await expect.poll(boxes).toEqual(before);
      await expect
        .poll(() =>
          skip(page).evaluate((el) => {
            const box = el.getBoundingClientRect();
            return (
              document.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2,
              ) === el
            );
          }),
        )
        .toBe(true);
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
  }
});
