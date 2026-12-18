// Right to left on the full page (spec/table.md I18N-02), in the default view of section 16 with the page's `dir=rtl`
// view (spec/site.md FULL-08): the reading order follows the document order and the layout mirrors.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { eachLine, more } from "./columns-page.ts";
import { tabKey } from "./reads.ts";
import { pressTab } from "./tab-walk.ts";

test.use({ viewport: { width: 1280, height: 800 } });

async function start(page: Page): Promise<void> {
  await page.goto("/full.html?dir=rtl");
  await expect(page.locator("table tbody tr")).toHaveCount(30);
  await expect(
    page.locator("html"),
    "could not check: the page is not right to left",
  ).toHaveAttribute("dir", "rtl");
}

// A control's box and name, read for every control of a walk at once, after it, so that no scroll between two Tabs
// moves one box of a pair and not the other
type Stop = { name: string; top: number; bottom: number; right: number };

// From where focus is, presses Tab through every stop inside `scope`, the region left out, and returns the stops in
// order. With `stay`, the walk ends on the last stop inside `scope` (a dialog closes once focus leaves it); without,
// it ends once focus has left `scope`
async function walk(
  page: Page,
  scope: Locator,
  tab: string,
  stay: boolean,
): Promise<Stop[]> {
  const root = await scope.elementHandle();
  if (root === null) throw new Error("could not check: no scope");
  const count = await root.evaluate(
    (element) =>
      element.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ).length,
  );
  const stops = await page.evaluateHandle(() => [] as Element[]);
  let entered = false;
  let ended = false;
  for (let step = 0; step < 200 && !ended; step += 1) {
    const inside = await root.evaluate((element, list) => {
      const focused = document.activeElement;
      if (focused === null || !element.contains(focused)) return false;
      if (!focused.matches(".sdt-region") && !list.includes(focused))
        list.push(focused);
      return true;
    }, stops);
    if (inside) entered = true;
    else ended = entered;
    if (
      stay &&
      entered &&
      (await stops.evaluate((list) => list.length)) >= count
    )
      ended = true;
    if (!ended) await pressTab(page, tab, `stop ${step + 1}`);
  }
  expect(entered, "could not check: focus never entered the scope").toBe(true);
  expect(ended, "could not check: more than 200 Tab stops").toBe(true);
  return stops.evaluate((list) =>
    list.map((element) => {
      const { top, bottom, right } = element.getBoundingClientRect();
      const name =
        element.closest("label")?.textContent ??
        element.getAttribute("aria-label") ??
        element.textContent ??
        "";
      return { name: name.replace(/\s+/g, " ").trim(), top, bottom, right };
    }),
  );
}

// The pairs of stops in a row whose boxes overlap vertically, each with the later one's right edge left of the
// earlier one's or not (0.5 px for subpixel rounding)
const pairsOf = (stops: Stop[]) =>
  stops.slice(1).flatMap((later, index) => {
    const earlier = stops[index];
    if (earlier === undefined) return [];
    const overlap = later.top < earlier.bottom && earlier.top < later.bottom;
    return overlap
      ? [{ earlier, later, mirrored: later.right <= earlier.right + 0.5 }]
      : [];
  });
const named = (pairs: ReturnType<typeof pairsOf>) =>
  pairs
    .filter(({ mirrored }) => !mirrored)
    .map(({ earlier, later }) => `"${earlier.name}" then "${later.name}"`);

// @spec("I18N-02")
test.describe("I18N-02: under dir=rtl the reading order is the document order and the layout mirrors", () => {
  test("Tab through the controls: each later control in a line lies left of the one before", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.locator("h1").click();
    const stops = await walk(
      page,
      page.locator("main"),
      tabKey(browserName),
      false,
    );
    const pairs = pairsOf(stops);
    // The walk reached every body row, each holding its box and its details button in one line
    const rows = Array.from({ length: 30 }, (_, k) => `Details for r${k + 1}`);
    expect(
      rows.filter((name) => !stops.some((stop) => stop.name === name)),
      "could not check: body rows the walk did not reach",
    ).toEqual([]);
    expect(
      pairs.length,
      "could not check: fewer pairs in a line than body rows",
    ).toBeGreaterThanOrEqual(30);
    expect(named(pairs)).toEqual([]);
  });

  test("the box column's header cell lies at the region's inner right edge", async ({
    page,
  }) => {
    await start(page);
    const [cell, edge] = await page
      .getByRole("region", { name: "Trees table" })
      .evaluate((region) => {
        const header = region.querySelector(
          'thead th:has(input[type="checkbox"])',
        );
        if (header === null) return [NaN, NaN];
        const box = region.getBoundingClientRect();
        return [
          header.getBoundingClientRect().right,
          box.left + region.clientLeft + region.clientWidth,
        ];
      });
    expect(cell, "could not check: no header cell").not.toBeNaN();
    expect(Math.abs(cell - edge)).toBeLessThanOrEqual(1);
  });

  test('the pager: "First page" lies right of "Last page"', async ({
    page,
  }) => {
    await start(page);
    const box = async (name: string) => {
      const found = await page
        .getByRole("button", { name, exact: true })
        .boundingBox();
      if (found === null)
        throw new Error(`could not check: no box for ${name}`);
      return found;
    };
    // Both boxes read in each try, so the pair is of one layout
    await expect(async () => {
      const first = await box("First page");
      const last = await box("Last page");
      expect(first.x).toBeGreaterThanOrEqual(last.x + last.width - 0.5);
    }).toPass({ timeout: 5_000 });
  });

  test("the column chooser open: each later control in a line lies left of the one before, in every entry and in each open line", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.getByRole("button", { name: "Columns", exact: true }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Columns" });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() =>
        dialog.evaluate((element) => element.contains(document.activeElement)),
      )
      .toBe(true);
    const stops = await walk(page, dialog, tabKey(browserName), true);
    await expect(dialog, "could not check: the dialog closed").toBeVisible();
    const columns = ["Name", "Code", "Date"];
    // The walk reached each entry's "More actions" (COL-41), so its pairs are of the entries as drawn
    expect(
      columns.filter(
        (column) =>
          !stops.some((stop) => stop.name === `More actions ${column}`),
      ),
      "could not check: entries without More actions in the walk",
    ).toEqual([]);
    // Each entry has at least one pair of controls on one line, or its row compares nothing (I18N-02)
    expect(
      columns.filter(
        (column) =>
          pairsOf(
            stops.filter(
              (stop) =>
                stop.name === column || stop.name.endsWith(` ${column}`),
            ),
          ).length === 0,
      ),
      "could not check: entries with no two controls on one line",
    ).toEqual([]);
    expect(named(pairsOf(stops))).toEqual([]);
    // Each entry's open line, in turn: "More actions" and the line's buttons in their order, boxes read together
    await eachLine(page, columns, async (column) => {
      const toggle = more(page, column);
      const id = await toggle.getAttribute("aria-controls");
      const buttons = page.locator(`[id="${id ?? ""}"]`).getByRole("button");
      await expect
        .poll(
          () => buttons.count(),
          `could not check: ${column}'s line holds no two buttons`,
        )
        .toBeGreaterThanOrEqual(2);
      const line = await Promise.all(
        [toggle, ...(await buttons.all())].map(async (button) =>
          button.evaluate((element) => {
            const { top, bottom, right } = element.getBoundingClientRect();
            const name = (element.textContent ?? "")
              .replace(/\s+/g, " ")
              .trim();
            return { name, top, bottom, right };
          }),
        ),
      );
      expect(named(pairsOf(line)), `${column}'s open line`).toEqual([]);
    });
  });
});
