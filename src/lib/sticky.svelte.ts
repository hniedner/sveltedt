import { DEV } from "esm-env";
import { stickyWarning } from "./faults.js";
import {
  bringClear,
  clearFocus,
  clipper,
  offsetsOf,
  placeSticky,
} from "./sticky.js";
import { nextFrame, pinPx, watchSizes, windowOf } from "./widths.js";

// What both parts below read of their table: whether the document scrolls it under a sticky header, or its region does
// (`stickyHeader="region"`), the prop `stickyTop`, and its elements
export interface StickyHost {
  readonly flow: () => boolean;
  readonly boxed: () => boolean;
  readonly stickyTop: () => number | null | undefined;
  readonly table: () => HTMLTableElement | null;
  readonly region: () => HTMLDivElement | null;
}

// The table's sticky header (STK-01, STK-04), one per table, built only while a component initialises (its effects
// need that context). In a region that scrolls the rows the header sticks to its top, whatever `stickyTop` says, while it takes at most half
// of its height.
// The markup binds `thead` and `headRow` and reads `stuck`; the focus scroll reads `stuck` and `top`.
//
// The header sticks only while `stickyTop` plus its height is at most 30 % of the viewport's height (STK-04): an
// observer of the header row reads its height, and again on each change, and watches the viewport through a media
// query list for that height and offset; the list's listener goes with the next list or the effect, so there is no
// listener on `window` or `document` (FOOT-02). Without the two APIs (an adopter's jsdom test) the header does not
// stick. A server render has neither, so a server-rendered header sticks from hydration on
export class StickyHeader {
  headRow = $state<HTMLTableRowElement | null>(null);
  thead = $state<HTMLTableSectionElement | null>(null);
  #fits = $state(false);
  readonly host: StickyHost;
  // Whether the header should stick in either layout, where it fits
  get wanted(): boolean {
    return this.host.flow() || this.host.boxed();
  }
  // Held by STK-01, STK-04 and STK-16's rows (sticky.spec.ts), which Stryker's runner does not run
  // Stryker disable next-line LogicalOperator: see above
  get top(): number {
    return this.host.boxed() ? 0 : (this.host.stickyTop() ?? 0);
  }
  // `false` is held by STK-01, STK-04, STK-16 (sticky.spec.ts), STK-08 (sticky-focus.spec.ts) and STK-17
  // (sticky-columns.spec.ts); `true` and `||` are killed by vitest
  // Stryker disable next-line ConditionalExpression: see above
  get stuck(): boolean {
    return this.wanted && this.#fits;
  }

  // The region where it scrolls the rows
  get scroller(): HTMLElement | null {
    return this.host.boxed() ? this.host.region() : null;
  }

  constructor(host: StickyHost) {
    this.host = host;
    $effect(() => {
      const row = this.headRow;
      const view = windowOf(row);
      const offset = this.top;
      const scroller = this.scroller;
      // Made false, `!wanted || !row` is held by STK-04 (sticky.spec.ts). Its `&&` is equivalent in output (`row` exists
      // whenever `wanted` holds, `stuck` needs `wanted`; a plant failed no sticky row in three engines) but not in work: a
      // table without `stickyHeader` would run the observer and media query for nothing. Vitest kills the line's others
      if (
        // Stryker disable next-line ConditionalExpression,LogicalOperator: see above
        !this.wanted ||
        !row ||
        !view?.matchMedia
      )
        return;
      let list: MediaQueryList | null = null;
      // Runs only once `watch` has set a list
      // Stryker's runner has no browser, so the mutants disabled in this effect survive there; the browser rows kill
      // them: the answer, its query and its first reading are held by STK-01 and STK-04's rows (sticky.spec.ts), and so
      // are the cleanup's disconnect, its `?.` and its `false` (the offset-change rows)
      // Stryker disable next-line BlockStatement: see above
      const update = (): void => {
        this.#fits = (list as MediaQueryList).matches;
      };
      const watch = (): void => {
        list?.removeEventListener("change", update);
        // In a region that scrolls the rows the header may take half of its height (sticky-region.spec.ts)
        // Stryker disable next-line all: see above
        if (scroller) {
          // Stryker disable next-line all: see above
          this.#fits = row.offsetHeight <= scroller.clientHeight / 2;
          return;
        }
        const height = row.getBoundingClientRect().height;
        // Stryker disable next-line StringLiteral,ArithmeticOperator: see above
        list = view.matchMedia(
          `(min-height: ${String((offset + height) / 0.3)}px)`,
        );
        // WebKit gives none once the window is gone: a popup closed, or a frame taken away
        if (!list) return;
        list.addEventListener("change", update);
        // Stryker disable next-line CallExpression: see above
        update();
      };
      const stop = watchSizes([row, scroller], watch);
      return () => {
        // Stryker disable next-line CallExpression,OptionalChaining: see above
        stop?.();
        // Stryker disable next-line OptionalChaining: see above
        list?.removeEventListener("change", update);
        // The next list decides afresh, so a header turned off and on again shows no frame of the old answer
        // Stryker disable next-line BooleanLiteral: see above
        this.#fits = false;
      };
    });
    // The offset goes through the CSSOM, as a strict policy refuses a style attribute; no custom property, which would
    // be a token of the stylesheet. Without `stuck` the header is not positioned, so the offset does nothing.
    //
    // Setting the offset is held by STK-01's rows (sticky.spec.ts); the mutant turning `!flow` into `flow` is killed by
    // vitest rows. Emptied, or with its guard made true, the effect is held by the rows that hold `stuck` above; the
    // guard's `&&` and the cleanup by STK-01's application-rule row (it turns `stickyHeader` on and off); the guard made
    // false is killed by vitest
    // Stryker disable next-line BlockStatement: see above
    $effect(() => pinPx(this.thead, "top", this.wanted ? this.top : null));
    // In development, a warning names the ancestor that keeps the sticky header from sticking (STK-10): checked when the
    // table mounts with `stickyHeader`, when it turns on, and when a fault clears (the check needs the drawn table);
    // never by an observer (PRD-B19)
    $effect(() => {
      // Made false, a production build warns an empty text: STK-10's production row (consumer.spec.ts), not run by
      // Stryker; made true, it never warns: STK-10's rows in sticky.test.ts
      // Stryker disable next-line ConditionalExpression: see above
      if (!DEV) return;
      const element = host.table();
      if (!host.flow() || !element) return;
      const name = clipper(element);
      if (name) console.warn(stickyWarning(name));
    });
  }
}

// What the sticky columns and the focus scroll read of their table: its sticky header, its table and region elements,
// the count of leading cells that stick, the query of the rows shown, null while they are not its answer, whether the
// whole page of them is drawn, and `drawn`,
// a read whose changes measure the leading cells and place the offsets again: the drawn columns and rows, the box and
// details columns and the footer
export interface StickyCellsHost {
  readonly header: StickyHeader;
  readonly stickyCount: () => number;
  readonly shownQuery: () => string | null;
  readonly whole: () => boolean;
  readonly drawn: () => void;
}

// Turns a table's scroll anchoring on again where it is off, two frames from now. Returns what cancels it
function anchorAgain(table: HTMLTableElement): (() => void) | undefined {
  if (!table.style.overflowAnchor) return;
  let cancel = nextFrame(table, () => {
    cancel = nextFrame(table, () => {
      table.style.overflowAnchor = "";
    });
  });
  return () => {
    cancel();
  };
}

// The sticky columns' offsets (STK-03, STK-05) and the focus scroll of STK-08, one per table, built only while a
// component initialises, after the rows it draws
export class StickyCells {
  // Another first value is equivalent, measured (#801): the CSSOM drops a non-length, the observer then replaces it
  // Stryker disable next-line ArrayDeclaration: see above
  #offsets = $state.raw<readonly number[]>([]);
  #hadSticky = false;
  #shownQuery: string | null = null;
  #cancelFrame: (() => void) | undefined;
  readonly #host: StickyCellsHost;

  constructor(host: StickyCellsHost) {
    this.#host = host;
    // The sticky cells' inline-start offsets (STK-03, STK-05): the sum of the drawn widths of the sticky cells before
    // each, read from the header row's leading cells by an observer, and again on each change of their size (a
    // resize, a wider content, a viewport change). The cells it watches follow the shown columns and the box and
    // details columns. Without a ResizeObserver (an adopter's jsdom test, a server render) no cell gets an offset
    $effect(() => {
      const row = host.header.headRow;
      const count = host.stickyCount();
      if (!row || count === 0) return;
      const scroller = this.#scroller();
      // Read after the check: with a fault the columns may be no list. The box and details columns are read too, as
      // one can replace the other in one change that keeps the count. Dropped, held by STK-05's "Code before Name" row
      // (sticky-columns.spec.ts), measured
      // Stryker disable next-line CallExpression: see above
      host.drawn();
      // Watching every cell, or setting equal offsets again, places the same offsets, as the effect below reads only
      // the first `stickyCount` (equivalent). `every` in place of `some` is held by STK-05's rows in the browser
      // (sticky-columns.spec.ts); the condition made false sets no offset, which FOOT-02's row in listeners.test.ts
      // catches
      // Stryker disable next-line MethodExpression: see above
      const cells = [...row.cells].slice(0, count);
      // The row before its cells are drawn (`experimental.async`): read again once they are, as `drawn` says
      if (cells.length < count) return;
      // Equal offsets are not set again, so a resize that moves no sticky cell rewrites none
      return watchSizes([...cells, scroller], () => {
        const next = offsetsOf(cells, scroller);
        // Stryker disable next-line ConditionalExpression,MethodExpression: see above
        if (String(next) !== String(this.#offsets)) this.#offsets = next;
      });
    });
    // The offsets go on every sticky cell (placeSticky), again when the drawn rows, the columns or the offsets change.
    // A table that has had no sticky column since its mount does nothing here; one whose last sticky column has gone
    // clears its cells' offsets once
    $effect(() => {
      const stickyCount = host.stickyCount();
      // Unsliced is equivalent, measured (#801): placeRow stops at a row's first cell that does not stick
      // Stryker disable next-line MethodExpression: see above
      const at = this.#offsets.slice(0, stickyCount);
      const element = host.header.host.table();
      // The inner condition made false is equivalent, measured (#801): no sticky column, nothing to place or clear.
      // The line's other ConditionalExpression mutants: killed by FOOT-02 (listeners.test.ts), CONN-16
      // (connection.test.ts)
      // Stryker disable next-line ConditionalExpression: see above
      if (!element || (stickyCount === 0 && !this.#hadSticky)) return;
      // Read after the check, as above. Dropped, held by STK-05's row of rows replaced by rows of other ids
      // (sticky-columns.spec.ts), measured
      // Stryker disable next-line CallExpression: see above
      host.drawn();
      // Made always true, a table whose sticky columns went clears its offsets again on each change: equivalent. Made
      // false, it keeps them (FOOT-02's row in listeners.test.ts fails)
      // Stryker disable next-line ConditionalExpression,EqualityOperator: see above
      this.#hadSticky = stickyCount > 0;
      placeSticky(element, at);
    });
    // No scroll anchoring while the rows of another query are drawn, the last part of a large page included: WebKit
    // follows a row that both queries show to its new place, far down the page (#1848). On again two frames after, as
    // a frame's callbacks run before its layout, the first that sees the last rows; rows of the same query keep the
    // reader's place. Held in WebKit by scroll-anchor.spec.ts
    $effect.pre(() => {
      const next = host.shownQuery();
      const whole = host.whole();
      const element = host.header.host.table();
      if (!element || next === null) return;
      if (this.#isOther(next)) element.style.overflowAnchor = "none";
      if (whole) return anchorAgain(element);
    });
    // The region that scrolls the rows goes back to its top once the rows of another query are drawn. The query of the
    // rows shown before is compared, so a cancelled or a failed change moves nothing. While focus is in a body row, that
    // is brought into view instead: another row can have taken it, and Chromium keeps a row both queries show in place
    $effect(() => {
      const next = host.shownQuery();
      if (next === null) return;
      const other = this.#isOther(next);
      this.#shownQuery = next;
      // Once the rows are drawn and focus is back in one of them: under `experimental.async` an effect can come before
      const region = host.header.scroller;
      if (other && region) nextFrame(region, () => this.#toTop());
    });
    // Emptied is equivalent, measured (#801): a frame left at unmount finds `table` and `region` unbound
    // Stryker disable next-line ArrowFunction: see above
    $effect(() => () => this.#cancelFrame?.());
  }

  // Whether the rows of a query are to follow those of another: none were shown before the first
  #isOther(query: string): boolean {
    return (this.#shownQuery ?? query) !== query;
  }

  // Brings a control with keyboard focus into view, whether or not anything sticks: one the table gave focus to without a
  // scroll, or whose place it changed
  readonly show = (target: Element | null | undefined): void => {
    if (target) this.#clear(target);
  };

  #toTop(): void {
    // None once the table is gone
    const element = this.#host.header.host.region();
    // Its own rows: a selector without `:scope` also counts the row of another table this one stands in
    const held = element?.querySelector(":scope > table > tbody :focus");
    if (held) this.#clear(held, bringClear);
    // An adopter's jsdom test has no such method
    else
      (element as Partial<Element> | null)?.scrollTo?.({
        top: 0,
        behavior: "instant",
      });
  }

  #clear(target: Element, scroll = clearFocus): void {
    const { header } = this.#host;
    const { flow, boxed } = header.host;
    const table = header.host.table();
    const region = header.host.region();
    // Stryker disable next-line ConditionalExpression,LogicalOperator: see `onfocusin`
    if (table && region)
      scroll(target, {
        table,
        region,
        flow: flow(),
        boxed: boxed(),
        stuck: header.stuck,
        top: header.top,
      });
  }

  // What scrolls sideways, whose width decides whether the cells stick (offsetsOf). The region is there while the header
  // row is
  // Stryker disable next-line ConditionalExpression: held in the browser by the rows that let go (sticky-columns.spec.ts)
  #scroller(): Element {
    const { flow, region } = this.#host.header.host;
    const element = region() as Element;
    return flow() ? element.ownerDocument.documentElement : element;
  }

  // A control that receives keyboard focus is scrolled clear of the bar, the stuck header and the sticky cells
  // (STK-08), while anything sticks: a frame later, as `focusin` comes before the browser's own focus scroll.
  // The guard's cases with nothing sticky and with only the header sticky are held by STK-08's rows in the browser
  // (sticky-focus.spec.ts), and so is a frame whose check is made false (an empty frame, inferred, does the same).
  // `table` and `region` are bound in one branch and come and go together, so `||` for `&&` is equivalent
  readonly onfocusin = (event: FocusEvent): void => {
    const { header, stickyCount } = this.#host;
    const { flow, boxed } = header.host;
    // Stryker disable next-line ConditionalExpression,BooleanLiteral: see above
    if (!flow() && !boxed() && stickyCount() === 0) return;
    this.#cancelFrame?.();
    const target = event.target as Element;
    // Stryker disable next-line BlockStatement: see above
    this.#cancelFrame = nextFrame(target, () => {
      this.#clear(target);
    });
  };
}
