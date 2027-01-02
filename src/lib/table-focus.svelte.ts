import { tick } from "svelte";
import { nowhere } from "./hand-over.svelte.js";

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
  // input there is no table: where the button goes as the input becomes valid, the table takes focus once it is drawn,
  // unless the application has moved it. It must run before the button leaves the DOM.
  // The hand-off runs while the going button is still drawn; on its first run no button is
  readonly keep = (button: HTMLElement | null | undefined): void => {
    if (!button?.matches(":focus")) return;
    if (this.#table()) this.take();
    else
      void tick().then(() => {
        if (nowhere(this.#table())) this.take();
      });
  };
  // `row`: a data row takes it instead, the one now in the place of the row whose control had it (hand-over.svelte.ts)
  readonly take = (row?: HTMLElement): void => {
    const element = row ?? this.#table();
    if (!element) return;
    element.tabIndex = -1;
    element.focus({ preventScroll: true });
    row?.addEventListener("blur", () => row.removeAttribute("tabindex"), {
      once: true,
    });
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
