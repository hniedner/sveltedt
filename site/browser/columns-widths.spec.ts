// The column widths' statements that need an engine (spec/table.md: COL-21, COL-22's right-to-left row, COL-33, COL-35's
// key row and COL-36's `columnWidth`) against site/columns.html?widths: the page whose region is 600 px wide, whose
// first column has no left padding (COL-27's padding would add 320 px to Name) and whose row 1 holds the one word
// "Supercalifragilisticexpialidocious" in Name. `?still` applies no emitted state. The separator is found by its role
// and name, and every width is read from a header cell's border box. COL-21's "no Narrower or Wider in the chooser" half
// and the chooser's buttons (COL-32, COL-34, COL-36's other words) belong to a later issue, as do the drag (COL-31,
// COL-37) and the sizes of the end of COL-35.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { emitted, gripOf, headerOf, set, settled } from "./columns-page.ts";
import { settled as frames, tabKey } from "./reads.ts";

type Dir = "ltr" | "rtl";
type Box = { x: number; y: number; width: number; height: number };

// `widths` is the key of the state that COL-21 adds to `columnState`
const stateOf = (widths: object | null) => ({ hidden: [], widths });
const WIDTHS = { name: 200, code: 120, date: 120 };

const separator = (page: Page, label: string) =>
  page.getByRole("separator", { name: `${label} width`, exact: true });
const region = (page: Page) => page.getByRole("region");
const table = (page: Page) => page.getByRole("table");

// The page, with its header cells there, and the widths set as the application's state
async function start(page: Page, widths: object | null, query = "") {
  await page.goto(`/columns.html?widths${query}`);
  await expect(
    gripOf(page, "Name"),
    "could not check: the page has no grip on Name",
  ).toHaveCount(1);
  await set(page, { columnState: stateOf(widths) });
}

// Focus on a separator, which a row proves first, so a table without one fails on that and not on a timeout
async function focusSeparator(page: Page, label: string) {
  const target = separator(page, label);
  await expect(target, "could not check: no separator").toHaveCount(1);
  await target.focus();
  await expect(
    target,
    `could not check: ${label} width has no focus`,
  ).toBeFocused();
  return target;
}

async function boxOf(target: Locator): Promise<Box> {
  const found = await target.boundingBox();
  if (found === null)
    throw new Error("could not check: the element has no box");
  return found;
}

// A header cell's width, from its border box, until it is within 1 px of the wanted one
const expectWidth = (page: Page, label: string, wanted: number) =>
  expect
    .poll(
      async () => Math.abs((await boxOf(headerOf(page, label))).width - wanted),
      {
        message: `${label}'s header cell is not ${wanted} px wide`,
      },
    )
    .toBeLessThanOrEqual(1);

// The line of a box at its inline end: its right edge, and its left edge in a right-to-left page
const endOf = (box: Box, dir: Dir) =>
  dir === "rtl" ? box.x : box.x + box.width;
const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5;

// What is wrong with a column's separator: no box, a target under 24 by 24 CSS px, a box outside Name's header cell,
// an end more than 1 px from the cell's end edge
async function separatorFaults(page: Page, label: string, dir: Dir) {
  if ((await separator(page, label).count()) !== 1) return ["no separator"];
  const box = await boxOf(separator(page, label));
  const cell = await boxOf(headerOf(page, label));
  const faults: string[] = [];
  if (box.width < 24 || box.height < 24)
    faults.push(`target ${box.width} x ${box.height}`);
  if (!inside(box, cell)) faults.push("outside the header cell");
  const off = Math.abs(endOf(box, dir) - endOf(cell, dir));
  if (off > 1) faults.push(`${off} px from the cell's end edge`);
  return faults;
}

// @spec("COL-21")
test.describe("COL-21, each column's separator: its value, its place in the Tab order, its box", () => {
  const rows: [string, object, string][] = [
    ["name 200, code 120, date 120", WIDTHS, "200"],
    ["{}", {}, "150"],
    ["only code 120", { code: 120 }, "150"],
    ["name 30", { name: 30 }, "50"],
    ["name 'wide', code 120", { name: "wide", code: 120 }, "150"],
  ];
  for (const [name, widths, now] of rows)
    test(`widths ${name}: "Name width" is vertical, 50 to 1000, valuenow ${now}`, async ({
      page,
    }) => {
      await start(page, widths);
      const target = separator(page, "Name");
      await expect(target, "could not check: no separator").toHaveCount(1);
      await expect(target).toHaveAttribute("aria-valuenow", now);
      await expect(target).toHaveAttribute("aria-orientation", "vertical");
      await expect(target).toHaveAttribute("aria-valuemin", "50");
      await expect(target).toHaveAttribute("aria-valuemax", "1000");
    });

  test("widths null, after widths were given: no separator", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    await expect(
      separator(page, "Name"),
      "could not check: no separator while widths are given",
    ).toHaveCount(1);
    await set(page, { columnState: stateOf(null) });
    await expect(page.getByRole("separator")).toHaveCount(0);
  });

  test("widths not given, after widths were given: no separator", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    await expect(
      separator(page, "Name"),
      "could not check: no separator while widths are given",
    ).toHaveCount(1);
    await set(page, { columnState: { hidden: [] } });
    await expect(page.getByRole("separator")).toHaveCount(0);
  });

  test("Tab from Name's last header control, Filter Name, reaches Name width", async ({
    page,
    browserName,
  }) => {
    await start(page, WIDTHS);
    const filter = page.getByRole("button", { name: "Filter Name" });
    await filter.focus();
    await expect(
      filter,
      "could not check: Filter Name has no focus",
    ).toBeFocused();
    await expect(
      separator(page, "Name"),
      "could not check: no separator",
    ).toHaveCount(1);
    await page.keyboard.press(tabKey(browserName));
    await expect(separator(page, "Name")).toBeFocused();
  });

  for (const dir of ["ltr", "rtl"] as const)
    for (const borders of [false, true])
      test(`${dir}, cellBorders ${borders}: each separator is a target of 24 by 24 px or more inside its header cell, ending at the cell's end edge; Date's at the table's end`, async ({
        page,
      }) => {
        await start(page, WIDTHS);
        await page.evaluate((d) => (document.documentElement.dir = d), dir);
        await set(page, { cellBorders: borders });
        for (const label of ["Name", "Code", "Date"])
          await expect
            .poll(() => separatorFaults(page, label, dir), {
              message: `${label}'s separator`,
            })
            .toEqual([]);
        const dateEnd = endOf(await boxOf(separator(page, "Date")), dir);
        expect(
          Math.abs(dateEnd - endOf(await boxOf(table(page)), dir)),
        ).toBeLessThanOrEqual(1);
      });

  // Chrome and Edge 114 to 117, inside the floor, have no `float: inline-end` (PRD-E1) and skip the stylesheet's
  // @supports rule that sets it; deleted through the CSSOM, the `dir` around the table places the separator
  for (const dir of ["ltr", "rtl"] as const)
    test(`${dir}, the stylesheet's @supports rule on float: inline-end deleted: each separator still ends at its cell's end edge`, async ({
      page,
    }) => {
      await start(page, WIDTHS);
      await page.evaluate((d) => (document.documentElement.dir = d), dir);
      const dropped = await page.evaluate(() => {
        let count = 0;
        for (const sheet of document.styleSheets)
          for (let index = sheet.cssRules.length - 1; index >= 0; index -= 1) {
            const rule = sheet.cssRules[index];
            if (
              rule instanceof CSSSupportsRule &&
              rule.conditionText.includes("inline-end") &&
              rule.cssText.includes(".sdt-separator")
            ) {
              sheet.deleteRule(index);
              count += 1;
            }
          }
        return count;
      });
      expect(
        dropped,
        "could not check: not one @supports rule on float: inline-end holds .sdt-separator",
      ).toBe(1);
      for (const label of ["Name", "Code", "Date"])
        await expect
          .poll(() => separatorFaults(page, label, dir), {
            message: `${label}'s separator`,
          })
          .toEqual([]);
    });
});

// @spec("COL-22")
test.describe("COL-22, a key on a separator of a right-to-left table", () => {
  // Left widens a column whose end edge is on the left. The page applies no state, so each key starts from 200
  for (const [key, next] of [
    ["ArrowLeft", 210],
    ["ArrowRight", 190],
  ] as const)
    test(`200, dir="rtl", ${key}: widths.name ${next}`, async ({ page }) => {
      await start(page, WIDTHS, "&still");
      await page.evaluate(() => {
        document.documentElement.dir = "rtl";
      });
      const target = await focusSeparator(page, "Name");
      await target.press(key);
      expect(await settled(page)).toEqual([stateOf({ ...WIDTHS, name: next })]);
      expect(await separatorFaults(page, "Name", "rtl")).toEqual([]);
    });
});

// The widths of the header cells and the table, as the rows state them
async function expectDrawn(page: Page, wanted: Record<string, number>) {
  for (const [label, width] of Object.entries(wanted))
    await expectWidth(page, label, width);
}
const noEllipsis = (page: Page) =>
  table(page).evaluate(
    (element) =>
      [element, ...element.querySelectorAll("*")].filter(
        (el) => getComputedStyle(el).textOverflow === "ellipsis",
      ).length,
  );

// The boxes of what Name's header cell holds: its grip, its sort button, its filter button and its separator
async function nameControlFaults(page: Page) {
  const cell = await boxOf(headerOf(page, "Name"));
  const controls = headerOf(page, "Name").locator(
    "[data-sdt-grip], button, [role=separator]",
  );
  const found = await controls.count();
  if (found !== 4) return [`${found} controls, not 4`];
  const boxes = await Promise.all(
    [0, 1, 2, 3].map((index) => boxOf(controls.nth(index))),
  );
  const faults = boxes.flatMap((box, index) => [
    ...(box.width < 24 || box.height < 24 ? [`control ${index} is small`] : []),
    ...(inside(box, cell) ? [] : [`control ${index} is outside the cell`]),
    ...boxes
      .slice(index + 1)
      .flatMap((other, step) =>
        overlap(box, other)
          ? [`controls ${index} and ${index + step + 1} overlap`]
          : [],
      ),
  ]);
  return faults;
}
const overlap = (a: Box, b: Box) =>
  a.x + 0.5 < b.x + b.width &&
  b.x + 0.5 < a.x + a.width &&
  a.y + 0.5 < b.y + b.height &&
  b.y + 0.5 < a.y + a.height;

// The text of Name's cell in row 1, as a range: how many lines it takes, and whether its box lies in the cell's box
const wrapOfLongWord = (page: Page) =>
  page
    .getByRole("cell", { name: "Supercalifragilisticexpialidocious" })
    .evaluate((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      const text = range.getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return {
        lines: new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top)),
        ).size,
        within: text.left >= box.left - 0.5 && text.right <= box.right + 0.5,
      };
    });

// @spec("COL-33")
test.describe("COL-33, each column is drawn at its width, the table as wide as their sum, the text wrapping", () => {
  test("{ name: 200, code: 120, date: 120 }: 200, 120, 120; the table 440 wide in a region 600 wide", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    await expectDrawn(page, { Name: 200, Code: 120, Date: 120 });
    await expect
      .poll(async () => Math.abs((await boxOf(table(page))).width - 440))
      .toBeLessThanOrEqual(1);
    expect(await region(page).evaluate((el) => el.clientWidth)).toBe(600);
    expect(await noEllipsis(page)).toBe(0);
  });

  test("{ name: 50 }: Name 50, Code and Date 150; the long word wraps inside the cell; Name's controls keep 24 by 24 px, apart, in the cell", async ({
    page,
  }) => {
    await start(page, { name: 50 });
    await expectDrawn(page, { Name: 50, Code: 150, Date: 150 });
    const wrap = await wrapOfLongWord(page);
    expect(
      wrap.lines,
      "could not check: the word did not wrap",
    ).toBeGreaterThan(1);
    expect(wrap.within).toBe(true);
    expect(await noEllipsis(page)).toBe(0);
    await expect.poll(() => nameControlFaults(page)).toEqual([]);
  });

  test("{ name: 30, code: 2000 }: Name 50, Code 1000, Date 150", async ({
    page,
  }) => {
    await start(page, { name: 30, code: 2000 });
    await expectDrawn(page, { Name: 50, Code: 1000, Date: 150 });
    expect(await noEllipsis(page)).toBe(0);
  });

  test("200, 200, 200 in a region 600 wide: the table 600 wide; the region does not overflow, so Tab from Columns goes into the table", async ({
    page,
    browserName,
  }) => {
    await start(page, { name: 200, code: 200, date: 200 });
    await expectDrawn(page, { Name: 200, Code: 200, Date: 200 });
    expect(await region(page).evaluate((el) => el.clientWidth)).toBe(600);
    await expect
      .poll(async () => Math.abs((await boxOf(table(page))).width - 600))
      .toBeLessThanOrEqual(1);
    await frames(page);
    expect(
      await region(page).evaluate((el) => el.scrollWidth <= el.clientWidth),
      "could not check: the region overflows",
    ).toBe(true);
    const columns = page.getByRole("button", { name: "Columns", exact: true });
    await columns.focus();
    await expect(
      columns,
      "could not check: Columns has no focus",
    ).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(region(page)).not.toBeFocused();
    await expect(region(page).locator(":focus")).toHaveCount(1);
  });
});

// @spec("COL-35")
test.describe("COL-35, a key changes nothing on screen until columnState changes", () => {
  test("?still, Right on Name width: one call with widths.name 210; valuenow stays 200 and Name stays 200 px wide", async ({
    page,
  }) => {
    await start(page, WIDTHS, "&still");
    const target = await focusSeparator(page, "Name");
    await target.press("ArrowRight");
    expect(await settled(page)).toEqual([stateOf({ ...WIDTHS, name: 210 })]);
    expect(await emitted(page)).toHaveLength(1);
    await expect(target).toHaveAttribute("aria-valuenow", "200");
    await expectWidth(page, "Name", 200);
  });
});

// @spec("COL-36")
test.describe("COL-36, the width words come from the messages", () => {
  test("columnWidth (l) => 'Breite ' + l: the separator is named Breite Name", async ({
    page,
  }) => {
    await start(page, WIDTHS, "&words");
    await expect(
      page.getByRole("separator", { name: "Breite Name", exact: true }),
    ).toHaveCount(1);
    await expect(separator(page, "Name")).toHaveCount(0);
  });
});
