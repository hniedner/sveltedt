import { BROWSER } from "esm-env";
import { untrack } from "svelte";
import {
  advanced,
  AT_ONCE,
  drawnOf,
  FIRST,
  noProgress,
  PART,
  type Progress,
} from "./row-parts.js";

// The rows the table draws of its page's rows, one per table: all at once, or in parts (ROWS-02 to ROWS-06, ROWS-10).
// Built only while a component initialises (its effect needs that context). `rows` reads the page's rows, `keyOf` a
// row's key through the `getRowId` given with them, and `rootId` is the table's root id. A table rendered on the server
// holds every row, and its first render in the browser keeps them: found by its root's id, equal after hydration
// (ID-03), as the server's table is in the document before its script runs (ROWS-04). A server is known by esm-env's
// BROWSER or by no document: a server bundle may resolve the `browser` condition (Cloudflare Workers), and a test's
// server render may run beside a simulated document
export class DrawnRows<Row> {
  #progress = $state.raw<Progress<Row>>(noProgress());
  #whole: boolean;
  readonly #rows: () => readonly Row[];
  readonly #keyOf: (row: Row) => string;

  // Keyed by the given list: one the effect has not seen yet gets its first part here, as the effect then writes it,
  // so the first part is right whether the blocks update before the effect (Svelte's experimental.async) or after
  readonly #current = $derived.by(() => {
    const rows = this.#rows();
    const progress = this.#progress;
    return progress.list === rows
      ? drawnOf(rows, this.#keyOf, progress.had, progress.admitted)
      : this.#whole
        ? rows
        : drawnOf(rows, this.#keyOf, progress.shown, FIRST);
  });
  get current(): readonly Row[] {
    return this.#current;
  }

  // The keys of the rows drawn so far
  get keys(): ReadonlySet<string> {
    return this.#progress.shown;
  }

  constructor(
    rows: () => readonly Row[],
    keyOf: (row: Row) => string,
    rootId: string,
  ) {
    this.#rows = rows;
    this.#keyOf = keyOf;
    this.#whole =
      !BROWSER ||
      typeof document === "undefined" ||
      document.getElementById(rootId) !== null;
    $effect.pre(() => {
      const list = rows();
      let frame = 0;
      let timer: ReturnType<typeof setTimeout>;
      let fallback: ReturnType<typeof setTimeout>;
      let live = true;
      // The list's keys are read here, tracked: an application's own `$state` list changed in place (a push, a
      // splice) is the same list, so only its content tells this effect to run again (ROWS-10)
      list.forEach(keyOf);
      untrack(() => {
        const had = this.#progress.shown;
        const fresh = list.filter((row) => !had.has(keyOf(row))).length;
        if (fresh <= AT_ONCE || this.#whole) {
          this.#whole = false;
          this.#progress = advanced(list, keyOf, had, fresh);
          return;
        }
        let admitted = FIRST;
        this.#progress = advanced(list, keyOf, had, admitted);
        // After the next frame, or a timer where no frame comes (a hidden document has none). The timer starts once the
        // part is written (a microtask after Svelte's update), so a slow part's own render never counts as a missing
        // frame
        const next = (): void => {
          frame = requestAnimationFrame(() => (timer = setTimeout(step)));
          queueMicrotask(() => {
            if (live) fallback = setTimeout(step, 100);
          });
        };
        const step = (): void => {
          cancelAnimationFrame(frame);
          clearTimeout(timer);
          clearTimeout(fallback);
          admitted += PART;
          this.#progress = advanced(list, keyOf, had, admitted);
          if (admitted < fresh) next();
        };
        next();
      });
      // A new `rows` or an unmount cancels the next part (ROWS-05, ROWS-06)
      return () => {
        live = false;
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        clearTimeout(fallback);
      };
    });
  }
}
