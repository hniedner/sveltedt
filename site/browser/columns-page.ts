// What the column specs share: the page's window, the calls it recorded, the table's props a test sets, and the
// chooser's controls (spec/table.md section 12), against site/columns.html
import { expect, type Locator, type Page } from "@playwright/test";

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
export const settled = async (page: Page) => {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  return emitted(page);
};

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

// Presses "Columns", waits for the dialog and puts focus on the first box itself, so a key goes where the row says and
// the rows do not depend on the focus COL-26 states. It first waits for the chooser's own focus on a box: Chromium
// sends the dialog's `toggle`, on which the chooser gives it, as late as the next frame, and it would take focus from
// a control the row focused before then (MEASURED 2026-12-04, a focus() trace)
export async function openChooser(page: Page) {
  await columnsButton(page).click();
  await expect(
    chooser(page),
    "could not check: the chooser is not open",
  ).toHaveCount(1);
  await expect(
    chooser(page).locator("input:focus"),
    "could not check: the chooser gave no box focus",
  ).toHaveCount(1);
  await box(page, "Name").focus();
  await expect(
    box(page, "Name"),
    "could not check: the first box has no focus",
  ).toBeFocused();
}

// The header cell of a column, found by role and name as the chooser specs find the columns; the label starts the name
// because the cell's controls (the sort button, "Filter Name") follow it
export const headerOf = (page: Page, label: string) =>
  page.getByRole("columnheader", { name: new RegExp(`^${label}`) });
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
    },
    async release() {
      if (travelled < 40)
        throw new Error(`could not check: the drag moved only ${travelled} px`);
      await page.mouse.up();
    },
  };
}
