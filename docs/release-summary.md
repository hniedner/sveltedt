## What changed for adopters

- Filters come back whole, as the sort and the column state do: `DataTable` takes one `onfilters` in place of `onfilter`, `onclearfilter` and `onclearfilters`. A typed or pasted text, a toggled option, a badge press and "Clear column filters" each call it once with the whole next `filters` record: a new object with the other columns' entries as given and the changed column's next state. A column whose next state applies nothing (a blank text, nothing selected, a pressed badge) has no key in the record at all, never an empty or `undefined` entry; "Clear column filters" gives `{}`. The `filters` object you passed is not changed, and a column id such as `__proto__` or `constructor` stays an own key.
- The record is built on the `filters` the table holds at the change: set `filters` to it at once, before any saving that takes time, as for `onsort` and `oncolumnstate`, or a second change made before `filters` answers builds on the record without the first; the presses in one categorical filter's open dialog are the exception, each building on the one before.
- A column with a filter and no `onfilters` shows the invalid-input alert and logs `filterHandlerMissing`, whose development text now names the prop: "A filter has no onfilters handler."
- The connection helper's and the local data source's `table` sets, and the `DataTableQueryProps` type, carry `onfilters` in place of the three. The connection helper refuses a record that names a column its map does not serve, as before for one filter.
- Rows can be selected. Pass `selection` (`isSelected({ row })` and `name({ row })`) with `onselectrow` and `onselectpage`, and the table shows a first column of boxes: one per row, named by `name`, and a header box, "Select all rows on this page" (the new `selectPage` message), that is checked while every row on the page is selected, mixed while some are, and unavailable with none. A press on a row's box calls `onselectrow({ rowId, selected })` with the opposite of what `isSelected` says, adding `range: true` while Shift is held; a press on the header box calls `onselectpage(false)` while every row on the page is selected and `onselectpage(true)` otherwise. Your application keeps the selected set, across pages, and the anchor of a range. An invalid `selection` shows the invalid-input alert and logs `selectionInvalid`. The types `DataTableSelection` and `DataTableSelectRowEvent` are exported.

## Upgrade impact

This release is breaking for a page that passes the filter callbacks itself: `onfilter`, `onclearfilter` and `onclearfilters` are removed.
Replace the three with one handler that takes the record, for example `onfilters={(next) => (filters = next)}` in place of `onfilter={({ id, state }) => (filters = { ...filters, [id]: state })}`, an `onclearfilter` that dropped the column's entry, and `onclearfilters={() => (filters = {})}`.
A page that spreads a helper's `table` set onto the table (`{...source.table}` or `{...connection.table}`) changes nothing. A page that calls a helper's `table.onfilter`, `table.onclearfilter` or `table.onclearfilters` directly calls `table.onfilters` with the whole next record.
An application that compared an emptied filter against `{ kind: 'text', text: '' }` or `{ kind: 'categorical', selected: [] }` now receives no entry for that column.

## Security

None.
