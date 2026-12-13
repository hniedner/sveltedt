// THEME-71 (spec/table.md section 18): THEME-70's ring is painted whole. For each row of the statement's table the test
// takes a screenshot of a clip around the element focused and one of the same clip blurred, decodes both, and reads the
// one-pixel line through the middle of the ring on each of the four sides (corners left out): a side is painted when at
// least 90 % of its pixels differ by more than 2 levels in some channel. A side outside the viewport is "could not
// check". The shots are taken at device scale factor 1, so a CSS px is a pixel.
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "./fixture.ts";
import { pixels, shot } from "./forced-checks.ts";
import { tabTo } from "./forced.ts";
import { tabKey } from "./reads.ts";

// The most two pixels of one state may differ by in a channel and still count as alike (forced-checks.ts)
const LEVELS = 2;
// The share of a side's pixels that must differ for the side to count as painted
const PAINTED = 0.9;
// The margin of a clip around the element's box, CSS px: the ring (up to 3 px out) and a little more
const GROW = 6;

type Side = "top" | "right" | "bottom" | "left";

// The window's and every scroller's positions, as one string, once they are the same in three reads a frame apart (a
// scroll still moving after 300 frames is "could not check")
const settled = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const read = () =>
          JSON.stringify([
            window.scrollX,
            window.scrollY,
            ...[...document.querySelectorAll("*")].flatMap((element, i) =>
              element.scrollLeft || element.scrollTop
                ? [[i, element.scrollLeft, element.scrollTop]]
                : [],
            ),
          ]);
        let last = read();
        let same = 0;
        let frames = 0;
        const tick = () => {
          const now = read();
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 2) resolve(now);
          else if ((frames += 1) > 300)
            reject(new Error("could not check: the scroll never settled"));
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );

// A side's line of pixels, in viewport CSS px: its fixed coordinate and its span (the corners left out)
type Line = { side: Side; fixed: number; from: number; to: number };

// The four lines through the middle of the ring: 2 CSS px outside the border box for a ring drawn outside (the ring
// covers 1 to 3 px out, the line is its inner pixel), 1 CSS px inside it for a separator (the ring covers
// the 2 px inside the box). Edges are rounded to the pixel grid, as the engines draw an outline there
function linesOf(
  box: { left: number; top: number; right: number; bottom: number },
  inside: boolean,
): Line[] {
  const [l, t, r, b] = [box.left, box.top, box.right, box.bottom].map(
    Math.round,
  ) as [number, number, number, number];
  // The ring's width is 2 px: the corners are the 2 px at each end of an inside side, nothing of the box for an
  // outside one (its ring's corners lie beyond the box)
  const cut = inside ? 2 : 0;
  return inside
    ? [
        { side: "top", fixed: t + 1, from: l + cut, to: r - cut },
        { side: "right", fixed: r - 2, from: t + cut, to: b - cut },
        { side: "bottom", fixed: b - 2, from: l + cut, to: r - cut },
        { side: "left", fixed: l + 1, from: t + cut, to: b - cut },
      ]
    : [
        { side: "top", fixed: t - 2, from: l, to: r },
        { side: "right", fixed: r + 1, from: t, to: b },
        { side: "bottom", fixed: b + 1, from: l, to: r },
        { side: "left", fixed: l - 2, from: t, to: b },
      ];
}

type Measured = { side: Side; share: number };

// The share of each side's pixels that the focused shot paints differently from the blurred one. `element` holds focus
// on entry (and matches :focus-visible), at rest; it ends blurred. Neither the focus nor the blur may scroll
async function measure(
  page: Page,
  element: ElementHandle,
  inside: boolean,
  name: string,
  // The element that draws the ring: the region draws the table's (THEME-71)
  drawn: ElementHandle = element,
  // The sides the row is about: a region taller than the viewport ends below it
  only: readonly Side[] = ["top", "right", "bottom", "left"],
): Promise<Measured[]> {
  expect(
    await page.evaluate(() => window.devicePixelRatio),
    "could not check: the device scale factor is not 1",
  ).toBe(1);
  expect(
    await element.evaluate(
      (e: Element) =>
        document.activeElement === e && e.matches(":focus-visible"),
    ),
    `could not check: ${name} is not focused with :focus-visible`,
  ).toBe(true);
  const scrolled = await settled(page);
  const read = () =>
    drawn.evaluate((e: Element) => {
      const { left, top, right, bottom } = e.getBoundingClientRect();
      const root = document.documentElement;
      return {
        box: { left, top, right, bottom },
        view: { width: root.clientWidth, height: root.clientHeight },
      };
    });
  const { box, view } = await read();
  const lines = linesOf(box, inside).filter(({ side }) => only.includes(side));
  for (const line of lines) {
    const vertical = line.side === "left" || line.side === "right";
    const [across, along] = vertical
      ? [view.width, view.height]
      : [view.height, view.width];
    // A line outside the viewport is not checked: "could not check", the test fails loudly
    expect(
      line.fixed >= 0 &&
        line.fixed < across &&
        line.from >= 0 &&
        line.to <= along &&
        line.to > line.from,
      `could not check: ${name}'s ${line.side} side lies outside the viewport (${JSON.stringify(box)} in ${view.width} by ${view.height})`,
    ).toBe(true);
  }
  const clip = {
    x: Math.max(0, Math.floor(box.left) - GROW),
    y: Math.max(0, Math.floor(box.top) - GROW),
    width: 0,
    height: 0,
  };
  clip.width = Math.min(view.width, Math.ceil(box.right) + GROW) - clip.x;
  clip.height = Math.min(view.height, Math.ceil(box.bottom) + GROW) - clip.y;
  const focused = await shot(page, clip);
  await element.evaluate((e) => (e as HTMLElement).blur());
  expect(
    await settled(page),
    `could not check: blurring ${name} scrolled`,
  ).toBe(scrolled);
  expect(
    (await read()).box,
    `could not check: blurring ${name} moved it`,
  ).toEqual(box);
  const blurred = await shot(page, clip);
  const [a, b] = [pixels(focused), pixels(blurred)];
  expect(
    [a.width, a.height],
    "could not check: the two shots differ in size",
  ).toEqual([b.width, b.height]);
  return lines.map((line) => {
    const vertical = line.side === "left" || line.side === "right";
    let differing = 0;
    for (let along = line.from; along < line.to; along += 1) {
      const x = (vertical ? line.fixed : along) - clip.x;
      const y = (vertical ? along : line.fixed) - clip.y;
      const at = (y * a.width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1)
        if (
          Math.abs((a.rgba[at + channel] ?? 0) - (b.rgba[at + channel] ?? 0)) >
          LEVELS
        ) {
          differing += 1;
          break;
        }
    }
    return { side: line.side, share: differing / (line.to - line.from) };
  });
}

// Fails, naming each side's share, when a side of the ring is not painted
function expectWhole(row: string, sides: Measured[]): void {
  const line = sides
    .map(
      ({ side, share }) =>
        `${side} ${(share * 100).toFixed(0)} % ${share >= PAINTED ? "painted" : "NOT painted"}`,
    )
    .join(", ");
  expect(
    sides.filter(({ share }) => share < PAINTED).map(({ side }) => side),
    `${row}: sides of the ring not painted whole (${line})`,
  ).toEqual([]);
}

// Focuses by script, without a scroll, an element that a key press has just preceded (Shift moves nothing), so
// `:focus-visible` holds for it; the element gets `tabindex="-1"` where the page gives it none
async function focusAfterKey(
  page: Page,
  element: ElementHandle,
): Promise<void> {
  await page.keyboard.press("Shift");
  await element.evaluate((target: Element) => {
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    (target as HTMLElement).focus({ preventScroll: true });
  });
}

const handleOf = async (found: Locator, what: string) => {
  await expect(found, `could not check: ${what} is not unique`).toHaveCount(1);
  const element = await found.elementHandle();
  if (element === null) throw new Error(`could not check: no ${what}`);
  return element;
};

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });

async function openSticky(page: Page, query: string): Promise<void> {
  await page.goto(`/sticky.html${query}`);
  await expect(region(page)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Go Row/ }).first(),
  ).toBeVisible();
}

// The precondition of a sticky row: Name's and Code's header cells are sticky
async function expectStickyCells(page: Page): Promise<void> {
  const positions = await Promise.all(
    [/^Name/, /^Code/].map((name) =>
      page
        .getByRole("columnheader", { name })
        .first()
        .evaluate((th) => getComputedStyle(th).position),
    ),
  );
  expect(positions, "could not check: Name and Code are not sticky").toEqual([
    "sticky",
    "sticky",
  ]);
}

// The element's own row, set on a page: the window scrolled by script to `y`, at once, and waited for
async function scrollWindow(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    ([left, top]) => window.scrollTo({ left, top, behavior: "instant" }),
    [x, y] as const,
  );
  await expect
    .poll(() => page.evaluate(() => [scrollX, scrollY]))
    .toEqual([x, y]);
  await settled(page);
}

// The page keeps 8 px around the region, as an application's layout does; a region flush with the viewport's edge has
// that side of its ring outside the viewport (THEME-71's stated limit)
async function roomAround(page: Page): Promise<void> {
  await page.evaluate(() => (document.body.style.padding = "8px"));
  await expect
    .poll(() =>
      page
        .locator(".sdt-region")
        .evaluate((e) => Math.round(e.getBoundingClientRect().left)),
    )
    .toBeGreaterThanOrEqual(8);
}

// @spec("THEME-71")
test.describe("THEME-71", () => {
  // One CSS px is one pixel of the shots (WebKit's project is at factor 2)
  test.use({ deviceScaleFactor: 1 });

  const check = async (
    page: Page,
    row: string,
    element: ElementHandle,
    inside = false,
    drawn: ElementHandle = element,
    only?: readonly Side[],
  ) => expectWhole(row, await measure(page, element, inside, row, drawn, only));

  for (const [which, selector] of [
    ["the first body row's box", "tbody tr:first-child .sdt-box > input"],
    ["the header box", "thead .sdt-box > input"],
  ] as const)
    test(`the full page, nothing scrolled: ${which}`, async ({ page }) => {
      await page.goto("/full.html?tokens=light");
      const box = page.locator(selector);
      await expect(box).toBeVisible();
      const element = await handleOf(box, which);
      await focusAfterKey(page, element);
      await check(page, which, element);
    });

  for (const [which, name] of [
    ["Name's separator", /^Name/],
    ["the last column's separator", /^Date/],
  ] as const)
    test(`sticky columns, Name and Code sticky, resizable: ${which}`, async ({
      page,
    }) => {
      await openSticky(page, "?widths&stickyCols=name,code&rows=3");
      await expectStickyCells(page);
      const separator = page.getByRole("separator", { name });
      const element = await handleOf(separator, which);
      await focusAfterKey(page, element);
      // A separator draws its ring inside its own box
      await check(page, which, element, true);
    });

  test("sticky columns, nothing scrolled: the table", async ({ page }) => {
    await openSticky(page, "?stickyCols=name,code&rows=3");
    await roomAround(page);
    await expectStickyCells(page);
    const element = await handleOf(page.locator("table.sdt-table"), "table");
    await focusAfterKey(page, element);
    // The table's ring is the region's, outside it
    await check(
      page,
      "the table",
      element,
      false,
      await handleOf(region(page), "region"),
    );
  });

  test("sticky columns, the region scrolled sideways by 200 px: the region", async ({
    page,
  }) => {
    await openSticky(page, "?cols=30&stickyCols=name,code&rows=3");
    await roomAround(page);
    await expectStickyCells(page);
    const element = await handleOf(region(page), "region");
    expect(
      await element.evaluate((e) => e.scrollWidth - e.clientWidth),
      "could not check: the region does not overflow by 200 px",
    ).toBeGreaterThan(200);
    await element.evaluate((e) => (e.scrollLeft = 200));
    await expect.poll(() => element.evaluate((e) => e.scrollLeft)).toBe(200);
    await focusAfterKey(page, element);
    await check(page, "the region", element);
  });

  test.describe("a viewport 600 px wide", () => {
    test.use({ viewport: { width: 600, height: 720 } });
    // Taller than the viewport, the region is brought to its top by the browsers' own focus scroll (Chromium and
    // WebKit), which its scroll margin leaves room for; its other sides run past the viewport's end
    test("the table page, 30 columns: the region, reached by Tab, its top side", async ({
      page,
      browserName,
    }) => {
      await page.goto("/table.html?cols=30");
      await roomAround(page);
      const area = page.getByRole("region", { name: "Orders table" });
      // The observer makes the region a Tab stop once its content overflows
      await expect(area).toHaveAttribute("tabindex", "0");
      expect(
        await area.evaluate(
          (e) => e.getBoundingClientRect().height > innerHeight,
        ),
        "could not check: the region is not taller than the viewport",
      ).toBe(true);
      const element = await tabTo(page, tabKey(browserName), "Orders table");
      await check(page, "the region reached by Tab", element, false, element, [
        "top",
      ]);
    });
  });

  test("the stuck header, the window scrolled 300 px: a body row's box, the first below the header", async ({
    page,
  }) => {
    await openSticky(
      page,
      "?stickyHeader&cols=30&stickyCols=name,code&select&rows=50",
    );
    await expectStickyCells(page);
    await scrollWindow(page, 0, 300);
    const stuck = await page.evaluate(() => {
      const tr = document.querySelector("thead") as HTMLElement;
      return {
        position: getComputedStyle(tr).position,
        top: tr.getBoundingClientRect().top,
      };
    });
    expect(
      stuck,
      "could not check: the header is not stuck at the viewport's top",
    ).toEqual({ position: "sticky", top: expect.closeTo(0, 0) });
    // The first row whose box starts at or below the header row's block-end side
    const index = await page.evaluate(() => {
      const bottom = document
        .querySelector("thead")
        ?.getBoundingClientRect().bottom;
      const boxes = [...document.querySelectorAll("tbody tr .sdt-box > input")];
      return boxes.findIndex(
        (box) => box.getBoundingClientRect().top >= (bottom ?? Infinity),
      );
    });
    expect(
      index,
      "could not check: no row box below the header",
    ).toBeGreaterThan(-1);
    const element = await handleOf(
      page.locator("tbody tr .sdt-box > input").nth(index),
      "row box",
    );
    await focusAfterKey(page, element);
    await check(page, "a body row's box below the header", element);
  });

  test.describe("the 320 view", () => {
    test.use({ viewport: { width: 320, height: 640 } });
    test("the region narrower than the table: the last column's sort button, reached by Tab", async ({
      page,
      browserName,
    }) => {
      await page.goto("/full.html?tokens=light");
      const area = page.locator(".sdt-region");
      await expect(area).toBeVisible();
      const handle = await handleOf(area, "region");
      expect(
        await handle.evaluate((e) => e.scrollWidth > e.clientWidth),
        "could not check: the region is not narrower than the table",
      ).toBe(true);
      const before = await handleOf(
        page.getByRole("separator", { name: "Code width" }),
        "Code's separator",
      );
      await focusAfterKey(page, before);
      await page.keyboard.press(tabKey(browserName));
      const sort = await page.evaluateHandle(() => document.activeElement);
      const element = sort.asElement();
      expect(
        await element?.evaluate(
          (e) => e.matches("th .sdt-sort") && /^Date/.test(e.textContent ?? ""),
        ),
        "could not check: Tab did not reach the last column's sort button",
      ).toBe(true);
      if (element === null) throw new Error("could not check: no focus");
      await check(page, "the last column's sort button", element);
    });
  });

  test("an open filter dialog whose options scroll: its last option's box, reached by Tab", async ({
    page,
    browserName,
  }) => {
    await page.goto("/filter-dialog.html?many");
    await page
      .getByRole("button", { name: "Filter Kind", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const handle = await handleOf(dialog, "dialog");
    const options = dialog.locator(".sdt-option input");
    await expect(options).toHaveCount(40);
    expect(
      await handle.evaluate((e) => e.scrollHeight > e.clientHeight),
      "could not check: the dialog's options do not scroll",
    ).toBe(true);
    await handle.evaluate((e) => (e.scrollTop = 0));
    await settled(page);
    const last = await handleOf(options.last(), "last option");
    await focusAfterKey(page, await handleOf(options.nth(38), "option 39"));
    expect(
      await handle.evaluate((e) => e.scrollTop),
      "could not check: the dialog already lies at its end",
    ).toBeLessThan(
      await handle.evaluate((e) => e.scrollHeight - e.clientHeight),
    );
    await page.keyboard.press(tabKey(browserName));
    expect(
      await last.evaluate((e) => document.activeElement === e),
      "could not check: Tab did not reach the last option",
    ).toBe(true);
    await check(page, "the dialog's last option's box", last);
  });
});
