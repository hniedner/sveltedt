## What changed for adopters

Hidden columns, the first part of the column features.

- On `DataTable`, `columnState` `{ hidden }` hides the columns whose ids it lists. The application holds the column state, a preference it stores, and the table shows the state it is given. `null` or no `columnState` shows every column; an id that names no column hides nothing, so a stored state outlives a release that removed a column.
- Hiding is a view change: the order and the filters stay, and nothing is emitted. A hidden sorted column keeps its place in the order and counts in the ranks of the shown ones; a Shift press keeps it in place, and a press without Shift starts a new order as before.
- While a column of the order is hidden, the table states the whole order in words before the table, "Sort: Code (hidden column) ascending, then Name descending" (the new word `sortSummary`), and while the lead column is hidden no header carries `aria-sort`.
- A filter on a hidden column still applies: its badge comes after the others, marked "Code (hidden column)" (the new word `hiddenColumn`), and "Clear column filters" stays. Pressing that badge moves focus to the table's scrolling region, since the column has no filter button to return to.
- A column state the table cannot show (not an object, `hidden` not a list or naming every column, `order` not a list, `widths` not an object) shows the invalid-input alert and logs `columnStateInvalid`; "Reset table" stays there.

## Upgrade impact

Not breaking. Nothing changes for code written for 0.3.0.

## Security

None.
