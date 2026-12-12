// The list page's views by URL parameter (spec/site.md section 5): the token set by `tokens`, an unknown value, and no
// policy violation on any of their URLs; and the table page's (VIEW-06). The expected values are read as the
// stylesheet step reads them (THEME-34): the names from the styling guide's token table, the values from the example
// token set.
import { expect, test } from "./fixture.ts";
import { listOf, open } from "./csp.ts";
import { tokensOn, values } from "./tokens.ts";
import { expectCompactStripeBorders } from "./view-checks.ts";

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

// VIEW-06's URLs on the table page: with no `tokens`, no token set
const TABLE_TOKEN_ROWS = [
  { url: "/table.html", expected: values("none") },
  { url: "/table.html?tokens=light", expected: values("light") },
  { url: "/table.html?tokens=dark", expected: values("dark") },
  { url: "/table.html?tokens=none", expected: values("none") },
];
const TABLE_VARIANTS = {
  url: "/table.html?tokens=light&density=compact&striped&cellBorders",
};
// VIEW-06's alert rows: an unknown variant value reaches the table as given (THEME-61, THEME-38)
const TABLE_ALERTS = [
  "/table.html?hover=yes",
  "/table.html?orderColumn=yes",
].map((url) => ({ url, alert: true }));
const TABLE_UNKNOWN = {
  url: "/table.html?tokens=sepia",
  text: "Unknown tokens value: sepia",
};

// @spec("VIEW-06")
test.describe("VIEW-06, the table page takes the views from its URL, with no token set by default", () => {
  for (const row of TABLE_TOKEN_ROWS)
    test(row.url, async ({ page }) => {
      await page.goto(row.url);
      expect(await tokensOn(page)).toEqual(row.expected);
    });

  test(`${TABLE_VARIANTS.url}: the compact padding, the stripe and the borders`, async ({
    page,
  }) => {
    await page.goto(TABLE_VARIANTS.url);
    const rows = page.getByRole("table").locator("tbody tr");
    await expect(rows).toHaveCount(25);
    // hover is on by default: the pointer rests outside the table
    await page.mouse.move(0, 0);
    const second = (row: number) =>
      rows.nth(row).locator(":scope > td, :scope > th").nth(1);
    await expectCompactStripeBorders(page, [second(0), second(1)]);
  });

  for (const row of TABLE_ALERTS)
    test(`${row.url}: the table's alert`, async ({ page }) => {
      await page.goto(row.url);
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.locator("table")).toHaveCount(0);
    });

  test(TABLE_UNKNOWN.url, async ({ page }) => {
    await page.goto(TABLE_UNKNOWN.url);
    await expect(page.getByText(/^\s*Unknown tokens value:/)).toHaveText(
      TABLE_UNKNOWN.text,
    );
    await expect(page.locator("table")).toHaveCount(0);
  });
});

// @spec("VIEW-04")
test.describe("VIEW-04, no policy violation on the views' URLs", () => {
  for (const row of [
    ...TOKEN_ROWS,
    ...UNKNOWN_ROWS,
    ...VARIANT_ROWS,
    ...TABLE_TOKEN_ROWS,
    TABLE_VARIANTS,
    ...TABLE_ALERTS,
    TABLE_UNKNOWN,
  ])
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
