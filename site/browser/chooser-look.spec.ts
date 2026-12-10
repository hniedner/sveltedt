// COL-40: the open column chooser lies under "Columns" with its inline-end edge at the button's, has the filter
// dialog's look, and gives each entry's label the free width (spec/table.md section 12), against site/columns.html.
// "Widths given" sets `columnState.widths` `{}`, so each entry holds a second line with "Narrower" and "Wider".
import { expect, test, type Page } from "./fixture.ts";
import { chooser, columnsButton, eachLine, set } from "./columns-page.ts";
import { edgesShown, tabKey } from "./reads.ts";

const TOLERANCE = 1;

// The page as served, or "inset": its main element given 100 px of padding at its inline end, so "Columns" ends 100 px
// before the viewport's edge; `rtl` puts `dir="rtl"` on the page's html element first; `widths` gives the widths
async function open(
  page: Page,
  { inset = false, rtl = false, widths = false, query = "" } = {},
) {
  await page.goto(`/columns.html${query}`);
  await expect(columnsButton(page)).toBeVisible();
  if (widths) await set(page, { columnState: { hidden: [], widths: {} } });
  await page.evaluate(
    ([pad, right]) => {
      if (right) document.documentElement.dir = "rtl";
      const main = document.querySelector("main");
      if (main === null) throw new Error("could not check: no main");
      if (pad) main.style.paddingInlineEnd = "100px";
    },
    [inset, rtl],
  );
  await columnsButton(page).click();
  if (widths)
    await expect(
      chooser(page).getByRole("button", { name: /^Wider / }),
      "could not check: not one Wider per entry",
    ).toHaveCount(await chooser(page).getByRole("checkbox").count());
  // The chooser puts focus on its first box on its toggle, which Chromium sends as late as the next frame (COL-26), and
  // that focus could scroll the page: the boxes are read after it, in one turn
  await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
  const { button, box, view } = await page.evaluate(() => {
    const rect = (element: Element | null) => {
      if (element === null) throw new Error("could not check: no such element");
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    const opener = [...document.querySelectorAll("button")].find(
      (element) => element.getAttribute("aria-expanded") === "true",
    );
    return {
      button: rect(opener ?? null),
      box: rect(
        document.querySelector('[role="dialog"][aria-label="Columns"]'),
      ),
      view: document.documentElement.clientWidth,
    };
  });
  if (inset)
    expect(
      Math.abs(view - rtlAware(button, view, rtl) - 100),
      "could not check: Columns does not end 100 px before the viewport's edge",
    ).toBeLessThanOrEqual(TOLERANCE);
  const shown = await edgesShown(chooser(page), box);
  return { button, box, shown };
}
// The distance of the button's inline end from the viewport's inline start
const rtlAware = (
  button: { x: number; width: number },
  view: number,
  rtl: boolean,
) => (rtl ? view - button.x : button.x + button.width);
type Found = Awaited<ReturnType<typeof open>>;

const expectWhole = ({ shown }: Found) =>
  expect(shown, "the chooser is covered or clipped").toEqual([
    true,
    true,
    true,
    true,
  ]);
const expectUnder = ({ box, button }: Found) =>
  expect(
    Math.abs(box.y - (button.y + button.height)),
    "its top edge is not at the button's bottom edge",
  ).toBeLessThanOrEqual(TOLERANCE);

// The placement rows, run with no widths and with the widths given
// @spec("COL-40")
const placementRows = (widths: boolean) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 320, height: 700 },
  ])
    test.describe(`${String(viewport.width)} by ${String(viewport.height)}`, () => {
      test.use({ viewport });

      test("as served: under the button, its right edge at the button's, whole", async ({
        page,
      }) => {
        const found = await open(page, { widths });
        expectUnder(found);
        expect(
          Math.abs(
            found.box.x + found.box.width - found.button.x - found.button.width,
          ),
        ).toBeLessThanOrEqual(TOLERANCE);
        expectWhole(found);
      });
    });

  test.describe("1280 by 800", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("inset: under the button, its right edge at the button's, whole", async ({
      page,
    }) => {
      const found = await open(page, { inset: true, widths });
      expectUnder(found);
      expect(
        Math.abs(
          found.box.x + found.box.width - found.button.x - found.button.width,
        ),
      ).toBeLessThanOrEqual(TOLERANCE);
      expectWhole(found);
    });

    test('inset, dir="rtl": under the button, its left edge at the button\'s, whole', async ({
      page,
    }) => {
      const found = await open(page, { inset: true, rtl: true, widths });
      expectUnder(found);
      expect(Math.abs(found.box.x - found.button.x)).toBeLessThanOrEqual(
        TOLERANCE,
      );
      expectWhole(found);
    });
  });

  test.describe("320 by 700", () => {
    test.use({ viewport: { width: 320, height: 700 } });

    test("inset: next to the button, whole", async ({ page }) => {
      const found = await open(page, { inset: true, widths });
      expect(found.box.x, "the chooser ends left of the button").toBeLessThan(
        found.button.x + found.button.width,
      );
      expect(
        found.box.x + found.box.width,
        "the chooser starts right of the button",
      ).toBeGreaterThan(found.button.x);
      expectWhole(found);
    });
  });
};

for (const widths of [false, true])
  test.describe(`COL-40, the open chooser lies under Columns, its end at the button's end${widths ? ", widths given" : ""}`, () =>
    placementRows(widths));

// @spec("COL-40")
test.describe("COL-40, 320 by 700, widths given, 1000 columns", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test("the chooser is whole and scrolls inside", async ({ page }) => {
    const found = await open(page, { widths: true, query: "?many" });
    await expect(chooser(page).getByRole("checkbox")).toHaveCount(1000);
    expectWhole(found);
    const { scroll, client } = await chooser(page).evaluate((dialog) => ({
      scroll: dialog.scrollHeight,
      client: dialog.clientHeight,
    }));
    expect(scroll).toBeGreaterThan(client);
  });
});

// The properties of the dialog look the chooser shares with a filter dialog (THEME-52)
const LOOK = [
  "box-sizing",
  ...["top", "right", "bottom", "left"].flatMap((side) => [
    `padding-${side}`,
    `border-${side}-width`,
    `border-${side}-style`,
    `border-${side}-color`,
  ]),
  ...["top-left", "top-right", "bottom-right", "bottom-left"].map(
    (corner) => `border-${corner}-radius`,
  ),
  "box-shadow",
  "background-color",
  "color",
];
const lookOf = (page: Page, name: string) =>
  page
    .getByRole("dialog", { name, exact: true })
    .evaluate(
      (element, names) =>
        Object.fromEntries(
          names.map((property) => [
            property,
            getComputedStyle(element).getPropertyValue(property),
          ]),
        ),
      LOOK,
    );

// @spec("COL-40")
test.describe("COL-40, the chooser's look and its entries", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('as served: its look equals the open "Name filter"\'s', async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await page
      .getByRole("button", { name: "Filter Name", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Name filter" }),
    ).toBeVisible();
    const filter = await lookOf(page, "Name filter");
    await page.keyboard.press("Escape");
    await columnsButton(page).click();
    await expect(chooser(page)).toBeVisible();
    expect(await lookOf(page, "Columns")).toEqual(filter);
    // And THEME-52's own values, so the row cannot pass on a look both dialogs have lost
    expect(filter["padding-top"]).toBe("12px");
    expect(filter["box-shadow"]).toBe(
      await page.evaluate(() => {
        const element = document.createElement("div");
        element.style.boxShadow =
          "0 4px 16px color-mix(in srgb, CanvasText 18%, transparent)";
        document.body.append(element);
        const found = getComputedStyle(element).boxShadow;
        element.remove();
        return found;
      }),
    );
  });

  // The chooser's buttons by the row they sit in (buttons whose vertical centres are within half a button's height
  // belong to one row): whether each row's last button ends at the dialog's content edge (its border box less its
  // border and padding), each button's size and its font; the width of each label's content, and whether each label
  // ends at that edge too (it takes the free width). The rows are the lines as drawn, whatever an entry's structure
  const rowsOf = (page: Page) =>
    chooser(page).evaluate((dialog) => {
      const style = getComputedStyle(dialog);
      const contentEnd =
        dialog.getBoundingClientRect().right -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingRight);
      const font = parseFloat(style.fontSize);
      const buttons = [...dialog.querySelectorAll("button")].map((button) => {
        const at = button.getBoundingClientRect();
        return {
          centre: (at.top + at.bottom) / 2,
          height: at.height,
          right: at.right,
          big: at.width >= 24 && at.height >= 24,
          font:
            Math.abs(
              parseFloat(getComputedStyle(button).fontSize) - 0.875 * font,
            ) <= 0.01,
        };
      });
      const rows: (typeof buttons)[] = [];
      for (const button of [...buttons].sort((a, b) => a.centre - b.centre)) {
        const row = rows.at(-1);
        if (row && button.centre - row[0].centre <= button.height / 2)
          row.push(button);
        else rows.push([button]);
      }
      const all = [...dialog.querySelectorAll("label")];
      const labels = all.map((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getBoundingClientRect().width;
      });
      return {
        labels,
        labelEnds: all.every(
          (label) =>
            Math.abs(label.getBoundingClientRect().right - contentEnd) <= 1,
        ),
        count: buttons.length,
        rowSizes: rows.map((row) => row.length),
        ends: rows.map(
          (row) =>
            Math.abs(
              Math.max(...row.map((button) => button.right)) - contentEnd,
            ) <= 1,
        ),
        sizes: buttons.every((button) => button.big),
        fonts: buttons.every((button) => button.font),
      };
    });
  // Every box, label and button but the width buttons: its place (whole px, as the statement's positions are within 1 px)
  const placesOf = (page: Page) =>
    chooser(page).evaluate((dialog) => {
      const origin = dialog.getBoundingClientRect();
      // Each entry starts at its label: the places are across the dialog and down from that label, so the lines an
      // entry holds below do not move the next entry's places
      let top = 0;
      return [...dialog.querySelectorAll("input, label, button")]
        .filter((el) => !/^(Narrower|Wider) /.test(el.textContent ?? ""))
        .map((element) => {
          const at = element.getBoundingClientRect();
          if (element.matches("label")) top = at.y;
          return [at.x - origin.x, at.y - top, at.width, at.height].map(
            Math.round,
          );
        });
    });
  const openOn = async (page: Page, widths: boolean) => {
    await page.goto("/columns.html");
    await expect(columnsButton(page)).toBeVisible();
    if (widths) await set(page, { columnState: { hidden: [], widths: {} } });
    await columnsButton(page).click();
    await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
  };

  for (const widths of [false, true])
    test(`${widths ? "widths given" : "no widths"}: each row of buttons ends at the dialog's content edge, each at least 24 by 24, at 0.875 of its font; the move buttons two to a row`, async ({
      page,
    }) => {
      await openOn(page, widths);
      // Each entry: its move buttons in two rows of two and, with widths, a row of Narrower and Wider
      const rows = widths ? 9 : 6;
      await eachLine(page, ["Name", "Code", "Date"], async () => {
        const found = await rowsOf(page);
        expect(
          found.rowSizes,
          "could not check: the chooser has not the rows it should",
        ).toEqual(Array<number>(rows).fill(2));
        // Labels of one width would end their buttons alike without the free width: the row needs them apart
        expect(
          Math.max(...found.labels) - Math.min(...found.labels),
          "could not check: the labels are of one width",
        ).toBeGreaterThan(1);
        expect({
          ends: found.ends.every(Boolean),
          labelEnds: found.labelEnds,
          sizes: found.sizes,
          fonts: found.fonts,
        }).toEqual({ ends: true, labelEnds: true, sizes: true, fonts: true });
      });
    });

  test("widths given: Tab goes from a box through Move to start, Move earlier, Move later, Move to end, Narrower and Wider", async ({
    page,
    browserName,
  }) => {
    await openOn(page, true);
    const names = [
      "Move to start Code",
      "Move earlier Code",
      "Move later Code",
      "Move to end Code",
      "Narrower Code",
      "Wider Code",
    ];
    await chooser(page).getByRole("checkbox", { name: "Code" }).focus();
    for (const name of names) {
      await page.keyboard.press(tabKey(browserName));
      await expect(
        chooser(page).getByRole("button", { name, exact: true }),
      ).toBeFocused();
    }
  });

  test("widths given: pressing a box changes no entry's height", async ({
    page,
  }) => {
    await openOn(page, true);
    const heights = () =>
      chooser(page).evaluate((dialog) =>
        [...dialog.children].map((line) => line.getBoundingClientRect().height),
      );
    const before = await heights();
    await chooser(page).getByRole("checkbox", { name: "Code" }).click();
    await expect(
      chooser(page).getByRole("checkbox", { name: "Code" }),
      "could not check: the press did not hide Code",
    ).not.toBeChecked();
    expect(await heights()).toEqual(before);
    await expect(
      chooser(page).getByRole("button", { name: "Wider Code", exact: true }),
    ).toHaveCount(1);
  });

  test("widths given: each entry's box, label and move buttons are laid out as with no widths", async ({
    page,
  }) => {
    await openOn(page, false);
    const without = await placesOf(page);
    await page.keyboard.press("Escape");
    await expect(chooser(page)).toBeHidden();
    await set(page, { columnState: { hidden: [], widths: {} } });
    await columnsButton(page).click();
    await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
    expect(
      without.length,
      "could not check: the chooser holds no controls",
    ).toBeGreaterThan(0);
    // The widths took effect, so the comparison is not of one layout with itself
    await expect(
      chooser(page).getByRole("button", { name: /^Narrower / }),
      "could not check: the widths gave no Narrower",
    ).toHaveCount(3);
    expect(await placesOf(page)).toEqual(without);
  });
});

// The move line of COL-40: in the entries of Code and Date, the box and the label on one line, and below it the four
// move buttons in two lines of two, each button's words on one line
// @spec("COL-40")
test.describe("COL-40, each entry's move buttons on a line of their own, two by two", () => {
  for (const { viewport, rtl } of [
    { viewport: { width: 1280, height: 800 }, rtl: false },
    { viewport: { width: 320, height: 700 }, rtl: false },
    { viewport: { width: 1280, height: 800 }, rtl: true },
  ])
    test(`${String(viewport.width)} by ${String(viewport.height)}${rtl ? ', dir="rtl"' : ""}: the box and label above, start and earlier over later and end, at the dialog's inline end, no words wrapped`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/columns.html");
      if (rtl)
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      await columnsButton(page).click();
      await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
      // The dialog's content box: its border box less its border and padding
      const content = await chooser(page).evaluate((dialog) => {
        const style = getComputedStyle(dialog);
        const at = dialog.getBoundingClientRect();
        return {
          left:
            at.left +
            parseFloat(style.borderLeftWidth) +
            parseFloat(style.paddingLeft),
          right:
            at.right -
            parseFloat(style.borderRightWidth) -
            parseFloat(style.paddingRight),
        };
      });
      for (const label of ["Code", "Date"]) {
        const box = await chooser(page)
          .getByRole("checkbox", { name: label })
          .evaluate((el) => {
            const at = (el.closest("label") ?? el).getBoundingClientRect();
            return { top: at.top, bottom: at.bottom };
          });
        const buttons = await Promise.all(
          ["Move to start", "Move earlier", "Move later", "Move to end"].map(
            (words) =>
              chooser(page)
                .getByRole("button", { name: `${words} ${label}`, exact: true })
                .evaluate((el) => {
                  const at = el.getBoundingClientRect();
                  const range = document.createRange();
                  range.selectNodeContents(el.firstChild ?? el);
                  return {
                    top: Math.round(at.top),
                    left: at.left,
                    right: at.right,
                    lines: new Set(
                      [...range.getClientRects()].map((r) => Math.round(r.top)),
                    ).size,
                  };
                }),
          ),
        );
        const [start, earlier, later, end] = buttons;
        expect(
          buttons.every((button) => button.top >= box.bottom - 1),
          `${label}: a move button beside or above its label`,
        ).toBe(true);
        // In reading order: start before earlier and later before end, to the right of them in right to left
        const before = (a: typeof start, b: typeof start) =>
          rtl ? a.left > b.left : a.left < b.left;
        // Each line's last button in reading order ends at the content box's inline end
        const atEnd = (button: typeof start) =>
          Math.abs(
            rtl ? button.left - content.left : button.right - content.right,
          ) <= 1;
        expect({
          firstLine: start.top === earlier.top && before(start, earlier),
          secondLine: later.top === end.top && before(later, end),
          below: later.top > start.top,
          atEnd: atEnd(earlier) && atEnd(end),
          oneLineEach: buttons.map((button) => button.lines),
        }).toEqual({
          firstLine: true,
          secondLine: true,
          below: true,
          atEnd: true,
          oneLineEach: [1, 1, 1, 1],
        });
      }
    });
});
