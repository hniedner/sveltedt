## What changed for adopters

- A 24 px target for every selection box: each row's box and the header box now sit in a `label` with the class
  `sdt-box`, a band across the selection cell's width and at least 24 px tall, so a press anywhere on it is the box's
  press, as WCAG 2.5.8 asks. The label draws nothing and the box keeps its size. On a line of 24 px or more the box
  keeps its place and no row grows; on a shorter line the box sits (24 - line) / 2 px higher. In a table without
  resizable columns the box column is wider by about 30 % (110 to 143 px in Chromium on the test site's selection
  page), and the data columns are that much narrower. In Firefox, Shift-click the box itself for a range: Firefox
  does not forward a Shift-click on the area around it.
- Sorted columns painted by rank, and selected rows painted: with the new prop `orderColumn` the body cells of each
  sorted column show `--sdt-sorted-1` (the lead), `--sdt-sorted-2` (the second) or `--sdt-sorted-3` (the third and
  later); the header cells are not painted. A selected row now shows `--sdt-selected`, with its text in
  `--sdt-selected-text`, with or without `orderColumn`. Each body cell shows one opaque surface, the first that
  applies of the selected surface, the hover surface, the sorted column, the stripe and the surface, so a sorted
  column shows no stripe and the row under the pointer no sorted column. With no token the ranks are `CanvasText`
  mixed into `Canvas` at 7 %, 6.5 % and 6 %, between the stripe (4 %) and the hover surface (8 %), and the selected
  surface at 10 %, light enough that the browser's checked box keeps 3:1 against it.

## Upgrade impact

Not breaking. The row boxes are now inside `td > label.sdt-box` and the header box inside `th > label.sdt-box`,
instead of directly in their cell: a selector of yours that expects the checkbox as the cell's child (for example
`td > input[type="checkbox"]` or `th > input[type="checkbox"]`) needs `.sdt-box > input` instead.

A default look change: selected rows now show the selected surface, where before they showed the row's own. An
application's row class with a background still wins over it, and a cell of a sorted column keeps its rank's surface
over an application's row colour; set the five new tokens with the example set's others (`docs/styling.md`).

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48456413087, the last run on main whose three `nvda` jobs passed.

- NVDA with Firefox: run, NVDA 2026.3, Firefox 159.0, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
