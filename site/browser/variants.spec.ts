// THEME-62 and VIEW-05: the stripe (spec/table.md section 18, spec/site.md section 5), on the list page (20 data rows on
// one page, one column), and the message rows on the table page, which defines no token. The token values are read
// from the example token set, as VIEW-01 reads them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { computed, STRIPE } from "./colours.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const sets = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8"));
const value = (name: string): string => {
  const found = sets.light.get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the light set`);
  return found;
};

// The light set's surface and stripe as the page computes them; a test that could not tell them apart proves nothing
async function light(page: Page): Promise<{ surface: string; stripe: string }> {
  const surface = await computed(page, value("--sdt-surface"));
  const stripe = await computed(page, value("--sdt-stripe"));
  expect(surface, "the surface and the stripe differ").not.toBe(stripe);
  return { surface, stripe };
}

const bodyRows = (page: Page) => page.getByRole("table").locator("tbody tr");
// Each body row's cells' computed backgrounds, top to bottom
const backgrounds = (page: Page) =>
  bodyRows(page).evaluateAll((trs: HTMLTableRowElement[]) =>
    trs.map((tr) =>
      [...tr.cells].map((td) => getComputedStyle(td).backgroundColor),
    ),
  );
// The distinct text colours of the body cells
const texts = (page: Page) =>
  bodyRows(page)
    .locator("td")
    .evaluateAll((tds) => [
      ...new Set(tds.map((td) => getComputedStyle(td).color)),
    ]);
// Each row's one cell: the stripe on the odd rows (1st, 3rd, ...), the surface on the even ones
const pattern = (
  count: number,
  s: { surface: string; stripe: string },
  on = true,
) =>
  Array.from({ length: count }, (_, index) => [
    index % 2 === 0 && on ? s.stripe : s.surface,
  ]);

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(bodyRows(page).first()).toBeVisible();
}

// @spec("THEME-62")
test.describe("THEME-62", () => {
  for (const { url, on } of [
    { url: "/", on: true },
    { url: "/?striped=0", on: false },
  ])
    test(`${url}: ${on ? "the odd rows striped" : "no row striped"}, the others the surface`, async ({
      page,
    }) => {
      await open(page, url);
      expect(await backgrounds(page)).toEqual(
        pattern(20, await light(page), on),
      );
      // The rows' text is the set's, not the page's
      const text = await computed(page, value("--sdt-text"));
      expect(text).not.toBe(await computed(page, "CanvasText"));
      expect(await texts(page)).toEqual([text]);
    });
  test("page 2 of 5 rows: the count starts on the page", async ({ page }) => {
    await open(page, "/");
    await page
      .getByRole("combobox", { name: "rows per page" })
      .selectOption("5");
    await expect(bodyRows(page)).toHaveCount(5);
    const first = await bodyRows(page).first().textContent();
    await page.getByRole("button", { name: "Page 2" }).click();
    // Page 2 shows a pattern like page 1's: the read waits for its first row
    await expect(bodyRows(page).first()).not.toHaveText(first ?? "");
    expect(await backgrounds(page)).toEqual(pattern(5, await light(page)));
  });
  for (const url of ["/table.html?rows=0", "/table.html?status=stopped"])
    test(`${url}: the message row's cell shows the surface and the text colour`, async ({
      page,
    }) => {
      await open(page, url);
      // The page's own text colour differs, so the cell's cannot be inherited from it
      await page.evaluate(() => (document.body.style.color = "rgb(200, 0, 0)"));
      const surface = await computed(page, "Canvas");
      expect(await computed(page, STRIPE)).not.toBe(surface);
      expect(await backgrounds(page)).toEqual([[surface]]);
      expect(await texts(page)).toEqual([await computed(page, "CanvasText")]);
    });
});

// The rows `/` and `/?striped=0` are THEME-62's first two tests
// @spec("VIEW-05")
test.describe("VIEW-05, the list page passes striped from its URL", () => {
  for (const { url, striped } of [
    { url: "/?striped", striped: true },
    { url: "/?striped=1", striped: true },
  ])
    test(url, async ({ page }) => {
      await open(page, url);
      expect(await backgrounds(page)).toEqual(
        pattern(20, await light(page), striped),
      );
    });
  test("/?striped=true: the alert", async ({ page }) => {
    await page.goto("/?striped=true");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.locator("table")).toHaveCount(0);
  });
});
