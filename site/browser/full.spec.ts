// The full page's views by URL parameter, its rows, its sticky Name column, its states, its direction, its spacing
// view, its policy and its sticky header (FULL-03 to FULL-09, FULL-16), on site/full.html:
// the second fixed list (site/src/full-list.ts) with every feature on, a box and a details column before Name.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { computed } from "./colours.ts";
import { expectNoPolicyBreak, listOf, open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { openPaused } from "./forced.ts";
import { settled } from "./reads.ts";
import { tokensOn, values } from "./tokens.ts";
import { expectCompactStripeBorders, token } from "./view-checks.ts";
import { fullList } from "../src/full-list.ts";
import { expectSpacing, spacingOf } from "./spacing.ts";

const region = (page: Page) =>
  page.getByRole("region", { name: "Trees table" });
const bodyRows = (page: Page) => page.locator("table tbody tr");
// A body row's cell of a data column: the box and details columns come first
const cellOf = (page: Page, row: number, column: "name" | "code" | "date") =>
  bodyRows(page)
    .nth(row)
    .locator(":scope > td, :scope > th")
    .nth({ name: 2, code: 3, date: 4 }[column]);
// The ids of the body rows shown, top to bottom, read from their Date (each day is one row's), the date being the
// cell's first word: the cell actions follow it (FULL-15)
const shownIds = (page: Page) =>
  bodyRows(page)
    .locator(":scope > :last-child")
    .allTextContents()
    .then((dates) =>
      dates.map((text) => {
        const date = text.trim().split(/\s/)[0];
        return fullList.find((row) => row.date === date)?.id ?? date;
      }),
    );
const unknownText = (page: Page) => page.getByText(/^\s*Unknown \w+ value:/);
// What each URL of FULL-03 and FULL-04 shows once it is drawn: the table, the table's alert, the pager's alert, the
// unknown-value text or the empty message
type Drawn = "table" | "alert" | "pager alert" | "text" | "empty";
async function drawn(page: Page, what: Drawn): Promise<void> {
  if (what === "table")
    await expect(bodyRows(page).first().locator("td").first()).toBeVisible();
  else if (what === "alert")
    await expect(page.getByRole("alert")).toHaveText(
      "This table cannot be shown.",
    );
  else if (what === "pager alert")
    await expect(page.getByRole("alert")).toHaveText(
      "Page navigation cannot be shown.",
    );
  else if (what === "text") await expect(unknownText(page)).toBeVisible();
  else await expect(page.getByText("No data.")).toBeVisible();
}

const TOKEN_ROWS = [
  { url: "/full.html", expected: values("light") },
  { url: "/full.html?tokens=dark", expected: values("dark") },
  { url: "/full.html?tokens=none", expected: values("none") },
];
const ORDER_COLUMN = "/full.html?orderColumn";
const VARIANTS = "/full.html?density=compact&striped&cellBorders";
const STICKY = "/full.html?stickyHeader";

// @spec("FULL-03")
test.describe("FULL-03, the full page takes the tokens, the density and the variants from its URL", () => {
  for (const row of TOKEN_ROWS)
    test(`${row.url}: the token set's values (VIEW-01)`, async ({ page }) => {
      await page.goto(row.url);
      await drawn(page, "table");
      await expect.poll(() => tokensOn(page)).toEqual(row.expected);
    });

  test(`${VARIANTS}: the compact padding, the stripe and the borders (THEME-19, THEME-62, THEME-36)`, async ({
    page,
  }) => {
    await page.goto(VARIANTS);
    await drawn(page, "table");
    // hover is on by default: the pointer rests outside the table
    await page.mouse.move(0, 0);
    await expectCompactStripeBorders(page, [
      cellOf(page, 0, "code"),
      cellOf(page, 1, "code"),
    ]);
  });

  test("/full.html?orderColumn, then Name: the rank 1 surface on Name's body cells (THEME-25)", async ({
    page,
  }) => {
    await page.goto(ORDER_COLUMN);
    await drawn(page, "table");
    const header = page.getByRole("columnheader", { name: /^Name/ });
    await header.getByRole("button", { name: /^Name/ }).click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    // The pointer rests outside the table: hover is on by default, and the rank outranks the stripe
    await page.mouse.move(0, 0);
    const rank1 = await computed(page, token("--sdt-sorted-1"));
    await expect
      .poll(() => computed(page, token("--sdt-surface")))
      .not.toBe(rank1);
    await expect
      .poll(async () => [
        ...new Set(
          await bodyRows(page).evaluateAll((trs) =>
            trs.map(
              (tr) =>
                getComputedStyle(
                  tr.querySelectorAll(":scope > td, :scope > th")[2],
                ).backgroundColor,
            ),
          ),
        ),
      ])
      .toEqual([rank1]);
  });

  test("/full.html?hover=yes: the alert of THEME-61 (VIEW-05)", async ({
    page,
  }) => {
    await page.goto("/full.html?hover=yes");
    await drawn(page, "alert");
    await expect(page.locator("table")).toHaveCount(0);
  });

  test('/full.html?tokens=sepia: "Unknown tokens value: sepia", and no table (VIEW-03)', async ({
    page,
  }) => {
    await page.goto("/full.html?tokens=sepia");
    await expect(unknownText(page)).toHaveText("Unknown tokens value: sepia");
    await expect(page.locator("table")).toHaveCount(0);
  });
});

// @spec("FULL-04")
test.describe("FULL-04, the full page shows the rows its rows, pageSize and page parameters ask for", () => {
  test("/full.html?rows=none: the empty message", async ({ page }) => {
    await page.goto("/full.html?rows=none");
    await drawn(page, "empty");
    await expect(bodyRows(page)).toHaveCount(1);
  });

  for (const [url, ids] of [
    ["/full.html?pageSize=3&page=2", ["r4", "r5", "r6"]],
    ["/full.html?pageSize=3", ["r1", "r2", "r3"]],
  ] as const)
    test(`${url}: ${ids.join(", ")}`, async ({ page }) => {
      await page.goto(url);
      await drawn(page, "table");
      await expect.poll(() => shownIds(page)).toEqual(ids);
    });

  test('/full.html?rows=some: "Unknown rows value: some", and no table', async ({
    page,
  }) => {
    await page.goto("/full.html?rows=some");
    await expect(unknownText(page)).toHaveText("Unknown rows value: some");
    await expect(page.locator("table")).toHaveCount(0);
  });

  test("/full.html?pageSize=4: r1 to r4, the pager's alert and its console line", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/full.html?pageSize=4");
    await drawn(page, "pager alert");
    await expect.poll(() => shownIds(page)).toEqual(["r1", "r2", "r3", "r4"]);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    expect(errors).toEqual(["SvelteDT: limitNotInSizes"]);
  });
});

// The `dir` attribute of the page's html element, null when it has none
const dirOf = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute("dir"));

// @spec("FULL-08")
test.describe("FULL-08, the full page takes its direction from its URL", () => {
  for (const [url, dir] of [
    ["/full.html?dir=rtl", "rtl"],
    ["/full.html", null],
  ] as const)
    test(`${url}: the table, and ${dir === null ? "no dir attribute" : `dir ${dir}`}`, async ({
      page,
    }) => {
      await page.goto(url);
      await drawn(page, "table");
      await expect.poll(() => dirOf(page)).toBe(dir);
    });

  test('/full.html?dir=rlt: "Unknown dir value: rlt", no table and no dir', async ({
    page,
  }) => {
    await page.goto("/full.html?dir=rlt");
    await expect(unknownText(page)).toHaveText("Unknown dir value: rlt");
    await expect(page.locator("table")).toHaveCount(0);
    await settled(page);
    await expect(readOnce(() => dirOf(page))).resolves.toBeNull();
  });
});

// @spec("FULL-09")
test.describe("FULL-09, the full page links the spacing stylesheet while its URL has spacing", () => {
  test("/full.html?spacing: the WCAG spacing values", async ({ page }) => {
    await page.goto("/full.html?spacing");
    await drawn(page, "table");
    await expectSpacing(page);
  });

  test("/full.html: no spacing", async ({ page }) => {
    await page.goto("/full.html");
    await drawn(page, "table");
    const { f, letter, linked } = await spacingOf(page);
    expect(Math.abs(letter - 0.12 * f)).toBeGreaterThan(0.5);
    expect(linked).toBe(false);
  });
});

// @spec("FULL-05")
test.describe("FULL-05, the full page's Name column is sticky", () => {
  // The box, the details and Name together take 230 px: at 320 px that is more than 70 % of the width, so they let go
  test.use({ viewport: { width: 400, height: 640 } });
  test("at 400 px the region scrolled to its end: Name keeps its offset after the box and details columns, Date moves", async ({
    page,
  }) => {
    await page.goto("/full.html");
    await drawn(page, "table");
    const scroller = region(page);
    const [scrollWidth, clientWidth] = await scroller.evaluate((element) => [
      element.scrollWidth,
      element.clientWidth,
    ]);
    expect(scrollWidth).toBeGreaterThan(clientWidth);
    // Each cell's left edge from the region's inner left edge
    const lefts = (cells: Locator[]) =>
      Promise.all(
        cells.map((cell) =>
          cell.evaluate((element) => {
            const box = element
              .closest('[role="region"]')
              ?.getBoundingClientRect();
            const inner =
              (box?.left ?? 0) +
              (element.closest('[role="region"]')?.clientLeft ?? 0);
            return element.getBoundingClientRect().left - inner;
          }),
        ),
      );
    const header = page.locator("table thead tr").first().locator("th");
    // The box and details columns' widths together, before Name
    const controls = await header
      .nth(0)
      .evaluate(
        (box) =>
          box.getBoundingClientRect().width +
          (box.nextElementSibling?.getBoundingClientRect().width ?? 0),
      );
    const name = [
      header.nth(2),
      cellOf(page, 0, "name"),
      cellOf(page, 5, "name"),
    ];
    const date = [header.nth(4), cellOf(page, 0, "date")];
    const dateBefore = await lefts(date);
    await scroller.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await expect
      .poll(() =>
        scroller.evaluate(
          (element) => element.scrollLeft + element.clientWidth,
        ),
      )
      .toBeGreaterThanOrEqual(scrollWidth - 1);
    for (const left of await lefts(name))
      expect(Math.abs(left - controls)).toBeLessThanOrEqual(1);
    const dateAfter = await lefts(date);
    dateAfter.forEach((left, index) =>
      expect(left).toBeLessThan((dateBefore[index] ?? 0) - 1),
    );
  });
});

// @spec("FULL-06")
test.describe("FULL-06, no policy violation on the full page's URLs", () => {
  // The row's last step, where the URL has one that makes the component draw something new (FULL-03's press on Name,
  // FULL-16's scroll past the table's top, in the viewport FULL-16 uses)
  const sortName = async (page: Page) => {
    await page
      .getByRole("columnheader", { name: /^Name/ })
      .getByRole("button", { name: /^Name/ })
      .click();
    await expect(
      page.getByRole("columnheader", { name: /^Name/ }),
    ).toHaveAttribute("aria-sort", "ascending");
  };
  const scrollStuck = async (page: Page) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    const to = await page.evaluate(
      () =>
        Math.round(
          document.querySelector("table")!.getBoundingClientRect().top +
            scrollY,
        ) + 200,
    );
    await page.evaluate((top) => scrollTo(0, top), to);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(to, 0);
    await expect
      .poll(() =>
        page
          .locator("table thead th")
          .first()
          .evaluate((cell) => Math.abs(cell.getBoundingClientRect().top)),
      )
      .toBeLessThanOrEqual(1);
  };
  const ROWS: [string, Drawn, ((page: Page) => Promise<void>)?][] = [
    ...TOKEN_ROWS.map(({ url }): [string, Drawn] => [url, "table"]),
    [VARIANTS, "table"],
    [ORDER_COLUMN, "table", sortName],
    ["/full.html?hover=yes", "alert"],
    ["/full.html?tokens=sepia", "text"],
    ["/full.html?rows=none", "empty"],
    ["/full.html?pageSize=3&page=2", "table"],
    ["/full.html?pageSize=3", "table"],
    ["/full.html?rows=some", "text"],
    ["/full.html?pageSize=4", "pager alert"],
    ["/full.html?dir=rtl", "table"],
    ["/full.html?dir=rlt", "text"],
    ["/full.html?spacing", "table"],
    [STICKY, "table", scrollStuck],
    ["/full.html?stickyHeader=0", "table", scrollStuck],
  ];
  for (const [url, what, step] of ROWS)
    test(url, async ({ page }) => {
      await open(page, url);
      await drawn(page, what);
      await step?.(page);
      await expectNoPolicyBreak(page);
    });
});

// FULL-07: the page clock is installed and paused before the page loads, so "6 seconds" is exact (openPaused)
const progress = (page: Page) => page.locator("[data-sdt-progress]");
const status = (page: Page) => page.getByRole("status");
const named = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

// The policy read after the row's last step: empty
async function expectNoViolation(page: Page): Promise<void> {
  // The page's clock is paused, so no frame comes: run it, so a violation's event (a later task) has arrived
  await page.clock.runFor(50);
  const list = await listOf(page);
  expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
}

// @spec("FULL-07")
test.describe("FULL-07, the full page shows the table's loading and stopped states by its status parameter", () => {
  // The indicator appears once the table has been loading for 1 second (STATE-09), so the row's first view is read at
  // 1 second of the page clock, 5 seconds before "Still loading" (STATE-12)
  test("/full.html?status=loading, the clock run 1 second: the progress indicator and no body row; no Still loading yet", async ({
    page,
  }) => {
    await openPaused(page, "/full.html?status=loading");
    await page.clock.runFor(1000);
    await expect(progress(page)).toHaveCount(1);
    await expect(page.locator("table tbody tr")).toHaveCount(0);
    await expect(page.getByText("Still loading")).toHaveCount(0);
    await expectNoViolation(page);
  });

  test("/full.html?status=loading, then the clock run 6 seconds: the progress indicator, Still loading and Cancel", async ({
    page,
  }) => {
    await openPaused(page, "/full.html?status=loading");
    await page.clock.runFor(6000);
    await expect(progress(page)).toHaveCount(1);
    await expect(status(page)).toContainText("Still loading");
    await expect(named(page, "Cancel")).toBeVisible();
    await expectNoViolation(page);
  });

  test("/full.html?status=stopped: the stopped message and Try again", async ({
    page,
  }) => {
    await openPaused(page, "/full.html?status=stopped");
    await expect(
      page.locator("table").getByText("Loading stopped"),
    ).toBeVisible();
    await expect(named(page, "Try again")).toBeVisible();
    await expectNoViolation(page);
  });

  test('/full.html?status=ready: "Unknown status value: ready", and no table', async ({
    page,
  }) => {
    await openPaused(page, "/full.html?status=ready");
    await expect(unknownText(page)).toHaveText("Unknown status value: ready");
    await expect(page.locator("table")).toHaveCount(0);
    await expectNoViolation(page);
  });
});

// @spec("FULL-16")
test.describe("FULL-16, the full page's header is sticky while its URL has stickyHeader", () => {
  test.use({ viewport: { width: 1280, height: 600 } });
  // The window scrolled so that the table's top lies 200 px above the viewport top, once the document is shown to
  // scroll that far; the scroll position polled until it is there
  async function scrollPast(page: Page, url: string): Promise<void> {
    await page.goto(url);
    await drawn(page, "table");
    // Whole px, so that an engine's rounding of the scroll position cannot miss the target
    const [tableTop, room] = await page.evaluate(() => [
      Math.round(
        document.querySelector("table")!.getBoundingClientRect().top + scrollY,
      ),
      document.documentElement.scrollHeight - innerHeight,
    ]);
    expect(
      room,
      "could not check: the document does not scroll past the table's top",
    ).toBeGreaterThan(tableTop + 200);
    await page.evaluate((to) => scrollTo(0, to), tableTop + 200);
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeCloseTo(tableTop + 200, 0);
  }
  // The header cells' top edges from the viewport top: the largest distance from it and the largest top (the cell
  // lowest on screen); with no header cell both are NaN, which no bound below passes
  const headerTops = (page: Page) =>
    page
      .locator("table thead tr")
      .first()
      .locator("th")
      .evaluateAll((cells) =>
        cells.map((cell) => cell.getBoundingClientRect().top),
      )
      .then((tops) =>
        tops.length === 0
          ? { furthest: NaN, highest: NaN }
          : {
              furthest: Math.max(...tops.map(Math.abs)),
              highest: Math.max(...tops),
            },
      );
  const expectStuck = (page: Page) =>
    expect
      .poll(() => headerTops(page).then(({ furthest }) => furthest))
      .toBeLessThanOrEqual(1);

  test("/full.html?stickyHeader: the header stuck at the viewport top over the rows under it, the region no scroller", async ({
    page,
  }) => {
    await scrollPast(page, STICKY);
    await expectStuck(page);
    // The first body row whose top lies at or below the header's bottom, by its Date, each day being one row's (the
    // cell actions follow it, FULL-15)
    await expect
      .poll(async () => {
        const date = await page.evaluate(() => {
          const bottom = document
            .querySelector("thead th")
            ?.getBoundingClientRect().bottom;
          if (bottom === undefined) return undefined;
          const row = [...document.querySelectorAll("tbody > tr")].find(
            (tr) => tr.getBoundingClientRect().top >= bottom - 1,
          );
          return row?.lastElementChild?.textContent?.trim().split(/\s/)[0];
        });
        return fullList.find((row) => row.date === date)?.id ?? "none";
      })
      .toMatch(/^r(?!1$)\d+$/);
    // The topmost element at the centre of Name's header cell lies in the header
    await expect
      .poll(() =>
        page
          .locator("table thead tr")
          .first()
          .locator("th")
          .nth(2)
          .evaluate((cell) => {
            const box = cell.getBoundingClientRect();
            const top = document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            );
            return Boolean(top?.closest("thead"));
          }),
      )
      .toBe(true);
    await expect(region(page)).toHaveCSS("overflow-x", "visible");
  });

  test("/full.html?stickyHeader=0: any value turns the sticky header on", async ({
    page,
  }) => {
    await scrollPast(page, "/full.html?stickyHeader=0");
    await expectStuck(page);
  });

  test("/full.html: the header scrolled out of view with the table", async ({
    page,
  }) => {
    await scrollPast(page, "/full.html");
    await expect
      .poll(() => headerTops(page).then(({ highest }) => highest))
      .toBeLessThan(-1);
  });
});
