import { on } from "svelte/events";
import type { DataTableColumnState } from "./types.ts";

// The width model of the column statements (spec/table.md, "Column width"): a column's width is its entry in
// `columnState.widths`, 150 CSS px where it has none or one that is not a finite number, drawn within 50..1000; a key
// or a button moves it by one step of 10
export const MIN_WIDTH = 50;
export const MAX_WIDTH = 1000;
export const STEP = 10;
const DEFAULT_WIDTH = 150;
// The width of the box column and of the details column while the columns are resizable, fixed, as neither holds data
// the user resizes (SEL-12, CHILD-12)
export const CONTROL_WIDTH = 40;

export const clampWidth = (width: number): number =>
  Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

// The width one step narrower (-1) or wider (1), within the bounds: a key on a separator (COL-22) or a press on the
// chooser's "Narrower" or "Wider" (COL-32)
export const steppedWidth = (width: number, step: -1 | 1): number =>
  clampWidth(width + step * STEP);

// The width a shown column is drawn at
export function drawnWidth(
  widths: Readonly<Record<string, unknown>>,
  id: string,
): number {
  const entry = Object.hasOwn(widths, id) ? widths[id] : undefined;
  return clampWidth(
    Number.isFinite(entry) &&
      // Number.isFinite is false for anything but a number: this check only narrows the type
      // Stryker disable next-line ConditionalExpression: equivalent, see above
      typeof entry === "number"
      ? entry
      : DEFAULT_WIDTH,
  );
}

// The width a key on a separator asks for, null for a key that is no resize (COL-22). The arrows move the column's end
// edge the way they point, so in a right-to-left table, whose end edge is on the left, ArrowLeft widens
export function keyedWidth(
  width: number,
  key: string,
  rtl: boolean,
): number | null {
  const next: Record<string, number> = {
    ArrowRight: steppedWidth(width, rtl ? -1 : 1),
    ArrowLeft: steppedWidth(width, rtl ? 1 : -1),
    Home: MIN_WIDTH,
    End: MAX_WIDTH,
  };
  return Object.hasOwn(next, key) ? next[key] : null;
}

// The width a pointer drag of a separator gives (COL-31): the width at the press, moved by the pointer's travel `dx`
// towards the column's end edge, which is on the left in a right-to-left table, in whole CSS px, as a pointer on a
// high-density screen moves by fractions
export const draggedWidth = (from: number, dx: number, rtl: boolean): number =>
  clampWidth(Math.round(from + (rtl ? -dx : dx)));

// The whole next column state with column `id` at `width`: every other key and entry passed on as given, so the
// application stores the state as it is (COL-22)
export function resizedColumnState(
  state: DataTableColumnState,
  id: string,
  width: number,
): DataTableColumnState {
  return { ...state, widths: { ...state.widths, [id]: width } };
}

// Sets an element's width through the CSSOM, which a strict content-security policy allows where a `style` attribute
// is refused (THEME-07), and takes it away again; null sets nothing, so the element keeps the stylesheet's width. For
// an $effect, whose cleanup runs before it runs again and when the element goes
export function pinWidth(
  element: HTMLElement | null,
  width: number | null,
): (() => void) | undefined {
  if (
    element === null ||
    // The CSSOM ignores the value "nullpx", so the element keeps the stylesheet's width as with no call
    // Stryker disable next-line ConditionalExpression: equivalent, see above
    width === null
  )
    return undefined;
  element.style.setProperty("width", `${String(width)}px`);
  return () => element.style.removeProperty("width");
}

// A column's separator, while the columns are resizable: its column's drawn width and the table's side of a resize
export type Resize = Readonly<{ now: number; resize: (width: number) => void }>;

// A key on a separator resizes its column (COL-22). With Alt, Ctrl or Meta held the key is the browser's (Alt+Left is
// Back); a key that is no resize is left alone, so Up and Down scroll as before; one that is has its default prevented,
// as the arrows would scroll the region, and asks for the next width only when it differs. The direction is read at
// the key, so a `dir` on any element around the table counts
const modified = (event: KeyboardEvent): boolean =>
  event.altKey || event.ctrlKey || event.metaKey;

function resizeKey(
  event: KeyboardEvent,
  element: HTMLElement,
  size: Resize,
): void {
  if (modified(event)) return;
  const rtl = getComputedStyle(element).direction === "rtl";
  const next = keyedWidth(size.now, event.key, rtl);
  if (next === null) return;
  event.preventDefault();
  if (next !== size.now) size.resize(next);
}

// Makes a separator a Tab stop with its key listener, set here, as the markup's tabindex and key handler on an element
// of role separator are what Svelte's checks refuse on a non-interactive role; returns the listener's removal
export function resizeKeys(element: HTMLElement, size: Resize): () => void {
  element.tabIndex = 0;
  return on(element, "keydown", (event) => resizeKey(event, element, size));
}
