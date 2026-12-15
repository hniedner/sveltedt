// The strict policy's statements in a real browser, against the site's build folder (site/dist) as its server sends
// it, in each engine of playwright.config.ts.
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, test, type Page } from "./fixture.ts";
import { listOf, open } from "./csp.ts";
import { settled } from "./reads.ts";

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
      // The new page lists the release's features and holds no table (section 10)
      else if (file === "new.html")
        await expect(
          page.getByRole("heading", { level: 1, name: "New in this release" }),
        ).toBeVisible();
      // The gallery's index holds no table either: its navigation (section 14)
      else if (file === "gallery/index.html")
        await expect(
          page.getByRole("navigation", { name: "Examples" }),
        ).toBeVisible();
      // The local source's memory page holds no table either: its heading (spec/local.md section 9)
      else if (file === "budget-memory.html")
        await expect(
          page.getByRole("heading", { level: 1, name: "Local source memory" }),
        ).toBeVisible();
      // A documentation page holds no table either: the level-1 heading its title names (section 15)
      else if (file.startsWith("gallery/docs/"))
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: (await page.title()).replace(/: SvelteDT documentation$/, ""),
            exact: true,
          }),
        ).toBeVisible();
      // Any other page shows a table's region, an alert or (the pager page) a pager's nav
      else
        await expect(
          page
            .getByRole("region")
            .or(page.getByRole("alert"))
            .or(page.getByRole("navigation"))
            .first(),
        ).toBeVisible();
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
    });
  }
});

// @spec("POL-05")
test.describe("POL-05", () => {
  // Each row: the page, what it shows once loaded (its POL-04 row), the step's button and what the page then shows
  const STEPS: {
    path: string;
    loaded: (page: Page) => Promise<void>;
    step: string;
    shown: (page: Page) => Promise<void>;
  }[] = [
    {
      path: "/",
      loaded: (page) =>
        expect(
          page.getByRole("table").locator("tbody").getByRole("row"),
        ).toHaveCount(25),
      step: "Order",
      shown: async (page) => {
        await expect(
          page.getByRole("columnheader", { name: "Order" }),
        ).toHaveAttribute("aria-sort", "ascending");
        await expect(
          page.locator("tbody tr").first().getByRole("cell").first(),
        ).toHaveText("Order 01");
      },
    },
    {
      path: "/filter-dialog.html",
      loaded: (page) => expect(page.getByRole("region").first()).toBeVisible(),
      step: "Filter Name",
      // The field is drawn only while the dialog is open, so the read follows what opening drew
      shown: (page) =>
        expect(
          page
            .getByRole("dialog", { name: "Name filter", exact: true })
            .getByLabel("Filter Name text"),
        ).toBeVisible(),
    },
  ];
  for (const { path, loaded, step, shown } of STEPS)
    test(`${path}: no violation after a click on "${step}"`, async ({
      page,
    }) => {
      await open(page, path);
      await loaded(page);
      await page.getByRole("button", { name: step, exact: true }).click();
      await shown(page);
      await settled(page);
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
    });
});
