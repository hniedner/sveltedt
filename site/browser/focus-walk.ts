// The walk of STK-08 and what it reads, shared by sticky-focus.spec.ts and the PRD's 200-row walks (one spec file each,
// focus-walk-*.spec.ts, so the shards spread them), against site/sticky.html (its parameters: site/src/StickyPage.svelte).
// "The walk" presses Tab from "Before the table" through every control of the component and Shift+Tab back, and checks
// the focused control after each key, two frames after it.
import { expect, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { shiftTabKey, tabKey } from "./reads.ts";

export const VIEW = { width: 1280, height: 800 };
export const ZOOM = {
  viewport: { width: 640, height: 400 },
  deviceScaleFactor: 2,
};
export const NARROW = {
  viewport: { width: 320, height: 256 },
  deviceScaleFactor: 4,
};

export const BASE = "?cols=30&stickyCols=name,code&select&far";
// A walk's rows: each kind of control is in every row, and 12 rows still overflow each view, so the way back leaves
// controls above the viewport for the browser to bring in under the bar and the stuck header. Measured in Chromium,
// the rows are 89 px high and the page at 1280 by 800 scrolls 433 px. startWalk() checks the room. The PRD's walks
// (section 4.3, 2.4.11) run 200 rows; CI's repeat step runs them again at 12 through SDT_WALK_ROWS, so its ten passes
// fit its time limit, and no other run sets it
export const SHORT_WALK = 12;
export const walkRows = (): number => {
  const rows = Number(process.env.SDT_WALK_ROWS ?? 200);
  if (!Number.isInteger(rows) || rows < SHORT_WALK)
    throw new Error(
      `SDT_WALK_ROWS must be a whole number of at least ${SHORT_WALK}`,
    );
  return rows;
};
export const BAR = `?stickyHeader&stickyTop=48&bar&${BASE.slice(1)}`;

export const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });
export const before = (page: Page) =>
  page.getByRole("button", { name: "Before the table" });
export const header = (page: Page) => page.locator("thead th").first();
// Code's header cell: the box column's, Name's and Code's are the first three
export const code = (page: Page) => page.locator("thead th").nth(2);

// Opens the page with `rows` rows and the table drawn: the links of the Date column are there
export async function start(
  page: Page,
  query: string,
  rows = 50,
): Promise<void> {
  await open(page, `/sticky.html${query}&rows=${rows}`);
  await expect(region(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Go Row/ })).toHaveCount(rows);
}

// Opens a walk's page, which must scroll more than DOWN: then the header checks before the walk can scroll it out of
// view, and the walk's way back starts with rows above the viewport to bring in under the bar
export async function startWalk(
  page: Page,
  query: string,
  rows: number,
): Promise<void> {
  await start(page, query, rows);
  const scroll = await page.evaluate(
    () => document.documentElement.scrollHeight - innerHeight,
  );
  expect(
    scroll,
    "could not check: the page scrolls too little",
  ).toBeGreaterThan(DOWN);
}

// The window scrolled at once (a page with `scroll-behavior: smooth` would animate a plain scrollTo), and waited for
export async function scrollWindow(
  page: Page,
  x: number,
  y: number,
): Promise<void> {
  await page.evaluate(
    ([left, top]) => window.scrollTo({ left, top, behavior: "instant" }),
    [x, y] as const,
  );
  await expect.poll(() => scrolls(page)).toEqual({ x, y });
}
export const scrolls = (page: Page) =>
  page.evaluate(() => ({ x: scrollX, y: scrollY }));

// Two animation frames, as the statement says: the component measures a frame after the browser's own focus scroll. With
// `smooth`, then on until the window's scroll position is the same in two frames in a row (the animation has ended),
// failing after 300 frames
export const frames = (page: Page, smooth = false) =>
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

// A walk's page scrolled down 300 px: the table's header, whose top is 96 px below the page's top in the larger views
// and 120 px in the 320 view, is then out of view, and the page has room for it (startWalk())
export const DOWN = 300;
// The page's header is sticky: it holds stickyTop 48 with the document scrolled, then the page goes back to its start
export async function expectStuck(page: Page): Promise<void> {
  await scrollWindow(page, 0, DOWN);
  await expect
    .poll(() =>
      header(page).evaluate((cell) => cell.getBoundingClientRect().top),
    )
    .toBeCloseTo(48, 0);
  await scrollWindow(page, 0, 0);
}
// Whether the page's header sticks: with the document scrolled DOWN px, its top holds stickyTop 48 within 1 px; the
// page then goes back to its start
export async function stuck(page: Page): Promise<boolean> {
  await scrollWindow(page, 0, DOWN);
  const top = await header(page).evaluate(
    (cell) => cell.getBoundingClientRect().top,
  );
  await scrollWindow(page, 0, 0);
  return Math.abs(top - 48) <= 1;
}
// The page's header is not sticky: it scrolls out of view with the table, while body rows are in view
export async function expectNotStuck(page: Page): Promise<void> {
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
const read = (page: Page, block: boolean, rtl: boolean, smooth = false) =>
  page.evaluate(
    async ({ block, rtl, smooth }): Promise<Reading> => {
      // Two animation frames first, as the statement says; with `smooth`, then on until the window's scroll position is
      // the same in two frames in a row, failing after 300 frames. One call per key: the wait and the read together
      const frame = () =>
        new Promise<void>((done) => requestAnimationFrame(() => done()));
      await frame();
      await frame();
      let last = `${scrollX},${scrollY}`;
      for (let same = 0, left = 300; smooth && same < 2; left -= 1) {
        if (left === 0)
          throw new Error("the scroll never settled in 300 frames");
        await frame();
        const now = `${scrollX},${scrollY}`;
        same = now === last ? same + 1 : 0;
        last = now;
      }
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
    { block, rtl, smooth },
  );

// One direction of the walk: `key` until the focus has left the component, a check after each key. The first Shift+Tab
// of the way back lands on the last control from outside it, so the way back is checked from the last control on
async function walkOne(
  page: Page,
  key: string,
  rows: number,
  how: { block: boolean; rtl: boolean; smooth: boolean },
): Promise<{ names: string[]; problems: string[] }> {
  const names: string[] = [];
  const problems: string[] = [];
  for (let presses = 0; presses < 10 * rows + 50; presses += 1) {
    await page.keyboard.press(key);
    const found = await read(page, how.block, how.rtl, how.smooth);
    if (!found) return { names, problems };
    names.push(found.name);
    problems.push(...found.problems.map((p) => `${found.name}: ${p}`));
  }
  throw new Error("the walk never left the component");
}

// The walk: Tab through every control, then Shift+Tab back from the last one; `block` false: its inline check only
export async function walk(
  page: Page,
  browserName: string,
  rows: number,
  how: { block?: boolean; rtl?: boolean; smooth?: boolean } = {},
): Promise<void> {
  const options = { block: true, rtl: false, smooth: false, ...how };
  await before(page).focus();
  await expect(before(page), "could not check: no focus").toBeFocused();
  const forward = await walkOne(page, tabKey(browserName), rows, options);
  const back = await walkOne(page, shiftTabKey(browserName), rows, options);
  // Every control was visited, both ways: the sort button, the box column's boxes, the Go links and the Far links
  expect(forward.names.filter((name) => /^Go Row/.test(name))).toHaveLength(
    rows,
  );
  expect(forward.names.at(-1)).toBe(`Far Row ${String(rows).padStart(3, "0")}`);
  expect([...back.names].reverse()).toEqual(forward.names);
  const failures = [...forward.problems, ...back.problems];
  expect({ count: failures.length, first: failures.slice(0, 5) }).toEqual({
    count: 0,
    first: [],
  });
}
