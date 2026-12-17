// The gap between the parts of a header cell (spec/table.md THEME-58), against site/columns.html (Name: a grip, a sort
// button, a sort mark, a filter button), site/filters.html (Region: sortable with a filter; Link: not
// sortable, with a filter), site/table.html (Name: its label alone) and site/host-none.html?align=end (Code: aligned
// end, not sortable, with a filter; with &resizable, 200 px wide and resizable). A part is found by its place in the
// cell, not by its class, so a later sort mark of another shape keeps these rows; a column's separator, found by its
// role, is no part. The sort button holds its label's text and its mark (THEME-30): the two are the parts, in the
// button's place; it is found as the button holding text and an element hidden from assistive technology (SORT-13).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { headerOf, set } from "./columns-page.ts";
import { readOnce } from "./exempt.ts";
import { settled } from "./reads.ts";

type Measure = {
  // Each part's inline start and end along the writing direction (negated x under rtl), and its font size
  parts: { start: number; end: number; fontSize: number }[];
  // The inline start and end of the cell's content box, in the same axis
  contentStart: number;
  contentEnd: number;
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
        return getComputedStyle(node).display === "none" ||
          node.getAttribute("role") === "separator"
          ? null
          : { rect: node.getBoundingClientRect(), of: node };
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim())
        return null;
      const range = document.createRange();
      range.selectNodeContents(node);
      return {
        rect: range.getBoundingClientRect(),
        of: node.parentElement ?? th,
      };
    };
    // The sort button: a button child holding its label's text and an element hidden from assistive technology, its
    // mark (a filter button holds only its icon)
    const holdsMark = (node: ChildNode) =>
      node instanceof HTMLButtonElement &&
      [...node.childNodes].some(
        (child) =>
          child.nodeType === Node.TEXT_NODE &&
          /\S/.test(child.textContent ?? ""),
      ) &&
      node.querySelector(':scope > [aria-hidden="true"]') !== null;
    const nodes = [...th.childNodes].flatMap((node) =>
      holdsMark(node) ? [...node.childNodes] : [node],
    );
    const parts = nodes.flatMap((node) => {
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
    const inset = (side: "Start" | "End") =>
      parseFloat(
        style.getPropertyValue(`padding-inline-${side.toLowerCase()}`),
      ) +
      parseFloat(
        style.getPropertyValue(`border-inline-${side.toLowerCase()}-width`),
      );
    return {
      parts,
      contentStart: axis(cellBox).start + inset("Start"),
      contentEnd: axis(cellBox).end - inset("End"),
      height: cellBox.height,
    };
  });

// The cell's height with every margin of every part of every header cell in its row set to 0 (a sort mark's inside its
// button too), as element style, which the page's policy allows: a row is as tall as its tallest cell, so the other
// cells' parts go too
const heightWithoutMargins = (cell: Locator) =>
  cell.evaluate((th) => {
    for (const part of th.parentElement?.querySelectorAll(
      ":scope > th > *, :scope > th > button > *",
    ) ?? [])
      (part as HTMLElement).style.margin = "0";
    return th.getBoundingClientRect().height;
  });

const rows = [
  {
    cell: "a sortable column with a grip, sorted, with a filter",
    edge: "start",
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
    cell: "a sortable column with a filter, no grip, not sorted",
    edge: "start",
    parts: "sort button, sort mark, filter button",
    count: 3,
    open: async (page: Page) => {
      await page.goto("/filters.html");
      return headerOf(page, "Region");
    },
  },
  {
    cell: "a column not sortable, with a filter",
    edge: "start",
    parts: "label, filter button",
    count: 2,
    open: async (page: Page) => {
      await page.goto("/filters.html");
      return headerOf(page, "Link");
    },
  },
  {
    cell: "a column not sortable, no filter, no grip",
    edge: "start",
    parts: "label",
    count: 1,
    open: async (page: Page) => {
      await page.goto("/table.html");
      return headerOf(page, "Name");
    },
  },
  {
    cell: "a column aligned end, not sortable, with a filter",
    edge: "end",
    parts: "label, filter button",
    count: 2,
    open: async (page: Page) => {
      await page.goto("/host-none.html?align=end");
      return headerOf(page, "Code");
    },
  },
] as const;

// How far the part at the row's edge is from the content box's edge: the first part from the start, or the last from
// the end where the column is aligned end
const offEdge = (
  { parts, contentStart, contentEnd }: Measure,
  edge: "start" | "end",
) =>
  edge === "start"
    ? Math.abs(parts[0].start - contentStart)
    : Math.abs((parts.at(-1)?.end ?? 0) - contentEnd);

// The header cell's own font size: inherited from the page (16 px), or set on the cell, so the gap is shown to follow
// the font size rather than a fixed length
const sizes = [
  { name: "the page's font size", set: async () => {} },
  {
    name: "the cell at 24 px",
    set: (cell: Locator) => cell.evaluate((th) => (th.style.fontSize = "24px")),
  },
] as const;

// @spec("THEME-58")
test.describe("THEME-58, the parts of a header cell stand 0.375em apart, and the gap makes the cell no taller", () => {
  for (const dir of ["ltr", "rtl"] as const)
    for (const size of sizes)
      for (const row of rows)
        test(`${dir}, ${size.name}, ${row.cell}: ${row.parts}, each 0.375em after the one before, the ${row.edge === "start" ? "first" : "last"} at the content edge, the cell no taller`, async ({
          page,
        }) => {
          const cell = await row.open(page);
          await expect(
            cell,
            "could not check: the header cell is not there",
          ).toHaveCount(1);
          await page.evaluate((d) => (document.documentElement.dir = d), dir);
          await size.set(cell);
          const measured = await measure(cell);
          const { parts, height } = measured;
          expect(
            parts.length,
            `could not check: the cell shows ${parts.length} parts, not ${row.count}`,
          ).toBe(row.count);
          expect(
            offEdge(measured, row.edge),
            `the ${row.edge === "start" ? "first" : "last"} part is at the content edge`,
          ).toBeLessThanOrEqual(0.5);
          const gaps = parts
            .slice(1)
            .map((part, i) => part.start - parts[i].end);
          const wanted = parts.slice(1).map((part) => 0.375 * part.fontSize);
          expect(gaps.length).toBe(row.count - 1);
          gaps.forEach((gap, i) =>
            expect(
              Math.abs(gap - wanted[i]),
              `gap ${i + 1}: ${gap} px, ${wanted[i]} px wanted`,
            ).toBeLessThanOrEqual(0.5),
          );
          // A taller cell must not come: read once, after two frames, since a poll would pass at its first read
          await settled(page);
          await expect(
            readOnce(async () =>
              Math.abs(height - (await heightWithoutMargins(cell))),
            ),
            "the gap makes the cell taller",
          ).resolves.toBeLessThanOrEqual(0.5);
        });
});

// The resizable table's rows: the separator takes no gap, and it shortens the line it ends by its 24 px box less the
// cell's end padding it lies over (14 px), so the end-aligned Code's filter button ends that far from the content edge
const resizable = async (
  page: Page,
  dir: string,
  size: (typeof sizes)[number],
) => {
  await page.goto("/host-none.html?align=end&resizable");
  await page.evaluate((d) => (document.documentElement.dir = d), dir);
  const separators = page.getByRole("separator");
  await expect(separators, "could not check: no separators").toHaveCount(2);
  for (const label of ["Name", "Code"]) await size.set(headerOf(page, label));
  return separators;
};

// @spec("THEME-58")
test.describe("THEME-58 in a resizable table, the separator takes no gap and ends Code's line 14 px short", () => {
  for (const dir of ["ltr", "rtl"] as const)
    for (const size of sizes) {
      test(`${dir}, ${size.name}: each column's separator has a margin-inline-start of 0px`, async ({
        page,
      }) => {
        const separators = await resizable(page, dir, size);
        for (const separator of await separators.all())
          await expect(separator).toHaveCSS("margin-inline-start", "0px");
      });
      test(`${dir}, ${size.name}: Code, aligned end, 200 px wide, ends its filter button 14 px before the content edge`, async ({
        page,
      }) => {
        await resizable(page, dir, size);
        const cell = headerOf(page, "Code");
        await expect(
          cell.getByRole("separator"),
          "could not check: Code holds no separator",
        ).toHaveCount(1);
        // The grip comes with `oncolumnstate` (COL-13), so a resizable column has one; the filter button is last
        const measured = await measure(cell);
        expect(
          measured.parts.length,
          "could not check: Code shows its grip, label and filter button",
        ).toBe(3);
        expect(
          Math.abs(offEdge(measured, "end") - 14),
          `the filter button ends ${offEdge(measured, "end")} px before the content edge, 14 wanted`,
        ).toBeLessThanOrEqual(0.5);
      });
    }
});
