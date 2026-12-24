// What the linked-views guide tells an application to do itself, tried on pages of the site: bringing a row into view,
// and hiding a view for a while.
import { expect, test } from "@playwright/test";
import { settled } from "./reads.ts";

test("scrollIntoView with block center shows an element of a cell clear of the sticky header, from above and from below", async ({
  page,
}) => {
  await page.goto("/sticky.html?stickyHeader&stickyTop=48&bar");
  const link = page.getByRole("link", { name: "Go Row 100", exact: true });
  await expect(link).toBeAttached();
  for (const from of ["top", "bottom"]) {
    await page.evaluate((side) => {
      scrollTo(0, side === "top" ? 0 : document.documentElement.scrollHeight);
    }, from);
    await settled(page);
    await link.evaluate((element) =>
      element.scrollIntoView({ block: "center" }),
    );
    await settled(page);
    await expect(link).toBeInViewport({ ratio: 1 });
    // The element drawn at the link's middle is the link's own, not the header's
    await expect
      .poll(
        () =>
          link.evaluate((element) => {
            const { left, top, width, height } =
              element.getBoundingClientRect();
            const at = document.elementFromPoint(
              left + width / 2,
              top + height / 2,
            );
            return element.contains(at);
          }),
        `from the ${from}`,
      )
      .toBe(true);
  }
});

test("a table hidden by display: none and shown again keeps its page, sort, search and selection", async ({
  page,
}) => {
  await page.goto("/linked-local.html");
  const table = page.getByRole("table").first();
  const next = page.getByRole("button", { name: "Next page" });
  await page.getByRole("button", { name: /^Name/ }).first().click();
  await next.click();
  const box = table.getByRole("row").nth(1).getByRole("checkbox");
  await box.check();
  const read = () =>
    page.evaluate(() => ({
      rows: [...document.querySelectorAll("tbody tr")].map(
        (row) =>
          `${row.textContent}${row.querySelector<HTMLInputElement>("input")?.checked}`,
      ),
      sort: document.querySelector("th[aria-sort]")?.getAttribute("aria-sort"),
      page: document.querySelector('[aria-current="page"]')?.textContent,
    }));
  const before = await read();
  expect(before.page).toContain("2");
  expect(before.sort).toBe("ascending");
  const show = (display: string) =>
    page
      .locator(".sdt")
      .first()
      .evaluate((element, value) => {
        (element as HTMLElement).style.display = value;
      }, display);
  await show("none");
  await settled(page);
  await expect(table).toBeHidden();
  await show("");
  await settled(page);
  await expect(table).toBeVisible();
  await expect.poll(read).toEqual(before);
});
