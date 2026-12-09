// The list page's views by URL parameter (spec/site.md section 5): the token set by `tokens`, an unknown value, and no
// policy violation on any of their URLs. The expected values are read as the stylesheet step reads them (THEME-34):
// the names from the styling guide's token table, the values from the example token set.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./fixture.ts";
import {
  exampleSets,
  tokenTable,
  TOKEN_SET,
} from "../../scripts/check-stylesheet.ts";
import { listOf, open } from "./csp.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const names = tokenTable(readFileSync(join(ROOT, "docs/styling.md"), "utf8"));
const sets = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8"));
// Without names, or with a cell that is not a token name, the rows below compare nothing: could not check (an error
// outside the tests)
if (
  typeof names === "string" ||
  !names.length ||
  !names.every((name) => name.startsWith("--sdt-"))
)
  throw new Error(`could not check: no token table name (${String(names)})`);

// A minified build writes a number without its leading zero (0.5rem as .5rem), diff-coverage's unminified copy with
// it: the same value, so both sides are compared in the short form
const minified = (value: string): string =>
  value.replace(/(^|[^\d.])0\.(\d)/g, "$1.$2");
const values = (set: "light" | "dark" | "none"): Record<string, string> =>
  Object.fromEntries(
    names.map((name) => [
      name,
      set === "none" ? "" : minified(sets[set].get(name) ?? "(not defined)"),
    ]),
  );
const TOKEN_ROWS = [
  { url: "/", expected: values("light") },
  { url: "/?tokens=light", expected: values("light") },
  { url: "/?tokens=dark", expected: values("dark") },
  { url: "/?tokens=none", expected: values("none") },
];
const UNKNOWN_ROWS = [
  { url: "/?tokens=sepia", text: "Unknown tokens value: sepia" },
  { url: "/?tokens=Dark", text: "Unknown tokens value: Dark" },
  { url: "/?tokens=", text: "Unknown tokens value:" },
  { url: "/?tokens=sepia&density=dense", text: "Unknown tokens value: sepia" },
];

// Each name's computed value on the element of role table, trimmed, in the short form
const tokensOn = (page: Page) =>
  page
    .getByRole("table")
    .evaluate(
      (table, wanted) =>
        Object.fromEntries(
          wanted.map((name) => [
            name,
            getComputedStyle(table).getPropertyValue(name).trim(),
          ]),
        ),
      names,
    )
    .then((read) =>
      Object.fromEntries(
        Object.entries(read).map(([name, value]) => [name, minified(value)]),
      ),
    );

// @spec("VIEW-01")
test.describe("VIEW-01, the list page defines the token set its tokens parameter names", () => {
  test("the light and the dark set differ in at least one name", () => {
    expect(values("light")).not.toEqual(values("dark"));
  });
  for (const row of TOKEN_ROWS)
    test(row.url, async ({ page }) => {
      await page.goto(row.url);
      expect(await tokensOn(page)).toEqual(row.expected);
    });
});

// @spec("VIEW-03")
test.describe("VIEW-03, an unknown tokens value shows its text and no table", () => {
  for (const row of UNKNOWN_ROWS)
    test(row.url, async ({ page }) => {
      await page.goto(row.url);
      await expect(page.getByText(/^\s*Unknown tokens value:/)).toHaveText(
        row.text,
      );
      await expect(page.locator("table")).toHaveCount(0);
    });
});

// VIEW-05's URLs; the last two show the alert of THEME-61
const VARIANT_ROWS = [
  ...["/?striped=0", "/?striped", "/?striped=1", "/?hover=0", "/?hover"].map(
    (url) => ({ url }),
  ),
  ...["/?striped=true", "/?hover=yes"].map((url) => ({ url, alert: true })),
];

// @spec("VIEW-04")
test.describe("VIEW-04, no policy violation on the views' URLs", () => {
  for (const row of [...TOKEN_ROWS, ...UNKNOWN_ROWS, ...VARIANT_ROWS])
    test(row.url, async ({ page }) => {
      await open(page, row.url);
      if ("text" in row)
        await expect(page.getByText(/^\s*Unknown tokens value:/)).toBeVisible();
      else if ("alert" in row)
        await expect(page.getByRole("alert")).toBeVisible();
      else
        await expect(
          page.getByRole("table").locator("tbody").getByRole("row"),
        ).toHaveCount(25);
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
    });
});
