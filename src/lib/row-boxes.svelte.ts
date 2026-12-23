import type { PressShift } from "./press-shift.ts";
import type { DataTableProps } from "./types.ts";

// What the boxes read of their table: the rows on the page (none with a fault or while no rows show), the selection
// and its callbacks, `getRowId`, and the Shift its keys hold
export interface RowBoxesHost<Row> {
  readonly rows: () => readonly Row[];
  readonly selection: () => DataTableProps<Row>["selection"];
  readonly getRowId: () => DataTableProps<Row>["getRowId"];
  readonly onselectrow: () => DataTableProps<Row>["onselectrow"];
  readonly onselectpage: () => DataTableProps<Row>["onselectpage"];
  readonly shift: PressShift;
}

// The selection boxes of one table, a row's and the header's (SEL-02 to SEL-07, SEL-15, SEL-16)
export class RowBoxes<Row> {
  readonly #host: RowBoxesHost<Row>;
  // The header box speaks for the selectable rows only (SEL-02). Read only through the header box and pressPage.
  // Without `selection` it is reached only when `onselectpage` took the selection away, and then only sets the state
  // of a box the next update removes
  readonly selectable = $derived.by(() =>
    this.#host.rows().filter(this.canSelect),
  );
  // Stryker disable ArrayDeclaration: equivalent, see above
  readonly #selected = $derived.by(() => {
    const selection = this.#host.selection();
    return selection
      ? this.selectable.filter((row) => selection.isSelected({ row }))
      : [];
  });
  // Stryker restore ArrayDeclaration
  readonly all = $derived.by(
    () =>
      this.selectable.length > 0 &&
      this.#selected.length === this.selectable.length,
  );
  readonly mixed = $derived.by(() => this.#selected.length > 0 && !this.all);

  constructor(host: RowBoxesHost<Row>) {
    this.#host = host;
  }

  // Whether the application lets the row be selected: every row without `isSelectable`, else its answer, which each
  // reader reads by truthiness, undefined refusing (SEL-15). Read only on valid input (`pageRows` and the body are
  // empty under a fault), where a given `isSelectable` is a function
  readonly canSelect = (row: Row): boolean => {
    const selection = this.#host.selection();
    return selection?.isSelectable ? selection.isSelectable({ row }) : true;
  };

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
    const rowId = this.#host.getRowId()({ row });
    const selected = !shown();
    const range = this.#host.shift.take(event);
    if (selectable)
      // Stryker disable next-line OptionalChaining: unreachable, see above
      this.#host.onselectrow()?.(
        range ? { rowId, selected, range: true } : { rowId, selected },
      );
    (event.currentTarget as HTMLInputElement).checked = shown();
  }

  // The header box asks to clear the page only while every selectable row on it is selected, and with none asks
  // nothing (SEL-07). Then it is set back to what the selection says now, as a row's box is (SEL-05). The fallback is
  // unreachable, as pressRow's
  readonly pressPage = (event: MouseEvent): void => {
    // Stryker disable next-line OptionalChaining: unreachable, see above
    if (this.selectable.length > 0) this.#host.onselectpage()?.(!this.all);
    const box = event.currentTarget as HTMLInputElement;
    box.checked = this.all;
    box.indeterminate = this.mixed;
  };
}
