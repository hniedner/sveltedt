// The linked-views guide, "Bringing a record into view": a record chosen in the second view shows its row in the table's
// pane, whichever page holds it, and focus stays on what the user pressed. The records are in a fixed order that is not
// their names': "river 001" is the first row, and the page holds 50 of the 200 read. Where focus is read the key presses the
// button: WebKit on macOS gives a clicked button no focus
import { expect, test, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { settled } from "./reads.ts";

const mark = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "Second view" })
    .getByRole("button", { name, exact: true });
const row = (page: Page, name: string) =>
  page
    .getByRole("table")
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name, exact: true }) });
const status = (page: Page) =>
  page.getByRole("region", { name: "Second view" }).getByRole("status");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const paneTop = (page: Page) =>
  page.locator(".sdt-region").evaluate((region) => region.scrollTop);

// The row lies whole between the header row and the pane's end
async function expectInSight(page: Page, name: string): Promise<void> {
  await expect(row(page, name)).toHaveClass(/chosen/);
  await expect
    .poll(
      () =>
        row(page, name).evaluate((element) => {
          const box = element.getBoundingClientRect();
          const head = element.closest("table")?.tHead;
          const pane = element.closest(".sdt-region");
          if (!head || !pane) throw new Error("could not check: no pane");
          return (
            box.top >= head.getBoundingClientRect().bottom - 1 &&
            box.bottom <= pane.getBoundingClientRect().bottom + 1
          );
        }),
      `${name} is not in sight`,
    )
    .toBe(true);
  // And stays so: the table takes its pane back to the top a frame after a turn of the page
  await settled(page);
  await expect(row(page, name)).toBeInViewport({ ratio: 0.9 });
}

test.beforeEach(async ({ page }) => {
  await open(page, "/row-into-view.html");
  await expect(row(page, "river 001")).toBeVisible();
});

test("a row further down the page is scrolled to, one in sight is not, and focus stays on the mark", async ({
  page,
}) => {
  // The 40th row: 39 * 7 + 1
  await mark(page, "river 274").press("Enter");
  await expect(status(page)).toHaveText(
    "river 274 is row 40 of 200 in the table.",
  );
  await expectInSight(page, "river 274");
  await expect(mark(page, "river 274")).toBeFocused();
  const before = await paneTop(page);
  expect(before, "could not check: the pane did not scroll").toBeGreaterThan(0);
  // The row before it is in sight, so nothing moves
  await mark(page, "city 267").click();
  await expectInSight(page, "city 267");
  await expect.poll(() => paneTop(page)).toBe(before);
  // Upwards, clear of the header row
  await mark(page, "river 001").click();
  await expectInSight(page, "river 001");
  await expectNoPolicyBreak(page);
});

test("a row on another page: the table turns to it and scrolls, also in another order, and focus stays", async ({
  page,
}) => {
  // The 90th row: (89 * 7) % 300 + 1
  await mark(page, "city 024").press("Enter");
  await expect(status(page)).toHaveText(
    "city 024 is row 90 of 200 in the table.",
  );
  await expect(
    page.getByRole("button", { name: "Page 2", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expectInSight(page, "city 024");
  await expect.poll(() => paneTop(page)).toBeGreaterThan(0);
  await expect(mark(page, "city 024")).toBeFocused();
  await page
    .getByRole("columnheader", { name: "Name" })
    .getByRole("button", { name: "Name", exact: true })
    .click();
  await mark(page, "river 274").press("Enter");
  await expect(status(page)).toHaveText(
    /^river 274 is row 1\d\d of 200 in the table\.$/,
  );
  await expectInSight(page, "river 274");
  await expect(mark(page, "river 274")).toBeFocused();
});

test("the user turns the page away: the page says so and offers the row again", async ({
  page,
}) => {
  await mark(page, "river 274").press("Enter");
  await button(page, "Next page").click();
  await expect(status(page)).toHaveText(
    "river 274 is row 40 of 200 in the table, on another page.",
  );
  await button(page, "Show it in the table").click();
  await expectInSight(page, "river 274");
  await expect(mark(page, "river 274")).toBeFocused();
  await expect(button(page, "Show it in the table")).toHaveCount(0);
});

test("a row hidden by the filter: the page says so, and the button clears the filter and shows the row", async ({
  page,
}) => {
  await button(page, "Filter Name").click();
  const field = page.getByRole("searchbox", { name: "Filter Name text" });
  await field.fill("lake");
  await field.press("Enter");
  await expect(row(page, "river 001")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await mark(page, "city 024").press("Enter");
  await expect(status(page)).toHaveText(
    "city 024 is in the table, but its search or filters hide it.",
  );
  await expect(mark(page, "city 024")).toBeFocused();
  await button(page, "Clear search and filters, and show it").click();
  await expectInSight(page, "city 024");
  await expect(status(page)).toHaveText(
    "city 024 is row 90 of 200 in the table.",
  );
  await expect(mark(page, "city 024")).toBeFocused();
});

test("a row not read yet: the page says so, and offers the row once it is there", async ({
  page,
}) => {
  // The 201st record: (200 * 7) % 300 + 1
  await mark(page, "city 201").click();
  await expect(status(page)).toHaveText(
    "city 201 is not among the rows read so far.",
  );
  await button(page, "Read the other rows").press("Enter");
  await expect(status(page)).toHaveText(
    "city 201 is row 201 of 300 in the table, on another page.",
  );
  await expect(button(page, "All rows are read")).toBeFocused();
  await button(page, "Show it in the table").click();
  await expectInSight(page, "city 201");
});

test("a record chosen in the table is marked and in sight in the second view", async ({
  page,
}) => {
  await mark(page, "river 274").click();
  await expectInSight(page, "river 274");
  await row(page, "city 267").getByRole("button").press("Enter");
  await expect(mark(page, "city 267")).toHaveAttribute("aria-current", "true");
  await expect(mark(page, "city 267")).toBeInViewport({ ratio: 1 });
  await expect(mark(page, "river 274")).toHaveAttribute(
    "aria-current",
    "false",
  );
  await expect(row(page, "city 267").getByRole("button")).toBeFocused();
});

test("on a phone, where the table has no pane of its own, a choice in either view leaves the page where it is", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const y = () => page.evaluate(() => window.scrollY);
  await mark(page, "river 274").scrollIntoViewIfNeeded();
  const atMarks = await y();
  expect(atMarks, "could not check: the page did not scroll").toBeGreaterThan(
    700,
  );
  await mark(page, "river 274").click();
  await expect(status(page)).toHaveText(
    "river 274 is row 40 of 200 in the table.",
  );
  await settled(page);
  await expect.poll(y).toBe(atMarks);
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = row(page, "river 001").getByRole("button");
  await first.scrollIntoViewIfNeeded();
  const atRow = await y();
  await first.click();
  await expect(mark(page, "river 001")).toHaveAttribute("aria-current", "true");
  await settled(page);
  await expect.poll(y).toBe(atRow);
});
