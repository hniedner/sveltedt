// What the column specs share: the page's window, the calls it recorded, the table's props a test sets, and the
// chooser's controls, against site/columns.html
import {
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { openBy } from "./reads.ts";

export type ColumnsWindow = Window & {
  __calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilters: unknown[];
    escapes: number;
    resets: number;
  };
  __table: { set(props: object): void };
};

// What the page recorded: each callback's arguments and the Escapes its listener on `document` counted
export const calls = (page: Page) =>
  page.evaluate(() => {
    const { oncolumnstate, onsort, onfilters, escapes, resets } = (
      window as unknown as ColumnsWindow
    ).__calls;
    return { oncolumnstate, onsort, onfilters, escapes, resets };
  });
export const emitted = async (page: Page) => (await calls(page)).oncolumnstate;
// The calls after the page's next frame, so a second call the same press caused would be there too
export const emittedAfterFrame = async (page: Page) => {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  return emitted(page);
};
// The row's last step emitted `next` and nothing more: a call is waited for, then the calls are read once a frame
// later, so a late or second call would be there too (a poll would pass at its first matching read). "Emits once"
// also means that no other callback is called (Conventions), so `onsort`, `onfilters` and the resets are read in the
// same read. Its callers read once through exempt.ts's one-read helper: use it only where no further call may come
export async function expectEmitted(
  page: Page,
  next: readonly object[],
  message?: string,
) {
  if (next.length > 0)
    await expect.poll(() => emitted(page), message).toEqual(next);
  await expect(
    readOnce(async () => {
      await emittedAfterFrame(page);
      const { oncolumnstate, onsort, onfilters, resets } = await calls(page);
      // A page that records no `onsort` or `onfilters` calls none
      return {
        oncolumnstate,
        onsort: onsort ?? [],
        onfilters: onfilters ?? [],
        resets: resets ?? 0,
      };
    }),
    message,
  ).resolves.toEqual({
    oncolumnstate: next,
    onsort: [],
    onfilters: [],
    resets: 0,
  });
}
// One call, with `next`, and no other callback
export const expectEmittedOnce = (page: Page, next: object) =>
  expectEmitted(page, [next]);

// Sets props of the table, as the application's new state does
export const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as ColumnsWindow).__table.set(next),
    props,
  );

export const columnsButton = (page: Page) =>
  page.getByRole("button", { name: "Columns", exact: true });
export const chooser = (page: Page) =>
  page.getByRole("dialog", { name: "Columns", exact: true });
export const box = (page: Page, label: string) =>
  chooser(page).getByRole("checkbox", { name: label, exact: true });

// Opens the chooser by "Columns" (`openBy`) and puts focus on the first box itself, so a key goes where the row says
// and the rows do not depend on the focus COL-26 states. `openBy` waits for the chooser's own focus first: Chromium
// sends the dialog's `toggle`, on which the chooser gives it, as late as the next frame, and it would take focus from
// a control the row focused before then (MEASURED 2026-12-04, a focus() trace)
export async function openChooser(page: Page) {
  await openBy(columnsButton(page));
  await box(page, "Name").focus();
  await expect(
    box(page, "Name"),
    "could not check: the first box has no focus",
  ).toBeFocused();
}

// The words of the buttons in the line an entry's "More actions" opens (COL-41), in their order
export const LINE_WORDS = [
  "Move to start",
  "Move to end",
  "Narrower",
  "Wider",
] as const;
// An entry's "More actions" (COL-41), named by its words and the column's label
export const more = (page: Page, label: string) =>
  chooser(page).getByRole("button", {
    name: `More actions ${label}`,
    exact: true,
  });
// The chooser's button `name`. A button of the line "More actions" opens ("Move to start Code", "Wider Name") has its
// entry's line opened first when it is absent: the one helper through which a test finds or presses such a button
// (the words are the English defaults; a test of other words opens the line by its own "More actions" press). Any
// other button ("Move earlier Code") is found as it is, after asserting it exists
export async function lineButton(page: Page, name: string): Promise<Locator> {
  const target = chooser(page).getByRole("button", { name, exact: true });
  const words = LINE_WORDS.find((each) => name.startsWith(`${each} `));
  if (words === undefined) {
    await expect(target, `could not check: no button "${name}"`).toHaveCount(1);
    return target;
  }
  if ((await target.count()) === 0) {
    const toggle = more(page, name.slice(words.length + 1));
    await expect(
      toggle,
      `could not check: no "More actions" opens the line of "${name}"`,
    ).toHaveCount(1);
    await toggle.click();
    await expect(
      target,
      `could not check: "More actions" opened no "${name}"`,
    ).toHaveCount(1);
  }
  return target;
}
// A press on an entry's "More actions", after asserting that the entry has one, so a chooser without it fails with
// that and not with a click that waits for it
export async function pressMore(page: Page, label: string) {
  await expect(
    more(page, label),
    `could not check: no "More actions ${label}"`,
  ).toHaveCount(1);
  await more(page, label).click();
}
// Opens each entry's line in turn (one line is open at a time, COL-41) and runs `check` for its label with the line
// open. A chooser without the entry's "More actions", or a line that did not open, fails ("could not check"), so a
// check of what the line holds or lacks cannot pass on a closed one
export async function eachLine(
  page: Page,
  labels: readonly string[],
  check: (label: string) => Promise<void>,
) {
  for (const label of labels) {
    const toggle = more(page, label);
    await expect(
      toggle,
      `could not check: no "More actions ${label}"`,
    ).toHaveCount(1);
    if ((await toggle.getAttribute("aria-expanded")) !== "true")
      await toggle.click();
    await expect(
      toggle,
      `could not check: the line of ${label} is not open`,
    ).toHaveAttribute("aria-expanded", "true");
    await check(label);
  }
}

// The header cell of a column, found by role and name as the chooser specs find the columns; the label starts the name
// because the cell's controls (the sort button, "Filter Name") follow it
export const headerOf = (page: Page, label: string) =>
  page.getByRole("columnheader", { name: new RegExp(`^${label}`) });
// The same, for a label that another label starts with (on `?many`, "Extra 1" and "Extra 10"): no digit follows it
export const exactHeaderOf = (page: Page, label: string) =>
  page.getByRole("columnheader", { name: new RegExp(`^${label}(?!\\d)`) });
// The id of the pointer that presses, read from the press itself: ready the target before the press, then
// `cancelPointer` sends a `pointercancel` of that pointer
export async function watchPress(target: Locator) {
  await target.evaluate((el) => {
    el.addEventListener("pointerdown", (event) => {
      (window as unknown as { __pid: number }).__pid = (
        event as PointerEvent
      ).pointerId;
    });
  });
}
export async function cancelPointer(page: Page, target: Locator) {
  const id = await page.evaluate(
    () => (window as unknown as { __pid?: number }).__pid,
  );
  expect(id, "could not check: no pointerdown was seen").toBeDefined();
  await target.evaluate((el, pointerId) => {
    el.dispatchEvent(
      new PointerEvent("pointercancel", { pointerId, bubbles: true }),
    );
  }, id);
}
// A trusted touch (the Chrome DevTools Protocol, bundled Chromium only) from `from` to `to` in steps of at most 10 px
export async function touchDrag(
  page: Page,
  context: BrowserContext,
  from: Point,
  to: Point,
) {
  const cdp = await context.newCDPSession(page);
  const at = (point: Point) => [{ x: point.x, y: point.y }];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: at(from),
  });
  const steps = Math.max(
    1,
    Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 10),
  );
  for (let step = 1; step <= steps; step += 1)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: at({
        x: from.x + ((to.x - from.x) * step) / steps,
        y: from.y + ((to.y - from.y) * step) / steps,
      }),
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
}
// A trusted swipe of 150 px up the page and 60 px to the side, from the middle of `target`, scrolls the page and emits
// nothing (bundled Chromium only)
export async function swipeScrolls(
  page: Page,
  context: BrowserContext,
  target: Locator,
) {
  await page.evaluate(() => {
    document.body.style.paddingBlock = "300px 200vh";
  });
  const from = await centreOf(target);
  await touchDrag(page, context, from, { x: from.x + 60, y: from.y - 150 });
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(50);
  await expectEmitted(page, []);
}
// A column's separator: the width control of its header cell, named by its label
export const separator = (page: Page, label: string) =>
  page.getByRole("separator", { name: `${label} width`, exact: true });
// The table's announcement region (A11Y-14), not the chooser's own status element
export const announcements = (page: Page) =>
  page.locator('[role="status"]:not([popover] *)');
// A column's grip: the element `[data-sdt-grip]` within its header cell (Conventions, COL-13). It is hidden from
// assistive technology, so it has no role or name to find it by
export const gripOf = (page: Page, label: string) =>
  headerOf(page, label).locator("[data-sdt-grip]");

export type Point = { x: number; y: number };
// The middle of an element's box, in page coordinates
export async function centreOf(target: Locator): Promise<Point> {
  const found = await target.boundingBox();
  if (found === null)
    throw new Error("could not check: the element has no box");
  return { x: found.x + found.width / 2, y: found.y + found.height / 2 };
}

// A drag with the test runner's mouse (COL-14): a press on the grip's centre, moves in steps of at most 10 px, and a
// release. `release` refuses a drag shorter than 40 px, so a row cannot pass on a path the statement does not state
export async function beginDrag(page: Page, grip: Locator) {
  let at = await centreOf(grip);
  let travelled = 0;
  let checked = false;
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  return {
    async moveTo(to: Point) {
      const distance = Math.hypot(to.x - at.x, to.y - at.y);
      const steps = Math.max(1, Math.ceil(distance / 10));
      const from = at;
      for (let step = 1; step <= steps; step += 1)
        await page.mouse.move(
          from.x + ((to.x - from.x) * step) / steps,
          from.y + ((to.y - from.y) * step) / steps,
        );
      travelled += distance;
      at = to;
      // A press that started no drag would pass every row that expects no call: after the first move, a grip's column
      // wears the source mark (a separator's drag has none)
      if (checked) return;
      checked = true;
      if (
        await grip.evaluate((element) => element.hasAttribute("data-sdt-grip"))
      )
        await expect(
          grip.locator("xpath=ancestor::*[contains(@class, 'sdt-dragged')]"),
          "could not check: the drag did not start",
        ).toHaveCount(1);
    },
    async release() {
      if (travelled < 40)
        throw new Error(`could not check: the drag moved only ${travelled} px`);
      await page.mouse.up();
    },
  };
}
