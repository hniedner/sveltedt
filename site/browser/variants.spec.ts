// THEME-62, THEME-63, THEME-64 and VIEW-05: the stripe and the hover surface (spec/table.md section 18, spec/site.md
// section 5), on the list page (20 data rows on one page, one column), and the message rows on the table page, which
// defines no token. The token values are read from the example token set, as VIEW-01 reads them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { channels, computed, contrast } from "./colours.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const sets = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8"));
type Surfaces = {
  surface: string;
  stripe: string;
  hover: string;
  text: string;
};
const NO_TOKEN: Surfaces = {
  surface: "Canvas",
  stripe: "color-mix(in srgb, CanvasText 4%, Canvas)",
  hover: "color-mix(in srgb, CanvasText 8%, Canvas)",
  text: "CanvasText",
};
const tokens = (set: "light" | "dark"): Surfaces => {
  const value = (name: string) => {
    const found = sets[set].get(name);
    if (found === undefined)
      throw new Error(`could not check: ${name} not in the ${set} set`);
    return found;
  };
  return {
    surface: value("--sdt-surface"),
    stripe: value("--sdt-stripe"),
    hover: value("--sdt-hover"),
    text: value("--sdt-text"),
  };
};

// The expressions as the page computes them; a test that could not tell two surfaces apart proves nothing
async function resolve(page: Page, expressions: Surfaces): Promise<Surfaces> {
  const [surface, stripe, hover, text] = await Promise.all(
    [
      expressions.surface,
      expressions.stripe,
      expressions.hover,
      expressions.text,
    ].map((expression) => computed(page, expression)),
  );
  expect(
    new Set([surface, stripe, hover]).size,
    "the three surfaces differ",
  ).toBe(3);
  return { surface, stripe, hover, text };
}

const bodyRows = (page: Page) => page.getByRole("table").locator("tbody tr");
// Each body row's cells' computed backgrounds, top to bottom
const backgrounds = (page: Page) =>
  bodyRows(page).evaluateAll((trs: HTMLTableRowElement[]) =>
    trs.map((tr) =>
      [...tr.cells].map((td) => getComputedStyle(td).backgroundColor),
    ),
  );
// Every row's cells show one value each: the stripe on the odd rows (1st, 3rd, ...), the surface on the even ones
const striped = (count: number, s: Surfaces, on = true) =>
  Array.from({ length: count }, (_, index) => [
    index % 2 === 0 && on ? s.stripe : s.surface,
  ]);

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(bodyRows(page).first()).toBeVisible();
  // The pointer rests outside the table
  await page.mouse.move(0, 0);
}
// The pointer over the n-th body row (0-based), checked to have taken effect
async function hoverRow(page: Page, index: number): Promise<void> {
  const cell = bodyRows(page).nth(index).locator("td").first();
  await cell.hover();
  expect(await cell.evaluate((td) => td.parentElement?.matches(":hover"))).toBe(
    true,
  );
}

// @spec("THEME-62")
test.describe("THEME-62", () => {
  test("the light view: the first, third and every odd row striped, the even rows the surface", async ({
    page,
  }) => {
    await open(page, "/");
    expect(await backgrounds(page)).toEqual(
      striped(20, await resolve(page, tokens("light"))),
    );
  });
  test("striped false: every row the surface", async ({ page }) => {
    await open(page, "/?striped=0");
    expect(await backgrounds(page)).toEqual(
      striped(20, await resolve(page, tokens("light")), false),
    );
  });
  test("page 2 of 5 rows: the count starts on the page", async ({ page }) => {
    await open(page, "/");
    await page
      .getByRole("combobox", { name: "rows per page" })
      .selectOption("5");
    await page.getByRole("button", { name: "Page 2" }).click();
    await expect(bodyRows(page)).toHaveCount(5);
    await page.mouse.move(0, 0);
    expect(await backgrounds(page)).toEqual(
      striped(5, await resolve(page, tokens("light"))),
    );
  });
  for (const url of ["/table.html?rows=0", "/table.html?status=stopped"])
    test(`${url}: the message row's cell shows the surface`, async ({
      page,
    }) => {
      await page.goto(url);
      await expect(bodyRows(page)).toHaveCount(1);
      expect(await backgrounds(page)).toEqual([
        [(await resolve(page, NO_TOKEN)).surface],
      ]);
    });
});

// @spec("THEME-63")
test.describe("THEME-63", () => {
  const ROWS = [
    { url: "/", over: 1, shows: "hover", row: "r2" },
    { url: "/", over: 0, shows: "hover", row: "r1 (striped)" },
    { url: "/?hover=0", over: 1, shows: "surface", row: "r2" },
    { url: "/?hover=0", over: 0, shows: "stripe", row: "r1" },
  ] as const;
  for (const { url, over, shows, row } of ROWS)
    test(`${url}, the pointer over ${row}: its cells show the ${shows}, the other rows are unchanged`, async ({
      page,
    }) => {
      await open(page, url);
      const s = await resolve(page, tokens("light"));
      await hoverRow(page, over);
      const expected = striped(20, s);
      expected[over] = [s[shows]];
      expect(await backgrounds(page)).toEqual(expected);
    });
  // A touch context matches (hover: none) in each engine
  test.describe("on a device that cannot hover", () => {
    test.use({ hasTouch: true });
    test("the pointer over r2: r2 keeps the surface", async ({ page }) => {
      await open(page, "/");
      expect(
        await page.evaluate(() => matchMedia("(hover: none)").matches),
      ).toBe(true);
      const s = await resolve(page, tokens("light"));
      await hoverRow(page, 1);
      expect(await backgrounds(page)).toEqual(striped(20, s));
    });
  });
});

// The surface (r2), the stripe (r1) and the hover surface (r2 under the pointer), each cell's text colour, and each
// background's alpha
async function shown(page: Page) {
  const read = () =>
    bodyRows(page)
      .locator("td")
      .evaluateAll((tds) =>
        tds.map((td) => {
          const style = getComputedStyle(td);
          return { background: style.backgroundColor, text: style.color };
        }),
      );
  const before = await read();
  await hoverRow(page, 1);
  const after = await read();
  for (const { background } of [...before, ...after])
    expect(channels(background)[3], `${background} is opaque`).toBe(1);
  return {
    surface: before[1].background,
    stripe: before[0].background,
    hover: after[1].background,
    texts: [...new Set([...before, ...after].map(({ text }) => text))],
  };
}

// @spec("THEME-64")
test.describe("THEME-64", () => {
  for (const set of ["light", "dark"] as const)
    test(`the ${set} view: each surface and the text are the set's tokens`, async ({
      page,
    }) => {
      await open(page, `/?tokens=${set}`);
      const s = await resolve(page, tokens(set));
      const { texts, ...surfaces } = await shown(page);
      expect(surfaces).toEqual({
        surface: s.surface,
        stripe: s.stripe,
        hover: s.hover,
      });
      expect(texts).toEqual([s.text]);
    });
  // The page's colour scheme, or a dark page of its own without one (THEME-51's case)
  const PAGES = [
    { name: "light color-scheme", scheme: "light", dark: false },
    { name: "dark color-scheme", scheme: "dark", dark: false },
    { name: "a dark page without color-scheme", scheme: "", dark: true },
  ];
  for (const { name, scheme, dark } of PAGES)
    test(`the no-token view, ${name}: the fallbacks, and body text of at least 4.5 on each`, async ({
      page,
    }) => {
      await open(page, "/?tokens=none");
      await page.evaluate(
        ({ scheme, dark }) => {
          document.documentElement.style.colorScheme = scheme;
          if (dark) {
            document.body.style.backgroundColor = "rgb(17, 17, 17)";
            document.body.style.color = "rgb(238, 238, 238)";
          }
        },
        { scheme, dark },
      );
      const s = await resolve(page, NO_TOKEN);
      const { texts, ...surfaces } = await shown(page);
      expect(surfaces).toEqual({
        surface: s.surface,
        stripe: s.stripe,
        hover: s.hover,
      });
      expect(texts).toEqual([s.text]);
      for (const background of Object.values(surfaces))
        expect(
          contrast(s.text, background),
          `text on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      // The rules paint the body rows only: the region and the table take the page's colours
      const outer = await page.evaluate(() =>
        [".sdt-region", ".sdt-table"].map((selector) => {
          const element = document.querySelector(selector);
          const style = element ? getComputedStyle(element) : null;
          return [
            style?.backgroundColor,
            style?.color === getComputedStyle(document.body).color,
          ];
        }),
      );
      expect(outer).toEqual([
        ["rgba(0, 0, 0, 0)", true],
        ["rgba(0, 0, 0, 0)", true],
      ]);
    });
});

// The first row striped, and the second row's cells under the pointer showing the hover surface; or the alert
async function variantsOf(page: Page, url: string) {
  await page.goto(url);
  const alert = page.getByRole("alert");
  await expect(alert.or(bodyRows(page).first())).toBeVisible();
  if (await alert.isVisible()) return "alert";
  await page.mouse.move(0, 0);
  const s = await resolve(page, tokens("light"));
  const stripe = (await backgrounds(page))[0][0] === s.stripe;
  await hoverRow(page, 1);
  const hover = (await backgrounds(page))[1][0] === s.hover;
  return { stripe, hover };
}

// @spec("VIEW-05")
test.describe("VIEW-05, the list page passes striped and hover from its URL", () => {
  const ROWS = [
    { url: "/", shows: { stripe: true, hover: true } },
    { url: "/?striped=0", shows: { stripe: false, hover: true } },
    { url: "/?striped", shows: { stripe: true, hover: true } },
    { url: "/?striped=1", shows: { stripe: true, hover: true } },
    { url: "/?hover=0", shows: { stripe: true, hover: false } },
    { url: "/?hover", shows: { stripe: true, hover: true } },
    { url: "/?striped=true", shows: "alert" },
    { url: "/?hover=yes", shows: "alert" },
  ];
  for (const { url, shows } of ROWS)
    test(url, async ({ page }) => {
      expect(await variantsOf(page, url)).toEqual(shows);
    });
});
