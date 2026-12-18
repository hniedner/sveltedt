// THEME-62, THEME-63, THEME-64 and VIEW-05: the stripe and the hover surface (views by URL
// parameter), on the list page (its first page of 25 data rows, LIST-01, one column), and the message rows on the
// table page, which defines no token. The token values are read from the example token set, as VIEW-01 reads them.
import { expect, test, type Page } from "@playwright/test";
import { setValue as value } from "./tokens.ts";
import { channels, computed, contrast, STRIPE } from "./colours.ts";
import { readOnce } from "./exempt.ts";

// The light set's surface and stripe as the page computes them; a test that could not tell them apart proves nothing
async function light(page: Page): Promise<{ surface: string; stripe: string }> {
  const surface = await computed(page, value("--sdt-surface"));
  const stripe = await computed(page, value("--sdt-stripe"));
  expect(surface, "the surface and the stripe differ").not.toBe(stripe);
  return { surface, stripe };
}

// The list page's first page holds 25 rows (LIST-01)
const FIRST_PAGE = 25;
const bodyRows = (page: Page) => page.getByRole("table").locator("tbody tr");
// Each body row's cells' computed backgrounds, top to bottom
const backgrounds = (page: Page) =>
  bodyRows(page).evaluateAll((trs: HTMLTableRowElement[]) =>
    trs.map((tr) =>
      [...tr.cells].map((td) => getComputedStyle(td).backgroundColor),
    ),
  );
// The distinct text colours of the body cells
const texts = (page: Page) =>
  bodyRows(page)
    .locator("td")
    .evaluateAll((tds) => [
      ...new Set(tds.map((td) => getComputedStyle(td).color)),
    ]);
// Each row's one cell: the stripe on the odd rows (1st, 3rd, ...), the surface on the even ones
const pattern = (
  count: number,
  s: { surface: string; stripe: string },
  on = true,
) =>
  Array.from({ length: count }, (_, index) => [
    index % 2 === 0 && on ? s.stripe : s.surface,
  ]);

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(bodyRows(page).first()).toBeVisible();
  // hover is on by default: the pointer rests outside the table
  await page.mouse.move(0, 0);
}
// The pointer over the n-th body row (0-based), checked to have taken effect
async function hoverRow(page: Page, index: number): Promise<void> {
  const cell = bodyRows(page).nth(index).locator("td").first();
  await cell.hover();
  await expect
    .poll(() => cell.evaluate((td) => td.parentElement?.matches(":hover")))
    .toBe(true);
}

type Surfaces = {
  surface: string;
  stripe: string;
  hover: string;
  text: string;
};
const NO_TOKEN: Surfaces = {
  surface: "Canvas",
  stripe: STRIPE,
  hover: "color-mix(in srgb, CanvasText 8%, Canvas)",
  text: "CanvasText",
};
const tokens = (set: "light" | "dark"): Surfaces => ({
  surface: value("--sdt-surface", set),
  stripe: value("--sdt-stripe", set),
  hover: value("--sdt-hover", set),
  text: value("--sdt-text", set),
});
// The expressions as the page computes them; a test that could not tell the three surfaces apart proves nothing
async function resolve(page: Page, expressions: Surfaces): Promise<Surfaces> {
  const [surface, stripe, hover, text] = await Promise.all(
    [
      expressions.surface,
      expressions.stripe,
      expressions.hover,
      expressions.text,
    ].map((expression) => computed(page, expression)),
  );
  expect(
    new Set([surface, stripe, hover]).size,
    "the three surfaces differ",
  ).toBe(3);
  return { surface, stripe, hover, text };
}

// @spec("THEME-62")
test.describe("THEME-62", () => {
  for (const { url, on } of [
    { url: "/", on: true },
    { url: "/?striped=0", on: false },
  ])
    test(`${url}: ${on ? "the odd rows striped" : "no row striped"}, the others the surface`, async ({
      page,
    }) => {
      await open(page, url);
      const s = await light(page);
      await expect
        .poll(() => backgrounds(page))
        .toEqual(pattern(FIRST_PAGE, s, on));
      // The rows' text is the set's, not the page's
      const text = await computed(page, value("--sdt-text"));
      const canvasText = await computed(page, "CanvasText");
      expect(text).not.toBe(canvasText);
      await expect.poll(() => texts(page)).toEqual([text]);
    });
  test("page 2 of 5 rows: the count starts on the page", async ({ page }) => {
    await open(page, "/");
    await page
      .getByRole("combobox", { name: "rows per page" })
      .selectOption("5");
    await expect(bodyRows(page)).toHaveCount(5);
    const first = await bodyRows(page).first().textContent();
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    // Page 2 shows a pattern like page 1's: the read waits for its first row
    await expect(bodyRows(page).first()).not.toHaveText(first ?? "");
    await page.mouse.move(0, 0);
    const s = await light(page);
    await expect.poll(() => backgrounds(page)).toEqual(pattern(5, s));
  });
  for (const url of ["/table.html?rows=0", "/table.html?status=stopped"])
    test(`${url}: the message row's cell shows the surface and the text colour, also under the pointer`, async ({
      page,
    }) => {
      await open(page, url);
      // The page's own text colour differs, so the cell's cannot be inherited from it
      await page.evaluate(() => (document.body.style.color = "rgb(200, 0, 0)"));
      const surface = await computed(page, "Canvas");
      const stripe = await computed(page, STRIPE);
      const text = await computed(page, "CanvasText");
      expect(stripe).not.toBe(surface);
      await expect.poll(() => backgrounds(page)).toEqual([[surface]]);
      await expect.poll(() => texts(page)).toEqual([text]);
      await hoverRow(page, 0);
      await expect(readOnce(() => backgrounds(page))).resolves.toEqual([
        [surface],
      ]);
    });
});

// @spec("THEME-63")
test.describe("THEME-63", () => {
  const ROWS = [
    { url: "/", over: 1, shows: "hover", row: "r2" },
    { url: "/", over: 0, shows: "hover", row: "r1 (striped)" },
    { url: "/?hover=0", over: 1, shows: "surface", row: "r2" },
    { url: "/?hover=0", over: 0, shows: "stripe", row: "r1" },
  ] as const;
  for (const { url, over, shows, row } of ROWS)
    test(`${url}, the pointer over ${row}: its cells show the ${shows}, the other rows are unchanged`, async ({
      page,
    }) => {
      await open(page, url);
      const s = await resolve(page, tokens("light"));
      await hoverRow(page, over);
      const expected = pattern(FIRST_PAGE, s);
      expected[over] = [s[shows]];
      // Without hover the rows stay as they were: one read, after the pointer is over the row
      if (shows === "hover")
        await expect.poll(() => backgrounds(page)).toEqual(expected);
      else
        await expect(readOnce(() => backgrounds(page))).resolves.toEqual(
          expected,
        );
    });
  test("/table.html (three columns, no token), the pointer over r2's last cell: each cell of r2 shows the hover surface; over a header cell: no body row does, the header keeps its background", async ({
    page,
  }) => {
    await open(page, "/table.html");
    const s = await resolve(page, NO_TOKEN);
    const header = page.getByRole("columnheader").first();
    // The header cell's background and its row's, which shows through a transparent cell
    const headerBackground = () =>
      header.evaluate((th) =>
        [th, th.parentElement ?? th].map(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      );
    const before = await headerBackground();
    await header.hover();
    await expect
      .poll(() => header.evaluate((th) => th.matches(":hover")))
      .toBe(true);
    await expect(readOnce(headerBackground)).resolves.toEqual(before);
    await expect(
      readOnce(async () => (await backgrounds(page)).slice(0, 2)),
    ).resolves.toEqual([
      [s.stripe, s.stripe, s.stripe],
      [s.surface, s.surface, s.surface],
    ]);
    const last = bodyRows(page).nth(1).locator("td").last();
    await last.hover();
    await expect
      .poll(() => last.evaluate((td) => td.matches(":hover")))
      .toBe(true);
    await expect
      .poll(async () => (await backgrounds(page)).slice(0, 2))
      .toEqual([
        [s.stripe, s.stripe, s.stripe],
        [s.hover, s.hover, s.hover],
      ]);
  });
  // A touch context matches (hover: none) in each engine
  test.describe("on a device that cannot hover", () => {
    test.use({ hasTouch: true });
    test("the pointer over r2: r2 keeps the surface", async ({ page }) => {
      await open(page, "/");
      await expect
        .poll(() => page.evaluate(() => matchMedia("(hover: none)").matches))
        .toBe(true);
      const s = await resolve(page, tokens("light"));
      await hoverRow(page, 1);
      await expect(readOnce(() => backgrounds(page))).resolves.toEqual(
        pattern(FIRST_PAGE, s),
      );
    });
  });
});

// The surface (r2), the stripe (r1) and the hover surface (r2 under the pointer), the cells' distinct text colours,
// and each background checked opaque
async function shown(page: Page) {
  const read = () =>
    bodyRows(page)
      .locator("td")
      .evaluateAll((tds) =>
        tds.map((td) => {
          const style = getComputedStyle(td);
          return { background: style.backgroundColor, text: style.color };
        }),
      );
  const before = await read();
  await hoverRow(page, 1);
  const after = await read();
  for (const { background } of [...before, ...after])
    expect(channels(background)[3], `${background} is opaque`).toBe(1);
  return {
    surface: before[1].background,
    stripe: before[0].background,
    hover: after[1].background,
    texts: [...new Set([...before, ...after].map(({ text }) => text))],
  };
}

// @spec("THEME-64")
test.describe("THEME-64", () => {
  for (const set of ["light", "dark"] as const)
    test(`the ${set} view: each surface and the text are the set's tokens`, async ({
      page,
    }) => {
      await open(page, `/?tokens=${set}`);
      const s = await resolve(page, tokens(set));
      const { texts, ...surfaces } = await shown(page);
      expect(surfaces).toEqual({
        surface: s.surface,
        stripe: s.stripe,
        hover: s.hover,
      });
      expect(texts).toEqual([s.text]);
    });
  // The page's colour scheme, or a dark page of its own without one (THEME-51's case)
  const PAGES = [
    { name: "light color-scheme", scheme: "light", dark: false },
    { name: "dark color-scheme", scheme: "dark", dark: false },
    { name: "a dark page without color-scheme", scheme: "", dark: true },
  ];
  for (const { name, scheme, dark } of PAGES)
    test(`the no-token view, ${name}: the fallbacks, and body text of at least 4.5 on each`, async ({
      page,
    }) => {
      await open(page, "/?tokens=none");
      await page.evaluate(
        ({ scheme, dark }) => {
          document.documentElement.style.colorScheme = scheme;
          if (dark) {
            document.body.style.backgroundColor = "rgb(17, 17, 17)";
            document.body.style.color = "rgb(238, 238, 238)";
          }
        },
        { scheme, dark },
      );
      const s = await resolve(page, NO_TOKEN);
      const { texts, ...surfaces } = await shown(page);
      expect(surfaces).toEqual({
        surface: s.surface,
        stripe: s.stripe,
        hover: s.hover,
      });
      expect(texts).toEqual([s.text]);
      for (const background of Object.values(surfaces))
        expect(
          contrast(s.text, background),
          `text on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      // The rules paint the body rows only: the region and the table take the page's colours
      const outer = await page.evaluate(() =>
        [".sdt-region", ".sdt-table"].map((selector) => {
          const element = document.querySelector(selector);
          const style = element ? getComputedStyle(element) : null;
          return [
            style?.backgroundColor,
            style?.color === getComputedStyle(document.body).color,
          ];
        }),
      );
      expect(outer).toEqual([
        ["rgba(0, 0, 0, 0)", true],
        ["rgba(0, 0, 0, 0)", true],
      ]);
      // Nor do the caption and the controls (a sort button, a page button, the page-size select): the caption has no
      // background and the text colour of the element it sits in; a control's own surface is none of the three the
      // rules paint
      const rest = await page.evaluate(() =>
        [
          ".sdt-caption",
          ".sdt-th button",
          ".sdt-pager button:not([aria-disabled='true'])",
          ".sdt-pager select",
        ].map((selector) => {
          const element = document.querySelector(selector);
          const parent = element?.parentElement;
          return {
            selector,
            background: element
              ? getComputedStyle(element).backgroundColor
              : "missing",
            inheritsText:
              !!element &&
              !!parent &&
              getComputedStyle(element).color ===
                getComputedStyle(parent).color,
          };
        }),
      );
      expect(rest.map(({ selector }) => selector)).toHaveLength(4);
      expect(rest[0]).toEqual({
        selector: ".sdt-caption",
        background: "rgba(0, 0, 0, 0)",
        inheritsText: true,
      });
      for (const { selector, background } of rest.slice(1)) {
        expect(background, `${selector} is there`).not.toBe("missing");
        expect(
          Object.values(surfaces),
          `${selector}'s own surface`,
        ).not.toContain(background);
      }
    });
});

// The alert, or the first and third rows striped or not, and the second row's cells under the pointer showing the hover surface
// or not
async function expectVariants(
  page: Page,
  url: string,
  shows: { stripe: boolean; hover: boolean } | "alert",
): Promise<void> {
  await page.goto(url);
  if (shows === "alert") {
    await expect(page.getByRole("alert")).toBeVisible();
    return;
  }
  await expect(bodyRows(page).first()).toBeVisible();
  await page.mouse.move(0, 0);
  const s = await resolve(page, tokens("light"));
  const firstCell = async (row: number) => (await backgrounds(page))[row][0];
  await expect
    .poll(() => firstCell(0))
    .toBe(shows.stripe ? s.stripe : s.surface);
  // The stripe is on the first and the third row, so the third is read too
  await expect
    .poll(() => firstCell(2))
    .toBe(shows.stripe ? s.stripe : s.surface);
  await hoverRow(page, 1);
  // Without hover the row stays as it was: one read, after the pointer is over it
  if (shows.hover) await expect.poll(() => firstCell(1)).toBe(s.hover);
  else await expect(readOnce(() => firstCell(1))).resolves.toBe(s.surface);
}

// @spec("VIEW-05")
test.describe("VIEW-05, the list page passes striped and hover from its URL", () => {
  const ROWS: {
    url: string;
    shows: Parameters<typeof expectVariants>[2];
  }[] = [
    { url: "/", shows: { stripe: true, hover: true } },
    { url: "/?striped=0", shows: { stripe: false, hover: true } },
    { url: "/?striped", shows: { stripe: true, hover: true } },
    { url: "/?striped=1", shows: { stripe: true, hover: true } },
    { url: "/?hover=0", shows: { stripe: true, hover: false } },
    { url: "/?hover", shows: { stripe: true, hover: true } },
    { url: "/?striped=true", shows: "alert" },
    { url: "/?hover=yes", shows: "alert" },
  ];
  for (const { url, shows } of ROWS)
    test(url, async ({ page }) => {
      await expectVariants(page, url, shows);
    });
});

// @spec("VIEW-02")
test.describe("VIEW-02, the list page passes density, cellBorders and orderColumn from its URL", () => {
  // VIEW-02 reads the table's classes: the page's one column shares only row edges, which carry the row divider with
  // or without cellBorders; THEME-19 and THEME-36 read the padding and the borders. The two alerts share their text:
  // the URL tells them apart. The names are fixed class names, so they need no escaping
  const has = (name: string) => new RegExp(`(^|\\s)${name}(\\s|$)`);
  const shows = (compact: boolean, borders: boolean) => ({ compact, borders });
  const ROWS = [
    { url: "/?density=compact", shows: shows(true, false) },
    { url: "/?cellBorders", shows: shows(false, true) },
    { url: "/?cellBorders=1", shows: shows(false, true) },
    { url: "/?density=compact&cellBorders", shows: shows(true, true) },
    { url: "/?density=dense", shows: "alert" },
    { url: "/?cellBorders=true", shows: "alert" },
    { url: "/?orderColumn=yes", shows: "alert" },
    { url: "/", shows: shows(false, false) },
  ];
  for (const { url, shows: expected } of ROWS)
    test(url, async ({ page }) => {
      await page.goto(`${url}${url.includes("?") ? "&" : "?"}tokens=light`);
      const alert = page.getByRole("alert");
      const table = page.getByRole("table");
      await expect(alert.or(table)).toBeVisible();
      if (typeof expected === "string") {
        await expect(alert).toHaveCount(1);
        await expect(table).toHaveCount(0);
        return;
      }
      await expect(alert).toHaveCount(0);
      for (const [name, on] of [
        ["sdt-compact", expected.compact],
        ["sdt-cell-borders", expected.borders],
      ] as const)
        if (on) await expect(table).toHaveClass(has(name));
        else await expect(table).not.toHaveClass(has(name));
    });
});

// Each edge two of the header cells and the cells of r1 to r3 share, as "row.column side", with the wider of the two
// sides that draw a border (a style but none or hidden, a width above 0): its width in px and its colour; null where
// neither does. The table page's three columns; the inline end is the right side, or the left under rtl
async function sharedEdges(page: Page) {
  return page.getByRole("table").evaluate((table) => {
    const rows = [
      ...table.querySelectorAll(":scope > thead > tr"),
      ...[...table.querySelectorAll(":scope > tbody > tr")].slice(0, 3),
    ];
    const grid = rows.map((tr) => [...tr.children]);
    const [end, start] =
      getComputedStyle(table).direction === "rtl"
        ? ["left", "right"]
        : ["right", "left"];
    const side = (cell: Element, name: string) => {
      const style = getComputedStyle(cell);
      return {
        width: parseFloat(style.getPropertyValue(`border-${name}-width`)),
        colour: style.getPropertyValue(`border-${name}-color`),
        drawn: !["none", "hidden"].includes(
          style.getPropertyValue(`border-${name}-style`),
        ),
      };
    };
    const edge = (a: Element, aSide: string, b: Element, bSide: string) => {
      const sides = [side(a, aSide), side(b, bSide)].filter(
        (s) => s.drawn && s.width > 0,
      );
      const widest = sides.toSorted((x, y) => y.width - x.width)[0];
      return widest ? { width: widest.width, colour: widest.colour } : null;
    };
    const edges: Record<string, { width: number; colour: string } | null> = {};
    grid.forEach((cells, row) =>
      cells.forEach((cell, column) => {
        const next = cells[column + 1];
        if (next)
          edges[`${row}.${column} inline-end`] = edge(cell, end, next, start);
        const below = grid[row + 1]?.[column];
        if (below)
          edges[`${row}.${column} block-end`] = edge(
            cell,
            "bottom",
            below,
            "top",
          );
      }),
    );
    return {
      names: rows.map((tr) => tr.children[0]?.textContent?.trim()),
      edges,
    };
  });
}
const between = <T>(edges: Record<string, T>) =>
  Object.entries(edges).filter(([name]) => name.endsWith("inline-end"));

// @spec("THEME-36")
test.describe("THEME-36", () => {
  for (const dir of ["ltr", "rtl"] as const)
    test(`${dir}, cellBorders: each edge two cells share has a border of at least 1 px in a visible colour`, async ({
      page,
    }) => {
      await open(page, "/table.html?cellBorders");
      await page.evaluate((d) => (document.documentElement.dir = d), dir);
      await expect(page.getByRole("table")).toHaveCSS("direction", dir);
      const { names, edges } = await sharedEdges(page);
      expect(names).toEqual(["Name", "Beta", "Gamma", "Item 03"]);
      // Three columns over the header and r1 to r3: 4 rows of 2 edges between columns, 3 rows of 3 between rows
      expect(Object.keys(edges)).toHaveLength(17);
      for (const [name, found] of Object.entries(edges)) {
        expect(found, name).not.toBeNull();
        expect(found?.width, name).toBeGreaterThanOrEqual(1);
        expect(channels(found?.colour ?? "")[3], name).toBeGreaterThan(0);
      }
    });
  test("cellBorders: the edges between columns take --sdt-border", async ({
    page,
  }) => {
    await open(page, "/table.html?cellBorders");
    await page
      .getByRole("table")
      .evaluate((table: HTMLElement) =>
        table.style.setProperty("--sdt-border", "rgb(200, 0, 0)"),
      );
    const { edges } = await sharedEdges(page);
    expect(between(edges).map(([, found]) => found?.colour)).toEqual(
      Array(8).fill("rgb(200, 0, 0)"),
    );
  });
  test("without cellBorders: the edges between columns have none", async ({
    page,
  }) => {
    await open(page, "/table.html");
    const { edges } = await sharedEdges(page);
    expect(between(edges)).toHaveLength(8);
    for (const [name, found] of between(edges)) expect(found, name).toBeNull();
  });
});
