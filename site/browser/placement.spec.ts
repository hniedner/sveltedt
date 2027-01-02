// FILT-69: the open filter dialog lies next to its button where the viewport has room, and centred where it has not or
// where the browser lacks anchor positioning, against site/filter-dialog.html under Tailwind 4.
import { expect, test, type Page } from "@playwright/test";
import { edgesShown, settled } from "./reads.ts";

const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 1280, height: 800 },
];
const TOLERANCE = 1;

// Presses "Filter <column>" and measures the dialog it opens
async function openAndMeasure(page: Page, column: string) {
  await page
    .getByRole("button", { name: `Filter ${column}`, exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: `${column} filter`,
    exact: true,
  });
  await expect(dialog).toBeVisible();
  // Measured once its frames have run, as the re-layout row does: the dialog must be whole then, and a poll would
  // excuse one that opens clipped and then moves
  await settled(page);
  return measure(page, column);
}

// The button and the open dialog's boxes, and the viewport's size without scrollbars, read in one turn
async function measure(page: Page, column: string) {
  const dialog = page.getByRole("dialog", {
    name: `${column} filter`,
    exact: true,
  });
  const measured = await page.evaluate((name) => {
    const rect = (element: Element | null) => {
      if (element === null) throw new Error("could not check: no such element");
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      button: rect(document.querySelector(`[aria-label="Filter ${name}"]`)),
      box: rect(document.querySelector(`[aria-label="${name} filter"]`)),
      view: {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      },
    };
  }, column);
  const shown = await edgesShown(dialog, measured.box);
  return { ...measured, shown, dialog };
}
type Measured = Awaited<ReturnType<typeof openAndMeasure>>;

const expectWhole = ({ shown }: Measured) =>
  expect(shown, "the dialog is covered or clipped").toEqual([
    true,
    true,
    true,
    true,
  ]);
const expectNextTo = ({ box, button }: Measured) => {
  expect(box.x, "the dialog ends left of the button").toBeLessThan(
    button.x + button.width,
  );
  expect(
    box.x + box.width,
    "the dialog starts right of the button",
  ).toBeGreaterThan(button.x);
};
const expectEven = ({ box, view }: Measured) =>
  expect(
    Math.abs(box.x - (view.width - box.x - box.width)),
    "left and right gaps differ",
  ).toBeLessThanOrEqual(TOLERANCE);
const expectInside = ({ box, view }: Measured) => {
  expect(box.x).toBeGreaterThanOrEqual(-TOLERANCE);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + TOLERANCE);
};
const expectCentred = (found: Measured) => {
  const { box, view } = found;
  expectEven(found);
  expect(
    Math.abs(box.y - (view.height - box.y - box.height)),
    "top and bottom gaps differ",
  ).toBeLessThanOrEqual(TOLERANCE);
};

// @spec("FILT-69")
test.describe("FILT-69", () => {
  for (const viewport of VIEWPORTS) {
    const size = `${String(viewport.width)} by ${String(viewport.height)}`;
    test.describe(size, () => {
      test.use({ viewport });

      for (const column of ["Name", "Kind"])
        test(`the table at the top, press "Filter ${column}": its top edge at the button's bottom edge, next to it, whole`, async ({
          page,
        }) => {
          await page.goto("/filter-dialog.html");
          const found = await openAndMeasure(page, column);
          expect(
            Math.abs(found.box.y - (found.button.y + found.button.height)),
          ).toBeLessThanOrEqual(TOLERANCE);
          expectNextTo(found);
          expectWhole(found);
        });

      test('the table moved down, press "Filter Kind": its bottom edge at the button\'s top edge, next to it, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html");
        // The page's main element grows at its top, through the CSSOM, until the button's bottom edge is 50 px above the
        // viewport's, whatever the fonts make of the header's height
        await page
          .getByRole("button", { name: "Filter Kind", exact: true })
          .evaluate((button) => {
            const main = button.closest("main");
            if (main === null) throw new Error("could not check: no main");
            const room =
              document.documentElement.clientHeight -
              button.getBoundingClientRect().bottom;
            main.style.paddingTop = `${String(room - 50)}px`;
          });
        const found = await openAndMeasure(page, "Kind");
        expect(
          Math.abs(
            found.view.height - (found.button.y + found.button.height) - 50,
          ),
          "could not check: the button is not 50 px above the viewport's bottom",
        ).toBeLessThanOrEqual(TOLERANCE);
        expect(
          Math.abs(found.box.y + found.box.height - found.button.y),
        ).toBeLessThanOrEqual(TOLERANCE);
        expectNextTo(found);
        expectWhole(found);
      });

      // A table scrolled sideways on a phone puts a button there. The dialog shrank to what lay beside it, down to 60 px, its
      // options broken letter by letter
      for (const [column, dir] of [
        ["Name", "ltr"],
        ["Kind", "ltr"],
        ["Kind", "rtl"],
      ] as const)
        test(`the button 60 px from the viewport's end, dir ${dir}, press "Filter ${column}": as wide as with room beside it, whole`, async ({
          page,
        }) => {
          await page.goto("/filter-dialog.html");
          // As wide as the dialog is with room beside it: the button at the start of a wide window
          await page.setViewportSize({ width: 1280, height: viewport.height });
          await page.evaluate((value) => {
            document.documentElement.dir = value;
          }, dir);
          const { box: roomy, dialog } = await openAndMeasure(page, column);
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          await page.setViewportSize(viewport);
          await page
            .getByRole("button", { name: `Filter ${column}`, exact: true })
            .evaluate((button, rtl) => {
              const main = button.closest("main");
              if (main === null) throw new Error("could not check: no main");
              const { left, right } = button.getBoundingClientRect();
              const room = rtl
                ? left
                : document.documentElement.clientWidth - right;
              main.style.position = "relative";
              main.style.insetInlineStart = `${String(room - 60)}px`;
              document.documentElement.style.overflowX = "clip";
            }, dir === "rtl");
          const found = await openAndMeasure(page, column);
          const { button, box, view } = found;
          expect(
            Math.abs(
              (dir === "rtl"
                ? button.x
                : view.width - button.x - button.width) - 60,
            ),
            "could not check: the button is not 60 px from the end",
          ).toBeLessThanOrEqual(TOLERANCE);
          const wanted = Math.min(roomy.width, view.width - 16);
          expect(Math.abs(box.width - wanted)).toBeLessThanOrEqual(TOLERANCE);
          expect(box.x).toBeGreaterThanOrEqual(-TOLERANCE);
          expect(box.x + box.width).toBeLessThanOrEqual(view.width + TOLERANCE);
          expectWhole(found);
        });

      // The corner of the window: too little room at the end and below
      for (const dir of ["ltr", "rtl"] as const)
        test(`the button 30 px from the window's end and 50 px from its bottom, dir ${dir}, press "Filter Kind": above the button, next to it, whole`, async ({
          page,
        }) => {
          await page.goto("/filter-dialog.html");
          await page
            .getByRole("button", { name: "Filter Kind", exact: true })
            .evaluate((button, value) => {
              document.documentElement.dir = value;
              document.documentElement.style.overflowX = "clip";
              const main = button.closest("main");
              if (main === null) throw new Error("could not check: no main");
              const { left, right, bottom } = button.getBoundingClientRect();
              const { clientWidth, clientHeight } = document.documentElement;
              const room = value === "rtl" ? left : clientWidth - right;
              main.style.position = "relative";
              main.style.insetInlineStart = `${String(room - 30)}px`;
              main.style.paddingTop = `${String(clientHeight - bottom - 50)}px`;
            }, dir);
          const found = await openAndMeasure(page, "Kind");
          const { box, button, view } = found;
          expect(
            [
              dir === "rtl" ? button.x : view.width - button.x - button.width,
              view.height - button.y - button.height,
            ].map(Math.round),
            "could not check: the button is not in the corner",
          ).toEqual([30, 50]);
          expect(Math.abs(box.y + box.height - button.y)).toBeLessThanOrEqual(
            TOLERANCE,
          );
          expectNextTo(found);
          expectInside(found);
          expectWhole(found);
        });

      // A page scrolled sideways can leave a button half outside the window: the dialog was cut by as much (#1848)
      for (const side of ["left", "right"] as const)
        for (const dir of ["ltr", "rtl"] as const)
          test(`half of the button past the window's ${side} edge, dir ${dir}, its visible half pressed: whole, next to it`, async ({
            page,
          }) => {
            await page.goto("/filter-dialog.html");
            const button = page.getByRole("button", {
              name: "Filter Kind",
              exact: true,
            });
            await button.evaluate(
              (element, [value, edge]) => {
                document.documentElement.dir = value;
                document.documentElement.style.overflowX = "clip";
                const main = element.closest("main");
                if (main === null) throw new Error("could not check: no main");
                const { left, width } = element.getBoundingClientRect();
                const at =
                  edge === "left" ? 0 : document.documentElement.clientWidth;
                main.style.position = "relative";
                main.style.left = `${String(at - width / 2 - left)}px`;
              },
              [dir, side] as const,
            );
            // The mouse itself: a locator's click would scroll the button into the window first
            const half = await button.evaluate((element) => {
              const { left, width, top, height } =
                element.getBoundingClientRect();
              return { middle: left + width / 2, width, y: top + height / 2 };
            });
            const edge = side === "left" ? 0 : page.viewportSize()?.width;
            expect(
              Math.abs(half.middle - (edge ?? NaN)),
              "could not check: the window's edge does not cut the button in half",
            ).toBeLessThanOrEqual(TOLERANCE);
            await page.mouse.click(
              half.middle + (side === "left" ? 1 : -1) * (half.width / 4),
              half.y,
            );
            await expect(
              page.getByRole("dialog", { name: "Kind filter", exact: true }),
            ).toBeVisible();
            await settled(page);
            const found = await measure(page, "Kind");
            const { box, view } = found;
            expect(box.x).toBeGreaterThanOrEqual(-TOLERANCE);
            expect(box.x + box.width).toBeLessThanOrEqual(
              view.width + TOLERANCE,
            );
            expectNextTo(found);
            expectWhole(found);
          });

      // Firefox 162 lays an anchored box of another direction than the page's out mirrored, off the window (2026-12-29)
      for (const [column, dir] of [
        ["Name", "rtl"],
        ["Kind", "rtl"],
        ["Name", "ltr"],
        ["Kind", "ltr"],
      ] as const)
        test(`dir ${dir} around the table in a page of the other direction, press "Filter ${column}": whole, under the button and next to it`, async ({
          page,
        }) => {
          await page.goto("/filter-dialog.html");
          await page.locator(".sdt").evaluate((root, value) => {
            document.documentElement.dir = value === "rtl" ? "ltr" : "rtl";
            (root.parentElement as HTMLElement).dir = value;
          }, dir);
          const found = await openAndMeasure(page, column);
          expect(found.box.x).toBeGreaterThanOrEqual(-TOLERANCE);
          expect(found.box.x + found.box.width).toBeLessThanOrEqual(
            found.view.width + TOLERANCE,
          );
          expectWhole(found);
          expectNextTo(found);
          expect(
            Math.abs(found.box.y - (found.button.y + found.button.height)),
          ).toBeLessThanOrEqual(TOLERANCE);
        });

      // The direction of the body alone is enough to part the table's from the page's; near the window's bottom edge the
      // dialog stands above its button
      test('dir rtl on the body alone, the table moved down, press "Filter Kind": its bottom edge at the button\'s top edge, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html");
        await page
          .getByRole("button", { name: "Filter Kind", exact: true })
          .evaluate((button) => {
            document.body.dir = "rtl";
            const main = button.closest("main");
            if (main === null) throw new Error("could not check: no main");
            const room =
              document.documentElement.clientHeight -
              button.getBoundingClientRect().bottom;
            main.style.paddingTop = `${String(room - 50)}px`;
          });
        const found = await openAndMeasure(page, "Kind");
        expect(
          Math.abs(found.box.y + found.box.height - found.button.y),
        ).toBeLessThanOrEqual(TOLERANCE);
        expectNextTo(found);
        expectInside(found);
        expectWhole(found);
      });

      // As an application keeps its column names on one line: the dialog stands inside the header cell and took it over,
      // so its text field ran up to 119 px past its end
      for (const column of ["Name", "Kind"])
        test(`header cells that do not wrap, press "Filter ${column}": the dialog's texts wrap, nothing runs past its end`, async ({
          page,
        }) => {
          await page.goto("/filter-dialog.html");
          await page
            .locator("thead th")
            .evaluateAll((cells) =>
              cells.forEach((cell) => (cell.style.whiteSpace = "nowrap")),
            );
          const { dialog } = await openAndMeasure(page, column);
          await expect(dialog).toHaveCSS("white-space", "normal");
          const [content, room] = await dialog.evaluate((element) => [
            element.scrollWidth,
            element.clientWidth,
          ]);
          expect(content).toBeLessThanOrEqual(room);
        });

      test('?many, press "Filter Kind": centred, no taller than the viewport less 16 px, whole, it scrolls', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?many");
        const found = await openAndMeasure(page, "Kind");
        expectCentred(found);
        expect(found.box.height).toBeLessThanOrEqual(
          found.view.height - 16 + TOLERANCE,
        );
        expectWhole(found);
        // Only a box that scrolls keeps a scroll position set on it
        await expect
          .poll(
            () =>
              found.dialog.evaluate((element) => {
                element.scrollTop = 50;
                return element.scrollTop;
              }),
            "the dialog does not scroll",
          )
          .toBeGreaterThan(0);
      });

      // The centred place is the last fallback, and Chromium tries five at most
      test('?many, dir rtl around the table in a page of the other direction, press "Filter Kind": centred, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?many");
        await page.locator(".sdt").evaluate((root) => {
          (root.parentElement as HTMLElement).dir = "rtl";
        });
        const found = await openAndMeasure(page, "Kind");
        expectCentred(found);
        expectWhole(found);
      });

      // A re-layout while the centred dialog is open, on a page scrolled down and sideways: the dialog stays where it was
      // (Firefox 159 laid it out again shifted by the scroll of the button's scroll containers, off the viewport, #1001)
      test('?many, the page scrolled, press "Filter Kind", then the page lays out again: centred, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?many");
        // Through the CSSOM: the page's main element grows by 300 px at its top and 40 px at its start, and by the
        // viewport's height at its bottom; an empty block twice the viewport's width follows it; the page scrolls by the
        // growth at the top and start, so the button stays where it was in the viewport while the page is scrolled both
        // ways
        await page.evaluate(() => {
          const main = document.querySelector("main");
          if (main === null) throw new Error("could not check: no main");
          main.style.paddingBlock = "300px 100vh";
          main.style.paddingInlineStart = "40px";
          const wide = document.createElement("div");
          wide.style.inlineSize = "200vw";
          wide.style.blockSize = "1px";
          document.body.append(wide);
          window.scrollTo(40, 300);
        });
        const scroll = () =>
          page.evaluate(() => [window.scrollX, window.scrollY]);
        await expect
          .poll(scroll, "could not check: the page did not scroll")
          .toEqual([40, 300]);
        const before = await openAndMeasure(page, "Kind");
        await expect
          .poll(scroll, "could not check: opening the dialog scrolled the page")
          .toEqual([40, 300]);
        expectCentred(before);
        // A text added to the page's heading: the page lays out again; two frames let it paint
        await page.evaluate(() => {
          const heading = document.querySelector("h1");
          if (heading === null) throw new Error("could not check: no heading");
          heading.append(" (laid out again)");
        });
        await settled(page);
        await expect
          .poll(scroll, "could not check: the page's scroll changed")
          .toEqual([40, 300]);
        const after = await measure(page, "Kind");
        expectCentred(after);
        expectWhole(after);
      });

      test('the stylesheet\'s @supports rule deleted, press "Filter Kind": centred, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html");
        // A browser below anchor positioning (PRD-E1) skips the rule: delete it through the CSSOM
        await page.evaluate(() => {
          // Every @supports rule on anchor positioning that holds the dialog's class, counted
          const drop = (container: {
            cssRules: CSSRuleList;
            deleteRule(index: number): void;
          }): number => {
            let dropped = 0;
            for (const [index, rule] of [
              ...[...container.cssRules].entries(),
            ].reverse()) {
              if (
                rule instanceof CSSSupportsRule &&
                rule.conditionText.includes("position-area") &&
                rule.cssText.includes(".sdt-dialog")
              ) {
                container.deleteRule(index);
                dropped += 1;
              } else if (rule instanceof CSSGroupingRule) dropped += drop(rule);
            }
            return dropped;
          };
          const dropped = [...document.styleSheets].reduce(
            (sum, sheet) => sum + drop(sheet),
            0,
          );
          if (dropped !== 1)
            throw new Error(
              `could not check: ${String(dropped)} @supports rules on anchor positioning hold .sdt-dialog, not 1`,
            );
        });
        const found = await openAndMeasure(page, "Kind");
        expectCentred(found);
        expectWhole(found);
      });
    });
  }
});
