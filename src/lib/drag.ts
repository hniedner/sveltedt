import { on } from "svelte/events";
import { scaleOf } from "./widths.js";

// The table's side of a pointer drag of an element: a press at a point, which may refuse the drag, its moves, its
// release at a point, and a drag ended with no release (Escape, a cancelled pointer, the element gone)
export type DragSide = Readonly<{
  start: (x: number, y: number) => boolean;
  move: (x: number, y: number) => void;
  drop: (x: number, y: number) => void;
  cancel: () => void;
}>;

// Makes an element draggable by a pointer for `side`, and returns the cleanup for an $effect, which runs when the
// element goes: it removes the listeners and ends a drag the element still holds. The listeners are the element's own:
// Svelte delegates a markup handler of `keydown` (and of `pointerdown`, `pointermove` and `pointerup`) to the root it
// mounted in, which would see the key after the elements between have (COL-16)
export function pointerDrag(element: HTMLElement, side: DragSide): () => void {
  // The pointer whose drag the element holds, null with no drag
  let pointer: number | null = null;
  // A press of the main button, a touch or a pen starts a drag, unless the element holds one. It captures the pointer,
  // so the release is seen wherever it happens (COL-14), before the side counts the drag, so a capture the browser
  // refuses starts nothing; it focuses the element, so Escape reaches it (COL-16); the default is prevented, so the
  // drag selects no text
  function down(event: PointerEvent): void {
    if (pointer !== null || event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    if (!side.start(event.clientX, event.clientY)) {
      element.releasePointerCapture(event.pointerId);
      return;
    }
    pointer = event.pointerId;
    event.preventDefault();
    element.focus({ preventScroll: true });
  }
  // The drag's moves (COL-39)
  function moved(event: PointerEvent): void {
    if (event.pointerId === pointer) side.move(event.clientX, event.clientY);
  }
  // The drag's release, at its point (COL-14)
  function up(event: PointerEvent): void {
    if (event.pointerId !== pointer) return;
    pointer = null;
    side.drop(event.clientX, event.clientY);
  }
  // A cancelled pointer, or the capture lost by other means, ends the drag with no drop (COL-17); after a release
  // there is no drag left to end
  function lost(event: PointerEvent): void {
    if (event.pointerId !== pointer) return;
    pointer = null;
    side.cancel();
  }
  // Escape during a drag ends it with no drop and goes no further, so a `keydown` handler of the application on the
  // document or around the table does not see it (COL-16); with no drag Escape is left alone
  function escape(event: KeyboardEvent): void {
    if (event.key !== "Escape" || pointer === null) return;
    event.stopPropagation();
    event.preventDefault();
    const held = pointer;
    pointer = null;
    side.cancel();
    if (element.hasPointerCapture(held)) element.releasePointerCapture(held);
  }
  const removals = [
    on(element, "pointerdown", down),
    on(element, "pointermove", moved),
    on(element, "pointerup", up),
    on(element, "pointercancel", lost),
    on(element, "lostpointercapture", lost),
    on(element, "keydown", escape),
  ];
  // An element that goes during its drag (its column hidden or removed, or the drag no longer offered) ends the drag:
  // its capture is then lost at the document, where the element does not hear it
  return () => {
    // The cleanup runs only when the element goes (HeaderCell renders the grip and the separator exactly while their
    // side is given, and each side is one object for the table's life; the chooser attaches a grip's side reading no
    // state, COL-51), and an element out of the document hears no pointer or key event, so listeners left on it change
    // nothing
    // Stryker disable next-line CallExpression: equivalent, see above
    for (const remove of removals) remove();
    if (pointer === null) return;
    pointer = null;
    side.cancel();
  };
}

// Places the drop line of a drag (COL-39), an element of the table's region, at the landing edge of the header cell
// that holds the landing mark, its inline end with `end`, over the table's full height. Its centre stays inside the
// table, so the line adds nothing to the region's scroll size, and not under the sticky columns, which no drop lands
// among (STK-07): the table is a stacking context and the line, after it, paints over them. It is placed from the
// region's padding box and its scroll origin, so a scroll of the region or the page moves it with the cells; the
// physical `left` (and the stylesheet's `border-left`) is deliberate, the inline side being worked out here
export function placeLine(
  line: HTMLElement,
  table: HTMLTableElement,
  end: boolean,
): void {
  const region = line.parentElement as HTMLElement;
  const cell = table.querySelector(".sdt-drop-start, .sdt-drop-end") as Element;
  const rtl = getComputedStyle(cell).direction === "rtl";
  // Inline coordinates grow towards the inline end: x in LTR, -x in RTL
  const sign = rtl ? -1 : 1;
  const edge = (element: Element, after: boolean) => {
    const box = element.getBoundingClientRect();
    return sign * (after !== rtl ? box.right : box.left);
  };
  const sticky = [...table.querySelectorAll(":scope > thead .sdt-sticky")];
  const whole = table.getBoundingClientRect();
  const view = region.getBoundingClientRect();
  const x = Math.min(
    Math.max(
      sign * Math.max(edge(cell, end), ...sticky.map((c) => edge(c, true))),
      whole.left + 1.5,
    ),
    whole.right - 1.5,
  );
  // The box's px are the screen's, the line's are the region's own, where the application scales it
  const left = (x - 1.5 - view.left) / scaleOf(region);
  const place = (name: string, value: number) =>
    line.style.setProperty(name, `${String(value)}px`);
  place("left", left + region.scrollLeft - region.clientLeft);
  // The region is the table's offset parent, so these are its own px already
  place("top", table.offsetTop);
  place("height", table.offsetHeight);
}

// The scroller's free box during a drag, in viewport pixels: from the sticky columns' end to the scroller's end, cut to
// the table's visible block extent (COL-47)
export type Band = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

// The pixels one frame of COL-47's auto-scroll moves the scroller by, physical (negative is to the left, so RTL needs
// no sign of its own), for a pointer at (x, y), `held` ms after it entered a zone, `frame` ms after the last frame.
// A zone is 50 px at each side of the band; past its outer line the speed is full; there are no zones in a band under
// 100 px or outside its block extent. The speed grows with the depth into the zone to 900 px a second, rises from
// nothing over the first 400 ms, and a frame counts 50 ms at most, so a stalled tab does not jump
export function scrollStep(
  x: number,
  y: number,
  band: Band,
  held: number,
  frame: number,
): number {
  const zone = 50;
  if (y < band.top || y > band.bottom || band.right - band.left < 2 * zone)
    return 0;
  const depth =
    Math.min(Math.max(x - (band.right - zone), 0), zone) / zone -
    Math.min(Math.max(band.left + zone - x, 0), zone) / zone;
  return ((900 * depth * Math.min(held / 400, 1)) / 1000) * Math.min(frame, 50);
}
