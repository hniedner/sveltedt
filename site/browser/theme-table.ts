// THEME-10's literal table (spec/table.md section 6) and its measure, shared by every host: the none and Bootstrap 5.3
// pages of the test site (host.spec.ts) and the consumer's Tailwind 4 and Bootstrap apps (consumer.spec.ts, CON-12 and
// CON-40); and THEME-11's measure of the cell padding, shared by host.spec.ts and CON-41.
import { expect, type Page } from "@playwright/test";

type Values = Record<string, string>;

const SIDES = ["top", "right", "bottom", "left"];
// The four sides of one property family, each side given the same value
const sides = (name: string, value: string): Values =>
  Object.fromEntries(SIDES.map((side) => [name.replaceAll("*", side), value]));
// The region's properties (THEME-10's first row), with the box of an element that has no padding and no border
const box = (display: string, position: string, boxSizing: string): Values => ({
  display,
  position,
  "box-sizing": boxSizing,
  ...sides("margin-*", "0px"),
  ...sides("padding-*", "0px"),
  ...sides("border-*-width", "0px"),
  ...sides("border-*-style", "none"),
});

const region = box("block", "relative", "border-box");
const table = {
  ...box("table", "static", "border-box"),
  "border-collapse": "separate",
};
const caption: Values = {
  ...box("block", "absolute", "border-box"),
  ...sides("margin-*", "-1px"),
  // At the inline start no negative margin: its box stays inside its block in right to left too (A11Y-52)
  "margin-left": "0px",
  "caption-side": "top",
  "text-align": "start",
  clip: "rect(0px, 0px, 0px, 0px)",
  "clip-path": "inset(50%)",
  overflow: "hidden",
  "white-space": "nowrap",
  width: "1px",
  height: "1px",
};
const row = box("table-row", "static", "border-box");
// A header or body cell: the header's padding and weight, or the body's; with a rule, a 1 px solid block-end border
// (the divider between data rows, or the rule below the header and the last row, THEME-59)
const cell = (header: boolean, rule: boolean): Values => ({
  ...box("table-cell", "static", "border-box"),
  "padding-top": header ? "10px" : "8px",
  "padding-right": "10px",
  "padding-bottom": header ? "10px" : "8px",
  "padding-left": "10px",
  "text-align": "start",
  "font-weight": header ? "700" : "400",
  ...(rule
    ? { "border-bottom-width": "1px", "border-bottom-style": "solid" }
    : {}),
});

// What a page measures: per element kind, the computed value of each named property, in document order; and whether the
// element's font-family, font-size and line-height equal its parent's
async function measure(page: Page, names: Record<string, string[]>) {
  return page.evaluate((wanted) => {
    const pick = (selector: string, within: Document | Element = document) => [
      ...within.querySelectorAll(selector),
    ];
    const kinds: Record<string, Element[]> = {
      region: pick('[role="region"]'),
      table: pick("table"),
      caption: pick("caption"),
      row: pick("tr"),
      cell: pick("th, td"),
    };
    const out: Record<string, { values: Values; font: boolean }[]> = {};
    for (const [kind, elements] of Object.entries(kinds))
      out[kind] = elements.map((element) => {
        const style = getComputedStyle(element);
        const parent = getComputedStyle(element.parentElement as Element);
        const values: Values = {};
        for (const name of wanted[kind] ?? [])
          values[name] = style.getPropertyValue(name);
        return {
          values,
          font: ["font-family", "font-size", "line-height"].every(
            (name) =>
              style.getPropertyValue(name) === parent.getPropertyValue(name),
          ),
        };
      });
    return out;
  }, names);
}

// The cells in document order: the header cells, then the cells of the data rows or the empty message's cell; every
// cell has a rule below it, the header's, a divider or the last row's
const cellsOf = (rows: number): Values[] => [
  cell(true, true),
  cell(true, true),
  ...Array<Values>(rows === 0 ? 1 : 2 * rows).fill(cell(false, true)),
];

// Every row of THEME-10's literal table on the page's one table with `rows` data rows, the fonts inherited, and the
// caption and the polite live region visually hidden (at most 1 by 1 CSS px)
export async function expectTheme10(page: Page, rows: number): Promise<void> {
  const names = Object.fromEntries(
    Object.entries({ region, table, caption, row, cell: cell(true, true) }).map(
      ([kind, values]) => [kind, Object.keys(values)],
    ),
  );
  const found = await measure(page, names);
  expect(found.region?.map((r) => r.values)).toEqual([region]);
  expect(found.table?.map((r) => r.values)).toEqual([table]);
  expect(found.caption?.map((r) => r.values)).toEqual([caption]);
  expect(found.row?.map((r) => r.values)).toEqual(
    Array(rows === 0 ? 2 : 3).fill(row),
  );
  expect(found.cell?.map((r) => r.values)).toEqual(cellsOf(rows));
  for (const kind of Object.values(found))
    for (const element of kind) expect(element.font).toBe(true);
  const sizes = await page.evaluate(() =>
    [
      document.querySelector("caption"),
      document.querySelector('[aria-live="polite"]:not([role])'),
    ].map((element) => {
      const box = element?.getBoundingClientRect();
      return [box?.width, box?.height];
    }),
  );
  // Visually hidden: a box of at most 1 by 1 CSS px (A11Y-13, THEME-10), not a 0 by 0 one (`display: none`)
  expect(
    sizes.flat().every((side) => side !== undefined && side > 0 && side <= 1),
  ).toBe(true);
}

// THEME-11's measure: the four paddings of each body cell of the table in the region `name`, top, right, bottom, left
export const cellPadding = (page: Page, name: string): Promise<string[][]> =>
  page
    .getByRole("region", { name })
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) => {
        const style = getComputedStyle(cell);
        // Written out: the function runs in the page, where this module's SIDES does not exist
        return ["top", "right", "bottom", "left"].map((side) =>
          style.getPropertyValue(`padding-${side}`),
        );
      }),
    );
