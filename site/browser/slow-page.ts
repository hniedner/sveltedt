// The slow page's reads that the site's slow-load tests and the consumer's A11Y-28 row at the peer floor share
// (CON-49 of spec/package.md): both pages take the consumer's next props through window.__table.
import { expect, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";

export type SlowWindow = Window & {
  __calls: { cancel: number; retry: number };
  __table: { set(props: object): void };
};

const START = new Date("2026-01-01T00:00:00Z");
export const rows25 = Array.from({ length: 25 }, (_, index) => {
  const n = String(index + 1).padStart(2, "0");
  return { id: `r${n}`, name: `Item ${n}` };
});

// The page mounted `loading` (or in the status its address names), the clock paused at its start: nothing is due
// until a test runs time
export async function open(page: Page, address = "/slow.html"): Promise<void> {
  await page.clock.install({ time: START });
  await page.clock.pauseAt(new Date(START.getTime() + 1000));
  await page.goto(address);
  await expect(page.getByRole("table", { name: "Orders" })).toBeVisible();
}
export const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as SlowWindow).__table.set(next),
    props,
  );
export const table = (page: Page) =>
  page.getByRole("table", { name: "Orders" });
export const named = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

// The window's and the region's scroll positions. The region scrolls sideways when its table is wider than it (A11Y-08),
// which the 2-column table of this page never is: its two values stay 0 and only the window's can differ
export const scrolls = (page: Page) =>
  page.evaluate(() => {
    const region = document.querySelector('[role="region"]');
    if (!region) throw new Error("no region on the page");
    return {
      x: window.scrollX,
      y: window.scrollY,
      left: region.scrollLeft,
      top: region.scrollTop,
    };
  });

// Focuses without scrolling, as the statements say, and checks the button holds the focus
export async function focusIt(button: Locator): Promise<void> {
  await button.evaluate((el) =>
    (el as HTMLElement).focus({ preventScroll: true }),
  );
  await expect(button).toBeFocused();
}

// Scrolls the window until the whole table lies above the viewport, and checks it does
export async function scrollPast(page: Page): Promise<void> {
  await page.evaluate(() => {
    const box = document.querySelector("table")?.getBoundingClientRect();
    window.scrollTo(0, window.scrollY + (box?.bottom ?? 0) + 10);
  });
  await expect
    .poll(() => table(page).evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThan(0);
}

// The state a row names, drawn
export async function drawn(page: Page, state: string): Promise<void> {
  switch (state) {
    case "loading":
      await expect(page.getByRole("status")).toContainText("Loading data…");
      break;
    case "ready":
      await expect(
        page.getByRole("cell", { name: "Item 25", exact: true }),
      ).toBeVisible();
      break;
    case "stopped":
      await expect(table(page).getByText("Loading stopped")).toBeVisible();
      break;
    case "failed":
      await expect(page.getByRole("alert")).toHaveText(
        "The data could not be loaded.",
      );
      break;
    default:
      throw new Error(`no such state: ${state}`);
  }
}

// A11Y-28's rows: what the consumer passes, and the state that row draws
export const CANCEL_GOES: [string, string, object][] = [
  ["status 'ready' with 25 rows", "ready", { status: "ready", rows: rows25 }],
  ["status 'stopped'", "stopped", { status: "stopped" }],
  ["status 'failed'", "failed", { status: "failed" }],
];

// A11Y-28 on a page opened by `open` and ready for `set`: at 6000 ms a focused "Cancel", the whole table scrolled above
// the viewport, then the row's props; the table holds focus and neither scroll position moved, also after the paused
// clock runs past the frames a deferred scroll would wait for (STK-08's focus scroll waits one)
export async function cancelGoes(
  page: Page,
  state: string,
  props: object,
): Promise<void> {
  await page.clock.runFor(6000);
  const cancel = named(page, "Cancel");
  await expect(cancel).toBeVisible();
  await focusIt(cancel);
  await scrollPast(page);
  const before = await scrolls(page);
  await set(page, props);
  await drawn(page, state);
  await expect(cancel).toHaveCount(0);
  await expect(table(page)).toBeFocused();
  // With `stickyHeader`, a focus STK-08's focus scroll would judge, so only its exemption holds the table still
  if ((props as { stickyHeader?: boolean }).stickyHeader === true)
    await expect
      .poll(() => table(page).evaluate((el) => el.matches(":focus-visible")))
      .toBe(true);
  await page.clock.runFor(50);
  await expect(readOnce(() => scrolls(page))).resolves.toEqual(before);
}
