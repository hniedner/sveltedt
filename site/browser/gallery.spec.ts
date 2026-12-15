// The gallery's staff page and index against the site's own server (spec/site.md, section 14, GAL-02 to GAL-06, and
// GAL-20 for the staff page's name; GAL-27, the way back, on every example page), in each engine of
// playwright.config.ts. The source files are read from disk by the test, never through the page's code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./fixture.ts";
import { open } from "./csp.ts";
import { expectNoPolicyBreak } from "./gallery-look.ts";
import { axeClean, tabKey } from "./reads.ts";

const STAFF = "/gallery/staff.html";
const SITE = join(import.meta.dirname, "..");
const TABS = ["Component", "Server handler", "Request", "Response"] as const;
// Each example page of the gallery
const PAGES = ["staff", "plain", "tailwind", "shadcn", "daisyui", "bootstrap"];

const table = (page: Page) => page.getByRole("table", { name: "Staff" });
const firstCells = (page: Page) =>
  table(page).locator("tbody tr").locator("td:first-child");
const pager = (page: Page) =>
  page.getByRole("navigation", { name: "Staff pages" });
const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const panel = (page: Page, name: string) =>
  page.getByRole("tabpanel", { name, exact: true });

// @spec("GAL-20")
test("GAL-20: the staff page is named after its stack", async ({ page }) => {
  await open(page, STAFF);
  await expect(page).toHaveTitle("SvelteDT stylesheet: SvelteDT examples");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "SvelteDT stylesheet",
  );
});

// @spec("GAL-02")
test("GAL-02: the staff page shows the first 10 of 50,000 rows by name, with no request outside /gallery/", async ({
  page,
}) => {
  const paths: string[] = [];
  page.on("request", (request) => {
    paths.push(new URL(request.url()).pathname);
  });
  await open(page, STAFF);
  await expect(table(page).locator("thead th")).toHaveText([
    /Name/,
    /Position/,
    /Office/,
    /Age/,
    /Start date/,
    /Salary/,
  ]);
  await expect(firstCells(page)).toHaveText(Array(10).fill("Aiko Ashford"));
  await expect(table(page).locator("tbody tr").first()).toContainText(
    "$109,500",
  );
  await expect(pager(page)).toContainText("Showing 1 to 10 of 50,000 rows");
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.filter((path) => !path.startsWith("/gallery/"))).toEqual([]);
});

// @spec("GAL-03")
test.describe("GAL-03: the source tabs hold exactly the text of their files", () => {
  for (const [name, file] of [
    ["Component", join(SITE, "gallery", "StaffExample.svelte")],
    ["Server handler", join(SITE, "src", "people.ts")],
  ] as const)
    test(name, async ({ page }) => {
      const text = readFileSync(file, "utf8");
      await open(page, STAFF);
      await expect(tab(page, name)).toBeVisible();
      await tab(page, name).click();
      // textContent, not toHaveText's whitespace-normalised text: the claim is exact
      await expect
        .poll(() =>
          panel(page, name)
            .locator("pre")
            .evaluate((node) => node.textContent)
            .catch(() => null),
        )
        .toBe(text);
    });
});

// @spec("GAL-04")
test("GAL-04: the Request and Response tabs show the last exchange", async ({
  page,
}) => {
  await open(page, STAFF);
  await expect(firstCells(page)).toHaveText(Array(10).fill("Aiko Ashford"));
  await table(page)
    .getByRole("button", { name: /^Salary/ })
    .click();
  await expect(
    table(page).getByRole("columnheader", { name: /Salary/ }),
  ).toHaveAttribute("aria-sort", "ascending");
  // Each tab's text once its retrying check has passed: the request as one JSON object (a body there would not
  // parse), the response's status line, then its body
  const textOf = async (name: string, until: string) => {
    await tab(page, name).click();
    const shown = panel(page, name).locator("pre");
    await expect(shown).toContainText(until);
    return (await shown.textContent()) ?? "";
  };
  const request = JSON.parse(
    await textOf("Request", '"order[0][dir]": "asc"'),
  ) as Record<string, string>;
  expect(request).toMatchObject({
    "order[0][column]": "5",
    "order[0][dir]": "asc",
  });
  const [status, ...rest] = (
    await textOf("Response", `"draw": ${request["draw"] ?? "?"}`)
  ).split("\n");
  expect(status).toBe("Status 200");
  const body = JSON.parse(rest.join("\n")) as { data: { salary: number }[] };
  // A retrying read: aria-sort and the panel can update before the table has drawn the sorted rows
  await expect(
    table(page).locator("tbody tr").first().locator("td:nth-child(6)"),
  ).toHaveText(`$${String(body.data[0]?.salary.toLocaleString("en"))}`);
});

// @spec("GAL-05")
test("GAL-05: the source tabs follow the tabs pattern", async ({
  page,
  browserName,
}) => {
  await open(page, STAFF);
  await expect(firstCells(page)).toHaveText(Array(10).fill("Aiko Ashford"));
  const only = async (selected: (typeof TABS)[number]) => {
    for (const name of TABS) {
      await expect(tab(page, name)).toHaveAttribute(
        "aria-selected",
        String(name === selected),
      );
      await expect(tab(page, name)).toHaveAttribute(
        "tabindex",
        name === selected ? "0" : "-1",
      );
    }
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    await expect(panel(page, selected)).toBeVisible();
  };
  // The last focusable element before the tab list is the pager's last button; Tab leaves it for the first tab stop
  await pager(page).getByRole("button").last().focus();
  await page.keyboard.press("Tab");
  await expect(tab(page, "Component")).toBeFocused();
  await only("Component");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Server handler")).toBeFocused();
  await only("Server handler");
  await page.keyboard.press("End");
  await expect(tab(page, "Response")).toBeFocused();
  await only("Response");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Component")).toBeFocused();
  await only("Component");
  await page.keyboard.press("ArrowLeft");
  await expect(tab(page, "Response")).toBeFocused();
  await only("Response");
  await page.keyboard.press("Home");
  await expect(tab(page, "Component")).toBeFocused();
  await only("Component");
  await page.keyboard.press("Tab");
  await expect(panel(page, "Component")).toBeFocused();
  // WebKit on macOS reaches a button by Alt+Tab only (reads.ts)
  await page.keyboard.press(tabKey(browserName));
  await expect(
    panel(page, "Component").getByRole("button", { name: "Copy", exact: true }),
  ).toBeFocused();
  for (const name of TABS) {
    await expect(tab(page, name), `${name}: aria-controls`).toHaveAttribute(
      "aria-controls",
      /./,
    );
    await expect(tab(page, name), `${name}: id`).toHaveAttribute("id", /./);
    const controls = await tab(page, name).getAttribute("aria-controls");
    const id = await tab(page, name).getAttribute("id");
    await expect(page.locator(`[id="${controls}"]`)).toHaveAttribute(
      "aria-labelledby",
      id ?? "",
    );
    await expect(page.locator(`[id="${controls}"]`)).toHaveAttribute(
      "role",
      "tabpanel",
    );
  }
});

// @spec("GAL-06")
test("GAL-06: the gallery's index lists the SvelteDT stylesheet and raises no axe violation", async ({
  page,
}, testInfo) => {
  await open(page, "/gallery/index.html");
  await expect(
    page
      .getByRole("navigation", { name: "Examples" })
      .getByRole("link", { name: /SvelteDT stylesheet/ }),
  ).toHaveAttribute("href", "staff.html");
  await axeClean(page, testInfo, undefined, "main");
});

// The staff page's states in the order the statement walks them, each reached from the one before: one row per state,
// so a row runs one axe pass (#975: each pass took about 4.5 s on the macOS WebKit runner, where the walk of all seven
// in one row reached the 30 s limit)
const STATES: readonly (readonly [string, (page: Page) => Promise<void>])[] = [
  [
    "opened",
    async (page) => {
      await expect(firstCells(page)).toHaveText(Array(10).fill("Aiko Ashford"));
    },
  ],
  [
    "sorted by name, descending",
    async (page) => {
      await table(page).getByRole("button", { name: /^Name/ }).click();
      await expect(
        table(page).getByRole("columnheader", { name: /Name/ }),
      ).toHaveAttribute("aria-sort", "descending");
      // Settled: a page of rows is drawn (loading leaves the body empty, where a negated text check passes at once),
      // and they are the descending ones, not the first page by name
      await expect(table(page).locator("tbody tr")).toHaveCount(10);
      await expect(firstCells(page).first()).not.toHaveText("Aiko Ashford");
    },
  ],
  [
    "searched for Tokyo",
    async (page) => {
      await page
        .getByRole("searchbox", { name: "Search", exact: true })
        .fill("Tokyo");
      await expect(
        table(page).locator("tbody tr").filter({ hasNotText: "Tokyo" }),
      ).toHaveCount(0);
      // Settled: a full page of found rows, counted out of fewer than all 50,000
      await expect(table(page).locator("tbody tr")).toHaveCount(10);
      await expect(pager(page)).not.toContainText("of 50,000 rows");
    },
  ],
  [
    "on the next page",
    async (page) => {
      await pager(page).getByRole("button", { name: "Next page" }).click();
      await expect(pager(page)).toContainText("Showing 11 to 20 of");
    },
  ],
  ...TABS.map(
    (name) =>
      [
        `with the ${name} tab`,
        async (page: Page) => {
          await tab(page, name).click();
          await expect(tab(page, name)).toHaveAttribute(
            "aria-selected",
            "true",
          );
        },
      ] as const,
  ),
];

// @spec("GAL-06")
for (const [index, [state]] of STATES.entries())
  test(`GAL-06: the staff page raises no axe violation, ${state}`, async ({
    page,
  }, testInfo) => {
    await open(page, STAFF);
    for (const [, reach] of STATES.slice(0, index + 1)) await reach(page);
    await axeClean(page, testInfo);
    // Nor did reaching it break the strict policy (POL-04 checks the page as loaded only)
    await expectNoPolicyBreak(page);
  });

// @spec("GAL-27")
test("GAL-27: each example page shows the way back before its heading", async ({
  page,
  browserName,
}) => {
  for (const name of PAGES) {
    await open(page, `/gallery/${name}.html`);
    const back = page.getByRole("main").getByRole("link").first();
    await expect(back, name).toHaveAccessibleName("All examples");
    await expect(back, name).toHaveAttribute("href", "index.html");
    await expect(back, name).toHaveText("← All examples");
    // The page's first focusable element (WebKit: Alt+Tab reaches a link)
    await page.keyboard.press(tabKey(browserName));
    await expect(back, name).toBeFocused();
    const link = await back.boundingBox();
    const heading = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(
      (link?.y ?? Infinity) + (link?.height ?? 0),
      `${name}: the link above the heading`,
    ).toBeLessThanOrEqual(heading?.y ?? -Infinity);
    await expect
      .poll(
        async () =>
          Number(await back.evaluate((a) => getComputedStyle(a).fontWeight)),
        `${name}: bold`,
      )
      .toBeGreaterThanOrEqual(600);
  }
});
