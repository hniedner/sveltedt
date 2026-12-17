// The list page statements that need a real engine (spec/site.md section 3), against the site's index.html.
import { expect, test } from "@playwright/test";

// The first 1000 of the long list of LIST-01: the fixed list of LIST-02, then "Order 21" onwards in ascending order
const FIRST_1000 = [
  ..."07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08".split(" "),
  ...Array.from({ length: 980 }, (_, i) => String(i + 21)),
].map((number) => `Order ${number}`);

// @spec("LIST-05")
test("LIST-05, a page of 1000 rows shows all 1000 once they are added", async ({
  page,
}) => {
  // The wait for the last part below gets 30 s of its own, so a missing row fails as a count, not a test timeout
  test.setTimeout(60_000);
  await page.goto("/");
  const body = page.getByRole("table").locator("tbody").getByRole("row");
  await expect(body).toHaveCount(25);
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  await pager
    .getByRole("combobox", { name: "rows per page" })
    .selectOption("1000");
  // The information line first: a wrong total fails here at once, before the wait for the rows
  await expect(pager.getByText(/^Showing /)).toHaveText(
    "Showing 1 to 1,000 of 1,200 rows",
  );
  // The rows come in parts (ROWS-02): wait until the last part is in
  await expect(body).toHaveCount(1000, { timeout: 30_000 });
  await expect
    .poll(() =>
      body.evaluateAll((rows) =>
        rows.map((row) => row.querySelector("td")?.textContent?.trim() ?? ""),
      ),
    )
    .toEqual(FIRST_1000);
});
