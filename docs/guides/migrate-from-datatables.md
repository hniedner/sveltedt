# Migrating from DataTables

This guide maps DataTables to SvelteDT, entry by entry. For every option, feature, event, sent server-side parameter,
returned data entry and API method of DataTables' core reference index, and every option, feature, event, button,
content type and API method of the extensions AutoFill, Buttons, ColReorder, ColumnControl, FixedColumns, FixedHeader,
KeyTable, Responsive, RowGroup, RowReorder, Scroller, SearchBuilder, SearchPanes and Select, as listed in the
[snapshot of that index](../datatables-index.md) (DataTables 3.1.6), it gives the SvelteDT equivalent or the reason
there is none, and it gives every entry of the [departures from DataTables](../departures.md) with its reason. An
extension's entries are under its own headings, such as Select: options.

SvelteDT has no imperative API: there is no table object to call, and no events to listen to. What a DataTables call,
option or event does is done by a prop, a callback or a snippet, or is a departure with its reason; nothing here is
answered by a method to add later.

The guide is written in parts. The tables below hold the entries answered so far; every other entry is under
[Not answered yet](#not-answered-yet), sorted as `equivalent` (SvelteDT has it, and its line is still to write),
`departure` (an entry of the departure list answers it) or `open` (its prop, callback, snippet or departure is still to
decide or build; not the status "open" of the departure list). Those lists hold names only. A docs test fails when an
entry of the snapshot or of the departure list is in neither place or in both, or when a name is no such entry.
StateRestore, CardView and Editor have no source under the MIT licence for their current names, so the snapshot holds
none of their entries, and the guide answers each of them once, by its name, under
[StateRestore, CardView and Editor](#staterestore-cardview-and-editor). Four parameters that DataTables 3.1.6 sends
without listing them in its manual (`search[fixed]`, `search[groups]`, `search[groupsFixed]`,
`columns[i][search][fixed]`) are not covered.

## Options

| DataTables                                                                                                                                                                                 | SvelteDT                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ajax`, `ajax.data`, `ajax.dataSrc`                                                                                                                                                        | DEP-02: the connection helper sends each request through your `send`, which adds its own data, fetches and resolves with the answer body, reshaped if your server answers in another shape.                                                                                                                                                                                                                   |
| `ajax.submitAs`                                                                                                                                                                            | The connection helper's `form`: the bracketed form by default, as DataTables' `"http"`, or `"json"`, where `send` gets the plain object, stringifies it and sets its own `Content-Type`; `"dotted"` is a third form.                                                                                                                                                                                          |
| `autoWidth`, `columns.contentPadding`, `columns.widthCalc`                                                                                                                                 | DEP-40: the browser's table layout sizes the columns; `columnState.widths` sets them while `oncolumnstate` is given.                                                                                                                                                                                                                                                                                          |
| `caption`                                                                                                                                                                                  | DEP-42: the table's `caption` names it and is hidden visually; a visible title is your `heading` snippet.                                                                                                                                                                                                                                                                                                     |
| `columnDefs`, `columnDefs.target`, `columnDefs.targets`                                                                                                                                    | DEP-74: each column is one entry of the typed `columns` array; settings that several columns share come from a spread or a map in your code.                                                                                                                                                                                                                                                                  |
| `columns`                                                                                                                                                                                  | The table's `columns`, one typed entry per column: its `id`, `label`, and `value` or `cell`. The connection helper and the local data source take a column map of their own, also `columns`, for the data.                                                                                                                                                                                                    |
| `columns.ariaTitle`                                                                                                                                                                        | DEP-75: a column's accessible name is its header's visible `label`; a name that does not contain the visible label would fail WCAG 2.5.3 Label in Name.                                                                                                                                                                                                                                                       |
| `columns.cellType`                                                                                                                                                                         | A column's `rowHeader: true`: its body cells render as `th scope="row"`, with a body cell's classes and look; DataTables' `"th"` value. Any other value keeps `td`.                                                                                                                                                                                                                                           |
| `columns.className`                                                                                                                                                                        | A column's `class`, for its header, body and footer cells (DEP-37); `headerClass` for the header cell only, and the table's `cellClass` for a body cell by its row.                                                                                                                                                                                                                                           |
| `columns.createdCell`, `createdRow`, `headerCallback`, `rowCallback`                                                                                                                       | DEP-36: no access to the element; `rowClass` and `cellClass` give a row's and a cell's classes, and a column's `cell` snippet renders the cell.                                                                                                                                                                                                                                                               |
| `columns.data`                                                                                                                                                                             | A column's `value({ row })`, the cell's text, or its `cell` snippet. With the connection helper, the column map entry's `data` is sent as `columns[i][data]`; with the local data source, the column map entry's `value` gives the value to sort, filter and search by, by default the row's property of the column's id.                                                                                     |
| `columns.defaultContent`                                                                                                                                                                   | Return it from the column's `value` for a row without the data (`({ row }) => row.email ?? "-"`), or show it in the `cell` snippet.                                                                                                                                                                                                                                                                           |
| `columns.footer`                                                                                                                                                                           | A column's `footer`, plain text or a snippet, shown in one footer row in `td` cells; text, never HTML; no totals (DEP-30).                                                                                                                                                                                                                                                                                    |
| `columns.name`                                                                                                                                                                             | The connection map entry's `name`, sent as `columns[i][name]` and `order[i][name]`. In the table a column is named by its `id`.                                                                                                                                                                                                                                                                               |
| `columns.orderable`                                                                                                                                                                        | A column's `sortable`: a column without it does not sort, where DataTables' default is sortable. The connection map entry's `orderable` is sent as given, `true` by default.                                                                                                                                                                                                                                  |
| `columns.orderData`                                                                                                                                                                        | With the local data source, a column map entry's `sortValue` sorts the column by another value of the row, such as a hidden field. A sort by several columns is your `onsort` adding the other columns' entries, each a sortable column of the table's `columns`, hidden or not, and the table shows them as sorted. With the connection helper the server orders the column as it chooses.                   |
| `columns.orderDataType`                                                                                                                                                                    | DEP-19: each value is compared by its own type, and nothing is read back from the page; with the local data source, a column's `sortValue` gives the value it sorts by.                                                                                                                                                                                                                                       |
| `columns.orderSequence`                                                                                                                                                                    | A column's `sortable` takes the directions a press steps through, in this order. After the last one a press takes the column out of the order, as DataTables' `''` does; a sequence that never leaves the order is not offered.                                                                                                                                                                               |
| `columns.render`                                                                                                                                                                           | A column's `value({ row })` gives the cell's text, never HTML (DEP-05), and its `cell` snippet renders the cell; each takes one argument (DEP-55). For the local data source, the column map entry's `value`, `sortValue` and `filterValue` give what `render`'s sort and filter types give.                                                                                                                  |
| `columns.search`, `searchCols`                                                                                                                                                             | The query's `filters` by column id (`createConnection`, `createLocalSource`), or the table's `filters` with `onfilters`: `{ kind: "text", text }` for a text filter, `{ kind: "categorical", selected }` for a categorical one. The column must have a `filter`: an entry for a column without one shows the invalid-input alert in place of the table. Its regular expression and smart settings are DEP-78. |
| `columns.searchable`                                                                                                                                                                       | A column map entry's `searchable: false`, as for the feature `search.columns`: the local data source leaves the column out of the global search, and the connection helper sends it as `columns[i][searchable]`.                                                                                                                                                                                              |
| `columns.title`                                                                                                                                                                            | A column's `label`: its header's visible text and accessible name, shown as text, never HTML.                                                                                                                                                                                                                                                                                                                 |
| `columns.type`                                                                                                                                                                             | The local data source's column map entry `type`: `'string'`, `'number'` or `'date'`. Without it each value sorts by its own kind, and nothing is detected from text (DEP-19). With the connection helper the server types its columns.                                                                                                                                                                        |
| `columns.visible`                                                                                                                                                                          | `columnState.hidden`, the ids of the hidden columns; with `oncolumnstate` the user changes it in the column chooser. Hiding is a view preference, not access control.                                                                                                                                                                                                                                         |
| `columns.width`                                                                                                                                                                            | `columnState.widths`, in CSS px by column id, while `oncolumnstate` is given, which also lets the user resize the columns. A width without resizing is a class in the column's `class` that sets one.                                                                                                                                                                                                         |
| `data`                                                                                                                                                                                     | The local data source's `rows`, a function that returns your list (`() => data.rows`), or the table's `rows` for a page you computed.                                                                                                                                                                                                                                                                         |
| `DataTable.ext.errMode`                                                                                                                                                                    | DEP-28 and DEP-58: invalid input shows one alert in place of the table, and a failed load the failed state, with the error passed to the data source's `onerror`; never a browser alert.                                                                                                                                                                                                                      |
| `deferRender`                                                                                                                                                                              | Always on: the table draws the rows it is given, one page, and the local data source gives it only the page's rows.                                                                                                                                                                                                                                                                                           |
| `destroy`, `retrieve`                                                                                                                                                                      | DEP-12: there is no table instance; Svelte creates the table with its component and removes it on unmount, and new props update it.                                                                                                                                                                                                                                                                           |
| `displayStart`                                                                                                                                                                             | The query's `offset`, a row index (`createConnection`, `createLocalSource`), or `Pagination`'s `offset`.                                                                                                                                                                                                                                                                                                      |
| `dom`, `layout`                                                                                                                                                                            | DEP-56: the parts come in one fixed order, your snippets are the way in, and you place `Pagination`.                                                                                                                                                                                                                                                                                                          |
| `drawCallback`, `initComplete`, `on`, `preDrawCallback`                                                                                                                                    | DEP-12: no events; nothing is called after a draw or at start. The table renders the props it is given, so code that reacts to new rows or a new state reads what it passes.                                                                                                                                                                                                                                  |
| `footerCallback`                                                                                                                                                                           | DEP-30: a column's `footer`, text or a snippet, fills the footer row; no totals.                                                                                                                                                                                                                                                                                                                              |
| `formatNumber`, `language.thousands`                                                                                                                                                       | The message functions that write a number format it: the pager's `info`, `infoFiltered`, `pageLabel`, `pageNumber` and `sizeOption`, and the table's `rowCount`, `columnMoved` and `textTooLong`. Their defaults group digits the English way; replace them, with an `Intl.NumberFormat` for your locale for example.                                                                                         |
| `info`                                                                                                                                                                                     | `Pagination` shows the information line (PRD-B26). The setting `false` is not offered: the line shows with the pager.                                                                                                                                                                                                                                                                                         |
| `infoCallback`                                                                                                                                                                             | The pager's `messages.info`, called with the first and the last row shown and the total, and `messages.infoFiltered`, called with the unfiltered total.                                                                                                                                                                                                                                                       |
| `language`, `language.aria`                                                                                                                                                                | The `messages` prop of `DataTable`, `Pagination` and `PageSize`: each replaces any of the English defaults. No translations are bundled (DEP-07).                                                                                                                                                                                                                                                             |
| `language.ajax`, `language.url`                                                                                                                                                            | DEP-07: no language files; pass the `messages` of each component.                                                                                                                                                                                                                                                                                                                                             |
| `language.aria.orderable`, `language.aria.orderableRemove`, `language.aria.orderableReverse`, `language.aria.sortAscending`, `language.aria.sortDescending`                                | `messages.sortDescription`, called with the column's direction and rank, describes each sort button, whose name is the column's `label`; `messages.sortableHint` is added to the caption while any shown column is sortable.                                                                                                                                                                                  |
| `language.aria.paginate`, `language.aria.paginate.first`, `language.aria.paginate.last`, `language.aria.paginate.next`, `language.aria.paginate.number`, `language.aria.paginate.previous` | The pager's `messages.firstPage`, `lastPage`, `nextPage`, `pageLabel` (called with the page number) and `previousPage`: the names of its buttons.                                                                                                                                                                                                                                                             |
| `language.decimal`, `typeDetect`                                                                                                                                                           | DEP-19: nothing is detected or parsed from formatted text; give a column the value itself, or a `type` or `sortValue` in the local data source's column map.                                                                                                                                                                                                                                                  |
| `language.emptyTable`                                                                                                                                                                      | `messages.empty`, default "No data." (DEP-44): the body's message while the table is ready with no rows and neither its search nor a column filter applies.                                                                                                                                                                                                                                                   |
| `language.entries`                                                                                                                                                                         | DEP-44: the default words say "rows"; each message that names them is a prop.                                                                                                                                                                                                                                                                                                                                 |
| `language.info`, `language.infoEmpty`, `language.infoPostFix`                                                                                                                              | The pager's `messages.info`, called with the first and the last row shown, both 0 on an empty page, and the total; default "Showing 1 to 10 of 57 rows" (DEP-44). A postfix is part of the text your function returns.                                                                                                                                                                                        |
| `language.infoFiltered`                                                                                                                                                                    | The pager's `messages.infoFiltered`, called with the unfiltered total and added to the line while it differs from the total; default "(filtered from 1,000 total rows)".                                                                                                                                                                                                                                      |
| `language.lengthLabels`                                                                                                                                                                    | The pager's `messages.sizeOption`, called with each size; there is no "All" size (DEP-13).                                                                                                                                                                                                                                                                                                                    |
| `language.lengthMenu`                                                                                                                                                                      | The pager's `messages.sizeLabel`, the page-size select's label, default "rows per page" (DEP-44).                                                                                                                                                                                                                                                                                                             |
| `language.loadingRecords`                                                                                                                                                                  | `messages.loading`, default "Loading data…": the status message while the rows load.                                                                                                                                                                                                                                                                                                                          |
| `language.paginate`, `language.paginate.first`, `language.paginate.last`, `language.paginate.next`, `language.paginate.previous`                                                           | The step buttons show DataTables' default marks, «, ‹, › and », hidden from assistive technology; the marks are not replaced, and the buttons' names are the pager's `firstPage`, `previousPage`, `nextPage` and `lastPage`.                                                                                                                                                                                  |
| `language.processing`                                                                                                                                                                      | `messages.stillLoading`, default "Still loading", added once the progress indicator has shown for 5 seconds; the indicator itself has no text.                                                                                                                                                                                                                                                                |
| `language.search`                                                                                                                                                                          | `messages.searchLabel`, default "Search": the search field's visible label and name.                                                                                                                                                                                                                                                                                                                          |
| `language.searchPlaceholder`                                                                                                                                                               | `messages.searchPlaceholder`: the search box's placeholder text, none by default. The label "Search" (`messages.searchLabel`) stays the box's name.                                                                                                                                                                                                                                                           |
| `language.zeroRecords`                                                                                                                                                                     | `messages.noMatch`, default "No matching rows.": the body's message while the table is ready with no rows and its search or a column filter applies. Rows that the application's own criteria emptied show `messages.empty` ("No data."), which the application sets for that case itself.                                                                                                                    |
| `lengthChange`                                                                                                                                                                             | `Pagination`'s `sizes`: absent or empty, no page-size select. `PageSize` is the select on its own.                                                                                                                                                                                                                                                                                                            |
| `lengthMenu`                                                                                                                                                                               | The `sizes` of `Pagination` or `PageSize`; no "All" size, and pages of up to 1000 rows (DEP-13).                                                                                                                                                                                                                                                                                                              |
| `order`                                                                                                                                                                                    | The query's `sort` (`createConnection`, `createLocalSource`), or the table's `sort` with `onsort`: a list of `{ id, direction }`, the lead first; none by default.                                                                                                                                                                                                                                            |
| `orderCellsTop`, `titleRow`                                                                                                                                                                | DEP-79: one header row in 1.0; no column groups (multi-row headers).                                                                                                                                                                                                                                                                                                                                          |
| `orderDescReverse`                                                                                                                                                                         | Matched with DataTables' default, `true`: in the local data source, one column sorted descending gives the exact reverse of its ascending order, and rows tied on every sort entry keep the given order, reversed when the lead entry is descending. The setting `false` is not offered. With the connection helper, the server orders the rows.                                                              |
| `orderFixed`, `orderMulti`, `ordering.handler`                                                                                                                                             | DEP-76: the sort is your controlled state. Wrap or replace `onsort` after spreading the connection helper's or local source's props (`{...connection.table}`); a single-column sort also replaces `messages.sortDescription`, whose default names Shift+click.                                                                                                                                                |
| `ordering`                                                                                                                                                                                 | A column sorts only with its `sortable`; with none, the table does not sort.                                                                                                                                                                                                                                                                                                                                  |
| `ordering.indicators`                                                                                                                                                                      | DEP-41: every sortable column shows its mark.                                                                                                                                                                                                                                                                                                                                                                 |
| `pageLength`                                                                                                                                                                               | The query's `limit` (`createConnection`, `createLocalSource`), or `Pagination`'s `limit`.                                                                                                                                                                                                                                                                                                                     |
| `paging`                                                                                                                                                                                   | Place `Pagination`, or leave it out and give the query a `limit` that holds every row, up to 1000 (DEP-13).                                                                                                                                                                                                                                                                                                   |
| `pagingType`                                                                                                                                                                               | DEP-77: one pager; a different pager is your own, built from the same props.                                                                                                                                                                                                                                                                                                                                  |
| `processing`                                                                                                                                                                               | Always on: a progress indicator shows above the table once `status` has been `'loading'`, or `busy` true, for 1 second (DEP-60, DEP-62). The connection helper sets both.                                                                                                                                                                                                                                     |
| `renderer`                                                                                                                                                                                 | DEP-06: one shipped stylesheet with prefixed tokens, no renderer per CSS framework.                                                                                                                                                                                                                                                                                                                           |
| `rowId`                                                                                                                                                                                    | `getRowId({ row })`: the row's id for selection, details and keeping a row's elements. It is not set as the `tr`'s `id` attribute.                                                                                                                                                                                                                                                                            |
| `scrollCollapse`, `scrollY`                                                                                                                                                                | DEP-16: the page scrolls; no fixed-height scroll box.                                                                                                                                                                                                                                                                                                                                                         |
| `scrollX`                                                                                                                                                                                  | DEP-63: the region scrolls sideways on its own, a Tab stop while its content overflows.                                                                                                                                                                                                                                                                                                                       |
| `search`, `search.search`                                                                                                                                                                  | The query's `search` (`createConnection`, `createLocalSource`), or the table's `search` with `onsearch`.                                                                                                                                                                                                                                                                                                      |
| `search.caseInsensitive`, `search.regex`, `search.smart`                                                                                                                                   | DEP-78: the local data source always searches smart and case-insensitive, never by a regular expression. The connection helper sends the global search and a text filter with `regex` false, and a categorical filter's escaped values with `regex` true; the server decides its own search.                                                                                                                  |
| `search.return`                                                                                                                                                                            | `searchOnEnter`: the search field and a text filter's field apply on Enter only.                                                                                                                                                                                                                                                                                                                              |
| `searchDelay`                                                                                                                                                                              | `searchDelay`, in ms, for the search field and the text filters; default 400, and the local data source passes 0.                                                                                                                                                                                                                                                                                             |
| `searching`                                                                                                                                                                                | The search field shows while `onsearch` is given: after spreading a helper's props, pass `onsearch={undefined}` to leave it out. A column offers a filter only with its `filter`.                                                                                                                                                                                                                             |
| `serverSide`                                                                                                                                                                               | DEP-11: no mode; `createConnection` connects a server that processes the rows, and `createLocalSource` processes rows you hold.                                                                                                                                                                                                                                                                               |
| `stateDuration`, `stateLoadCallback`, `stateLoaded`, `stateLoadParams`, `stateSave`, `stateSaveCallback`, `stateSaveParams`                                                                | DEP-04: the application holds the query (`sort`, `filters`, `search`, `offset`, `limit`) and `columnState`, so it saves and restores them where it chooses.                                                                                                                                                                                                                                                   |
| `tabIndex`                                                                                                                                                                                 | DEP-63: the focus order is the document's; the table's region is a Tab stop only while its content overflows.                                                                                                                                                                                                                                                                                                 |

## Features

| DataTables                                                                                                             | SvelteDT                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `div`, `div.className`, `div.html`, `div.id`, `div.text`                                                               | DEP-56: your own markup goes into the `heading`, `actions`, `panels` or `criteria` snippet.                                                                                                                                                                 |
| `info`                                                                                                                 | The information line of `Pagination` (PRD-B26).                                                                                                                                                                                                             |
| `info.callback`, `info.text`                                                                                           | The pager's `messages.info`, as for `language.info`.                                                                                                                                                                                                        |
| `info.empty`                                                                                                           | The pager's `messages.info`, called with 0 as the first and the last row on an empty page.                                                                                                                                                                  |
| `info.postfix`                                                                                                         | Part of the text the pager's `messages.info` returns, as for `language.infoPostFix`.                                                                                                                                                                        |
| `info.search`                                                                                                          | The pager's `messages.infoFiltered`, as for `language.infoFiltered`.                                                                                                                                                                                        |
| `pageLength`, `pageLength.menu`                                                                                        | The `sizes` of `Pagination` or `PageSize`, as for `lengthMenu`.                                                                                                                                                                                             |
| `pageLength.text`                                                                                                      | The pager's `messages.sizeLabel`, as for `language.lengthMenu`.                                                                                                                                                                                             |
| `paging`                                                                                                               | `Pagination`, as for the option `paging`.                                                                                                                                                                                                                   |
| `paging.boundaryNumbers`, `paging.buttons`, `paging.firstLast`, `paging.numbers`, `paging.previousNext`, `paging.type` | DEP-77, as for `pagingType`.                                                                                                                                                                                                                                |
| `search`                                                                                                               | The search field, shown while the table's `onsearch` is given.                                                                                                                                                                                              |
| `search.columns`                                                                                                       | A column map entry's `searchable: false`: with the local data source it keeps the column out of the global search, while the column's own filter still reads it; with the connection helper it is sent as `columns[i][searchable]`, and the server decides. |
| `search.placeholder`                                                                                                   | `messages.searchPlaceholder`, as for `language.searchPlaceholder`.                                                                                                                                                                                          |
| `search.processing`                                                                                                    | The progress indicator, as for `processing`: it shows for a search's load as for any other; the local data source answers at once and never shows it.                                                                                                       |
| `search.text`                                                                                                          | `messages.searchLabel`, as for `language.search`.                                                                                                                                                                                                           |

## Events

| DataTables                                          | SvelteDT                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `childRow`                                          | `onexpand`, called with the next `expanded` list when the user opens or closes a row's details; the table shows the change once `expanded` holds it (DEP-25).                                                                                                                                                                                                                                                                                              |
| `column-sizing`                                     | `oncolumnstate`, called with the next `columnState` when the user resizes a column, its new width in `widths`. No width recalculation is reported: the browser's table layout sizes the columns, and a change of it calls nothing (DEP-40).                                                                                                                                                                                                                |
| `column-visibility`                                 | `oncolumnstate`, called with the next `columnState` when the user hides or shows a column in the column chooser, the hidden ids in `hidden`.                                                                                                                                                                                                                                                                                                               |
| `destroy`                                           | DEP-12: there is no table instance to destroy; Svelte removes the table on unmount, and your component's own teardown (`onDestroy`, or the function an `$effect` returns) removes what you added.                                                                                                                                                                                                                                                          |
| `draw`, `init`, `preDraw`, `preInit`                | DEP-12: no events; nothing is called before or after a draw or at start, and no draw is cancelled. The table renders the props it is given, so code that reacts to new rows or a new state reads what it passes, as for `drawCallback`.                                                                                                                                                                                                                    |
| `dt-error`                                          | The data source's `onerror`: the connection helper calls it once for each failure, and for a failed request or answer the table shows its failed state (DEP-58), while a refused sort or filter leaves the table as it was; the local data source's for each failure of its own, such as a query its rows cannot answer, or `console.error` without it. Invalid input shows one alert in place of the table and a console line, with no callback (DEP-28). |
| `info`                                              | DEP-12: the pager's `messages.info` writes the information line, called with the first and the last row shown and the total.                                                                                                                                                                                                                                                                                                                               |
| `length`                                            | The `onsize` of `Pagination` or `PageSize`, called with the size chosen.                                                                                                                                                                                                                                                                                                                                                                                   |
| `options`                                           | DEP-12: there are no options to transform before start; the props are yours, built in your code before you pass them.                                                                                                                                                                                                                                                                                                                                      |
| `order`                                             | The table's `onsort`, called with the whole next order on a sort press.                                                                                                                                                                                                                                                                                                                                                                                    |
| `page`                                              | `Pagination`'s `onpage`, called with the offset of the page pressed.                                                                                                                                                                                                                                                                                                                                                                                       |
| `preXhr`                                            | Your `send`, called with each request before it goes out: it adds its own data and sends it (DEP-02).                                                                                                                                                                                                                                                                                                                                                      |
| `processing`                                        | DEP-12: the table's `status` and `busy` say that rows are loading, and the table shows its progress indicator once they have held for 1 second (DEP-60); with the connection helper, read them from `connection.table`.                                                                                                                                                                                                                                    |
| `requestChild`                                      | Your `expanded`: the table renders the `detail` snippet for each row whose id it holds, so restoring `expanded` with the rest of your state reopens the details (DEP-25).                                                                                                                                                                                                                                                                                  |
| `rowInvalidate`                                     | DEP-12: there is no row cache to invalidate; pass the changed rows, and the table shows the rows it is given.                                                                                                                                                                                                                                                                                                                                              |
| `search`                                            | The table's `onsearch`, called with the search text, and `onfilters`, called with the whole next `filters` record on a change of a column filter.                                                                                                                                                                                                                                                                                                          |
| `stateLoaded`, `stateLoadParams`, `stateSaveParams` | DEP-04: the application holds the query and `columnState`, so it saves, changes and restores them where it chooses.                                                                                                                                                                                                                                                                                                                                        |
| `xhr`                                               | Your `send` resolves with each answer's body, so it reads the answer first and reshapes it if your server answers in another shape (DEP-02).                                                                                                                                                                                                                                                                                                               |

## Sent parameters

| DataTables                                               | SvelteDT                                                                                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columns[i][data]`                                       | The `data` of the connection helper's column map entry `i`, as given; entry `i` describes the backend's column `i`.                                                                                                 |
| `columns[i][name]`, `order[i][name]`                     | The column map entry's `name`, default `""`; for an order entry, the name of the entry that serves the sorted column.                                                                                               |
| `columns[i][orderable]`, `columns[i][searchable]`        | The column map entry's `orderable` and `searchable`, `true` when not given; sent as given and not enforced: a sort or a filter on an entry with `false` is still sent.                                              |
| `columns[i][search][regex]`, `columns[i][search][value]` | The column's filter: a text filter's text with `regex` false; a categorical filter's selected values, each escaped, as one anchored pattern with `regex` true; `""` and false with no filter or no option selected. |
| `draw`                                                   | The request's number, counting from 1; an answer that gives `draw` must give this one (DEP-50).                                                                                                                     |
| `length`                                                 | The query's `limit`, the page size. There is no "All" page length, which DataTables sends as -1 (DEP-13).                                                                                                           |
| `order[i][column]`, `order[i][dir]`                      | One entry per sort entry, the lead first: `column` the index of the column map entry that serves the sorted column id, `dir` its direction, `asc` or `desc`.                                                        |
| `search[regex]`, `search[value]`                         | The global search: its text, and `regex` always false (DEP-78).                                                                                                                                                     |
| `start`                                                  | The query's `offset`, a row index.                                                                                                                                                                                  |

## Returned data

| DataTables        | SvelteDT                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data`            | The rows of the page, a list, passed on as the table's `rows`; an answer without a list in `data` is a failure (DEP-51). An answer with its rows elsewhere is reshaped in your `send` (DEP-02).                    |
| `draw`            | Optional; when given, a number or its decimal text that must be the `draw` sent, or the answer is a failure (DEP-50).                                                                                              |
| `DT_RowAttr`      | DEP-36: no attributes from the answer go onto the row element; the table's `rowClass` gives a row classes.                                                                                                         |
| `DT_RowClass`     | The table's `rowClass`: `rowClass={({ row }) => row.DT_RowClass}`.                                                                                                                                                 |
| `DT_RowData`      | Stays on the row object as the server sent it, so every snippet and callback that receives the row reads it; no `data-*` attributes are set on the `tr`.                                                           |
| `DT_RowId`        | The table's `getRowId`: `getRowId={({ row }) => row.DT_RowId}`. It is not set as the `tr`'s `id` attribute.                                                                                                        |
| `error`           | A truthy `error` is a failure: the table shows its failed state, and `onerror` gets an error whose `code` is the answer's `errorCode` when that is a string, else `null`; the server's text is not shown (DEP-58). |
| `recordsFiltered` | The pager's `total`, the rows that match: a safe non-negative integer or its decimal text, or the answer is a failure (DEP-52).                                                                                    |
| `recordsTotal`    | The pager's `unfilteredTotal`, all rows, under the same rule (DEP-52).                                                                                                                                             |

## API

| DataTables                                                                                                                                                                                                                                                                                                                                                                                                                                         | SvelteDT                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$()`, `caption.node()`, `cell().node()`, `cells().nodes()`, `column().footer()`, `column().header()`, `column().nodes()`, `columns().footer()`, `columns().header()`, `columns().nodes()`, `dom()`, `row().node()`, `rows().nodes()`, `table().body()`, `table().container()`, `table().footer()`, `table().header()`, `table().node()`, `tables().body()`, `tables().containers()`, `tables().footer()`, `tables().header()`, `tables().nodes()` | DEP-73: no element handles for the table, its parts, rows or cells; what they show comes from your props and snippets (a column's `label`, `cell` and `footer`, the `heading`, `actions` and `detail` snippets), and their classes from `rowClass`, `cellClass` and a column's `class` and `headerClass` (DEP-36).                      |
| `ajax`, `ajax.json()`, `ajax.params()`, `ajax.url()`, `ajax.url().load()`, `DataTable.ajax()`                                                                                                                                                                                                                                                                                                                                                      | DEP-02: the component fetches nothing; the connection helper calls your `send` with each request, and `send` fetches it from the address you choose and resolves with the answer body, so the request, the answer and the address are in your code. A new address applies from `send`'s next request, and `reload()` sends one at once. |
| `ajax.reload()`                                                                                                                                                                                                                                                                                                                                                                                                                                    | DEP-57: the connection helper's `reload()` sends the current query again, the page included, where DataTables goes back to the first page by default; `pager.onpage(0)` loads the first page.                                                                                                                                           |
| `any()`, `count()`, `each()`, `eq()`, `filter()`, `flatten()`, `get()`, `includes()`, `indexOf()`, `iterator()`, `join()`, `lastIndexOf()`, `length`, `map()`, `pluck()`, `pop()`, `push()`, `reduce()`, `reduceRight()`, `reverse()`, `shift()`, `slice()`, `sort()`, `splice()`, `to$()`, `toArray()`, `toJQuery()`, `unique()`, `unshift()`                                                                                                     | DEP-12: there is no API instance or result set; your rows and `columns` are arrays, so the array methods apply to them directly. SvelteDT uses no jQuery.                                                                                                                                                                               |
| `caption()`                                                                                                                                                                                                                                                                                                                                                                                                                                        | DEP-42: the table's `caption` names it and is hidden visually; a new caption is a new `caption` prop, and a visible title is your `heading` snippet.                                                                                                                                                                                    |
| `cell()`, `cell().index()`, `cells()`, `cells().every()`, `cells().indexes()`                                                                                                                                                                                                                                                                                                                                                                      | DEP-12: there is no cell selector; a cell is a row of your rows and an entry of your `columns`, so you find and loop over them in your code.                                                                                                                                                                                            |
| `cell().data()`, `cell().render()`, `cells().data()`, `cells().render()`, `column().data()`, `column().render()`, `columns().data()`, `columns().render()`                                                                                                                                                                                                                                                                                         | DEP-12: nothing is read back from the table; the data is in your rows, and a column's `value({ row })` gives a cell's text. A cell changes when you pass a new list with the changed row.                                                                                                                                               |
| `cell().invalidate()`, `cells().invalidate()`, `row().invalidate()`, `rows().invalidate()`                                                                                                                                                                                                                                                                                                                                                         | DEP-12: there is no cache to invalidate; pass a new list with the changed rows, not one changed in place, and the table shows the rows it is given.                                                                                                                                                                                     |
| `clear()`, `row().remove()`, `row.add()`, `rows().remove()`, `rows.add()`                                                                                                                                                                                                                                                                                                                                                                          | Change your rows: the local data source's `rows` returns the new list (a new list, not one changed in place), and an empty list clears the table; with the connection helper, change the rows on your server and call `reload()`.                                                                                                       |
| `column()`, `column().index()`, `column.index()`, `columns()`, `columns().every()`, `columns().indexes()`                                                                                                                                                                                                                                                                                                                                          | DEP-12: there is no column selector; your `columns` are an array, each entry named by its `id`, so you find and loop over them in your code. The display order is `columnState.order`, a list of ids, and the hidden ones are `columnState.hidden`.                                                                                     |
| `column().dataSrc()`, `columns().dataSrc()`                                                                                                                                                                                                                                                                                                                                                                                                        | A column's `value({ row })`, the function that reads a cell's text from the row; with the connection helper, the column map entry's `data`, sent as `columns[i][data]`.                                                                                                                                                                 |
| `column().init()`, `columns().init()`                                                                                                                                                                                                                                                                                                                                                                                                              | The column's entry in your `columns` array, as you pass it.                                                                                                                                                                                                                                                                             |
| `column().name()`, `columns().names()`                                                                                                                                                                                                                                                                                                                                                                                                             | The connection map entry's `name`, sent as `columns[i][name]`. In the table a column is named by its `id`.                                                                                                                                                                                                                              |
| `column().order()`, `columns().order()`                                                                                                                                                                                                                                                                                                                                                                                                            | Call the helper's `table.onsort` with one `{ id, direction }` entry per column, the lead first, or pass your own `sort`.                                                                                                                                                                                                                |
| `column().orderable()`, `columns().orderable()`                                                                                                                                                                                                                                                                                                                                                                                                    | A column's `sortable`: absent, the column does not sort; given, the directions a press steps through.                                                                                                                                                                                                                                   |
| `column().search()`, `columns().search()`                                                                                                                                                                                                                                                                                                                                                                                                          | The column's entry in the helper's `table.filters`, or the table's `filters`, by column id. Set it by calling `table.onfilters` with the whole next record, `{ kind: "text", text }` for a text filter or `{ kind: "categorical", selected }` for a categorical one; the column must have a `filter`.                                   |
| `column().search.fixed()`, `columns().search.fixed()`, `search.fixed()`                                                                                                                                                                                                                                                                                                                                                                            | DEP-10: a search the application applies beyond the user's is its own criteria: filter the rows you give the local data source, or add it to the request in your `send` for the connection helper.                                                                                                                                      |
| `column().title()`, `columns().titles()`                                                                                                                                                                                                                                                                                                                                                                                                           | A column's `label`: its header's visible text and accessible name; a new title is a new `label` in your `columns`.                                                                                                                                                                                                                      |
| `column().type()`, `columns().types()`, `DataTable.datetime()`, `DataTable.type()`, `DataTable.types()`                                                                                                                                                                                                                                                                                                                                            | DEP-19: nothing is detected from strings; with the local data source, a column map entry's `type` declares `'string'`, `'number'` or `'date'`, and its `sortValue` gives a value of your own, such as a date parsed from text. With the connection helper the server types its columns. There is no type registry (DEP-12).             |
| `column().visible()`, `columns().visible()`                                                                                                                                                                                                                                                                                                                                                                                                        | `columnState.hidden`, the ids of the hidden columns; hide or show a column by passing the next `columnState`, and with `oncolumnstate` the user changes it in the column chooser.                                                                                                                                                       |
| `column().width()`, `columns().widths()`, `columns.adjust()`                                                                                                                                                                                                                                                                                                                                                                                       | DEP-40: there are no computed widths to read or adjust; the browser's table layout sizes the columns, unless you give `columnState.widths` with `oncolumnstate`: then the widths are the ones it holds, in CSS px by column id, and the user's resizing arrives in `oncolumnstate`.                                                     |
| `data()`, `row().data()`, `rows().data()`                                                                                                                                                                                                                                                                                                                                                                                                          | Your rows: the table's `rows`, or with a helper the page's rows in its `table.rows`. A row's new data is a changed row in the list you pass, as for `row.add()`.                                                                                                                                                                        |
| `DataTable.feature.register()`                                                                                                                                                                                                                                                                                                                                                                                                                     | DEP-56: there is no layout to register a feature in; the parts come in one fixed order, and your own controls go in the `heading`, `actions`, `panels` and `criteria` snippets or beside the table.                                                                                                                                     |
| `DataTable.isDataTable()`, `DataTable.tables()`, `table()`, `tables()`                                                                                                                                                                                                                                                                                                                                                                             | DEP-12: there is no table instance to select or find; each `DataTable` is a component in your markup, and its props are in your code.                                                                                                                                                                                                   |
| `DataTable.key()`                                                                                                                                                                                                                                                                                                                                                                                                                                  | DEP-12: there is nothing to register or unlock: SvelteDT is MIT, with no licence key.                                                                                                                                                                                                                                                   |
| `DataTable.use()`, `DataTable.versionCheck()`                                                                                                                                                                                                                                                                                                                                                                                                      | DEP-12: nothing is set or checked at run time; SvelteDT takes no library from you, and your package manager resolves its version.                                                                                                                                                                                                       |
| `DataTable.util.debounce()`, `DataTable.util.diacritics()`, `DataTable.util.escapeRegex()`, `DataTable.util.get()`, `DataTable.util.set()`, `DataTable.util.throttle()`, `DataTable.util.unique()`                                                                                                                                                                                                                                                 | DEP-12: no utility namespace; use your own code or a library. The local data source's search already ignores accents, in the cells and in the search text alike.                                                                                                                                                                        |
| `DataTable.util.escapeHtml()`, `DataTable.util.stripHtml()`                                                                                                                                                                                                                                                                                                                                                                                        | DEP-05: the strings you pass are shown as text, never as markup, so nothing needs escaping unless your own `cell` snippet renders markup; markup in a value shows as its characters, and a value that holds markup is cleaned in your column's `value`.                                                                                 |
| `destroy()`                                                                                                                                                                                                                                                                                                                                                                                                                                        | DEP-12: there is no table instance to destroy; Svelte removes the table on unmount, and your component's own teardown (`onDestroy`, or the function an `$effect` returns) removes what you added.                                                                                                                                       |
| `draw()`                                                                                                                                                                                                                                                                                                                                                                                                                                           | DEP-12: there is nothing to redraw; the table renders the props it is given, so a change shows once you pass it. The connection helper's `reload()` sends the current query again (DEP-57).                                                                                                                                             |
| `error()`                                                                                                                                                                                                                                                                                                                                                                                                                                          | DEP-12: no call shows a message; pass `status` `'failed'` to show the table's failed state with `messages.failed`, and put a message of your own in your page. A failed answer shows the failed state (DEP-58).                                                                                                                         |
| `i18n()`                                                                                                                                                                                                                                                                                                                                                                                                                                           | The `messages` you pass to `DataTable`, `Pagination` and `PageSize`: your code holds the texts you give, and each component uses its English default for the rest.                                                                                                                                                                      |
| `init()`, `settings()`                                                                                                                                                                                                                                                                                                                                                                                                                             | DEP-12: there is no settings object; the props are yours, built in your code before you pass them.                                                                                                                                                                                                                                      |
| `off()`, `on()`, `one()`, `trigger()`                                                                                                                                                                                                                                                                                                                                                                                                              | DEP-12: no events; each change the user asks for calls a callback prop, such as `onsort`, `onsearch` or `Pagination`'s `onpage`, and nothing is triggered from outside.                                                                                                                                                                 |
| `order()`                                                                                                                                                                                                                                                                                                                                                                                                                                          | The helper's `table.sort`, or the table's `sort`: a list of `{ id, direction }`, the lead first. Set it by calling the helper's `table.onsort` with the whole next order, or pass your own `sort`.                                                                                                                                      |
| `order.fixed()`, `order.listener()`                                                                                                                                                                                                                                                                                                                                                                                                                | DEP-76: the sort is your controlled state; wrap or replace `onsort` after spreading a helper's props to keep a fixed entry, and sort from a control of your own by calling `onsort` (the helper's `table.onsort`) with the next order.                                                                                                  |
| `page()`                                                                                                                                                                                                                                                                                                                                                                                                                                           | The helper's `pager.offset`, or `Pagination`'s `offset`: where the page starts, a row index, not a page number. Set it by calling `pager.onpage` with the offset, or pass your own `offset`.                                                                                                                                            |
| `page.info()`                                                                                                                                                                                                                                                                                                                                                                                                                                      | The helper's `pager`, or the props you pass `Pagination`: `offset`, `limit`, `total` (the rows that match) and `unfilteredTotal` (all rows); the page index is `offset / limit`.                                                                                                                                                        |
| `page.len()`                                                                                                                                                                                                                                                                                                                                                                                                                                       | The helper's `pager.limit`, or `Pagination`'s `limit`. Set it by calling `pager.onsize` with the size, or pass your own `limit`.                                                                                                                                                                                                        |
| `processing()`                                                                                                                                                                                                                                                                                                                                                                                                                                     | The table's `busy`: while it is true, the progress indicator shows once 1 second has passed, as for `status` `'loading'` (DEP-60); the connection helper sets both.                                                                                                                                                                     |
| `ready()`                                                                                                                                                                                                                                                                                                                                                                                                                                          | DEP-12: there is no start to wait for; the table renders on mount, and its `status` says whether the rows have arrived.                                                                                                                                                                                                                 |
| `row()`, `row().index()`, `rows()`, `rows().every()`, `rows().indexes()`                                                                                                                                                                                                                                                                                                                                                                           | DEP-12: there is no row selector; your rows are an array, so you find, index and loop over them in your code, and `getRowId` names each.                                                                                                                                                                                                |
| `row().child`, `row().child()`, `row().child().hide()`, `row().child().remove()`, `row().child().show()`, `row().child.hide()`, `row().child.isShown()`, `row().child.remove()`, `row().child.show()`                                                                                                                                                                                                                                              | DEP-25: your `detail` snippet renders a row's details, and your `expanded` holds the ids of the rows shown open: pass the next `expanded` to show or hide them, and read it to know which are shown. `onexpand` gets the next list when the user opens or closes a row.                                                                 |
| `row().id()`, `rows().ids()`                                                                                                                                                                                                                                                                                                                                                                                                                       | The table's `getRowId({ row })`, the id it gives each row; it is not set as the `tr`'s `id` attribute.                                                                                                                                                                                                                                  |
| `search()`                                                                                                                                                                                                                                                                                                                                                                                                                                         | The helper's `table.search`, or the table's `search`. Set it by calling the helper's `table.onsearch` with the text, or pass your own `search`; its options are DEP-78.                                                                                                                                                                 |
| `state()`, `state.clear()`, `state.loaded()`, `state.save()`                                                                                                                                                                                                                                                                                                                                                                                       | DEP-04: the application holds the query and `columnState`, so it saves, restores and clears them where it chooses.                                                                                                                                                                                                                      |
| `table().footer.structure()`, `table().header.structure()`                                                                                                                                                                                                                                                                                                                                                                                         | DEP-12: the header is your `columns`: one row, a cell per shown column with its `label`, plus a control cell for the selection box and the details button when you give `selection` or `detail` (DEP-79); the footer row comes from the columns' `footer` (DEP-30).                                                                     |

## AutoFill: options

| DataTables                                                                                                                                                                                                                                                                                                                                                                                                        | SvelteDT                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `autoFill`, `autoFill.alwaysAsk`, `autoFill.columns`, `autoFill.editor`, `autoFill.enable`, `autoFill.focus`, `autoFill.horizontal`, `autoFill.update`, `autoFill.vertical`, `language.autoFill`, `language.autoFill.button`, `language.autoFill.cancel`, `language.autoFill.fill`, `language.autoFill.fillHorizontal`, `language.autoFill.fillVertical`, `language.autoFill.increment`, `language.autoFill.info` | DEP-01: no cell editing, cell cursor or grid keyboard, so no cell is filled by a drag; your rows change in your own code, as for `row().data()`. |

## AutoFill: events

| DataTables                | SvelteDT                                                          |
| ------------------------- | ----------------------------------------------------------------- |
| `autoFill`, `preAutoFill` | DEP-01: no cell editing, so there is no fill to report or cancel. |

## AutoFill: API

| DataTables                                                            | SvelteDT                                                          |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `autoFill().disable()`, `autoFill().enable()`, `autoFill().enabled()` | DEP-01: no cell editing, so there is no fill to switch on or off. |

## Buttons: options

| DataTables                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SvelteDT                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `buttons`, `buttons.buttons`                                                                                                                                                                                                                                                                                                                                                                                                                                             | Your `actions` snippet, rendered after the `heading` snippet: your buttons are your own elements in it, each with its own action.                                                                                                          |
| `buttons.buttons.action`, `buttons.buttons.async`, `buttons.buttons.attr`, `buttons.buttons.available`, `buttons.buttons.className`, `buttons.buttons.destroy`, `buttons.buttons.dropIcon`, `buttons.buttons.enabled`, `buttons.buttons.extend`, `buttons.buttons.init`, `buttons.buttons.key`, `buttons.buttons.name`, `buttons.buttons.namespace`, `buttons.buttons.split`, `buttons.buttons.tag`, `buttons.buttons.text`, `buttons.buttons.titleAttr`, `buttons.name` | DEP-12: there are no button objects to configure, name or extend; each button is your own element in the `actions` snippet, so its text, title, classes, attributes, state, key, dropdown, action and life cycle are your markup and code. |

## Buttons: features

| DataTables                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SvelteDT                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `buttons`, `buttons.buttons`                                                                                                                                                                                                                                                                                                                                                                                                                                             | Your `actions` snippet, as for the option `buttons`; it renders after `heading`, as the parts come in one fixed order (DEP-56). |
| `buttons.buttons.action`, `buttons.buttons.async`, `buttons.buttons.attr`, `buttons.buttons.available`, `buttons.buttons.className`, `buttons.buttons.destroy`, `buttons.buttons.dropIcon`, `buttons.buttons.enabled`, `buttons.buttons.extend`, `buttons.buttons.init`, `buttons.buttons.key`, `buttons.buttons.name`, `buttons.buttons.namespace`, `buttons.buttons.split`, `buttons.buttons.tag`, `buttons.buttons.text`, `buttons.buttons.titleAttr`, `buttons.name` | DEP-12, as for the options of the same names: each button is your own element in the `actions` snippet.                         |

## Buttons: events

| DataTables                             | SvelteDT                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `buttons-action`, `buttons-processing` | DEP-12: no events; your button's own click handler runs its action and shows its own busy state. |

## Buttons: buttons

| DataTables                                                                                | SvelteDT                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columnsToggle`, `columnsVisibility`, `colvis`                                            | The column chooser: while `oncolumnstate` is given, the "Columns" button (`messages.columns`) opens it, and a press on a column's checkbox gives the next `columnState` with the column's id added to or removed from `hidden`. |
| `columnToggle`, `columnVisibility`                                                        | A button of yours in the `actions` snippet that passes the next `columnState`, with those columns' ids added to or removed from `hidden`.                                                                                       |
| `copy`, `copyHtml5`, `csv`, `csvHtml5`, `excel`, `excelHtml5`, `pdf`, `pdfHtml5`, `print` | DEP-03: no export, print or copy; export policy is the application's, so a button of yours in the `actions` snippet exports what your policy allows, from the rows in your code.                                                |
| `pageLength`                                                                              | `PageSize`, the page-size select on its own, or the `sizes` of `Pagination`; no "All" size (DEP-13).                                                                                                                            |

## Buttons: API

| DataTables                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | SvelteDT                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `button()`, `button().action()`, `button().active()`, `button().add()`, `button().collectionRebuild()`, `button().disable()`, `button().enable()`, `button().index()`, `button().popover()`, `button().processing()`, `button().remove()`, `button().text()`, `button().trigger()`, `buttons()`, `buttons().action()`, `buttons().active()`, `buttons().collectionRebuild()`, `buttons().destroy()`, `buttons().disable()`, `buttons().enable()`, `buttons().processing()`, `buttons().remove()`, `buttons().text()`, `buttons().trigger()` | DEP-12: there are no button objects to select, change or trigger; your buttons are your own elements in the `actions` snippet, so their text, state, action and presence are your state and markup. |
| `button().node()`, `buttons().container()`, `buttons().containers()`, `buttons().nodes()`                                                                                                                                                                                                                                                                                                                                                                                                                                                   | DEP-73: no element handles; your buttons are your own elements in the `actions` snippet, where you reach them.                                                                                      |
| `buttons.exportData()`, `buttons.exportInfo()`, `DataTable.fileSave()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | DEP-03: no export; the data is in your rows and `columns`, so your code builds and saves what your export policy allows.                                                                            |
| `buttons.info()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | DEP-12: no message helper; show your own message or dialog in your page.                                                                                                                            |

## ColReorder: options

| DataTables         | SvelteDT                                                                                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `colReorder`       | `oncolumnstate`: while it is given, the user moves columns by the chooser's "Move earlier" and "Move later" and by dragging a header cell's grip, and each move gives the next `columnState` with `order`. It also offers hiding columns, and resizing them while `columnState.widths` is given. |
| `colReorder.order` | `columnState.order`, the display order as a list of column ids; null or absent: the order of `columns`.                                                                                                                                                                                          |

## ColReorder: events

| DataTables                            | SvelteDT                                                                                                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `column-reorder`, `columns-reordered` | `oncolumnstate`, called once with the next `columnState` when the user moves a column, the new order in `order`; once the move shows, the status region announces it (`messages.columnMoved`). An order you pass yourself calls nothing. |

## ColReorder: API

| DataTables                                                      | SvelteDT                                                                                                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colReorder.move()`, `colReorder.order()`, `colReorder.reset()` | `columnState.order`: read it for the order, pass the next `columnState` with a new `order` to move columns, and `order: null` for the order of `columns`. |
| `colReorder.transpose()`                                        | DEP-12: no index translation; `columnState.order` holds column ids, and a column is named by its `id` wherever it shows.                                  |

## ColumnControl: options

| DataTables                                                                 | SvelteDT                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columnControl`, `columns.columnControl`                                   | The header's own controls, set per column: a sort button while the column has `sortable`, a filter button, which opens its filter dialog, while it has `filter`, and a grip while `oncolumnstate` is given.                             |
| `columnControl.className`, `columnControl.content`, `columnControl.target` | DEP-56: the parts come in one fixed order, and a header cell holds the column's `label` and its controls; no content types or target rows to set. A header cell's classes come from a column's `class` and `headerClass`.               |
| `language.columnControl`                                                   | The `messages` of `DataTable`: the words of the column controls, such as `filterButton`, `filterDialog`, `filterText`, `findOptions`, `clearFilter`, `clearFilters`, `moveEarlier` and `moveLater`, each replacing its English default. |

## ColumnControl: buttons

| DataTables      | SvelteDT                                                                                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ccSearchClear` | "Clear column filters" (`messages.clearFilters`), shown while a column filter applies, calls `onfilters` with `{}` (DEP-54). It leaves the search, which the user clears in its field, or a control of yours by calling `onsearch` (the helper's `table.onsearch`) with `""`. |

## ColumnControl: content

| DataTables                                                   | SvelteDT                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colVis`, `colVisDropdown`                                   | The column chooser, as for Buttons' `colvis`: the "Columns" button opens it while `oncolumnstate` is given, and its checkboxes give the next `columnState.hidden`.                                                                                                                                                                                                                                          |
| `dropdown`, `spacer`, `title`                                | DEP-56, as for `columnControl.content`: a header cell holds the column's `label` and its controls, in a fixed order.                                                                                                                                                                                                                                                                                        |
| `order`, `orderAsc`, `orderDesc`, `orderStatus`              | The column's sort button in its header, while the column has `sortable`: a press sorts the table by this column alone, stepping through the directions `sortable` lists, and the mark shows its direction, with its rank while two or more columns are sorted.                                                                                                                                              |
| `orderAddAsc`, `orderAddDesc`, `orderRemove`                 | Shift with a press on the column's sort button (Shift+click, Shift+Enter or Shift+Space): a column not in the order joins it at the end with the first direction of its `sortable`, and a column in it steps on in its place, leaving the order after its last direction. No press picks a direction or removes a column at once: a control of yours does that by calling `onsort` with the order you want. |
| `orderClear`                                                 | Your `onreset`: "Reset table" asks you to restore the order and the filters, for example to `sort: []` and `filters: {}`. A control of yours clears the order alone by calling `onsort` (the helper's `table.onsort`) with `[]`.                                                                                                                                                                            |
| `reorder`, `reorderLeft`, `reorderRight`                     | While `oncolumnstate` is given, the grip in each header cell, dragged onto another column, and the chooser's "Move earlier" and "Move later": each gives the next `columnState` with `order`.                                                                                                                                                                                                               |
| `rowGroup`, `rowGroupAdd`, `rowGroupClear`, `rowGroupRemove` | DEP-09: no grouping rows.                                                                                                                                                                                                                                                                                                                                                                                   |
| `search`, `searchDropdown`                                   | The column's `filter` and its filter button in the header, which opens the filter dialog: `{ kind: "text" }` or `{ kind: "categorical", options }`, as you choose it; no filter or input is picked from the column's data. Number and date inputs: as for `searchNumber` and `searchDateTime`.                                                                                                              |
| `searchClear`                                                | The column's filter badge, a button named by `messages.clearFilter`: a press calls `onfilters` without the column's entry (DEP-54).                                                                                                                                                                                                                                                                         |
| `searchDateTime`, `searchNumber`                             | DEP-26: no built-in range filter in 1.0; a range goes through your criteria. Other comparisons, such as equals or greater than, are your criteria too, in your `criteria` snippet (DEP-10).                                                                                                                                                                                                                 |
| `searchList`                                                 | A categorical filter, `{ kind: "categorical", options }`: its dialog offers the options as checkboxes, and `onfilters` gets the selected values (DEP-68).                                                                                                                                                                                                                                                   |
| `searchText`                                                 | A text filter, `{ kind: "text" }`: a field in the column's filter dialog. The local data source matches its words as it does the search's (DEP-78); with the connection helper the server decides. Its other comparisons (equals, starts with, empty and the rest) are your criteria (DEP-10).                                                                                                              |

## ColumnControl: API

| DataTables                                                                      | SvelteDT                                                                                                                                                                    |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `column().columnControl.searchClear()`, `columns().columnControl.searchClear()` | Call `onfilters` (the helper's `table.onfilters`) with the record without those columns' entries, or with `{}` for none.                                                    |
| `column().columnControl.searchList()`, `columns().columnControl.searchList()`   | Pass the column a new `filter` with the new `options`; while the list is empty the column shows no filter button, so the options can load from your server after the table. |

## FixedColumns: options

| DataTables | SvelteDT |
| ---------- | -------- |

## FixedColumns: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## FixedColumns: API

| DataTables | SvelteDT |
| ---------- | -------- |

## FixedHeader: options

| DataTables | SvelteDT |
| ---------- | -------- |

## FixedHeader: events

| DataTables | SvelteDT |
| ---------- | -------- |

## FixedHeader: API

| DataTables | SvelteDT |
| ---------- | -------- |

## KeyTable: options

| DataTables                                                                                                                                                                             | SvelteDT                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `keys`, `keys.blurable`, `keys.className`, `keys.clipboard`, `keys.clipboardOrthogonal`, `keys.columns`, `keys.editOnFocus`, `keys.editor`, `keys.focus`, `keys.keys`, `keys.tabIndex` | DEP-01: no cell editing, cell cursor or grid keyboard; and no copy of a cell to the clipboard (DEP-03). |

## KeyTable: events

| DataTables                                                                         | SvelteDT                                                                             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `key`, `key-blur`, `key-focus`, `key-prefocus`, `key-refocus`, `key-return-submit` | DEP-01: there is no cell cursor to focus, blur or take keys; and no events (DEP-12). |

## KeyTable: API

| DataTables                                                                                          | SvelteDT                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `cell().focus()`, `cell.blur()`, `keys.disable()`, `keys.enable()`, `keys.enabled()`, `keys.move()` | DEP-01: there is no cell cursor to move, focus, blur or switch on. |

## Responsive: options

| DataTables | SvelteDT |
| ---------- | -------- |

## Responsive: events

| DataTables | SvelteDT |
| ---------- | -------- |

## Responsive: API

| DataTables | SvelteDT |
| ---------- | -------- |

## RowGroup: options

| DataTables | SvelteDT |
| ---------- | -------- |

## RowGroup: events

| DataTables | SvelteDT |
| ---------- | -------- |

## RowGroup: API

| DataTables | SvelteDT |
| ---------- | -------- |

## RowReorder: options

| DataTables | SvelteDT |
| ---------- | -------- |

## RowReorder: events

| DataTables | SvelteDT |
| ---------- | -------- |

## RowReorder: API

| DataTables | SvelteDT |
| ---------- | -------- |

## Scroller: options

| DataTables | SvelteDT |
| ---------- | -------- |

## Scroller: API

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchBuilder: options

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchBuilder: features

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchBuilder: events

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchBuilder: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchBuilder: API

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchPanes: options

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchPanes: features

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchPanes: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## SearchPanes: API

| DataTables | SvelteDT |
| ---------- | -------- |

## Select: options

| DataTables | SvelteDT |
| ---------- | -------- |

## Select: events

| DataTables | SvelteDT |
| ---------- | -------- |

## Select: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## Select: API

| DataTables | SvelteDT |
| ---------- | -------- |

## StateRestore, CardView and Editor

Each answer covers every entry of the extension, its API methods included. The link leads to the extension's
reference index on datatables.net; StateRestore and CardView have none of their own (their entries are in the shared
index pages, by the Library column), so theirs leads to the extension's page.

| Extension                                                              | SvelteDT                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [StateRestore](https://datatables.net/manual/extensions/staterestore/) | DEP-04: no saving of table state; storage is the application's, and the component stores nothing.                                                                                                                                                 |
| [CardView](https://datatables.net/manual/extensions/cardview/)         | Open: a card layout in place of the table is neither built nor decided; most of Responsive's entries are open too.                                                                                                                                |
| [Editor](https://datatables.net/ref/editor/)                           | DEP-01: no cell editing, cell cursor or grid keyboard; SvelteDT is a data table, not a spreadsheet grid. Adding, editing and removing rows are the application's, for example through a form it opens from a button in a column's `cell` snippet. |

## Departures

| Departure | SvelteDT                                                                                                                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DEP-01    | No cell editing, cell cursor or grid keyboard: SvelteDT is a data table, not a spreadsheet grid.                                                                                                                                                                        |
| DEP-02    | The component fetches nothing; the connection helper speaks the server-side protocol through your own `send`, so you keep your backend and transport.                                                                                                                   |
| DEP-03    | No export, print or copy: export policy is the application's.                                                                                                                                                                                                           |
| DEP-04    | No saving of table state: storage is the application's, and the component stores nothing.                                                                                                                                                                               |
| DEP-05    | No raw HTML in cells; strings are shown as text, since values may hold anything.                                                                                                                                                                                        |
| DEP-06    | One shipped stylesheet with prefixed tokens, no stylesheet per CSS framework: it was measured to hold, on a minimal table so far, on a bare page, under Bootstrap's reboot and in a Tailwind 4 app.                                                                     |
| DEP-07    | No bundled translations; every word is a prop, so you translate without forking.                                                                                                                                                                                        |
| DEP-08    | No virtualisation: find-in-page and table navigation need the rows in the page.                                                                                                                                                                                         |
| DEP-09    | No grouping, tree, pivot or aggregation rows: they are outside SvelteDT's scope.                                                                                                                                                                                        |
| DEP-10    | Criteria beyond column filters are the application's, in its `criteria` snippet: the component knows no application concept.                                                                                                                                            |
| DEP-11    | Client-side processing is a separate local data source, `createLocalSource`, not a mode of the table: the table never knows where its rows come from, so a page switches between server and local data without changing it.                                             |
| DEP-12    | Props, callbacks and snippets; no imperative API, events or plug-in registry: SvelteDT is built the way Svelte components are.                                                                                                                                          |
| DEP-13    | No "All" page length. Pages of up to 1000 rows are supported and proven; more rows are drawn but not budgeted, as nothing caps them. Every given row renders, with no virtualisation (DEP-08).                                                                          |
| DEP-15    | Cells wrap, never an ellipsis: nothing is clipped at 200 % zoom or with the WCAG text-spacing values.                                                                                                                                                                   |
| DEP-16    | The page scrolls; no fixed-height scroll box.                                                                                                                                                                                                                           |
| DEP-17    | The connection helper speaks only the protocol of DataTables 1.10 and later; a backend that speaks only the legacy 1.9 form is out of scope.                                                                                                                            |
| DEP-18    | Newlines and line and paragraph separators become spaces in search text, so a row is found by its words whatever separates them.                                                                                                                                        |
| DEP-19    | Nothing is detected from strings: each value is compared by its own type, and numbers held as text need a declared type or a sort value; detection would make a column's order depend on its data.                                                                      |
| DEP-20    | Text is ordered by a collator for an explicit locale: digit groups by value ("item2" before "item10"), punctuation and accents counted, case, width and kana ignored. Dates and signed, decimal or zero-padded numbers held as text need a declared type.               |
| DEP-21    | Search treats the dotted and the dotless i alike in every locale, so a search finds the word whichever i was typed.                                                                                                                                                     |
| DEP-25    | Child rows come from your `detail` snippet, and the open rows are your `expanded` state, as the selection is yours.                                                                                                                                                     |
| DEP-26    | No built-in range filter in 1.0; a range goes through your criteria. DataTables core has none either.                                                                                                                                                                   |
| DEP-27    | A Cancel button beside "Still loading", and a stopped state with Try again (an addition): the user can stop waiting without reloading the page.                                                                                                                         |
| DEP-28    | Invalid input shows one alert in place of the table, and no rows: a wrong table is worse than none.                                                                                                                                                                     |
| DEP-29    | The alert's fixed text and the console line name no value, since messages reach screenshots and logs.                                                                                                                                                                   |
| DEP-30    | A footer row you fill, from each column's `footer` (text or a snippet), in `td` cells; no totals, which stay the application's.                                                                                                                                         |
| DEP-31    | Variants are props: `density="compact"`, `striped`, `hover`, `cellBorders` and `orderColumn`, in place of the classes `compact`, `stripe`, `hover`, `cell-border` and `order-column`; each variant is tested.                                                           |
| DEP-32    | No shorthand for the default look (`display`): `striped`, `hover` and the row divider are the default, so `orderColumn` alone is left to set.                                                                                                                           |
| DEP-33    | Open: no `row-border` variant, as the default already divides rows; it is decided once the default divider is specified and proven.                                                                                                                                     |
| DEP-35    | `nowrap` is not offered: cells wrap (DEP-15).                                                                                                                                                                                                                           |
| DEP-36    | Class hooks give classes only (`rowClass`, `cellClass`, a column's `class`), no access to the element: element access bypasses Svelte's rendering and invites inline style.                                                                                             |
| DEP-37    | Matched: a column's `class` for its cells, and `headerClass` for its header cell only; a body-only class goes through `cellClass`.                                                                                                                                      |
| DEP-38    | No automatic alignment of number and date columns; a column sets `align`. Alignment by type rests on type detection, which SvelteDT does not do (DEP-19).                                                                                                               |
| DEP-39    | An unsorted column's sort triangles are muted at 3:1 contrast, not faint: a mark that shows must meet WCAG 1.4.11.                                                                                                                                                      |
| DEP-40    | No `autoWidth` and none of its tuning: the browser's table layout sizes the columns, and widths are your `columnState.widths`.                                                                                                                                          |
| DEP-41    | No `ordering.indicators`: every sortable column shows its mark, so the whole sort order stays legible.                                                                                                                                                                  |
| DEP-42    | The caption is hidden visually; a visible title is your `heading` snippet.                                                                                                                                                                                              |
| DEP-43    | Column text filters also apply while typing after a pause, under the search field's `searchDelay` and `searchOnEnter` (an addition): one rule for every field the user types into.                                                                                      |
| DEP-44    | The default words say "rows" and "data", never "entries"; every word stays a prop.                                                                                                                                                                                      |
| DEP-45    | With the offset at or past the total, the information line reads "Showing 0 to 0 of 95 rows", where DataTables shows a range that runs backwards; an unfiltered total that is not a count shows the pager's alert.                                                      |
| DEP-46    | Enter in a text filter or the search field applies at once, also while `searchOnEnter` is off: the user who has finished typing need not wait.                                                                                                                          |
| DEP-47    | Child rows open from a named disclosure button with `aria-expanded` and `aria-controls` in a leading column, which a screen-reader user can find, hear named and hear opened.                                                                                           |
| DEP-48    | Each body cell shows one opaque surface, the first that applies of selected, hover, sorted column, stripe and surface, so each cell's colour is one token whose contrast is known before the page renders.                                                              |
| DEP-49    | The information line is plain text, not a live region: the table's live row count announces a new page once while the data source sets `busy`, as the connection helper does, and a second live region would say it twice.                                              |
| DEP-50    | An answer whose given `draw` is not the number of its request is a failure, and the answer of a superseded request is dropped: an answer is for the request it was sent for.                                                                                            |
| DEP-51    | An answer without a list in `data` is a failure, not an empty table that reads as "no rows match".                                                                                                                                                                      |
| DEP-52    | A count is a safe non-negative integer or its decimal text; anything else is a failure, since the pager cannot page over it.                                                                                                                                            |
| DEP-53    | After a failed page change the pager stays at the page asked for, with the last answer's totals, and the table shows its failed state, so the next request asks for that page again.                                                                                    |
| DEP-54    | Applied column filters show as clearable badges, with "Clear column filters" and "Reset table" (an addition): the user sees what narrows the rows and removes one filter or all of them in one press.                                                                   |
| DEP-55    | Every function and snippet in the props takes at most one argument, and an object where it gets a row or a cell, which can grow without a break where positional arguments cannot.                                                                                      |
| DEP-56    | No `layout` or `dom` option in 0.x: the parts come in one fixed order, snippets are the way in, and you place `Pagination`; revisited on adopter request.                                                                                                               |
| DEP-57    | `reload()` sends the current query again, the page included: a reload retries what was asked.                                                                                                                                                                           |
| DEP-58    | A failure (a truthy `error` in the answer, a `send` that rejects or throws) shows the table's failed state and calls `onerror`, never a browser alert or the server's text, which may hold row values.                                                                  |
| DEP-59    | The signal of a request still running is aborted once a later request is sent, it is cancelled or the component unmounts, so your transport can stop work whose answer would be dropped.                                                                                |
| DEP-60    | From the first load or refetch until unmount, a line above the table keeps room for the progress indicator, "Still loading" and Cancel, so the indicator covers no rows or controls.                                                                                    |
| DEP-61    | The failed notice is an alert on a line of its own between the status line and the table, so it is announced and visible (WCAG 4.1.3).                                                                                                                                  |
| DEP-62    | The progress indicator moves for at most 5 seconds, and not at all under `prefers-reduced-motion` (WCAG 2.2.2, 2.3.3).                                                                                                                                                  |
| DEP-63    | The table's region scrolls sideways on its own and is a Tab stop exactly while its content overflows.                                                                                                                                                                   |
| DEP-64    | The search field and a text filter's field show the applied text whenever it changes, unless the user has typed since the last emit: the applied search is the field's source of truth, and typing not yet sent is kept.                                                |
| DEP-65    | Search and text filter text is emitted without leading and trailing white space; the field keeps what was typed.                                                                                                                                                        |
| DEP-66    | Search and text filter text that, trimmed, holds a control character or is over `maxLength` (default 255) is marked invalid, with a message that says what to do, and is not emitted: a hidden character from pasted text would otherwise reach the data source unseen. |
| DEP-67    | Under `searchOnEnter` the search field and a text filter's field are described by "Press Enter to apply." (an addition), so the user knows before typing.                                                                                                               |
| DEP-68    | A categorical filter offers its options as checkboxes in its column's filter dialog and emits their values (an addition): the user picks from the server's own vocabulary.                                                                                              |
| DEP-69    | Enter that ends an input method's composition does not apply the search: that Enter confirms the composed characters, and the user's next Enter applies.                                                                                                                |
| DEP-70    | New rows of the local data source that leave the offset at or past the total show the last page, the one the user was nearest; an offset within the total stays.                                                                                                        |
| DEP-71    | The stripe counts data rows only, so opening a row's details does not swap the stripe of every row below it.                                                                                                                                                            |
| DEP-72    | The hover surface shows only where the device can hover, so a tapped row on a touch screen keeps no hover look.                                                                                                                                                         |
| DEP-73    | No element handles: your snippets own their elements, since an element reached around Svelte is changed behind its back.                                                                                                                                                |
| DEP-74    | No `columnDefs`: each column is one entry of the typed `columns` array; settings that several columns share come from a spread or a map in your code.                                                                                                                   |
| DEP-75    | No separate accessible name for a column: its name is its header's visible `label`, as WCAG 2.5.3 Label in Name asks.                                                                                                                                                   |
| DEP-76    | No fixed, single-column or handler options for ordering: the sort is your controlled state; wrap or replace `onsort`.                                                                                                                                                   |
| DEP-77    | One pager; no pager types or button options. A different pager is your own, built from the same props.                                                                                                                                                                  |
| DEP-78    | No search options: the local data source always searches smart and case-insensitive, never by a regular expression; a server decides its own search.                                                                                                                    |
| DEP-79    | One header row in 1.0; no column groups (multi-row headers).                                                                                                                                                                                                            |

## Not answered yet

### Options

- open: `deferLoading`, `orderClasses`

### Features

Every feature is answered above.

### Events

Every event is answered above.

### Sent parameters

Every sent parameter is answered above.

### Returned data

Every returned data entry is answered above.

### API

Every API method is answered above.

### AutoFill: options

Every option is answered above.

### AutoFill: events

Every event is answered above.

### AutoFill: API

Every API method is answered above.

### Buttons: options

Every option is answered above.

### Buttons: features

Every feature is answered above.

### Buttons: events

Every event is answered above.

### Buttons: buttons

- open: `collection`, `colOrder`, `columnOrder`, `colvisGroup`, `colvisRestore`, `spacer`

### Buttons: API

Every API method is answered above.

### ColReorder: options

- open: `colReorder.columns`, `colReorder.enable`, `colReorder.headerRows`

### ColReorder: events

Every event is answered above.

### ColReorder: API

- open: `colReorder.disable()`, `colReorder.enable()`

### ColumnControl: options

Every option is answered above.

### ColumnControl: buttons

Every button is answered above.

### ColumnControl: content

- open: `info`

### ColumnControl: API

Every API method is answered above.

### FixedColumns: options

- open: `fixedColumns`, `fixedColumns.end`, `fixedColumns.left`, `fixedColumns.leftColumns`, `fixedColumns.right`,
  `fixedColumns.rightColumns`, `fixedColumns.start`, `language.fixedColumns.button`

### FixedColumns: buttons

- open: `fixedColumns`

### FixedColumns: API

- departure: `fixedColumns()`
- open: `fixedColumns().end()`, `fixedColumns().left()`, `fixedColumns().right()`, `fixedColumns().start()`

### FixedHeader: options

- open: `fixedHeader`, `fixedHeader.footer`, `fixedHeader.footerOffset`, `fixedHeader.header`,
  `fixedHeader.headerOffset`

### FixedHeader: events

- departure: `fixedheader-mode`

### FixedHeader: API

- open: `fixedHeader.adjust()`, `fixedHeader.disable()`, `fixedHeader.enable()`, `fixedHeader.enabled()`,
  `fixedHeader.footerOffset()`, `fixedHeader.headerOffset()`

### KeyTable: options

Every option is answered above.

### KeyTable: events

Every event is answered above.

### KeyTable: API

Every API method is answered above.

### Responsive: options

- open: `columns.responsivePriority`, `responsive`, `responsive.breakpoints`, `responsive.details`,
  `responsive.details.display`, `responsive.details.renderer`, `responsive.details.target`, `responsive.details.type`,
  `responsive.orthogonal`

### Responsive: events

- open: `responsive-display`, `responsive-resize`

### Responsive: API

- departure: `responsive.index()`
- open: `column().responsiveHidden()`, `columns().responsiveHidden()`, `responsive.hasHidden()`, `responsive.rebuild()`,
  `responsive.recalc()`

### RowGroup: options

- departure: `rowGroup`, `rowGroup.className`, `rowGroup.dataSrc`, `rowGroup.emptyDataGroup`, `rowGroup.enable`,
  `rowGroup.endClassName`, `rowGroup.endRender`, `rowGroup.startClassName`, `rowGroup.startRender`

### RowGroup: events

- departure: `rowgroup-datasrc`

### RowGroup: API

- departure: `rowGroup().dataSrc()`, `rowGroup().disable()`, `rowGroup().enable()`, `rowGroup().enabled()`

### RowReorder: options

- departure: `rowReorder.editor`, `rowReorder.formOptions`
- open: `rowReorder`, `rowReorder.cancelable`, `rowReorder.dataSrc`, `rowReorder.enable`, `rowReorder.selector`,
  `rowReorder.snapX`, `rowReorder.update`

### RowReorder: events

- open: `pre-row-reorder`, `row-reorder`, `row-reorder-canceled`, `row-reorder-changed`, `row-reordered`

### RowReorder: API

- open: `rowReorder.disable()`, `rowReorder.enable()`

### Scroller: options

- departure: `scroller`, `scroller.boundaryScale`, `scroller.displayBuffer`, `scroller.rowHeight`, `scroller.serverWait`

### Scroller: API

- departure: `row().scrollTo()`, `scroller.measure()`, `scroller.page()`, `scroller.toPosition()`

### SearchBuilder: options

- departure: `button.searchBuilder`, `columns.searchBuilder.defaultCondition`, `columns.searchBuilder.orthogonal`,
  `columns.searchBuilderTitle`, `columns.searchBuilderType`, `language.searchBuilder.add`,
  `language.searchBuilder.button`, `language.searchBuilder.clearAll`, `language.searchBuilder.condition`,
  `language.searchBuilder.conditions`, `language.searchBuilder.conditions.array`,
  `language.searchBuilder.conditions.date`, `language.searchBuilder.conditions.number`,
  `language.searchBuilder.conditions.string`, `language.searchBuilder.conditions[type]`, `language.searchBuilder.data`,
  `language.searchBuilder.delete`, `language.searchBuilder.deleteTitle`, `language.searchBuilder.left`,
  `language.searchBuilder.leftTitle`, `language.searchBuilder.logicAnd`, `language.searchBuilder.logicOr`,
  `language.searchBuilder.right`, `language.searchBuilder.rightTitle`, `language.searchBuilder.search`,
  `language.searchBuilder.title`, `language.searchBuilder.value`, `language.searchBuilder.valueJoiner`, `searchBuilder`,
  `searchBuilder.columns`, `searchBuilder.conditions`, `searchBuilder.depthLimit`, `searchBuilder.enterSearch`,
  `searchBuilder.filterChanged`, `searchBuilder.greyscale`, `searchBuilder.liveSearch`, `searchBuilder.logic`,
  `searchBuilder.preDefined`

### SearchBuilder: features

- departure: `searchBuilder`, `searchBuilder.columns`, `searchBuilder.conditions`, `searchBuilder.depthLimit`,
  `searchBuilder.enterSearch`, `searchBuilder.filterChanged`, `searchBuilder.greyscale`, `searchBuilder.liveSearch`,
  `searchBuilder.logic`, `searchBuilder.preDefined`

### SearchBuilder: events

- departure: `dtsb-inserted`

### SearchBuilder: buttons

- departure: `searchBuilder`

### SearchBuilder: API

- departure: `searchBuilder.container()`, `searchBuilder.getDetails()`, `searchBuilder.rebuild()`

### SearchPanes: options

- equivalent: `columns.searchPanes`, `columns.searchPanes.preSelect`, `columns.searchPanes.show`,
  `language.searchPanes`, `language.searchPanes.clearMessage`, `language.searchPanes.emptyMessage`, `searchPanes`,
  `searchPanes.columns`, `searchPanes.emptyMessage`, `searchPanes.i18n`, `searchPanes.i18n.clearMessage`,
  `searchPanes.i18n.emptyMessage`, `searchPanes.preSelect`
- departure: `button.searchPanes`, `columns.searchPanes.className`, `columns.searchPanes.collapse`,
  `columns.searchPanes.combiner`, `columns.searchPanes.controls`, `columns.searchPanes.dtOpts`,
  `columns.searchPanes.header`, `columns.searchPanes.hideCount`, `columns.searchPanes.initCollapsed`,
  `columns.searchPanes.name`, `columns.searchPanes.options`, `columns.searchPanes.orderable`,
  `columns.searchPanes.orthogonal`, `columns.searchPanes.threshold`, `columns.searchPanes.viewCount`,
  `language.searchPanes.collapse`, `language.searchPanes.collapseMessage`, `language.searchPanes.count`,
  `language.searchPanes.countFiltered`, `language.searchPanes.emptyPanes`, `language.searchPanes.loadMessage`,
  `language.searchPanes.showMessage`, `language.searchPanes.title`, `searchPanes.cascadePanes`, `searchPanes.clear`,
  `searchPanes.collapse`, `searchPanes.controls`, `searchPanes.dtOpts`, `searchPanes.filterChanged`,
  `searchPanes.hideCount`, `searchPanes.i18n.collapse`, `searchPanes.i18n.collapseMessage`, `searchPanes.i18n.count`,
  `searchPanes.i18n.countFiltered`, `searchPanes.i18n.emptyPanes`, `searchPanes.i18n.loadMessage`,
  `searchPanes.i18n.showMessage`, `searchPanes.i18n.title`, `searchPanes.initCollapsed`, `searchPanes.layout`,
  `searchPanes.order`, `searchPanes.orderable`, `searchPanes.panes`, `searchPanes.panes.className`,
  `searchPanes.panes.dtOpts`, `searchPanes.panes.header`, `searchPanes.panes.options`,
  `searchPanes.panes.options.className`, `searchPanes.panes.options.label`, `searchPanes.panes.options.value`,
  `searchPanes.panes.preSelect`, `searchPanes.threshold`, `searchPanes.viewCount`, `searchPanes.viewTotal`
- open: `columns.searchPanes.emptyMessage`

### SearchPanes: features

- equivalent: `searchPanes`, `searchPanes.columns`, `searchPanes.emptyMessage`, `searchPanes.i18n`,
  `searchPanes.i18n.clearMessage`, `searchPanes.i18n.emptyMessage`, `searchPanes.preSelect`
- departure: `searchPanes.cascadePanes`, `searchPanes.clear`, `searchPanes.collapse`, `searchPanes.controls`,
  `searchPanes.dtOpts`, `searchPanes.filterChanged`, `searchPanes.hideCount`, `searchPanes.i18n.collapse`,
  `searchPanes.i18n.collapseMessage`, `searchPanes.i18n.count`, `searchPanes.i18n.countFiltered`,
  `searchPanes.i18n.emptyPanes`, `searchPanes.i18n.loadMessage`, `searchPanes.i18n.showMessage`,
  `searchPanes.i18n.title`, `searchPanes.initCollapsed`, `searchPanes.layout`, `searchPanes.order`,
  `searchPanes.orderable`, `searchPanes.panes`, `searchPanes.panes.className`, `searchPanes.panes.dtOpts`,
  `searchPanes.panes.header`, `searchPanes.panes.options`, `searchPanes.panes.options.className`,
  `searchPanes.panes.options.label`, `searchPanes.panes.options.value`, `searchPanes.panes.preSelect`,
  `searchPanes.threshold`, `searchPanes.viewCount`, `searchPanes.viewTotal`

### SearchPanes: buttons

- equivalent: `searchPanesClear`
- departure: `searchPanes`

### SearchPanes: API

- equivalent: `searchPanes.clearSelections()`
- departure: `searchPanes.container()`, `searchPanes.rebuildPane()`, `searchPanes.resizePanes()`

### Select: options

- equivalent: `language.select.aria.headerCheckbox`, `language.select.aria.rowCheckbox`, `select`,
  `select.headerCheckbox`
- departure: `select.keys`, `select.keysWrap`
- open: `language.select`, `language.select.cells`, `language.select.columns`, `language.select.rows`,
  `select.blurable`, `select.className`, `select.info`, `select.items`, `select.selectable`, `select.selector`,
  `select.style`, `select.toggleable`

### Select: events

- equivalent: `deselect`, `select`
- open: `select-blur`, `selectItems`, `selectStyle`, `user-select`

### Select: buttons

- open: `selectAll`, `selectCells`, `selectColumns`, `selected`, `selectedSingle`, `selectNone`, `selectRows`,
  `showSelected`

### Select: API

- equivalent: `row().deselect()`, `row().select()`, `row().selected()`, `rows().deselect()`, `rows().select()`
- departure: `row().blur()`, `row().focus()`, `select()`, `select.keys()`
- open: `cell().deselect()`, `cell().select()`, `cell().selected()`, `cells().deselect()`, `cells().select()`,
  `column().deselect()`, `column().select()`, `column().selected()`, `columns().deselect()`, `columns().select()`,
  `select.blurable()`, `select.info()`, `select.items()`, `select.selectable()`, `select.selector()`, `select.style()`,
  `select.toggleable()`

### Departures

Every departure is answered above.
