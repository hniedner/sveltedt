// The real-browser statements of the sticky columns (STK-03, STK-05, STK-06, STK-07, STK-13,
// STK-17, STK-18, STK-19), against site/sticky.html (the page's parameters are listed at the top of
// site/src/StickyPage.svelte): 200 rows, the columns Name, Code and Date, 30 columns with `cols=30`, Name and Code
// `sticky` with `stickyCols=name,code`, the document scrolling, the viewport 1280 by 800 CSS px. The statements of the
// sticky header (STK-01, STK-04, STK-09, STK-16) are in sticky.spec.ts. `wideCode` widens Code to 12 rem where a row
// needs the links, the Due elements and the text Last of Date's cells to lie in Code's extent (the natural width of Code
// is under 60 px, and the engines differ in it).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  beginDrag,
  centreOf,
  chooser,
  columnsButton,
  emitted,
  expectEmitted,
  gripOf,
  headerOf,
  lineButton,
  more,
  set,
  emittedAfterFrame,
} from "./columns-page.ts";
import { channels, computed, STRIPE } from "./colours.ts";
import { open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { canHover, openBy, settled, tabKey } from "./reads.ts";

const VIEW = { width: 1280, height: 800 };
const STICKY = "?stickyHeader&cols=30&stickyCols=name,code";

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });

// Opens the page with the table drawn: the 200 links of the Date column are there
async function start(page: Page, query: string): Promise<void> {
  await open(page, `/sticky.html${query}`);
  await expect(region(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Go Row/ })).toHaveCount(200);
}

// The document scrolled to `x` and `y` (CSS px; `y` null: to the end of the page), waited for
async function scrollWindow(
  page: Page,
  x: number,
  y: number | null = 0,
): Promise<void> {
  await page.evaluate(
    ([left, top]) =>
      window.scrollTo(left, top ?? document.documentElement.scrollHeight),
    [x, y] as const,
  );
  await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(x);
  if (y === null)
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollHeight - innerHeight - scrollY <= 1,
        ),
      )
      .toBe(true);
  else await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
}
// The region scrolled to `left`, waited for (the region is the scroll container without `stickyHeader`)
async function scrollRegion(page: Page, left: number): Promise<void> {
  await region(page).evaluate((element, to) => (element.scrollLeft = to), left);
  await expect
    .poll(() => region(page).evaluate((element) => element.scrollLeft))
    .toBe(left);
}

type Rect = { left: number; right: number; width: number };
const rectOf = (target: Locator): Promise<Rect> =>
  target.evaluate((element) => {
    const { left, right, width } = element.getBoundingClientRect();
    return { left, right, width };
  });

// For the first `count` columns: how far the header cell's inline-start edge, and the worst of the edges of its body
// cells in view (the rows with the column's cell that lie in the viewport), is from the sum of the widths of the header
// cells before it, measured from the viewport's start edge (the region's inner start edge with `region`; the right edge
// under `rtl`), 0 within 1 px, else the rounded distance. A sticky column's cells all sit at that offset, so a list of
// zeros says every one of them stays where STK-03 puts it, and a column that scrolls away shows how far
const offsets = (
  page: Page,
  count: number,
  how: { region?: boolean; rtl?: boolean } = {},
) =>
  page.evaluate(
    ({ count, how }) => {
      const box = document.querySelector("[role=region]")!;
      const start = how.region
        ? box.getBoundingClientRect().left + box.clientLeft
        : 0;
      const end = document.documentElement.clientWidth;
      const away = (cell: Element, sum: number) => {
        const at = cell.getBoundingClientRect();
        const off = how.rtl ? end - at.right - sum : at.left - start - sum;
        return Math.abs(off) <= 1 ? 0 : Math.round(off);
      };
      // The rows that hold a cell of every sticky column: a detail row spans and holds none
      const rows = [...document.querySelectorAll("tbody tr")].filter((row) => {
        const at = row.getBoundingClientRect();
        return (
          row.children.length > count && at.bottom > 0 && at.top < innerHeight
        );
      });
      let sum = 0;
      return [...document.querySelectorAll("thead th")]
        .slice(0, count)
        .map((cell, index) => {
          const found = {
            header: away(cell, sum),
            body:
              rows
                .map((row) => away(row.children[index], sum))
                .find((off) => off !== 0) ?? 0,
          };
          sum += cell.getBoundingClientRect().width;
          return found;
        });
    },
    { count, how },
  );
// Body rows lie in the viewport: the drawn state a check of their cells needs first
const bodyRowsInView = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll("tbody tr")].filter((row) => {
        const at = row.getBoundingClientRect();
        return at.bottom > 0 && at.top < innerHeight;
      }).length,
  );
const expectOffsets = async (
  page: Page,
  count: number,
  how: { region?: boolean; rtl?: boolean } = {},
) => {
  await expect
    .poll(() => bodyRowsInView(page), {
      message: "could not check: no body row in view",
    })
    .toBeGreaterThan(0);
  await expect
    .poll(() => offsets(page, count, how), {
      message:
        "a sticky column's header cell or a body cell in view is not at its inline-start offset",
    })
    .toEqual(Array(count).fill({ header: 0, body: 0 }));
};

// Within 1 px, as the offsets are: `read` less `want`
async function expectNear(
  read: () => Promise<number>,
  want: number,
  message: string,
): Promise<void> {
  await expect.poll(read, { message }).toBeGreaterThanOrEqual(want - 1);
  await expect.poll(read, { message }).toBeLessThanOrEqual(want + 1);
}
const widthOfName = (page: Page) =>
  rectOf(headerOf(page, "Name")).then((r) => r.width);

// The header cell `index` is the column `label` (so a count of cells means the columns the row names)
const expectColumn = (page: Page, index: number, label: string) =>
  expect(page.getByRole("columnheader").nth(index)).toHaveAccessibleName(
    new RegExp(`^${label}`),
  );

// @spec("STK-03")
test.describe("STK-03, each sticky column stays at the sum of the widths of the sticky columns before it while the document scrolls sideways", () => {
  test.use({ viewport: VIEW });
  // `expanded`: row 1's details open, a row of one spanning cell, which has fewer cells than the sticky columns: the
  // placing goes past that row to the rows after it
  for (const [select, detail, expanded] of [
    [false, false, false],
    [true, false, false],
    [true, true, false],
    [true, true, true],
  ] as const)
    test(`selection ${select ? "on" : "off"}, child rows ${detail ? "on" : "off"}${expanded ? ", row 1's details open" : ""}: the box column, the details column, Name and Code are at 0 and the widths before them, the window scrolled right 2000`, async ({
      page,
    }) => {
      await start(
        page,
        `${STICKY}${select ? "&select" : ""}${detail ? "&detail" : ""}${expanded ? "&expanded" : ""}`,
      );
      if (expanded)
        await expect(
          page.getByRole("link", { name: "Open Row 001" }),
          "could not check: row 1's details are not open",
        ).toBeAttached();
      const lead = Number(select) + Number(detail);
      await expectColumn(page, lead, "Name");
      await expectColumn(page, lead + 1, "Code");
      await scrollWindow(page, 2000);
      await expectOffsets(page, lead + 2);
    });
});

// The shared view of STK-05: as STK-03 without selection, scrolled right 2000 CSS px
const scrollRight = async (page: Page): Promise<void> => {
  await scrollWindow(page, 0);
  await scrollWindow(page, 2000);
};

// @spec("STK-05")
test.describe("STK-05, the offsets follow a change of the widths, the visibility or the given order", () => {
  test.use({ viewport: VIEW });

  test("columnState.widths.name from 200 to 250 (resizable): Name is 250 wide and Code's left edge is 250", async ({
    page,
  }) => {
    await start(page, `${STICKY}&widths`);
    await expectNear(() => widthOfName(page), 200, "Name is not 200 wide");
    await scrollWindow(page, 2000);
    await set(page, { columnState: { hidden: [], widths: { name: 250 } } });
    await expectNear(() => widthOfName(page), 250, "Name is not 250 wide");
    await scrollRight(page);
    await expectOffsets(page, 2);
  });

  test("Name hidden: Code is the first column and its left edge is 0", async ({
    page,
  }) => {
    await start(page, `${STICKY}&state`);
    await set(page, { columnState: { hidden: ["name"] } });
    await expect(headerOf(page, "Name")).toHaveCount(0);
    await expectColumn(page, 0, "Code");
    await scrollRight(page);
    await expectOffsets(page, 1);
  });

  test("the sticky of Name becomes false: Code's left edge is 0, and Name scrolls with the rest", async ({
    page,
  }) => {
    await start(page, STICKY);
    await set(page, { sticky: ["code"] });
    // Code is first now (sticky columns come first); Name's place at the start of the page, before any scroll
    await expectColumn(page, 0, "Code");
    await expectColumn(page, 1, "Name");
    const natural = await rectOf(headerOf(page, "Name"));
    await scrollRight(page);
    await expectOffsets(page, 1);
    await expectNear(
      () => rectOf(headerOf(page, "Name")).then((r) => r.left),
      natural.left - 2000,
      "Name does not scroll with the rest",
    );
  });

  test("columns given with Code before Name, both sticky: Code's left edge is 0 and Name's is Code's width", async ({
    page,
  }) => {
    await start(page, STICKY);
    await scrollWindow(page, 2000);
    await set(page, { given: ["code", "name"] });
    await expectColumn(page, 0, "Code");
    await expectColumn(page, 1, "Name");
    await scrollRight(page);
    await expectOffsets(page, 2);
  });

  test("the rows change so that Name grows wider (not resizable): Code's left edge is Name's new width", async ({
    page,
  }) => {
    await start(page, STICKY);
    const before = await rectOf(headerOf(page, "Name"));
    await scrollWindow(page, 2000);
    await set(page, { longName: true });
    await expect
      .poll(() => rectOf(headerOf(page, "Name")).then((r) => r.width), {
        message: "could not check: Name did not grow wider",
      })
      .toBeGreaterThan(before.width + 20);
    await scrollRight(page);
    await expectOffsets(page, 2);
  });

  test("the rows replaced by rows of other ids with the same texts: Code's body cells in view are at Name's width", async ({
    page,
  }) => {
    await start(page, STICKY);
    const before = await widthOfName(page);
    await scrollWindow(page, 2000);
    await set(page, { otherIds: true });
    await expect(
      page.locator('a[href^="#go-s"]').first(),
      "could not check: the new rows are not drawn",
    ).toBeAttached();
    await expect(page.locator('a[href^="#go-r"]')).toHaveCount(0);
    await expectNear(
      () => widthOfName(page),
      before,
      "could not check: Name's width changed",
    );
    await scrollRight(page);
    await expectOffsets(page, 2);
  });

  test("Name's cells hold a text 20 % of the viewport wide, the viewport resized from 1280 to 640 by 800: Code's left edge is Name's new width", async ({
    page,
  }) => {
    await start(page, `${STICKY}&vwName`);
    const wide = await widthOfName(page);
    await scrollWindow(page, 2000);
    await expectOffsets(page, 2);
    await page.setViewportSize({ width: 640, height: 800 });
    await expect
      .poll(() => widthOfName(page), {
        message: "could not check: Name is not about half as wide",
      })
      .toBeLessThan(wide * 0.65);
    await expect.poll(() => widthOfName(page)).toBeGreaterThan(wide * 0.4);
    await scrollRight(page);
    await expectOffsets(page, 2);
  });
});

// @spec("STK-06")
test.describe('STK-06, under dir="rtl" the sticky columns stay at the right edge while the document scrolls towards the inline end', () => {
  test.use({ viewport: VIEW });
  test("Name's right edge is the viewport's right edge and Code's is Name's width to the left of it, the window scrolled 2000 px towards the inline end", async ({
    page,
  }) => {
    await start(page, `${STICKY}&rtl`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expectColumn(page, 0, "Name");
    await expectColumn(page, 1, "Code");
    await scrollWindow(page, -2000);
    await expectOffsets(page, 2, { rtl: true });
  });
});

// @spec("STK-13")
test.describe("STK-13, without stickyHeader the sticky columns stay at their offsets inside the region while the region scrolls sideways", () => {
  test.use({ viewport: VIEW });
  test("the region scrolled to scrollLeft 2000: Name's left edge is the region's inner left edge and Code's is Name's width to the right", async ({
    page,
  }) => {
    await start(page, "?cols=30&stickyCols=name,code");
    await expect(region(page)).toHaveCSS("overflow-x", "auto");
    await expectColumn(page, 0, "Name");
    await expectColumn(page, 1, "Code");
    await scrollRegion(page, 2000);
    await expectOffsets(page, 2, { region: true });
  });
});

// The view STK-17 and STK-19 name: scrolled sideways (the window, or the region without `stickyHeader`) until Date's
// left edge is at the place where Code sits stuck, which is the sum of the widths of the sticky columns before it from
// the scroll container's start edge. Code's inline extent is that place and Code's width on. Where Code sits is read
// from the widths, not from Code's cell, so that a column that does not stick still has the extent
async function scrollToDate(
  page: Page,
  scroller: "window" | "region",
  down: number | null = 0,
): Promise<{ left: number; right: number }> {
  const name = await rectOf(headerOf(page, "Name"));
  const code = await rectOf(headerOf(page, "Code"));
  const date = await rectOf(headerOf(page, "Date"));
  const origin =
    scroller === "region"
      ? await region(page).evaluate(
          (element) =>
            element.getBoundingClientRect().left + element.clientLeft,
        )
      : 0;
  const left = origin + name.width;
  const shift = Math.round(date.left - left);
  if (scroller === "region") await scrollRegion(page, shift);
  else await scrollWindow(page, shift, down);
  return { left, right: left + code.width };
}

// What lies in Code's inline extent: Date's header cell (its centre), and the links "Go <row>" and "Due" elements whose
// centres lie in it and in the viewport, and the ones of them whose topmost element at that centre is neither Code's
// cell of that row nor inside it
const underCode = (page: Page, extent: { left: number; right: number }) =>
  page.evaluate((extent) => {
    const heads = [...document.querySelectorAll("thead th")];
    const at = (label: string) =>
      heads.findIndex((cell) => cell.getAttribute("aria-label") === label);
    const code = at("Code");
    const found: { name: string; x: number; y: number; cell: Element }[] = [];
    const date = heads[at("Date")].getBoundingClientRect();
    const dateX = date.left + date.width / 2;
    const header = {
      inside: dateX >= extent.left && dateX < extent.right,
      x: dateX,
      y: date.top + date.height / 2,
    };
    for (const element of document.querySelectorAll<HTMLElement>(
      "tbody a, tbody .due",
    )) {
      const box = element.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (
        x >= extent.left &&
        x < extent.right &&
        y >= 0 &&
        y < innerHeight &&
        x < document.documentElement.clientWidth
      )
        found.push({
          name: element.textContent?.trim().startsWith("Go") ? "Go" : "Due",
          x,
          y,
          cell: element.closest("tr")!.children[code],
        });
    }
    const covered = (x: number, y: number, cell: Element) => {
      const top = document.elementFromPoint(x, y);
      return top !== null && cell.contains(top);
    };
    return {
      headerInside: header.inside,
      links: found.filter((e) => e.name === "Go").length,
      dues: found.filter((e) => e.name === "Due").length,
      offenders: [
        ...(covered(header.x, header.y, heads[code]) ? [] : ["Date's header"]),
        ...found
          .filter((e) => !covered(e.x, e.y, e.cell))
          .map((e) => `${e.name} at ${Math.round(e.x)},${Math.round(e.y)}`),
      ],
    };
  }, extent);

// Date's header cell, links and Due elements lie in Code's extent (the view is as the statement states it), before
// the paint order is read
async function expectCovered(
  page: Page,
  extent: { left: number; right: number },
): Promise<void> {
  await expect
    .poll(async () => (await underCode(page, extent)).headerInside, {
      message: "could not check: Date's header cell is not in Code's extent",
    })
    .toBe(true);
  await expect
    .poll(async () => (await underCode(page, extent)).links, {
      message: "could not check: no link in Code's extent",
    })
    .toBeGreaterThan(0);
  await expect
    .poll(async () => (await underCode(page, extent)).dues, {
      message: "could not check: no Due in Code's extent",
    })
    .toBeGreaterThan(0);
  // No offender: read once, two frames after the last precondition was seen
  await settled(page);
  await expect(
    readOnce(async () => (await underCode(page, extent)).offenders),
  ).resolves.toEqual([]);
}

// The header row's top edge is within 1 px of `top`
async function expectStuckAt(page: Page, top: number): Promise<void> {
  const edge = () =>
    page
      .locator("thead th")
      .first()
      .evaluate((cell) => cell.getBoundingClientRect().top);
  await expect.poll(edge).toBeGreaterThanOrEqual(top - 1);
  await expect.poll(edge).toBeLessThanOrEqual(top + 1);
}

// @spec("STK-17")
test.describe("STK-17, a sticky column's cells paint over the cells that scroll under them, and the stuck header over the sticky columns' body cells", () => {
  test.use({ viewport: VIEW });

  test("stickyHeader, the window scrolled: the topmost element at Date's header cell, each link and each Due in Code's extent is Code's cell of that row or inside it", async ({
    page,
  }) => {
    await start(page, `${STICKY}&due&wideCode`);
    await expectCovered(page, await scrollToDate(page, "window"));
  });

  test("no stickyHeader, the region scrolled: the same", async ({ page }) => {
    await start(page, "?cols=30&stickyCols=name,code&due&wideCode");
    await expectCovered(page, await scrollToDate(page, "region"));
  });

  test("stickyHeader, stickyTop 48 with the bar, also scrolled down 3000 px: the topmost element at each Name and Code body cell's centre inside the header row's box is the header row or inside it", async ({
    page,
  }) => {
    await start(page, `${STICKY}&stickyTop=48&bar&due&wideCode`);
    await scrollToDate(page, "window", 3000);
    await expectStuckAt(page, 48);
    // Down about 3000 px: a row's centre is 65 px from the next one's and the header is about 30 px high, so at
    // exactly 3000 px no centre may lie in the header's band. Scroll on to where the centre of the row nearest below
    // the header's centre is at it (deterministic: the rows are as high as the page makes them)
    const x = await page.evaluate(() => window.scrollX);
    const nudge = await page.evaluate(() => {
      const head = document.querySelector("thead th")!.getBoundingClientRect();
      const mid = head.top + head.height / 2;
      return Math.min(
        ...[...document.querySelectorAll("tbody tr")]
          .map((row) => {
            const box = row.getBoundingClientRect();
            return box.top + box.height / 2 - mid;
          })
          .filter((distance) => distance >= 0),
      );
    });
    await scrollWindow(page, x, 3000 + Math.round(nudge));
    await expectStuckAt(page, 48);
    const under = () =>
      page.evaluate(() => {
        const heads = [...document.querySelectorAll("thead th")];
        const row = document.querySelector("thead tr")!;
        const cell = heads[0].getBoundingClientRect();
        const wide = document.documentElement.clientWidth;
        const seen = { name: 0, code: 0 };
        const offenders: string[] = [];
        for (const id of ["name", "code"] as const) {
          const index = heads.findIndex(
            (head) => head.getAttribute("aria-label")?.toLowerCase() === id,
          );
          for (const tr of document.querySelectorAll("tbody tr")) {
            const box = tr.children[index].getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            if (x < 0 || x >= wide || y <= cell.top || y >= cell.bottom)
              continue;
            seen[id] += 1;
            const top = document.elementFromPoint(x, y);
            if (top === null || !row.contains(top))
              offenders.push(`${id} at ${Math.round(x)},${Math.round(y)}`);
          }
        }
        return { ...seen, offenders };
      });
    await expect
      .poll(async () => (await under()).name, {
        message: "could not check: no Name body cell is under the header row",
      })
      .toBeGreaterThan(0);
    await expect
      .poll(async () => (await under()).code, {
        message: "could not check: no Code body cell is under the header row",
      })
      .toBeGreaterThan(0);
    // No offender: read once, two frames after the last precondition was seen
    await settled(page);
    await expect(
      readOnce(async () => (await under()).offenders),
    ).resolves.toEqual([]);
  });

  test("no stickyHeader, a footer row: Name's and Code's header and footer cells are opaque", async ({
    page,
  }) => {
    await start(page, "?cols=30&stickyCols=name,code&footer");
    const backgrounds = await page
      .locator("thead tr > :nth-child(-n+2), tfoot tr > :nth-child(-n+2)")
      .evaluateAll((cells) =>
        cells.map((cell) => getComputedStyle(cell).backgroundColor),
      );
    expect(backgrounds).toHaveLength(4);
    expect(backgrounds.map((colour) => channels(colour)[3])).toEqual([
      1, 1, 1, 1,
    ]);
  });

  test("no column sticky, selection, child rows and a footer row: no cell is sticky", async ({
    page,
  }) => {
    await start(page, "?select&detail&footer");
    await expect(page.locator("tfoot td")).toHaveCount(5);
    // Each sticky cell by its section and class, so a failure names it
    const { cells, sticky } = await page
      .locator("th, td")
      .evaluateAll((all) => ({
        cells: all.length,
        sticky: all
          .filter((cell) => getComputedStyle(cell).position === "sticky")
          .map(
            (cell) =>
              `${cell.closest("thead, tbody, tfoot")?.tagName} ${cell.className}`,
          ),
      }));
    expect(cells, "could not check: no cell").toBeGreaterThan(5);
    expect(sticky).toEqual([]);
  });
});

const cellBackground = (cell: Locator) =>
  cell.evaluate((element) => getComputedStyle(element).backgroundColor);

// The cell of the body row `row` (0 is r1) that is the column `index`
const bodyCell = (page: Page, row: number, index: number) =>
  page.locator("tbody tr").nth(row).locator("> *").nth(index);

// @spec("STK-18")
test.describe("STK-18, a sticky column's body cells show their row's surface: the stripe, the hover colour and an application's class", () => {
  test.use({ viewport: VIEW });
  test("no token, Name sticky, scrolled right 2000: r1 and r3 show the stripe, r2 and r4 the surface, r2 under the pointer the hover colour", async ({
    page,
  }) => {
    await start(page, "?stickyHeader&cols=30&stickyCols=name");
    await scrollWindow(page, 2000);
    const stripe = await computed(page, STRIPE);
    const surface = await computed(page, "Canvas");
    const hover = await computed(
      page,
      "color-mix(in srgb, CanvasText 8%, Canvas)",
    );
    expect(new Set([stripe, surface, hover]).size, "could not check").toBe(3);
    await expect(
      canHover(page),
      "could not check: the device cannot hover",
    ).resolves.toBe(true);
    // Name's body cells stick first (the header cell and each body cell in view at 0): a cell that scrolled away shows
    // what its row shows by inheritance whatever the rule says
    await expectOffsets(page, 1);
    const cells = [0, 1, 2, 3].map((row) => bodyCell(page, row, 0));
    for (const [index, want] of [stripe, surface, stripe, surface].entries())
      await expect
        .poll(() => cellBackground(cells[index]), {
          message: `r${index + 1}'s Name cell`,
        })
        .toBe(want);
    // A cell of r2 that is not Name's and lies in the viewport, to the right of the stuck Name: the pointer is on the
    // row, not on the sticky cell
    const other = await page.evaluate(() => {
      const row = document.querySelectorAll("tbody tr")[1];
      const edge = row.children[0].getBoundingClientRect().right;
      return [...row.children].findIndex((cell) => {
        const at = cell.getBoundingClientRect();
        return (
          at.left >= edge && at.right <= innerWidth && at.top < innerHeight
        );
      });
    });
    expect(
      other,
      "could not check: no other cell of r2 in view",
    ).toBeGreaterThan(0);
    await bodyCell(page, 1, other).hover();
    await expect
      .poll(() => cellBackground(cells[1]), {
        message: "r2's Name cell with the pointer on r2's other cell",
      })
      .toBe(hover);
  });

  test("r2's Name cell given by cellClass a class of one rule, in a file loaded before the package's stylesheet: the cell shows that class's colour", async ({
    page,
  }) => {
    await start(page, "?stickyHeader&cols=30&stickyCols=name&cellBg");
    const sheets = await page.evaluate(() =>
      [...document.styleSheets].map((sheet) => sheet.href ?? ""),
    );
    expect(
      sheets.length > 1 && sheets[0].endsWith("/sticky-app.css"),
      `could not check: the application's file is not loaded first (${sheets.join(", ")})`,
    ).toBe(true);
    await scrollWindow(page, 2000);
    await expectOffsets(page, 1);
    const mark = await computed(page, "rgb(200, 230, 255)");
    await expect
      .poll(() => cellBackground(bodyCell(page, 1, 0)), {
        message: "r2's Name cell",
      })
      .toBe(mark);
  });
});

// The footer row's cells (their first `count`), as the header cells' offsets are read: each cell's inline-start edge
// less the same column's header cell's, and less the sum of the widths of the columns before it, 0 within 1 px
const footerOffsets = (page: Page, count: number) =>
  page.evaluate((count) => {
    const heads = [...document.querySelectorAll("thead th")].slice(0, count);
    const feet = [...document.querySelectorAll("tfoot tr > *")].slice(0, count);
    let sum = 0;
    return heads.map((head, index) => {
      const own = head.getBoundingClientRect();
      const foot = feet[index]?.getBoundingClientRect();
      const result = {
        header: Math.round(own.left - sum),
        footer: foot ? Math.round(foot.left - own.left) : null,
      };
      sum += own.width;
      return {
        header: Math.abs(result.header) <= 1 ? 0 : result.header,
        footer:
          result.footer !== null && Math.abs(result.footer) <= 1
            ? 0
            : result.footer,
      };
    });
  }, count);

// @spec("STK-19")
test.describe("STK-19, the sticky columns' footer cells stay at their columns' offsets and paint over the footer cells that scroll under them", () => {
  test.use({ viewport: VIEW });
  const footed = `${STICKY}&footer&wideCode`;

  for (const [select, detail] of [
    [false, false],
    [true, true],
  ] as const)
    test(`selection ${select ? "on" : "off"}, child rows ${detail ? "on" : "off"}, scrolled right 2000 and to the end of the table: each sticky column's footer cell has the left edge of its header cell, which is at the column's offset`, async ({
      page,
    }) => {
      await start(
        page,
        `${footed}${select ? "&select" : ""}${detail ? "&detail" : ""}`,
      );
      const count = Number(select) + Number(detail) + 2;
      await scrollWindow(page, 2000, null);
      await expect(
        page.locator("tfoot tr").first(),
        "could not check: the footer row is not in view",
      ).toBeInViewport();
      // The header cells are at the offsets and the footer cells at the header cells' edges: a footer that scrolled
      // away with its header would also have its header's edge
      await expect
        .poll(() => footerOffsets(page, count))
        .toEqual(Array(count).fill({ header: 0, footer: 0 }));
    });

  test("off, off, scrolled until Date's left edge is at Code's: the topmost element at the centre of the text Last is Code's footer cell", async ({
    page,
  }) => {
    await start(page, footed);
    const extent = await scrollToDate(page, "window", null);
    const last = page.locator("tfoot").getByText("Last", { exact: true });
    await expect(
      last,
      "could not check: the footer row is not in view",
    ).toBeInViewport();
    const text = await rectOf(last);
    const centre = text.left + text.width / 2;
    expect(
      centre >= extent.left && centre < extent.right,
      "could not check: the text Last is not in Code's extent",
    ).toBe(true);
    await expect
      .poll(() =>
        page.evaluate(
          ({ x }) => {
            const code = [...document.querySelectorAll("thead th")].findIndex(
              (head) => head.getAttribute("aria-label") === "Code",
            );
            const text = [...document.querySelectorAll("tfoot *")].find(
              (element) =>
                element.children.length === 0 &&
                element.textContent?.trim() === "Last",
            )!;
            const box = text.getBoundingClientRect();
            const top = document.elementFromPoint(x, box.top + box.height / 2);
            const cell = document.querySelector("tfoot tr")!.children[code];
            return top !== null && cell.contains(top);
          },
          { x: centre },
        ),
      )
      .toBe(true);
  });
});

const move = (page: Page, name: string) =>
  chooser(page).getByRole("button", { name, exact: true });
// The classes of a header cell that mark a drag: the source and the landing edges (COL-39)
const marks = (page: Page) =>
  page.evaluate(() => {
    const found: Record<string, string> = {};
    for (const cell of document.querySelectorAll("th")) {
      const held = ["sdt-dragged", "sdt-drop-end", "sdt-drop-start"].filter(
        (name) => cell.classList.contains(name),
      );
      if (held.length > 0)
        found[cell.getAttribute("aria-label") ?? "?"] = held.join(" ");
    }
    return found;
  });

// @spec("STK-07")
test.describe("STK-07, sticky columns stay first, in their given order, when columns move", () => {
  test.use({ viewport: VIEW });
  const MOVING = "?stickyCols=name,code&state";

  test("Name's and Code's header cells have no grip (Date's has)", async ({
    page,
  }) => {
    await start(page, MOVING);
    await expect(
      gripOf(page, "Date"),
      "could not check: Date has no grip",
    ).toHaveCount(1);
    await expect(gripOf(page, "Name")).toHaveCount(0);
    await expect(gripOf(page, "Code")).toHaveCount(0);
  });

  test("Columns: Name and Code have no move button, and Date's Move to start and Move earlier are aria-disabled", async ({
    page,
  }) => {
    await start(page, MOVING);
    await openBy(columnsButton(page));
    await expect(
      more(page, "Date"),
      "could not check: Date has no More actions",
    ).toHaveCount(1);
    await more(page, "Date").click();
    await expect(
      chooser(page).getByRole("button", { name: "Move to end Date" }),
      "could not check: Date's line did not open",
    ).toHaveCount(1);
    // The chooser's move buttons by name: Date's four, none of the sticky columns'
    const names = await chooser(page)
      .getByRole("button", { name: /^Move / })
      .evaluateAll((els) =>
        els.map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim()),
      );
    expect(names).toEqual(
      ["Move earlier", "Move later", "Move to start", "Move to end"].map(
        (words) => `${words} Date`,
      ),
    );
    for (const name of ["Move to start Date", "Move earlier Date"]) {
      const button = await lineButton(page, name);
      await expect(button).toHaveAttribute("aria-disabled", "true");
    }
  });

  test("Date's grip dragged over Column 04's header cell, then over Name's, not released: Column 04 shows a landing mark first, and then no landing mark on Name's header cell", async ({
    page,
  }) => {
    await start(page, `${MOVING}&cols=30`);
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await drag.moveTo(await centreOf(headerOf(page, "Column 04")));
    await expect
      .poll(async () => (await marks(page))["Column 04"], {
        message: "could not check: Column 04 shows no landing mark",
      })
      .toMatch(/^sdt-drop-(start|end)$/);
    // The landing is drawn: the drop line (COL-39), a class finds it, it has no role; and none once the pointer is over Name
    await expect(page.locator(".sdt-drop-line")).toHaveCount(1);
    await drag.moveTo(await centreOf(headerOf(page, "Name")));
    await expect
      .poll(async () => {
        const held = await marks(page);
        return { date: held.Date, column: held["Column 04"] };
      })
      .toEqual({ date: "sdt-dragged", column: undefined });
    await expect(page.locator(".sdt-drop-line")).toHaveCount(0);
    // No mark on Name: read once, two frames after the line was seen gone
    await settled(page);
    await expect(
      readOnce(async () => (await marks(page)).Name),
    ).resolves.toBeUndefined();
  });

  test("a sticky column of a table in a detail row leaves the drop line at the landing column", async ({
    page,
  }) => {
    await start(page, "?state&detail&expanded&nested&innerSticky");
    await expect(
      page.getByRole("region", { name: "Inner table" }),
    ).toBeVisible();
    const drag = await beginDrag(page, gripOf(page, "Date").first());
    await drag.moveTo(await centreOf(headerOf(page, "Code")));
    const line = page.locator(".sdt-drop-line");
    await expect(line).toHaveCount(1);
    const code = await rectOf(headerOf(page, "Code"));
    await expect
      .poll(async () => Math.abs((await rectOf(line)).left - code.left))
      .toBeLessThan(10);
  });

  test("Date's grip dragged to Name's header cell and released: no oncolumnstate call, while a drag to Column 04 emits one", async ({
    page,
  }) => {
    await start(page, `${MOVING}&cols=30`);
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await drag.moveTo(await centreOf(headerOf(page, "Name")));
    await expect
      .poll(async () => (await marks(page)).Date, {
        message: "could not check: Date's drag is not under way",
      })
      .toBe("sdt-dragged");
    await drag.release();
    await expect.poll(() => marks(page)).toEqual({});
    await expectEmitted(page, []);
    // The drag works on the page: a drop on the next column emits (and so the empty list above is no dead page)
    const again = await beginDrag(page, gripOf(page, "Date"));
    await again.moveTo(await centreOf(headerOf(page, "Column 04")));
    await again.release();
    await expect.poll(() => emitted(page)).toHaveLength(1);
  });

  test("columnState.order ['date', 'code', 'name']: Name, Code, Date", async ({
    page,
  }) => {
    await start(page, "?stickyCols=name,code&order=date,code,name");
    await expect(page.getByRole("columnheader")).toHaveText([
      /^Name/,
      /^Code/,
      /^Date/,
    ]);
  });

  test("30 columns, order ['date', 'code', 'name'], Move later Date: one call whose order starts name, code, c4, date", async ({
    page,
  }) => {
    await start(page, "?stickyCols=name,code&order=date,code,name&cols=30");
    await openBy(columnsButton(page));
    await move(page, "Move later Date").click();
    await expect.poll(() => emitted(page)).toHaveLength(1);
    const calls = await emittedAfterFrame(page);
    expect(calls).toHaveLength(1);
    expect((calls[0] as { order: string[] }).order.slice(0, 4)).toEqual([
      "name",
      "code",
      "c4",
      "date",
    ]);
  });

  // To the start and the end with sticky columns: first and last among the columns that can move, the sticky ones
  // still first
  for (const { press, starts, ends } of [
    {
      press: "Move to start Column 04",
      starts: ["name", "code", "c4", "date"],
      ends: undefined,
    },
    {
      press: "Move to end Date",
      starts: ["name", "code", "c4"],
      ends: "date",
    },
  ])
    test(`30 columns, ${press}: one call whose order starts ${starts.join(", ")}${ends ? `, ends ${ends}` : ""}`, async ({
      page,
    }) => {
      await start(page, `${MOVING}&cols=30`);
      await openBy(columnsButton(page));
      await (await lineButton(page, press)).click();
      await expect.poll(() => emitted(page)).toHaveLength(1);
      const calls = await emittedAfterFrame(page);
      expect(calls).toHaveLength(1);
      const { order } = calls[0] as { order: string[] };
      expect(order.slice(0, starts.length)).toEqual(starts);
      expect(order).toHaveLength(30);
      expect(new Set(order).size).toBe(30);
      if (ends) expect(order.at(-1)).toBe(ends);
    });
});

// One long value of a cell must not cover the other columns for every reader: the sticky columns stick only while they
// take at most 70 % of the width that scrolls under them, as the sticky header does with 30 % of the height
test.describe("sticky columns let go while they leave the others too little room", () => {
  // How far the Name header has moved from the start edge of what scrolls, once that is scrolled by 400 px
  const moved = async (page: Page, flow: boolean): Promise<number> => {
    if (flow) await scrollWindow(page, 400);
    else await scrollRegion(page, 400);
    const name = await rectOf(headerOf(page, "Name"));
    const edge = flow ? 0 : (await rectOf(region(page))).left;
    return Math.round(edge - name.left);
  };
  const back = (page: Page, flow: boolean) =>
    flow ? scrollWindow(page, 0) : scrollRegion(page, 0);
  const VIEWS = [
    [1280, 100],
    [375, 36],
  ] as const;
  for (const flow of [false, true])
    for (const [width, length] of VIEWS)
      test(`${length} characters without a break at ${width} px, ${flow ? "the document" : "the region"} scrolling: let go, and stuck again once the value has gone`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await start(
          page,
          `?cols=30&stickyCols=name${flow ? "&stickyHeader" : ""}`,
        );
        await expect.poll(() => moved(page, flow)).toBeLessThanOrEqual(1);
        await back(page, flow);
        const before = (await rectOf(headerOf(page, "Code"))).width;
        await set(page, { firstName: "W".repeat(length) });
        await expect.poll(() => moved(page, flow)).toBeGreaterThanOrEqual(399);
        // Each other column can be read: Code's cell is on top somewhere along the way
        await headerOf(page, "Code").scrollIntoViewIfNeeded();
        await expect
          .poll(async () => (await rectOf(headerOf(page, "Code"))).width)
          .toBeCloseTo(before, 0);
        await back(page, flow);
        await set(page, { firstName: "Row 001" });
        await expect.poll(() => moved(page, flow)).toBeLessThanOrEqual(1);
      });

  test("a phone with the box, the details button and a name of ordinary width still sticks them", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await start(page, "?cols=30&stickyCols=name&select&detail");
    await set(page, { firstName: "Row 001 of the list" });
    await expect.poll(() => moved(page, false)).toBeLessThan(0);
    await expect.poll(() => moved(page, false)).toBeGreaterThan(-150);
  });

  // 300 px of the table's own are 600 of the window's 800 there, and 600 of the region's 800
  for (const flow of [false, true])
    test(`a table drawn twice as large by \`zoom\` lets go by the room it has there, ${flow ? "the document" : "the region"} scrolling`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 800, height: 800 });
      await start(
        page,
        `?cols=30&stickyCols=name&widths${flow ? "&stickyHeader" : ""}`,
      );
      const widths = (name: number) => ({
        columnState: { hidden: [], widths: { name } },
      });
      await region(page).evaluate((element) =>
        element.parentElement?.style.setProperty("zoom", "2"),
      );
      await set(page, widths(200));
      await expect.poll(() => moved(page, flow)).toBeLessThanOrEqual(1);
      await set(page, widths(300));
      await expect.poll(() => moved(page, flow)).toBeGreaterThanOrEqual(399);
    });

  test("at the limit it does not flicker, and a resize across it lets go and sticks again", async ({
    page,
  }) => {
    await page.setViewportSize(VIEW);
    await start(page, "?cols=30&stickyCols=name&widths");
    const inner = await region(page).evaluate((element) => element.clientWidth);
    const limit = Math.floor(inner * 0.7);
    await set(page, {
      columnState: { hidden: [], widths: { name: limit } },
    });
    await expect.poll(() => moved(page, false)).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: VIEW.width - 20, height: 800 });
    await expect.poll(() => moved(page, false)).toBeGreaterThanOrEqual(399);
    // The same answer frame after frame
    const places = await headerOf(page, "Name").evaluate(async (cell) => {
      const seen = new Set<number>();
      for (let frame = 0; frame < 20; frame++) {
        await new Promise(requestAnimationFrame);
        seen.add(Math.round(cell.getBoundingClientRect().left));
      }
      return seen.size;
    });
    expect(places).toBe(1);
    await page.setViewportSize(VIEW);
    await expect.poll(() => moved(page, false)).toBeLessThanOrEqual(1);
  });

  test("a control that receives focus is brought into view with nothing stuck, right to left as well", async ({
    page,
    browserName,
  }) => {
    await start(page, "?cols=30&stickyCols=name&rtl");
    await set(page, { firstName: "W".repeat(100) });
    const link = page.getByRole("link", { name: "Go Row 002" });
    const button = page.getByRole("button", { name: "Name", exact: true });
    await button.focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(
      page.getByRole("link", { name: /^Go / }).first(),
    ).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(link).toBeFocused();
    await settled(page);
    const box = await rectOf(link);
    const room = await rectOf(region(page));
    expect(box.left).toBeGreaterThanOrEqual(room.left - 1);
    expect(box.right).toBeLessThanOrEqual(room.right + 1);
  });
});
