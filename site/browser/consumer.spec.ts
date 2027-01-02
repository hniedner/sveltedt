// The consumer project's statements (each block names its ids) in a real browser, with the servers' answers and the
// build read without a browser, in each engine of playwright.config.ts, from one copy that the packed package is
// installed into (scripts/consumer.sh):
// the Tailwind 4 app's production server on 4174 and its development server on 4175, which runs the copy without the
// import of the package's stylesheet (CON-10's second row); the plain app's production server on 4176 and its
// development server on 4177, likewise without its layout's import (CON-29's second row); on 4178 the control, the
// plain app built without its style-src-attr allowance, with the planted routes /second (CON-30) and /canary (CON-07's
// canary); and on 4179 the Bootstrap app's production server.
import {
  chromium,
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Response,
  type Route,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import type { DefaultTreeAdapterTypes as Tree } from "parse5";
import { faultTexts } from "./fault-texts.ts";
import { TRUSTED_DIRECTIVES, trusted } from "./csp.ts";
import { CANCEL_GOES, cancelGoes, open } from "./slow-page.ts";
import { readOnce } from "./exempt.ts";
import { axeClean, openBy, settled } from "./reads.ts";
import { cellPadding, expectTheme10 } from "./theme-table.ts";

const PROD = "http://127.0.0.1:4174";
const DEV = "http://127.0.0.1:4175";
const PLAIN = "http://127.0.0.1:4176";
const PLAIN_DEV = "http://127.0.0.1:4177";
const CONTROL = "http://127.0.0.1:4178";
const BOOTSTRAP = "http://127.0.0.1:4179";
// The HTTP status of an answer on its way: a value that does not change, so a row asserts it with `.resolves`
const status = async (answer: Promise<{ status(): number }>) =>
  (await answer).status();
// The document's HTML on a page whose app scripts a route holds: no script of the app has run, so it is the server's
// HTML as sent and stays so while held; a row reads it once (readOnce), with no settled() and no poll
const heldHtml = (page: Page) => page.content();
// SvelteKit's route announcer is rendered by the client only: its element is the sign that the page is hydrated
const hydrated = (page: Page) =>
  expect(page.locator("#svelte-announcer")).toBeAttached({ timeout: 20_000 });

// The list page at `base`, once hydrated, still holds the table the parser built from the server's HTML: the first
// table was seen while the document was still loading (so the server sent it, not a client render) and is the one
async function expectInPlace(page: Page, base: string): Promise<void> {
  // The first table the parser inserts, held before any script of the page runs, with the document's state then
  await page.addInitScript(() => {
    const seen = window as unknown as { __first?: Element; __state?: string };
    const watch = new MutationObserver(() => {
      seen.__first ??= document.querySelector("table") ?? undefined;
      if (seen.__first) {
        seen.__state = document.readyState;
        watch.disconnect();
      }
    });
    watch.observe(document, { childList: true, subtree: true });
  });
  await page.goto(`${base}/`);
  await hydrated(page);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { __first: first, __state: state } = window as unknown as {
          __first?: Element;
          __state?: string;
        };
        return (
          state === "loading" &&
          first !== undefined &&
          first === document.querySelector("table")
        );
      }),
    )
    .toBe(true);
}

// @spec("CON-06")
test("CON-06: the production list page hydrates in place: its table is the one the parser built", async ({
  page,
}) => {
  await expectInPlace(page, PROD);
});

// @spec("CON-28")
test("CON-28: the plain app's production list page hydrates in place: its table is the one the parser built", async ({
  page,
}) => {
  await expectInPlace(page, PLAIN);
});

// The hydration warnings the page's scripts wrote to the console, from the start until the page is hydrated. The list
// is complete when it returns: its barrier is a round trip after hydrated, so a row reads it once (readOnce), with no
// settled() and no poll
async function warnings(page: Page, path: string): Promise<string[]> {
  const written: string[] = [];
  page.on("console", (message) => written.push(message.text()));
  await page.goto(`${DEV}${path}`);
  await hydrated(page);
  await page.evaluate(() => 0); // a round trip: messages sent before it have arrived
  return written.filter((text) => text.includes("[svelte] hydration_"));
}

// @spec("CON-08")
test.describe("CON-08", () => {
  test("the real list page raises no hydration warning", async ({ page }) => {
    await expect(readOnce(() => warnings(page, "/"))).resolves.toEqual([]);
  });
  test("a planted img whose src differs between server and browser raises hydration_attribute_changed", async ({
    page,
  }) => {
    const found = await warnings(page, "/mismatch");
    expect(
      found.some((text) => text.includes("hydration_attribute_changed")),
    ).toBe(true);
  });
});

// @spec("CON-15")
test("CON-15: the production connection page shows the rows and pager the packed ./connection helper maps, and loads page 2", async ({
  page,
}) => {
  await page.goto(`${PROD}/connection`);
  await hydrated(page);
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  await expect(rows).toHaveText([
    "Order 07",
    "Order 03",
    "Order 15",
    "Order 01",
    "Order 20",
  ]);
  await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(rows).toHaveText([
    "Order 11",
    "Order 05",
    "Order 18",
    "Order 09",
    "Order 13",
  ]);
  await expect(pager).toContainText("Showing 6 to 10 of 20 rows");
});

// The first page of the search "order 1": the 10 names that contain it, in the fixed list's order
const SEARCHED = ["Order 15", "Order 11", "Order 18", "Order 13", "Order 17"];

// @spec("CON-19")
test("CON-19: the production connection page's search and text filter reach its route, which answers with the matching rows", async ({
  page,
}) => {
  await page.goto(`${PROD}/connection`);
  await hydrated(page);
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  await expect(
    rows,
    "could not check: the first page did not arrive",
  ).toHaveCount(5);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("order 1");
  await search.press("Enter");
  await expect(rows).toHaveText(SEARCHED);
  await expect(pager).toContainText(
    "Showing 1 to 5 of 10 rows (filtered from 20 total rows)",
  );
  await page.getByRole("button", { name: "Filter Order", exact: true }).click();
  const filter = page.getByLabel("Filter Order text");
  await filter.fill("0");
  await filter.press("Enter");
  await expect(rows).toHaveText(["Order 10"]);
  await expect(pager).toContainText(
    "Showing 1 to 1 of 1 row (filtered from 20 total rows)",
  );
  await page.getByRole("button", { name: /^Clear filter Order/ }).click();
  await expect(rows).toHaveText(SEARCHED);
  await expect(pager).toContainText(
    "Showing 1 to 5 of 10 rows (filtered from 20 total rows)",
  );
});

// @spec("CON-19")
test.describe("CON-19, the route refuses a request it cannot answer", () => {
  for (const query of [
    "draw=1&start=0&length=0",
    "draw=1&start=0&length=101",
    "draw=1&start=-1&length=5",
    "draw=&start=0&length=5",
    "draw=1&start=1e1&length=5",
    `draw=1&start=0&length=5&search[value]=${"a".repeat(256)}`,
    `draw=1&start=0&length=5&columns[1][search][value]=${"a".repeat(256)}`,
  ])
    test(`${query}: HTTP 400`, async ({ request }) => {
      const answer = await request.get(`${PROD}/connection/orders?${query}`);
      expect(answer.status()).toBe(400);
    });
  test("draw=1&start=0&length=100: HTTP 200, the 20 rows", async ({
    request,
  }) => {
    const answer = await request.get(
      `${PROD}/connection/orders?draw=1&start=0&length=100`,
    );
    expect(answer.status()).toBe(200);
    await expect(answer.json()).resolves.toHaveProperty("data.length", 20);
  });
});

// @spec("CON-19")
test("CON-19: a refused request shows the failed state, and Try again loads the page", async ({
  page,
}) => {
  await page.route("**/connection/orders?*", (route) =>
    route.fulfill({ status: 400, body: "Invalid paging." }),
  );
  await page.goto(`${PROD}/connection`);
  await hydrated(page);
  await expect(page.getByText("The data could not be loaded.")).toBeVisible();
  await expect(page.getByText("Invalid paging.")).toHaveCount(0);
  await page.unroute("**/connection/orders?*");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page
      .getByRole("table", { name: "Orders" })
      .locator("tbody")
      .getByRole("row"),
  ).toHaveCount(5);
});

// "Order 01" to "Order 20" counted up from `from`, or down when `to` is below it
const numbered = (from: number, to: number): string[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => {
    const n = from + (to < from ? -i : i);
    return `Order ${String(n).padStart(2, "0")}`;
  });

// @spec("CON-18")
test("CON-18: the production list page sorts its rows by the Order header and pages them", async ({
  page,
}) => {
  await page.goto(`${PROD}/`);
  await hydrated(page);
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  const sort = page.getByRole("button", { name: "Order", exact: true });
  // PageSize, in the table's actions snippet above the table; the pager holds no select (PRD-B9)
  const size = page.getByRole("combobox", { name: "rows per page" });
  // The fixed list's order (CON-02, LIST-02): neither ascending nor descending
  await expect(rows).toHaveText(
    "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08"
      .split(" ")
      .map((n) => `Order ${n}`),
  );
  await expect(pager).toContainText("Showing 1 to 20 of 20 rows");
  await expect(pager.getByRole("combobox")).toHaveCount(0);
  // At the start of the line above the table: its label above the region, from the region's start
  await expect
    .poll(async () => {
      const [label, region] = await Promise.all([
        size.locator("..").boundingBox(),
        page.getByRole("region", { name: "Orders" }).boundingBox(),
      ]);
      if (!label || !region) return "could not check: a box is missing";
      return {
        start: Math.abs(label.x - region.x) <= 1,
        above: label.y + label.height <= region.y + 1,
      };
    })
    .toEqual({ start: true, above: true });
  await sort.click();
  await expect(rows).toHaveText(numbered(1, 20));
  await sort.click();
  await expect(rows).toHaveText(numbered(20, 1));
  await size.selectOption("10");
  await expect(rows).toHaveText(numbered(20, 11));
  await expect(pager).toContainText("Showing 1 to 10 of 20 rows");
  await pager.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(rows).toHaveText(numbered(10, 1));
  await expect(pager).toContainText("Showing 11 to 20 of 20 rows");
  // A larger size on page 2: the page that holds the first row shown, here the first
  await size.selectOption("25");
  await expect(rows).toHaveText(numbered(20, 1));
  await expect(pager).toContainText("Showing 1 to 20 of 20 rows");
});

// Tailwind's Preflight is live on the page: an element no stylesheet of the package styles gets its `border: 0 solid`
const preflight = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("p"));
    const style = getComputedStyle(probe);
    const found = `${style.borderTopStyle} ${style.borderTopWidth}`;
    probe.remove();
    return found;
  });

// The list page at `base`, hydrated
async function openList(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/`);
  await hydrated(page);
}
// The caption's bounding box, as A11Y-13 measures it, and whether a side of it is larger than 1 px
const captionBox = (page: Page): Promise<number[]> =>
  page.locator("caption").evaluate((caption) => {
    const box = caption.getBoundingClientRect();
    return [box.width, box.height];
  });
// Whether the caption is visually hidden: a box of at most 1 by 1 CSS px (A11Y-13, THEME-10), as the statements say,
// and not none: a `display: none` caption has a 0 by 0 box and has left the accessibility tree
const captionHidden = async (page: Page) =>
  (await captionBox(page)).every((side) => side > 0 && side <= 1);
const captionShown = async (page: Page) =>
  (await captionBox(page)).some((side) => side > 1);

// @spec("CON-10")
test.describe("CON-10", () => {
  test("the Tailwind 4 app's one import of the package stylesheet hides the caption", async ({
    page,
  }) => {
    await openList(page, PROD);
    await expect.poll(() => captionHidden(page)).toBe(true);
  });
  test("a copy without that import shows the caption larger than 1 by 1 px", async ({
    page,
  }) => {
    await openList(page, DEV);
    // Tailwind still runs there: only the package's import is gone
    await expect.poll(() => preflight(page)).toBe("solid 0px");
    await expect.poll(() => captionShown(page)).toBe(true);
  });
});

// @spec("CON-12")
test.describe("CON-12", () => {
  for (const rows of [2, 0])
    test(`THEME-10's literal table holds in the Tailwind 4 app with Preflight, ${rows} rows`, async ({
      page,
    }) => {
      await page.goto(`${PROD}/theme?rows=${rows}`);
      await hydrated(page);
      await expect.poll(() => preflight(page)).toBe("solid 0px");
      await expectTheme10(page, rows);
    });
});

// @spec("CON-13")
test("CON-13: a [&_td]:p-2 utility on a wrapper sets every body cell's padding to 8px, with no !important", async ({
  page,
}) => {
  await page.goto(`${PROD}/theme?rows=2&wrap`);
  await hydrated(page);
  await expect
    .poll(() =>
      page
        .getByRole("table", { name: "Orders" })
        .locator("td")
        .evaluateAll((cells) =>
          cells.map((cell) => {
            const style = getComputedStyle(cell);
            return ["top", "right", "bottom", "left"].map((side) =>
              style.getPropertyValue(`padding-${side}`),
            );
          }),
        ),
    )
    .toEqual(Array(4).fill(["8px", "8px", "8px", "8px"]));
  // The utility's rules in the app's built CSS that set a padding (Tailwind nests the `td` rule inside the class's)
  const utility = () =>
    page.evaluate(() => {
      const found: string[] = [];
      const walk = (rules: CSSRuleList): void => {
        for (const rule of rules)
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText.includes("_td") &&
            rule.cssText.includes("padding")
          )
            found.push(rule.cssText);
          else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return found;
    });
  await expect
    .poll(async () => {
      const found = await utility();
      return {
        found: found.length > 0,
        important: found.filter((text) => /!\s*important/.test(text)),
      };
    })
    .toEqual({ found: true, important: [] });
});

// @spec("CON-58")
test("CON-58: on the Tailwind 4 host an unlayered th rule beats the package and the plugin, the plugin's prose rules beat the package, and not-prose restores it", async ({
  page,
}) => {
  await page.goto(`${PROD}/prose`);
  await hydrated(page);
  // The header cell's alignment and weight and the first body cell's start padding, of the table in the named region
  const read = (name: string) =>
    page.getByRole("region", { name }).evaluate((region) => {
      const th = getComputedStyle(region.querySelector("th") as Element);
      const td = getComputedStyle(region.querySelector("td") as Element);
      return {
        thAlign: th.textAlign,
        thWeight: th.fontWeight,
        tdPaddingLeft: td.paddingLeft,
      };
    });
  // The name of the cascade layer that holds the plugin's `.prose` rules, found in the page's style sheets
  const proseLayer = () =>
    page.evaluate(() => {
      const names: string[] = [];
      const holdsProse = (rules: CSSRuleList): boolean =>
        [...rules].some(
          (rule) =>
            (rule instanceof CSSStyleRule &&
              rule.selectorText.startsWith(".prose")) ||
            ("cssRules" in rule &&
              holdsProse((rule as CSSGroupingRule).cssRules)),
        );
      const walk = (rules: CSSRuleList): void => {
        for (const rule of rules) {
          if (rule instanceof CSSLayerBlockRule && holdsProse(rule.cssRules))
            names.push(rule.name);
          if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return names;
    });
  await expect
    .poll(async () => ({
      layers: [...new Set(await proseLayer())],
      plain: await read("Plain table"),
      prose: await read("Prose table"),
      kept: await read("Kept table"),
    }))
    .toEqual({
      layers: ["utilities"],
      plain: { thAlign: "left", thWeight: "700", tdPaddingLeft: "10px" },
      prose: { thAlign: "left", thWeight: "600", tdPaddingLeft: "0px" },
      kept: { thAlign: "left", thWeight: "700", tdPaddingLeft: "10px" },
    });
});

// The region's box and the class of its table's status line (the parent of the element with role status beside the
// region), on the page as it is
const statusLayout = (page: Page) =>
  page.getByRole("region", { name: "Orders" }).evaluate((region) => {
    const box = region.getBoundingClientRect();
    const line = region.parentElement?.querySelector(
      ':scope > div > [role="status"]',
    )?.parentElement;
    return {
      box: [box.x, box.y, box.width, box.height],
      lineClass: line?.className ?? null,
    };
  });

// @spec("CON-17")
test.describe("CON-17", () => {
  for (const path of ["/status", "/status?busy"])
    test(`${path}: hydration keeps the server render's status line and moves nothing`, async ({
      page,
    }) => {
      // The page's entry scripts are held, so the server's HTML is read with no script of the app run on it
      const held: Route[] = [];
      let hold = true;
      await page.route("**/_app/immutable/entry/**", (route) =>
        hold ? held.push(route) : route.continue(),
      );
      await page.goto(`${PROD}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="stylesheet"]',
          ),
        ].every((link) => link.sheet !== null),
      );
      await expect.poll(() => held.length).toBeGreaterThan(0);
      await expect(page.locator("#svelte-announcer")).toHaveCount(0);
      const before = await statusLayout(page);
      expect(before.lineClass).toBe("sdt-status");
      hold = false;
      for (const route of held) await route.continue();
      await hydrated(page);
      // Two frames: the effects that hydration scheduled have run and the page is laid out again
      await settled(page);
      await expect(readOnce(() => statusLayout(page))).resolves.toEqual(before);
    });
});

// @spec("CON-48")
test("CON-48: the production local page shows the server's first page of the packed ./local source, hydrates the same row elements, and answers the pager and the sort header", async ({
  page,
}) => {
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  const first = ["Order 07", "Order 03", "Order 15", "Order 01", "Order 20"];
  // The page's entry scripts are held, so the server's HTML is read with no script of the app run on it
  const held: Route[] = [];
  let hold = true;
  await page.route("**/_app/immutable/entry/**", (route) =>
    hold ? held.push(route) : route.continue(),
  );
  const handles =
    await test.step("the server's HTML holds the first page", async () => {
      await page.goto(`${PROD}/local`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="stylesheet"]',
          ),
        ].every((link) => link.sheet !== null),
      );
      await expect.poll(() => held.length).toBeGreaterThan(0);
      await expect(page.locator("#svelte-announcer")).toHaveCount(0);
      await expect(rows).toHaveText(first);
      await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
      const found = await rows.elementHandles();
      expect(found).toHaveLength(first.length);
      return found;
    });
  await test.step("hydration keeps the same row elements", async () => {
    hold = false;
    for (const route of held) await route.continue();
    await hydrated(page);
    // Two frames: the effects that hydration scheduled have run and the page is laid out again
    await settled(page);
    await expect(rows).toHaveText(first);
    await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
    for (const [i, handle] of handles.entries())
      await expect(
        readOnce(() =>
          rows.nth(i).evaluate((row, held) => row === held, handle),
        ),
        `row ${i} is the element the server's HTML held`,
      ).resolves.toBe(true);
  });
  await test.step("a press of Page 2 shows the second page", async () => {
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(rows).toHaveText([
      "Order 11",
      "Order 05",
      "Order 18",
      "Order 09",
      "Order 13",
    ]);
    await expect(pager).toContainText("Showing 6 to 10 of 20 rows");
  });
  await test.step("a press of the sort header sorts and goes to the first page", async () => {
    await page.getByRole("button", { name: "Order", exact: true }).click();
    await expect(rows).toHaveText(numbered(1, 5));
    await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
  });
});

test.describe("PRD-D4: the production later page, the local-rows guide's rows that arrive later", () => {
  const ORDERS = `${PROD}/orders.json`;
  const rows = (page: Page) =>
    page
      .getByRole("table", { name: "Orders" })
      .locator("tbody")
      .getByRole("row");
  const pager = (page: Page) =>
    page.getByRole("navigation", { name: "Orders pages" });

  test("while the route is held the table is loading with no pager; its answer shows the first page and the pager", async ({
    page,
  }) => {
    const held: Route[] = [];
    await page.route(ORDERS, (route) => {
      held.push(route);
    });
    await page.goto(`${PROD}/later`);
    await hydrated(page);
    await expect.poll(() => held.length).toBe(1);
    await expect(page.getByRole("table", { name: "Orders" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(page.getByText("Loading data…")).toBeVisible();
    await expect(pager(page)).toHaveCount(0);
    await held[0]?.continue();
    await expect(rows(page)).toHaveText([
      "Order 07",
      "Order 03",
      "Order 15",
      "Order 01",
      "Order 20",
    ]);
    await expect(pager(page)).toContainText("Showing 1 to 5 of 20 rows");
  });

  test("a route that answers HTTP 500: the failed state with no pager, and the page logs the status", async ({
    page,
  }) => {
    // The message of each Error the page logs: Firefox's text of a logged Error does not hold its message
    const logged: Promise<string>[] = [];
    page.on("console", (message) => {
      const [first] = message.args();
      if (message.type() === "error" && first)
        logged.push(
          first.evaluate((value) =>
            value instanceof Error ? value.message : "",
          ),
        );
    });
    await page.route(ORDERS, (route) => route.fulfill({ status: 500 }));
    await page.goto(`${PROD}/later`);
    await hydrated(page);
    await expect(page.getByText("The data could not be loaded.")).toBeVisible();
    await expect(pager(page)).toHaveCount(0);
    await expect
      .poll(async () => (await Promise.all(logged)).filter(Boolean))
      .toEqual(["The route answered 500."]);
  });
});

test.describe("the production pieces page, the local-rows guide's list that comes in pieces", () => {
  const rows = (page: Page) =>
    page
      .getByRole("table", { name: "Orders" })
      .locator("tbody")
      .getByRole("row");
  const pager = (page: Page) =>
    page.getByRole("navigation", { name: "Orders pages" });
  const news = (page: Page) => page.locator('body p[role="status"]');
  const press = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  // The four pieces, each held until the test lets it go; and what the page speaks, from its two places
  async function open(page: Page) {
    const held: Route[] = [];
    await page.route("**/pieces/orders?*", (route) => {
      held.push(route);
    });
    await page.goto(`${PROD}/pieces`);
    await hydrated(page);
    const spoken = await page.evaluateHandle(() => {
      const texts: string[] = [];
      for (const place of document.querySelectorAll(
        'p[role="status"], [aria-live="polite"]:not(#svelte-announcer)',
      ))
        new MutationObserver(() => {
          const text = place.textContent.trim();
          if (text !== "") texts.push(text);
        }).observe(place, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      return texts;
    });
    const piece = async (n: number) => {
      await expect.poll(() => held.length).toBe(n + 1);
      return held[n];
    };
    return {
      held,
      piece,
      next: async (n: number) => (await piece(n)).continue(),
      spoken: () => spoken.evaluate((texts) => texts),
    };
  }

  test("the first rows show at once, later ones join at the end and move nothing, and the end is spoken once", async ({
    page,
  }) => {
    const { next, spoken } = await open(page);
    await expect(page.getByText("Loading data…")).toBeVisible();
    await expect(pager(page)).toHaveCount(0);
    await next(0);
    const first = ["Order 07", "Order 03", "Order 15", "Order 01", "Order 20"];
    await expect(rows(page)).toHaveText(first);
    await expect(page.getByText("5 of 20 orders loaded")).toBeVisible();
    await expect(page.getByRole("table")).not.toHaveAttribute(
      "aria-busy",
      "true",
    );
    // The table's count of the first rows comes after its own pause
    await expect.poll(spoken).toEqual(["Showing 1 to 5 of 5 rows"]);
    await next(1);
    await next(2);
    await expect(page.getByText("15 of 20 orders loaded")).toBeVisible();
    await expect(rows(page)).toHaveText(first);
    await expect(pager(page)).toContainText("Showing 1 to 5 of 15 rows");
    await next(3);
    await expect(news(page)).toHaveText("All 20 orders are loaded.");
    await expect(rows(page)).toHaveText(first);
    await expect(pager(page)).toContainText("Showing 1 to 5 of 20 rows");
    await settled(page);
    await expect
      .poll(spoken)
      .toEqual(["Showing 1 to 5 of 5 rows", "All 20 orders are loaded."]);
  });

  test("under a sort later rows wait until they are asked for or all are there; a search says what it searched", async ({
    page,
  }) => {
    const { next } = await open(page);
    await next(0);
    await press(page, "Order");
    const sorted = ["Order 01", "Order 03", "Order 07", "Order 15", "Order 20"];
    await expect(rows(page)).toHaveText(sorted);
    await next(1);
    await next(2);
    await expect(
      page.getByRole("button", { name: "Show 10 more" }),
    ).toBeVisible();
    await expect(rows(page)).toHaveText(sorted);
    await page.getByRole("searchbox").fill("02");
    await expect(
      page.getByText("No match in the 5 of 20 orders loaded so far."),
    ).toBeVisible();
    await press(page, "Show 10 more");
    await expect(rows(page)).toHaveText(["Order 02"]);
    await page.getByRole("searchbox").fill("");
    await next(3);
    await expect(news(page)).toHaveText("All 20 orders are loaded.");
    await expect(rows(page)).toHaveText(
      [1, 2, 3, 4, 5].map((n) => `Order 0${n}`),
    );
  });

  test("focus on a button that goes with the last piece, without a press, stays in its line", async ({
    page,
  }) => {
    const { next } = await open(page);
    await next(0);
    await press(page, "Order");
    await next(1);
    await next(2);
    const more = page.getByRole("button", { name: "Show 10 more" });
    await more.focus();
    await expect(more).toBeFocused();
    await next(3);
    await expect(more).toHaveCount(0);
    await expect(page.locator('p[tabindex="-1"]')).toBeFocused();
  });

  test("focus on a button that stays is left there when a piece fails", async ({
    page,
  }) => {
    const { next, piece } = await open(page);
    await next(0);
    await press(page, "Order");
    await next(1);
    const more = page.getByRole("button", { name: "Show 5 more" });
    await more.focus();
    await (await piece(2)).fulfill({ status: 500 });
    await expect(
      page.getByRole("button", { name: "Load the rest" }),
    ).toBeVisible();
    await expect(more).toBeFocused();
  });

  test("a first piece that fails is said by the table alone, and Try again starts the list", async ({
    page,
  }) => {
    const { next, piece } = await open(page);
    await (await piece(0)).fulfill({ status: 500 });
    await expect(page.getByRole("alert")).toHaveText(
      "The data could not be loaded.",
    );
    await expect(news(page)).toHaveText("");
    await press(page, "Try again");
    await next(1);
    await expect(rows(page)).toHaveCount(5);
  });

  test("a piece that fails leaves the rows and says so once; the rest is loaded from there, and focus is kept", async ({
    page,
  }) => {
    const { next, piece, held, spoken } = await open(page);
    await next(0);
    await expect.poll(spoken).toEqual(["Showing 1 to 5 of 5 rows"]);
    await (await piece(1)).fulfill({ status: 500 });
    await expect(news(page)).toHaveText(
      "Loading stopped, 5 of 20 orders loaded.",
    );
    await expect(rows(page)).toHaveCount(5);
    await page.getByRole("button", { name: "Load the rest" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('p[tabindex="-1"]')).toBeFocused();
    const rest = await piece(2);
    expect(new URL(rest.request().url()).search).toBe("?from=5");
    for (const n of [2, 3, 4]) await next(n);
    await expect(news(page)).toHaveText("All 20 orders are loaded.");
    await expect(pager(page)).toContainText("Showing 1 to 5 of 20 rows");
    expect(held).toHaveLength(5);
    await expect
      .poll(spoken)
      .toEqual([
        "Showing 1 to 5 of 5 rows",
        "Loading stopped, 5 of 20 orders loaded.",
        "All 20 orders are loaded.",
      ]);
  });
});

// @spec("CON-51")
test("CON-51: the production first-page page shows the server load's first page, hydrates the same row elements without a request, and sends draw=2 on Page 2", async ({
  page,
}) => {
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  const first = ["Order 07", "Order 03", "Order 15", "Order 01", "Order 20"];
  // Every request the page sends to the data route, recorded from before it opens
  const sent: URL[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/connection/orders") sent.push(url);
  });
  // The page's entry scripts are held, so the server's HTML is read with no script of the app run on it
  const held: Route[] = [];
  let hold = true;
  await page.route("**/_app/immutable/entry/**", (route) =>
    hold ? held.push(route) : route.continue(),
  );
  const handles =
    await test.step("the server's HTML holds the first page", async () => {
      await page.goto(`${PROD}/first-page`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="stylesheet"]',
          ),
        ].every((link) => link.sheet !== null),
      );
      await expect.poll(() => held.length).toBeGreaterThan(0);
      await expect(page.locator("#svelte-announcer")).toHaveCount(0);
      await expect(rows).toHaveText(first);
      await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
      expect(sent).toEqual([]);
      // The orders route answers `draw`; the load passes on only the fields the helper reads, so the HTML has none
      await expect(readOnce(() => heldHtml(page))).resolves.not.toMatch(
        /\bdraw\b/,
      );
      const found = await rows.elementHandles();
      expect(found).toHaveLength(first.length);
      return found;
    });
  await test.step("hydration keeps the same row elements and sends nothing", async () => {
    hold = false;
    for (const route of held) await route.continue();
    await hydrated(page);
    // Two frames: the effects that hydration scheduled have run and the page is laid out again
    await settled(page);
    await expect(rows).toHaveText(first);
    await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
    for (const [i, handle] of handles.entries())
      await expect(
        readOnce(() =>
          rows.nth(i).evaluate((row, held) => row === held, handle),
        ),
        `row ${i} is the element the server's HTML held`,
      ).resolves.toBe(true);
    expect(sent).toEqual([]);
  });
  await test.step("a press of Page 2 sends one request with draw=2", async () => {
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(rows).toHaveText([
      "Order 11",
      "Order 05",
      "Order 18",
      "Order 09",
      "Order 13",
    ]);
    await expect(pager).toContainText("Showing 6 to 10 of 20 rows");
    await settled(page);
    expect(sent).toHaveLength(1);
    expect(Object.fromEntries(sent[0]?.searchParams ?? [])).toMatchObject({
      draw: "2",
      start: "5",
      length: "5",
    });
  });
});

// CON-55: the column-state page, each test a new browser context and so a new visitor. `openState` reads the header
// row and the body rows of the server's HTML in a context without JavaScript that carries the visitor's cookies, then
// opens the page and reads the header row once hydrated. (WebKit serves a reload's entry scripts from its cache, so
// CON-51's held scripts cannot show the HTML a second time.) The page is opened as http://localhost, the server's
// ORIGIN, where SvelteKit sets the visitor cookie without `secure`: CI's WebKit sent a secure cookie back with no post
// to http://127.0.0.1, so each got 401
const APP = PROD.replace("127.0.0.1", "localhost");
const STATE = "/column-state/state";
const headerRow = (page: Page) =>
  page.getByRole("table", { name: "Orders" }).getByRole("columnheader");
// Opens the column-state page as the visitor of `page`: its server's HTML in a context without JavaScript, then
// hydrated in `page`. With `header`: both show the columns in that order, and the server's HTML holds 5 rows
async function openState(page: Page, header?: string[]) {
  // The first visit gets its cookie here, so both contexts are the same visitor
  await page.request.get(`${APP}/column-state`);
  const browser = page.context().browser();
  if (browser === null) throw new Error("could not check: no browser");
  const html = await browser.newContext({
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  });
  const plain = await html.newPage();
  await plain.goto(`${APP}/column-state`);
  if (header) {
    await expect(headerRow(plain)).toHaveText(header);
    await expect(
      plain
        .getByRole("table", { name: "Orders" })
        .locator("tbody")
        .getByRole("row"),
    ).toHaveCount(5);
  }
  await html.close();
  await page.goto(`${APP}/column-state`);
  await hydrated(page);
  if (header) await expect(headerRow(page)).toHaveText(header);
}
// The bodies posted to the state route, recorded from when it is called
function posts(page: Page): unknown[] {
  const bodies: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === STATE)
      bodies.push(request.postDataJSON());
  });
  return bodies;
}
// The state route's next answer, once the server has stored the state
const saved = (page: Page) =>
  page.waitForResponse(
    (response) => new URL(response.url()).pathname === STATE,
  );
const chooserButton = (page: Page, name: string) =>
  page
    .getByRole("dialog", { name: "Columns", exact: true })
    .getByRole(name.startsWith("Move") ? "button" : "checkbox", {
      name,
      exact: true,
    });
const separator = (page: Page, label: string) =>
  page.getByRole("separator", { name: `${label} width`, exact: true });

// The server's HTML shows the search field before the page's scripts have come, as on a slow connection
test("a search typed before and while the page hydrates stays whole and finds its rows", async ({
  page,
}) => {
  let release = () => {};
  const scripts = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_app/**/*.js", async (route) => {
    await scripts;
    await route.continue();
  });
  await page.goto(`${PROD}/local`, { waitUntil: "commit" });
  const field = page.getByRole("searchbox", { name: "Search" });
  await field.pressSequentially("Order ");
  release();
  await field.pressSequentially("07", { delay: 100 });
  await hydrated(page);
  await expect(page.locator("tbody .sdt-row")).toHaveText(["Order 07"]);
  await expect(field).toHaveValue("Order 07");
});

// @spec("CON-55")
test.describe("CON-55: the column-state page keeps the visitor's column state on its server", () => {
  // The own-server guide's advice for a change of user on an open page
  test("the bare address loaded afresh for the next visitor shows them their own state, and saves none that waited", async ({
    page,
  }) => {
    await openState(page);
    const width = () =>
      headerRow(page)
        .first()
        .evaluate((cell) => cell.style.width);
    const given = await width();
    const held: Route[] = [];
    await page.route(`**${STATE}`, (route) => held.push(route));
    for (let press = 0; press < 3; press++)
      await separator(page, "Order").press("ArrowRight");
    await expect.poll(() => held.length).toBe(1);
    await expect.poll(width).not.toBe(given);
    // The next visitor: the server gives a new cookie where none is sent
    await page.context().clearCookies();
    await page.evaluate(() => location.replace("/column-state"));
    await expect(headerRow(page)).toHaveText(["Order", "Code"]);
    await hydrated(page);
    await held[0]?.abort().catch(() => {});
    await settled(page);
    await expect(readOnce(() => Promise.resolve(held.length))).resolves.toBe(1);
    await expect.poll(width).toBe(given);
  });

  test("no cache may keep a page of a signed-in user, one without rows of its own included", async ({
    request,
  }) => {
    const signedIn = { headers: { cookie: "example-user=ann" } };
    const kept = await request.get(`${APP}/transport`, signedIn);
    expect(kept.headers()["cache-control"]).toBe("private, no-store");
    const open = await request.get(`${APP}/transport`);
    expect(open.headers()["cache-control"]).toBeUndefined();
  });

  // Chromium keeps even a page with `no-store` for Back while no cookie changes, from the second visit on, when its
  // scripts come from the cache. Playwright turns that keeping off, and its headless shell has none
  for (const [act, restored] of [
    ["left as it was", true],
    ["deleted", false],
  ] as const)
    test(`the page of a signed-in user after Back, the session's cookie ${act}: ${restored ? "it can come back as it was" : "it is loaded afresh"}`, async ({
      browserName,
    }) => {
      // The keeping is Chromium's, and only its jobs have its browser
      if (browserName !== "chromium") return;
      const browser = await chromium.launch({
        channel: "chromium",
        ignoreDefaultArgs: ["--disable-back-forward-cache"],
      });
      try {
        const context = await browser.newContext();
        const page = await context.newPage();
        const visit = async () => {
          await page.goto(`${APP}/first-page`);
          await hydrated(page);
        };
        await context.addCookies([
          { name: "example-user", value: "ann", url: APP, httpOnly: true },
        ]);
        await visit();
        await page.goto(`${APP}/cells`);
        await visit();
        // The mark stays only in a page that comes back as it was
        await page.evaluate(() => {
          document.documentElement.dataset.mark = "kept";
          location.href = "/cells";
        });
        await page.waitForURL("**/cells");
        await hydrated(page);
        if (!restored) await context.clearCookies();
        // Playwright's own calls do not follow a page that comes back: the browser's protocol does
        void page.evaluate(() => history.back()).catch(() => {});
        const now = async () => {
          const session = await context.newCDPSession(page);
          const { result } = await session.send("Runtime.evaluate", {
            expression:
              "[location.pathname, document.querySelectorAll('tbody tr').length, document.documentElement.dataset.mark].join()",
          });
          return result.value as string;
        };
        await expect
          .poll(() => now().catch(() => "between two pages"))
          .toBe(`/first-page,5,${restored ? "kept" : ""}`);
      } finally {
        await browser.close();
      }
    });

  test("no cache may keep a visitor's page", async ({ request }) => {
    const answer = await request.get(`${APP}/column-state`);
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
  });

  test("the server's HTML shows the saved order and hidden columns, and the widths apply once hydrated", async ({
    page,
  }) => {
    const sent = posts(page);
    await openState(page, ["Order", "Code"]);
    const cookies = await page.context().cookies();
    expect(
      cookies.find((cookie) => cookie.name === "sdt-visitor"),
    ).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
      secure: false,
    });
    // Kept for a year, not for the browser session (-1)
    expect(
      cookies.find((cookie) => cookie.name === "sdt-visitor")?.expires,
    ).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 60 * 60);
    await expect(separator(page, "Order")).toHaveCount(1);
    await settled(page);
    expect(sent).toEqual([]);
    await openBy(page.getByRole("button", { name: "Columns", exact: true }));
    const moved = saved(page);
    await chooserButton(page, "Move earlier Code").click();
    await expect(status(moved)).resolves.toBe(204);
    await page.keyboard.press("Escape");
    const widened = saved(page);
    await separator(page, "Code").press("ArrowRight");
    await expect(status(widened)).resolves.toBe(204);
    expect(sent).toEqual([
      { hidden: [], order: ["code", "name"], widths: {} },
      { hidden: [], order: ["code", "name"], widths: { code: 160 } },
    ]);
    await openState(page, ["Code", "Order"]);
    await expect
      .poll(() =>
        headerRow(page)
          .first()
          .evaluate((cell) => cell.getBoundingClientRect().width),
      )
      .toBe(160);
    // Another visitor still gets the default
    const other = await page.context().browser()?.newPage();
    if (other === undefined) throw new Error("could not check: no browser");
    await openState(other, ["Order", "Code"]);
    await other.context().close();
    await openBy(page.getByRole("button", { name: "Columns", exact: true }));
    const hidden = saved(page);
    await chooserButton(page, "Code").uncheck();
    await expect(status(hidden)).resolves.toBe(204);
    // One more post, for the one press, and no other: the third body, then none after it
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]).toEqual({
      hidden: ["code"],
      order: ["code", "name"],
      widths: { code: 160 },
    });
    await openState(page, ["Order"]);
    await settled(page);
    await expect(readOnce(() => Promise.resolve(sent.length))).resolves.toBe(3);
  });

  test("a change made while a post is on its way waits, and only the latest is sent", async ({
    page,
  }) => {
    await openState(page);
    const held: Route[] = [];
    await page.route(`**${STATE}`, (route) => held.push(route));
    for (let i = 0; i < 3; i++)
      await separator(page, "Order").press("ArrowRight");
    await expect.poll(() => held.length).toBe(1);
    await held[0]?.continue();
    await expect.poll(() => held.length).toBe(2);
    expect(held[1]?.request().postDataJSON()).toMatchObject({
      widths: { name: 180 },
    });
    const done = saved(page);
    await held[1]?.continue();
    await expect(status(done)).resolves.toBe(204);
    // A third post would start as the second's answer arrives, and be held; the page reopened shows what was stored
    await openState(page);
    expect(held).toHaveLength(2);
    await expect
      .poll(() =>
        headerRow(page)
          .first()
          .evaluate((cell) => cell.getBoundingClientRect().width),
      )
      .toBe(180);
  });

  test("a failed post is logged, and the next change is still posted", async ({
    page,
  }) => {
    await openState(page);
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.text().startsWith("The column state was not saved"))
        errors.push(message.text());
    });
    let fail = true;
    await page.route(`**${STATE}`, (route) => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({ status: 500 });
    });
    await separator(page, "Order").press("ArrowRight");
    await expect
      .poll(() => errors)
      .toEqual(["The column state was not saved: 500."]);
    const next = saved(page);
    await separator(page, "Order").press("ArrowRight");
    const answer = await next;
    expect(answer.status()).toBe(204);
    expect(answer.request().postDataJSON()).toMatchObject({
      widths: { name: 170 },
    });
  });

  test("the state route stores what read gives, and refuses a request without its checks", async ({
    page,
  }) => {
    await openState(page);
    const post = (data: string, headers: Record<string, string> = {}) =>
      page.request.post(`${APP}${STATE}`, {
        data,
        headers: { "content-type": "application/json", ...headers },
      });
    await expect(
      status(
        post(JSON.stringify({ hidden: ["gone"], order: ["gone", "code"] })),
      ),
    ).resolves.toBe(204);
    await openState(page, ["Code", "Order"]);
    await expect(page.getByRole("alert")).toHaveCount(0);
    // A form type from another origin (this request sends none) is SvelteKit's own refusal; any other type but JSON
    // is the route's
    await expect(
      status(post("x", { "content-type": "text/plain" })),
    ).resolves.toBe(403);
    await expect(
      status(post("<x/>", { "content-type": "application/xml" })),
    ).resolves.toBe(415);
    await expect(status(post(" ".repeat(16001)))).resolves.toBe(413);
    // No visitor, and one the load never gave out
    const browser = page.context().browser();
    if (browser === null) throw new Error("could not check: no browser");
    for (const cookies of [
      [],
      [{ name: "sdt-visitor", value: "made-up", url: APP }],
    ]) {
      const stranger = await browser.newContext();
      await stranger.addCookies(cookies);
      const answer = await stranger.request.post(`${APP}${STATE}`, {
        data: "null",
        headers: { "content-type": "application/json" },
      });
      expect(answer.status()).toBe(401);
      await stranger.close();
    }
    // None of the refused requests changed the state
    await openState(page, ["Code", "Order"]);
    // The largest body taken, and bodies of the wrong shape, store the default
    for (const body of [`${" ".repeat(15996)}null`, "[]"]) {
      await expect(status(post(body))).resolves.toBe(204);
      await openState(page, ["Order", "Code"]);
      // Back to a state other than the default for the next body
      await expect(
        status(post(JSON.stringify({ order: ["code"] }))),
      ).resolves.toBe(204);
    }
    // JSON with a parameter or in capitals is still JSON: it is stored, where another type is still refused
    for (const type of [
      "application/json; charset=utf-8",
      "Application/JSON",
    ]) {
      await expect(
        status(
          post(JSON.stringify({ hidden: ["code"] }), { "content-type": type }),
        ),
      ).resolves.toBe(204);
      await openState(page, ["Order"]);
      await expect(
        status(post(JSON.stringify({ order: ["code"] }))),
      ).resolves.toBe(204);
    }
    await expect(
      status(post("{}", { "content-type": "application/jsonp" })),
    ).resolves.toBe(415);
  });
});

// CON-53: the development server's copy plants a failure into the orders route, chosen by the cookie sdt-fail; its
// lines go to its own log (playwright.config.ts)
const SERVE_LOG = fileURLToPath(
  new URL("../../test-results/consumer-dev.log", import.meta.url),
);
const serveLog = () => readFileSync(SERVE_LOG, "utf8");
// The line the development server's log must hold for each fault, after the time and the server's name
const FAULTS = [
  { fault: "status", says: "the orders route answered 500" },
  { fault: "text", says: "the orders route's answer is not JSON" },
  { fault: "null", says: "the orders route's answer is not an object" },
] as const;
// One development server and one log serve every worker, and two workers can run the same row at once (CI's repeat
// step runs a changed file's rows in two): a row holds this lock from before its load until its log is read. Its name
// carries the runner's process, the workers' parent, so a lock a killed run left never blocks a later run
const LOG_LOCK = `${SERVE_LOG}.lock-${process.ppid}`;
let holding = false;
const takeLog = () =>
  expect
    .poll(
      () => {
        try {
          mkdirSync(LOG_LOCK);
          return (holding = true);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
          throw e;
        }
      },
      {
        message: "could not check: CON-53's log lock held by another worker",
        // Below the test's 30 s, with room for the row itself after the other worker's row
        timeout: 10_000,
        intervals: [100],
      },
    )
    .toBe(true);

// @spec("CON-53")
test.describe("CON-53: when the orders route fails, the first-page and address loads log it without the body and the page shows the table's failed state", () => {
  test.afterEach(() => {
    if (holding) rmdirSync(LOG_LOCK);
    holding = false;
  });
  for (const path of ["/first-page", "/url-query"])
    for (const { fault, says } of FAULTS)
      test(`${path}, route fault ${fault}`, async ({ page, context }) => {
        await context.addCookies([
          { name: "sdt-fail", value: fault, url: DEV },
        ]);
        const table = page.getByRole("table", { name: "Orders" });
        const sent: URL[] = [];
        page.on("request", (request) => {
          const url = new URL(request.url());
          if (url.pathname === "/connection/orders") sent.push(url);
        });
        // The development server has no _app/immutable/entry: its page starts from the generated client app
        const held: Route[] = [];
        let hold = true;
        await page.route(
          "**/.svelte-kit/generated/dev/client/app.js",
          (route) => (hold ? held.push(route) : route.continue()),
        );
        await takeLog();
        const before = serveLog().length;
        await test.step("the server's HTML is the table without rows, not an error page", async () => {
          const response = await page.goto(`${DEV}${path}`, {
            waitUntil: "domcontentloaded",
          });
          expect(response?.status()).toBe(200);
          await expect.poll(() => held.length).toBeGreaterThan(0);
          // What a load returns is written into the HTML: the faulty body never is
          await expect(readOnce(() => heldHtml(page))).resolves.not.toContain(
            "sdt-secret-body",
          );
          await expect(page.locator("#svelte-announcer")).toHaveCount(0);
          await expect(table).toBeVisible();
          await expect(table.locator("tbody").getByRole("row")).toHaveCount(0);
          await expect(
            page.getByRole("heading", { name: /^50[02]$/ }),
          ).toHaveCount(0);
        });
        await test.step("once hydrated, one request fails and the table shows Try again", async () => {
          hold = false;
          for (const route of held) await route.continue();
          await hydrated(page);
          await expect(
            page.getByRole("button", { name: "Try again" }),
          ).toBeVisible();
          await settled(page);
          expect(sent).toHaveLength(1);
        });
        await test.step("the server's log names the failure and never the body", async () => {
          // The server's own lines: the development server also echoes the browser's console, marked (client), where
          // the page's onerror reports the browser's failed request; that body already reached the reader's browser
          const server = () =>
            serveLog()
              .slice(before)
              .split("\n")
              .filter((line) => !line.includes("(client)"))
              .map((line) => line.trim());
          await expect
            .poll(() => server().filter((line) => line.includes(says)))
            .toEqual([`The first page was not loaded: ${says}.`]);
          // Read again once no such line has come for a while, so one written after the first is read too. Not once the
          // whole log rests: other workers' pages write to it all the time
          const told = () =>
            server().filter(
              (line) =>
                line.includes("sdt-secret-body") ||
                line.startsWith("The first page was not loaded"),
            );
          let count = -1;
          await expect
            .poll(() => count === (count = told().length), {
              intervals: [250],
            })
            .toBe(true);
          expect(told()).toEqual([`The first page was not loaded: ${says}.`]);
        });
      });
  for (const path of ["/first-page", "/url-query"])
    test(`without the cookie the planted route answers as the repository's: ${path} shows its rows`, async ({
      page,
    }) => {
      await page.goto(`${DEV}${path}`);
      await expect(
        page
          .getByRole("table", { name: "Orders" })
          .locator("tbody")
          .getByRole("row"),
      ).toHaveCount(5);
    });
  test("the production build has no plant: its orders route answers a page with the cookie set", async ({
    request,
  }) => {
    const answer = await request.get(
      `${PROD}/connection/orders?draw=1&start=0&length=5`,
      { headers: { cookie: "sdt-fail=status" } },
    );
    expect(answer.status()).toBe(200);
    await expect(answer.json()).resolves.toHaveProperty("data.length", 5);
  });
});

// The address page under a layout that loads something for each address: that request is never answered here, so an
// address that waited for it would never come
test.describe("the address page changes its address at once, whatever a layout loads for it", () => {
  const SLOW = `${PROD}/slow-address`;
  const list = (page: Page) =>
    page.getByRole("table", { name: "Orders" }).locator("tbody tr").first();
  const opened = async (page: Page): Promise<string[]> => {
    const asked: string[] = [];
    await page.goto(SLOW);
    await hydrated(page);
    await page.route("**/__data.json*", (route) => {
      asked.push(route.request().url());
    });
    return asked;
  };

  test("two presses, then Back and Forward: each shows its page and its address, and nothing is loaded", async ({
    page,
  }) => {
    const asked = await opened(page);
    await press(page, "Page 2");
    await expect(page).toHaveURL(`${SLOW}?offset=5`);
    await press(page, "Page 3");
    await expect(page).toHaveURL(`${SLOW}?offset=10`);
    await expect(list(page)).toHaveText("Order 02");
    await page.goBack();
    await expect(list(page)).toHaveText("Order 11");
    expect(page.url()).toBe(`${SLOW}?offset=5`);
    await page.goBack();
    await expect(list(page)).toHaveText("Order 07");
    expect(page.url()).toBe(SLOW);
    await page.goForward();
    await expect(list(page)).toHaveText("Order 11");
    expect(asked).toEqual([]);
  });

  test("a press right after Back is kept, and the address and the table agree", async ({
    page,
  }) => {
    await opened(page);
    await press(page, "Page 2");
    await expect(page).toHaveURL(`${SLOW}?offset=5`);
    await page.evaluate(() => {
      window.addEventListener(
        "popstate",
        () =>
          [...document.querySelectorAll("button")]
            .find((each) => each.textContent.trim() === "3")
            ?.click(),
        { once: true },
      );
      history.back();
    });
    await expect(page).toHaveURL(`${SLOW}?offset=10`);
    await expect(list(page)).toHaveText("Order 02");
    await page.goBack();
    await expect(page).toHaveURL(SLOW);
    await expect(list(page)).toHaveText("Order 07");
  });

  test("a page turned right after a search adds its own entry: Back returns to the search", async ({
    page,
  }) => {
    await opened(page);
    await page.getByRole("searchbox", { name: "Search" }).fill("1");
    await expect(list(page)).toHaveText("Order 15");
    await press(page, "Page 2");
    await expect(page).toHaveURL(`${SLOW}?search=1&offset=5`);
    await expect(list(page)).toHaveText("Order 17");
    await page.goBack();
    await expect(page).toHaveURL(`${SLOW}?search=1`);
    await expect(list(page)).toHaveText("Order 15");
  });
});

test("a reload of an address the table wrote shows its page, and Back and Forward go on from there", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  const first = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody tr")
    .first();
  await page.goto(ADDRESS);
  await hydrated(page);
  await press(page, "Page 2");
  await expect(page).toHaveURL(`${ADDRESS}?offset=5`);
  await press(page, "Page 3");
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
  await page.reload();
  await hydrated(page);
  await expect(first).toHaveText("Order 02");
  await page.goBack();
  await expect(first).toHaveText("Order 11");
  await expect(page).toHaveURL(`${ADDRESS}?offset=5`);
  await page.goBack();
  await expect(first).toHaveText("Order 07");
  await expect(page).toHaveURL(ADDRESS);
  await page.goForward();
  await page.goForward();
  await expect(first).toHaveText("Order 02");
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
});

test("Reset table clears the sort of the address the page was opened with", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  const header = page.getByRole("columnheader", { name: /^Order/ });
  await page.goto(`${ADDRESS}?sort=-name`);
  await hydrated(page);
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await press(page, "Reset table");
  await expect(page).toHaveURL(ADDRESS);
  await expect(header).not.toHaveAttribute("aria-sort");
});

test("Reset table asks again where the address holds no query and the table cannot show the answer", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  await page.goto(ADDRESS);
  await hydrated(page);
  await press(page, "Page 2");
  await expect(page).toHaveURL(`${ADDRESS}?offset=5`);
  // One answer that names a row twice, which the table refuses; the next ones are the route's own
  await page.route(
    "**/connection/orders?*",
    async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { data: unknown[] };
      body.data[1] = body.data[0];
      await route.fulfill({ response, json: body });
    },
    { times: 1 },
  );
  await press(page, "Page 1");
  await expect(page.getByRole("alert")).toBeVisible();
  await press(page, "Reset table");
  await expect(page.getByRole("table", { name: "Orders" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("Back from another page of the application returns to the address the table wrote, with its page", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  const first = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody tr")
    .first();
  await page.goto(ADDRESS);
  await hydrated(page);
  await press(page, "Page 3");
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
  // A link of the application, which SvelteKit follows without loading the document
  await page.locator(".sdt").evaluate((root) => {
    const link = document.createElement("a");
    link.href = "/status";
    link.textContent = "Elsewhere";
    root.before(link);
  });
  await page.getByRole("link", { name: "Elsewhere" }).click();
  await expect(page).toHaveURL(`${PROD}/status`);
  await page.goBack();
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
  await expect(first).toHaveText("Order 02");
  await settled(page);
  expect(page.url()).toBe(`${ADDRESS}?offset=10`);
  await page.goBack();
  await expect(first).toHaveText("Order 07");
  await expect(page).toHaveURL(ADDRESS);
});

test("Back from another page never shows the rows of the bare address as those of the one reached, and Cancel keeps that address", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  const orders = page.getByRole("table", { name: "Orders" });
  await page.goto(ADDRESS);
  await hydrated(page);
  await expect(orders.getByText("Order 07")).toBeVisible();
  await press(page, "Page 3");
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
  await page.locator(".sdt").evaluate((root) => {
    const link = document.createElement("a");
    link.href = "/status";
    link.textContent = "Elsewhere";
    root.before(link);
  });
  await page.getByRole("link", { name: "Elsewhere" }).click();
  await expect(page).toHaveURL(`${PROD}/status`);
  // The rows of the address reached stay on their way
  const held: Route[] = [];
  await page.route("**/connection/orders?*", (route) => {
    held.push(route);
  });
  await page.goBack();
  await expect.poll(() => held.length).toBe(1);
  await expect(orders).toBeVisible();
  await expect(orders.getByText("Order 07")).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel" }).click();
  await settled(page);
  expect(page.url()).toBe(`${ADDRESS}?offset=10`);
  await page.unroute("**/connection/orders?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(orders.getByText("Order 02")).toBeVisible();
  expect(page.url()).toBe(`${ADDRESS}?offset=10`);
});

test("a link to another page pressed while the table's page is loading is followed: the table's address does not cancel it", async ({
  page,
}) => {
  await page.goto(`${PROD}/url-query`);
  await hydrated(page);
  const held: Route[] = [];
  const rows: Route[] = [];
  await page.route("**/slow-address/__data.json*", (route) => {
    held.push(route);
  });
  await page.route("**/connection/orders?*", (route) => {
    rows.push(route);
  });
  await page.locator(".sdt").evaluate((root) => {
    const link = document.createElement("a");
    link.href = "/slow-address";
    link.textContent = "Elsewhere";
    root.before(link);
  });
  await press(page, "Page 2");
  await expect.poll(() => rows.length).toBe(1);
  await page.getByRole("link", { name: "Elsewhere" }).click();
  await expect.poll(() => held.length).toBe(1);
  await rows[0]?.continue();
  await expect(
    page.getByRole("table", { name: "Orders" }).locator("tbody tr").first(),
  ).toHaveText("Order 11");
  await settled(page);
  expect(page.url()).toBe(`${PROD}/url-query`);
  await held[0]?.continue();
  await expect(page).toHaveURL(`${PROD}/slow-address`);
});

test("the address of a dialog the application opens over the page by a shallow navigation is not the table's: its page stays, and Back returns to the table's address", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/guarded-address`;
  const first = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody tr")
    .first();
  await page.goto(ADDRESS);
  await hydrated(page);
  await press(page, "Page 2");
  await expect(page).toHaveURL(`${ADDRESS}?offset=5`);
  await page.getByRole("button", { name: "Show a record" }).click();
  await expect(page).toHaveURL(`${PROD}/status`);
  await settled(page);
  await expect(first).toHaveText("Order 11");
  await press(page, "Page 3");
  await expect(first).toHaveText("Order 02");
  expect(page.url()).toBe(`${PROD}/status`);
  await page.goBack();
  // The page turned under the dialog is written once the address is the table's again
  await expect(page).toHaveURL(`${ADDRESS}?offset=10`);
  await expect(first).toHaveText("Order 02");
});

test("a guard that lets shallow navigations pass keeps the reader on the page, and the address follows the table", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/guarded-address`;
  await page.goto(ADDRESS);
  await hydrated(page);
  await page.getByRole("checkbox", { name: "Unsaved work" }).check();
  await press(page, "Page 2");
  await expect(page).toHaveURL(`${ADDRESS}?offset=5`);
  await page.locator(".sdt").evaluate((root) => {
    const link = document.createElement("a");
    link.href = "/status";
    link.textContent = "Elsewhere";
    root.before(link);
  });
  await page.getByRole("link", { name: "Elsewhere" }).click();
  await settled(page);
  expect(page.url()).toBe(`${ADDRESS}?offset=5`);
});

for (const [title, from, text, shown] of [
  ["that matches no row", "", "zzz", "No matching rows."],
  ["with fewer rows than the page shown", "?offset=15", "1", "Order 15"],
] as const)
  test(`a filter ${title} adds a history entry: Back returns to the list without it`, async ({
    page,
  }) => {
    const rows = page
      .getByRole("table", { name: "Orders" })
      .locator("tbody tr");
    await page.goto(`${PROD}/theme`);
    await page.goto(`${PROD}/url-query${from}`);
    await hydrated(page);
    const before = await rows.allTextContents();
    const entries = await page.evaluate(() => history.length);
    await openBy(page.getByRole("button", { name: "Filter Order" }));
    await page.getByRole("dialog").getByRole("searchbox").fill(text);
    await expect(page).toHaveURL(`${PROD}/url-query?name=${text}`);
    await expect(rows.first()).toHaveText(shown);
    await expect
      .poll(() => page.evaluate(() => history.length))
      .toBe(entries + 1);
    await page.goBack();
    await expect(page).toHaveURL(`${PROD}/url-query${from}`);
    await expect(rows).toHaveText(before);
  });

// @spec("CON-52")
test("CON-52: the production address page keeps the helper's query in its address, and Back, Forward, the pager, the filter and the search each show and write it without a request for the page's server data", async ({
  page,
}) => {
  const ADDRESS = `${PROD}/url-query`;
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const historyLength = () => page.evaluate(() => history.length);
  // Every request to the data route and every one for the page's server data, recorded from before the page opens
  const sent: URL[] = [];
  const data: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/connection/orders") sent.push(url);
    if (url.pathname.endsWith("__data.json")) data.push(request.url());
  });
  const alerts: string[] = [];
  page.on("dialog", (dialog) => {
    alerts.push(dialog.message());
    void dialog.dismiss();
  });
  const params = (request: URL | undefined) =>
    Object.fromEntries(request?.searchParams ?? []);
  // Two frames: the effects a navigation or hydration scheduled have run and the page is laid out again
  const frames = () => settled(page);
  const DESC = ["Order 14", "Order 13", "Order 12", "Order 11", "Order 10"];
  const OPENED = `${ADDRESS}?sort=-name&name=1&offset=5`;
  const LAST = `${ADDRESS}?sort=-name&name=1&offset=10`;
  // The page's entry scripts are held, so the server's HTML is read with no script of the app run on it
  const held: Route[] = [];
  let hold = true;
  await page.route("**/_app/immutable/entry/**", (route) =>
    hold ? held.push(route) : route.continue(),
  );
  const handles =
    await test.step("the server's HTML holds the first page of the address's query", async () => {
      await page.goto(OPENED, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="stylesheet"]',
          ),
        ].every((link) => link.sheet !== null),
      );
      await expect.poll(() => held.length).toBeGreaterThan(0);
      await expect(page.locator("#svelte-announcer")).toHaveCount(0);
      await expect(rows).toHaveText(DESC);
      expect(sent).toEqual([]);
      const found = await rows.elementHandles();
      expect(found).toHaveLength(DESC.length);
      return found;
    });
  await test.step("hydration keeps the same row elements, sends nothing and leaves the address as opened", async () => {
    hold = false;
    for (const route of held) await route.continue();
    await hydrated(page);
    await frames();
    await expect(rows).toHaveText(DESC);
    for (const [i, handle] of handles.entries())
      await expect(
        readOnce(() =>
          rows.nth(i).evaluate((row, held) => row === held, handle),
        ),
        `row ${i} is the element the server's HTML held`,
      ).resolves.toBe(true);
    expect(sent).toEqual([]);
    expect(data).toEqual([]);
    expect(page.url()).toBe(OPENED);
  });
  await test.step("a press of Page 3 sends one request, pushes an entry and keeps focus on the button", async () => {
    const before = await historyLength();
    const button = page.getByRole("button", { name: "Page 3", exact: true });
    await button.click();
    await expect(rows).toHaveText(["Order 01"]);
    await expect(page).toHaveURL(LAST);
    await expect.poll(historyLength).toBe(before + 1);
    await frames();
    // After the navigation has rendered: SvelteKit's own focus reset would have run by now
    await expect(button).toBeFocused();
    expect(sent).toHaveLength(1);
    expect(params(sent[0])).toMatchObject({ draw: "2", start: "10" });
  });
  // Back and Forward move through the entries; neither may add one or rewrite the address it reached
  const entries = await historyLength();
  await test.step("Back shows the earlier address's page with one request", async () => {
    await page.goBack();
    await expect(rows).toHaveText(DESC);
    await expect(page).toHaveURL(OPENED);
    await frames();
    expect(page.url()).toBe(OPENED);
    await expect(readOnce(historyLength)).resolves.toBe(entries);
    expect(sent).toHaveLength(2);
    expect(params(sent[1])).toMatchObject({ start: "5" });
  });
  await test.step("Forward shows the later address's page with one request", async () => {
    await page.goForward();
    await expect(rows).toHaveText(["Order 01"]);
    await expect(page).toHaveURL(LAST);
    await frames();
    expect(page.url()).toBe(LAST);
    await expect(readOnce(historyLength)).resolves.toBe(entries);
    expect(sent).toHaveLength(3);
    expect(params(sent[2])).toMatchObject({ start: "10" });
  });
  await test.step("a filter pushes an entry", async () => {
    sent.length = 0;
    await page.goto(ADDRESS);
    await hydrated(page);
    await expect(rows).toHaveCount(5);
    const before = await historyLength();
    await page
      .getByRole("button", { name: "Filter Order", exact: true })
      .click();
    // No Enter: the field emits after the table's search delay
    await page.getByLabel("Filter Order text").fill("1");
    await expect(rows).toHaveText([
      "Order 15",
      "Order 01",
      "Order 11",
      "Order 18",
      "Order 13",
    ]);
    await expect(page).toHaveURL(`${ADDRESS}?name=1`);
    await expect.poll(historyLength).toBe(before + 1);
    await frames();
    expect(sent).toHaveLength(1);
  });
  await test.step("then Page 2 keeps the filter and pushes an entry", async () => {
    const before = await historyLength();
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(rows).toHaveText([
      "Order 17",
      "Order 14",
      "Order 10",
      "Order 19",
      "Order 12",
    ]);
    await expect(page).toHaveURL(`${ADDRESS}?name=1&offset=5`);
    await expect.poll(historyLength).toBe(before + 1);
    await frames();
    expect(sent).toHaveLength(2);
  });
  await test.step("then a search starts at the first page and replaces the entry", async () => {
    const before = await historyLength();
    await page
      .getByRole("searchbox", { name: "Search", exact: true })
      .fill("Order 1");
    await expect(rows).toHaveText([
      "Order 15",
      "Order 11",
      "Order 18",
      "Order 13",
      "Order 17",
    ]);
    await expect(page).toHaveURL(`${ADDRESS}?name=1&search=Order+1`);
    await frames();
    await expect(readOnce(historyLength)).resolves.toBe(before);
    expect(sent).toHaveLength(3);
  });
  await test.step("then a press of Order sorts ascending, a second descending, each pushing an entry", async () => {
    const sort = page.getByRole("button", { name: "Order", exact: true });
    const before = await historyLength();
    await sort.click();
    await expect(rows).toHaveText(numbered(10, 14));
    await expect(page).toHaveURL(`${ADDRESS}?sort=name&name=1&search=Order+1`);
    await sort.click();
    await expect(rows).toHaveText([
      "Order 19",
      "Order 18",
      "Order 17",
      "Order 16",
      "Order 15",
    ]);
    await expect(page).toHaveURL(`${ADDRESS}?sort=-name&name=1&search=Order+1`);
    await frames();
    await expect(readOnce(historyLength)).resolves.toBe(before + 2);
    expect(sent).toHaveLength(5);
    expect(params(sent[3])).toMatchObject({
      "order[0][column]": "1",
      "order[0][dir]": "asc",
    });
  });
  await test.step("an address with values the page cannot read shows the first page and stays as it is", async () => {
    sent.length = 0;
    const hostile = `${ADDRESS}?sort=up&offset=-3&x=1`;
    await page.goto(hostile);
    await hydrated(page);
    await expect(rows).toHaveText([
      "Order 07",
      "Order 03",
      "Order 15",
      "Order 01",
      "Order 20",
    ]);
    await frames();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(page.url()).toBe(hostile);
    expect(sent).toEqual([]);
    expect(alerts).toEqual([]);
  });
  await test.step("an address past the last page shows the last one in its place, and Back leaves the page for the one before", async () => {
    await page.goto(ADDRESS);
    await hydrated(page);
    await page.goto(`${ADDRESS}?sort=name&offset=400`);
    await hydrated(page);
    await expect(rows).toHaveText(numbered(16, 20));
    await expect(page).toHaveURL(`${ADDRESS}?sort=name&offset=15`);
    await frames();
    await page.goBack();
    await hydrated(page);
    await frames();
    expect(page.url()).toBe(ADDRESS);
  });
  expect(data, "no step asks for the page's server data").toEqual([]);
});

// @spec("CON-49")
test.describe("CON-49, A11Y-28 at the Svelte peer floor", () => {
  for (const [title, state, props] of CANCEL_GOES)
    test(`the production slow page moves focus to the table without scrolling when a focused Cancel goes: the consumer passes ${title}`, async ({
      page,
    }) => {
      await open(page, `${PROD}/slow`);
      await hydrated(page);
      await cancelGoes(page, state, props);
    });
});

const TRANSPORT = "**/transport/orders";
// The transport page's first page: the fixed list's first five
const FIRST = ["Order 07", "Order 03", "Order 15", "Order 01", "Order 20"];
// The fixed list's second page of five
const SECOND = ["Order 11", "Order 05", "Order 18", "Order 09", "Order 13"];
const transportRows = (page: Page) =>
  page.getByRole("table", { name: "Orders" }).locator("tbody").getByRole("row");
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
async function searchFor(page: Page, text: string): Promise<void> {
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill(text);
  await search.press("Enter");
}

// From now on, holds each request to the transport route, in the order sent, until the test answers it
async function hold(page: Page): Promise<Route[]> {
  const held: Route[] = [];
  await page.route(TRANSPORT, (route) => {
    held.push(route);
  });
  return held;
}
// Ends the holding: the requests held stay unanswered, later ones reach the route
const release = (page: Page) => page.unrouteAll({ behavior: "ignoreErrors" });
// The requests to the transport route that failed: the page aborted them
function aborted(page: Page): unknown[] {
  const failed: unknown[] = [];
  page.on("requestfailed", (request) => {
    if (new URL(request.url()).pathname === "/transport/orders")
      failed.push(request);
  });
  return failed;
}
// The query a held request posted
const posted = (route: Route | undefined): unknown =>
  route?.request().postDataJSON();

// The transport page with its clock paused (as the slow page's) and its first page shown
async function openTransport(page: Page): Promise<void> {
  await open(page, `${PROD}/transport`);
  await hydrated(page);
  await expect(
    transportRows(page),
    "could not check: the first page did not arrive",
  ).toHaveText(FIRST);
}

// @spec("CON-50")
test("CON-50: the production transport page sends each intent's query to its route and shows the rows it answers", async ({
  page,
}) => {
  await page.goto(`${PROD}/transport`);
  await hydrated(page);
  const rows = transportRows(page);
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  await expect(
    rows,
    "could not check: the first page did not arrive",
  ).toHaveText(FIRST);
  await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
  await press(page, "Page 2");
  await expect(rows).toHaveText(SECOND);
  await expect(pager).toContainText("Showing 6 to 10 of 20 rows");
  await press(page, "Order");
  await expect(rows).toHaveText(numbered(1, 5));
  await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
  await press(page, "Order");
  await expect(rows).toHaveText(numbered(20, 16));
  await press(page, "Page 2");
  await expect(rows).toHaveText(numbered(15, 11));
  await expect(pager).toContainText("Showing 6 to 10 of 20 rows");
  await searchFor(page, "7");
  await expect(rows).toHaveText(["Order 17", "Order 07"]);
  await expect(pager).toContainText(
    "Showing 1 to 2 of 2 rows (filtered from 20 total rows)",
  );
  await press(page, "Reset table");
  await expect(rows).toHaveText(FIRST);
  await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
});

// @spec("CON-50")
test.describe("CON-50, the transport page with requests held", () => {
  test("a superseded request is aborted and changes nothing: the table stays busy with its rows until the latest is answered", async ({
    page,
  }) => {
    await openTransport(page);
    const failed = aborted(page);
    const held = await hold(page);
    await press(page, "Order");
    await expect.poll(() => held.length).toBe(1);
    await searchFor(page, "7");
    await expect.poll(() => held.length).toBe(2);
    await expect.poll(() => failed.length).toBe(1);
    // The abort's rejection reaches the page before the table could show it: busy, not failed, proves it dropped
    await expect(page.getByRole("table", { name: "Orders" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(transportRows(page)).toHaveText(FIRST);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await held[1]?.continue();
    await expect(transportRows(page)).toHaveText(["Order 07", "Order 17"]);
  });

  test("Cancel with rows on screen aborts the request and returns to the rows and their query, sending nothing", async ({
    page,
  }) => {
    await openTransport(page);
    const failed = aborted(page);
    const held = await hold(page);
    await press(page, "Order");
    await expect.poll(() => held.length).toBe(1);
    await page.clock.runFor(6000);
    await press(page, "Cancel");
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await expect(transportRows(page)).toHaveText(FIRST);
    await expect(
      page.getByRole("columnheader", { name: "Order" }),
    ).not.toHaveAttribute("aria-sort", /./);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect.poll(() => failed.length).toBe(1);
    // The next request is the second held: Cancel sent none, and it asks for the returned query's page 2
    await press(page, "Page 2");
    await expect.poll(() => held.length).toBe(2);
    expect(posted(held[1])).toEqual({
      sort: [],
      filters: {},
      search: "",
      offset: 5,
      limit: 5,
    });
    await held[1]?.continue();
    await expect(transportRows(page)).toHaveText(SECOND);
  });

  test("the last page, asked for before a search that leaves fewer rows is answered, is the last page there is", async ({
    page,
  }) => {
    await openTransport(page);
    const held = await hold(page);
    await searchFor(page, "1");
    await expect.poll(() => held.length).toBe(1);
    await press(page, "Last page");
    await expect.poll(() => held.length).toBe(2);
    expect(posted(held[1])).toMatchObject({ search: "1", offset: 15 });
    await held[1]?.continue();
    await expect.poll(() => held.length).toBe(3);
    expect(posted(held[2])).toMatchObject({ search: "1", offset: 10 });
    await held[2]?.continue();
    await expect(transportRows(page)).toHaveText(["Order 16"]);
    await expect(
      page.getByRole("navigation", { name: "Orders pages" }),
    ).toContainText("Showing 11 to 11 of 11 rows");
    expect(held).toHaveLength(3);
  });

  test("Cancel on the first load aborts it and shows the stopped state, and Try again sends the query again", async ({
    page,
  }) => {
    const failed = aborted(page);
    const held = await hold(page);
    await open(page, `${PROD}/transport`);
    await hydrated(page);
    await expect.poll(() => held.length).toBe(1);
    await page.clock.runFor(6000);
    await press(page, "Cancel");
    await expect(
      page.getByRole("status").getByText("Loading stopped"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toBeVisible();
    await expect.poll(() => failed.length).toBe(1);
    await press(page, "Try again");
    await expect.poll(() => held.length).toBe(2);
    expect(posted(held[1])).toEqual(posted(held[0]));
    await held[1]?.continue();
    await expect(transportRows(page)).toHaveText(FIRST);
  });

  for (const [title, status, body] of [
    ["a refused request (HTTP 400)", 400, "Invalid query."],
    ["an answer that is no page (HTTP 200, {})", 200, "{}"],
    [
      "an answer with a row that is null",
      200,
      '{"rows":[null],"total":1,"unfilteredTotal":1}',
    ],
    [
      "an answer with a count below 0",
      200,
      '{"rows":[],"total":-1,"unfilteredTotal":1}',
    ],
  ] as const) {
    test(`${title} shows the failed state, and Try again loads the page`, async ({
      page,
    }) => {
      await page.route(TRANSPORT, (route) =>
        route.fulfill({ status, body, contentType: "application/json" }),
      );
      await page.goto(`${PROD}/transport`);
      await hydrated(page);
      await expect(
        page.getByText("The data could not be loaded."),
      ).toBeVisible();
      await release(page);
      await press(page, "Try again");
      await expect(transportRows(page)).toHaveText(FIRST);
    });

    test(`${title} after a press in the pager leaves focus on its button`, async ({
      page,
    }) => {
      await openTransport(page);
      await page.route(TRANSPORT, (route) =>
        route.fulfill({ status, body, contentType: "application/json" }),
      );
      await press(page, "Page 2");
      await expect(
        page.getByText("The data could not be loaded."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Page 2", exact: true }),
      ).toBeFocused();
    });
  }
});

// A POST of `body`'s bytes as they are to the transport route, typed as JSON (SvelteKit refuses a form type from no
// origin); a Buffer, as Playwright would send a string that is not JSON as a JSON string
const postQuery = (request: APIRequestContext, body: string) =>
  request.post(`${PROD}/transport/orders`, {
    data: Buffer.from(body),
    headers: { "content-type": "application/json" },
  });

// @spec("CON-50")
test.describe("CON-50, the transport route answers what it can and refuses the rest", () => {
  for (const [body, count] of [
    ['{"limit":5}', 5],
    ['{"limit":100}', 20],
  ] as const)
    test(`${body}: HTTP 200, ${count} rows, total 20`, async ({ request }) => {
      const answer = await postQuery(request, body);
      expect(answer.status()).toBe(200);
      const page = (await answer.json()) as { rows: unknown[]; total: number };
      expect(page.rows).toHaveLength(count);
      expect(page.total).toBe(20);
    });
  for (const [title, body] of [
    ['{"limit":101}', '{"limit":101}'],
    ['{"limit":-1}', '{"limit":-1}'],
    ['{"limit":5,"offset":-1}', '{"limit":5,"offset":-1}'],
    [
      'a sort on the column id "x"',
      '{"limit":5,"sort":[{"id":"x","direction":"asc"}]}',
    ],
    [
      'a sort direction "up"',
      '{"limit":5,"sort":[{"id":"name","direction":"up"}]}',
    ],
    ["a search of 256 characters", `{"limit":5,"search":"${"a".repeat(256)}"}`],
    ["a body of 32,001 bytes", `{"limit":5}${" ".repeat(31_990)}`],
    ["limit=5, not JSON", "limit=5"],
  ])
    test(`${title}: HTTP 400`, async ({ request }) => {
      await expect(status(postQuery(request, body))).resolves.toBe(400);
    });
  test('{"limit":5} sent in chunks with no declared length: HTTP 400', async () => {
    // Node's fetch sends a stream body in chunks, with no content-length
    const chunked = new Blob(['{"limit":5}']).stream();
    const answer = await fetch(`${PROD}/transport/orders`, {
      method: "POST",
      body: chunked,
      headers: { "content-type": "application/json" },
      duplex: "half",
    } as RequestInit);
    expect(answer.status).toBe(400);
  });
});

// The own-server guide's route whose users each see their own rows only: "ann" may see one of two regions, "bob" none
test.describe("the own-orders route answers each user with their own rows only", () => {
  interface Answer {
    rows: Record<string, unknown>[];
    total: number;
    unfilteredTotal: number;
  }
  const ask = (request: APIRequestContext, user: string, query: object) =>
    request.post(`${PROD}/own-orders`, {
      data: { limit: 100, ...query },
      headers: user === "" ? {} : { cookie: `example-user=${user}` },
    });
  const select = (selected: string[]) => ({
    filters: { region: { kind: "categorical", selected } },
  });
  // What a client may ask to reach the other region's rows, or to count them
  const QUERIES: [string, object, number][] = [
    ["no filter", {}, 10],
    ["an empty selection", select([]), 10],
    ["both regions selected", select(["north", "south"]), 10],
    ["the other region selected", select(["south"]), 0],
    ["a search for the other region", { search: "south" }, 0],
    ["a misspelt key", { filter: { region: "south" } }, 10],
    ["no value selected", select([""]), 0],
  ];
  for (const [title, query, count] of QUERIES)
    test(`${title}: ann gets ${count} of their 10 rows, bob none of none`, async ({
      request,
    }) => {
      const answer = await ask(request, "ann", query);
      expect(answer.status()).toBe(200);
      expect(answer.headers()["cache-control"]).toBe("private, no-store");
      const page = (await answer.json()) as Answer;
      expect(page.rows).toHaveLength(count);
      expect([page.total, page.unfilteredTotal]).toEqual([count, 10]);
      for (const row of page.rows) {
        expect(Object.keys(row)).toEqual(["id", "name", "region"]);
        expect(row["region"]).toBe("north");
      }
      const none = await ask(request, "bob", query);
      expect(none.status()).toBe(200);
      await expect(none.json()).resolves.toMatchObject({
        rows: [],
        total: 0,
        unfilteredTotal: 0,
      });
    });

  // Each another word: the same one again asks nothing more
  const words = (count: number, between: string): string =>
    Array.from({ length: count }, (_, n) => `w${n}`).join(between);
  // The margin, which the page does not show, can be read by no order, filter or search
  for (const [title, query] of [
    ["a sort by the margin", { sort: [{ id: "margin", direction: "asc" }] }],
    [
      "a filter on the margin",
      { filters: { margin: { kind: "text", text: "1" } } },
    ],
    ["a search of 256 characters", { search: "a".repeat(256) }],
    ["a search of 17 words", { search: words(17, " ") }],
    ["a search of 17 lines", { search: words(17, "\n") }],
    ["a search of 17 phrases that touch", { search: `"${words(17, '""')}"` }],
    [
      "a filter text of 17 words",
      { filters: { name: { kind: "text", text: words(17, " ") } } },
    ],
    [
      "a filter text of 256 characters",
      { filters: { name: { kind: "text", text: "a".repeat(256) } } },
    ],
    ["filters that hold null", { filters: { name: null } }],
    [
      "101 selected values",
      select(Array.from({ length: 101 }, (_, index) => `v${index}`)),
    ],
    ["no page size", { limit: null }],
  ] as [string, object][])
    test(`${title}: HTTP 400`, async ({ request }) => {
      await expect(status(ask(request, "ann", query))).resolves.toBe(400);
    });

  test("the longest search and filter texts the table's fields give are answered", async ({
    request,
  }) => {
    const text = "\u{1f600}".repeat(255);
    const filter = { kind: "text", text };
    const answer = await ask(request, "ann", {
      search: text,
      filters: { name: filter, region: filter },
    });
    expect(answer.status()).toBe(200);
  });

  test("no user, and one nobody knows: HTTP 401", async ({ request }) => {
    await expect(status(ask(request, "", {}))).resolves.toBe(401);
    await expect(status(ask(request, "eve", {}))).resolves.toBe(401);
  });
});

// @spec("CON-29")
test.describe("CON-29", () => {
  test("the plain app's one import of the package stylesheet in its root layout hides the caption", async ({
    page,
  }) => {
    await openList(page, PLAIN);
    await expect.poll(() => captionHidden(page)).toBe(true);
  });
  test("a copy of the plain app without that import shows the caption larger than 1 by 1 px", async ({
    page,
  }) => {
    await openList(page, PLAIN_DEV);
    await expect.poll(() => captionShown(page)).toBe(true);
  });
});

// A listener entry (consumer/static/csp-listener.js): the event's effective directive and blocked address
interface Entry {
  directive: string;
  blocked: string;
}
const SENTINEL = "https://sentinel-";
// The listener's entries, read once every earlier event has arrived: the test asks for an image the policy blocks (a
// sentinel, on a host named after `step`, so its event is known by its blocked address) and waits for its event, which
// the browser queues after every earlier one. The sentinels' own entries (img-src ones) are not counted. That sentinel
// is the barrier: a row that rules out a violation reads once (readOnce), with no settled() and no poll
const entries = (page: Page, step: string): Promise<Entry[]> =>
  page.evaluate(
    async ([prefix, sentinel]) => {
      await new Promise<void>((done) => {
        document.addEventListener("securitypolicyviolation", (event) => {
          if (event.blockedURI.startsWith(sentinel)) done();
        });
        new Image().src = `${sentinel}/sentinel.png`;
      });
      const list = (window as unknown as { __csp: Entry[] }).__csp;
      return list.filter((entry) => !entry.blocked.startsWith(prefix));
    },
    [SENTINEL, `${SENTINEL}${step}.invalid`],
  );
const attrEntries = async (page: Page, step: string): Promise<number> =>
  (await entries(page, step)).filter(
    (entry) => entry.directive === "style-src-attr",
  ).length;

// A client-side navigation to `path` by a press of a link added after hydration (SvelteKit's router takes any link of
// the document), from a page that holds a table. The mark on the window and the URL show that the navigation stayed on
// this page's window, not a full load with a fresh listener's list; it ends once the page's table has left the document
async function navigate(page: Page, base: string, path: string): Promise<void> {
  const left = await page.locator("table").first().elementHandle();
  await page.evaluate((href) => {
    (window as unknown as { __kept?: boolean }).__kept = true;
    const link = document.body.appendChild(document.createElement("a"));
    link.href = href;
    link.textContent = `To ${href}`;
  }, path);
  await page.getByRole("link", { name: `To ${path}`, exact: true }).click();
  await expect(page).toHaveURL(`${base}${path}`);
  // Read once: a full load has its new window in place by the time its address shows
  await expect(
    readOnce(() =>
      page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept),
    ),
    "the navigation was a full load, not a client-side one",
  ).resolves.toBe(true);
  await page.waitForFunction((table) => !table?.isConnected, left);
}

// @spec("CON-30")
test("CON-30: without the allowance, the plain app raises one style-src-attr violation on a first load and none on a client-side navigation", async ({
  page,
}) => {
  await page.goto(`${CONTROL}/`);
  await hydrated(page);
  await expect(
    readOnce(() => attrEntries(page, "first")),
    "none: the allowance is no longer needed, remove it (PRD-D3, sveltejs/kit#11747)",
  ).resolves.toBeGreaterThanOrEqual(1);
  await expect(
    readOnce(() => attrEntries(page, "first")),
    "more than one: a PRD-S1 failure, more than the route announcer's one style-src-attr violation",
  ).resolves.toBeLessThanOrEqual(1);
  // The one entry is an inline style (the list is complete: the sentinel above came after it), and the route
  // announcer carries the style attribute it came from
  await expect(
    readOnce(() =>
      page.evaluate(() =>
        (
          window as unknown as {
            __csp: { directive: string; blocked: string }[];
          }
        ).__csp
          .filter((entry) => entry.directive === "style-src-attr")
          .map((entry) => entry.blocked),
      ),
    ),
  ).resolves.toEqual(["inline"]);
  await expect(page.locator("#svelte-announcer")).toHaveAttribute("style");
  await navigate(page, CONTROL, "/second");
  await expect(page.getByRole("heading", { name: "Second" })).toBeVisible();
  await expect(
    readOnce(() => attrEntries(page, "second")),
    "a PRD-S1 failure: a style-src-attr violation on a client-side navigation",
  ).resolves.toBe(1);
});

// The guide's page whose filter choices come with each answer (#1825)
test("the production answer-options page offers the choices of the last answer, and keeps a selected one that a later answer lists no more", async ({
  page,
}) => {
  const badge = page.getByRole("button", { name: /^Clear filter / });
  const dialog = page.getByRole("dialog", { name: "Category filter" });
  const boxes = dialog.getByRole("checkbox");
  const rows = page
    .getByRole("table", { name: "Orders" })
    .locator("tbody")
    .getByRole("row");
  const open = () =>
    page.getByRole("button", { name: "Filter Category", exact: true }).click();
  await page.goto(`${PROD}/answer-options`);
  await open();
  await expect(boxes).toHaveCount(3);
  // The answer escapes its label for HTML; the page shows the value
  const tools = dialog.getByRole("checkbox", {
    name: "Add-ons & more",
    exact: true,
  });
  await tools.check();
  await expect(badge).toHaveText("Category: Add-ons & more");
  await expect(rows).toHaveCount(5);
  await expect(
    rows
      .locator(":scope > :nth-child(2)")
      .filter({ hasText: "Add-ons & more" }),
  ).toHaveCount(5);
  await page.keyboard.press("Escape");

  // The last row of that category is changed: no row, and no choice of it in the answer
  await page.route("**/answer-options/orders?*", async (route) => {
    const answer = await route.fetch();
    const body = (await answer.json()) as {
      columnControl: { category: { value: string }[] };
    };
    body.columnControl.category = body.columnControl.category.filter(
      ({ value }) => value !== "Add-ons & more",
    );
    await route.fulfill({
      response: answer,
      json: { ...body, recordsFiltered: 0, data: [] },
    });
  });
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("No matching rows.")).toBeVisible();
  await expect(badge).toHaveText("Category: Add-ons & more");
  await open();
  await expect(boxes).toHaveCount(3);
  await expect(tools).toBeChecked();
  await page.keyboard.press("Escape");
  await page.unroute("**/answer-options/orders?*");
  await badge.click();
  await expect(badge).toHaveCount(0);
  await expect(rows).toHaveCount(5);
  // The search is the route's to answer too
  await page.getByRole("searchbox").fill("order 07");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Order 07");
});

// The guide's ranked search: rows without a score, and with one sent as text, are drawn like the others
test("the production ranked page shows the best match first, by meaning and by words, and goes back to it after a sort", async ({
  page,
}) => {
  const best = page
    .getByRole("table", { name: /^Passages, best match first/ })
    .locator("tbody");
  const search = page.getByRole("searchbox");
  await page.goto(`${PROD}/ranked`);
  await expect(page.getByRole("row")).toHaveCount(4);
  await expect(best).toHaveCount(0);
  await search.fill("hearing");
  await search.press("Enter");
  await expect(best.getByRole("row")).toHaveText([
    /^\s*Sound for the hearing\s*0\.91\s*$/,
    /^\s*A room for each witness\s*0\.80\s*$/,
    /^\s*Breaks and water\s*$/,
  ]);

  const title = page.getByRole("button", { name: "Title" });
  await title.click();
  await expect(page.locator("tbody").getByRole("row").first()).toContainText(
    "A room",
  );
  await expect(best).toHaveCount(0);
  await title.click();
  await expect(best.getByRole("row").first()).toContainText("Sound");

  await title.click();
  await page.getByLabel("Match").selectOption("Words");
  await expect(page.locator("tbody").getByRole("row")).toHaveText([
    /^\s*Breaks and water\s*$/,
    /^\s*Sound for the hearing\s*$/,
  ]);
  await expect(page.locator("[aria-sort]")).toHaveCount(0);
  await expect(best).toHaveCount(0);
});

// @spec("CON-54")
test("CON-54: the production cells page renders its cell, heading and actions snippets and two filters, and answers the page size, the sort, both filters and the search", async ({
  page,
}) => {
  const table = page.getByRole("table", { name: "Orders" });
  const rows = table.locator("tbody").getByRole("row");
  // The n-th cell of each body row: one element per row, so a web-first assertion reads them all
  const column = (n: number) => rows.locator(`:scope > :nth-child(${n})`);
  const pager = page.getByRole("navigation", { name: "Orders pages" });
  const size = page.getByRole("combobox", { name: "rows per page" });
  const badges = page.getByRole("button", { name: /^Clear filter / });
  const numbers = (list: number[]) =>
    list.map((n) => `Order ${String(n).padStart(2, "0")}`);
  // Closes the filter dialog that a step opened, so the next press reaches the page
  const closeDialog = async () => {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await test.step("once hydrated: the cells, the heading and the pager", async () => {
    await page.goto(`${PROD}/cells`);
    await hydrated(page);
    await expect(column(1)).toHaveText(
      ["07", "03", "15", "01", "20"].map((n) => `Order ${n}`),
    );
    const ids = ["o07", "o03", "o15", "o01", "o20"];
    for (const [i, id] of ids.entries()) {
      const links = column(1).nth(i).getByRole("link");
      await expect(links).toHaveCount(1);
      await expect(links).toHaveAttribute("href", `/orders/${id}`);
      await expect(links).toHaveAccessibleName(`Order ${id.slice(1)}`);
    }
    await expect(column(2)).toHaveText([
      "Games",
      "Books",
      "Books",
      "Games",
      "Tools",
    ]);
    await expect(column(3)).toHaveText([
      "$875.00",
      "$375.00",
      "$1,875.00",
      "$125.00",
      "$2,500.00",
    ]);
    for (const [i, value] of ["875", "375", "1875", "125", "2500"].entries())
      await expect(column(3).nth(i).locator("data")).toHaveAttribute(
        "value",
        value,
      );
    const heading = page.getByRole("heading", { level: 1, name: "Orders" });
    await expect(heading).toBeVisible();
    const held = await table.elementHandle();
    await expect
      .poll(
        () =>
          heading.evaluate(
            (element, other) =>
              Boolean(
                other &&
                element.compareDocumentPosition(other) &
                  Node.DOCUMENT_POSITION_FOLLOWING,
              ),
            held,
          ),
        "the h1 comes before the table",
      )
      .toBe(true);
    await expect(pager).toContainText("Showing 1 to 5 of 20 rows");
  });
  await test.step("10 chosen in the rows-per-page select", async () => {
    await size.selectOption("10");
    await expect(column(1)).toHaveText(
      "07 03 15 01 20 11 05 18 09 13".split(" ").map((n) => `Order ${n}`),
    );
    await expect(pager).toContainText("Showing 1 to 10 of 20 rows");
  });
  // The amounts are the order's number times 125, so the first ten sorted hold "$1,000.00" and "$1,250.00": the
  // collation compares digit groups by value, and the comma ends their first group, 1, so a sort by the shown text
  // puts them before "$125.00". With amounts under $1,000 both sorts agree, and this step could not fail
  await test.step("a press of Amount's sort button", async () => {
    await page.getByRole("button", { name: "Amount", exact: true }).click();
    await expect(column(1)).toHaveText(
      numbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    );
    await expect(column(3).first()).toHaveText("$125.00");
  });
  await test.step('"Tools" selected in Category\'s filter', async () => {
    await openBy(
      page.getByRole("button", { name: "Filter Category", exact: true }),
    );
    await page
      .getByRole("dialog", { name: "Category filter" })
      .getByRole("checkbox", { name: "Tools", exact: true })
      .click();
    await closeDialog();
    await expect(column(1)).toHaveText(numbers([2, 5, 8, 11, 14, 17, 20]));
    await expect(badges).toHaveCount(1);
    await expect(
      page.getByRole("button", {
        name: "Clear filter Category: Tools",
        exact: true,
      }),
    ).toBeVisible();
    await expect(pager).toContainText(
      "Showing 1 to 7 of 7 rows (filtered from 20 total rows)",
    );
  });
  await test.step('then "Order 1" applied in Order\'s filter', async () => {
    await page
      .getByRole("button", { name: "Filter Order", exact: true })
      .click();
    const field = page.getByLabel("Filter Order text");
    await field.fill("Order 1");
    await field.press("Enter");
    await closeDialog();
    await expect(column(1)).toHaveText(numbers([11, 14, 17]));
    await expect(badges).toHaveCount(2);
    await expect(
      page.getByRole("button", {
        name: "Clear filter Order: contains “Order 1”",
        exact: true,
      }),
    ).toBeVisible();
  });
  await test.step('"Clear column filters", then the search "$1,000.00"', async () => {
    await page
      .getByRole("button", { name: "Clear column filters", exact: true })
      .click();
    await expect(badges).toHaveCount(0);
    // Every row is back, still sorted by Amount ten to a page: the clear lifted both filters, not only their badges
    await expect(column(1)).toHaveText(
      numbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    );
    await expect(pager).toContainText("Showing 1 to 10 of 20 rows");
    await expect(pager).not.toContainText("filtered from");
    await page
      .getByRole("searchbox", { name: "Search", exact: true })
      .fill("$1,000.00");
    await expect(column(1)).toHaveText(["Order 08"]);
    await expect(badges).toHaveCount(0);
  });
});

// @spec("CON-56")
test.describe("CON-56: the guide's GuardedTable shows its fallback when a cell snippet throws while the rows are drawn", () => {
  // Every error the page leaves uncaught
  const uncaught = (page: Page): string[] => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    return errors;
  };
  const alert = (page: Page) =>
    page.getByRole("alert").filter({ hasText: "The orders cannot be shown." });
  const bodyRows = (page: Page) =>
    page.getByRole("table", { name: "Orders" }).locator("tbody tr");
  test("without a throw: the table, 1000 rows", async ({ page }) => {
    const errors = uncaught(page);
    await page.goto(`${PROD}/guarded`);
    await expect(bodyRows(page)).toHaveCount(1000);
    await expect(alert(page)).toHaveCount(0);
    await settled(page);
    expect(errors).toEqual([]);
  });

  // Order 1 is in the first part; orders 300 and 900 come in later parts (ROWS-02)
  for (const at of [1, 300, 900])
    test(`a cell that throws for order ${at}: the fallback, no table`, async ({
      page,
    }) => {
      const errors = uncaught(page);
      await page.goto(`${PROD}/guarded?throwAt=${at}`);
      await expect(alert(page)).toBeVisible();
      // The page holds no other table
      await expect(page.getByRole("table")).toHaveCount(0);
      await settled(page);
      expect(errors).toEqual([]);
    });

  test("Try again while the rows still throw: the fallback again", async ({
    page,
  }) => {
    const errors = uncaught(page);
    // The page's count of throws, which only a draw that threw again raises
    const throws = () =>
      page.evaluate(() => Number(document.body.dataset.throws ?? 0));
    await page.goto(`${PROD}/guarded?throwAt=300`);
    await expect(alert(page)).toBeVisible();
    const before = await throws();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(throws).toBeGreaterThan(before);
    await expect(alert(page)).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    await settled(page);
    expect(errors).toEqual([]);
  });

  test("Try again after the rows are fixed: the table, 1000 rows", async ({
    page,
  }) => {
    const errors = uncaught(page);
    await page.goto(`${PROD}/guarded?fixAt=900`);
    await expect(alert(page)).toBeVisible();
    const fix = page.getByRole("button", { name: "Fix the orders" });
    await fix.click();
    // The click has run once its button is gone; the new rows alone do not draw the table again
    await expect(fix).toHaveCount(0);
    await settled(page);
    await expect(alert(page)).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(bodyRows(page)).toHaveCount(1000);
    await expect(alert(page)).toHaveCount(0);
    await settled(page);
    expect(errors).toEqual([]);
  });
});

// CON-07 and CON-57: each app's production server, its pages, and the other route its list page navigates to
const APPS = [
  {
    app: "the Tailwind 4 app",
    base: PROD,
    other: "/theme",
    pages: [
      "/",
      "/answer-options",
      "/cells",
      "/connection",
      "/first-page",
      "/local",
      "/later",
      "/pieces",
      "/slow",
      "/status",
      "/status?busy",
      "/theme",
      "/theme?rows=0",
      "/theme?wrap",
      "/host?controls",
      "/host?chooser",
      "/host?pager",
      "/slow-address",
      "/url-query",
      "/column-state",
      "/guarded",
      "/guarded-address",
      "/sticky",
      "/ranked",
      "/transport",
      "/prose",
    ],
  },
  { app: "the plain app", base: PLAIN, other: "/hook", pages: ["/", "/hook"] },
  {
    app: "the Bootstrap app",
    base: BOOTSTRAP,
    other: "/theme",
    pages: ["/", "/theme", "/theme?rows=0", "/theme?app"],
  },
];

// CON-07's and CON-57's pages whose table has no body row: loading (it never settles) or empty
const ROWLESS = ["/slow", "/status", "/theme?rows=0"];

// The page at `path` shows what it renders: its table, with its first body row unless the page is rowless, and on
// /connection the route's first page of rows; then two frames, so the effects of that render have run
async function shown(page: Page, path: string): Promise<void> {
  // The page draws its table when its "Mount" button is pressed
  if (path === "/sticky")
    await page.getByRole("button", { name: "Mount", exact: true }).click();
  const table = page.locator("table").first();
  await expect(table).toBeVisible();
  if (!ROWLESS.includes(path))
    await expect(table.locator("tbody").getByRole("row").first()).toBeVisible();
  if (path === "/connection")
    await expect(table.locator("tbody").getByRole("row")).toHaveCount(5);
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
}

// CON-07's and CON-57's message when the policy a page was served with does not allow the route announcer's style:
// SvelteKit changed that style, so the allowance's hash is stale (PRD-D3)
const STALE_HASH =
  "the route announcer's style no longer matches the allowance's hash: recompute it (docs/accessibility.md, " +
  '"The route announcer\'s policy allowance", PRD-D3)';
// The content-security-policy header the page was served with
function policyOf(response: Response | null): string {
  const policy = response?.headers()["content-security-policy"];
  expect(
    policy,
    "could not check: no content-security-policy header",
  ).toBeDefined();
  return policy!;
}
// True when the base64 SHA-256 of the announcer's `style` attribute (its own text, which the policy's hash is taken
// over, not the computed style) is among the policy's hashes, or the announcer has no style to allow
async function announcerHashed(page: Page, policy: string): Promise<boolean> {
  const style = await page.locator("#svelte-announcer").getAttribute("style");
  if (style === null) return true;
  return policy.includes(
    `'sha256-${createHash("sha256").update(style).digest("base64")}'`,
  );
}

// One page's reads (CON-07, CON-57): its first load, a client-side navigation to `away` and one back, each with no
// entry in the listener's list
async function noEntries(
  page: Page,
  base: string,
  path: string,
  away: string,
): Promise<string> {
  const response = await page.goto(`${base}${path}`);
  await hydrated(page);
  await shown(page, path);
  const policy = policyOf(response);
  await expect.poll(() => announcerHashed(page, policy), STALE_HASH).toBe(true);
  await expect(
    readOnce(() => entries(page, "load")),
    "on a first load",
  ).resolves.toEqual([]);
  await navigate(page, base, away);
  await shown(page, away);
  await expect(
    readOnce(() => entries(page, "away")),
    `on a client-side navigation to ${away}`,
  ).resolves.toEqual([]);
  await navigate(page, base, path);
  await shown(page, path);
  await expect(
    readOnce(() => entries(page, "back")),
    `on a client-side navigation back to ${path}`,
  ).resolves.toEqual([]);
  return policy;
}

// @spec("CON-07")
test.describe("CON-07", () => {
  // Each page route of the three apps has a row in APPS (CON-07 and CON-57 say "each page"): a route added without a row
  // would otherwise be read by neither
  for (const [dir, app] of [
    ["consumer", "the Tailwind 4 app"],
    ["consumer/plain", "the plain app"],
    ["consumer/bootstrap", "the Bootstrap app"],
  ])
    test(`${app}: every page route is among its listed pages`, () => {
      const routes = readdirSync(join(dir, "src/routes"), {
        recursive: true,
        encoding: "utf8",
      })
        .filter((file) => file.endsWith("+page.svelte"))
        .map((file) => `/${file.replace(/\/?\+page\.svelte$/, "")}`);
      expect(
        routes.length,
        "could not check: the app has no page route",
      ).toBeGreaterThan(0);
      const listed = APPS.find((entry) => entry.app === app)?.pages.map(
        (path) => path.replace(/\?.*$/, ""),
      );
      expect(listed, `could not check: no row for ${app}`).toBeDefined();
      expect(routes.filter((route) => !listed?.includes(route))).toEqual([]);
    });
  for (const { app, base, other, pages } of APPS)
    for (const path of pages) {
      const away = path === "/" ? other : "/";
      test(`${app}'s ${path}: no violation on a first load, a client-side navigation to ${away} and one back`, async ({
        page,
      }) => {
        await noEntries(page, base, path, away);
      });
    }
  test("canary: the control's first load and a client-side navigation to its planted /canary each add their entry", async ({
    page,
  }) => {
    const inline = { directive: "style-src-attr", blocked: "inline" };
    const response = await page.goto(`${CONTROL}/`);
    await hydrated(page);
    await shown(page, "/");
    await expect(
      readOnce(() => entries(page, "load")),
      "the control's first load: the route announcer's style",
    ).resolves.toEqual([inline]);
    // The control's policy lacks the announcer's hash, as a policy whose hash SvelteKit's update made stale does
    const policy = policyOf(response);
    await expect
      .poll(
        () => announcerHashed(page, policy),
        "the control's policy lacks the announcer's hash",
      )
      .toBe(false);
    await navigate(page, CONTROL, "/canary");
    await expect(page.getByRole("heading", { name: "Canary" })).toBeVisible();
    await expect(
      readOnce(async () => (await entries(page, "canary")).slice(1)),
      "the navigation to /canary: its planted style attribute, after the first load's",
    ).resolves.toEqual([inline]);
  });
});

// PRD section 4.3 (release criterion 4): every page of the three apps, as CON-07 lists them, has no serious or
// critical axe violation once hydrated and shown
test.describe("PRD section 4.3: every consumer page holds no serious or critical axe violation", () => {
  for (const { app, base, pages } of APPS)
    for (const path of pages)
      test(`${app}'s ${path}`, async ({ page }, testInfo) => {
        await page.goto(`${base}${path}`);
        await hydrated(page);
        await shown(page, path);
        await axeClean(page, testInfo, undefined, ".sdt, .sdt-pager");
      });
});

// @spec("CON-57")
test.describe("CON-57", () => {
  for (const { app, base, other, pages } of APPS)
    for (const path of pages) {
      const away = path === "/" ? other : "/";
      test(`${app}'s ${path}: no violation under Trusted Types on a first load, a client-side navigation to ${away} and one back`, async ({
        page,
      }) => {
        await trusted(page);
        const policy = await noEntries(page, base, path, away);
        expect(
          policy.endsWith(`; ${TRUSTED_DIRECTIVES}`),
          "the page was served with the Trusted Types directives",
        ).toBe(true);
        // A directive of the app's own would come first and win over the added one
        expect(
          policy.slice(0, -TRUSTED_DIRECTIVES.length),
          "the app sends no Trusted Types directive of its own",
        ).not.toMatch(/trusted-types/);
      });
    }
  for (const { app, base } of APPS)
    test(`canary: with trusted-types 'none', ${app}'s first load gives a trusted-types entry`, async ({
      page,
    }) => {
      await trusted(
        page,
        "require-trusted-types-for 'script'; trusted-types 'none'",
      );
      await page.goto(`${base}/`);
      await expect
        .poll(() => entries(page, "none"))
        .toContainEqual(
          expect.objectContaining({
            directive: "trusted-types",
            blocked: "trusted-types-policy",
          }),
        );
    });
});

// Bootstrap 5.3's compiled CSS is in force on the page: its root variable, which no other stylesheet sets. THEME-10's
// values hold on a page without Bootstrap too, so without this a Bootstrap app that lost its import would still pass.
const bootstrapLive = (page: Page): Promise<string> =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--bs-blue")
      .trim(),
  );

// @spec("CON-39")
test("CON-39: the Bootstrap app's production list page hydrates in place: its table is the one the parser built", async ({
  page,
}) => {
  await expectInPlace(page, BOOTSTRAP);
});

// @spec("CON-40")
test.describe("CON-40", () => {
  for (const rows of [2, 0])
    test(`THEME-10's literal table holds in the Bootstrap app, Bootstrap 5.3 loaded first, ${rows} rows`, async ({
      page,
    }) => {
      await page.goto(`${BOOTSTRAP}/theme?rows=${rows}`);
      await hydrated(page);
      await expect.poll(() => bootstrapLive(page)).toBe("#0d6efd");
      await expectTheme10(page, rows);
    });
});

// @spec("CON-41")
test("CON-41: in the Bootstrap app, the app's .app td rule overrides the cell padding; a table outside .app keeps the stylesheet's", async ({
  page,
}) => {
  await page.goto(`${BOOTSTRAP}/theme?app`);
  await hydrated(page);
  await expect.poll(() => bootstrapLive(page)).toBe("#0d6efd");
  // Four body cells each: two rows of two columns
  await expect
    .poll(() => cellPadding(page, "Orders table"))
    .toEqual(Array(4).fill(["4px", "4px", "4px", "4px"]));
  await expect
    .poll(() => cellPadding(page, "Other table"))
    .toEqual(Array(4).fill(["8px", "10px", "8px", "10px"]));
});

// The plain app's /hook page (CON-45, CON-46): the body cells of its table "Hooks", row by row, the Scoped column's then
// the Global's (globalPadding: the Global column's only); and for each of the document's style sheets, in order, whether
// it holds the hook rule
const hookPadding = (page: Page): Promise<string[][]> =>
  cellPadding(page, "Hooks");
const globalPadding = async (page: Page): Promise<(string[] | undefined)[]> => {
  const cells = await hookPadding(page);
  return [cells[1], cells[3]];
};
const hookSheets = (page: Page): Promise<boolean[]> =>
  page.evaluate(() =>
    [...document.styleSheets].map((sheet) =>
      [...sheet.cssRules].some((rule) => rule.cssText.includes(".global-hook")),
    ),
  );
const STYLESHEET = ["8px", "10px", "8px", "10px"];
const HOOK = ["4px", "4px", "4px", "4px"];

// @spec("CON-45")
test.describe("CON-45", () => {
  test("the page's CSS linked after the package's stylesheet, as built: the one-class hook rule wins", async ({
    page,
  }) => {
    await page.goto(`${PLAIN}/hook`);
    await expect.poll(() => hookSheets(page)).toEqual([false, true]);
    await hydrated(page);
    await expect.poll(() => globalPadding(page)).toEqual([HOOK, HOOK]);
  });
  test("the page's CSS linked before the package's stylesheet: the stylesheet's rule wins", async ({
    page,
  }) => {
    // The served page with its two stylesheet links swapped: the same files of the build, the hook's first
    let links: string[] = [];
    await page.route(`${PLAIN}/hook`, async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      links = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*>/g) ?? [];
      const [first, second] = links;
      await route.fulfill({
        response,
        body:
          links.length === 2 && first !== undefined && second !== undefined
            ? html
                .replace(first, "\u0000")
                .replace(second, first)
                .replace("\u0000", second)
            : html,
      });
    });
    await page.goto(`${PLAIN}/hook`);
    // Could not check unless the page linked two sheets, and the swap reached the document: the page's CSS is the first
    expect(links, "the stylesheet links /hook is served with").toHaveLength(2);
    await expect.poll(() => hookSheets(page)).toEqual([true, false]);
    await hydrated(page);
    await expect
      .poll(() => globalPadding(page))
      .toEqual([STYLESHEET, STYLESHEET]);
  });
});

// @spec("CON-46")
test("CON-46: in the plain app, a hook class styled in a page's <style> block reaches the cells only with :global(...)", async ({
  page,
}) => {
  await page.goto(`${PLAIN}/hook`);
  await hydrated(page);
  await expect
    .poll(() => hookPadding(page))
    .toEqual([STYLESHEET, HOOK, STYLESHEET, HOOK]);
});

// @spec("ROWS-04")
test("ROWS-04: the production /theme?rows=1000 holds its 1000 rows in the server's HTML, and hydration adds and removes no body row", async ({
  page,
}) => {
  const url = `${PROD}/theme?rows=1000`;
  const html = await (await page.request.get(url)).text();
  // The rows between the body's tags, counted as text: the markup is read, never parsed
  const body = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
  expect(
    body.match(/<tr[\s>]/g)?.length,
    "body rows in the server's HTML",
  ).toBe(1000);
  // From before parsing, a MutationObserver on the document keeps every row removed: the parser only adds, so whenever
  // hydration runs, a row it drops is seen, and the count below sees a row it adds
  await page.addInitScript(() => {
    const seen = window as unknown as { __rowChanges: string[] };
    seen.__rowChanges = [];
    const isRow = (node: Node): boolean =>
      node instanceof Element &&
      (node.localName === "tr" || node.querySelector("tr") !== null);
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.removedNodes)
          if (isRow(node))
            seen.__rowChanges.push(`removed ${(node as Element).localName}`);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(url);
  await hydrated(page);
  // Five frames after hydration: the frames of the section, counted, not timed
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let left = 5;
        const frame = (): void => {
          if (--left > 0) requestAnimationFrame(frame);
          else done();
        };
        requestAnimationFrame(frame);
      }),
  );
  await expect(
    readOnce(() =>
      page.evaluate(
        () => (window as unknown as { __rowChanges: string[] }).__rowChanges,
      ),
    ),
    "hydration added or removed a body row",
  ).resolves.toEqual([]);
  await expect(page.locator("tbody tr")).toHaveCount(1000);
});

// STK-10, in the Tailwind 4 app's development server (esm-env's DEV true; one row in its production
// server, DEV false): the /sticky route mounts its table in main > div#wrap.card only when "Mount" is pressed, so the
// styles a row names are in place first.
// A warning is a console.warn call; the page's console is read over the whole test, so a second warning is seen too.
const WARNING = (name: string) =>
  `SvelteDT: the sticky header cannot stick inside ${name}, whose overflow is not visible or clip.`;

// The page's warnings as they arrive; `settle` is a round trip after which messages sent before it have arrived
function watch(page: Page): { seen: string[]; settle: () => Promise<void> } {
  const seen: string[] = [];
  // Every warning counts but SvelteKit's own, which the app's unwrapped %sveltekit.body% raises in development
  page.on(
    "console",
    (m) =>
      m.type() === "warning" &&
      !m.text().includes("app_body_unwrapped") &&
      seen.push(m.text()),
  );
  return { seen, settle: () => page.evaluate(() => 0).then(() => undefined) };
}

// @spec("STK-10")
test.describe("STK-10", () => {
  const table = (page: Page) => page.getByRole("table", { name: "Orders" });
  const rows = (page: Page) => table(page).locator("tbody").getByRole("row");
  const toggle = (page: Page) =>
    page.getByRole("button", { name: "Toggle stickyHeader" });

  // Opens /sticky, puts `css` in place, presses Mount and waits for the table
  async function open(
    page: Page,
    css: string,
    query = "",
    base = DEV,
  ): Promise<ReturnType<typeof watch>> {
    const warned = watch(page);
    await page.addInitScript(() => {
      const blocked: string[] = [];
      Object.assign(window, { __csp: blocked });
      document.addEventListener("securitypolicyviolation", (e) =>
        blocked.push(e.violatedDirective),
      );
    });
    await page.goto(`${base}/sticky${query}`);
    await hydrated(page);
    if (css) await page.addStyleTag({ content: css });
    // Precondition: the policy let the style in, or a "none" row would pass for the wrong reason (read once, two frames
    // on; the sentinel read below also catches a later event)
    await settled(page);
    await expect(
      readOnce(() =>
        page.evaluate(() => (window as unknown as { __csp: string[] }).__csp),
      ),
      "the page's policy blocked the test's style",
    ).resolves.toEqual([]);
    await page.getByRole("button", { name: "Mount" }).click();
    await expect(table(page)).toBeVisible();
    await warned.settle();
    // and the mounted table broke no directive of the page's policy either, read after a sentinel's event: a plain
    // read right after the mount missed a planted violation, whose event arrives later
    await expect(
      readOnce(() => entries(page, "stk10")),
      "the mounted table broke the policy",
    ).resolves.toEqual([]);
    return warned;
  }

  for (const [css, name] of [
    ["#wrap { overflow: hidden }", "div#wrap.card"],
    ["#wrap { overflow: auto }", "div#wrap.card"],
    ["#wrap { overflow-x: hidden }", "div#wrap.card"],
    ["main { overflow: hidden }", "main"],
    ["#wrap, main { overflow: hidden }", "div#wrap.card"],
    ["html, body { overflow-x: hidden }", "body"],
    ["html { overflow: clip } body { overflow-x: hidden }", "body"],
    ["html { overflow-x: clip } body { overflow: hidden }", "body"],
  ] as const)
    test(`on, ${css}: one warning naming ${name}`, async ({ page }) => {
      const { seen } = await open(page, css);
      expect(seen).toEqual([WARNING(name)]);
    });

  // html's overflow is the viewport's, so html itself is never named
  for (const css of [
    "#wrap { overflow: clip }",
    "#wrap { overflow-x: clip }",
    "",
    "body { overflow: hidden }",
    "html { overflow: hidden }",
  ])
    test(`on, ${css || "no styles"}: no warning`, async ({ page }) => {
      const { seen } = await open(page, css);
      expect(seen).toEqual([]);
    });

  // The production server's policy refuses a style element: the rule goes into the app's own stylesheet
  test("on, #wrap { overflow: hidden }, the production build: no warning", async ({
    page,
  }) => {
    await page.route("**/_app/immutable/assets/*.css", async (route) => {
      const answer = await route.fetch();
      const body = `${await answer.text()}\n#wrap { overflow: hidden }`;
      await route.fulfill({ response: answer, body });
    });
    const { seen } = await open(page, "", "", PROD);
    // The routed rule applied, or the row would pass for the wrong reason
    await expect(page.locator("#wrap")).toHaveCSS("overflow", "hidden");
    expect(seen).toEqual([]);
  });

  test("off, #wrap { overflow: hidden }: no warning", async ({ page }) => {
    const { seen } = await open(
      page,
      "#wrap { overflow: hidden }",
      "?sticky=off",
    );
    expect(seen).toEqual([]);
  });

  test("off, then on, #wrap { overflow: hidden }: one warning, after the change", async ({
    page,
  }) => {
    const { seen, settle } = await open(
      page,
      "#wrap { overflow: hidden }",
      "?sticky=off",
    );
    expect(seen).toEqual([]);
    await toggle(page).click();
    await expect.poll(() => seen).toEqual([WARNING("div#wrap.card")]);
    await settle();
    expect(seen).toHaveLength(1);
  });

  test("on, then off, then on, #wrap { overflow: hidden }: two warnings, one at mount and one after it turns on again", async ({
    page,
  }) => {
    const { seen, settle } = await open(page, "#wrap { overflow: hidden }");
    expect(seen).toEqual([WARNING("div#wrap.card")]);
    await toggle(page).click();
    await settle();
    expect(seen).toHaveLength(1);
    await toggle(page).click();
    await expect
      .poll(() => seen)
      .toEqual([WARNING("div#wrap.card"), WARNING("div#wrap.card")]);
  });

  test("on, then a sort, the next page and new rows, #wrap { overflow: hidden }: one warning in all", async ({
    page,
  }) => {
    const { seen, settle } = await open(page, "#wrap { overflow: hidden }");
    await page.getByRole("button", { name: "Name", exact: true }).click();
    await expect(rows(page).first()).toHaveText("Order 01");
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(rows(page).first()).toHaveText("Order 06");
    await page.getByRole("button", { name: "New rows" }).click();
    await expect(rows(page).first()).toHaveText("Order 06");
    await expect(rows(page)).toHaveCount(5);
    await settle();
    expect(seen).toEqual([WARNING("div#wrap.card")]);
  });

  test("on, then #wrap given overflow: hidden after the mount: no warning, though the style holds from then on", async ({
    page,
  }) => {
    const { seen, settle } = await open(page, "");
    await page.addStyleTag({ content: "#wrap { overflow: hidden }" });
    // A change after the mount that the component could react to: a sort, and the header turning off and on is not it
    await page.getByRole("button", { name: "Name", exact: true }).click();
    await expect(rows(page).first()).toHaveText("Order 01");
    await settle();
    expect(seen).toEqual([]);
  });
});

// The production servers' answers as sent, read without a browser, for each of the three apps: one table of the fixed
// orders (CON-02, CON-21, CON-32), no style attribute (CON-03, CON-22, CON-33), the strict policy with a fresh nonce on
// each answer (CON-04, CON-23, CON-34) and the policy listener as the first script (CON-05, CON-24, CON-35)
const COPY = resolve(process.env.SDT_CONSUMER_DIR || "reports/consumer");
const SERVED = [
  {
    name: "the Tailwind 4 app",
    base: PROD,
    dir: ".",
    ids: ["CON-02", "CON-03", "CON-04", "CON-05"],
  },
  {
    name: "the plain app",
    base: PLAIN,
    dir: "plain",
    ids: ["CON-21", "CON-22", "CON-23", "CON-24"],
  },
  {
    name: "the Bootstrap app",
    base: BOOTSTRAP,
    dir: "bootstrap",
    ids: ["CON-32", "CON-33", "CON-34", "CON-35"],
  },
] as const;
const nodes = (n: Tree.Node): Tree.Node[] => [
  n,
  ...("childNodes" in n ? n.childNodes.flatMap(nodes) : []),
];
const elementsOf = (html: string, tag?: string): Tree.Element[] =>
  nodes(parse(html)).filter(
    (n): n is Tree.Element => "tagName" in n && (!tag || n.tagName === tag),
  );
const textOf = (n: Tree.Node): string =>
  nodes(n)
    .filter((x): x is Tree.TextNode => x.nodeName === "#text")
    .map((x) => x.value)
    .join("")
    .trim();
const attrOf = (n: Tree.Element, name: string): string | undefined =>
  n.attrs.find((a) => a.name === name)?.value;
// The list page's caption; its column is sortable (CON-18), so the table's hidden sort sentence follows "Orders"
const CAPTION = "Orders Column names that are buttons sort the table.";
const ORDERS = "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08"
  .split(" ")
  .map((n) => `Order ${n}`);
const NONCE = /'nonce-[\w+/=-]+'/;
const STRICT = [
  "default-src 'self'",
  "script-src 'self' 'nonce-N'",
  "style-src 'self'",
  "style-src-attr 'unsafe-hashes' 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=' 'report-sample'",
].sort();
// The accessibility guide's command, as printed, in the consumer project, whose SvelteKit it reads
test("the accessibility guide's command prints the hash of the policy's allowance", () => {
  const guide = readFileSync(
    new URL("../../docs/accessibility.md", import.meta.url),
    "utf8",
  );
  const command = /```sh\n(grep [\s\S]*?)\n```/.exec(guide)?.[1] ?? "exit 1";
  const hash = execFileSync("sh", ["-c", command], {
    cwd: COPY,
    encoding: "utf8",
  }).trim();
  expect(STRICT.join()).toContain(`'sha256-${hash}'`);
  expect(guide).toContain(`this prints \`${hash}\``);
});

const html = async (request: APIRequestContext, url: string) => {
  const answer = await request.get(url, { headers: { accept: "text/html" } });
  return {
    status: answer.status(),
    csp: answer.headers()["content-security-policy"] ?? "",
    text: await answer.text(),
  };
};
for (const app of SERVED) {
  const [list, style, policy, listener] = app.ids;
  // @spec("CON-02") @spec("CON-21") @spec("CON-32")
  test(`${list}: ${app.name}'s list page, as sent, holds one table named Orders with the 20 fixed rows in order`, async ({
    request,
  }) => {
    const home = await html(request, `${app.base}/`);
    expect(home.status).toBe(200);
    expect(elementsOf(home.text, "table")).toHaveLength(1);
    expect(elementsOf(home.text, "caption").map(textOf)).toEqual([CAPTION]);
    const firstCells = elementsOf(home.text, "tr")
      .filter((row) => (row.parentNode as Tree.Element).tagName === "tbody")
      .map((row) => {
        const cell = row.childNodes.find(
          (c) => "tagName" in c && c.tagName === "td",
        );
        return cell ? textOf(cell) : "";
      });
    expect(firstCells).toEqual(ORDERS);
  });
  // @spec("CON-03") @spec("CON-22") @spec("CON-33")
  test(`${style}: no element of ${app.name}'s list page or 404 page, as a parser reads them, has a style attribute`, async ({
    request,
  }) => {
    for (const path of ["/", "/no-such-page"]) {
      const { text } = await html(request, `${app.base}${path}`);
      expect(
        elementsOf(text)
          .filter((n) => attrOf(n, "style") !== undefined)
          .map((n) => `${path}: <${n.tagName}>`),
      ).toEqual([]);
    }
  });
  // @spec("CON-04") @spec("CON-23") @spec("CON-34")
  test(`${policy}: each HTML answer of ${app.name} carries the strict policy with one fresh nonce in script-src`, async ({
    request,
  }) => {
    const nonces: string[] = [];
    for (const path of ["/", "/", "/no-such-page"]) {
      const { csp } = await html(request, `${app.base}${path}`);
      nonces.push(NONCE.exec(csp)?.[0] ?? "");
      const shape = csp
        .replace(NONCE, "'nonce-N'")
        .split(";")
        .map((d) => d.trim())
        .filter(Boolean)
        .sort();
      expect(shape, path).toEqual(STRICT);
    }
    expect(new Set(nonces).size).toBe(nonces.length);
  });
  // @spec("CON-05") @spec("CON-24") @spec("CON-35")
  test(`${listener}: ${app.name}'s list page loads the listener from its own origin as a plain script, before every other script`, async ({
    request,
  }) => {
    const scripts = elementsOf(
      (await html(request, `${app.base}/`)).text,
      "script",
    );
    const at = scripts.findIndex(
      (n) => attrOf(n, "src") === "/csp-listener.js",
    );
    expect(at).toBeGreaterThanOrEqual(0);
    for (const a of ["async", "defer", "type"])
      expect(attrOf(scripts[at], a), a).toBeUndefined();
    // Only module scripts may come first: they run after the document is parsed, so after the listener
    expect(
      scripts
        .slice(0, at)
        .filter(
          (n) =>
            attrOf(n, "type") !== "module" || attrOf(n, "async") !== undefined,
        )
        .map((n) => n.attrs.map((a) => `${a.name}="${a.value}"`).join(" ")),
    ).toEqual([]);
    const file = await request.get(`${app.base}/csp-listener.js`);
    expect(file.status()).toBe(200);
    await expect(file.text()).resolves.toBe(
      readFileSync(join(COPY, app.dir, "static", "csp-listener.js"), "utf8"),
    );
  });
}

// @spec("CON-14")
test("CON-14: the Tailwind 4 app's production client build holds no fault text and no part of the sticky warning, but faultLine's production line and every code", () => {
  const { texts, warning, unread } = faultTexts(
    readFileSync("src/lib/faults.ts", "utf8"),
  );
  expect(unread).toEqual([]);
  expect(texts.size).toBeGreaterThan(0);
  expect(warning.length).toBeGreaterThan(0);
  const client = join(COPY, ".svelte-kit", "output", "client");
  const bodies = readdirSync(client, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".js"))
    .map((f) => readFileSync(join(client, f), "utf8"));
  expect(bodies.length).toBeGreaterThan(0);
  const all = bodies.join("\n");
  expect(all).toContain("SvelteDT: ");
  expect(
    [...texts.values(), ...warning].filter((t) => all.includes(t)),
  ).toEqual([]);
  // Nor the connection's warning about a short page, whose request is sent in development only (src/lib/connection/answer.ts)
  expect(all).toContain("The answer does not match the request");
  expect(all).not.toContain("may leave out rows");
  expect(
    [...texts.keys()].filter(
      (code) => !new RegExp(`["'\`]${code}["'\`]`).test(all),
    ),
  ).toEqual([]);
});

// @spec("CON-43")
test("CON-43: the Bootstrap app's list page links a stylesheet of its build holding Bootstrap's rules, then the package's, then its own, unlayered", async ({
  request,
}) => {
  const home = await html(request, `${BOOTSTRAP}/`);
  const sheets = await Promise.all(
    elementsOf(home.text, "link")
      .filter((l) => attrOf(l, "rel") === "stylesheet")
      .map(async (l) =>
        (
          await request.get(
            new URL(attrOf(l, "href") ?? "", `${BOOTSTRAP}/`).href,
          )
        ).text(),
      ),
  );
  const ordered = (body: string): boolean => {
    const at = ["--bs-blue:#0d6efd", ".sdt-", ".app td"].map((m) =>
      body.indexOf(m),
    );
    return (
      !body.includes("@layer") &&
      at.every((i, n) => i >= 0 && (n === 0 || i > (at[n - 1] ?? i)))
    );
  };
  expect(sheets.some(ordered)).toBe(true);
});
