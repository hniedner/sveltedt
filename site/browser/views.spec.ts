// The list page's views by URL parameter (spec/site.md section 5): the token set by `tokens`, an unknown value, and no
// policy violation on any of their URLs. The expected values are read as the stylesheet step reads them (THEME-34):
// the names from the styling guide's token table, the values from the example token set.
import { expect, test } from "./fixture.ts";
import { listOf, open } from "./csp.ts";
import { tokensOn, values } from "./tokens.ts";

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

// VIEW-05's and VIEW-02's URLs; the alert rows show THEME-61's or THEME-38's alert
const VARIANT_ROWS = [
  ...[
    "/?striped=0",
    "/?striped",
    "/?striped=1",
    "/?hover=0",
    "/?hover",
    "/?density=compact",
    "/?cellBorders",
    "/?cellBorders=1",
    "/?density=compact&cellBorders",
  ].map((url) => ({ url })),
  ...[
    "/?striped=true",
    "/?hover=yes",
    "/?density=dense",
    "/?cellBorders=true",
    "/?orderColumn=yes",
  ].map((url) => ({ url, alert: true })),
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
