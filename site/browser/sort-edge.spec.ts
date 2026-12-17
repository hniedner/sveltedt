// A sortable column's sort button sits at the edge its `align` names (spec/table.md THEME-30), against
// site/columns.html?align=<value>: Code sortable, no filter, its `align` the value; the test makes it 300 px wide and
// resizable (`columnState.widths`, with the page's `oncolumnstate`) and sorts by it, so its mark shows
import { expect, test } from "@playwright/test";
import { headerOf, set } from "./columns-page.ts";

const rows = [
  { align: "start", dir: "ltr", edge: "left" },
  { align: "end", dir: "ltr", edge: "right" },
  { align: "center", dir: "ltr", edge: "centre" },
  { align: "start", dir: "rtl", edge: "right" },
  { align: "end", dir: "rtl", edge: "left" },
] as const;

// The sort button's border box, and the free span: the part of the header cell's content box on the button's line
// not covered by the grip's box, the gap after it (THEME-58: 0.375em of the button's font size) or the separator's box
const measure = (page: Parameters<typeof headerOf>[0]) =>
  headerOf(page, "Code").evaluate((th) => {
    const box = (selector: string) => {
      const element = th.querySelector(selector);
      if (element === null) throw new Error(`could not check: no ${selector}`);
      return element.getBoundingClientRect();
    };
    const button = box(".sdt-sort");
    const grip = box(".sdt-grip");
    const separator = box(".sdt-separator");
    const style = getComputedStyle(th);
    const cell = th.getBoundingClientRect();
    const left =
      cell.left +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.paddingLeft);
    const right =
      cell.right -
      parseFloat(style.borderRightWidth) -
      parseFloat(style.paddingRight);
    const gap =
      0.375 *
      parseFloat(getComputedStyle(th.querySelector(".sdt-sort")!).fontSize);
    const sameLine = (rect: DOMRect) =>
      rect.top < button.bottom && rect.bottom > button.top;
    if (!sameLine(grip) || !sameLine(separator))
      throw new Error(
        "could not check: the grip or separator is off the button's line",
      );
    // In a right-to-left cell the grip is at the right and the separator at the left
    const rtl = style.direction === "rtl";
    const free = rtl
      ? {
          left: Math.max(left, separator.right),
          right: Math.min(right, grip.left - gap),
        }
      : {
          left: Math.max(left, grip.right + gap),
          right: Math.min(right, separator.left),
        };
    return { button: { left: button.left, right: button.right }, free };
  });

// @spec("THEME-30")
test.describe("THEME-30, a sortable column's sort button, holding its text and its mark, sits at the edge its align names", () => {
  for (const row of rows)
    test(`align '${row.align}', ${row.dir}: the button's and the free span's ${row.edge} edges are equal`, async ({
      page,
    }) => {
      await page.goto(`/columns.html?align=${row.align}`);
      await page.evaluate((d) => (document.documentElement.dir = d), row.dir);
      await set(page, {
        columnState: { hidden: [], widths: { code: 300 } },
        sort: [{ id: "code", direction: "asc" }],
      });
      const cell = headerOf(page, "Code");
      await expect(cell, "could not check: Code is not sorted").toHaveAttribute(
        "aria-sort",
        "ascending",
      );
      await expect(
        cell.getByRole("separator"),
        "could not check: Code is not resizable",
      ).toHaveCount(1);
      const { button, free } = await measure(page);
      expect(
        free.right - free.left - (button.right - button.left),
        "could not check: the button is not at least 100 px narrower than the free span",
      ).toBeGreaterThanOrEqual(100);
      const at = {
        left: [button.left, free.left],
        right: [button.right, free.right],
        centre: [
          (button.left + button.right) / 2,
          (free.left + free.right) / 2,
        ],
      }[row.edge];
      expect(
        Math.abs(at[0] - at[1]),
        `the button's ${row.edge} edge is at ${at[0]} px, the free span's at ${at[1]} px`,
      ).toBeLessThanOrEqual(1);
    });
});
