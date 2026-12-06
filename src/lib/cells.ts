import type { DataTableColumn } from "./types.ts";

// A header cell and every body cell carry the id of their column in `data-sdt-column`, so a lookup finds a cell by its
// column, not by its place in the row: a cell before the data cells (a selection box, SEL-01, or a details toggle,
// CHILD-01) moves no lookup. Internal, as `data-sdt-progress`: read through `dataset`, never built into a selector,
// since a column id may hold any character

// The column of a header or body cell, null for a cell without the attribute
export function columnOfCell(cell: HTMLTableCellElement): string | null {
  return cell.dataset.sdtColumn ?? null;
}

// The header cell of column `id`, undefined while the column is hidden. The header row is the table's first row: a
// shown table always has it, and `rows` lists the head's rows first
export function headerCellOf(
  table: HTMLTableElement,
  id: string,
): HTMLTableCellElement | undefined {
  return Array.from(table.rows[0].cells).find(
    (cell) => columnOfCell(cell) === id,
  );
}

// The class of a column's alignment, the same on its header cell and its body cells
export function alignClass(
  align: DataTableColumn<unknown>["align"],
): string | undefined {
  if (align === "center") return "sdt-center";
  if (align === "end") return "sdt-end";
  return undefined;
}
