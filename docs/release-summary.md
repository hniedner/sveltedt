## What changed for adopters

- A 24 px target for every selection box: each row's box and the header box now sit in a `label` with the class
  `sdt-box`, a band across the selection cell's width and at least 24 px tall, so a press anywhere on it is the box's
  press, as WCAG 2.5.8 asks. The label draws nothing and the box keeps its size. On a line of 24 px or more the box
  keeps its place and no row grows; on a shorter line the box sits (24 - line) / 2 px higher. In a table without
  resizable columns the box column is wider by about a third of its old width (110 to 143 px in Chromium on the test
  site's selection page), and the data columns are that much narrower. In Firefox, Shift-click the box itself for a range: Firefox
  does not forward a Shift-click on the area around it.

## Upgrade impact

Not breaking. The row boxes are now inside `td > label.sdt-box` and the header box inside `th > label.sdt-box`,
instead of directly in their cell: a selector of yours that expects the checkbox as the cell's child (for example
`td > input[type="checkbox"]` or `th > input[type="checkbox"]`) needs `.sdt-box > input` instead.

## Security

None.

## Screen readers

Filled from the Windows run of the pull request that brings this release into main.
