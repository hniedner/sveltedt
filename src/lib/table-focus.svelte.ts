// The table element's own focus, one per table: a control that goes hands focus to it, and the region draws its ring
export class TableFocus {
  // The table holds keyboard focus (A11Y-28, A11Y-30): the region draws its ring, as the cells would cover one drawn
  // inside the table and the region would cut one drawn outside (THEME-71)
  // Stryker disable next-line BooleanLiteral: held in the browser by THEME-71's rows of the region focused while the
  // table never was (focus-ring-clip.spec.ts: the region scrolled sideways by 200 px; the 600 px view's 30 columns)
  ring = $state(false);
  readonly #table: () => HTMLTableElement | null;

  constructor(table: () => HTMLTableElement | null) {
    this.#table = table;
  }

  // A focused button about to go hands focus to the table, which takes it without scrolling (A11Y-28, A11Y-30). The
  // tabindex is set only for this focus and goes with the table's blur. With invalid
  // input there is no table. It must run before the button leaves the DOM.
  // `?.` never meets a null button: the hand-off runs while the going button is still drawn, and on its first run,
  // before any button is drawn, `table` is null and `table &&` stops first (a plant without `?.` failed no row)
  readonly keep = (button: HTMLElement | null | undefined): void => {
    const table = this.#table();
    // Stryker disable next-line OptionalChaining: unreachable, see above
    if (table && button?.matches(":focus")) {
      table.tabIndex = -1;
      table.focus({ preventScroll: true });
    }
  };

  // Held in the browser by the rows that hold `sdt-table-ring` (the region's class in DataTable.svelte)
  // Stryker disable next-line BlockStatement: see above
  readonly onfocus = (event: FocusEvent): void => {
    this.ring = (event.currentTarget as HTMLTableElement).matches(
      ":focus-visible",
    );
  };
  readonly onblur = (event: FocusEvent): void => {
    (event.currentTarget as HTMLTableElement).removeAttribute("tabindex");
    // Held in the browser by THEME-71's "the table" row (focus-ring-clip.spec.ts)
    // Stryker disable next-line BooleanLiteral: see above
    this.ring = false;
  };
}
