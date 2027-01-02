import { on } from "svelte/events";
import type { DataTableColumnState } from "./types.ts";

// The width model of the column statements ("Column width"): a column's width is its entry in
// `columnState.widths`, 150 CSS px where it has none or one that is not a finite number, drawn within 50..1000; a key
// or a button moves it by one step of 10
export const MIN_WIDTH = 50;
export const MAX_WIDTH = 1000;
const STEP = 10;
const DEFAULT_WIDTH = 150;
// The width of the box column and of the details column while the columns are resizable, fixed, as neither holds data
// the user resizes (SEL-12, CHILD-12)
export const CONTROL_WIDTH = 40;

const clampWidth = (width: number): number =>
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
    // False for anything but a number
    Number.isFinite(entry) ? (entry as number) : DEFAULT_WIDTH,
  );
}

// The width a key on a separator asks for, null for a key that is no resize (COL-22). The arrows move the column's end
// edge the way they point, so in a right-to-left table, whose end edge is on the left, ArrowLeft widens
function keyedWidth(width: number, key: string, rtl: boolean): number | null {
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

// The window an element is in, null once that is gone: a popup closed, or a frame taken away, with the table in it
export const windowOf = (element: Element | null): Window | null =>
  element && element.ownerDocument.defaultView;

// Runs at the next frame of the window the element is in: that of the script's own stands still while it is hidden, as
// behind a popup. Without a window nothing runs. Returns what cancels it
export function nextFrame(
  element: Element,
  run: FrameRequestCallback,
): () => void {
  const view = windowOf(element);
  const frame = view?.requestAnimationFrame(run);
  return () => {
    if (frame !== undefined) view?.cancelAnimationFrame(frame);
  };
}

// How many px of the screen one CSS px of the element is; 1 without a layout (jsdom), and for none. `offsetWidth` is a whole number, so
// a wide element gives the smaller error. Down it can be another number, as with `scale(1, 0.5)`
export const scaleOf = (element: HTMLElement | null): number =>
  (element?.offsetWidth &&
    element.getBoundingClientRect().width / element.offsetWidth) ||
  1;
export const scaleDown = (element: HTMLElement | null): number =>
  (element?.offsetHeight &&
    element.getBoundingClientRect().height / element.offsetHeight) ||
  1;

// Whether an element's own direction is right to left
export const isRtl = (element: Element): boolean =>
  getComputedStyle(element).direction === "rtl";

// Sets a length of an element, its width or its `top`, through the CSSOM, which a strict content-security policy allows where a `style` attribute
// is refused (THEME-07), and takes it away again; null sets nothing, so the element keeps the stylesheet's width. For
// an $effect, whose cleanup runs before it runs again and when the element goes
export function pinPx(
  element: HTMLElement | null,
  property: "top" | "width",
  px: number | null,
): (() => void) | undefined {
  if (
    element === null ||
    // The CSSOM ignores the value "nullpx", so the element keeps the stylesheet's width as with no call
    // Stryker disable next-line ConditionalExpression: equivalent, see above
    px === null
  )
    return undefined;
  element.style.setProperty(property, `${String(px)}px`);
  return () => element.style.removeProperty(property);
}

// Calls `changed` with the observer's first report, never before it returns, and on each change of an element's size,
// null being none, until the function it returns is called: for an $effect. Without a ResizeObserver (an adopter's
// jsdom test) it does nothing
export function watchSizes(
  elements: Iterable<Element | null>,
  changed: () => void,
): (() => void) | undefined {
  if (typeof ResizeObserver === "undefined") return undefined;
  const observer = new ResizeObserver(changed);
  for (const element of elements) if (element) observer.observe(element);
  return () => observer.disconnect();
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
  const rtl = isRtl(element);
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
