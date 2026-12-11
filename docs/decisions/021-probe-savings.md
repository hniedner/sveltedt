# 021: What the size probe could shed before 0.14.0's features (PRD-P3)

A time-boxed pass for plain byte savings in the probe of SIZE-01 (`spec/package.md`) before the features of the 0.14.0
milestone that still had to come (#842): duplication, dead code and logic two parts can share, no shortened names,
nothing a reader pays for, no behaviour change. Measured on 2026-12-10 with `scripts/check-size.ts`'s own probe build
(Vite 8.4.1, Rolldown 1.3.4, Svelte 5.60.0, `@sveltejs/vite-plugin-svelte` 7.3.3, gzip at level 9) on the
maintainer's Mac, from the 0.14.0 branch at `16fac06f`. Each figure is local and is compared with the local figure
before the pass, 36,531 B (36,634 B in CI for the same code); every variant was a local edit, committed only if kept.

- **Need:** PRD-P3's budget of 37,000 B gzip for the probe, with 469 B left in this build.
- **What check-size counts:** every JavaScript file the probe's build emits, lazy chunks included
  (`const probe = jsFigure(m.probe)`, with `jsFigure` summing every `.js` file); a build whose planted dynamic import
  emits no second file, or whose figure does not rise by the planted module's size, cannot pass (the dynamic canary:
  "could not check"). So a lazy part cannot leave the figure by being split off.

## Kept: a body cell is an if block of a th and a td

The body cell was one `<svelte:element this={rowHeader ? "th" : "td"}>` since #671, chosen there on the server's HTML
alone ("The client-side cost is not measured"). The element pulls Svelte's dynamic-element block and its attribute
runtime into every consumer's bundle. As an if block of a `<th scope="row">` and a `<td>`, the probe is 34,318 B, 2,213
B less. The class list is written on both elements, as THEME-08's class check reads only a literal list there (with
the list in one `{@const}` it was 34,295 B); the tests that assert each cell's exact classes keep the two the same. The
cell's content is written once, in a snippet.

The server's trade, on #671's case of 100 rows by 2 columns: the `tbody` is 28,228 B raw against 27,428 with the
element (4 B more a cell; plain `td` cells alone, 23,228) and 734 B gzip for both. Were the element to return, each
pull request's size figure would show the 2.2 KB at once.

## Rejected, with their figures

- **The column chooser loaded lazily** (wrapped in `{#await import("./parts/ColumnChooser.svelte")}`): three files,
  the entry 16,589 B, the chooser 2,442 B and a shared chunk the entry imports statically 21,335 B, 40,366 B in all,
  3,835 B more. Even what loads at once (the entry and the shared chunk, 37,924 B) is 1,393 B more: Rolldown moves the
  runtime and the code both sides use into a shared chunk, and three files compressed apart lose what one shares. An
  empty chooser in place of the real one saves 1,606 B, an empty filter part 689 B, so no split of either can win back
  more than that. Lazy loading would also make each press on "Columns" or a filter button asynchronous (some 70
  component tests read the dialog in the same tick as the press) and need a loading state of its own (the button's
  state, an announcement, focus, a failed import).
- **One dialog component for the chooser and the filter dialogs** (the button, the popover, the find field and the
  status line, with the find text held by `Popover`): +86 B. A component boundary and its prop getters cost more than
  gzip already saves on the repeated markup.
- **The popover's handlers passed as bare names** (`onkeydown={closeOnEscape}` in place of `{pop.closeOnEscape}`,
  which Svelte wraps): +43 B.
- **One helper for "a pressed button takes focus without scrolling"** at its five sites: +7 B.
- **Sticky columns and the sticky header:** no duplication and no dead code; each function has one caller and a
  statement of its own, and the development-only warning is already shaken out of the production probe. Their bytes,
  about 850 to 1,070 B, are the feature.

## Decision

Keep the if block; load nothing lazily; leave the dialogs and the sticky code as they are. Measure again only if
Svelte's runtime, Rolldown's chunking or the counting rule changes.
