// A11Y-11 (spec/table.md, PRD-A8) in Chromium's forced-colours emulation, on the full page (spec/site.md FULL-01, and
// FULL-07 for its loading and stopped states) and, for the region, on A11Y-07's 30-column table: focus indicators, box
// states, sort marks, a column separator, the progress indicator, "Still loading", "Cancel" and "Try again" stay
// visible. Each row's check also runs on a planted break of the same element, which it must fail (forced.ts).
//
// Stated limits: the rendered proof runs in the bundled Chromium only, whose emulation paints (MEASURED 2026-12-05,
// #441; sort-mark.spec.ts); Firefox's emulation flips only the media query, headed Chrome's and Edge's paints nothing,
// and WebKit has none (A11Y-11's reason). Under the Windows contrast theme windows/contrast.ts holds the rows the test
// site serves. Not here: the skip link's row, since the skip link is not built yet (#100).
import { expect, test, type Page } from "./fixture.ts";
import { open } from "./csp.ts";
import {
  expectDrawn,
  expectForcedColours,
  expectStatesDiffer,
  focusShown,
  openPaused,
  clipOf,
  shot,
  style,
  tabTo,
} from "./forced.ts";
import { tabKey } from "./reads.ts";
import { walk } from "./tab-walk.ts";

const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

// @spec("A11Y-11")
test.describe("A11Y-11: in forced colours, focus indicators, box states, sort marks, separators, the progress indicator, Cancel and Try again stay visible", () => {
  test.use({
    forcedColors: "active",
    viewport: { width: 1280, height: 800 },
  });
  test.beforeEach(({ browserName }, testInfo) => {
    test.skip(
      browserName !== "chromium" || testInfo.project.name !== "chromium",
      "stated limit: only the bundled Chromium's forced-colours emulation paints (A11Y-11's reason)",
    );
  });

  // The full page, 30 rows drawn, the pointer outside the component
  async function start(page: Page): Promise<void> {
    await open(page, "/full.html");
    await expect(page.locator("table tbody tr")).toHaveCount(30);
    await expectForcedColours(page);
    await page.mouse.move(0, 0);
  }
  const each =
    (page: Page) => (name: string, element: Parameters<typeof focusShown>[2]) =>
      focusShown(page, name, element);

  // Every control A11Y-45 reaches by Tab, the separators included: focused and unfocused differ
  test("every control of the plain rows: focused and unfocused differ", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.locator("h1").click();
    await page.mouse.move(0, 0);
    expect(
      await walk(page, page.locator("main"), tabKey(browserName), {
        indicator: false,
        each: each(page),
      }),
    ).toEqual({ failures: [], missed: [] });
  });

  test("every control with the first row selected: focused and unfocused differ", async ({
    page,
    browserName,
  }) => {
    await start(page);
    const box = page.getByRole("checkbox", { name: "Select r1", exact: true });
    await box.check();
    await expect(box).toBeChecked();
    await page.locator("h1").click();
    await page.mouse.move(0, 0);
    expect(
      await walk(page, page.locator("main"), tabKey(browserName), {
        indicator: false,
        each: each(page),
      }),
    ).toEqual({ failures: [], missed: [] });
  });

  for (const name of DIALOGS)
    test(`every control of the dialog of "${name}": focused and unfocused differ`, async ({
      page,
      browserName,
    }) => {
      await start(page);
      await page.getByRole("button", { name, exact: true }).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect
        .poll(() =>
          dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);
      await page.mouse.move(0, 0);
      expect(
        await walk(page, dialog, tabKey(browserName), {
          indicator: false,
          each: each(page),
        }),
      ).toEqual({ failures: [], missed: [] });
    });

  // The region, on A11Y-07's 30-column table in a 600 px viewport, once it is a Tab stop
  test("the region of the 30-column table at 600 px: focused and unfocused differ", async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 600, height: 720 });
    await open(page, "/table.html?cols=30");
    await expectForcedColours(page);
    const region = page.getByRole("region", { name: "Orders table" });
    await expect(region).toBeVisible();
    // The observer makes the region a Tab stop once its content overflows
    await expect(region).toHaveAttribute("tabindex", "0");
    await page.mouse.move(0, 0);
    const handle = await tabTo(page, tabKey(browserName), "Orders table");
    expect(
      await handle.evaluate((el) => (el as Element).getAttribute("role")),
    ).toBe("region");
    expect(await focusShown(page, "the region", handle)).toEqual([]);
  });

  // "Cancel" (status loading, 6 seconds of the page clock) and "Try again" (status stopped)
  for (const [address, button] of [
    ["/full.html?status=loading", "Cancel"],
    ["/full.html?status=stopped", "Try again"],
  ] as const)
    test(`${address}: "${button}" focused and unfocused differ`, async ({
      page,
      browserName,
    }) => {
      await openPaused(page, address);
      if (button === "Cancel") await page.clock.runFor(6000);
      await expect(
        page.getByRole("button", { name: button, exact: true }),
      ).toBeVisible();
      await expectForcedColours(page);
      await page.locator("h1").click();
      await page.mouse.move(0, 0);
      const handle = await tabTo(page, tabKey(browserName), button);
      expect(await focusShown(page, button, handle)).toEqual([]);
    });

  // A row box: unchecked, checked and, for the header box, mixed differ pairwise
  test("the header box and a row box: unchecked, checked and mixed differ pairwise", async ({
    page,
  }) => {
    await start(page);
    const header = page.getByRole("checkbox", {
      name: "Select all rows on this page",
      exact: true,
    });
    const row = page.getByRole("checkbox", { name: "Select r1", exact: true });
    const shows = (box: typeof header, checked: boolean, mixed = false) =>
      expect
        .poll(() =>
          box.evaluate((el: HTMLInputElement) => [
            el.checked,
            el.indeterminate,
          ]),
        )
        .toEqual([checked, mixed]);
    await expectStatesDiffer(header, "the header box", [
      ["unchecked", () => shows(header, false)],
      [
        "mixed",
        async () => (
          await row.press("Space"),
          await shows(header, false, true)
        ),
      ],
      [
        "checked",
        async () => (await header.press("Space"), await shows(header, true)),
      ],
    ]);
    // The header box cleared the rows again, and the first row's box is the one differing pair
    await header.press("Space");
    await shows(header, false);
    await expectStatesDiffer(row, "the row box", [
      ["unchecked", () => shows(row, false)],
      [
        "checked",
        async () => (await row.press("Space"), await shows(row, true)),
      ],
    ]);
  });

  // The mark of a sort of one column, and the mark of a sort with rank "2": ascending and descending differ. The header
  // cell's box is shot, which holds the mark and the planted break's shadow above or below it
  for (const { title, lead } of [
    { title: "the one-column sort mark", lead: [] },
    { title: "the rank-2 sort mark", lead: ["Name"] },
  ])
    test(`${title}: ascending and descending differ`, async ({ page }) => {
      await start(page);
      const label = lead.length ? "Code" : "Name";
      const header = page.getByRole("columnheader", { name: label });
      const sorter = header.getByRole("button", { name: label, exact: true });
      const mark = header.locator("[data-sdt-direction]");
      // Sorts by the lead columns, then presses the sort button of `label`; a second press (with Shift in a sort of
      // more columns) turns it to descending
      for (const name of lead)
        await page
          .getByRole("columnheader", { name })
          .getByRole("button", { name, exact: true })
          .click();
      const step = () =>
        sorter
          .click({ modifiers: lead.length ? ["Shift"] : [] })
          .then(() => page.mouse.move(0, 0));
      const press = async (direction: string) => {
        await step();
        await expect(
          mark,
          `could not check: ${label}'s mark is not ${direction}`,
        ).toHaveAttribute("data-sdt-direction", direction);
      };
      await press("asc");
      await expect(
        mark,
        "could not check: the mark is not the expected one",
      ).toHaveText(lead.length ? "2" : "");
      const clip = await clipOf(page, header);
      const asc = await shot(page, clip);
      await press("desc");
      const desc = await shot(page, clip);
      expect(asc.equals(desc), "ascending and descending look the same").toBe(
        false,
      );
      // The planted break: the mark's own drawing taken away (its class, so the stylesheet draws no triangle, and its
      // text) and the direction drawn by a box-shadow above or below the empty mark
      const marked = async (offset: string) => {
        const handle = await mark.elementHandle();
        if (!handle) throw new Error("could not check: no sort mark");
        await handle.evaluate((el) => el.removeAttribute("class"));
        await style(handle, {
          "font-size": "0",
          display: "inline-block",
          "inline-size": "8px",
          "block-size": "8px",
          "box-shadow": `0 ${offset} 0 0 rgb(255, 0, 0)`,
        });
        return shot(page, clip);
      };
      const brokenDesc = await marked("3px");
      // Descending turns to unsorted, then to ascending
      await step();
      await press("asc");
      const brokenAsc = await marked("-3px");
      expect(
        brokenAsc.equals(brokenDesc),
        "the planted break (a direction drawn by box-shadow only) still differs, so the check cannot fail",
      ).toBe(true);
    });

  // A column separator: drawn (its line is a pseudo-element's border)
  test("a column separator is drawn", async ({ page }) => {
    await start(page);
    await expectDrawn(
      page.getByRole("separator", { name: "Code width", exact: true }),
      "Code's separator",
      true,
    );
  });

  // The progress indicator, "Still loading" and "Cancel", after 6 seconds of loading
  test("/full.html?status=loading after 6 seconds: the progress indicator, Still loading and Cancel are drawn", async ({
    page,
  }) => {
    await openPaused(page, "/full.html?status=loading");
    await page.clock.runFor(6000);
    await expectForcedColours(page);
    await page.mouse.move(0, 0);
    await expectDrawn(
      page.locator("[data-sdt-progress]"),
      "the progress indicator",
    );
    await expectDrawn(
      page.getByText("Still loading", { exact: true }),
      "Still loading",
    );
    await expectDrawn(
      page.getByRole("button", { name: "Cancel", exact: true }),
      "Cancel",
    );
  });

  test("/full.html?status=stopped: Try again is drawn", async ({ page }) => {
    await openPaused(page, "/full.html?status=stopped");
    await expectForcedColours(page);
    await page.mouse.move(0, 0);
    await expectDrawn(
      page.getByRole("button", { name: "Try again", exact: true }),
      "Try again",
    );
  });
});
