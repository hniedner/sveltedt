// PRD-A12 (WCAG 1.4.11): the boundaries and marks the statement names, as the engine computes their colours, at 3:1
// against each colour beside them, on the full page (site/src/full.ts) in each theme view: the progress indicator,
// "Cancel" and "Try again" (FULL-07's loading and stopped states), and a column's muted sort mark, separator and grip.
// The details button and the focus ring have their own (THEME-69, THEME-70).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { channels, contrast, headerBackground } from "./colours.ts";
import { gripOf, separator } from "./columns-page.ts";
import { openPaused } from "./forced.ts";

const VIEWS = [
  { name: "light view", tokens: "light", scheme: null },
  { name: "dark view", tokens: "dark", scheme: null },
  {
    name: "no-token view, light color-scheme",
    tokens: "none",
    scheme: "light",
  },
  { name: "no-token view, dark color-scheme", tokens: "none", scheme: "dark" },
] as const;

const named = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const headerOf = (page: Page, label: string) =>
  page.getByRole("columnheader", { name: label, exact: true });

// Opens the page with its clock paused (FULL-07), then sets the view's colour scheme on the root element
async function open(
  page: Page,
  tokens: string,
  scheme: string | null,
  status: string,
): Promise<void> {
  await openPaused(page, `/full.html?tokens=${tokens}&status=${status}`);
  if (scheme) {
    await page.evaluate(
      (s) => (document.documentElement.style.colorScheme = s),
      scheme,
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", scheme);
  }
}

// The colour behind an element: the first opaque background from its parent up, the canvas where none is
const behind = async (target: Locator): Promise<string> =>
  headerBackground(target.locator("xpath=.."));

// A button's four border colours, each side drawn, and its own surface
async function boundary(button: Locator) {
  return button.evaluate((e) => {
    const s = getComputedStyle(e);
    const sides = ["top", "right", "bottom", "left"];
    return {
      borders: sides.map((side) => s.getPropertyValue(`border-${side}-color`)),
      drawn: sides.every(
        (side) =>
          s.getPropertyValue(`border-${side}-style`) === "solid" &&
          parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0,
      ),
      surface: s.backgroundColor,
    };
  });
}

// Each border side at least 3:1 against the colour behind the button and the colour inside it
async function expectBoundary(button: Locator, what: string): Promise<void> {
  await expect(button, `could not check: no ${what}`).toBeVisible();
  const outside = await behind(button);
  const read = await boundary(button);
  expect(read.drawn, `${what}'s border is drawn on each side`).toBe(true);
  // A button with no surface of its own ("Cancel", on the status line) shows the colour behind it inside its border
  const alpha = channels(read.surface)[3];
  expect(
    [0, 1],
    `${what}'s surface ${read.surface} is opaque or none`,
  ).toContain(alpha);
  const inside = alpha === 1 ? read.surface : outside;
  for (const border of read.borders) {
    expect(
      contrast(border, outside),
      `${what}'s border ${border} against ${outside} behind it`,
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrast(border, inside),
      `${what}'s border ${border} against ${inside} inside it`,
    ).toBeGreaterThanOrEqual(3);
  }
}

test.describe("PRD-A12, the progress indicator, Cancel, Try again and the header's muted marks are at least 3:1 against what is beside them", () => {
  for (const { name, tokens, scheme } of VIEWS) {
    test(`${name}, loading, the clock run 6 seconds: the progress indicator and Cancel's border`, async ({
      page,
    }) => {
      await open(page, tokens, scheme, "loading");
      await page.clock.runFor(6000);
      const progress = page.locator("[data-sdt-progress]");
      await expect(
        progress,
        "could not check: no progress indicator",
      ).toHaveCount(1);
      const bar = await progress.evaluate((e) => {
        const s = getComputedStyle(e);
        return {
          colour: s.borderBottomColor,
          drawn:
            s.borderBottomStyle === "solid" &&
            parseFloat(s.borderBottomWidth) > 0,
        };
      });
      expect(bar.drawn, "the progress indicator's bar is drawn").toBe(true);
      const outside = await behind(progress);
      expect(
        contrast(bar.colour, outside),
        `the bar ${bar.colour} against ${outside} behind it`,
      ).toBeGreaterThanOrEqual(3);
      await expectBoundary(named(page, "Cancel"), "Cancel");
    });

    test(`${name}, stopped: Try again's border`, async ({ page }) => {
      await open(page, tokens, scheme, "stopped");
      await expectBoundary(named(page, "Try again"), "Try again");
    });

    test(`${name}, the pointer outside the table: an unsorted column's sort mark, its separator and its grip are at least 3:1 against the header`, async ({
      page,
    }) => {
      await open(page, tokens, scheme, "loading");
      await page.mouse.move(0, 0);
      // The first header whose sort mark shows no direction, so both its triangles are muted
      const labels = ["Name", "Code", "Date"];
      const unsorted: string[] = [];
      for (const label of labels) {
        const mark = headerOf(page, label).locator(
          '[aria-hidden="true"]:not([data-sdt-grip])',
        );
        if (
          (await mark.count()) === 1 &&
          (await mark.getAttribute("data-sdt-direction")) === null
        )
          unsorted.push(label);
      }
      const label = unsorted[0];
      expect(label, "could not check: no unsorted column").toBeTruthy();
      if (!label) return;
      const header = headerOf(page, label);
      const marks = {
        "the sort mark's triangles": header
          .locator('[aria-hidden="true"]:not([data-sdt-grip])')
          .evaluate((e) => [
            getComputedStyle(e, "::before").borderBottomColor,
            getComputedStyle(e, "::after").borderTopColor,
          ]),
        "the separator's mark": separator(page, label).evaluate((e) => [
          getComputedStyle(e, "::before").borderInlineEndColor,
        ]),
        "the grip's mark": gripOf(page, label).evaluate((e) => [
          getComputedStyle(e, "::before").borderInlineStartColor,
          getComputedStyle(e, "::before").borderInlineEndColor,
        ]),
      };
      const background = await headerBackground(header);
      for (const [what, read] of Object.entries(marks)) {
        for (const colour of await read) {
          expect(
            contrast(colour, background),
            `${what} ${colour} against the header ${background}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});
