## What changed for adopters

- Column footers: a column may give a `footer`, text (shown as text, never as HTML) or a snippet that receives `{ column }`. While a shown column has a footer that is not empty, the table ends with one footer row, a `tfoot` of `td` cells, each footer under its column: it is hidden, moved and resized with its column, and it shows in every status. The table computes nothing for it; totals stay the application's, as in DataTables' `footerCallback`.
- A footer cell is bold, with the body cells' padding, and has no public class: style the row as `.sdt-table > tfoot` and its cells as `.sdt-table > tfoot td`. A column's `class` and `align` now reach its footer cell as they reach its body cells; `headerClass` and `cellClass` do not.
- A grip drag may be released over a footer cell, as over the column's other cells.
- A `footer` that is neither text, a snippet nor null shows the invalid-input alert, with the console line `footerInvalid`; "Reset table" stays beside it.
- Limit: a snippet footer that renders nothing still makes the footer row show.

## Upgrade impact

No change for a table that gives no `footer`. A stylesheet rule for a column's `class` now also styles that column's footer cell, so a rule written for body cells may need `tbody` in its selector.

## Security

None.
