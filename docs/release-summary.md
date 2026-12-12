## What changed for adopters

- The drop line of a column drag runs the table's full height: while a column's grip is dragged, the place a release would put it is one line at the landing edge from the header row through the body and footer rows, where it was a short line on one edge of the target's header cell. It sits at the same edge as before (the target's inline-end edge when the column moves later, its inline-start edge when it moves earlier), in the same colour (`--sdt-control-border`) and width, so forced colours keep it. It stays inside the table and stops at the sticky columns' end, and a scroll of the region under a still pointer moves it with the cells. The dashed frame on the dragged column's header cell is as before.
- Focus and the page's position stay put after the filter controls: a press on "Clear column filters" hands focus to the table, where it used to fall to the page body and send a keyboard user back to the top of the page, and a press on a filter badge, a hidden column's badge included, moves focus to the column's filter button or to the table's region without scrolling the window.

## Upgrade impact

The API is not breaking. The landing line is no longer drawn on the target's header cell: its classes `sdt-drop-start` and `sdt-drop-end` stay as the drag's internal marks, but draw nothing, and the line is a new `div.sdt-drop-line` inside the table's region, shown only during a drag. Both are internal, not public classes: a stylesheet of yours that restyled the header cell's edge line no longer reaches it. The line now crosses the row surfaces, so a theme's `--sdt-control-border` should hold 3:1 against its selected-row surface.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48925422076, a run of the release's pull request (on 76f9eef1), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48925422076; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48925422076; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
