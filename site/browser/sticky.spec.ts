// The real-browser statements of the sticky header (spec/table.md section 14: STK-01, STK-04, STK-09, STK-16), against
// site/sticky.html: 200 rows, the columns Name (sortable), Code and Date (a link "Go <row>" in each cell), the
// document scrolling, the viewport 1280 by 800 CSS px unless a describe names the zoom view (640 by 400 at factor 2)
// or the 320 view (320 by 256 at factor 4) of PRD section 4.3. The query turns on `stickyHeader`, sets `stickyTop`,
// adds the bar, 30 columns, the "Due" elements and a token set; "Turn on stickyHeader" turns the prop on after the mount.
import { inflateSync } from "node:zlib";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { channels } from "./colours.ts";
import { open } from "./csp.ts";
import { tabKey } from "./reads.ts";

const VIEW = { width: 1280, height: 800 };
const ZOOM = { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });
// The header row as it is drawn: its first cell. Where the row's own box stays in the flow and the cells stick (a
// th with `position: sticky`), the row's box is not where the header is seen
const headerRow = (page: Page) => page.locator("thead th").first();
const sortButton = (page: Page) => page.getByRole("button", { name: /^Name/ });
const before = (page: Page) =>
  page.getByRole("button", { name: "Before the table" });

// Opens the page with the table drawn: the 200 links of the Date column are there
async function start(page: Page, query: string): Promise<void> {
  await open(page, `/sticky.html${query}`);
  await expect(region(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Go Row/ })).toHaveCount(200);
}

const scrollTo = async (page: Page, top: number): Promise<void> => {
  await page.evaluate((y) => window.scrollTo(0, y), top);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(top);
};
// Body rows lie in the viewport: the drawn state a "scrolled out of view" check needs first
const rowsInView = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll("tbody tr")].filter((row) => {
        const box = row.getBoundingClientRect();
        return box.bottom > 0 && box.top < innerHeight;
      }).length,
  );
const topOf = (row: Locator) =>
  row.evaluate((element) => element.getBoundingClientRect().top);

// The header row's top edge is within 1 px of `top`
async function expectStuckAt(page: Page, top: number): Promise<void> {
  const row = headerRow(page);
  await expect.poll(() => topOf(row)).toBeGreaterThanOrEqual(top - 1);
  await expect.poll(() => topOf(row)).toBeLessThanOrEqual(top + 1);
}
// The header row has scrolled out of view with the table, while body rows are in view
async function expectScrolledAway(page: Page): Promise<void> {
  await expect.poll(() => rowsInView(page)).toBeGreaterThan(0);
  await expect(headerRow(page)).not.toBeInViewport();
}
// The header's height must be one STK-04 expects before its rows mean anything
async function expectHeaderHeight(page: Page): Promise<void> {
  const height = () =>
    headerRow(page).evaluate((row) => row.getBoundingClientRect().height);
  await expect.poll(height).toBeGreaterThanOrEqual(29);
  await expect.poll(height).toBeLessThanOrEqual(191);
}

// @spec("STK-01")
test.describe("STK-01, the header row stays at stickyTop while the document scrolls", () => {
  test.use({ viewport: VIEW });
  for (const [top, bar] of [
    [0, ""],
    [48, "&bar"],
  ] as const)
    test(`stickyTop ${top}: the header's top edge is within 1 px of ${top}, and the first row below it is not row 1`, async ({
      page,
    }) => {
      await start(page, `?stickyHeader&stickyTop=${top}${bar}`);
      await scrollTo(page, 3000);
      await expectStuckAt(page, top);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const bottom = document
              .querySelector("thead th")!
              .getBoundingClientRect().bottom;
            const first = [...document.querySelectorAll("tbody tr")].find(
              (row) => row.getBoundingClientRect().top >= bottom - 1,
            );
            return /Row \d{3}/.exec(first?.textContent ?? "")?.[0];
          }),
        )
        .toMatch(/^Row (?!001)\d{3}$/);
    });

  test("without stickyHeader the header row scrolls out of view with the table", async ({
    page,
  }) => {
    await start(page, "?stickyTop=48&bar");
    await scrollTo(page, 3000);
    await expectScrolledAway(page);
  });
});

// @spec("STK-04")
test.describe("STK-04, the header is sticky only while stickyTop plus its height is at most 30 % of the viewport", () => {
  test.describe("1280 by 800", () => {
    test.use({ viewport: VIEW });
    test("stickyTop 48: sticks at 48", async ({ page }) => {
      await start(page, "?stickyHeader&stickyTop=48&bar");
      await expectHeaderHeight(page);
      await scrollTo(page, 3000);
      await expectStuckAt(page, 48);
    });

    test("then resized to 1280 by 256: scrolled out of view, after the resize", async ({
      page,
    }) => {
      await start(page, "?stickyHeader&stickyTop=48&bar");
      await expectHeaderHeight(page);
      await scrollTo(page, 3000);
      await expectStuckAt(page, 48);
      await page.setViewportSize({ width: 1280, height: 256 });
      await scrollTo(page, 3000);
      await expectScrolledAway(page);
    });
  });

  test.describe("the zoom view", () => {
    test.use(ZOOM);
    test("stickyTop 100: scrolled out of view with the table", async ({
      page,
    }) => {
      await start(page, "?stickyHeader&stickyTop=100&bar");
      await expectHeaderHeight(page);
      await scrollTo(page, 3000);
      await expectScrolledAway(page);
    });
  });

  test.describe("the 320 view", () => {
    test.use(NARROW);
    test("stickyTop 48: scrolled out of view with the table", async ({
      page,
    }) => {
      await start(page, "?stickyHeader&stickyTop=48&bar");
      await expectHeaderHeight(page);
      await scrollTo(page, 3000);
      await expectScrolledAway(page);
    });
  });

  test.describe("1280 by 256", () => {
    test.use({ viewport: { width: 1280, height: 256 } });
    test("stickyTop 48: scrolled out of view, then resized to 1280 by 800: sticks at 48, after the resize", async ({
      page,
    }) => {
      await start(page, "?stickyHeader&stickyTop=48&bar");
      await expectHeaderHeight(page);
      await scrollTo(page, 3000);
      await expectScrolledAway(page);
      await page.setViewportSize(VIEW);
      await scrollTo(page, 3000);
      await expectStuckAt(page, 48);
    });
  });
});

// Where focus is after one Tab from "Before the table"
async function tabFromBefore(page: Page, browserName: string): Promise<string> {
  await before(page).focus();
  await expect(before(page), "could not check: no focus").toBeFocused();
  await page.keyboard.press(tabKey(browserName));
  return page.evaluate(() => {
    const element = document.activeElement;
    return element?.getAttribute("role") === "region"
      ? "the region"
      : (element?.textContent ?? "").trim();
  });
}

// The region is no scroll container, the document scrolls sideways, and Tab leads to the sort button of Name
async function expectNoStop(page: Page, browserName: string): Promise<void> {
  await expect(region(page)).toHaveCSS("overflow-x", "visible");
  await expect(region(page)).toHaveCSS("overflow-y", "visible");
  // The document scrolls sideways: a scroll to 2000 CSS px lands there (the scroll itself is read, not the root's
  // scrollWidth)
  await page.evaluate(() => window.scrollTo(2000, 0));
  await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(2000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(0);
  await expect(region(page)).not.toHaveAttribute("tabindex");
  await tabFromBefore(page, browserName);
  await expect(sortButton(page)).toBeFocused();
}

// @spec("STK-09")
test.describe("STK-09, with stickyHeader the region is no scroll container and no Tab stop, also when the table is wider than the viewport", () => {
  test.use({ viewport: VIEW });

  test("stickyHeader on from the mount", async ({ page, browserName }) => {
    await start(page, "?stickyHeader&cols=30");
    await expectNoStop(page, browserName);
  });

  test("off at the mount (the region is a Tab stop), turned on after it", async ({
    page,
    browserName,
  }) => {
    await start(page, "?cols=30");
    await expect(region(page)).toHaveCSS("overflow-x", "auto");
    await expect
      .poll(() => tabFromBefore(page, browserName))
      .toBe("the region");
    await page.getByRole("button", { name: "Turn on stickyHeader" }).click();
    await expectNoStop(page, browserName);
  });
});

// The first pixel of a PNG of one CSS px (8 bits per channel, RGB or RGBA, not interlaced): of a one-pixel-wide
// image the first byte of the filtered row is raw, whatever the filter, so no filter is undone
function firstPixel(png: Buffer): number[] {
  const type = png[25];
  if (png[24] !== 8 || (type !== 2 && type !== 6) || png[28] !== 0)
    throw new Error(
      `could not check: unread PNG (depth ${png[24]}, type ${type})`,
    );
  const data: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT")
      data.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const row = inflateSync(Buffer.concat(data));
  return [row[1], row[2], row[3]];
}
// The colour of the pixel at a CSS px position of the viewport, from a screenshot
async function pixelAt(page: Page, x: number, y: number): Promise<number[]> {
  const png = await page.screenshot({
    clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 },
  });
  return firstPixel(png);
}
// Within 2 of 255 on each channel: the engines round a mixed colour differently
const expectColour = (pixel: number[], colour: string): void => {
  const want = channels(colour)
    .slice(0, 3)
    .map((v) => Math.round(v * 255));
  for (const [i, v] of pixel.entries())
    expect(
      Math.abs(v - want[i]),
      `${pixel.join(",")} is not ${want.join(",")}`,
    ).toBeLessThanOrEqual(2);
};

// What lies under the stuck header: the links and "Due" elements whose centre is inside the header row's box, and the
// ones of them whose topmost element at that centre is neither the header row nor inside it
const probe = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector("thead tr")!;
    const cell = document.querySelector("thead th")!.getBoundingClientRect();
    const sides = header.getBoundingClientRect();
    const box = {
      top: cell.top,
      bottom: cell.bottom,
      left: sides.left,
      right: sides.right,
    };
    const under = [
      ...document.querySelectorAll<HTMLElement>("tbody a, tbody .due"),
    ].flatMap((element) => {
      const at = element.getBoundingClientRect();
      const x = at.left + at.width / 2;
      const y = at.top + at.height / 2;
      return y > box.top && y < box.bottom && x > box.left && x < box.right
        ? [{ name: element.textContent ?? "", x, y }]
        : [];
    });
    return {
      links: under.filter((e) => e.name.startsWith("Go")).length,
      dues: under.filter((e) => e.name === "Due").length,
      offenders: under
        .filter((e) => {
          const top = document.elementFromPoint(e.x, e.y);
          return top === null || !header.contains(top);
        })
        .map((e) => e.name),
    };
  });

// @spec("STK-16")
test.describe("STK-16, a stuck header paints over the rows under it and keeps its bottom rule", () => {
  test.use({ viewport: VIEW });

  // The header is stuck and links and "Due" elements lie under it, before anything is read of them
  async function startStuck(page: Page, query: string): Promise<void> {
    await start(page, `?stickyHeader&stickyTop=48&bar&due${query}`);
    await scrollTo(page, 3000);
    await expectStuckAt(page, 48);
    await expect.poll(async () => (await probe(page)).links).toBeGreaterThan(0);
    await expect.poll(async () => (await probe(page)).dues).toBeGreaterThan(0);
  }

  for (const [tokens, query] of [
    ["none", ""],
    ["the example token set", "&tokens=light"],
  ] as const)
    test(`tokens ${tokens}: the topmost element at each link and Due is the header row or inside it`, async ({
      page,
    }) => {
      await startStuck(page, query);
      expect((await probe(page)).offenders).toEqual([]);
    });

  test("tokens none: the pixel row 1 px above the header's bottom edge, under Code, has the rule's colour", async ({
    page,
  }) => {
    await startStuck(page, "");
    const code = page.getByRole("columnheader", { name: "Code" });
    const rule = await code.evaluate(
      (cell) => getComputedStyle(cell).borderBottomColor,
    );
    expect(channels(rule)[3], "could not check: the rule is not opaque").toBe(
      1,
    );
    const cell = await code.boundingBox();
    if (cell === null) throw new Error("could not check: no header box");
    // The oracle reads the bar's own colour first: a clip that missed the viewport or a decode that failed shows here
    const bar = await page
      .getByText("Bar", { exact: true })
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    expectColour(await pixelAt(page, 640, 10), bar);
    expectColour(
      await pixelAt(page, cell.x + cell.width / 2, cell.y + cell.height - 1),
      rule,
    );
  });
});
