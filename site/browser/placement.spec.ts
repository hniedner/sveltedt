// FILT-69: the open filter dialog lies next to its button where the viewport has room, and centred where it has not or
// where the browser lacks anchor positioning (spec/table.md section 11), against site/filter-dialog.html under Tailwind 4.
import { expect, test, type Page } from "./fixture.ts";
import { edgesShown } from "./reads.ts";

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
const expectCentred = ({ box, view }: Measured) => {
  expect(
    Math.abs(box.x - (view.width - box.x - box.width)),
    "left and right gaps differ",
  ).toBeLessThanOrEqual(TOLERANCE);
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
        expect(
          await found.dialog.evaluate((element) => {
            element.scrollTop = 50;
            return element.scrollTop;
          }),
          "the dialog does not scroll",
        ).toBeGreaterThan(0);
      });

      // A re-layout while the centred dialog is open, on a page scrolled down: the dialog stays where it was (Firefox 159
      // laid it out again shifted by the page's scroll, off the viewport, #1001)
      test('?many, the page scrolled, press "Filter Kind", then the page lays out again: centred, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?many");
        // The page's main element grows through the CSSOM, by 300 px at its top and a viewport's height at its bottom,
        // and the page scrolls down 300 px: the button stays where it was in the viewport while the page is scrolled
        const scrolled = await page.evaluate(() => {
          const main = document.querySelector("main");
          if (main === null) throw new Error("could not check: no main");
          main.style.paddingBlock = "300px 100vh";
          window.scrollTo(0, 300);
          return window.scrollY;
        });
        expect(scrolled, "could not check: the page did not scroll").toBe(300);
        const before = await openAndMeasure(page, "Kind");
        expectCentred(before);
        // A text added to the page's heading: the page lays out again; two frames let it paint
        await page.evaluate(async () => {
          const heading = document.querySelector("h1");
          if (heading === null) throw new Error("could not check: no heading");
          heading.append(" (laid out again)");
          for (let frame = 0; frame < 2; frame++)
            await new Promise((done) => requestAnimationFrame(done));
        });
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
