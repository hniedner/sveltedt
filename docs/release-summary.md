## What changed for adopters

- A sticky header: with `stickyHeader`, the header row sticks `stickyTop` CSS px below the top of the viewport (the
  height of your fixed app bar) while the page scrolls the rows under it, and the rows never show through it. It
  sticks only while `stickyTop` plus its height is at most 30 % of the viewport's height, so on a small or zoomed
  screen it scrolls with the table. With it, the table's region scrolls nothing itself: a wide table scrolls the page
  sideways, toolbar and status line included. Keep every ancestor's `overflow` at `visible` or `clip`, or the header
  cannot stick. A `stickyTop` that is not a finite number of 0 or more shows the invalid-input alert, with the code
  `stickyTopInvalid`.
- The table's borders are drawn as separate borders with no spacing instead of collapsed ones; every border is one
  cell's side, so they look the same, and a stuck header keeps its rule.

## Upgrade impact

Not breaking. Without `stickyHeader` the table behaves as before. A stylesheet of yours that relied on
`border-collapse: collapse` on the table, for example a border on a row, now needs the cells to carry it, or its own
`border-collapse` rule.

## Security

None.
