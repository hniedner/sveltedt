import { on } from "svelte/events";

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
    // side is given, and each side is one object for the table's life), and an element out of the document hears no
    // pointer or key event, so listeners left on it change nothing
    // Stryker disable next-line CallExpression: equivalent, see above
    for (const remove of removals) remove();
    if (pointer === null) return;
    pointer = null;
    side.cancel();
  };
}
