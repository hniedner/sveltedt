# 008: The local data source is our own engine, with DataTables' search ported

Library-first evaluation (method section 8) for PRD-B21, issues #133 and #374. The evaluation was made on 2026-11-17
and read twice by an adversary; the libraries and the practice of leading grids were checked again on 2026-12-03.
Facts were measured in a Node probe (MEASURED), read in a package's published source or docs page (READ), or reasoned
(INFERRED). PRD-B21's text names this record `002-local-data-source.md`; 002 was taken by then, so it is 008.

- **Need:** PRD-B21 and the statements of `spec/local.md`: multi-column sort (PRD-B4), the text and the categorical
  filter (PRD-B6, PRD-B7), the global search (PRD-B25), offset and limit, refusals without row values (PRD-S4);
  declared column types with sort and filter values, an explicit locale, DataTables' smart search, a cache of positions
  between queries (PRD-P4's memory design), and the same function in the browser, on a Node server and in tests.
- **Constraints:** no runtime dependency beyond the `svelte` peer (PRD-S5); a licence on the allowed list (record
  001); server rendering (no DOM, no module state); a strict content-security policy (no `eval`, no `new Function`).
  Accessibility is n/a for every candidate: all are headless, and the table renders.
- **Reuse check:** the owner's spike table holds the sort-state rules, already in `src/lib/sort.ts`; it has no row
  engine. The 2026-11-17 cost probe (a rank-array engine, about 60 lines) is the starting point of the build.

## Candidates

- **TanStack Table core 9.3.1** (MIT): a headless row model. It has a runtime dependency (`@tanstack/store`), so it
  fails PRD-S5 as a dependency, and vendoring it means a slice of about 1 MB unpacked across 244 files (READ). On the
  same rows, collator and search, its first text sort was 1.3 times slower at 10,000 rows and 1.9 times at 100,000,
  and its later sorts 3 to 16 times slower, because it reads values per comparison where a rank array compares
  integers (MEASURED, Node 26, unthrottled). It still needs our collator, typed columns and search on top.
- **TanStack Table core 8.21.3** (MIT): the same gaps without the young major (INFERRED).
- **@vincjo/datatables 2.8.1 and @humanspeak/svelte-headless-table 7.1.0** (MIT): row state held in Svelte rune
  modules, so neither serves a plain Node server as one module (PRD 5.3); vincjo's regex filter builds a pattern from
  raw input (READ). Each would be a dependency or a vendored state machine.
- **Search and query libraries** (arquero, flexsearch, orama, lunr, itemsjs, sift, liqe, fast-sort, uFuzzy, fuse.js,
  minisearch, match-sorter): none has DataTables' search rules (fuse.js and uFuzzy are fuzzy, minisearch has no `!`
  and no phrase, match-sorter has two dependencies); none is a row model.
- **DataTables 3.1.5, as a port source for its search builder only** (MIT, "Copyright SpryMedia Limited and other
  contributors", no dependencies, READ): about 55 lines. Its documented behaviour does not state the quirks its source
  has (curly quotes delimit a phrase; `!x` excludes only when `x` is longer than one character after escaping; the
  global search reads the cells joined with two spaces, so a phrase holding two spaces can cross two cells), so
  writing the rules from the manual would miss them. Adapted in the port: each word is matched within one cell
  (`spec/local.md`, LOCAL-23). Dropped from the port: HTML-entity decoding, which needs the DOM.
- **Build it ourselves:** a pure TypeScript engine (rank arrays per sorted column, the sorted order and the filtered
  positions as `Int32Array`s) and a thin Svelte wrapper. About 350 to 500 lines of code and as many of tests
  (INFERRED); the probe ran in Node and matched TanStack's output order on four sorts at both sizes (MEASURED).

## How others do it (READ 2026-12-03, docs pages and published npm tarballs)

- Text order: AG Grid compares code points (a locale compare only when opted in, in the browser's locale); MUI X uses
  `Intl.Collator` in the browser's locale; TanStack lowercases or compares "alphanumerically", no `Intl`;
  Handsontable lowercases in the locale. None takes an explicit locale: PRD-B21's first departure is ours.
- Ties when descending: AG Grid, MUI X, TanStack and Handsontable keep tied rows in input order; only DataTables
  reverses them (`orderDescReverse`), which PRD-B21 follows. Empty values: first ascending and last descending in AG
  Grid and MUI X, as PRD-B21; last both ways in Handsontable.
- Global search: AG Grid and MUI X split words (all must match, any order); none has quoted phrases or `!`;
  DataTables' smart search is the richest and is kept. Column text filters default to a case-insensitive "contains".
- Caching: TanStack memoises its sorted and filtered models on their inputs, as PRD-B21's cache does.
- DataTables 3.1.6 (2026-11-24) changed neither its ordering nor its search tokens. No new headless row model was
  published between the two checks.

## Decision

Build the local data source ourselves, as a pure query module and a thin Svelte wrapper, and port DataTables 3.1.5's
smart-search builder and its filter-text step with their MIT notice (in the ported file and in NOTICE).

- Every candidate needs our collator, typed columns and search on top, which are most of the code; PRD-S5 rules out
  each as a dependency, and every vendored slice is large or bound to its own rune state.
- The rank-array engine was faster in every measured operation, and only it keeps PRD-P4's memory design.
- A migrating adopter gets DataTables' own search behaviour, quirks included.
- Exit cost: none for the engine (ours); the port becomes ours once ported.
- The template's maintenance, advisory and per-statement fit lines were not filled per candidate: every library
  candidate fails PRD-S5 before them, and the statements are written branch by branch (`spec/local.md`).

- Search without a text cache (PRD-P4 keeps no search text between queries), MEASURED 2026-12-04 in Node 26.13.1 on
  an Apple M4 Max, five columns of synthetic rows, median of six warm runs: the global search `beta "gamma 1" !zeta`
  takes 7.8 ms at 10,000 rows and 70 ms at 100,000; a text filter on one column 2.1 ms and 20 ms; a categorical
  filter 1.6 ms and 16 ms. The browser budget is PRD-P4's test in milestone 10.

**Reopens when:** a requirement needs fuzzy search, grouping or faceting, or the first-sort budget (PRD-P4,
milestone 10) cannot be met with the rank arrays.
