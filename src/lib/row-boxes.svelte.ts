import { attempt } from "./attempt.js";
import type { PressShift } from "./press-shift.ts";
import type { DataTableProps } from "./types.ts";

// What the boxes read of the table's props, each when needed
type BoxProps<Row> = Pick<
  DataTableProps<Row>,
  "selection" | "getRowId" | "onselectrow" | "onselectpage"
>;

// The selection boxes of one table, a row's and the header's (SEL-02 to SEL-07, SEL-15, SEL-16)
export class RowBoxes<Row> {
  readonly #props: () => BoxProps<Row>;
  // The rows on the page: none with a fault or while no rows show
  readonly rows: () => readonly Row[];
  // The Shift the table's keys hold
  readonly #shift: PressShift;
  // The header box speaks for the selectable rows only (SEL-02). Read only through the header box and pressPage.
  // Without `selection` it is reached only when `onselectpage` took the selection away, and then only sets the state
  // of a box the next update removes
  readonly #selectable = $derived.by(() => this.rows().filter(this.canSelect));
  get selectable(): readonly Row[] {
    return this.#selectable;
  }
  // Stryker disable ArrayDeclaration: equivalent, see above
  readonly #selected = $derived.by(() => {
    return this.selectable.filter(this.isSelected);
  });
  // Stryker restore ArrayDeclaration
  get all(): boolean {
    return (
      this.selectable.length > 0 &&
      this.#selected.length === this.selectable.length
    );
  }
  get mixed(): boolean {
    return this.#selected.length > 0 && !this.all;
  }

  constructor(
    props: () => BoxProps<Row>,
    rows: () => readonly Row[],
    shift: PressShift,
  ) {
    this.#props = props;
    this.rows = rows;
    this.#shift = shift;
  }

  // Whether the application lets the row be selected: every row without `isSelectable`, else its answer, which each
  // reader reads by truthiness, undefined refusing (SEL-15). Read only on valid input (`pageRows` and the body are
  // empty under a fault), where a given `isSelectable` is a function
  readonly canSelect = (row: Row): boolean => {
    const selection = this.#props().selection;
    if (this.isSelected(row) === null) return false;
    return selection?.isSelectable
      ? !!this.#ask(
          () => selection.isSelectable?.({ row }),
          row,
          "isSelectable",
        )
      : true;
  };
  // Null where the application cannot say: then the row cannot be selected either
  readonly isSelected = (row: Row): boolean | null =>
    this.#ask(
      () => this.#props().selection?.isSelected({ row }) ?? false,
      row,
      "isSelected",
    );

  #ask<T>(run: () => T, row: Row, name: string): T | null {
    return attempt(run, null, this.rows, row, `selection.${name}`);
  }

  // A press on a row's box asks for the opposite of what the box shows, the `isSelected` of its render, so a box the
  // browser toggled itself does not decide it (SEL-03), with `range` while Shift was held (SEL-04). Then the box is set
  // back to what `shown` says now: the browser toggled it before this listener, and Svelte writes `checked` only when
  // `shown` changes, so a press the application refuses or answers later would leave the toggle (SEL-05). The click is
  // not cancelled, as a cancelled one is restored after Svelte's update and would undo an answer given at once. The
  // callback's fallback cannot be reached: a box shows only with a valid selection, which has both callbacks (SEL-10).
  // A refused row's box emits nothing, and its press still takes the Shift held for it, which no later box may read
  // (SEL-16)
  pressRow(
    row: Row,
    shown: () => boolean,
    selectable: boolean,
    event: MouseEvent,
  ): void {
    const rowId = this.#props().getRowId({ row });
    const selected = !shown();
    const range = this.#shift.take(event);
    try {
      if (selectable)
        // Stryker disable next-line OptionalChaining: unreachable, see above
        this.#props().onselectrow?.(
          range ? { rowId, selected, range: true } : { rowId, selected },
        );
    } finally {
      // Also after a callback that throws
      (event.currentTarget as HTMLInputElement).checked = shown();
    }
  }

  // The header box asks to clear the page only while every selectable row on it is selected, and with none asks
  // nothing (SEL-07). Then it is set back to what the selection says now, as a row's box is (SEL-05). The fallback is
  // unreachable, as pressRow's
  readonly pressPage = (event: MouseEvent): void => {
    try {
      // Stryker disable next-line OptionalChaining: unreachable, see above
      if (this.selectable.length > 0) this.#props().onselectpage?.(!this.all);
    } finally {
      const box = event.currentTarget as HTMLInputElement;
      box.checked = this.all;
      box.indeterminate = this.mixed;
    }
  };
}
