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

// The nearest ancestor of the table whose overflow keeps the sticky header from sticking (STK-10), by its tag, id and
// classes, or null
export function clipper(table: Element): string | null {
  const html = table.ownerDocument.documentElement;
  for (
    let element = table.parentElement;
    element && element !== html;
    element = element.parentElement
  )
    if (clips(element, html)) return nameOf(element);
  return null;
}

// `html`'s overflow goes to the viewport, and `body`'s does while `html`'s is `visible` on both axes (`clip` on `html`
// keeps `body`'s own)
function clips(element: Element, html: Element): boolean {
  if (element === element.ownerDocument.body && open(html, ["visible"]))
    return false;
  return !open(element, ["visible", "clip"]);
}

const open = (element: Element, values: readonly string[]): boolean => {
  const style = getComputedStyle(element);
  return [style.overflowX, style.overflowY].every((value) =>
    values.includes(value),
  );
};

// The tag, then `#` and the id if there is one, then `.` and each class
function nameOf(element: Element): string {
  const classes = (element.getAttribute("class") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  return [
    element.localName,
    element.id ? `#${element.id}` : "",
    ...classes.map((name) => `.${name}`),
  ].join("");
}
