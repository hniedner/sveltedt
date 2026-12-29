// The column widths' statements that need an engine (COL-21, COL-22's right-to-left row, COL-33, COL-35's
// key row and COL-36's `columnWidth`) against site/columns.html?widths: the page whose region is 600 px wide, whose
// first column has no left padding (COL-27's padding would add 320 px to Name) and whose row 1 holds the one word
// "Supercalifragilisticexpialidocious" in Name. `?still` applies no emitted state. The separator is found by its role
// and name, and every width is read from a header cell's border box. The chooser's "Narrower" and "Wider" (COL-32,
// COL-34, COL-35's press, COL-36's words) follow COL-36's separator row; COL-21's "no Narrower or Wider in the chooser"
// row is a component row (src/lib/column-chooser.test.ts). The drag of a separator (COL-31, COL-37) is at the end.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pressDisabled, readOnce } from "./exempt.ts";
import {
  announcements,
  beginDrag,
  calls,
  cancelPointer,
  centreOf,
  chooser,
  expectEmitted,
  gripOf,
  headerOf,
  lineButton,
  openChooser,
  separator,
  set,
  swipeScrolls,
  touchDrag,
  type Point,
  watchPress,
} from "./columns-page.ts";
import { settled, openBy, tabKey, watchAdditions } from "./reads.ts";

type Dir = "ltr" | "rtl";
type Box = { x: number; y: number; width: number; height: number };

// `widths` is the key of the state that COL-21 adds to `columnState`
const stateOf = (widths: object | null) => ({ hidden: [], widths });
const WIDTHS = { name: 200, code: 120, date: 120 };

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
  // The separator's values and when it shows are proved at the component layer (src/lib/column-widths.test.ts); a
  // browser adds the Tab order and the box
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
        await expect
          .poll(async () =>
            Math.abs(
              endOf(await boxOf(separator(page, "Date")), dir) -
                endOf(await boxOf(table(page)), dir),
            ),
          )
          .toBeLessThanOrEqual(1);
      });

  // Chrome and Edge 114 to 117, inside the floor, have no `float: inline-end` (PRD-E1) and skip the stylesheet's
  // @supports rule that sets it; deleted through the CSSOM, the `dir` around the table places the separator. Only
  // right-to-left can tell: the rule outside it already floats right. The rule is found by the class it holds
  test("rtl, the stylesheet's @supports rule on float: inline-end deleted: each separator still ends at its cell's end edge", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    await page.evaluate(() => (document.documentElement.dir = "rtl"));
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
        .poll(() => separatorFaults(page, label, "rtl"), {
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
      await expectEmitted(page, [stateOf({ ...WIDTHS, name: next })]);
    });
});

// The widths of the header cells and the table, as the rows state them
async function expectDrawn(page: Page, wanted: Record<string, number>) {
  for (const [label, width] of Object.entries(wanted))
    await expectWidth(page, label, width);
}
// The cells whose content is cut or spills: shown with an ellipsis, or wider than the cell
const cutCells = (page: Page) =>
  table(page).evaluate(
    (element) =>
      [...element.querySelectorAll("th, td")].filter(
        (cell) =>
          [cell, ...cell.querySelectorAll("*")].some(
            (el) => getComputedStyle(el).textOverflow === "ellipsis",
          ) || cell.scrollWidth > cell.clientWidth,
      ).length,
  );

// The boxes of what Name's header cell holds: its grip, its sort button, its filter button and its separator
async function nameControlFaults(page: Page) {
  const header = headerOf(page, "Name");
  const cell = await boxOf(header);
  const boxes = await Promise.all(
    [
      gripOf(page, "Name"),
      header.getByRole("button", { name: "Name", exact: true }),
      header.getByRole("button", { name: "Filter Name" }),
      separator(page, "Name"),
    ].map(boxOf),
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
    await expect(region(page)).toHaveJSProperty("clientWidth", 600);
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
    await settled(page);
    await expect(readOnce(() => cutCells(page))).resolves.toBe(0);
    await expect.poll(() => nameControlFaults(page)).toEqual([]);
  });

  test("{ name: 30, code: 2000 }: Name 50, Code 1000, Date 150", async ({
    page,
  }) => {
    await start(page, { name: 30, code: 2000 });
    await expectDrawn(page, { Name: 50, Code: 1000, Date: 150 });
  });

  test("200, 200, 200 in a region 600 wide: the table 600 wide; the region does not overflow, so Tab from Columns goes into the table", async ({
    page,
    browserName,
  }) => {
    await start(page, { name: 200, code: 200, date: 200 });
    await expectDrawn(page, { Name: 200, Code: 200, Date: 200 });
    await expect
      .poll(async () => Math.abs((await boxOf(table(page))).width - 600))
      .toBeLessThanOrEqual(1);
    await settled(page);
    await expect
      .poll(
        () => region(page).evaluate((el) => el.scrollWidth <= el.clientWidth),
        "could not check: the region overflows",
      )
      .toBe(true);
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
    await expectEmitted(page, [stateOf({ ...WIDTHS, name: 210 })]);
    const { onsort, onfilters } = await calls(page);
    expect([onsort, onfilters]).toEqual([[], []]);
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

// The chooser's width buttons, found by name in the open chooser, their entry's line opened where it is not always
// shown (COL-41); a press is the test runner's click
const sizeButton = (page: Page, name: string) => lineButton(page, name);

// @spec("COL-32")
test.describe("COL-32, a press on Narrower or Wider emits once with the next width, nothing at the bound", () => {
  for (const [name, from, next] of [
    ["Wider Name", 200, 210],
    ["Narrower Name", 200, 190],
  ] as const)
    test(`${String(from)}, ${name}: widths.name ${String(next)}`, async ({
      page,
    }) => {
      await start(page, { ...WIDTHS, name: from });
      await openChooser(page);
      await (await sizeButton(page, name)).click();
      await expectEmitted(page, [stateOf({ ...WIDTHS, name: next })]);
    });
  for (const [name, from] of [
    ["Narrower Name", 50],
    ["Wider Name", 1000],
  ] as const)
    test(`${String(from)}, ${name}: no call; the button is aria-disabled and keeps focus`, async ({
      page,
    }) => {
      await start(page, { ...WIDTHS, name: from });
      await openChooser(page);
      const target = await sizeButton(page, name);
      await expect(target).toHaveAttribute("aria-disabled", "true");
      // Playwright treats aria-disabled as not enabled and would wait for ever, but a user's press lands (as COL-10)
      await pressDisabled(target);
      await expectEmitted(page, []);
      await expect(target).toBeFocused();
      await expect(chooser(page)).toBeVisible();
    });
});

// @spec("COL-34")
test.describe("COL-34, a hidden column's width is passed on and used again when it is shown", () => {
  test("hidden code, widths.code 300; Wider Name emits widths.code 300; then hidden []: Code is 300 px wide", async ({
    page,
  }) => {
    await start(page, { ...WIDTHS, code: 300 });
    await set(page, {
      columnState: { hidden: ["code"], widths: { ...WIDTHS, code: 300 } },
    });
    await expect(headerOf(page, "Code")).toHaveCount(0);
    await openChooser(page);
    await (await sizeButton(page, "Wider Name")).click();
    await expectEmitted(page, [
      { hidden: ["code"], widths: { ...WIDTHS, name: 210, code: 300 } },
    ]);
    await set(page, {
      columnState: { hidden: [], widths: { ...WIDTHS, name: 210, code: 300 } },
    });
    await expectWidth(page, "Code", 300);
  });
});

// @spec("COL-35")
test.describe("COL-35, a press on Wider changes nothing on screen until columnState changes", () => {
  test("?still, Wider Name: one call with widths.name 210; valuenow stays 200 and Name stays 200 px wide", async ({
    page,
  }) => {
    await start(page, WIDTHS, "&still");
    await openChooser(page);
    await (await sizeButton(page, "Wider Name")).click();
    await expectEmitted(page, [stateOf({ ...WIDTHS, name: 210 })]);
    await expect(separator(page, "Name")).toHaveAttribute(
      "aria-valuenow",
      "200",
    );
    await expectWidth(page, "Name", 200);
  });
});

// @spec("COL-36")
test.describe("COL-36, the width buttons' words come from the messages", () => {
  test("narrower 'Schmaler', wider 'Breiter': the buttons are named Schmaler Name and Breiter Name", async ({
    page,
  }) => {
    await start(page, WIDTHS, "&words");
    const dialog = await openBy(
      page.getByRole("button", { name: "Spalten", exact: true }),
    );
    await expect(dialog).toHaveAccessibleName("Spalten");
    // The line of each entry opened by its German "More actions" (the page's `columnMore` is "Weitere Aktionen"), so
    // the absence of the English words is that of a line that shows
    for (const label of ["Name", "Code", "Date"]) {
      const toggle = dialog.getByRole("button", {
        name: `Weitere Aktionen ${label}`,
        exact: true,
      });
      await expect(
        toggle,
        "could not check: no More actions in German",
      ).toHaveCount(1);
      await toggle.click();
      for (const name of [`Schmaler ${label}`, `Breiter ${label}`])
        await expect(
          dialog.getByRole("button", { name, exact: true }),
        ).toHaveCount(1);
      await expect(
        dialog.getByRole("button", { name: /^(Narrower|Wider) / }),
      ).toHaveCount(0);
    }
  });
});

// The words of a press on Narrower or Wider (#1759), in a real page whose application applies the emitted state; the
// rules of when they are said are component rows (src/lib/column-chooser.test.ts)
test.describe("a resize by the chooser is announced in the status region", () => {
  const WORDS = "Name width 210 pixels";

  test("press Wider Name, columnState follows: the words, added once", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    const region = announcements(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    const seen = await watchAdditions(region, WORDS);
    await openChooser(page);
    await (await sizeButton(page, "Wider Name")).click();
    await expect(region).toContainText(WORDS);
    await settled(page);
    await expect(readOnce(() => seen.added())).resolves.toBe(1);
  });

  // Heard, not shown: the element of the words takes no room on screen
  test("the resize words' element is no wider and no higher than 1 px", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    await openChooser(page);
    await (await sizeButton(page, "Wider Name")).click();
    const words = announcements(page).getByText(WORDS, { exact: true });
    await expect(
      words,
      "could not check: the resize was not announced",
    ).toHaveCount(1);
    const box = await boxOf(words);
    expect(box.width).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThanOrEqual(1);
  });
});

// The drag of a separator (COL-31, COL-37): "Name width" pressed at its centre, moved with the test runner's mouse
// (beginDrag, at most 10 px a step) from `?widths&still`, where the page applies no emitted state. Name is 200 px wide
// and the drawn width keeps the separator under the pointer, so a move of dx changes the width by dx
const nameState = (name: number, hidden: string[] = []) => ({
  hidden,
  widths: { ...WIDTHS, name },
});
const STILL = "&still";

// What a row does between the first move and the release
type Mid = "back" | "below" | "Escape" | "cancel" | "Right" | "hideCode";
type Row = {
  title: string;
  dir?: Dir;
  dx: number;
  mid?: Mid;
  // Name's valuenow after the first move, read only where no call is expected, as COL-31 says
  during?: string;
  // Name's width in the one call, null for none
  emits: number | null;
  hidden?: string[];
};
const ROWS: Row[] = [
  {
    title: "60 px towards the end, release",
    dx: 60,
    emits: 260,
  },
  {
    title: "60 px towards the end, then below the table, release",
    dx: 60,
    mid: "below",
    emits: 260,
  },
  { title: "160 px towards the start", dx: -160, emits: 50 },
  {
    title: 'html dir="rtl", 60 px towards the left',
    dir: "rtl",
    dx: -60,
    emits: 260,
  },
  {
    title: "60 px towards the end and 60 px back: no call",
    dx: 60,
    mid: "back",
    during: "260",
    emits: null,
  },
  {
    title: "60 px, Escape, release: no call and no Escape counted",
    dx: 60,
    mid: "Escape",
    during: "260",
    emits: null,
  },
  {
    title: "60 px, pointercancel on the separator, release: no call",
    dx: 60,
    mid: "cancel",
    during: "260",
    emits: null,
  },
  {
    title: "60 px, Right, release: one call",
    dx: 60,
    mid: "Right",
    emits: 260,
  },
  {
    title: "60 px, the application hides Code, release: one call",
    dx: 60,
    mid: "hideCode",
    emits: 260,
    hidden: ["code"],
  },
];

async function between(
  page: Page,
  mid: Mid | undefined,
  drag: Awaited<ReturnType<typeof beginDrag>>,
  at: { start: Point; end: Point },
) {
  const target = separator(page, "Name");
  if (mid === "back") await drag.moveTo(at.start);
  if (mid === "below") {
    const { y, height } = await boxOf(table(page));
    await drag.moveTo({ x: at.end.x, y: y + height + 40 });
  }
  if (mid === "Escape") await page.keyboard.press("Escape");
  if (mid === "cancel") await cancelPointer(page, target);
  if (mid === "Right") await page.keyboard.press("ArrowRight");
  if (mid === "hideCode")
    await set(page, { columnState: { hidden: ["code"], widths: WIDTHS } });
}

// The row's drag: the press, the first move, what the row does next, and the release. The width read after the move
// proves the press started a drag, so a row that expects no call cannot pass on a press that did nothing
async function driveRow(page: Page, row: Row) {
  await start(page, WIDTHS, STILL);
  if (row.dir)
    await page.evaluate((d) => (document.documentElement.dir = d), row.dir);
  const target = separator(page, "Name");
  await expect(target, "could not check: no separator").toHaveCount(1);
  await watchPress(target);
  const begin = await centreOf(target);
  const drag = await beginDrag(page, target);
  const end = { x: begin.x + row.dx, y: begin.y };
  await drag.moveTo(end);
  if (row.during !== undefined)
    await expect(
      target,
      "could not check: the drag did not start",
    ).toHaveAttribute("aria-valuenow", row.during);
  await between(page, row.mid, drag, { start: begin, end });
  await drag.release();
}

// @spec("COL-31")
test.describe("COL-31, a drag of a separator emits once, on the release, with the width there, and only when it differs", () => {
  for (const row of ROWS)
    test(`${row.title}`, async ({ page }) => {
      await driveRow(page, row);
      const next = row.emits === null ? [] : [nameState(row.emits, row.hidden)];
      await expectEmitted(page, next);
      if (row.mid === "Escape")
        await expect(readOnce(() => calls(page))).resolves.toHaveProperty(
          "escapes",
          0,
        );
    });

  test("a release with no move, focus on Name width: no call", async ({
    page,
  }) => {
    await start(page, WIDTHS, STILL);
    const target = await focusSeparator(page, "Name");
    const at = await centreOf(target);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(target).toBeFocused();
    await expectEmitted(page, []);
  });

  test("Name hidden during its drag, released; then a drag of Code width 60 px towards the end: one call, widths.code 180, on the second release", async ({
    page,
  }) => {
    await start(page, WIDTHS, STILL);
    const name = separator(page, "Name");
    const from = await centreOf(name);
    const drag = await beginDrag(page, name);
    await drag.moveTo({ x: from.x + 60, y: from.y });
    await expect(
      name,
      "could not check: the drag did not start",
    ).toHaveAttribute("aria-valuenow", "260");
    await set(page, { columnState: { hidden: ["name"], widths: WIDTHS } });
    await expect(page.getByRole("columnheader")).toHaveCount(2);
    await drag.release();
    await expectEmitted(page, [], "the first release");
    const code = separator(page, "Code");
    const at = await centreOf(code);
    const next = await beginDrag(page, code);
    await next.moveTo({ x: at.x + 60, y: at.y });
    await next.release();
    await expectEmitted(page, [
      { hidden: ["name"], widths: { ...WIDTHS, code: 180 } },
    ]);
  });

  // Name's drag 60 px towards the end; the application sets `order`, the header cells are drawn in it (`labels`, read
  // from each cell's aria-label), and the mouse is released with no move after it
  async function reorderDuring(page: Page, order: string[], labels: string[]) {
    await start(page, WIDTHS, STILL);
    const name = separator(page, "Name");
    const from = await centreOf(name);
    const drag = await beginDrag(page, name);
    await drag.moveTo({ x: from.x + 60, y: from.y });
    await expect(
      name,
      "could not check: the drag did not start",
    ).toHaveAttribute("aria-valuenow", "260");
    await set(page, { columnState: { hidden: [], order, widths: WIDTHS } });
    await expect
      .poll(() =>
        page
          .locator("th")
          .evaluateAll((cells) =>
            cells.map((cell) => cell.getAttribute("aria-label")),
          ),
      )
      .toEqual(labels);
    await drag.release();
    return name;
  }

  // The order Name, Date, Code leaves Name's header cell where it is, so its separator keeps the capture
  test("the application reorders to Name, Date, Code during Name's drag, release: one call, widths.name 260, with that order", async ({
    page,
  }) => {
    const order = ["name", "date", "code"];
    await reorderDuring(page, order, ["Name", "Date", "Code"]);
    await expectEmitted(page, [
      { hidden: [], order, widths: { ...WIDTHS, name: 260 } },
    ]);
  });

  // The order Code, Date, Name moves Name's own header cell in the DOM: the browser drops the separator's capture and
  // tells the separator, which ends the drag as a cancelled pointer does (Chromium at once, Firefox and WebKit at the
  // next pointer event, here the release; MEASURED 2026-12-05). No drag is left held, so the next one starts
  test("the application reorders to Code, Date, Name during Name's drag, release: no call; then a drag of Code width 60 px: one call, widths.code 180", async ({
    page,
  }) => {
    const order = ["code", "date", "name"];
    const name = await reorderDuring(page, order, ["Code", "Date", "Name"]);
    await expectEmitted(page, [], "the first release");
    await expect(name).toHaveAttribute("aria-valuenow", "200");
    const code = separator(page, "Code");
    const at = await centreOf(code);
    const next = await beginDrag(page, code);
    await next.moveTo({ x: at.x + 60, y: at.y });
    await next.release();
    await expectEmitted(page, [
      { hidden: [], order, widths: { ...WIDTHS, code: 180 } },
    ]);
  });

  test("no drag, focus on Name width, Escape: no call, one Escape counted", async ({
    page,
  }) => {
    await start(page, WIDTHS, STILL);
    const target = await focusSeparator(page, "Name");
    await target.press("Escape");
    await expectEmitted(page, []);
    await expect(readOnce(() => calls(page))).resolves.toHaveProperty(
      "escapes",
      1,
    );
  });

  // Every engine: each separator's touch-action and cursor. The trusted touch drag goes through the Chrome DevTools
  // Protocol in Chromium only (COL-19's stated limit)
  test("each separator's touch-action is pan-y and its cursor col-resize; in Chromium, a trusted touch drag of Name width 60 px towards the end emits once", async ({
    page,
    context,
  }, testInfo) => {
    await start(page, WIDTHS, STILL);
    for (const label of ["Name", "Code", "Date"]) {
      const style = await separator(page, label).evaluate((el) => {
        const { touchAction, cursor } = getComputedStyle(el);
        return { touchAction, cursor };
      });
      expect(style, `${label} width`).toEqual({
        touchAction: "pan-y",
        cursor: "col-resize",
      });
    }
    if (testInfo.project.name !== "chromium") return;
    const from = await centreOf(separator(page, "Name"));
    await touchDrag(page, context, from, { x: from.x + 60, y: from.y });
    await expectEmitted(page, [nameState(260)]);
  });

  test("in Chromium, a swipe up the page that starts on Name's separator and drifts 60 px resizes nothing: the page scrolls", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "chromium") return;
    await start(page, WIDTHS, STILL);
    await swipeScrolls(page, context, separator(page, "Name"));
  });
});

// @spec("COL-37")
test.describe("COL-37, during a drag of a separator the column is drawn at the dragged width, after it at columnState's", () => {
  test("?still: Name 260 px wide, the table 500, valuenow 260 during the drag, Code and Date 120; after the release Name 200 and valuenow 200", async ({
    page,
  }) => {
    await start(page, WIDTHS, STILL);
    const target = separator(page, "Name");
    const at = await centreOf(target);
    const drag = await beginDrag(page, target);
    await drag.moveTo({ x: at.x + 60, y: at.y });
    await expectDrawn(page, { Name: 260, Code: 120, Date: 120 });
    await expect(target).toHaveAttribute("aria-valuenow", "260");
    await expect
      .poll(async () => Math.abs((await boxOf(table(page))).width - 500))
      .toBeLessThanOrEqual(1);
    await drag.release();
    await expectWidth(page, "Name", 200);
    await expect(target).toHaveAttribute("aria-valuenow", "200");
  });

  test("an oncolumnstate that applies the emitted state: after the release Name is 260 px wide", async ({
    page,
  }) => {
    await start(page, WIDTHS);
    const target = separator(page, "Name");
    const at = await centreOf(target);
    const drag = await beginDrag(page, target);
    await drag.moveTo({ x: at.x + 60, y: at.y });
    await drag.release();
    await expectWidth(page, "Name", 260);
    await expect(target).toHaveAttribute("aria-valuenow", "260");
  });
});
