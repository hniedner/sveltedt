// THEME-69 (spec/table.md section 18): the details button's border and mark against the surface its cell shows, on
// the full page (site/src/full.ts) with `striped` and `hover` on, in each theme view.
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { channels, contrast } from "./colours.ts";

const bodyRows = (page: Page) => page.locator("table tbody tr");
const rowOf = (page: Page, id: string) =>
  bodyRows(page).filter({
    has: page.getByRole("checkbox", { name: `Select ${id}`, exact: true }),
  });
// The details column follows the box column
const detailsCell = (row: Locator) =>
  row.locator(":scope > td, :scope > th").nth(1);

// The row's own surface cases of the statement: the row, whether it is selected, whether the pointer is over it
const CASES = [
  { id: "r2", selected: false, pointer: false, shows: "the surface" },
  { id: "r1", selected: false, pointer: false, shows: "the stripe" },
  { id: "r1", selected: false, pointer: true, shows: "the hover surface" },
  { id: "r2", selected: true, pointer: false, shows: "the selected surface" },
] as const;

const VIEWS = [
  { name: "light view", url: "/full.html?tokens=light", scheme: null },
  { name: "dark view", url: "/full.html?tokens=dark", scheme: null },
  {
    name: "no-token view, light color-scheme",
    url: "/full.html?tokens=none",
    scheme: "light",
  },
  {
    name: "no-token view, dark color-scheme",
    url: "/full.html?tokens=none",
    scheme: "dark",
  },
] as const;

type Reading = {
  background: string;
  borders: string[];
  fill: string;
  // What lets a computed colour stand for its paint: each border side drawn, the button opaque and with no surface
  // of its own, so its border and mark lie on the cell's
  painted: { styles: string[]; widths: number[]; opacity: string; own: string };
};

// Puts each case's row in its state, one case at a time, and reads the details cell, its button's four border colours
// and its mark's fill as the engine computes them
async function read(
  page: Page,
  id: string,
  pointer: boolean,
): Promise<Reading> {
  const row = rowOf(page, id);
  if (pointer) {
    await detailsCell(row).hover();
    expect(await row.evaluate((tr) => tr.matches(":hover"))).toBe(true);
  } else await page.mouse.move(0, 0);
  const cell = detailsCell(row);
  const button = cell.getByRole("button", { name: /^Details for / });
  const [background, [borders, painted], fill]: [
    string,
    [string[], Reading["painted"]],
    string,
  ] = await Promise.all([
    cell.evaluate((e) => getComputedStyle(e).backgroundColor),
    button.evaluate((e): [string[], Reading["painted"]] => {
      const s = getComputedStyle(e);
      const sides = ["Top", "Right", "Bottom", "Left"] as const;
      return [
        sides.map((side) =>
          s.getPropertyValue(`border-${side.toLowerCase()}-color`),
        ),
        {
          styles: sides.map((side) =>
            s.getPropertyValue(`border-${side.toLowerCase()}-style`),
          ),
          widths: sides.map((side) =>
            parseFloat(
              s.getPropertyValue(`border-${side.toLowerCase()}-width`),
            ),
          ),
          opacity: s.opacity,
          own: s.backgroundColor,
        },
      ];
    }),
    button
      .locator("svg path")
      .first()
      .evaluate((e) => getComputedStyle(e).fill),
  ]);
  return { background, borders, fill, painted };
}

// @spec("THEME-69")
test.describe("THEME-69", () => {
  for (const { name, url, scheme } of VIEWS)
    test(`${name}: the details button's border and mark have a contrast of at least 3 on each surface its cell shows`, async ({
      page,
    }) => {
      await page.goto(`${url}&striped&hover`);
      await expect(
        page.getByRole("checkbox", { name: "Select r1", exact: true }),
      ).toBeVisible();
      if (scheme) {
        await page.evaluate(
          (s) => (document.documentElement.style.colorScheme = s),
          scheme,
        );
        expect(
          await page.evaluate(
            () => getComputedStyle(document.documentElement).colorScheme,
          ),
        ).toBe(scheme);
      }
      const readings: { shows: string; reading: Reading }[] = [];
      for (const { id, selected, pointer, shows } of CASES) {
        const box = page.getByRole("checkbox", {
          name: `Select ${id}`,
          exact: true,
        });
        // The selected row is read last (a selection stays), so the others show their unselected surfaces
        if (selected) {
          await box.check();
          await expect(rowOf(page, id)).toHaveClass(/sdt-selected/);
        }
        readings.push({ shows, reading: await read(page, id, pointer) });
      }
      // Guard: the four surfaces are told apart and opaque, so each contrast below is read on its own surface
      for (const { shows, reading } of readings)
        expect(channels(reading.background)[3], `${shows} is opaque`).toBe(1);
      expect(
        new Set(readings.map(({ reading }) => reading.background)).size,
        `${readings.map(({ reading }) => reading.background).join(" ")} differ`,
      ).toBe(4);
      for (const { shows, reading } of readings) {
        const { styles, widths, opacity, own } = reading.painted;
        expect(styles, `the border is drawn on ${shows}`).not.toContain("none");
        expect(
          Math.min(...widths),
          `the border is drawn on ${shows}`,
        ).toBeGreaterThan(0);
        expect(opacity, `the button is opaque on ${shows}`).toBe("1");
        expect(
          channels(own)[3],
          `the button has no surface of its own on ${shows}`,
        ).toBe(0);
        for (const [index, side] of [
          "top",
          "right",
          "bottom",
          "left",
        ].entries())
          expect(
            contrast(reading.borders[index], reading.background),
            `border ${side} ${reading.borders[index]} on ${shows} ${reading.background}`,
          ).toBeGreaterThanOrEqual(3);
        expect(
          contrast(reading.fill, reading.background),
          `mark ${reading.fill} on ${shows} ${reading.background}`,
        ).toBeGreaterThanOrEqual(3);
      }
    });
});
