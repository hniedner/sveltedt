import { untrack } from "svelte";
import { rowKey } from "./checks.js";

type Pointed = string | number | null;

// The key of a row given or not: ids are compared as the table's row keys are, so 7 and "7" are one row
export const pointedKey = (rowId: Pointed | undefined): string | null =>
  rowId == null ? null : rowKey(rowId);

// The row the user points at (#1802): the one under a mouse or a pen or the one that holds visible keyboard focus,
// whichever moved last (#1821), and the other when that one ends. The callback is called once for each change of it.
// None of this is state: a change draws nothing in this table
export class PointedRow {
  #pointer: Pointed = null;
  #focus: Pointed = null;
  // The element with that focus: Firefox and WebKit send no event when it is removed
  #holder: Element | undefined;
  // Whether focus moved last, and where the pointer was seen last, on the screen
  #focusLeads = false;
  #at = "";
  #last: Pointed = null;
  readonly #drawn: () => ReadonlySet<string | null>;
  readonly #report: (rowId: Pointed) => void;

  // `drawn` holds the keys of the rows drawn, none with a fault or while no rows show. A row that is no longer drawn is
  // forgotten: a browser need not send an event for an element that is removed. `report` runs untracked
  constructor(
    drawn: () => ReadonlySet<string>,
    report: (rowId: Pointed) => void,
  ) {
    this.#drawn = drawn;
    this.#report = report;
    $effect(() => {
      drawn();
      untrack(() => this.#update());
    });
    $effect(() => () => {
      this.#pointer = this.#focus = null;
      this.#update();
    });
  }

  #kept(rowId: Pointed): Pointed {
    return this.#drawn().has(pointedKey(rowId)) ? rowId : null;
  }

  // At each event too: Chromium tells that focus left a removed row before the effect above runs
  #forget(): void {
    this.#pointer = this.#kept(this.#pointer);
    this.#focus = this.#holder?.isConnected ? this.#kept(this.#focus) : null;
  }

  #update(): void {
    this.#forget();
    const now = this.#focusLeads
      ? (this.#focus ?? this.#pointer)
      : (this.#pointer ?? this.#focus);
    if (pointedKey(now) === pointedKey(this.#last)) return;
    this.#last = now;
    this.#report(now);
  }

  // The pointer or focus came into a row or its details row, given its id, or left the body, given none. A touch is no
  // pointing. Only visible focus counts, so a mouse press leaves no row pointed at. The path's first element is the
  // control itself, also inside a web component's open shadow root, where the event's target is only the host, which
  // never matches
  move(event: PointerEvent | FocusEvent, rowId: Pointed): void {
    if (!("pointerType" in event)) {
      this.#focusOn(event.composedPath()[0] as Element, event, rowId);
    } else if (event.pointerType !== "touch") {
      this.#pointer = rowId;
      this.#moved(event);
    }
    this.#update();
  }

  // Focus that comes from nowhere to the element that had it last has not moved: the table gives it back to a row's
  // control as it moves the row, and the browser as its window comes to the front
  #focusOn(element: Element, { relatedTarget }: FocusEvent, rowId: Pointed) {
    const came = relatedTarget !== null || element !== this.#holder;
    this.#holder = element;
    this.#focus = element.matches(":focus-visible") ? rowId : null;
    if (came && this.#focus !== null) this.#focusLeads = true;
  }

  // Whether the pointer is at another place than at the last event
  #moved({ screenX, screenY }: PointerEvent): boolean {
    const last = this.#at;
    this.#at = `${screenX} ${screenY}`;
    return this.#at !== last;
  }

  // The pointer moved in the body. Rows that move under a resting pointer only send that it came into another row, but
  // WebKit sends a move too after a scroll, which goes no way (`movementX` and `movementY`) from the place that event
  // told: that is none. The place counts too, as not each pen tells how far it went (inferred)
  readonly lead = (event: PointerEvent): void => {
    if (event.pointerType === "touch") return;
    const elsewhere = this.#moved(event);
    if (!elsewhere && !event.movementX && !event.movementY) return;
    this.#focusLeads = false;
    this.#update();
  };

  // The body's: on the way to another place in the body, that row's own event tells, so nothing is reported in between
  readonly leave = (event: PointerEvent | FocusEvent): void => {
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node))
      this.move(event, null);
  };
}
