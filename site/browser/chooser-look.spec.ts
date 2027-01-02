// COL-40: the open column chooser lies under "Columns" with its inline-end edge at the button's and has the filter
// dialog's look; COL-42: how its entries are laid out, against site/columns.html. "Widths
// given" sets `columnState.widths` `{}`.
import { expect, test, type Page } from "@playwright/test";
import {
  chooser,
  columnsButton,
  more,
  pressMore,
  set,
} from "./columns-page.ts";
import { edgesShown } from "./reads.ts";

const TOLERANCE = 1;

// The page as served, or "inset": its main element given 100 px of padding at its inline end, so "Columns" ends 100 px
// before the viewport's edge; `rtl` puts `dir="rtl"` on the page's html element first; `widths` gives the widths
async function open(
  page: Page,
  {
    inset = false,
    rtl = false,
    widths = false,
    query = "",
    apart = undefined as
      { page: string; table: string; room: number } | undefined,
  } = {},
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
  // The table in another direction than the page, with `room` beside it on both sides
  if (apart)
    await page.evaluate((given) => {
      document.documentElement.dir = given.page;
      const main = document.querySelector("main");
      if (main === null) throw new Error("could not check: no main");
      main.dir = given.table;
      main.style.paddingInline = `${String(given.room)}px`;
    }, apart);
  await columnsButton(page).click();
  // The widths given: the columns have their separators (COL-21), so the rows run on a resizable table
  if (widths)
    await expect(
      page.getByRole("separator").first(),
      "could not check: the widths gave no separator",
    ).toBeAttached();
  // The chooser puts focus on its first field on its toggle, which Chromium sends as late as the next frame (COL-26),
  // and that focus could scroll the page: the boxes are read after it, in one turn. The first field is a box, or the
  // find field with `?many` (COL-44)
  await expect(chooser(page).locator("input").first()).toBeFocused();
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

    // Firefox 162 lays an anchored box of another direction than the page's out mirrored: here partly off the window
    for (const [html, table] of [
      ["ltr", "rtl"],
      ["rtl", "ltr"],
    ] as const)
      for (const room of [0, 90, 120])
        test(`dir ${table} in a page of dir ${html}, ${String(room)} px beside the table: under the button, whole, at the button's end where there is room`, async ({
          page,
        }) => {
          const { button, box, shown } = await open(page, {
            widths,
            apart: { page: html, table, room },
          });
          expectUnder({ button, box, shown });
          expectWhole({ button, box, shown });
          const [start, end] =
            table === "rtl"
              ? [box.x, button.x]
              : [box.x + box.width, button.x + button.width];
          expect(Math.abs(start - end)).toBeLessThanOrEqual(TOLERANCE);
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
  test.describe(`COL-40, the open chooser lies under Columns, its end at the button's end${widths ? ", widths given" : ""}`, () => {
    placementRows(widths);
  });

// A page scrolled sideways can leave "Columns" half outside the window: the chooser was cut by as much (#1848)
// @spec("COL-40")
test.describe("COL-40, half of Columns past the window's edge, its visible half pressed", () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 320, height: 700 },
  ])
    for (const side of ["left", "right"] as const)
      for (const dir of ["ltr", "rtl"] as const)
        test(`${String(viewport.width)} px wide, ${side} edge, dir ${dir}: the chooser is whole, under the button`, async ({
          page,
        }) => {
          await page.setViewportSize(viewport);
          await page.goto("/columns.html");
          const edge = side === "left" ? 0 : viewport.width;
          const button = await columnsButton(page).evaluate(
            (element, [value, at]) => {
              document.documentElement.dir = value;
              document.documentElement.style.overflowX = "clip";
              const main = element.closest("main");
              if (main === null) throw new Error("could not check: no main");
              const middle = (): number => {
                const { left, width } = element.getBoundingClientRect();
                return left + width / 2;
              };
              main.style.position = "relative";
              main.style.left = `${String(at - middle())}px`;
              const { width, top, height } = element.getBoundingClientRect();
              return { middle: middle(), width, top, height };
            },
            [dir, edge] as const,
          );
          expect(
            Math.abs(button.middle - edge),
            "could not check: the window's edge does not cut the button in half",
          ).toBeLessThanOrEqual(TOLERANCE);
          // The mouse itself: a locator's click would scroll the button into the window first
          await page.mouse.click(
            edge + (side === "left" ? 1 : -1) * (button.width / 4),
            button.top + button.height / 2,
          );
          await expect(chooser(page).locator("input").first()).toBeFocused();
          const box = await chooser(page).evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x, y, width, height };
          });
          expect(box.x).toBeGreaterThanOrEqual(-TOLERANCE);
          expect(box.x + box.width).toBeLessThanOrEqual(
            viewport.width + TOLERANCE,
          );
          expect(
            Math.abs(box.y - (button.top + button.height)),
          ).toBeLessThanOrEqual(TOLERANCE);
          const shown = await edgesShown(chooser(page), box);
          expect(shown, "the chooser is covered or clipped").toEqual([
            true,
            true,
            true,
            true,
          ]);
        });
});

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
test.describe("COL-40, the chooser's look", () => {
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
    await expect.poll(() => lookOf(page, "Columns")).toEqual(filter);
    // And THEME-52's own values, so the row cannot pass on a look both dialogs have lost
    expect(filter["padding-top"]).toBe("12px");
    const shadow = await page.evaluate(() => {
      const element = document.createElement("div");
      element.style.boxShadow =
        "0 4px 16px color-mix(in srgb, CanvasText 18%, transparent)";
      document.body.append(element);
      const found = getComputedStyle(element).boxShadow;
      element.remove();
      return found;
    });
    expect(filter["box-shadow"]).toBe(shadow);
  });

  // The chooser's visible buttons (those with a box: a closed line has none) by the row they sit in (buttons whose
  // vertical centres are within half a button's height belong to one row, "More actions" among them): whether each
  // row's last button ends at the dialog's content edge (its border box less its border and padding), at the inline end,
  // which is the left one with `rtl`; and, for each entry (from its box to the next box in the document), the names of
  // its buttons and the buttons or label text that do not follow the one before in reading order (on a later line or,
  // on the same line, further along the inline axis), and whether its open line lies below "More actions". The rows
  // are the lines as drawn, whatever an entry's structure
  const rowsOf = (page: Page, rtl = false) =>
    chooser(page).evaluate((dialog, rtl) => {
      const style = getComputedStyle(dialog);
      const at = dialog.getBoundingClientRect();
      const contentEnd = rtl
        ? at.left +
          parseFloat(style.borderLeftWidth) +
          parseFloat(style.paddingLeft)
        : at.right -
          parseFloat(style.borderRightWidth) -
          parseFloat(style.paddingRight);
      const buttons = [...dialog.querySelectorAll("button")].flatMap((el) => {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) return [];
        const name = (el.textContent ?? "").replace(/\s+/g, " ").trim();
        return [
          {
            el,
            name,
            top: box.top,
            bottom: box.bottom,
            left: box.left,
            right: box.right,
            centre: (box.top + box.bottom) / 2,
            height: box.height,
          },
        ];
      });
      type Spot = { top: number; bottom: number; left: number; right: number };
      const follows = (before: Spot, item: Spot) =>
        item.top >= before.bottom - 1 ||
        (item.top < before.bottom &&
          before.top < item.bottom &&
          (rtl
            ? item.right <= before.left + 1
            : item.left >= before.right - 1));
      const rows: (typeof buttons)[] = [];
      for (const button of [...buttons].sort((a, b) => a.centre - b.centre)) {
        const row = rows.at(-1);
        if (row && button.centre - row[0].centre <= button.height / 2)
          row.push(button);
        else rows.push([button]);
      }
      // The label's text, not the box inside the label
      const textOf = (label: Element | null) => {
        const walker = document.createTreeWalker(
          label ?? dialog,
          NodeFilter.SHOW_TEXT,
        );
        for (let node = walker.nextNode(); node; node = walker.nextNode())
          if ((node.textContent ?? "").trim() !== "") return node;
        throw new Error("could not check: no label text");
      };
      const boxes = [...dialog.querySelectorAll('input[type="checkbox"]')];
      const entries = boxes.map((box, index) => {
        const next = boxes[index + 1];
        const mine = buttons.filter(
          ({ el }) =>
            box.compareDocumentPosition(el) &
              Node.DOCUMENT_POSITION_FOLLOWING &&
            (!next ||
              next.compareDocumentPosition(el) &
                Node.DOCUMENT_POSITION_PRECEDING),
        );
        const range = document.createRange();
        range.selectNodeContents(textOf(box.closest("label")));
        // A DOMRect spreads to nothing: its four edges by name
        const spot = (rect: DOMRect) => ({
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
        });
        const sequence = [
          { name: "box", ...spot(box.getBoundingClientRect()) },
          { name: "label", ...spot(range.getBoundingClientRect()) },
          ...mine,
        ];
        const toggle = mine[2];
        // The box, the label's text and the three buttons of the line: their vertical centres within 1 px of each other
        const centres = [...sequence.slice(0, 2), ...mine.slice(0, 3)].map(
          ({ top, bottom }) => (top + bottom) / 2,
        );
        return {
          oneLine: Math.max(...centres) - Math.min(...centres) <= 1,
          names: mine.map(({ name }) => name),
          unordered: sequence
            .slice(1)
            .filter((item, place) => !follows(sequence[place], item))
            .map(({ name }) => name),
          below: mine
            .slice(3)
            .every(
              ({ top }) => toggle !== undefined && top >= toggle.bottom - 1,
            ),
        };
      });
      return {
        count: buttons.length,
        entries,
        ends: rows.map((row) => {
          const last = rtl
            ? Math.min(...row.map((button) => button.left))
            : Math.max(...row.map((button) => button.right));
          return Math.abs(last - contentEnd) <= 1;
        }),
      };
    }, rtl);
  // Every box, label and button but the width buttons: its place (whole px, as the statement's positions are within 1 px)
  // down from its entry's label, or from the dialog's top with `absolute`
  const placesOf = (page: Page, absolute = false) =>
    chooser(page).evaluate((dialog, absolute) => {
      const origin = dialog.getBoundingClientRect();
      // Each entry starts at its label: the places are across the dialog and down from that label, so the lines an
      // entry holds below do not move the next entry's places
      let top = absolute ? origin.y : 0;
      return [...dialog.querySelectorAll("input, label, button")]
        .filter(
          (el) => !/^(Narrower|Wider) /.test((el.textContent ?? "").trim()),
        )
        .map((element) => {
          const at = element.getBoundingClientRect();
          if (!absolute && element.matches("label")) top = at.y;
          return [at.x - origin.x, at.y - top, at.width, at.height].map(
            Math.round,
          );
        });
    }, absolute);

  // @spec("COL-42")
  test.describe("COL-42, an entry reads box, label and its buttons in order, the last button of each line at the inline end", () => {
    const openPage = async (
      page: Page,
      rtl: boolean,
      widths = false,
      query = "",
    ) => {
      await page.goto(`/columns.html${query}`);
      await expect(columnsButton(page)).toBeVisible();
      if (widths) await set(page, { columnState: { hidden: [], widths: {} } });
      if (rtl)
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      await columnsButton(page).click();
      await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
    };
    // The entries read, each box, label and its three buttons on one line: three, each with the buttons it should hold (three, and with `opened` that entry's two line buttons below
    // "More actions" too), in reading order, each line's last button at the inline end
    const expectEntries = async (
      page: Page,
      rtl: boolean,
      opened: number | null,
      line = 2,
    ) => {
      const found = await rowsOf(page, rtl);
      expect(found.entries, "could not check: not three entries").toHaveLength(
        3,
      );
      expect(
        found.count,
        "could not check: the buttons are missing",
      ).toBeGreaterThanOrEqual(9);
      expect(found.entries.map(({ names }) => names.length)).toEqual(
        [0, 1, 2].map((index) => (index === opened ? 3 + line : 3)),
      );
      expect(found.entries.map(({ names }) => names.slice(0, 3))).toEqual(
        ["Name", "Code", "Date"].map((label) => [
          `Move earlier ${label}`,
          `Move later ${label}`,
          `More actions ${label}`,
        ]),
      );
      expect(found.entries.map(({ unordered }) => unordered)).toEqual([
        [],
        [],
        [],
      ]);
      expect(
        found.entries.map(({ oneLine }) => oneLine),
        "the box, the label and the three buttons are not on one line",
      ).toEqual([true, true, true]);
      expect(found.entries.every(({ below }) => below)).toBe(true);
      expect(found.ends.every(Boolean)).toBe(true);
    };
    const pressCode = async (page: Page) => {
      await pressMore(page, "Code");
      await expect(
        more(page, "Code"),
        "could not check: Code's line did not open",
      ).toHaveAttribute("aria-expanded", "true");
    };

    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 320, height: 700 },
    ])
      test.describe(`${String(viewport.width)} by ${String(viewport.height)}`, () => {
        test.use({ viewport });
        test("every line closed: the box, the label, Move earlier, Move later and More actions in reading order, each line's last button at the content box's inline end", async ({
          page,
        }) => {
          await openPage(page, false);
          await expectEntries(page, false, null);
        });
        test("Code's line open: the same, and the open line below More actions Code, its last button at the inline end", async ({
          page,
        }) => {
          await openPage(page, false);
          await pressCode(page);
          await expectEntries(page, false, 1);
        });
      });

    test.describe("320 by 700, widths {}", () => {
      test.use({ viewport: { width: 320, height: 700 } });
      test("Code's line open: the same, with four buttons in Code's line, its last button at the inline end", async ({
        page,
      }) => {
        await openPage(page, false, true);
        await pressCode(page);
        await expectEntries(page, false, 1, 4);
      });
    });

    // `?longlabel` gives Code the label of the row, with a word longer than the label's room
    test.describe("320 by 700, Code's long label", () => {
      test.use({ viewport: { width: 320, height: 700 } });
      test("the label's text wraps within its place between the box and Move earlier; the box and the three buttons, 24 by 24, on one line; the dialog does not scroll sideways", async ({
        page,
      }) => {
        await openPage(page, false, false, "?longlabel");
        const found = await chooser(page).evaluate((dialog) => {
          const boxes = [...dialog.querySelectorAll('input[type="checkbox"]')];
          const mine = [...dialog.querySelectorAll("button")].filter(
            (el) =>
              boxes[1].compareDocumentPosition(el) &
                Node.DOCUMENT_POSITION_FOLLOWING &&
              boxes[2].compareDocumentPosition(el) &
                Node.DOCUMENT_POSITION_PRECEDING,
          );
          const label = boxes[1].closest("label") as Element;
          const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
          let text: Node | null = null;
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            if ((node.textContent ?? "").trim() !== "") text = node;
          if (text === null) throw new Error("could not check: no label text");
          const range = document.createRange();
          range.selectNodeContents(text);
          const rects = [...range.getClientRects()];
          const first = (mine[0] as Element).getBoundingClientRect();
          const check = boxes[1].getBoundingClientRect();
          const text0 = range.getBoundingClientRect();
          const centres = [
            check,
            ...mine.slice(0, 3).map((el) => el.getBoundingClientRect()),
          ].map(({ top, bottom }) => (top + bottom) / 2);
          return {
            lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
            between:
              text0.left >= check.right - 1 && text0.right <= first.left + 1,
            oneLine: Math.max(...centres) - Math.min(...centres) <= 1,
            sizes: mine.slice(0, 3).map((el) => {
              const { width, height } = el.getBoundingClientRect();
              return [Math.round(width), Math.round(height)];
            }),
            scroll: dialog.scrollWidth <= dialog.clientWidth,
          };
        });
        expect(found.lines, "the label text is on one line").toBeGreaterThan(1);
        expect(found.between, "the label is not between box and button").toBe(
          true,
        );
        expect(found.oneLine, "box and buttons are not on one line").toBe(true);
        expect(found.sizes, "a button is not 24 by 24").toEqual(
          Array(3).fill([24, 24]),
        );
        expect(found.scroll, "the dialog scrolls sideways").toBe(true);
      });
    });

    test("press More actions Code: every box, label and button above Code's open line is where it was", async ({
      page,
    }) => {
      await openPage(page, false);
      const before = await placesOf(page, true);
      await pressCode(page);
      const after = await placesOf(page, true);
      // Name's and Code's entries (a label, its box and three buttons each) lie above Code's line, which follows them
      expect(
        before,
        "could not check: the entries are not three of five items",
      ).toHaveLength(15);
      expect(
        after.length,
        "could not check: the press showed no line",
      ).toBeGreaterThan(before.length);
      expect(after.slice(0, 10)).toEqual(before.slice(0, 10));
    });

    test("dir=\"rtl\": the rows above mirrored, reading order from the right, each line's last button at the content box's left edge", async ({
      page,
    }) => {
      await openPage(page, true);
      await expectEntries(page, true, null);
      await pressCode(page);
      await expectEntries(page, true, 1);
    });
  });
});
