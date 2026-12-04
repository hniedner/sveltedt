## What changed for adopters

A column can now carry its own classes and alignment, and rows and cells their own classes from your data:

- `class` adds classes, as given, to the column's header cell and to each of its body cells; `headerClass` adds
  classes to the header cell only, after `class`.
- `align` (`"start"`, the default, `"center"` or `"end"`) sets the inline alignment of the column's header and body
  cells; `"start"` and `"end"` follow the text direction. A column's filter dialog keeps its own alignment.
- A `class` or `headerClass` that is not a string, or an `align` that is not one of the three values, shows the
  table's invalid-input alert and logs `classInvalid` or `alignInvalid`. "Reset table" stays in that alert state, as
  it does for a sort or filter fault, while `onreset` is given and a column is sortable or has a filter.
- `rowClass({ row })` adds classes to a body row's `tr`, and `cellClass({ row, column })` to a body cell's `td`,
  after the column's `class`. Each returns a string, or `undefined` or `null` for none, and the table calls it again
  when a row is a new object or reactive state it reads changes. A hook that is not a function, returns anything else
  or throws shows the same alert and logs `classInvalid`; "Reset table" stays there too.

## Upgrade impact

Not breaking. The three column properties and the two table properties are new and optional; a table that does not set them renders as before.

## Security

None.
