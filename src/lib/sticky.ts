// The offsets of the sticky columns (spec/table.md section 14): the leading cells of each header, body and footer row
// stick at the inline start, each at the sum of the drawn widths of the sticky cells before it (STK-03), written on
// the cell through the CSSOM, as a strict policy refuses a style attribute

const PROPERTY = "inset-inline-start";

// The offset of each of the header row's leading `cells`: the sum of the widths of those before it, fractional
export function offsetsOf(cells: readonly Element[]): number[] {
  let sum = 0;
  return cells.map((cell) => {
    const at = sum;
    sum += cell.getBoundingClientRect().width;
    return at;
  });
}

// Writes the offsets on the sticky cells of each row of `table`, and removes an offset from every cell that has left
// the sticky set, which a positioned cell (a drag's mark, COL-39) would otherwise take. A row's sticky cells are its
// leading ones that carry `sdt-sticky`; a cell that spans its row (a detail row, the message row) carries none
export function placeSticky(
  table: HTMLTableElement,
  offsets: readonly number[],
): void {
  for (const row of table.rows) placeRow(row, offsets);
  for (const cell of table.querySelectorAll<HTMLElement>(
    `:scope > * > tr > :not(.sdt-sticky)[style*="${PROPERTY}"]`,
  ))
    cell.style.removeProperty(PROPERTY);
}

function placeRow(row: HTMLTableRowElement, offsets: readonly number[]): void {
  for (const [index, offset] of offsets.entries()) {
    const cell = row.cells.item(index);
    if (!cell?.matches(".sdt-sticky")) return;
    cell.style.setProperty(PROPERTY, `${String(offset)}px`);
  }
}
