// What the column specs share: the page's window, the calls it recorded, the table's props a test sets, and the
// chooser's controls (spec/table.md section 12), against site/columns.html
import { expect, type Page } from "@playwright/test";

export type ColumnsWindow = Window & {
  __calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilter: unknown[];
    escapes: number;
    resets: number;
  };
  __table: { set(props: object): void };
};

// What the page recorded: each callback's arguments and the Escapes its listener on `document` counted
export const calls = (page: Page) =>
  page.evaluate(() => {
    const { oncolumnstate, onsort, onfilter, escapes, resets } = (
      window as unknown as ColumnsWindow
    ).__calls;
    return { oncolumnstate, onsort, onfilter, escapes, resets };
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
