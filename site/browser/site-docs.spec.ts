// The documentation pages in a browser (SITEDOC-03 and SITEDOC-04), in each engine of
// playwright.config.ts.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { luminance } from "./gallery-look.ts";
import { axeClean } from "./reads.ts";

const choose = async (page: Page, label: "Dark" | "Light") => {
  await open(page, "/gallery/index.html");
  await page
    .getByRole("combobox", { name: "Colour scheme", exact: true })
    .selectOption({ label });
};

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

// The page as shown: its body's width as docs.css bounds it (64rem, only docs.css sets it) and whether its
// background is light or dark
const shown = (page: Page) =>
  page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return { width: body.maxInlineSize, background: body.backgroundColor };
  });

// The page loaded with none of the requests `failed` lists, styled by docs.css, in `scheme`
async function expectLoaded(page: Page, failed: string[], scheme: string) {
  await expect.poll(async () => (await shown(page)).width).toBe("1024px");
  const value = luminance((await shown(page)).background);
  expect(value > 0.5 ? "light" : value < 0.1 ? "dark" : "neither").toBe(scheme);
  expect(failed).toEqual([]);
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

  test("a guide's page loads its listener and its stylesheet, and links to the examples", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const failed = failures(page);
    await open(page, "/gallery/docs/guides/connect-a-server.html");
    await expectLoaded(page, failed, "light");
    await expectNoPolicyBreak(page);
    await page.getByRole("link", { name: "Examples", exact: true }).click();
    await expect(page).toHaveURL(/\/gallery\/index\.html$/);
  });

  test("Dark chosen on the entry page holds on a documentation page", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await choose(page, "Dark");
    const failed = failures(page);
    await page
      .getByRole("link", { name: "Documentation", exact: true })
      .click();
    await expect(page).toHaveURL(/\/gallery\/docs\/index\.html$/);
    await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
    await expectLoaded(page, failed, "dark");
  });
});

// @spec("SITEDOC-04")
test.describe("SITEDOC-04: a documentation page holds no serious or critical axe violation", () => {
  for (const path of [
    "index.html",
    "api/sveltedt.html",
    "guides/connect-a-server.html",
  ])
    for (const [scheme, browser, chosen] of [
      ["light", "light", undefined],
      ["dark", "dark", undefined],
      ["dark", "light", "Dark"],
      ["light", "dark", "Light"],
    ] as const)
      test(`${path}, ${scheme}${chosen ? " chosen in the gallery" : ""}`, async ({
        page,
      }, testInfo) => {
        await page.emulateMedia({ colorScheme: browser });
        if (chosen) await choose(page, chosen);
        const failed = failures(page);
        await open(page, `/gallery/docs/${path}`);
        await expectLoaded(page, failed, scheme);
        await axeClean(page, testInfo, undefined, "main");
        await expectNoPolicyBreak(page);
      });
});

// PRD section 4.3 (release criterion 4): every documentation page the build holds, in the browser's light and dark
// scheme, has no serious or critical axe violation and raises no policy violation. The rows above add the scheme
// chosen in the gallery on three of them.
const DOCS = join(import.meta.dirname, "..", "dist", "gallery", "docs");
const docPages = readdirSync(DOCS, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".html"))
  .sort();
if (!docPages.includes("index.html"))
  throw new Error(`could not check: no index.html in ${DOCS}`);
test.describe("PRD section 4.3: every documentation page holds no serious or critical axe violation", () => {
  for (const path of docPages)
    for (const scheme of ["light", "dark"] as const)
      test(`${path}, ${scheme}`, async ({ page }, testInfo) => {
        await page.emulateMedia({ colorScheme: scheme });
        const failed = failures(page);
        await open(page, `/gallery/docs/${path}`);
        await expectLoaded(page, failed, scheme);
        await axeClean(page, testInfo, undefined, "main");
        await expectNoPolicyBreak(page);
      });
});
