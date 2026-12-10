## What changed for adopters

- A "Skip past table" link: every table now has a link as its first Tab stop, before the `heading` snippet's controls. It is hidden until it has focus; focused, it shows over the table's first corner, at least 24 by 24 CSS px. A press moves focus to an empty element at the end of the table that only script can focus, so the next Tab reaches the first control after the table (your `Pagination` placed after it included); it does not navigate, so the page's URL and history stay as they were. With selection a 1000-row page has over a thousand Tab stops; the link passes them in one step (WCAG 2.4.1). Its words come from the new `messages` key `skipTable` ("Skip past table").
- Move a column to the start or the end in one press: each movable column's entry in the column chooser now holds "Move to start" and "Move to end". They wait behind a new button, "More actions", which follows "Move earlier" and "Move later" in the entry and opens a line under it with the two, then "Narrower" and "Wider" while the columns are resizable; one entry's line is open at a time. One press puts the column first or last among the columns that can move (sticky columns and the box column stay in front), calls `oncolumnstate` once and is announced as a step is ("Name moved to position 1 of 3"); at the end a column already holds, the button is `aria-disabled`. Their words are the new `messages` keys `moveToStart`, `moveToEnd` and `columnMore` ("More actions").
- A sortable column's sort button now sits at the edge its `align` names, its sort mark with it: the mark is inside the sort button, and a column's grip stays at the header cell's start edge for every `align`, as its width separator stays at the end.
- The live row count answers each search, filter and sort: after one, the count is spoken once, 400 ms after the last change of the query or the end of a load, also when the number stays the same (with the local data source, a search that still fills the page is answered with "10 rows displayed", though the count did not change). Quick steps in a row, such as typing or a sort pressed twice, are spoken once, 400 ms after the last. A table that sets `busy` while it loads, or `status` to `loading`, speaks the count 400 ms after the answer is shown. On a page load and in the server render the count is there at once and nothing is spoken.
- The live count says where the rows shown stand: a new `DataTable` prop, `pageInfo`, takes the four numbers the pager is given (`offset`, `limit`, `total` and `unfilteredTotal`, type `DataTablePageInfo`), and a table given it speaks the pager's own line in place of the row count ("Showing 11 to 20 of 57 rows", with "(filtered from 100 total rows)" where the pager's line has it). A change of the page or the page size is answered as a search, a filter or a sort is, 400 ms later. The pager's own props object may be passed, as other keys are not read. A `pageInfo` that is not of its type is invalid input (the fault `pageInfoInvalid`, "The page position is not valid.").
- A fix: a hidden live region no longer widens the page by 1 px in Chromium and WebKit. The table's visually hidden elements (the live row count, the caption and the hidden skip link) now sit at the start of their containing block instead of at the end of the line above the table, where a table as wide as the viewport made the page scroll sideways by one pixel, also at 320 px.

## Upgrade impact

Not breaking for the API; the header's markup changes once (below). Every table has one more Tab stop, first: a test of yours that counts Tab presses from before the table, or expects the first stop inside it to be your `heading` or `actions` control, counts one more. The table's root element is now `position: relative`, so an absolutely positioned element of yours inside a snippet is placed against the root instead of a further ancestor.

A stylesheet of yours that reaches the sort mark as the sort button's sibling (`.sdt-sort + .sdt-order`) no longer matches it: the mark is now the sort button's child (`.sdt-sort > .sdt-order`).

The column chooser's entries change: a movable entry has four Tab stops (its box, "Move earlier", "Move later" and "More actions") with its line closed, with or without resizable columns, where 0.12.0 had three, or five with resizable columns; a sticky column's entry with resizable columns has two (its box and "More actions") where it had three. "Narrower" and "Wider" are reached only after a press on "More actions", which opens the line with its buttons. A test of yours that counts the chooser's stops, or presses a width button without opening its entry's line first, needs the new layout.

The live row count waits 400 ms after a change of `sort`, `filters` or `search`, the end of a load, or a new count: a test of yours that reads it right after such a change now finds it empty and needs to wait (with fake timers, advance 400 ms). A table that loads without setting `busy` may have its old count spoken; set `busy` while an answer is on its way.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48519153657, a run of the pull request that adds the skip link (on 416809ff), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.45, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
