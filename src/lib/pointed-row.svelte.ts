import { untrack } from "svelte";
import { rowKey } from "./checks.js";
import type { DataTableProps } from "./types.ts";

type Pointed = string | number | null;

// What the class reads of its table: the rows on the page (none with a fault or while no rows show), `getRowId` and
// the callback
interface PointedRowHost<Row> {
  readonly rows: () => readonly Row[];
  readonly getRowId: () => DataTableProps<Row>["getRowId"];
  readonly onpointrow: () => DataTableProps<Row>["onpointrow"];
}

// The key of a row given or not: ids are compared as the table's row keys are, so 7 and "7" are one row
export const pointedKey = (rowId: Pointed | undefined): string | null =>
  rowId == null ? null : rowKey(rowId);

// The row the user points at (#1802): the one under a mouse or a pen, else the one that holds visible keyboard focus.
// The callback is called once for each change of it. None of this is state: a change draws nothing in this table
export class PointedRow<Row> {
  #pointer: Pointed = null;
  #focus: Pointed = null;
  // The element with that focus: Firefox and WebKit send no event when it is removed
  #holder: Element | undefined;
  #last: Pointed = null;
  readonly #host: PointedRowHost<Row>;

  // A row that is no longer drawn is forgotten: a browser need not send an event for an element that is removed. The
  // ids are read only for an application that gives the callback, which runs untracked
  constructor(host: PointedRowHost<Row>) {
    this.#host = host;
    $effect(() => {
      if (!host.onpointrow()) return;
      const getRowId = host.getRowId();
      const drawn = host.rows().map((row) => rowKey(getRowId({ row })));
      untrack(() => this.#keep(drawn));
    });
    $effect(() => () => this.#keep([]));
  }

  #keep(drawn: readonly (string | null)[]): void {
    if (!drawn.includes(pointedKey(this.#pointer))) this.#pointer = null;
    if (!drawn.includes(pointedKey(this.#focus))) this.#focus = null;
    this.#update();
  }

  #now(): Pointed {
    return this.#pointer ?? (this.#holder?.isConnected ? this.#focus : null);
  }

  #update(): void {
    const now = this.#now();
    if (pointedKey(now) === pointedKey(this.#last)) return;
    this.#last = now;
    this.#host.onpointrow()?.(now);
  }

  // The pointer came into a row or its details row, given its id, or left the body, given none. A touch is no pointing
  #point(event: PointerEvent, rowId: Pointed): void {
    if (event.pointerType !== "touch") this.#pointer = rowId;
  }

  // Focus came into a row or its details row, or left the body. Only visible focus counts, so a mouse press leaves no
  // row pointed at. The path's first element is the control itself, also inside a web component's open shadow root,
  // where the event's target is only the host, which never matches
  #focusOn(event: FocusEvent, rowId: Pointed): void {
    this.#holder = event.composedPath()[0] as Element;
    this.#focus = this.#holder.matches(":focus-visible") ? rowId : null;
  }

  move(event: PointerEvent | FocusEvent, rowId: Pointed): void {
    if ("pointerType" in event) this.#point(event, rowId);
    else this.#focusOn(event, rowId);
    this.#update();
  }

  // The body's: on the way to another place in the body, that row's own event tells, so nothing is reported in between
  readonly leave = (event: PointerEvent | FocusEvent): void => {
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node))
      this.move(event, null);
  };
}
