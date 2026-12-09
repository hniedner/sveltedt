## What changed for adopters

- A compact density: `DataTable` takes a new prop, `density`, typed by the new export `DataTableDensity`: `'normal'`,
  the default, or `'compact'`, which lowers the padding of the header, body and footer cells to the compact padding
  tokens (4 px by default, DataTables' compact padding) and changes nothing else. Any other value shows the
  invalid-input alert with the new fault `densityInvalid`, "The density is not valid".
- Eleven size tokens: the header and body cells' font sizes, the cells' padding and their compact padding, the body
  rows' minimum height, one corner radius for the region, the buttons and the fields, the sort mark's size, the header
  cells' vertical alignment and the fields' inline padding. Each falls back to the stylesheet's own size; the
  [token table](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md#tokens) lists them with their
  fallbacks, and the example token set gives each a value.

## Upgrade impact

Not breaking. With no token set, the package's own defaults move in three places (measured in Chromium against the
0.9.0 stylesheet); everything else is as before:

- A field's inline padding (the search box, the filter fields, the page-size select) is now 0.625rem instead of
  0.625em: the same 10 px when the table's font size is the root's 16 px; under a 14 px font it is 10 px, where it was
  8.75 px.
- The sort mark is 0.5rem wide and 5/8 of that tall instead of a fixed 8 by 5 px: the same at a 16 px root font size;
  at a 20 px root it is 10 by 6 px.
- A header cell's vertical alignment is now set to `middle` by the stylesheet instead of inherited from its row: the
  same unless your application sets `vertical-align` on the header row, which no longer reaches the header cells; set
  `--sdt-header-align` instead.

## Security

None.
