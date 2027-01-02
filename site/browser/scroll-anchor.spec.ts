// Where a page under a sticky header stands after another query: the rows change under the reader, who stays at the same
// place of the page. WebKit's scroll anchoring followed a row that both queries show, down to its new place (#1848)
import { expect, test } from "@playwright/test";
import { scrollWindow, scrolls } from "./focus-walk.ts";
import { openBy, settled } from "./reads.ts";

test("full.html?stickyHeader scrolled down: a filter's choice ticked, then unticked, leaves the page where it is, and scroll anchoring on for changes of the same query", async ({
  page,
}) => {
  await page.goto("/full.html?stickyHeader");
  // Room below the table, so that fewer rows do not shorten the page under the reader
  await page.evaluate(() =>
    document.body.style.setProperty("padding-block-end", "3000px"),
  );
  await scrollWindow(page, 0, 400);
  const dialog = await openBy(
    page.getByRole("button", { name: "Filter Code", exact: true }),
  );
  const choice = dialog.getByRole("checkbox", { name: "K-1", exact: true });
  const rows = page.locator("tbody > tr");
  await choice.press("Space");
  await expect(rows).toHaveCount(6);
  await settled(page);
  await expect.poll(() => scrolls(page)).toEqual({ x: 0, y: 400 });
  await choice.press("Space");
  await expect(rows).toHaveCount(30);
  await settled(page);
  await expect.poll(() => scrolls(page)).toEqual({ x: 0, y: 400 });
  await expect(page.locator("table").first()).toHaveCSS(
    "overflow-anchor",
    "auto",
  );
});
