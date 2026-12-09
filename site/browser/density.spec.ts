// THEME-19 and THEME-37: the density and the size tokens (spec/table.md section 18). THEME-19 runs on the list page
// in the light view (its one sortable column, LIST-01), with no variant on; its padding values are read from the
// example token set, as VIEW-01 reads them. THEME-37 runs in the no-token view: the list page with `tokens=none`, and
// the filter page, which loads no token set, for the filter field.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const light = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8")).light;
const token = (name: string): string => {
  const found = light.get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the light set`);
  return found;
};

const SIDES = ["top", "right", "bottom", "left"] as const;
const padding = (cell: Locator) =>
  cell.evaluate((element, sides) => {
    const style = getComputedStyle(element);
    return sides.map((side) =>
      parseFloat(style.getPropertyValue(`padding-${side}`)),
    );
  }, SIDES);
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

// THEME-10's named set (PRD-T11), per element, but a cell's padding, which density sets
const REGION = [
  "display",
  "position",
  "box-sizing",
  ...SIDES.flatMap((side) => [
    `margin-${side}`,
    `padding-${side}`,
    `border-${side}-width`,
    `border-${side}-style`,
  ]),
];
const FONT = ["font-family", "font-size", "line-height"];
const NAMED: [string, string[]][] = [
  ['[role="region"]', [...REGION, ...FONT]],
  ["table", [...REGION, "border-collapse", ...FONT]],
  [
    "caption",
    [
      ...REGION,
      "caption-side",
      "text-align",
      "clip",
      "clip-path",
      "overflow",
      "white-space",
      "width",
      "height",
      ...FONT,
    ],
  ],
  ["tr", [...REGION, ...FONT]],
  [
    "th, td",
    [
      ...REGION.filter((property) => !property.startsWith("padding-")),
      "text-align",
      "font-weight",
      ...FONT,
    ],
  ],
];
// Every element's named properties, in document order
const namedSet = (page: Page) =>
  page.evaluate((named) => {
    const table = document.querySelector("table");
    if (!table) throw new Error("could not check: no table");
    return named.map(([selector, properties]) =>
      [
        ...document.querySelectorAll(
          selector === '[role="region"]' || selector === "table"
            ? selector
            : `table ${selector}`,
        ),
      ].map((element) => {
        const style = getComputedStyle(element);
        return properties.map((property) => style.getPropertyValue(property));
      }),
    );
  }, NAMED);

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.locator("tbody tr").first()).toBeVisible();
}
const read = (target: Locator, property: string) =>
  target.evaluate(
    (element, p) => getComputedStyle(element).getPropertyValue(p),
    property,
  );
const header = (page: Page) => page.locator("thead th").first();
const body = (page: Page) => page.locator("tbody td").first();

// @spec("THEME-19")
test.describe("THEME-19", () => {
  const view = (density: string) =>
    `/?tokens=light&striped=0&hover=0&density=${density}`;
  test("'normal' gives the normal padding and 'compact' less on each side, from its own tokens", async ({
    page,
  }) => {
    const normal = [
      token("--sdt-cell-padding-block"),
      token("--sdt-cell-padding-inline"),
    ];
    const compact = [
      token("--sdt-compact-cell-padding-block"),
      token("--sdt-compact-cell-padding-inline"),
    ];
    await open(page, view("normal"));
    const [block, inline] = await Promise.all(normal.map((v) => px(page, v)));
    const [cBlock, cInline] = await Promise.all(
      compact.map((v) => px(page, v)),
    );
    expect(cBlock, "the compact block padding is less").toBeLessThan(block);
    expect(cInline, "the compact inline padding is less").toBeLessThan(inline);
    for (const cell of [header(page), body(page)])
      expect(await padding(cell)).toEqual([block, inline, block, inline]);
    await open(page, view("compact"));
    for (const cell of [header(page), body(page)])
      expect(await padding(cell)).toEqual([cBlock, cInline, cBlock, cInline]);
  });
  test("'compact' changes no other property of THEME-10's named set, on any element", async ({
    page,
  }) => {
    await open(page, view("normal"));
    const normal = await namedSet(page);
    // Every group holds an element, so no group can compare two empty lists
    for (const [index, group] of normal.entries())
      expect(group.length, NAMED[index][0]).toBeGreaterThan(0);
    await open(page, view("compact"));
    expect(await namedSet(page)).toEqual(normal);
  });
  for (const density of ["normal", "compact"])
    test(`${density}: no height is fixed, a cell of five lines makes its row taller than a row of one`, async ({
      page,
    }) => {
      await open(page, view(density));
      const row = page.locator("tbody tr").first();
      const one = (await row.boundingBox())?.height ?? 0;
      const fontSize = parseFloat(await read(body(page), "font-size"));
      await body(page).evaluate((td) => {
        for (const line of ["2", "3", "4", "5"])
          td.append(document.createElement("br"), line);
      });
      const five = (await row.boundingBox())?.height ?? 0;
      expect(one).toBeGreaterThan(0);
      // Four more lines, each at least nine tenths of the font size tall, whatever the engine's line metrics
      expect(five - one).toBeGreaterThanOrEqual(4 * fontSize * 0.9);
    });
});

// The container of the component on each page: the element that holds its root
const container = (page: Page) => page.locator(".sdt").first().locator("..");
const define = (page: Page, name: string, value: string) =>
  container(page).evaluate(
    (element: HTMLElement, [n, v]) => element.style.setProperty(n, v),
    [name, value],
  );

interface Row {
  token: string;
  value: string;
  url?: string;
  targets: (page: Page) => Promise<Locator[]> | Locator[];
  property: string;
  expected: string;
  // Reads what the test compares, where the computed property is not it (the border-box height)
  measure?: (target: Locator) => Promise<string>;
}
const LIST = "/?tokens=none";
const COMPACT = "/?tokens=none&density=compact";
const borderBoxHeight = async (target: Locator) =>
  `${(await target.boundingBox())?.height ?? 0}px`;
async function filterField(page: Page): Promise<Locator[]> {
  await page.getByRole("button", { name: "Filter Region" }).click();
  const field = page.getByRole("dialog").getByRole("searchbox");
  await expect(field).toBeVisible();
  return [field];
}
const ROWS: Row[] = [
  {
    token: "--sdt-body-font-size",
    value: "1.25rem",
    url: LIST,
    targets: (page) => [body(page)],
    property: "font-size",
    expected: "20px",
  },
  {
    token: "--sdt-header-font-size",
    value: "1.25rem",
    url: LIST,
    targets: (page) => [header(page)],
    property: "font-size",
    expected: "20px",
  },
  {
    token: "--sdt-cell-padding-inline",
    value: "1rem",
    url: LIST,
    targets: (page) => [body(page), header(page)],
    property: "padding-inline-start",
    expected: "16px",
  },
  {
    token: "--sdt-cell-padding-block",
    value: "1rem",
    url: LIST,
    targets: (page) => [body(page), header(page)],
    property: "padding-block-start",
    expected: "16px",
  },
  {
    token: "--sdt-compact-cell-padding-inline",
    value: "0.375rem",
    url: COMPACT,
    targets: (page) => [body(page)],
    property: "padding-inline-start",
    expected: "6px",
  },
  {
    token: "--sdt-compact-cell-padding-block",
    value: "0.125rem",
    url: COMPACT,
    targets: (page) => [body(page)],
    property: "padding-block-start",
    expected: "2px",
  },
  {
    token: "--sdt-row-min-height",
    value: "3rem",
    url: LIST,
    targets: (page) => [body(page)],
    property: "height",
    expected: "48px",
    measure: borderBoxHeight,
  },
  {
    token: "--sdt-radius",
    value: "0.5rem",
    url: "/filters.html",
    targets: async (page) => [
      page.getByRole("region"),
      page.getByRole("button", { name: "Filter Region" }),
      ...(await filterField(page)),
    ],
    property: "border-top-left-radius",
    expected: "8px",
  },
  {
    token: "--sdt-sort-mark-size",
    value: "1rem",
    url: LIST,
    targets: (page) => [page.locator(".sdt-order").first()],
    property: "width",
    expected: "16px",
  },
  {
    token: "--sdt-header-align",
    value: "top",
    url: LIST,
    targets: (page) => [header(page)],
    property: "vertical-align",
    expected: "top",
  },
  {
    token: "--sdt-input-padding-inline",
    value: "0.5rem",
    url: "/filters.html",
    targets: filterField,
    property: "padding-inline-start",
    expected: "8px",
  },
];

// @spec("THEME-37")
test.describe("THEME-37", () => {
  test("no token, the container's font-size 20px: a body cell and a header cell are 20px", async ({
    page,
  }) => {
    await open(page, LIST);
    const before = await read(body(page), "font-size");
    expect(before, "the browser default differs from 20px").toBe("16px");
    await container(page).evaluate((element: HTMLElement) => {
      element.style.fontSize = "20px";
    });
    for (const cell of [body(page), header(page)])
      expect(await read(cell, "font-size")).toBe("20px");
  });
  for (const row of ROWS)
    test(`${row.token} ${row.value}: ${row.property} ${row.expected}`, async ({
      page,
    }) => {
      await open(page, row.url ?? LIST);
      const targets = await row.targets(page);
      const measure = (target: Locator) =>
        row.measure ? row.measure(target) : read(target, row.property);
      for (const target of targets)
        expect(
          await measure(target),
          "without the token the value differs, so the row cannot pass on the fallback",
        ).not.toBe(row.expected);
      await define(page, row.token, row.value);
      for (const target of targets)
        expect(await measure(target)).toBe(row.expected);
    });
});
