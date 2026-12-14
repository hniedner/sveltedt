// THEME-25 and THEME-41 (spec/table.md section 18): the sorted-column surface of each rank and the one opaque surface
// of every body cell with the selected and sorted-column surfaces added, on the full page (site/src/full.ts, which
// takes `orderColumn` from its URL). The token values are read from the example token set, as full.spec.ts reads them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { channels, computed, contrast, STRIPE } from "./colours.ts";

const sets = exampleSets(
  readFileSync(join(import.meta.dirname, "..", "..", TOKEN_SET), "utf8"),
);
const value = (name: string, set: "light" | "dark" = "light"): string => {
  const found = sets[set].get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the ${set} set`);
  return found;
};

// The no-token fallbacks (PROVISIONAL percentages of CanvasText in Canvas for ranks 1, 2 and 3 or later; one place to
// change them)
const RANK_PERCENT = [7, 6.5, 6] as const;
const NO_TOKEN = {
  surface: "Canvas",
  stripe: STRIPE,
  hover: "color-mix(in srgb, CanvasText 8%, Canvas)",
  ranks: RANK_PERCENT.map(
    (percent) => `color-mix(in srgb, CanvasText ${percent}%, Canvas)`,
  ),
  selected: "color-mix(in srgb, CanvasText 10%, Canvas)",
  text: "CanvasText",
  selectedText: "CanvasText",
};

const bodyRows = (page: Page) => page.locator("table tbody tr");
// A body row's cell of a data column: the box and details columns come first
const COLUMN = { name: 2, code: 3, date: 4 } as const;
type Column = keyof typeof COLUMN;
const cell = (row: Locator, column: Column) =>
  row.locator(":scope > td, :scope > th").nth(COLUMN[column]);
const rowOf = (page: Page, id: string) =>
  bodyRows(page).filter({
    has: page.getByRole("checkbox", { name: `Select ${id}`, exact: true }),
  });
const backgroundOf = (element: Locator) =>
  element.evaluate((e) => getComputedStyle(e).backgroundColor);
const colourOf = (element: Locator) =>
  element.evaluate((e) => getComputedStyle(e).color);

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(bodyRows(page).first().locator("td").first()).toBeVisible();
  await page.mouse.move(0, 0);
}
// Presses a column's sort button, with Shift to add it to the sort, and waits for the button's description to say
// ascending (only the lead column's header carries aria-sort)
async function sortBy(page: Page, name: string, shift = false): Promise<void> {
  const button = page
    .getByRole("columnheader", { name: new RegExp(`^${name}`) })
    .getByRole("button", { name: new RegExp(`^${name}`) });
  await button.click({ modifiers: shift ? ["Shift"] : [] });
  await expect(button).toHaveAccessibleDescription(/ascending/i);
}
const sortByNameCodeDate = async (page: Page): Promise<void> => {
  await sortBy(page, "Name");
  await sortBy(page, "Code", true);
  await sortBy(page, "Date", true);
};
async function overRow(row: Locator): Promise<void> {
  await cell(row, "code").hover();
  await expect
    .poll(() => row.evaluate((tr) => tr.matches(":hover")))
    .toBe(true);
}
const opaque = (colour: string): void =>
  expect(channels(colour)[3], `${colour} is opaque`).toBe(1);

// @spec("THEME-25")
test.describe("THEME-25", () => {
  const ROWS = [
    {
      url: "/full.html?orderColumn&striped=0&hover=0",
      sort: ["Name"],
      shows: ["rank1", "surface", "surface"],
    },
    {
      url: "/full.html?orderColumn&striped=0&hover=0",
      sort: ["Name", "Code", "Date"],
      shows: ["rank1", "rank2", "rank3"],
    },
    // Guards: pass before the prop is read, and keep the surface where nothing is to be painted
    {
      url: "/full.html?orderColumn&striped=0&hover=0",
      sort: [],
      shows: ["surface", "surface", "surface"],
    },
    {
      url: "/full.html?striped=0&hover=0",
      sort: ["Name"],
      shows: ["surface", "surface", "surface"],
    },
  ] as const;
  for (const { url, sort, shows } of ROWS)
    test(`${url}, sort ${sort.join(", then ") || "[]"}: Name, Code, Date show ${shows.join(", ")}`, async ({
      page,
    }) => {
      await open(page, url);
      for (const [index, name] of sort.entries())
        await sortBy(page, name, index > 0);
      await page.mouse.move(0, 0);
      const colours = {
        surface: await computed(page, value("--sdt-surface")),
        rank1: await computed(page, value("--sdt-sorted-1")),
        rank2: await computed(page, value("--sdt-sorted-2")),
        rank3: await computed(page, value("--sdt-sorted-3")),
      };
      expect(
        new Set(Object.values(colours)).size,
        "the surface and the ranks differ",
      ).toBe(4);
      const grid = await bodyRows(page).evaluateAll(
        (trs, columns) =>
          trs.map((tr) =>
            columns.map(
              (index) =>
                getComputedStyle(
                  tr.querySelectorAll(":scope > td, :scope > th")[index],
                ).backgroundColor,
            ),
          ),
        Object.values(COLUMN),
      );
      expect(grid.length).toBeGreaterThan(0);
      for (const row of grid)
        expect(row).toEqual(shows.map((name) => colours[name]));
      // Header cells are not painted by the sorted-column surface
      const header = await page
        .locator("table thead th")
        .evaluateAll((ths) =>
          ths.map((th) => getComputedStyle(th).backgroundColor),
        );
      for (const background of header)
        expect(
          [colours.rank1, colours.rank2, colours.rank3],
          "a header cell",
        ).not.toContain(background);
    });
});

// @spec("THEME-41")
test.describe("THEME-41", () => {
  // Cell: the row's id and the column; the box clicked first (the pointer then rests over that row); where the
  // pointer ends: over the row's Code cell, or away from the table
  const ROWS = [
    {
      id: "r2",
      column: "code",
      select: null,
      pointer: false,
      shows: "surface",
    },
    { id: "r1", column: "code", select: null, pointer: false, shows: "stripe" },
    { id: "r1", column: "code", select: null, pointer: true, shows: "hover" },
    { id: "r1", column: "name", select: null, pointer: false, shows: "rank1" },
    { id: "r1", column: "name", select: null, pointer: true, shows: "hover" },
    {
      id: "r1",
      column: "name",
      select: "r1",
      pointer: true,
      shows: "selected",
    },
    {
      id: "r2",
      column: "code",
      select: "r2",
      pointer: false,
      shows: "selected",
    },
  ] as const;
  test("the seven colours of the statement differ pairwise", async ({
    page,
  }) => {
    await open(page, "/full.html?orderColumn");
    const names = [
      "--sdt-surface",
      "--sdt-stripe",
      "--sdt-sorted-1",
      "--sdt-hover",
      "--sdt-selected",
      "--sdt-text",
      "--sdt-selected-text",
    ];
    const resolved = await Promise.all(
      names.map((name) => computed(page, value(name))),
    );
    expect(new Set(resolved).size, `${resolved.join(" ")} differ`).toBe(7);
  });
  for (const { id, column, select, pointer, shows } of ROWS)
    test(`${id}, ${column}, ${select ? "selected" : "not selected"}, pointer ${pointer ? "over its row" : "away"}: the ${shows} surface`, async ({
      page,
    }) => {
      await open(page, "/full.html?orderColumn");
      await sortBy(page, "Name");
      const surfaces = {
        surface: "--sdt-surface",
        stripe: "--sdt-stripe",
        hover: "--sdt-hover",
        rank1: "--sdt-sorted-1",
        selected: "--sdt-selected",
      } as const;
      const row = rowOf(page, id);
      if (select)
        await page
          .getByRole("checkbox", { name: `Select ${select}`, exact: true })
          .click();
      if (pointer) await overRow(row);
      else await page.mouse.move(0, 0);
      const target = cell(row, column);
      const background = await computed(page, value(surfaces[shows]));
      opaque(background);
      await expect(target).toHaveCSS("background-color", background);
      const text = await computed(
        page,
        value(shows === "selected" ? "--sdt-selected-text" : "--sdt-text"),
      );
      await expect(target).toHaveCSS("color", text);
    });

  // The no-token view: each fallback under the page's colour scheme
  for (const scheme of ["light", "dark"])
    test(`the no-token view, ${scheme} color-scheme: the fallbacks of the ranks and of the selected surface, text of at least 4.5`, async ({
      page,
    }) => {
      await open(page, "/full.html?tokens=none&orderColumn");
      await page.evaluate(
        (s) => (document.documentElement.style.colorScheme = s),
        scheme,
      );
      const [surface, stripe, hover, selected, rank1, rank2, rank3] =
        await Promise.all(
          [
            NO_TOKEN.surface,
            NO_TOKEN.stripe,
            NO_TOKEN.hover,
            NO_TOKEN.selected,
            ...NO_TOKEN.ranks,
          ].map((expression) => computed(page, expression)),
        );
      const text = await computed(page, NO_TOKEN.text);
      const selectedText = await computed(page, NO_TOKEN.selectedText);
      // After the engine's rounding the ranks, the stripe and the hover surface are told apart
      expect(
        new Set([rank1, rank2, rank3, stripe, hover]).size,
        `rank 1 ${rank1}, rank 2 ${rank2}, rank 3 ${rank3}, stripe ${stripe}, hover ${hover} differ`,
      ).toBe(5);
      await sortByNameCodeDate(page);
      // r5 is not selected and, with the pointer away, shows no hover surface; r1 is selected
      await page
        .getByRole("checkbox", { name: "Select r1", exact: true })
        .click();
      await page.mouse.move(0, 0);
      const plain = rowOf(page, "r5");
      const picked = rowOf(page, "r1");
      const expectations: [Locator, string, string, string][] = [
        [cell(plain, "name"), rank1, text, "rank 1"],
        [cell(plain, "code"), rank2, text, "rank 2"],
        [cell(plain, "date"), rank3, text, "rank 3"],
        ...(["name", "code", "date"] as const).map(
          (column): [Locator, string, string, string] => [
            cell(picked, column),
            selected,
            selectedText,
            `selected ${column}`,
          ],
        ),
      ];
      for (const [target, background, colour, label] of expectations) {
        await expect(target, label).toHaveCSS("background-color", background);
        opaque(background);
        await expect(target, `${label} text`).toHaveCSS("color", colour);
        expect(
          contrast(colour, background),
          `${label}: text on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(surface).not.toBe(selected);
    });

  // Forced colours: the stylesheet gives every body row Canvas with CanvasText, and its cells the row's surface, as
  // Chrome and Edge reset the surfaces by themselves; Firefox keeps a mix of system colours, under a real Windows
  // contrast theme too (MEASURED, #720's Windows run). In every engine the four cells first show their own surfaces;
  // the emulation flips the media query in Chromium and Firefox, and WebKit has none, so its test ends there. Stated
  // limits: in the no-token view Chromium resets the surfaces without the rule, so there only Firefox's run fails
  // without it, and its text is CanvasText either way; the page opted out of forced colours fails in both engines
  // without the rule, on the surfaces and the text. Firefox's emulation proves the cascade, not the paint (the Windows
  // run proves that)
  const forcedOn = async (page: Page) => {
    await page.emulateMedia({ forcedColors: "active" });
    await expect
      .poll(
        () =>
          page.evaluate(() => matchMedia("(forced-colors: active)").matches),
        { message: "could not check: forced colours is not on" },
      )
      .toBe(true);
  };
  // Sorted by Name, the second row selected, the pointer over the fourth: the Code cells of the first (striped), the
  // second (selected) and the fourth (hovered) rows, and the third row's Name cell (rank 1 over its stripe)
  async function fourCells(page: Page, url: string) {
    await open(page, url);
    await sortBy(page, "Name");
    const rows = bodyRows(page);
    await rows.nth(1).getByRole("checkbox").click();
    const cells = {
      striped: cell(rows.nth(0), "code"),
      selected: cell(rows.nth(1), "code"),
      sorted: cell(rows.nth(2), "name"),
      hovered: cell(rows.nth(3), "code"),
    };
    return async () => {
      await overRow(rows.nth(3));
      return Promise.all(
        Object.entries(cells).map(async ([name, target]) => ({
          name,
          background: await backgroundOf(target),
          colour: await colourOf(target),
        })),
      );
    };
  }
  const expectCanvas = async (
    page: Page,
    read: Awaited<ReturnType<typeof fourCells>>,
  ) => {
    const canvas = await computed(page, "Canvas");
    const text = await computed(page, "CanvasText");
    for (const { name, background, colour } of await read()) {
      expect(background, `the ${name} cell under forced colours`).toBe(canvas);
      expect(colour, `the ${name} cell's text under forced colours`).toBe(text);
    }
  };

  test("forced colours, the no-token view: a striped, a selected, a sorted and a hovered cell show Canvas", async ({
    page,
    browserName,
  }) => {
    const read = await fourCells(page, "/full.html?tokens=none&orderColumn");
    const own = {
      striped: await computed(page, NO_TOKEN.stripe),
      selected: await computed(page, NO_TOKEN.selected),
      sorted: await computed(page, NO_TOKEN.ranks[0]),
      hovered: await computed(page, NO_TOKEN.hover),
    } as Record<string, string>;
    for (const { name, background } of await read())
      expect(background, `the ${name} cell's own surface`).toBe(own[name]);
    if (browserName === "webkit") return;
    await forcedOn(page);
    await expectCanvas(page, read);
  });

  // A page that opts its table out of forced colours (`forced-color-adjust: none`, inherited) keeps the token surfaces
  // without the rule; with it each cell's text goes with the Canvas it shows, never a token's text on the system's
  test("forced colours under forced-color-adjust none, the example tokens: the four cells show Canvas with CanvasText", async ({
    page,
    browserName,
  }) => {
    const read = await fourCells(page, "/full.html?orderColumn");
    const own = {
      striped: await computed(page, value("--sdt-stripe")),
      selected: await computed(page, value("--sdt-selected")),
      sorted: await computed(page, value("--sdt-sorted-1")),
      hovered: await computed(page, value("--sdt-hover")),
    } as Record<string, string>;
    const tokenText = {
      striped: await computed(page, value("--sdt-text")),
      selected: await computed(page, value("--sdt-selected-text")),
      sorted: await computed(page, value("--sdt-text")),
      hovered: await computed(page, value("--sdt-text")),
    } as Record<string, string>;
    for (const { name, background, colour } of await read()) {
      expect(background, `the ${name} cell's own surface`).toBe(own[name]);
      expect(colour, `the ${name} cell's token text`).toBe(tokenText[name]);
    }
    if (browserName === "webkit") return;
    await page.evaluate(() =>
      document.documentElement.style.setProperty("forced-color-adjust", "none"),
    );
    await forcedOn(page);
    await expect(
      cell(bodyRows(page).nth(0), "code"),
      "could not check: the table is not opted out of forced colours",
    ).toHaveCSS("forced-color-adjust", "none");
    const canvasText = await computed(page, "CanvasText");
    expect(
      new Set(Object.values(tokenText)),
      "could not check: a token text is CanvasText already",
    ).not.toContain(canvasText);
    await expectCanvas(page, read);
  });
});
