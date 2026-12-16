// The views' shared reads (spec/site.md section 5, VIEW-02 on the full page and the table page) and the compact view of
// spec/table.md section 18 (THEME-22 and THEME-42 to THEME-45): its URL, its token sets and its precondition.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page } from "./fixture.ts";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { computed } from "./colours.ts";

const light = exampleSets(
  readFileSync(join(import.meta.dirname, "..", "..", TOKEN_SET), "utf8"),
).light;
// A token's value in the example light set
export const token = (name: string): string => {
  const found = light.get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the light set`);
  return found;
};
// A length as the page computes it, in CSS px
const px = (page: Page, length: string) =>
  page.evaluate((value) => {
    const element = document.createElement("div");
    element.style.width = value;
    document.body.append(element);
    const result = parseFloat(getComputedStyle(element).width);
    element.remove();
    return result;
  }, length);
const style = (cell: Locator, property: string) =>
  cell.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name),
    property,
  );

// VIEW-02's reads with the light set, on two body cells of one column, the first row's and the second's: the compact
// padding of THEME-19 from its own tokens, the stripe of THEME-62 on the first and the surface on the second, and the
// borders of THEME-36 (a drawn border of at least 1 px on the first cell's inline end and block end)
export async function expectCompactStripeBorders(
  page: Page,
  [first, second]: [Locator, Locator],
): Promise<void> {
  const block = await px(page, token("--sdt-compact-cell-padding-block"));
  const inline = await px(page, token("--sdt-compact-cell-padding-inline"));
  await expect
    .poll(() =>
      Promise.all(
        ["top", "right", "bottom", "left"].map(async (side) =>
          parseFloat(await style(first, `padding-${side}`)),
        ),
      ),
    )
    .toEqual([block, inline, block, inline]);
  const stripe = await computed(page, token("--sdt-stripe"));
  const surface = await computed(page, token("--sdt-surface"));
  expect(stripe).not.toBe(surface);
  await expect
    .poll(() =>
      Promise.all([
        style(first, "background-color"),
        style(second, "background-color"),
      ]),
    )
    .toEqual([stripe, surface]);
  for (const side of ["right", "bottom"]) {
    await expect
      .poll(() => style(first, `border-${side}-style`))
      .not.toBe("none");
    await expect
      .poll(async () => parseFloat(await style(first, `border-${side}-width`)))
      .toBeGreaterThanOrEqual(1);
  }
}

// The compact view of section 18: density 'compact' and every variant on, with the light, the dark and the no-token
// sets (the dark set's `color-scheme: dark` draws the browser's own controls dark, so its geometry is measured too)
export const SETS = ["light", "dark", "none"] as const;
export const compact = (tokens: string) =>
  `density=compact&striped&hover&cellBorders&orderColumn&tokens=${tokens}`;

// Precondition: the table is compact, at the set's compact block padding (the example sets' 0.1875rem, the
// stylesheet's 0.25rem fallback without tokens), so no row passes at the normal density
export async function compactOn(page: Page, tokens: string): Promise<void> {
  await expect(
    page.locator(".sdt-compact"),
    "could not check: not compact",
  ).toHaveCount(1);
  await expect(
    page.locator("thead .sdt-th").first(),
    "could not check: not the set's compact padding",
  ).toHaveCSS("padding-top", tokens === "none" ? "4px" : "3px");
}
