## What changed for adopters

Hidden columns, the column order and the column chooser, the first parts of the column features.

- On `DataTable`, `columnState` `{ hidden }` hides the columns whose ids it lists. The application holds the column state, a preference it stores, and the table shows the state it is given. `null` or no `columnState` shows every column; an id that names no column hides nothing, and a `hidden` that names every column hides none, so a stored state outlives a release that removed a column. Hiding is a view preference, not access control: leave a column a user must not see out of `columns`.
- With `oncolumnstate` given, the button "Columns" (the new word `columns`) follows "Reset table" and opens the column chooser, a dialog of one checkbox per column, checked while the column is shown. A press calls `oncolumnstate` with the whole next column state (the other keys and unknown ids passed on as given) and changes nothing on screen until `columnState` does; the last shown column cannot be hidden. The chooser opens, closes and handles Escape and Enter as a filter dialog does, and the button goes with the invalid-input alert.
- `columnState.order` lists column ids in the order to show; columns it does not name follow in their given order, and an id that names no column or a repeat changes nothing. Each chooser entry holds "Move earlier" and "Move later" (the new words `moveEarlier` and `moveLater`, named with the column's label): a press calls `oncolumnstate` with `order` listing every column once in the new order, and `hidden` and the other keys as given. "Move earlier" of the first entry and "Move later" of the last are disabled and keep focus; after a move focus stays on the pressed button, and once `columnState` shows the move the status region says "Name moved to position 2 of 3" (the new word `columnMoved`). The filter badges follow the order shown.
- With `oncolumnstate` given, each header cell also holds a grip, a 24 by 24 px pointer target that takes mouse, pen and touch drags: a drag released over another column's header cell or one of its cells calls `oncolumnstate` once, on the release, with the dragged column in that column's place, and is announced as a move once `columnState` shows it. A release anywhere else, Escape during the drag (which then does not reach the application's own `keydown` listeners on the document or around the table, unless they listen in the capture phase) or a cancelled pointer calls nothing, and a press anywhere else on the header still sorts. The grip is no Tab stop and is hidden from screen readers: the chooser's buttons are the keyboard way. During a drag the dragged column's header is framed and a line marks the edge where a release would place it, both drawn so forced colours keep them.
- Hiding is a view change: the order and the filters stay, and nothing is emitted. A hidden sorted column keeps its place in the order and counts in the ranks of the shown ones; a Shift press keeps it in place, and a press without Shift starts a new order as before.
- While a column of the order is hidden, the table states the whole order in words before the table, "Sort: Code (hidden column) ascending, then Name descending" (the new word `sortSummary`), and while the lead column is hidden no header carries `aria-sort`.
- A filter on a hidden column still applies: its badge comes after the others, marked "Code (hidden column)" (the new word `hiddenColumn`), and "Clear column filters" stays. Pressing that badge moves focus to the table's scrolling region, since the column has no filter button to return to.
- A column state the table cannot show (not an object, `hidden` not a list, `order` not a list, `widths` not an object) shows the invalid-input alert and logs `columnStateInvalid`; "Reset table" stays there.

## Upgrade impact

Not breaking. Nothing changes for code written for 0.3.0.

## Security

None.
