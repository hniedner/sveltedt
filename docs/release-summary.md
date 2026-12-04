## What changed for adopters

A column can now carry its own classes and alignment:

- `class` adds classes, as given, to the column's header cell and to each of its body cells; `headerClass` adds
  classes to the header cell only, after `class`.
- `align` (`"start"`, the default, `"center"` or `"end"`) sets the inline alignment of the column's header and body
  cells; `"start"` and `"end"` follow the text direction. A column's filter dialog keeps its own alignment.
- A `class` or `headerClass` that is not a string, or an `align` that is not one of the three values, shows the
  table's "cannot be shown" alert and logs `classInvalid` or `alignInvalid`; "Reset table" stays available there.

## Upgrade impact

Not breaking. The three column properties are new and optional; a table that does not set them renders as before.

## Security

None.
