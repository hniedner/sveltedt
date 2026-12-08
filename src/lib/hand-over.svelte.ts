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
// Built only while a component initialises (its effect needs that context). `current` starts at `given()`, so the
// server and hydration render the props as given.
export function handOver<T>(
  given: () => T,
  before: (next: T) => void,
): { readonly current: T } {
  let current = $state.raw(untrack(given));
  $effect.pre(() => {
    const next = given();
    untrack(() => {
      before(next);
      current = next;
    });
  });
  return {
    get current() {
      return current;
    },
  };
}
