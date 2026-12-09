// The real-browser statement of the focus scroll (spec/table.md section 14: STK-08), against site/sticky.html (the
// page's parameters are listed at the top of site/src/StickyPage.svelte): 50 rows, the columns Name, Code and Date (a
// link "Go <row>" in each Date cell), 30 columns, selection on, Name and Code `sticky`, `stickyHeader` and `stickyTop`
// 48 with the bar, the document scrolling, the viewport 1280 by 800 CSS px unless a describe names the zoom view (640 by
// 400 at factor 2) or the 320 view (320 by 256 at factor 4) of PRD section 4.3. "The walk" presses Tab from "Before the
// table" through every control of the component and Shift+Tab back, and checks the focused control after each key.
import { expect, test, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { shiftTabKey, tabKey } from "./reads.ts";

const VIEW = { width: 1280, height: 800 };
const ZOOM = { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };

const BASE = "?cols=30&stickyCols=name,code&select&rows=50&far";
const BAR = `?stickyHeader&stickyTop=48&bar&${BASE.slice(1)}`;

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });
const before = (page: Page) =>
  page.getByRole("button", { name: "Before the table" });
const header = (page: Page) => page.locator("thead th").first();

// Opens the page with the table drawn: the 50 links of the Date column are there
async function start(page: Page, query: string): Promise<void> {
  await open(page, `/sticky.html${query}`);
  await expect(region(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Go Row/ })).toHaveCount(50);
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
// `smooth`, then on until the window's scroll position is the same in two frames in a row (the animation has ended)
const frames = (page: Page, smooth = false) =>
  page.evaluate(async (wait) => {
    const frame = () =>
      new Promise<void>((done) => requestAnimationFrame(() => done()));
    await frame();
    await frame();
    if (!wait) return;
    let last = `${scrollX},${scrollY}`;
    for (let same = 0, left = 300; same < 2 && left > 0; left -= 1) {
      await frame();
      const now = `${scrollX},${scrollY}`;
      same = now === last ? same + 1 : 0;
      last = now;
    }
  }, smooth);

// The window scrolled down 600 px, where the table's own header would be out of view and body rows are in view
const AWAY = 600;
// The page's header is sticky: it holds stickyTop 48 with the document scrolled, then the page goes back to its start
async function expectStuck(page: Page): Promise<void> {
  await scrollWindow(page, 0, AWAY);
  await expect
    .poll(() =>
      header(page).evaluate((cell) => cell.getBoundingClientRect().top),
    )
    .toBeCloseTo(48, 0);
  await scrollWindow(page, 0, 0);
}
// The page's header is not sticky: it scrolls out of view with the table, while body rows are in view
async function expectNotStuck(page: Page): Promise<void> {
  await scrollWindow(page, 0, AWAY);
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
  // Every control was visited, both ways: the sort button, the box column's boxes, the 50 Go links and the 50 Far links
  expect(forward.names.filter((name) => /^Go Row/.test(name))).toHaveLength(50);
  expect(forward.names.at(-1)).toBe("Far Row 050");
  expect([...back.names].reverse()).toEqual(forward.names);
  const failures = [...forward.problems, ...back.problems];
  expect({ count: failures.length, first: failures.slice(0, 5) }).toEqual({
    count: 0,
    first: [],
  });
}

// @spec("STK-08")
test.describe("STK-08, a control that receives keyboard focus is not left hidden by the bar, the stuck header or a sticky column", () => {
  test.describe.configure({ timeout: 120_000 });

  test.describe("1280 by 800", () => {
    test.use({ viewport: VIEW });

    test("the walk", async ({ page, browserName }) => {
      await start(page, BAR);
      await expectStuck(page);
      await walk(page, browserName);
    });

    test("dir=rtl on the page's html element: the walk", async ({
      page,
      browserName,
    }) => {
      await start(page, `${BAR}&rtl`);
      await expectStuck(page);
      await walk(page, browserName, { rtl: true });
    });

    test("scroll-behavior: smooth on the page's html element: the walk, each check read once the scroll position is the same in two frames", async ({
      page,
      browserName,
    }) => {
      await start(page, `${BAR}&smooth`);
      await expectStuck(page);
      await walk(page, browserName, { smooth: true });
    });
  });

  test.describe("the zoom view", () => {
    test.use(ZOOM);
    test("the header is not sticky: the walk", async ({
      page,
      browserName,
    }) => {
      await start(page, BAR.replace("stickyTop=48", "stickyTop=100"));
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
      await start(page, BAR);
      await expectNotStuck(page);
      await walk(page, browserName);
    });

    test("no stickyHeader, no bar, the region scrolls sideways: the walk, its inline check only", async ({
      page,
      browserName,
    }) => {
      await start(page, BASE);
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
      expect(await scrolls(page)).toEqual({ x: 100, y: 0 });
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
      expect(await scrolls(page)).toEqual(scrolled);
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
        await page.keyboard.press("Shift");
        await button.focus();
        await expect(button).toBeFocused();
        await frames(page);
        expect(await scrolls(page)).toEqual({ x: 100, y: 300 });
      });
  });
});
