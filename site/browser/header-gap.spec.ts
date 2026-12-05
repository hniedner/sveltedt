// The gap between the parts of a header cell (spec/table.md THEME-58), against site/columns.html (Name: a grip, a sort
// button, a sort mark once sorted, a filter button), site/filters.html (Region: sortable with a filter; Link: not
// sortable, with a filter) and site/table.html (Name: its label alone). A part is found by its place in the cell, not by
// its class or text, so a later sort mark of another shape keeps these rows.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { headerOf, set } from "./columns-page.ts";

type Measure = {
  // Each part's inline start and end along the writing direction (negated x under rtl), and its font size
  parts: { start: number; end: number; fontSize: number }[];
  // The inline start of the cell's content box, in the same axis
  contentStart: number;
  height: number;
};

// The cell's parts in document order: each rendered element child, and its label's text where the label is bare text
const measure = (cell: Locator): Promise<Measure> =>
  cell.evaluate((th) => {
    const rtl = getComputedStyle(th).direction === "rtl";
    const axis = (rect: DOMRect) =>
      rtl
        ? { start: -rect.right, end: -rect.left }
        : { start: rect.left, end: rect.right };
    const boxOf = (node: ChildNode): { rect: DOMRect; of: Element } | null => {
      if (node instanceof Element)
        return getComputedStyle(node).display === "none"
          ? null
          : { rect: node.getBoundingClientRect(), of: node };
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim())
        return null;
      const range = document.createRange();
      range.selectNodeContents(node);
      return { rect: range.getBoundingClientRect(), of: th };
    };
    const parts = [...th.childNodes].flatMap((node) => {
      const box = boxOf(node);
      return box
        ? [
            {
              ...axis(box.rect),
              fontSize: parseFloat(getComputedStyle(box.of).fontSize),
            },
          ]
        : [];
    });
    const style = getComputedStyle(th);
    const cellBox = th.getBoundingClientRect();
    const inset =
      parseFloat(style.paddingInlineStart) +
      parseFloat(style.borderInlineStartWidth);
    return {
      parts,
      contentStart: axis(cellBox).start + inset,
      height: cellBox.height,
    };
  });

// The cell's height with every margin of every part of every header cell in its row set to 0, as element style, which
// the page's policy allows: a row is as tall as its tallest cell, so the other cells' parts go too
const heightWithoutMargins = (cell: Locator) =>
  cell.evaluate((th) => {
    for (const part of th.parentElement?.querySelectorAll(":scope > th > *") ??
      [])
      (part as HTMLElement).style.margin = "0";
    return th.getBoundingClientRect().height;
  });

const rows = [
  {
    cell: "a sortable column with a grip, sorted, with a filter",
    parts: "grip, sort button, sort mark, filter button",
    count: 4,
    open: async (page: Page) => {
      await page.goto("/columns.html");
      await set(page, { sort: [{ id: "name", direction: "asc" }] });
      await expect(
        headerOf(page, "Name"),
        "could not check: Name is not sorted",
      ).toHaveAttribute("aria-sort", "ascending");
      return headerOf(page, "Name");
    },
  },
  {
    cell: "a sortable column with a filter, no grip",
    parts: "sort button, filter button",
    count: 2,
    open: async (page: Page) => {
      await page.goto("/filters.html");
      return headerOf(page, "Region");
    },
  },
  {
    cell: "a column not sortable, with a filter",
    parts: "label, filter button",
    count: 2,
    open: async (page: Page) => {
      await page.goto("/filters.html");
      return headerOf(page, "Link");
    },
  },
  {
    cell: "a column not sortable, no filter, no grip",
    parts: "label",
    count: 1,
    open: async (page: Page) => {
      await page.goto("/table.html");
      return headerOf(page, "Name");
    },
  },
] as const;

// @spec("THEME-58")
test.describe("THEME-58, the parts of a header cell stand 0.375em apart, and the gap makes the cell no taller", () => {
  for (const dir of ["ltr", "rtl"] as const)
    for (const row of rows)
      test(`${dir}, ${row.cell}: ${row.parts}, each 0.375em after the one before, the first at the content edge, the cell no taller`, async ({
        page,
      }) => {
        const cell = await row.open(page);
        await expect(
          cell,
          "could not check: the header cell is not there",
        ).toHaveCount(1);
        await page.evaluate((d) => (document.documentElement.dir = d), dir);
        const { parts, contentStart, height } = await measure(cell);
        expect(
          parts.length,
          `could not check: the cell shows ${parts.length} parts, not ${row.count}`,
        ).toBe(row.count);
        expect(
          Math.abs(parts[0].start - contentStart),
          "the first part is at the content edge",
        ).toBeLessThanOrEqual(0.5);
        const gaps = parts.slice(1).map((part, i) => part.start - parts[i].end);
        const wanted = parts.slice(1).map((part) => 0.375 * part.fontSize);
        expect(gaps.length).toBe(row.count - 1);
        gaps.forEach((gap, i) =>
          expect(
            Math.abs(gap - wanted[i]),
            `gap ${i + 1}: ${gap} px`,
          ).toBeLessThanOrEqual(0.5),
        );
        expect(
          Math.abs(height - (await heightWithoutMargins(cell))),
          "the gap makes the cell taller",
        ).toBeLessThanOrEqual(0.5);
      });
});
