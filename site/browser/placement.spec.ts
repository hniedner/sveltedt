// FILT-69: the open filter dialog lies next to its button where the viewport has room, and centred where it has not or
// where the browser lacks anchor positioning (spec/table.md section 11), against site/filter-dialog.html under Tailwind 4.
import { expect, test, type Page } from "@playwright/test";
import { edgesShown } from "./reads.ts";

const VIEWPORTS = [
  { width: 320, height: 700 },
  { width: 1280, height: 800 },
];
const TOLERANCE = 1;

// The button and the open dialog's boxes, and the viewport's size without scrollbars, read in one turn
async function openAndMeasure(page: Page, column: string) {
  await page
    .getByRole("button", { name: `Filter ${column}`, exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: `${column} filter`,
    exact: true,
  });
  await expect(dialog).toBeVisible();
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

      test('?low, press "Filter Kind": its bottom edge at the button\'s top edge, next to it, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?low");
        const found = await openAndMeasure(page, "Kind");
        expect(
          Math.abs(found.box.y + found.box.height - found.button.y),
        ).toBeLessThanOrEqual(TOLERANCE);
        expectNextTo(found);
        expectWhole(found);
      });

      test('?many, press "Filter Kind": centred, no taller than the viewport less 16 px, whole, its list scrolls', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html?many");
        const found = await openAndMeasure(page, "Kind");
        expectCentred(found);
        expect(found.box.height).toBeLessThanOrEqual(
          found.view.height - 16 + TOLERANCE,
        );
        expectWhole(found);
        expect(
          await found.dialog.evaluate(
            (element) => element.scrollHeight > element.clientHeight,
          ),
          "the list does not scroll",
        ).toBe(true);
      });

      test('the stylesheet\'s @supports rule deleted, press "Filter Kind": centred, whole', async ({
        page,
      }) => {
        await page.goto("/filter-dialog.html");
        // A browser below anchor positioning (PRD-E1) skips the rule: delete it through the CSSOM
        await page.evaluate(() => {
          const drop = (container: {
            cssRules: CSSRuleList;
            deleteRule(index: number): void;
          }): boolean => {
            for (const [index, rule] of [...container.cssRules].entries()) {
              if (
                rule instanceof CSSSupportsRule &&
                rule.cssText.includes(".sdt-dialog")
              ) {
                container.deleteRule(index);
                return true;
              }
              if (rule instanceof CSSGroupingRule && drop(rule)) return true;
            }
            return false;
          };
          const found = [...document.styleSheets].some(drop);
          if (!found)
            throw new Error(
              "could not find the rule: no @supports rule holds .sdt-dialog",
            );
        });
        const found = await openAndMeasure(page, "Kind");
        expectCentred(found);
        expectWhole(found);
      });
    });
  }
});
