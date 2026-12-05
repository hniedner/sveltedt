// COL-40: the open column chooser lies under "Columns" with its inline-end edge at the button's, has the filter
// dialog's look, and gives each entry's label the free width (spec/table.md section 12), against site/columns.html.
import { expect, test, type Page } from "@playwright/test";
import { chooser, columnsButton } from "./columns-page.ts";
import { edgesShown } from "./reads.ts";

const TOLERANCE = 1;

// The page as served, or "inset": its main element given 100 px of padding at its inline end, so "Columns" ends 100 px
// before the viewport's edge; `rtl` puts `dir="rtl"` on the page's html element first
async function open(page: Page, { inset = false, rtl = false } = {}) {
  await page.goto("/columns.html");
  await expect(columnsButton(page)).toBeVisible();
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

// @spec("COL-40")
test.describe("COL-40, the open chooser lies under Columns, its end at the button's end", () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 320, height: 700 },
  ])
    test.describe(`${String(viewport.width)} by ${String(viewport.height)}`, () => {
      test.use({ viewport });

      test("as served: under the button, its right edge at the button's, whole", async ({
        page,
      }) => {
        const found = await open(page);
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
      const found = await open(page, { inset: true });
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
      const found = await open(page, { inset: true, rtl: true });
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
      const found = await open(page, { inset: true });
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

  test("as served: each entry's buttons end at the dialog's content edge, each at least 24 by 24, at 0.875 of its font", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await columnsButton(page).click();
    await expect(chooser(page).getByRole("checkbox").first()).toBeFocused();
    const found = await chooser(page).evaluate((dialog) => {
      const style = getComputedStyle(dialog);
      const contentEnd =
        dialog.getBoundingClientRect().right -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingRight);
      const font = parseFloat(style.fontSize);
      // An entry: the element that holds a box's label and the entry's buttons
      const entries = [...dialog.querySelectorAll("input[type=checkbox]")].map(
        (box) => box.closest("label")?.parentElement ?? dialog,
      );
      return entries.map((entry) => {
        const buttons = [...entry.querySelectorAll(":scope > button")];
        const last = buttons.at(-1);
        if (last === undefined) throw new Error("could not check: no button");
        // The width of the label's content, which the free width would not change
        const range = document.createRange();
        range.selectNodeContents(entry.querySelector("label") ?? entry);
        return {
          text: range.getBoundingClientRect().width,
          end: Math.abs(last.getBoundingClientRect().right - contentEnd) <= 1,
          sizes: buttons.every((button) => {
            const box = button.getBoundingClientRect();
            return box.width >= 24 && box.height >= 24;
          }),
          fonts: buttons.every(
            (button) =>
              Math.abs(
                parseFloat(getComputedStyle(button).fontSize) - 0.875 * font,
              ) <= 0.01,
          ),
        };
      });
    });
    expect(
      found,
      "could not check: the chooser has no three entries",
    ).toHaveLength(3);
    // Labels of one width would end their buttons alike without the free width: the row needs them apart
    const texts = found.map((entry) => entry.text);
    expect(
      Math.max(...texts) - Math.min(...texts),
      "could not check: the labels are of one width",
    ).toBeGreaterThan(1);
    for (const { end, sizes, fonts } of found)
      expect({ end, sizes, fonts }).toEqual({
        end: true,
        sizes: true,
        fonts: true,
      });
  });
});
