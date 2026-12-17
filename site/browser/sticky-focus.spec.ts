// The real-browser statement of the focus scroll (spec/table.md section 14: STK-08), against site/sticky.html (the
// page's parameters are listed at the top of site/src/StickyPage.svelte): 50 rows (12 for a walk), the columns Name,
// Code and Date (a link "Go <row>" in each Date cell), 30 columns, selection on, Name and Code `sticky`, `stickyHeader`
// and `stickyTop` 48 with the bar, the document scrolling, the viewport 1280 by 800 CSS px unless a describe names the
// zoom view (640 by 400 at factor 2) or the 320 view (320 by 256 at factor 4) of PRD section 4.3. "The walk" presses
// Tab from "Before the table" through every control of the component and Shift+Tab back, and checks the focused
// control after each key.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { shiftTabKey, tabKey, type TableWindow } from "./reads.ts";

const VIEW = { width: 1280, height: 800 };
const ZOOM = { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };

const BASE = "?cols=30&stickyCols=name,code&select&far";
// A walk's rows: each kind of control is in every row, and 12 rows still overflow each view, so the way back leaves
// controls above the viewport for the browser to bring in under the bar and the stuck header. Measured in Chromium,
// the rows are 89 px high and the page at 1280 by 800 scrolls 433 px. startWalk() checks the room
const WALK = 12;
const BAR = `?stickyHeader&stickyTop=48&bar&${BASE.slice(1)}`;

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });
const before = (page: Page) =>
  page.getByRole("button", { name: "Before the table" });
const header = (page: Page) => page.locator("thead th").first();
// Code's header cell: the box column's, Name's and Code's are the first three
const code = (page: Page) => page.locator("thead th").nth(2);

// Opens the page with `rows` rows and the table drawn: the links of the Date column are there
async function start(page: Page, query: string, rows = 50): Promise<void> {
  await open(page, `/sticky.html${query}&rows=${rows}`);
  await expect(region(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Go Row/ })).toHaveCount(rows);
}

// Opens a walk's page, which must scroll more than DOWN: then the header checks before the walk can scroll it out of
// view, and the walk's way back starts with rows above the viewport to bring in under the bar
async function startWalk(page: Page, query: string): Promise<void> {
  await start(page, query, WALK);
  const scroll = await page.evaluate(
    () => document.documentElement.scrollHeight - innerHeight,
  );
  expect(
    scroll,
    "could not check: the page scrolls too little",
  ).toBeGreaterThan(DOWN);
}

// The window scrolled at once (a page with `scroll-behavior: smooth` would animate a plain scrollTo), and waited for
async function scrollWindow(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    ([left, top]) => window.scrollTo({ left, top, behavior: "instant" }),
    [x, y] as const,
  );
  await expect.poll(() => scrolls(page)).toEqual({ x, y });
}
const scrolls = (page: Page) =>
  page.evaluate(() => ({ x: scrollX, y: scrollY }));

// Two animation frames, as the statement says: the component measures a frame after the browser's own focus scroll. With
// `smooth`, then on until the window's scroll position is the same in two frames in a row (the animation has ended),
// failing after 300 frames
const frames = (page: Page, smooth = false) =>
  page.evaluate(async (wait) => {
    const frame = () =>
      new Promise<void>((done) => requestAnimationFrame(() => done()));
    await frame();
    await frame();
    let last = `${scrollX},${scrollY}`;
    for (let same = 0, left = 300; wait && same < 2; left -= 1) {
      if (left === 0) throw new Error("the scroll never settled in 300 frames");
      await frame();
      const now = `${scrollX},${scrollY}`;
      same = now === last ? same + 1 : 0;
      last = now;
    }
  }, smooth);

// "A key press, then focused": Shift, the control focused by script (it then matches `:focus-visible`), two frames.
// `preventScroll` keeps the browser's own focus scroll out, so only the component's scroll moves the control
async function keyFocus(
  page: Page,
  control: Locator,
  preventScroll = false,
): Promise<void> {
  await page.keyboard.press("Shift");
  await control.evaluate(
    (el: HTMLElement, preventScroll) => el.focus({ preventScroll }),
    preventScroll,
  );
  await expect(control).toBeFocused();
  await expect
    .poll(() => control.evaluate((el) => el.matches(":focus-visible")))
    .toBe(true);
  await frames(page);
}

// What the focused control's outline reaches past its box, its width and offset (none: 0): STK-08's scroll leaves it
// clear too (THEME-71)
const reachOf = (control: Locator) =>
  control.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.outlineStyle === "none"
      ? 0
      : Math.max(
          0,
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset),
        );
  });

// A control a row's least distance is about has an outline that reaches past its box, so the row tests the reach
async function expectReach(control: Locator): Promise<void> {
  await expect
    .poll(() => reachOf(control), {
      message:
        "could not check: the control's outline reaches nothing past its box",
    })
    .toBeGreaterThan(0);
}

// The control's start side less the end side of `edge`, less its outline's reach: the left less the right (in right
// to left, the edge's left less the control's right), or the top less the bottom
async function startGap(
  control: Locator,
  edge: Locator,
  axis: "x" | "y",
): Promise<number> {
  const [one, two, rtl, reach] = await Promise.all([
    control.boundingBox(),
    edge.boundingBox(),
    control.evaluate(
      (element) => getComputedStyle(element).direction === "rtl",
    ),
    reachOf(control),
  ]);
  if (!one || !two) throw new Error("could not check: no box");
  if (axis === "y") return one.y - (two.y + two.height) - reach;
  return (
    (rtl ? two.x - (one.x + one.width) : one.x - (two.x + two.width)) - reach
  );
}

// Scrolls the window, its row to the viewport's middle, or the region so that `control` lies half under Code's cell
async function halfUnderCode(
  page: Page,
  control: Locator,
  by: "window" | "region" = "window",
): Promise<void> {
  await control.evaluate((element, region) => {
    const at = element.getBoundingClientRect();
    const end = document
      .querySelectorAll("thead th")[2]
      .getBoundingClientRect();
    const left =
      getComputedStyle(element).direction === "rtl"
        ? at.right - (end.left + at.width / 2)
        : at.left - (end.right - at.width / 2);
    if (region) document.querySelector(".sdt-region")?.scrollBy({ left });
    else window.scrollBy({ left, top: at.top - innerHeight / 2 });
  }, by === "region");
  await expect.poll(() => startGap(control, code(page), "x")).toBeLessThan(-1);
}

// Scrolls the window so that `control` starts 10 px above the end side of `edge`
async function startAbove(
  page: Page,
  control: Locator,
  edge: Locator,
): Promise<void> {
  const by = await startGap(control, edge, "y");
  const { x, y } = await scrolls(page);
  await scrollWindow(page, x, Math.round(y + by + 10));
  await expect
    .poll(async () => Math.abs((await startGap(control, edge, "y")) + 10))
    .toBeLessThan(1);
}

// The window scrolled down 600 px, where the table's own header would be out of view and body rows are in view
const AWAY = 600;
// A walk's page scrolled down 300 px: the table's header, whose top is 96 px below the page's top in the larger views
// and 120 px in the 320 view, is then out of view, and the page has room for it (startWalk())
const DOWN = 300;
// The page's header is sticky: it holds stickyTop 48 with the document scrolled, then the page goes back to its start
async function expectStuck(page: Page): Promise<void> {
  await scrollWindow(page, 0, DOWN);
  await expect
    .poll(() =>
      header(page).evaluate((cell) => cell.getBoundingClientRect().top),
    )
    .toBeCloseTo(48, 0);
  await scrollWindow(page, 0, 0);
}
// The page's header is not sticky: it scrolls out of view with the table, while body rows are in view
async function expectNotStuck(page: Page): Promise<void> {
  await scrollWindow(page, 0, DOWN);
  await expect(header(page)).not.toBeInViewport();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll("tbody tr")].filter((row) => {
            const box = row.getBoundingClientRect();
            return box.bottom > 0 && box.top < innerHeight;
          }).length,
      ),
    )
    .toBeGreaterThan(0);
  await scrollWindow(page, 0, 0);
}

type Reading = { name: string; problems: string[] } | null;
// The focused control, or null when it is not inside the component. `block` checks the box lies in the viewport and
// its start side is not above the bar's end side nor, in a body or footer row while the header is stuck, above the
// header row's; the inline check is a control in a non-sticky cell of a row that has a sticky cell, whose start side is
// not before the end side of that row's last sticky cell. A sticky cell is read by its computed position (a body cell
// of a column that is not sticky is static, also with the sticky header)
const read = (page: Page, block: boolean, rtl: boolean) =>
  page.evaluate(
    ({ block, rtl }): Reading => {
      const focused = document.activeElement;
      if (!focused || !document.querySelector(".sdt")?.contains(focused))
        return null;
      const box = focused.getBoundingClientRect();
      const name = (
        focused.getAttribute("aria-label") ??
        focused.textContent ??
        ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const problems: string[] = [];
      const at = (n: number) => String(Math.round(n));
      // The viewport, the bar and, in a body or footer row while the header is stuck, the header row
      const blockChecks = (): void => {
        if (
          box.bottom <= 0 ||
          box.top >= innerHeight ||
          box.right <= 0 ||
          box.left >= innerWidth
        )
          problems.push(`outside the viewport: top ${at(box.top)}`);
        const bar = document.querySelector(".bar");
        if (bar && box.top < bar.getBoundingClientRect().bottom - 1)
          problems.push(
            `top ${at(box.top)} is above the bar's end ${at(bar.getBoundingClientRect().bottom)}`,
          );
        const cell = document.querySelector("thead th");
        // The whole `thead` sticks (STK-01); its cells are sticky positioned anyway where a column is sticky
        const head = cell?.closest("thead");
        const stuck = !!head && getComputedStyle(head).position === "sticky";
        if (!stuck || !cell || !focused.closest("tbody, tfoot")) return;
        const end = cell.getBoundingClientRect().bottom;
        if (box.top < end - 1)
          problems.push(
            `top ${at(box.top)} is above the header row's end ${at(end)}`,
          );
      };
      // The last sticky cell of the control's body or footer row, for a control in a non-sticky cell
      const inlineChecks = (): void => {
        const row = focused.closest("tbody > tr, tfoot > tr");
        const cell = focused.closest("td, th");
        const stuck = row
          ? [...row.children].filter(
              (child) => getComputedStyle(child).position === "sticky",
            )
          : [];
        const last = stuck.at(-1);
        if (!last || !cell || stuck.includes(cell)) return;
        const end = last.getBoundingClientRect();
        if (rtl ? box.right > end.left + 1 : box.left < end.right - 1)
          problems.push(
            rtl
              ? `right ${at(box.right)} is before the sticky cells' end ${at(end.left)}`
              : `left ${at(box.left)} is before the sticky cells' end ${at(end.right)}`,
          );
      };
      if (block) blockChecks();
      inlineChecks();
      return { name, problems };
    },
    { block, rtl },
  );

// One direction of the walk: `key` until the focus has left the component, a check after each key. The first Shift+Tab
// of the way back lands on the last control from outside it, so the way back is checked from the last control on
async function walkOne(
  page: Page,
  key: string,
  how: { block: boolean; rtl: boolean; smooth: boolean },
): Promise<{ names: string[]; problems: string[] }> {
  const names: string[] = [];
  const problems: string[] = [];
  for (let presses = 0; presses < 400; presses += 1) {
    await page.keyboard.press(key);
    await frames(page, how.smooth);
    const found = await read(page, how.block, how.rtl);
    if (!found) return { names, problems };
    names.push(found.name);
    problems.push(...found.problems.map((p) => `${found.name}: ${p}`));
  }
  throw new Error("the walk never left the component");
}

// The walk: Tab through every control, then Shift+Tab back from the last one; `block` false: its inline check only
async function walk(
  page: Page,
  browserName: string,
  how: { block?: boolean; rtl?: boolean; smooth?: boolean } = {},
): Promise<void> {
  const options = { block: true, rtl: false, smooth: false, ...how };
  await before(page).focus();
  await expect(before(page), "could not check: no focus").toBeFocused();
  const forward = await walkOne(page, tabKey(browserName), options);
  const back = await walkOne(page, shiftTabKey(browserName), options);
  // Every control was visited, both ways: the sort button, the box column's boxes, the Go links and the Far links
  expect(forward.names.filter((name) => /^Go Row/.test(name))).toHaveLength(
    WALK,
  );
  expect(forward.names.at(-1)).toBe(`Far Row ${String(WALK).padStart(3, "0")}`);
  expect([...back.names].reverse()).toEqual(forward.names);
  const failures = [...forward.problems, ...back.problems];
  expect({ count: failures.length, first: failures.slice(0, 5) }).toEqual({
    count: 0,
    first: [],
  });
}

// The page of `query` with "Note Row 020" half under Code, then a mouse click on its visible half: the field, focused
async function clickField(page: Page, query: string): Promise<Locator> {
  await start(page, query);
  const field = page.getByRole("textbox", { name: "Note Row 020" });
  await halfUnderCode(page, field);
  const [box, end] = await Promise.all([
    field.boundingBox(),
    code(page).boundingBox(),
  ]);
  if (!box || !end) throw new Error("could not check: no box");
  const right = end.x + end.width;
  await page.mouse.click((right + box.x + box.width) / 2, box.y + 5);
  await expect(field).toBeFocused();
  await frames(page);
  return field;
}

// @spec("STK-08")
test.describe("STK-08, a control that receives keyboard focus is not left hidden by the bar, the stuck header or a sticky column", () => {
  test.describe.configure({ timeout: 120_000 });

  test.describe("1280 by 800", () => {
    test.use({ viewport: VIEW });

    test("the walk", async ({ page, browserName }) => {
      await startWalk(page, BAR);
      await expectStuck(page);
      await walk(page, browserName);
    });

    test("dir=rtl on the page's html element: the walk", async ({
      page,
      browserName,
    }) => {
      await startWalk(page, `${BAR}&rtl`);
      await expectStuck(page);
      await walk(page, browserName, { rtl: true });
    });

    test("scroll-behavior: smooth on the page's html element: the walk, each check read once the scroll position is the same in two frames", async ({
      page,
      browserName,
    }) => {
      await startWalk(page, `${BAR}&smooth`);
      // Smooth scrolling is in effect: a scroll by script DOWN px down has not ended two frames later
      const early = await page.evaluate(async (top) => {
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        window.scrollBy({ top });
        await frame();
        await frame();
        return scrollY;
      }, DOWN);
      expect(early).toBeLessThan(DOWN);
      await expect.poll(() => scrolls(page)).toEqual({ x: 0, y: DOWN });
      await scrollWindow(page, 0, 0);
      await expectStuck(page);
      await walk(page, browserName, { smooth: true });
    });
    // A control the component itself moves focus to receives keyboard focus too: FILT-24 focuses Kind's filter button
    // without a scroll of its own, and STK-08's scroll brings it in (A11Y-38's exception)
    test("FILT-50's page with stickyHeader, the table 3000 px wide, Kind's filter applied and its filter button past the viewport's end: Enter on its badge (focus moves to that button) scrolls the window sideways until the button is in view", async ({
      page,
    }) => {
      await open(page, "/filter-dialog.html?answer&stickyHeader");
      // A wide table: the page's four columns spread over 3000 px, set through the CSSOM (the page's CSP allows no
      // style element), so the document scrolls sideways
      await page.evaluate(() => {
        document
          .querySelector("table")
          ?.style.setProperty("min-width", "3000px");
        (window as unknown as TableWindow).__table.set({
          filters: { kind: { kind: "categorical", selected: ["k1"] } },
        });
      });
      const button = page.getByRole("button", {
        name: "Filter Kind",
        exact: true,
      });
      const box = () =>
        button.evaluate((el) => {
          const { left, right } = el.getBoundingClientRect();
          return { left, right, width: innerWidth };
        });
      const badge = page.getByRole("button", { name: /^Clear filter Kind/ });
      await expect(badge).toBeVisible();
      await badge.focus();
      await frames(page);
      await expect.poll(() => scrolls(page)).toEqual({ x: 0, y: 0 });
      const start = await box();
      expect(
        start.right,
        "could not check: Kind's filter button ends inside the viewport",
      ).toBeGreaterThan(start.width);
      await page.keyboard.press("Enter");
      await expect(button).toBeFocused();
      await frames(page);
      await expect
        .poll(async () => {
          const { left, right, width } = await box();
          const { x } = await scrolls(page);
          return { inView: left >= 0 && right <= width, sideways: x > 0 };
        })
        .toEqual({ inView: true, sideways: true });
    });
  });

  test.describe("the zoom view", () => {
    test.use(ZOOM);
    test("the header is not sticky: the walk", async ({
      page,
      browserName,
    }) => {
      await startWalk(page, BAR.replace("stickyTop=48", "stickyTop=100"));
      await expectNotStuck(page);
      await walk(page, browserName);
    });
  });

  test.describe("the 320 view", () => {
    test.use(NARROW);
    test("the header is not sticky: the walk", async ({
      page,
      browserName,
    }) => {
      await startWalk(page, BAR);
      await expectNotStuck(page);
      await walk(page, browserName);
    });

    test("no stickyHeader, no bar, the region scrolls sideways: the walk, its inline check only", async ({
      page,
      browserName,
    }) => {
      await startWalk(page, BASE);
      await walk(page, browserName, { block: false });
    });
  });

  test.describe("what the component leaves alone", () => {
    test.use({ viewport: VIEW });

    test("a detail row holds the link after a text, the window scrolled sideways 100 px: Tab from the control before it onto it leaves the scroll position as it is", async ({
      page,
      browserName,
    }) => {
      // No "Far" links here: the control before "Open Row 001" is then the Go link of row 1
      await start(page, `${BAR.replace("&far", "")}&detail&expanded`);
      // The control before it focused first, then the window scrolled: the component clears a focused Go link that
      // lies under the sticky cells of its own row, so the scroll comes after that focus
      const go = page.getByRole("link", { name: "Go Row 001" });
      await go.focus();
      await expect(go).toBeFocused();
      await frames(page);
      await scrollWindow(page, 100, 0);
      const link = page.getByRole("link", { name: "Open Row 001" });
      await expect(link).toBeVisible();
      // The link lies where a sticky column of another row would cover it, yet wholly inside the viewport (so the
      // browser's own focus scroll has nothing to do): the code's right edge is past the link's start
      const room = await link.evaluate((element) => {
        const code = document.querySelectorAll("thead th")[3];
        return {
          left: element.getBoundingClientRect().left,
          under: code.getBoundingClientRect().right,
        };
      });
      expect(room.left).toBeGreaterThanOrEqual(0);
      expect(room.left).toBeLessThan(room.under);
      await page.keyboard.press(tabKey(browserName));
      await expect(link).toBeFocused();
      await frames(page);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual({
        x: 100,
        y: 0,
      });
    });

    test("the window scrolled down and sideways so that a Go link lies half under Code: a mouse click on it leaves the scroll position as it is", async ({
      page,
      browserName,
    }) => {
      await start(page, BAR);
      const link = page.getByRole("link", { name: "Go Row 020" });
      // Scrolls the link to the middle of the viewport and half under Code's cell (which stays at its offset)
      await link.evaluate((element) => {
        const at = element.getBoundingClientRect();
        const code = document
          .querySelectorAll("thead th")[2]
          .getBoundingClientRect();
        window.scrollTo({
          left: scrollX + at.left - (code.right - at.width / 2),
          top: scrollY + at.top - innerHeight / 2,
          behavior: "instant",
        });
      });
      // The visible half of the link: where the pointer goes, and the link is what lies there
      const half = () =>
        link.evaluate((element) => {
          const at = element.getBoundingClientRect();
          const code = document
            .querySelectorAll("thead th")[2]
            .getBoundingClientRect();
          const x = (code.right + at.right) / 2;
          const y = (at.top + at.bottom) / 2;
          return {
            half: at.left < code.right - 1 && at.right > code.right + 1,
            hit: document.elementFromPoint(x, y) === element,
            x,
            y,
          };
        });
      await expect.poll(half).toMatchObject({ half: true, hit: true });
      const room = await half();
      const scrolled = await scrolls(page);
      expect(scrolled.x).toBeGreaterThan(0);
      expect(scrolled.y).toBeGreaterThan(0);
      // The pointer's place is the behaviour: the visible half of the link
      await page.mouse.click(room.x, room.y);
      // Chromium and Firefox focus a link on a click; WebKit does not
      if (browserName !== "webkit") await expect(link).toBeFocused();
      await frames(page);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual(scrolled);
    });

    for (const [kind, query, control, shown] of [
      ["popover element", "&popover", "Popover action", "[popover]"],
      ["modal dialog", "&dialog", "Dialog action", "dialog"],
    ] as const)
      test(`an application ${kind} in row 1's Date cell at the viewport's top left, holding a button: a key press, then that button focused, leaves the scroll position as it is`, async ({
        page,
      }) => {
        await start(page, `${BAR}${query}`);
        await expect(page.locator(shown)).toBeVisible();
        await scrollWindow(page, 100, 300);
        const button = page.getByRole("button", { name: control });
        // The button lies at the top left, under the bar's place and where the sticky columns are
        const at = await button.evaluate((element) => {
          const { top, left } = element.getBoundingClientRect();
          return { top, left };
        });
        expect(at.top).toBeLessThan(48);
        expect(at.left).toBeLessThan(100);
        // showModal() focuses the dialog's button as it opens: blurred first, so the focus below is a focus event
        await button.evaluate((element) => (element as HTMLElement).blur());
        await expect(button).not.toBeFocused();
        await keyFocus(page, button);
        await expect(readOnce(() => scrolls(page))).resolves.toEqual({
          x: 100,
          y: 300,
        });
      });

    test("the window scrolled 600 px down and 100 px sideways: a key press, then Name's sort button focused, then the box of the row nearest the viewport's middle, leaves the scroll position as it is after each", async ({
      page,
    }) => {
      await start(page, BAR);
      await scrollWindow(page, 100, AWAY);
      await keyFocus(page, page.locator("thead th").nth(1).getByRole("button"));
      await expect(readOnce(() => scrolls(page))).resolves.toEqual({
        x: 100,
        y: AWAY,
      });
      const name = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll("tbody input")];
        const off = (box: Element) =>
          Math.abs(box.getBoundingClientRect().top - innerHeight / 2);
        return boxes
          .sort((a, b) => off(a) - off(b))[0]
          .getAttribute("aria-label");
      });
      expect(name).toMatch(/^Select row Row/);
      await keyFocus(
        page,
        page.getByRole("checkbox", { name: name ?? "", exact: true }),
      );
      await expect(readOnce(() => scrolls(page))).resolves.toEqual({
        x: 100,
        y: AWAY,
      });
    });

    test("a nested table in row 1's detail, starting 10 px above the stuck header row's end: a key press, its Try again focused, then Enter (focus moves to the nested table) leaves the scroll position as it is", async ({
      page,
    }) => {
      await start(page, `${BAR.replace("&far", "")}&detail&expanded&nested`);
      await scrollWindow(page, 0, AWAY);
      const inner = page
        .getByRole("region", { name: "Inner table" })
        .locator("table");
      await startAbove(page, inner, header(page));
      // The outer header is stuck at the bar's end
      await expect
        .poll(() =>
          header(page).evaluate((cell) => cell.getBoundingClientRect().top),
        )
        .toBeCloseTo(48, 0);
      const retry = page.getByRole("button", { name: "Try again" });
      await keyFocus(page, retry);
      // Still under the header: the focus of Try again moved nothing
      await expect
        .poll(() => startGap(inner, header(page), "y"))
        .toBeLessThan(0);
      const before = await scrolls(page);
      await page.keyboard.press("Enter");
      await expect(inner).toBeFocused();
      await expect
        .poll(() => inner.evaluate((el) => el.matches(":focus-visible")))
        .toBe(true);
      await frames(page);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual(before);
    });

    test("FILT-50's page with stickyHeader and 60 rows, Name hidden with its text filter applied: Enter on its badge (focus moves to the region) leaves the scroll position as it is", async ({
      page,
    }) => {
      await open(page, "/filter-dialog.html?answer&stickyHeader&rows=60");
      await page.evaluate(() =>
        (window as unknown as TableWindow).__table.set({
          hidden: ["name"],
          filters: { name: { kind: "text", text: "x1" } },
        }),
      );
      // Two settings keep the browser's own scrolls out of the reading, so only the component could move the page.
      // `overflow-anchor: none`: when the badge's row goes, the browser's scroll anchoring would shift the page by its
      // 50 px. The region starts 20 px above the viewport: the browser's own focus scroll leaves a region taller than
      // the viewport alone only then (at its top inside, it aligns that top with the viewport's, which would hide the
      // jump). The badge is focused first, while it is in view, and two frames pass, so the focus scrolls of the badge
      // (the browser's and the component's) are over before the window is scrolled
      await page.evaluate(() =>
        document.documentElement.style.setProperty("overflow-anchor", "none"),
      );
      const badge = page.getByRole("button", { name: /^Clear filter Name/ });
      await expect(badge).toBeVisible();
      const items = page.getByRole("region", { name: "Items table" });
      await badge.focus();
      await expect(badge).toBeFocused();
      await frames(page);
      const top = await items.evaluate(
        (el) => el.getBoundingClientRect().top + scrollY,
      );
      const before = { x: 0, y: Math.round(top) + 20 };
      await scrollWindow(page, before.x, before.y);
      await page.keyboard.press("Enter");
      await expect(items).toBeFocused();
      await expect
        .poll(() => items.evaluate((el) => el.matches(":focus-visible")))
        .toBe(true);
      await frames(page);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual(before);
    });
    // A control in no row of the table: the skip link before the region, its target after it. Each, with its outline's
    // reach, starts before the region's inner start, where a band of the region's box would scroll the region back. In
    // WebKit a scroll by script also ends the browser's own focus scroll when the component's frame comes first (#951)
    test("no stickyHeader, no bar, the region scrolled 100 px sideways: Tab from Before the table onto the skip link, then Enter (focus moves to its target after the region), leaves the region's scroll position as it is after each", async ({
      page,
      browserName,
    }) => {
      await start(page, BASE);
      const sideways = () => region(page).evaluate((box) => box.scrollLeft);
      // Whether the focused control, its outline's reach counted, starts before the region's inner start
      const outOfBand = () =>
        page.evaluate(() => {
          const control = document.activeElement!;
          const style = getComputedStyle(control);
          const reach =
            style.outlineStyle === "none"
              ? 0
              : parseFloat(style.outlineWidth) +
                parseFloat(style.outlineOffset);
          const box = document.querySelector(".sdt-region")!;
          return (
            control.getBoundingClientRect().left - reach <
            box.getBoundingClientRect().left + box.clientLeft
          );
        });
      await region(page).evaluate((box) => {
        box.scrollLeft = 100;
      });
      await expect.poll(sideways).toBe(100);
      await before(page).focus();
      await page.keyboard.press(tabKey(browserName));
      const skip = page.getByRole("link", {
        name: "Skip past table",
        exact: true,
      });
      await expect(skip).toBeFocused();
      await expect
        .poll(outOfBand, {
          message: "could not check: the skip link lies in the region's band",
        })
        .toBe(true);
      await frames(page);
      await expect(readOnce(sideways)).resolves.toBe(100);
      await page.keyboard.press("Enter");
      await expect(skip).not.toBeFocused();
      // Focus the component would act on: keyboard focus, not exempt
      await expect
        .poll(() =>
          page.evaluate(() =>
            document.activeElement!.matches(":focus-visible"),
          ),
        )
        .toBe(true);
      await expect
        .poll(outOfBand, {
          message: "could not check: the target lies in the region's band",
        })
        .toBe(true);
      await frames(page);
      await expect(readOnce(sideways)).resolves.toBe(100);
    });
    // With nothing sticky the component leaves every focus to the browser, also one that asks for no scroll
    test("nothing sticky, the region at its start: a key press, then Far Row 001 focused with preventScroll, leaves the region's scroll position at 0", async ({
      page,
    }) => {
      await start(page, "?cols=30&far");
      const far = page.getByRole("link", { name: "Far Row 001" });
      const out = () =>
        far.evaluate((link) => {
          const room = link.closest(".sdt-region")!.getBoundingClientRect();
          return link.getBoundingClientRect().left - room.right;
        });
      await expect
        .poll(out, { message: "could not check: Far Row 001 is in view" })
        .toBeGreaterThan(0);
      await page.keyboard.press("Shift");
      await far.evaluate((link: HTMLElement) =>
        link.focus({ preventScroll: true }),
      );
      await expect(far).toBeFocused();
      // Focus the component would act on: keyboard focus, not exempt
      await expect
        .poll(() => far.evaluate((el) => el.matches(":focus-visible")))
        .toBe(true);
      await frames(page);
      await expect(
        readOnce(() => region(page).evaluate((box) => box.scrollLeft)),
      ).resolves.toBe(0);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual({
        x: 0,
        y: 0,
      });
    });
  });

  test.describe("the least distance", () => {
    test.use({ viewport: VIEW });

    for (const rtl of [false, true])
      test(`${rtl ? "dir=rtl on the page's html element, " : ""}Go Row 020 half under Code: a key press, then that link focused, puts its inline start within 1 px of Code's end`, async ({
        page,
      }) => {
        await start(page, rtl ? `${BAR}&rtl` : BAR);
        const link = page.getByRole("link", { name: "Go Row 020" });
        await halfUnderCode(page, link);
        await keyFocus(page, link);
        await expectReach(link);
        await expect
          .poll(async () => Math.abs(await startGap(link, code(page), "x")))
          .toBeLessThan(1);
      });

    for (const [name, row, query] of [
      ["Go Row 020", "a body row", BAR],
      ["Foot link", "the footer row", BAR],
      [
        "Go Row 020",
        "a body row, no column sticky",
        "?stickyHeader&stickyTop=48&bar&cols=30&select&far",
      ],
    ])
      test(`${name} in ${row}, starting 10 px above the stuck header row's end: a key press, then that link focused, puts its block start within 1 px of the header row's end`, async ({
        page,
      }) => {
        await start(page, `${query}&footLink`);
        await scrollWindow(page, 0, AWAY);
        const link = page.getByRole("link", { name });
        await startAbove(page, link, header(page));
        await keyFocus(page, link);
        await expectReach(link);
        await expect
          .poll(async () => Math.abs(await startGap(link, header(page), "y")))
          .toBeLessThan(1);
      });

    test("no stickyHeader, the table inside an application modal dialog, the region scrolled so that Go Row 001 lies half under Code: a key press, then that link focused, puts its inline start within 1 px of Code's end", async ({
      page,
    }) => {
      await start(page, `${BASE}&inDialog`);
      const link = page.getByRole("link", { name: "Go Row 001" });
      await halfUnderCode(page, link, "region");
      await keyFocus(page, link);
      await expectReach(link);
      await expect
        .poll(async () => Math.abs(await startGap(link, code(page), "x")))
        .toBeLessThan(1);
    });

    // The band in the region is its inner box, placed past the inline start border: it ends at the inner end
    test("no stickyHeader, an 8 px border at the region's inline start, the viewport narrowed so that Go Row 001 ends past the region's inner end by less than the room before it: a key press, then that link focused with preventScroll, puts its inline end within 1 px of the inner end", async ({
      page,
    }) => {
      await start(page, `${BASE}&regionBorder`);
      const link = page.getByRole("link", { name: "Go Row 001" });
      // The link's end less the region's inner end, and its start less Code's end
      const gaps = () =>
        link.evaluate((element) => {
          const room = element.closest<HTMLElement>(".sdt-region")!;
          const inner =
            room.getBoundingClientRect().left +
            room.clientLeft +
            room.clientWidth;
          const at = element.getBoundingClientRect();
          const code = document.querySelectorAll("thead th")[2];
          return {
            end: at.right - inner,
            start: at.left - code.getBoundingClientRect().right,
            border: room.clientLeft,
          };
        });
      const box = await link.boundingBox();
      if (!box) throw new Error("could not check: no box");
      // Narrowed twice: the second step takes back what the page's own scrollbar or margin leaves after the region
      let width = Math.floor(box.x + box.width) - 4;
      await page.setViewportSize({ width, height: VIEW.height });
      width += Math.round((await gaps()).end - 4);
      await page.setViewportSize({ width, height: VIEW.height });
      const first = await gaps();
      expect(first.border, "could not check: no border").toBe(8);
      // Past the inner end by less than the room before it, so the least distance brings the end in and not the start
      expect(
        first.end,
        "could not check: the link must lie past the inner end",
      ).toBeGreaterThan(1);
      expect(first.end, "could not check: no room").toBeLessThan(first.start);
      // What is measured is the component's scroll, the browser's own held off: WebKit's own focus scroll brings a
      // partly clipped link in with its focus ring and whole-pixel offsets, about 1.4 px past the least distance on
      // Linux, sometimes before the component's frame and sometimes after it; Chromium and Firefox leave it to the
      // component. WebKit truncates the component's offset to a whole pixel, under 1 px
      await keyFocus(page, link, true);
      await expectReach(link);
      await expect
        .poll(async () => Math.abs((await gaps()).end + (await reachOf(link))))
        .toBeLessThan(1);
    });

    test("a text field half under Code: a mouse click on its visible half focuses it and puts its inline start within 1 px of Code's end", async ({
      page,
    }) => {
      const field = await clickField(page, `${BAR}&field`);
      await expectReach(field);
      await expect
        .poll(async () => Math.abs(await startGap(field, code(page), "x")))
        .toBeLessThan(1);
    });

    // A control 0 by 0 px has a box all the same, and its ring is drawn around it (THEME-71)
    test("a button 0 by 0 px with a ring, at Code's end: a key press, then that button focused, puts its inline start its outline's reach, within 1 px, past Code's end", async ({
      page,
    }) => {
      await start(page, `${BAR}&zeroSize`);
      const button = page.getByRole("button", { name: "Mark Row 020" });
      await expect
        .poll(
          () =>
            button.evaluate((element) => {
              const box = element.getBoundingClientRect();
              return [box.width, box.height];
            }),
          { message: "could not check: the button is not 0 by 0" },
        )
        .toEqual([0, 0]);
      // At least 1 px under Code (whole px: WebKit drops a fraction of scrollBy): the button's ring, not yet drawn,
      // would lie under Code too
      await button.evaluate((element) => {
        const at = element.getBoundingClientRect();
        const end = document
          .querySelectorAll("thead th")[2]
          .getBoundingClientRect();
        window.scrollBy({
          left: Math.ceil(at.left - (end.right - 1)),
          top: at.top - innerHeight / 2,
        });
      });
      await expect
        .poll(async () => startGap(button, code(page), "x"))
        .toBeLessThan(-0.5);
      await keyFocus(page, button);
      await expectReach(button);
      await expect
        .poll(async () => Math.abs(await startGap(button, code(page), "x")))
        .toBeLessThan(1);
    });

    // An outline the application turns off reaches nothing, though the browsers still report its width
    test("the same text field with the application's outline: none: a mouse click puts its inline start, with no reach, within 1 px of Code's end", async ({
      page,
    }) => {
      const field = await clickField(page, `${BAR}&field&bareField`);
      await expect
        .poll(
          () =>
            field.evaluate((element) => {
              const style = getComputedStyle(element);
              return [style.outlineStyle, parseFloat(style.outlineWidth) > 0];
            }),
          { message: "could not check: no outline width to leave out" },
        )
        .toEqual(["none", true]);
      await expect
        .poll(async () => Math.abs(await startGap(field, code(page), "x")))
        .toBeLessThan(1);
    });

    test.describe("the zoom view", () => {
      test.use(ZOOM);
      test("Go Row 005 starting 10 px above the bar's end: a key press, then that link focused, puts its block start within 1 px of the bar's end", async ({
        page,
      }) => {
        await start(page, BAR.replace("stickyTop=48", "stickyTop=100"));
        const link = page.getByRole("link", { name: "Go Row 005" });
        await startAbove(page, link, page.locator(".bar"));
        await keyFocus(page, link);
        await expectReach(link);
        await expect
          .poll(async () =>
            Math.abs(await startGap(link, page.locator(".bar"), "y")),
          )
          .toBeLessThan(1);
      });

      test("the header is not sticky, a text area 290 px high in row 1 starting below the header in view and ending past the viewport: a key press, then that text area focused, puts its block end, past its outline's reach, within 1 px of the viewport's end", async ({
        page,
      }) => {
        await start(
          page,
          `${BAR.replace("stickyTop=48", "stickyTop=100")}&tall`,
        );
        await expectNotStuck(page);
        const area = page.getByRole("textbox", { name: "Tall Row 001" });
        // The bar's and the header's block ends, the text area's start, and how far its end lies past the viewport's
        const ends = () =>
          area.evaluate((element) => ({
            bar: document.querySelector(".bar")!.getBoundingClientRect().bottom,
            head: document.querySelector("thead")!.getBoundingClientRect()
              .bottom,
            top: element.getBoundingClientRect().top,
            bottom:
              element.getBoundingClientRect().bottom -
              document.documentElement.clientHeight,
          }));
        // Preconditions: the header's end lies below the bar's and above the text area, the room below the header is
        // less than the text area, and bringing its end into view leaves its start below the bar
        const at = await ends();
        expect(
          at.head,
          "could not check: the header ends above the bar's end",
        ).toBeGreaterThan(at.bar);
        expect(
          at.top,
          "could not check: the text area starts above the header's end",
        ).toBeGreaterThan(at.head);
        expect(
          at.top - at.head,
          "could not check: the text area fits below the header",
        ).toBeLessThan(at.bottom);
        // Its outline's reach counts on both sides (STK-08): at most 3 px, the engines' own rings (Firefox's, MEASURED)
        const reach = 3;
        expect(
          at.top - at.bar - reach,
          "could not check: its end in view would take its start under the bar",
        ).toBeGreaterThanOrEqual(at.bottom + reach);
        await keyFocus(page, area);
        await expectReach(area);
        await expect
          .poll(async () =>
            Math.abs((await ends()).bottom + (await reachOf(area))),
          )
          .toBeLessThan(1);
      });
    });
  });
});
