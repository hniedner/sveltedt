// The documentation pages in a browser (spec/site.md, section 15, SITEDOC-03 and SITEDOC-04), in each engine of
// playwright.config.ts.
import { expect, test, type Page } from "./fixture.ts";
import { listOf, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

// Every request of the page that failed or answered an error, as "<status or error> <url>"
function failures(page: Page): string[] {
  const failed: string[] = [];
  page.on("response", (answer) => {
    if (answer.status() >= 400)
      failed.push(`${answer.status()} ${answer.url()}`);
  });
  page.on("requestfailed", (request) =>
    failed.push(`${request.failure()?.errorText} ${request.url()}`),
  );
  return failed;
}

// @spec("SITEDOC-03")
test.describe("SITEDOC-03: the entry page and the documentation pages link to each other", () => {
  test("Documentation, then Examples", async ({ page }) => {
    await open(page, "/gallery/index.html");
    await page
      .getByRole("link", { name: "Documentation", exact: true })
      .click();
    await expect(page).toHaveURL(/\/gallery\/docs\/index\.html$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "SvelteDT",
    );
    await page.getByRole("link", { name: "Examples", exact: true }).click();
    await expect(page).toHaveURL(/\/gallery\/index\.html$/);
  });

  test("a guide's page loads its listener and its stylesheet", async ({
    page,
  }) => {
    const failed = failures(page);
    await open(page, "/gallery/docs/guides/connect-a-server.html");
    // The stylesheet applied: docs.css bounds the body's width
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.body).maxInlineSize),
      )
      .not.toBe("none");
    expect(failed).toEqual([]);
    expect(await listOf(page)).toEqual([]);
  });

  test("Dark chosen on the entry page holds on a documentation page", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, "/gallery/index.html");
    await page
      .getByRole("combobox", { name: "Colour scheme", exact: true })
      .selectOption({ label: "Dark" });
    await page
      .getByRole("link", { name: "Documentation", exact: true })
      .click();
    await expect(page).toHaveURL(/\/gallery\/docs\/index\.html$/);
    await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
  });
});

// @spec("SITEDOC-04")
test.describe("SITEDOC-04: a documentation page holds no serious or critical axe violation", () => {
  for (const path of [
    "index.html",
    "api/sveltedt.html",
    "guides/connect-a-server.html",
  ])
    for (const scheme of ["light", "dark"] as const)
      test(`${path}, ${scheme}`, async ({ page }, testInfo) => {
        await page.emulateMedia({ colorScheme: scheme });
        await open(page, `/gallery/docs/${path}`);
        await axeClean(page, testInfo, undefined, "main");
        expect(await listOf(page)).toEqual([]);
      });
});
