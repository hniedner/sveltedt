// The offsets of the sticky columns: the leading cells of each header, body and footer row
// stick at the inline start, each at the sum of the drawn widths of the sticky cells before it (STK-03), written on
// the cell through the CSSOM, as a strict policy refuses a style attribute

import { scaleDown, scaleOf } from "./widths.js";

const PROPERTY = "inset-inline-start";

// The offset of each of the header row's leading `cells`: the sum of the widths of those before it, fractional. None
// while the cells take more than 70 % of `scroller`'s width, as one long value of a cell can make them: stuck, they
// would cover the other columns at every scroll place. A cell without an offset keeps its place and width and scrolls
export function offsetsOf(
  cells: readonly Element[],
  scroller: Element,
): number[] {
  let sum = 0;
  // In px of the table's own, where the application scales it
  const scale = scaleOf(cells[0].closest("table"));
  const offsets = cells.map((cell) => {
    const at = sum;
    // Stryker disable next-line AssignmentOperator: in the browser only, STK-03's rows (sticky-columns.spec.ts) kill it
    sum += cell.getBoundingClientRect().width / scale;
    return at;
  });
  // Held in the browser by the rows that let go (sticky-columns.spec.ts)
  // Stryker disable next-line ConditionalExpression,EqualityOperator,ArithmeticOperator,ArrayDeclaration: see above
  // In px of the screen: the region is scaled with the table, the document not where the application scales a part of it
  return sum * scale >
    scroller.clientWidth * scaleOf(scroller as HTMLElement) * 0.7
    ? []
    : offsets;
}

// Writes the offsets on the sticky cells of each row of `table`, and removes an offset from every cell that has left
// the sticky set, or from all of them where there is no offset, which a positioned cell (the dragged column's mark, COL-39) would otherwise take. A row's sticky
// cells are its leading ones that carry `sdt-sticky`; a cell that spans its row (a detail row, the message row) carries
// none
export function placeSticky(
  table: HTMLTableElement,
  offsets: readonly number[],
): void {
  for (const row of table.rows) placeRow(row, offsets);
  // Stryker disable next-line ConditionalExpression,EqualityOperator,StringLiteral: held in the browser, see above
  const gone = offsets.length === 0 ? "" : ":not(.sdt-sticky)";
  for (const cell of table.querySelectorAll<HTMLElement>(
    `:scope > * > tr > ${gone}[style*="${PROPERTY}"]`,
  ))
    cell.style.removeProperty(PROPERTY);
}

function placeRow(row: HTMLTableRowElement, offsets: readonly number[]): void {
  for (const [index, offset] of offsets.entries()) {
    const cell = row.cells.item(index);
    // Made false: STK-03's rows (sticky-columns.spec.ts) kill it in the browser. With `cell.matches`, equivalent: a row
    // runs out of cells only after one without `sdt-sticky`, where the loop returned
    // Stryker disable next-line ConditionalExpression,OptionalChaining: see above
    if (!cell?.matches(".sdt-sticky")) return;
    cell.style.setProperty(PROPERTY, `${String(offset)}px`);
  }
}

// A box or the room a focused control must lie in, in physical CSS px of the viewport
export interface Edges {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

// The distance to scroll so `box` lies in `band` (STK-08): on each axis the start side is brought in, else the far
// side, but never so far that the start side leaves the band, so the start sides win where the box is larger. The
// inline start is the left, or the right in right-to-left
export function clearance(
  box: Edges,
  band: Edges,
  rtl: boolean,
): { x: number; y: number } {
  return {
    y: into(box.top, box.bottom, band.top, band.bottom),
    // Mirrored for right to left; `0 -` keeps a zero distance +0
    x: rtl
      ? 0 - into(-box.right, -box.left, -band.right, -band.left)
      : into(box.left, box.right, band.left, band.right),
  };
}

// The shift that brings [start, end] inside [from, to], the start first, in whole px that keep the start inside:
// WebKit scrolls by whole px and drops a fraction, which would leave the control's ring that fraction short
function into(start: number, end: number, from: number, to: number): number {
  // Stryker disable next-line EqualityOperator: equivalent, at equality both branches give 0
  if (start < from) return Math.floor(start - from);
  // Stryker disable next-line EqualityOperator: equivalent, at equality min(0, floor(start - from)) is 0 (start >= from)
  if (end > to) return Math.min(Math.ceil(end - to), Math.floor(start - from));
  return 0;
}

// What the focus scroll reads of the table (STK-08)
interface FocusParts {
  table: HTMLTableElement;
  region: HTMLElement;
  // The document scrolls the table (`stickyHeader`), else the region scrolls it sideways
  flow: boolean;
  // The region scrolls the rows too
  boxed: boolean;
  stuck: boolean;
  // `stickyTop`: the bar's height
  top: number;
}

// Scrolls a control that received keyboard focus clear of the bar, the stuck header and the sticky cells of its row
// (STK-08), measured after the browser's own focus scroll. No scroll of 0: it would end a smooth scroll short
// The focus scroll's mutants survive in Stryker's runner, which runs no browser spec; each directive names the STK-08
// rows that kill its mutants in Chromium: the walks are in focus-walk-*.spec.ts, the other rows in sticky-focus.spec.ts
// Stryker disable next-line BlockStatement: the walk
export function clearFocus(target: Element, parts: FocusParts): void {
  // Stryker disable next-line ConditionalExpression: the walk; the mouse click half under Code
  if (exempt(target, parts.table)) return;
  bringClear(target, parts);
  // The region's scroll by script ends WebKit's own scroll of the window, so a region partly outside the window would
  // hold focus out of sight; where the browser has scrolled the window, this moves nothing
  if (parts.boxed && parts.region.contains(target))
    clear(target, parts.table, viewport(0, target), null);
}

// Without the window, and whatever took focus: the rows changed under what holds it
// Stryker disable next-line BlockStatement: the walk
export function bringClear(target: Element, parts: FocusParts): void {
  // Stryker disable next-line ArrayDeclaration,ArrowFunction: the walk
  const row = [...parts.table.rows].find((each) => each.contains(target));
  // A control in no row (the skip link before the region, its target after it): a scroll of the region would not move
  // it, and in WebKit a scroll by script ends the browser's own focus scroll when that comes later (#951)
  // Stryker disable next-line ConditionalExpression,LogicalOperator: the skip link with the region scrolled sideways
  if (!row && !parts.flow) return;
  clear(
    target,
    parts.table,
    bandOf(target, row, parts, isRtl(parts.table)),
    parts.flow ? null : parts.region,
  );
}

const isRtl = (table: HTMLTableElement): boolean =>
  // Stryker disable next-line ConditionalExpression,StringLiteral,EqualityOperator: the walk, and in right to left
  getComputedStyle(table).direction === "rtl";

// Scrolls the scroller, null for the window, by the least that brings the control into the band
// Stryker disable next-line BlockStatement: the walk
function clear(
  target: Element,
  table: HTMLTableElement,
  band: Edges,
  scroller: HTMLElement | null,
): void {
  const { x, y } = clearance(withRing(target, table), band, isRtl(table));
  // A row that holds focus is as wide as the table: sideways the region stays where the user scrolled it
  scrollBy(
    scroller,
    target.matches(".sdt-row") ? 0 : x,
    y,
    target.ownerDocument,
  );
}

// Stryker disable next-line BlockStatement: the walk
function scrollBy(
  region: HTMLElement | null,
  x: number,
  y: number,
  { defaultView }: Document,
): void {
  // The region scrolls in px of its own, where the application scales it
  // Either side or the whole made false: the walk, and the region's sideways walk kill it in the browser
  // Stryker disable next-line LogicalOperator,ConditionalExpression: the walk
  if (x !== 0 || y !== 0)
    // Stryker disable next-line ObjectLiteral,CallExpression,StringLiteral: the walk
    (region ?? (defaultView as Window)).scrollBy({
      left: x / scaleOf(region),
      top: y / scaleDown(region),
      behavior: "instant",
    });
}

// The control's box grown by what its outline reaches past it (its width and offset), so the scroll leaves its focus
// ring clear too (THEME-71); a control with no outline, or one drawn inside, keeps its box
function withRing(target: Element, table: HTMLTableElement): Edges {
  const box = target.getBoundingClientRect();
  // No layout (a simulated DOM): no ring is drawn, and nothing must scroll. The table's box tells, the control's
  // cannot (MEASURED 2026-12-14): jsdom gives every box 0 by 0 and no client rects; happy-dom 21.0.4 gives every box
  // 0 by 0 but one client rect, and with the stylesheet an outline of 2 px; in Chromium, Firefox and WebKit a focused
  // button 0 by 0 px has a client rect and its ring drawn around it, so its reach counts. Made true: THEME-71's rows
  // (focus-ring-clip.spec.ts) and STK-08's least distance rows (sticky-focus.spec.ts) kill it in the browser; made
  // false, vitest's rows kill it
  // Stryker disable next-line ConditionalExpression: see above
  if (table.getBoundingClientRect().width === 0) return box;
  // Each mutant below is uncovered in Stryker's run, which has no layout, and killed in the browser (MEASURED by a
  // plant each, 2026-12-14): the reach made 0, any other or `{}` by THEME-71's rows (focus-ring-clip.spec.ts) and
  // STK-08's least distance rows; `outlineStyle` not read as "none" by STK-08's row of the field with the
  // application's `outline: none`, whose width the browsers still report; each side's sign by STK-08's rows: top by
  // the walk at 1280 by 800 (focus-walk-default.spec.ts), bottom by the zoom view's text area 290 px high, left by the
  // least distance's Go Row 020 half under Code, right by its row in right to left (sticky-focus.spec.ts)
  // Stryker disable all: see above
  const style = getComputedStyle(target);
  const reach =
    style.outlineStyle === "none"
      ? 0
      : Math.max(
          0,
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset),
        );
  return {
    top: box.top - reach,
    bottom: box.bottom + reach,
    left: box.left - reach,
    right: box.right + reach,
  };
  // Stryker restore all
}

// The room the control must lie in: the viewport below the bar (the document scrolls) or the region's inner box
// sideways, then below the stuck header and past the sticky cells of the control's row. The row is the table's own:
// a control of a table nested in a detail row is judged by that detail row
function bandOf(
  target: Element,
  row: HTMLTableRowElement | undefined,
  parts: FocusParts,
  rtl: boolean,
): Edges {
  const band =
    parts.flow || !row ? viewport(parts.top, target) : sides(parts, row);
  // Stryker disable next-line MethodExpression: the walk
  band.top = Math.max(band.top, headerEnd(row, parts));
  narrow(band, covering(target, row)?.getBoundingClientRect(), rtl);
  return band;
}

// The `table` element and the region of any SvelteDT table, a nested one's too, as `focusin` bubbles, take focus
// without a scroll (A11Y-28, A11Y-30, FILT-50); mouse focus on a link or button moves nothing; the top layer (a
// popover, a modal dialog) lies above the bar and the table, unless it holds the table
// Stryker disable next-line BlockStatement: the mouse click half under Code
function exempt(target: Element, table: HTMLTableElement): boolean {
  const layer = target.closest(":modal, [popover]");
  return (
    // Stryker disable next-line ConditionalExpression,LogicalOperator: the walk; the mouse click half under Code
    target.matches(".sdt-table, .sdt-region, .sdt-row") ||
    // Stryker disable next-line BooleanLiteral: the walk
    !target.matches(":focus-visible") ||
    // Survives Stryker made false: the application popover row kills it in the browser
    // Stryker disable next-line BooleanLiteral: the application popover row
    (layer !== null && !layer.contains(table))
  );
}

// The viewport below the bar, where the document scrolls the table
// Stryker disable next-line BlockStatement: the walk
export function viewport(top: number, { ownerDocument }: Element): Edges {
  const view = ownerDocument.documentElement;
  // Stryker disable next-line ObjectLiteral: the walk
  return { top, bottom: view.clientHeight, left: 0, right: view.clientWidth };
}

// The box inside an element's border and scroll bars
// Stryker disable next-line BlockStatement: the region's sideways walk
export function innerBox(element: HTMLElement): Edges {
  const box = element.getBoundingClientRect();
  const scale = scaleOf(element);
  const down = scaleDown(element);
  // Stryker disable next-line ArithmeticOperator: the region's border row (the least distance)
  const left = box.left + element.clientLeft * scale;
  // Stryker disable next-line ArithmeticOperator: the focus rows of sticky-region.spec.ts
  const top = box.top + element.clientTop * down;
  // Stryker disable next-line ObjectLiteral,ArithmeticOperator: the region's sideways walk, its border row
  return {
    top,
    bottom: top + element.clientHeight * down,
    left,
    right: left + element.clientWidth * scale,
  };
}

// The region's inner box. The block axis is unbounded for a row of the header that sticks to the region, whose own
// controls stay with it, and for the other rows of a region without one: there the browser's own focus scroll did it
function sides(
  { region, boxed, stuck, table }: FocusParts,
  row: HTMLTableRowElement,
): Edges {
  const box = innerBox(region);
  // Stryker disable next-line ConditionalExpression,LogicalOperator,EqualityOperator: the focus rows of sticky-region.spec.ts
  if (row.parentElement === table.tHead ? stuck : !boxed) {
    box.top = -Infinity;
    box.bottom = Infinity;
  }
  return box;
}

// The stuck header's block end, for a control in a body or footer row; nothing otherwise
// Stryker disable BlockStatement: the walk (a body that starts on a signature's last line takes no next-line directive)
function headerEnd(
  row: HTMLTableRowElement | undefined,
  { table, stuck }: FocusParts,
): number {
  // Stryker restore BlockStatement
  const head = table.tHead;
  // Stryker disable next-line ConditionalExpression,EqualityOperator,LogicalOperator: the walk; the zoom view's walk;
  // the window scrolled 600 px down; the zoom view's tall text area
  return stuck && head && row && row.parentElement !== head
    ? head.getBoundingClientRect().bottom
    : -Infinity;
}

// The last cell of the control's row that sticks, so has an offset, for a control outside these cells; none for a row
// without one (a detail row, the message row, sticky columns too wide to stick) or a control in no row of the table
// Stryker disable BlockStatement: the smooth walk (as headerEnd's)
function covering(
  target: Element,
  row: HTMLTableRowElement | undefined,
): Element | undefined {
  // Stryker restore BlockStatement
  const sticky = row
    ? // Stryker disable next-line MethodExpression,ArrayDeclaration,ArrowFunction: the smooth walk
      [...row.cells].filter((cell) =>
        cell.matches(`.sdt-sticky[style*="${PROPERTY}"]`),
      )
    : // Stryker disable next-line ArrayDeclaration: the walk
      [];
  // Stryker disable next-line MethodExpression,ArrowFunction: the window scrolled 600 px down
  return sticky.some((cell) => cell.contains(target))
    ? undefined
    : // Stryker disable next-line UnaryOperator: the smooth walk
      sticky.at(-1);
}

// The band starts past the covering cell's inline end: its right, or its left in right-to-left
// Stryker disable next-line BlockStatement: the smooth walk
function narrow(band: Edges, edge: DOMRect | undefined, rtl: boolean): void {
  // Stryker disable next-line ConditionalExpression: made true, the smooth walk kills it in the browser
  if (!edge) return;
  // Stryker disable next-line ConditionalExpression: the walk, and in right to left
  // Stryker disable MethodExpression: Go Row 020 half under Code in right to left; the smooth walk (a directive before
  // `else` is no next-line one)
  if (rtl) band.right = Math.min(band.right, edge.left);
  else band.left = Math.max(band.left, edge.right);
}
// Stryker restore MethodExpression

// The nearest ancestor of the table whose overflow keeps the sticky header from sticking (STK-10), by its tag, id and
// classes, or null
export function clipper(table: Element): string | null {
  const html = table.ownerDocument.documentElement;
  for (
    let element = above(table);
    element && element !== html;
    element = above(element)
  )
    if (clips(element, html)) return nameOf(element);
  return null;
}

// The element around `element`: its parent, or for a shadow root's child the root's host, as a web component holds the
// table (STK-10)
function above(element: Element): Element | null {
  const parent = element.parentNode;
  return parent?.nodeType === 11
    ? (parent as ShadowRoot).host
    : element.parentElement;
}

// `html`'s overflow goes to the viewport, and `body`'s does while `html`'s is `visible` on both axes (`clip` on `html`
// keeps `body`'s own)
function clips(element: Element, html: Element): boolean {
  // Stryker disable next-line StringLiteral,ArrayDeclaration: STK-10's body row (consumer.spec.ts)
  if (element === element.ownerDocument.body && overflowIs(html, ["visible"]))
    return false;
  // Survives Stryker made empty: STK-10's rows (consumer.spec.ts) kill it in the browser
  return !overflowIs(element, ["visible", "clip"]);
}

// Whether the element's overflow is one of the values on both axes
const overflowIs = (element: Element, values: readonly string[]): boolean => {
  const style = getComputedStyle(element);
  // Stryker disable next-line MethodExpression: STK-10's html { overflow-x: clip } row (consumer.spec.ts)
  return [style.overflowX, style.overflowY].every((value) =>
    values.includes(value),
  );
};

// The tag, then `#` and the id if there is one, then `.` and each class
function nameOf(element: Element): string {
  // Survives Stryker made empty: STK-10's rows (consumer.spec.ts) kill it in the browser
  const classes = (element.getAttribute("class") ?? "")
    // Survives Stryker as `/\s/`, equivalent: `filter(Boolean)` drops the empty texts; `/\S+/` is killed by STK-10's
    // rows (consumer.spec.ts) in the browser
    .split(/\s+/)
    .filter(Boolean);
  return [
    element.localName,
    // Uncovered in Stryker's run when made a text: STK-10's rows (consumer.spec.ts) kill it in the browser
    element.id ? `#${element.id}` : "",
    // Stryker disable next-line StringLiteral,ArrowFunction: STK-10's rows (consumer.spec.ts)
    ...classes.map((name) => `.${name}`),
  ].join("");
}
