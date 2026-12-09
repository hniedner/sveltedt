## What changed for adopters

- A sticky header: with `stickyHeader`, the header row sticks `stickyTop` CSS px below the top of the viewport (the
  height of your fixed app bar) while the page scrolls the rows under it, and the rows never show through it. It
  sticks only while `stickyTop` plus its height is at most 30 % of the viewport's height, so on a small or zoomed
  screen it scrolls with the table. With it, the table's region scrolls nothing itself: a wide table scrolls the page
  sideways, toolbar and status line included. Keep every ancestor's `overflow` at `visible` or `clip`, or the header
  cannot stick: in a development build a console warning names the nearest ancestor that breaks it. A `stickyTop`
  that is not a finite number of 0 or more shows the invalid-input alert, with the code `stickyTopInvalid`.
- Sticky columns: a column with `sticky: true` stays at the inline start while the table scrolls sideways (the page
  with `stickyHeader`, the table's region without it), at an offset the table computes from the drawn widths, also
  right-to-left and after a resize, a hidden column or a new order. Sticky columns come first, in the order `columns`
  gives them, whatever `columnState.order` says; they have no grip and no move buttons, and the order the table
  emits after a move starts with them. With a sticky column the box and details columns stick before them, and the
  header and footer rows take the body's surface, so the sticky cells are opaque over what scrolls under them.
- Focus is never hidden under the sticky parts: when a control inside the component receives keyboard focus and your
  bar, the stuck header or a sticky column covers any part of it, the table scrolls the page (or, for a sticky column
  without `stickyHeader`, its region) just far enough to uncover it, also with `scroll-behavior: smooth`. It sets no
  style on your page or on what your cells hold.
- The table's borders are drawn as separate borders with no spacing instead of collapsed ones; every border is one
  cell's side, so they look the same, and a stuck header keeps its rule.

## Upgrade impact

Not breaking. Without `stickyHeader` and without a sticky column the table behaves as before. A stylesheet of yours that relied on
`border-collapse: collapse` on the table, for example a border on a row, now needs the cells to carry it, or its own
`border-collapse` rule.

## Security

None.
