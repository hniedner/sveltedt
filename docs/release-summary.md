## What changed for adopters

- A "Skip past table" link: every table now has a link as its first Tab stop, before the `heading` snippet's controls. It is hidden until it has focus; focused, it shows over the table's first corner, at least 24 by 24 CSS px. A press moves focus to an empty element at the end of the table that only script can focus, so the next Tab reaches the first control after the table (your `Pagination` placed after it included); it does not navigate, so the page's URL and history stay as they were. With selection a 1000-row page has over a thousand Tab stops; the link passes them in one step (WCAG 2.4.1). Its words come from the new `messages` key `skipTable` ("Skip past table").
- Move a column to the start or the end in one press: each movable column's entry in the column chooser now holds "Move to start" and "Move to end" beside "Move earlier" and "Move later", on a line of their own under the column's box, two buttons to a line. One press puts the column first or last among the columns that can move (sticky columns and the box column stay in front), calls `oncolumnstate` once and is announced as a step is ("Name moved to position 1 of 3"); at the end a column already holds, the button is `aria-disabled`. Their words are the new `messages` keys `moveToStart` and `moveToEnd`.
- A sortable column's sort button now sits at the edge its `align` names, its sort mark with it: the mark is inside the sort button, so a press on the mark sorts as a press on the label does, and a column's grip stays at the header cell's start edge for every `align`, as its width separator stays at the end.
- A fix: a hidden live region no longer widens the page by 1 px in Chromium and WebKit. The table's visually hidden elements (the live row count, the caption and the hidden skip link) now sit at the start of their containing block instead of at the end of the line above the table, where a table as wide as the viewport made the page scroll sideways by one pixel, also at 320 px.

## Upgrade impact

Not breaking. Every table has one more Tab stop, first: a test of yours that counts Tab presses from before the table, or expects the first stop inside it to be your `heading` or `actions` control, counts one more. The table's root element is now `position: relative`, so an absolutely positioned element of yours inside a snippet is placed against the root instead of a further ancestor.

A stylesheet of yours that reaches the sort mark as the sort button's sibling (`.sdt-sort + .sdt-order`) no longer matches it: the mark is now the sort button's child (`.sdt-sort > .sdt-order`).

The column chooser grows: each movable entry has two more Tab stops (seven with resizable columns) and three lines where it had one (four where it had two with resizable columns). A test of yours that counts the chooser's stops, or finds a move button inside the entry's first line, needs the new layout.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48519153657, a run of the pull request that adds the skip link (on 416809ff), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.45, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
