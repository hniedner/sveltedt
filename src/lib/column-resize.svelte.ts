import type { DataTableColumnState } from "./types.ts";
import {
  CONTROL_WIDTH,
  draggedWidth,
  drawnWidth,
  resizedColumnState,
  type Resize,
} from "./widths.js";

// The state a resize builds on, its widths, and the emit of the whole next state
interface Sizing {
  readonly state: DataTableColumnState;
  readonly widths: Readonly<Record<string, number>>;
  readonly emit: (next: DataTableColumnState) => void;
}
// The resizing of valid input: none unless `widths` and an `oncolumnstate` are given (COL-21)
export const sizingOf = (
  state: DataTableColumnState | null | undefined,
  emit: Sizing["emit"] | null | undefined,
): Sizing | null =>
  state?.widths && emit ? { state, widths: state.widths, emit } : null;

// What the resizing reads of its table: `sizing` while the columns are resizable, null otherwise, the shown columns,
// and the number of box and details columns
export interface ColumnResizeHost {
  readonly sizing: () => Sizing | null;
  readonly shown: () => readonly { readonly id: string }[];
  readonly controls: () => number;
}

// The columns' widths, one per table, and the pointer drag of a separator (COL-21, COL-31, COL-33, COL-37)
export class ColumnResize {
  readonly #host: ColumnResizeHost;
  // While `columnState.widths` and `oncolumnstate` are given and the input is valid, the columns are resizable
  // (COL-21): the state a resize builds on, the drawn width of each shown column, and the table as wide as their sum
  // (COL-33); null otherwise, which leaves the browser's layout. COL-25 refuses `widths` that are not an object
  readonly #sizing = $derived.by(() => this.#host.sizing());
  get sizing(): Sizing | null {
    return this.#sizing;
  }
  // The pointer drag of a separator (COL-31): its column, the width and the point at the press, the direction, and the
  // width it draws its column at (COL-37); null with no drag
  #resizing = $state<{
    id: string;
    from: number;
    x: number;
    rtl: boolean;
    width: number;
  } | null>(null);
  // The table's width while the columns are resizable: the shown columns' widths and the box and details columns'
  // (SEL-12, CHILD-12)
  readonly #table = $derived.by(() => {
    const { sizing } = this;
    return sizing === null
      ? null
      : this.#host
          .shown()
          .reduce(
            (sum, { id }) =>
              sum + (this.previewOf(id) ?? drawnWidth(sizing.widths, id)),
            this.#host.controls() * CONTROL_WIDTH,
          );
  });
  get table(): number | null {
    return this.#table;
  }
  // The width of a box or details column's header cell, while the columns are resizable
  get control(): number | null {
    return this.sizing ? CONTROL_WIDTH : null;
  }

  constructor(host: ColumnResizeHost) {
    this.#host = host;
  }

  // The dragged width of column `id` during the drag, null otherwise
  previewOf(id: string): number | null {
    return this.#resizing?.id === id ? this.#resizing.width : null;
  }

  // What the header cells' separators report: a press, a move and a release at a point, and a drag ended with no
  // release (Escape, a cancelled pointer, the separator gone). One separator holds a drag at a time, so a second
  // pointer's press starts nothing (COL-31). The object stays the same while the columns are
  // resizable, so a header cell's listeners stay through a drag. The release emits through `of`, on the state the
  // table holds then, and only when the width differs from the press's (COL-31)
  readonly resizer = {
    start: (id: string, x: number, rtl: boolean): boolean => {
      if (this.#resizing !== null) return false;
      // Stryker disable next-line OptionalChaining: unreachable, a separator shows only while sizing is set
      const from = this.of(id)?.now ?? 0;
      this.#resizing = { id, from, x, rtl, width: from };
      return true;
    },
    // pointerDrag (drag.ts) calls `move` and `drop` only during the drag its `start` opened, which ends only there, so
    // the two guards below never return; they narrow the type. Each directive also disables its guard set to true,
    // which the separator drag rows of COL-31 and COL-37 kill
    move: (x: number): void => {
      // Stryker disable next-line ConditionalExpression: unreachable, see above
      if (this.#resizing === null) return;
      this.#resizing.width = draggedWidth(
        this.#resizing.from,
        x - this.#resizing.x,
        this.#resizing.rtl,
      );
    },
    drop: (x: number): void => {
      const held = this.#resizing;
      // Before the resize below, which does nothing during a drag
      this.#resizing = null;
      // Stryker disable next-line ConditionalExpression: unreachable, see `move`
      if (held === null) return;
      const width = draggedWidth(held.from, x - held.x, held.rtl);
      // Compared in whole px, as a release at the press's point gives it, so a stored 100.4 and a click emit nothing
      const unmoved = draggedWidth(held.from, 0, held.rtl);
      // Stryker disable next-line OptionalChaining: unreachable, sizing going removes the separator, which cancels
      if (width !== unmoved) this.of(held.id)?.resize(width);
    },
    cancel: (): void => {
      this.#resizing = null;
    },
  };
  // What a header cell's separator needs: the drawn width, and the emit of the whole next state, which the table
  // shows only once `columnState` changes (COL-35). A key that resizes does nothing during a pointer drag, so one
  // gesture emits once (COL-31)
  readonly of = (id: string): Resize | undefined => {
    if (this.sizing === null) return undefined;
    const { state, widths, emit } = this.sizing;
    return {
      now: drawnWidth(widths, id),
      resize: (width) => {
        if (this.#resizing === null) emit(resizedColumnState(state, id, width));
      },
    };
  };
}
