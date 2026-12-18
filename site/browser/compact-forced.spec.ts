// THEME-45: the marks inside the table under forced colours in the compact view (every
// variant on), on the full page with the light set, in Chromium's emulation alone (A11Y-11's stated limits), with
// A11Y-11's checks, each of which also runs on its planted break and must fail it (forced.ts).
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { open } from "./csp.ts";
import {
  clipOf,
  expectDrawn,
  expectForcedColours,
  expectStatesDiffer,
  focusShown,
  shot,
  style,
  type Clip,
} from "./forced.ts";
import { readOnce } from "./exempt.ts";
import { settled, tabKey } from "./reads.ts";
import { walk } from "./tab-walk.ts";
import { compact, compactOn } from "./view-checks.ts";
import { alike } from "./forced-checks.ts";

// The full page in the compact view, 30 rows drawn, the pointer away, forced colours on; false outside Chromium
async function start(page: Page, testInfo: TestInfo): Promise<boolean> {
  if (testInfo.project.name !== "chromium") return false;
  await open(page, `/full.html?${compact("light")}`);
  await expect(page.locator("table tbody tr")).toHaveCount(30);
  await compactOn(page, "light");
  await page.mouse.move(0, 0);
  await page.emulateMedia({ forcedColors: "active" });
  await expectForcedColours(page);
  return true;
}

const sortBy = async (page: Page, name: string, shift = false) => {
  await page
    .getByRole("columnheader", { name })
    .getByRole("button", { name, exact: true })
    .click({ modifiers: shift ? ["Shift"] : [] });
  await page.mouse.move(0, 0);
};

// @spec("THEME-45")
test.describe("THEME-45: in the compact view under forced colours the marks inside the table stay visible", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("every control inside the table: focused and unfocused differ", async ({
    page,
    browserName,
  }, testInfo) => {
    // One Tab walk of the table's controls, each shot twice and with its planted break
    test.setTimeout(90_000);
    if (!(await start(page, testInfo))) return;
    await page.locator("h1").click();
    await page.mouse.move(0, 0);
    // The walk's result, taken once by the walk; each step settles before it is read (tab-walk.ts)
    const walked = await walk(
      page,
      page.getByRole("table"),
      tabKey(browserName),
      {
        indicator: false,
        each: focusShown.bind(null, page),
      },
    );
    expect(walked).toEqual({ failures: [], missed: [] });
  });

  test("the header box and the striped first row's box, sorted by Name: their states differ pairwise", async ({
    page,
  }, testInfo) => {
    if (!(await start(page, testInfo))) return;
    await sortBy(page, "Name");
    // The precondition: sorted by Name, r1 first in a striped table
    await expect(
      page.getByRole("columnheader", { name: /^Name/ }),
    ).toHaveAttribute("aria-sort", "ascending");
    await expect(page.locator("table.sdt-striped")).toHaveCount(1);
    await expect(
      page
        .locator("table tbody tr")
        .first()
        .getByRole("checkbox", { name: "Select r1", exact: true }),
      "could not check: r1 is not the first row",
    ).toHaveCount(1);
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
          async () => (await header.press("Space"), await shows(header, true)),
        ],
      ],
      true,
    );
    await header.press("Space");
    await shows(header, false);
    await expectStatesDiffer(
      row,
      "the striped first row's box",
      [
        ["unchecked", () => shows(row, false)],
        [
          "checked",
          async () => (await row.press("Space"), await shows(row, true)),
        ],
      ],
      true,
    );
  });

  // Sorted by Name (rank 1) and, for the rank-2 mark, then by Code: ascending and descending differ
  for (const { title, label, lead } of [
    { title: "the one-column sort mark", label: "Name", lead: [] },
    { title: "the rank-2 sort mark", label: "Code", lead: ["Name"] },
  ])
    test(`${title}: ascending and descending differ`, async ({
      page,
    }, testInfo) => {
      if (!(await start(page, testInfo))) return;
      for (const name of lead) await sortBy(page, name);
      const mark = page
        .getByRole("columnheader", { name: label })
        .locator("[data-sdt-direction]");
      const press = async (direction: string) => {
        await sortBy(page, label, lead.length > 0);
        await expect(
          mark,
          `could not check: ${label}'s mark is not ${direction}`,
        ).toHaveAttribute("data-sdt-direction", direction);
      };
      // A11Y-11's planted break: the mark's own drawing taken away (its class and its text) and the direction drawn by
      // a box-shadow above or below the empty mark, which forced colours drop, so the two breaks must look the same
      const broken = async (clip: Clip, offset: string) => {
        const handle = await mark.elementHandle();
        if (!handle) throw new Error("could not check: no sort mark");
        const classes = (await handle.getAttribute("class")) ?? "";
        await handle.evaluate((el) => el.removeAttribute("class"));
        const props = {
          "font-size": "0",
          display: "inline-block",
          "inline-size": "8px",
          "block-size": "8px",
          "box-shadow": `0 ${offset} 0 0 rgb(255, 0, 0)`,
        };
        await style(handle, props);
        const taken = await shot(page, clip);
        await style(
          handle,
          Object.fromEntries(Object.keys(props).map((name) => [name, null])),
        );
        await handle.evaluate(
          (el, value) => el.setAttribute("class", value),
          classes,
        );
        return taken;
      };
      // One cycle first (ascending, descending, unsorted). MEASURED 2026-12-12, Chromium, compact and forced colours:
      // the rank-2 mark's shot differed between the first ascending and descending press while every box (cell,
      // button, mark, neighbour) stayed put in each engine and density, a paint change; after one cycle it does not
      await press("asc");
      await press("desc");
      await sortBy(page, label, lead.length > 0);
      await expect(mark).toHaveCount(0);
      await press("asc");
      await expect(mark).toHaveText(lead.length ? "2" : "");
      const clip = await clipOf(page, mark, 8);
      const asc = await shot(page, clip);
      const brokenAsc = await broken(clip, "-3px");
      await press("desc");
      // A box that moved would make ascending and descending differ without the mark
      await settled(page);
      await expect(
        readOnce(() => clipOf(page, mark, 8)),
        "could not check: the mark moved between ascending and descending",
      ).resolves.toEqual(clip);
      // Shots are taken once, after the direction is awaited: a buffer is a made artefact, not a state to poll
      const desc = await shot(page, clip);
      expect(alike(asc, desc), "ascending and descending look the same").toBe(
        false,
      );
      const brokenDesc = await broken(clip, "3px");
      expect(
        alike(brokenAsc, brokenDesc),
        "the planted break (a direction drawn by box-shadow only) still differs, so the check cannot fail",
      ).toBe(true);
    });

  test("a column separator with cellBorders on is drawn", async ({
    page,
  }, testInfo) => {
    if (!(await start(page, testInfo))) return;
    await expect(page.locator("table.sdt-cell-borders")).toHaveCount(1);
    await expectDrawn(
      page.getByRole("separator", { name: "Code width", exact: true }),
      "Code's separator",
      true,
    );
  });
});
