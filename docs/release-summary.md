## What changed for adopters

- A "Skip past table" link: every table now has a link as its first Tab stop, before the `heading` snippet's controls. It is hidden until it has focus; focused, it shows over the table's first corner, at least 24 by 24 CSS px. A press moves focus to an empty element at the end of the table that only script can focus, so the next Tab reaches the first control after the table (your `Pagination` placed after it included); it does not navigate, so the page's URL and history stay as they were. With selection a 1000-row page has over a thousand Tab stops; the link passes them in one step (WCAG 2.4.1). Its words come from the new `messages` key `skipTable` ("Skip past table").
- Move a column to the start or the end in one press: each movable column's entry in the column chooser now holds "Move to start" and "Move to end". They wait behind a new button, "More actions", which follows "Move earlier" and "Move later" in the entry and opens a line under it with the two, then "Narrower" and "Wider" while the columns are resizable; one entry's line is open at a time. One press puts the column first or last among the columns that can move (sticky columns and the box column stay in front), calls `oncolumnstate` once and is announced as a step is ("Name moved to position 1 of 3"); at the end a column already holds, the button is `aria-disabled`. Their words are the new `messages` keys `moveToStart`, `moveToEnd` and `columnMore` ("More actions").
- The column chooser is more compact: each entry's box, label and its "Move earlier", "Move later" and "More actions" sit on one line, and every button of an entry shows a glyph, 24 by 24 CSS px, instead of its words. The words stay its accessible name and show as its tooltip (`title`) under a pointer that hovers. The glyphs are muted until the pointer is over the button or it has focus, at a contrast of at least 3:1, and the button shows a border only then (and on "More actions" while its line is open); a button that cannot act shows its glyph greyed at half opacity, its focus outline whole. On a touch screen no tooltip shows. Under forced colours the glyphs take the theme's button text colour, greyed (`GrayText`) on a button that cannot act, and every button shows its border there.
- A sortable column's sort button now sits at the edge its `align` names, its sort mark with it: the mark is inside the sort button, and a column's grip stays at the header cell's start edge for every `align`, as its width separator stays at the end.
- A fix: a hidden live region no longer widens the page by 1 px in Chromium and WebKit. The table's visually hidden elements (the live row count, the caption and the hidden skip link) now sit at the start of their containing block instead of at the end of the line above the table, where a table as wide as the viewport made the page scroll sideways by one pixel, also at 320 px.

## Upgrade impact

Not breaking for the API; the header's markup changes once (below). Every table has one more Tab stop, first: a test of yours that counts Tab presses from before the table, or expects the first stop inside it to be your `heading` or `actions` control, counts one more. The table's root element is now `position: relative`, so an absolutely positioned element of yours inside a snippet is placed against the root instead of a further ancestor.

A stylesheet of yours that reaches the sort mark as the sort button's sibling (`.sdt-sort + .sdt-order`) no longer matches it: the mark is now the sort button's child (`.sdt-sort > .sdt-order`).

The column chooser's entries change: a movable entry has four Tab stops (its box, "Move earlier", "Move later" and "More actions") with its line closed, with or without resizable columns, where 0.12.0 had three, or five with resizable columns; a sticky column's entry with resizable columns has two (its box and "More actions") where it had three. "Narrower" and "Wider" are reached only after a press on "More actions", which opens the line with its buttons. A test of yours that counts the chooser's stops, or presses a width button without opening its entry's line first, needs the new layout; one that finds a chooser button by its visible text finds it by its role and name instead. A stylesheet of yours that sized the chooser's buttons by their font size no longer reaches them: they are 24 by 24 CSS px.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48637083636, a run of the release's pull request (on d423241f), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48637083636; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.45, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48637083636; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
