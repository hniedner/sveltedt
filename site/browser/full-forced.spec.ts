// A11Y-11 (PRD-A8) in Chromium's forced-colours emulation, on the full page (FULL-01, and
// FULL-07 for its loading and stopped states) and, for the region, on A11Y-07's 30-column table: focus indicators, box
// states, sort marks, a column separator, the progress indicator, "Still loading", "Cancel" and "Try again" stay
// visible. Each row's check also runs on a planted break of the same element, which it must fail (forced.ts).
//
// Every test first reads, in each engine, the comparison its forced row is held to in the page's own colours (drawn;
// focused and unfocused differ; states differ), with no planted break: a box-shadow is painted there, so the break
// would pass too (the focus rows have a break of their own there: no outline, border or shadow; the skip link, hidden
// while unfocused, is held against itself focused without its outline, with no break there). The focus walks read
// A11Y-45's property by paint, where A11Y-45 reads the computed style, so a ring styled but not drawn fails here. Then,
// in Chromium alone, it turns forced colours on and reads the row with its planted break. Stated
// limits: the rendered proof runs in the bundled Chromium only, whose emulation paints (MEASURED 2026-12-05, #441;
// sort-mark.spec.ts); Playwright's Firefox paints stand-in colours under its emulation (record 012), headed Chrome's
// and Edge's paints nothing, and WebKit has none (A11Y-11's reason). Under the Windows contrast theme
// windows/contrast.ts holds the rows the test site serves.
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { open } from "./csp.ts";
import {
  expectDrawn,
  expectForcedColours,
  expectPainted,
  expectStatesDiffer,
  focusDiffers,
  focusShown,
  openPaused,
  clipOf,
  shot,
  style,
  tabTo,
  type Clip,
} from "./forced.ts";
import { tabKey } from "./reads.ts";
import { walk } from "./tab-walk.ts";
import { alike } from "./forced-checks.ts";

const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;
const NONE = { failures: [], missed: [] };

// The page's own colours (`false`) in every engine; then forced colours (`true`) in Chromium alone, the page as the
// first reading left it
async function inBoth(
  page: Page,
  testInfo: TestInfo,
  check: (forced: boolean) => Promise<void>,
): Promise<void> {
  await expect(
    page.evaluate(() => matchMedia("(forced-colors: active)").matches),
    "could not check: forced colours are on before the page's own colours are read",
  ).resolves.toBe(false);
  await check(false);
  if (testInfo.project.name !== "chromium") return;
  await page.emulateMedia({ forcedColors: "active" });
  await expectForcedColours(page);
  await check(true);
}

// The focus row of one control: with its planted break in forced colours, without it in the page's own
const focusRow = (page: Page, forced: boolean) =>
  (forced ? focusShown : focusDiffers).bind(null, page);

// @spec("A11Y-11")
test.describe("A11Y-11: in forced colours, focus indicators, box states, sort marks, separators, the progress indicator, Cancel and Try again stay visible", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The full page, 30 rows drawn, the pointer outside the component
  async function start(page: Page): Promise<void> {
    await open(page, "/full.html");
    await expect(page.locator("table tbody tr")).toHaveCount(30);
    await page.mouse.move(0, 0);
  }

  // Every control A11Y-45 reaches by Tab, the separators included: focused and unfocused differ
  test("every control of the plain rows: focused and unfocused differ", async ({
    page,
    browserName,
  }, testInfo) => {
    // Two Tab walks of every control in Chromium (own colours, then forced): 22 s on a laptop, up to 80 s on a busy Linux
    // machine
    test.setTimeout(180_000);
    await start(page);
    await inBoth(page, testInfo, async (forced) => {
      await page.locator("h1").click();
      await page.mouse.move(0, 0);
      const walked = await walk(
        page,
        page.locator("main"),
        tabKey(browserName),
        {
          indicator: false,
          each: focusRow(page, forced),
        },
      );
      expect(walked).toEqual(NONE);
    });
  });

  // A11Y-45's row: the first row selected, its box and the controls in its cells. Selecting restyles that row alone
  // (THEME-41), so the walk stays inside it; the plain rows above hold every other control
  test("the first row selected, its box and the controls in its cells: focused and unfocused differ", async ({
    page,
    browserName,
  }, testInfo) => {
    await start(page);
    const box = page.getByRole("checkbox", { name: "Select r1", exact: true });
    await box.check();
    await expect(box).toBeChecked();
    await inBoth(page, testInfo, async (forced) => {
      await page.locator("h1").click();
      await page.mouse.move(0, 0);
      const walked = await walk(
        page,
        page.locator("tbody tr").first(),
        tabKey(browserName),
        {
          indicator: false,
          each: focusRow(page, forced),
        },
      );
      expect(walked).toEqual(NONE);
    });
  });

  // The walk Tabs out of the dialog at its end, which closes it: each reading opens it
  for (const name of DIALOGS)
    test(`every control of the dialog of "${name}": focused and unfocused differ`, async ({
      page,
      browserName,
    }, testInfo) => {
      await start(page);
      await inBoth(page, testInfo, async (forced) => {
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
        const walked = await walk(page, dialog, tabKey(browserName), {
          indicator: false,
          each: focusRow(page, forced),
        });
        expect(walked).toEqual(NONE);
      });
    });

  // The region, on A11Y-07's 30-column table in a 600 px viewport, once it is a Tab stop
  test("the region of the 30-column table at 600 px: focused and unfocused differ", async ({
    page,
    browserName,
  }, testInfo) => {
    await page.setViewportSize({ width: 600, height: 720 });
    // The page has no heading to click, so each reading loads it again (the emulated forced colours stay on), and Tab
    // starts from the document
    await inBoth(page, testInfo, async (forced) => {
      await open(page, "/table.html?cols=30");
      if (forced) await expectForcedColours(page);
      const region = page.getByRole("region", { name: "Orders table" });
      await expect(region).toBeVisible();
      // The observer makes the region a Tab stop once its content overflows
      await expect(region).toHaveAttribute("tabindex", "0");
      await page.mouse.move(0, 0);
      const handle = await tabTo(page, tabKey(browserName), "Orders table");
      await expect
        .poll(() =>
          handle.evaluate((el) => (el as Element).getAttribute("role")),
        )
        .toBe("region");
      const faults = await focusRow(page, forced)("the region", handle);
      expect(faults).toEqual([]);
    });
  });

  // The loading state after 6 seconds of the page clock, and the stopped state: what each draws, then its button's
  // focus row
  for (const { address, wait, drawn, button } of [
    {
      address: "/full.html?status=loading",
      wait: 6000,
      drawn: ["the progress indicator", "Still loading", "Cancel"],
      button: "Cancel",
    },
    {
      address: "/full.html?status=stopped",
      wait: 0,
      drawn: ["Try again"],
      button: "Try again",
    },
  ])
    test(`${address}: ${drawn.join(", ")} drawn; "${button}" focused and unfocused differ`, async ({
      page,
      browserName,
    }, testInfo) => {
      await openPaused(page, address);
      if (wait) await page.clock.runFor(wait);
      const shown = (name: string) =>
        name === "the progress indicator"
          ? page.locator("[data-sdt-progress]")
          : name === "Still loading"
            ? page.getByText(name, { exact: true })
            : page.getByRole("button", { name, exact: true });
      await inBoth(page, testInfo, async (forced) => {
        // An earlier reading leaves the button focused, whose ring alone would tell shown from hidden
        await page.locator("h1").click();
        await page.mouse.move(0, 0);
        for (const name of drawn)
          if (forced) await expectDrawn(shown(name), name);
          else await expectPainted(shown(name), name);
        await page.locator("h1").click();
        await page.mouse.move(0, 0);
        const handle = await tabTo(page, tabKey(browserName), button);
        const faults = await focusRow(page, forced)(button, handle);
        expect(faults).toEqual([]);
      });
    });

  // A row box: unchecked, checked and, for the header box, mixed differ pairwise. Each reading leaves both unchecked
  test("the header box and a row box: unchecked, checked and mixed differ pairwise", async ({
    page,
  }, testInfo) => {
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
    await inBoth(page, testInfo, async (forced) => {
      await expectStatesDiffer(
        header,
        "the header box",
        [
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
            async () => (
              await header.press("Space"),
              await shows(header, true)
            ),
          ],
        ],
        forced,
      );
      // The header box cleared the rows again, and the first row's box is the one differing pair
      await header.press("Space");
      await shows(header, false);
      await expectStatesDiffer(
        row,
        "the row box",
        [
          ["unchecked", () => shows(row, false)],
          [
            "checked",
            async () => (await row.press("Space"), await shows(row, true)),
          ],
        ],
        forced,
      );
      await row.press("Space");
      await shows(row, false);
    });
  });

  // The mark of a sort of one column, and the mark of a sort with rank "2": ascending and descending differ. The mark's
  // box grown by 8 CSS px is shot, which holds the mark and the planted break's shadow above or below it
  for (const { title, lead } of [
    { title: "the one-column sort mark", lead: [] },
    { title: "the rank-2 sort mark", lead: ["Name"] },
  ])
    test(`${title}: ascending and descending differ`, async ({
      page,
    }, testInfo) => {
      await start(page);
      const label = lead.length ? "Code" : "Name";
      const header = page.getByRole("columnheader", { name: label });
      const sorter = header.getByRole("button", { name: label, exact: true });
      const mark = header.locator("[data-sdt-direction]");
      // Sorts by the lead columns, then presses the sort button of `label`: ascending; a second press (with Shift in a
      // sort of more columns) turns it to descending, a third to unsorted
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
      // The planted break: the mark's own drawing taken away (its class, so the stylesheet draws no triangle, and its
      // text) and the direction drawn by a box-shadow above or below the empty mark; then the mark is given back
      const marked = async (clip: Clip, offset: string | null) => {
        const handle = await mark.elementHandle();
        if (!handle) throw new Error("could not check: no sort mark");
        const classes = await handle.evaluate(
          (el) => el.getAttribute("class") ?? "",
        );
        await handle.evaluate((el) => el.removeAttribute("class"));
        const props = {
          "font-size": "0",
          display: "inline-block",
          "inline-size": "8px",
          "block-size": "8px",
          "box-shadow":
            offset === null ? "none" : `0 ${offset} 0 0 rgb(255, 0, 0)`,
        };
        await style(handle, props);
        const broken = await shot(page, clip);
        await style(
          handle,
          Object.fromEntries(Object.keys(props).map((name) => [name, null])),
        );
        await handle.evaluate(
          (el, value) => el.setAttribute("class", value),
          classes,
        );
        return broken;
      };
      await inBoth(page, testInfo, async (forced) => {
        // Each reading starts unsorted and ends so
        await press("asc");
        await expect(
          mark,
          "could not check: the mark is not the expected one",
        ).toHaveText(lead.length ? "2" : "");
        const clip = await clipOf(page, mark, 8);
        const asc = await shot(page, clip);
        const brokenAsc = await marked(clip, "-3px");
        const bareAsc = await marked(clip, null);
        await press("desc");
        const desc = await shot(page, clip);
        const brokenDesc = await marked(clip, "3px");
        expect(alike(asc, desc), "ascending and descending look the same").toBe(
          false,
        );
        if (forced)
          expect(
            alike(brokenAsc, brokenDesc),
            "the planted break (a direction drawn by box-shadow only) still differs, so the check cannot fail",
          ).toBe(true);
        // In the page's own colours the shadow is painted: the break with it differs from the break without, so the
        // shots hold it
        else
          for (const [broken, bare] of [
            [brokenAsc, bareAsc],
            [brokenDesc, await marked(clip, null)],
          ])
            expect(
              alike(broken, bare),
              "could not check: the planted break's shadow is not inside the shots",
            ).toBe(false);
        await step();
        await expect(
          mark,
          `could not check: ${label} is not unsorted again (no direction mark)`,
        ).toHaveCount(0);
      });
    });

  // A column separator: drawn (its line is a pseudo-element's border)
  test("a column separator is drawn", async ({ page }, testInfo) => {
    await start(page);
    const separator = page.getByRole("separator", {
      name: "Code width",
      exact: true,
    });
    await inBoth(page, testInfo, async (forced) => {
      if (forced) await expectDrawn(separator, "Code's separator", true);
      else await expectPainted(separator, "Code's separator");
    });
  });
});
