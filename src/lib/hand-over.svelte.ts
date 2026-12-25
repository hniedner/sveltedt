import { untrack } from "svelte";

// A value the markup reads one step behind the props, so focus can leave an element before the change removes it
// (A11Y-28, A11Y-30, CHILD-13; #616), and so the table can find focus inside a row before the row moves (A11Y-51).
// `given` reads the value from the props; `before(next)` runs with the elements of the old value still in the
// document, then `current` becomes `next`. Each flush ends with `current` equal to `given()`, and no paint falls
// between: the write below makes the blocks that read `current` update in the same flush (measured with Svelte 5.59.2
// in both compiles, also while a template `await` holds the batch).
//
// Why a copy and not a pre-effect alone: in Svelte's default compile an `$effect.pre` of a props flush runs before the
// DOM update, but under `experimental.async` block effects ({#if}, {#each}) run first (svelte.dev/docs/svelte/
// await-expressions, "Breaking changes"), so the element would be gone before focus moved. A block that reads
// `current` cannot update before this effect has run. The docs advise against writing state in an effect, since it can
// update a block that should no longer exist; here the write is the point, and a table unmounted in the same flush
// leaves it unread (measured: no error, no warning).
//
// The markup reads `current`, which depends on `given()` too: in the default compile a write during a flush reaches only
// the blocks the flush still visits, those a change before it had marked; the others would update after the `$effect`s,
// so an effect that places what they draw would see the old elements (STK-05's rows in sticky-columns.spec.ts, Svelte
// 5.61.1). An `$effect` reads `drawn`, the same value without that: under `experimental.async` it would else run once
// before the blocks have drawn the new value, too.
//
// Built only while a component initialises (its effect needs that context). `current` starts at `given()`, so the
// server and hydration render the props as given.
export interface HandedOver<T> {
  readonly current: T;
  readonly drawn: T;
}
export function handOver<T>(
  given: () => T,
  before: (next: T) => void,
): HandedOver<T> {
  const next = $derived(given());
  let current = $state.raw(untrack(() => next));
  $effect.pre(() => {
    void next;
    untrack(() => {
      before(next);
      current = next;
    });
  });
  return {
    get current() {
      void next;
      return current;
    },
    get drawn() {
      return current;
    },
  };
}

// The table's rows, handed over with what the body's blocks call with a row: under experimental.async those blocks run
// before the hand-over, so read from the props these would be called with the rows drawn before (RND-05).
//
// A row that moves is taken out of the document and put back, which drops focus inside it to the page body (A11Y-51).
// So the element that holds focus in the body is found before the move: the active element of the table's document or
// shadow root, which stays while the window has lost system focus, where :focus matches nothing. Once the rows are
// drawn, focus goes back to that element unless it has gone elsewhere in the meantime, as for a moved column's button
// (COL-11). Every change of the rows finds it anew; focus() on an element that has gone does nothing
export function handOverRows<T>(
  given: () => T,
  table: () => HTMLTableElement | null | undefined,
): HandedOver<T> {
  let held: HTMLElement | null = null;
  // Rows that change again before focus is given back find it on the page body, so what held it is kept until then
  const shown = handOver(given, () => {
    const element = table();
    if (!element) return;
    const root = element.getRootNode() as Document | ShadowRoot;
    const active = root.activeElement as HTMLElement | null;
    // The body only, as A11Y-51 states. Without this check the table would differ only where the same change drops
    // focus from an element it moves outside the body (a header's button as columns reorder), which no statement
    // covers yet
    // Stryker disable next-line ConditionalExpression: see above
    if (element.tBodies[0].contains(active)) held = active;
  });
  $effect(() => {
    void shown.drawn;
    untrack(() => {
      // Its mutant is killed only in the unit run compiled with experimental.async (focus-handoff.test.ts, an
      // application effect that moves focus), which Stryker does not run
      // Stryker disable next-line ConditionalExpression: see above
      if ([document.body, null].includes(document.activeElement as HTMLElement))
        held?.focus();
      held = null;
    });
  });
  return shown;
}
