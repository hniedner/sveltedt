// The full page's views by URL parameter, its rows, its sticky Name column, its direction and its policy (spec/site.md
// section 6: FULL-03 to FULL-07), on site/full.html: the second fixed list (site/src/full-list.ts) with every feature
// on, a box and a details column before Name. FULL-03's row `?orderColumn` comes with that prop (#720).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { computed } from "./colours.ts";
import { listOf, open } from "./csp.ts";
import { tokensOn, values } from "./tokens.ts";
import { fullList } from "../src/full-list.ts";

const light = exampleSets(
  readFileSync(join(import.meta.dirname, "..", "..", TOKEN_SET), "utf8"),
).light;
const token = (name: string): string => {
  const found = light.get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the light set`);
  return found;
};
// A length as the page computes it, in CSS px
const px = (page: Page, length: string) =>
  page.evaluate((value) => {
    const element = document.createElement("div");
    element.style.width = value;
    document.body.append(element);
    const result = parseFloat(getComputedStyle(element).width);
    element.remove();
    return result;
  }, length);

const region = (page: Page) =>
  page.getByRole("region", { name: "Trees table" });
const bodyRows = (page: Page) => page.locator("table tbody tr");
// A body row's cell of a data column: the box and details columns come first
const cellOf = (page: Page, row: number, column: "name" | "code" | "date") =>
  bodyRows(page)
    .nth(row)
    .locator(":scope > td, :scope > th")
    .nth({ name: 2, code: 3, date: 4 }[column]);
// The ids of the body rows shown, top to bottom, read from their Date (each day is one row's)
const shownIds = (page: Page) =>
  bodyRows(page)
    .locator(":scope > :last-child")
    .allTextContents()
    .then((dates) =>
      dates.map(
        (date) => fullList.find((row) => row.date === date.trim())?.id ?? date,
      ),
    );
const unknownText = (page: Page) => page.getByText(/^\s*Unknown \w+ value:/);
const style = (cell: Locator, property: string) =>
  cell.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name),
    property,
  );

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
const VARIANTS = "/full.html?density=compact&striped&cellBorders";

// @spec("FULL-03")
test.describe("FULL-03, the full page takes the tokens, the density and the variants from its URL", () => {
  for (const row of TOKEN_ROWS)
    test(`${row.url}: the token set's values (VIEW-01)`, async ({ page }) => {
      await page.goto(row.url);
      await drawn(page, "table");
      expect(await tokensOn(page)).toEqual(row.expected);
    });

  test(`${VARIANTS}: the compact padding, the stripe and the borders (VIEW-02)`, async ({
    page,
  }) => {
    await page.goto(VARIANTS);
    await drawn(page, "table");
    // hover is on by default: the pointer rests outside the table
    await page.mouse.move(0, 0);
    const code = [cellOf(page, 0, "code"), cellOf(page, 1, "code")];
    // The compact padding of THEME-19, from its own tokens
    const block = await px(page, token("--sdt-compact-cell-padding-block"));
    const inline = await px(page, token("--sdt-compact-cell-padding-inline"));
    expect(
      await Promise.all(
        ["top", "right", "bottom", "left"].map(async (side) =>
          parseFloat(await style(code[0], `padding-${side}`)),
        ),
      ),
    ).toEqual([block, inline, block, inline]);
    // The stripe of THEME-62 on the first row, the surface on the second
    const stripe = await computed(page, token("--sdt-stripe"));
    const surface = await computed(page, token("--sdt-surface"));
    expect(stripe).not.toBe(surface);
    expect([
      await style(code[0], "background-color"),
      await style(code[1], "background-color"),
    ]).toEqual([stripe, surface]);
    // The borders of THEME-36: Code's cell has a drawn border of at least 1 px on its inline end and its block end
    for (const side of ["right", "bottom"]) {
      expect(await style(code[0], `border-${side}-style`)).not.toBe("none");
      expect(
        parseFloat(await style(code[0], `border-${side}-width`)),
      ).toBeGreaterThanOrEqual(1);
    }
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
      expect(await shownIds(page)).toEqual(ids);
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
    expect(await shownIds(page)).toEqual(["r1", "r2", "r3", "r4"]);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    expect(errors).toEqual(["SvelteDT: limitNotInSizes"]);
  });
});

// The `dir` attribute of the page's html element, null when it has none
const dirOf = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute("dir"));

// @spec("FULL-07")
test.describe("FULL-07, the full page takes its direction from its URL", () => {
  for (const [url, dir] of [
    ["/full.html?dir=rtl", "rtl"],
    ["/full.html", null],
  ] as const)
    test(`${url}: the table, and ${dir === null ? "no dir attribute" : `dir ${dir}`}`, async ({
      page,
    }) => {
      await page.goto(url);
      await drawn(page, "table");
      expect(await dirOf(page)).toBe(dir);
    });

  test('/full.html?dir=rlt: "Unknown dir value: rlt", no table and no dir', async ({
    page,
  }) => {
    await page.goto("/full.html?dir=rlt");
    await expect(unknownText(page)).toHaveText("Unknown dir value: rlt");
    await expect(page.locator("table")).toHaveCount(0);
    expect(await dirOf(page)).toBeNull();
  });
});

// @spec("FULL-05")
test.describe("FULL-05, the full page's Name column is sticky", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("at 320 px the region scrolled to its end: Name keeps its offset after the box and details columns, Date moves", async ({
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
  const ROWS: [string, Drawn][] = [
    ...TOKEN_ROWS.map(({ url }): [string, Drawn] => [url, "table"]),
    [VARIANTS, "table"],
    ["/full.html?hover=yes", "alert"],
    ["/full.html?tokens=sepia", "text"],
    ["/full.html?rows=none", "empty"],
    ["/full.html?pageSize=3&page=2", "table"],
    ["/full.html?pageSize=3", "table"],
    ["/full.html?rows=some", "text"],
    ["/full.html?pageSize=4", "pager alert"],
    ["/full.html?dir=rtl", "table"],
    ["/full.html?dir=rlt", "text"],
  ];
  for (const [url, what] of ROWS)
    test(url, async ({ page }) => {
      await open(page, url);
      await drawn(page, what);
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
    });
});
