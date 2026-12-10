## What changed for adopters

- A 24 px target for every selection box: each row's box and the header box now sit in a `label` with the class
  `sdt-box`, a band across the selection cell's width and at least 24 px tall, so a press anywhere on it is the box's
  press, as WCAG 2.5.8 asks. The label draws nothing and the box keeps its size. On a line of 24 px or more the box
  keeps its place and no row grows; on a shorter line the box sits (24 - line) / 2 px higher. In a table without
  resizable columns, the box and details columns are now only as wide as their content (44 and 54 px on the test
  site's selection page, where Chromium drew them 111 and 181 px wide before), and the data columns get the space:
  Name, Code and Date there are about 20 % wider. In Firefox, Shift-click the box itself for a range: Firefox does
  not forward a Shift-click on the area around it.

## Upgrade impact

Not breaking. The row boxes are now inside `td > label.sdt-box` and the header box inside `th > label.sdt-box`,
instead of directly in their cell: a selector of yours that expects the checkbox as the cell's child (for example
`td > input[type="checkbox"]` or `th > input[type="checkbox"]`) needs `.sdt-box > input` instead. Without resizable
columns, the box and details columns no longer take a share of the free width; a layout of yours that relied on their
width sets it with a rule such as `td.sdt-control, th.sdt-control { inline-size: 4rem }`.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48456413087, the last run on main whose three `nvda` jobs passed.

- NVDA with Firefox: run, NVDA 2026.3, Firefox 159.0, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
