// The strict policy's statements in a real browser, against the site's build folder (site/dist) as its server sends
// it, in each engine of playwright.config.ts.
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, test } from "@playwright/test";
import { expectNoPolicyBreak, listOf, open, STEPS } from "./csp.ts";

const DIST = join(import.meta.dirname, "..", "dist");

// Every .html file of the build folder, as its path in the folder
const pages = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
  .map((entry) =>
    relative(DIST, join(entry.parentPath, entry.name)).split(sep).join("/"),
  )
  .sort();
// Without the list page the build is not the site: could not check (an error outside the tests)
if (!pages.includes("index.html"))
  throw new Error(`could not check: no index.html in ${DIST}`);

// @spec("POL-02")
test("POL-02: the canary page's list holds a violation once the page has loaded", async ({
  page,
}) => {
  await open(page, "/canary.html");
  // goto resolves once the page has loaded; the event is queued as a task, so the read is retried (a listener that
  // starts late never gets it, whatever the wait). The entry must be the canary's own: a style-src... directive (an
  // inline style attribute raises style-src-attr), not any other violation the page might raise
  await expect
    .poll(async () =>
      ((await listOf(page)) as { directive?: string }[] | undefined)?.some(
        (v) => v.directive?.startsWith("style-src"),
      ),
    )
    .toBe(true);
});

// @spec("POL-04")
test.describe("POL-04", () => {
  for (const file of pages.filter((p) => p !== "canary.html")) {
    test(`${file} raises no violation once loaded and what it shows rendered`, async ({
      page,
    }) => {
      await open(page, file === "index.html" ? "/" : `/${file}`);
      if (file === "index.html")
        await expect(
          page.getByRole("table").locator("tbody").getByRole("row"),
        ).toHaveCount(25);
      // The new page lists the release's features and holds no table
      else if (file === "new.html")
        await expect(
          page.getByRole("heading", { level: 1, name: "New in this release" }),
        ).toBeVisible();
      // The gallery's index holds no table either: its navigation
      else if (file === "gallery/index.html")
        await expect(
          page.getByRole("navigation", { name: "Examples" }),
        ).toBeVisible();
      // The local source's memory page holds no table either: its heading
      else if (file === "budget-memory.html")
        await expect(
          page.getByRole("heading", { level: 1, name: "Local source memory" }),
        ).toBeVisible();
      // The empty page a script mounts a table into (framed.spec.ts): its title
      else if (file === "frame.html") await expect(page).toHaveTitle("Table");
      // The pager pages hold a pager and no table: its navigation
      else if (file === "pager.html" || file === "pager-plain.html")
        await expect(page.getByRole("navigation")).toBeVisible();
      // A documentation page holds no table either: the level-1 heading its title names
      else if (file.startsWith("gallery/docs/")) {
        // The title is the served file's own: it builds the heading's name, it is not the state asserted
        const title = await page.title();
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: title.replace(/: SvelteDT documentation$/, ""),
            exact: true,
          }),
        ).toBeVisible();
      }
      // Any other page shows a table's region or an alert
      else
        await expect(
          page.getByRole("region").or(page.getByRole("alert")).first(),
        ).toBeVisible();
      await expectNoPolicyBreak(page);
    });
  }
});

// @spec("POL-05")
test.describe("POL-05", () => {
  for (const { path, loaded, step, shown } of STEPS)
    test(`${path}: no violation after a click on "${step}"`, async ({
      page,
    }) => {
      await open(page, path);
      await loaded(page);
      await page.getByRole("button", { name: step, exact: true }).click();
      await shown(page);
      await expectNoPolicyBreak(page);
    });
});
