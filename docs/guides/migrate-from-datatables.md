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

| DataTables                                               | SvelteDT                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columnDefs`, `columnDefs.target`, `columnDefs.targets`  | DEP-74: each column is one entry of the typed `columns` array; settings that several columns share come from a spread or a map in your code.                                                                                                                                                                           |
| `columns.ariaTitle`                                      | DEP-75: a column's accessible name is its header's visible `label`; a name that does not contain the visible label would fail WCAG 2.5.3 Label in Name.                                                                                                                                                                |
| `columns.cellType`                                       | A column's `rowHeader: true`: its body cells render as `th scope="row"`, with a body cell's classes and look; DataTables' `"th"` value. Any other value keeps `td`.                                                                                                                                                    |
| `columns.footer`                                         | A column's `footer`, plain text or a snippet, shown in one footer row in `td` cells; text, never HTML; no totals (DEP-30).                                                                                                                                                                                             |
| `columns.orderDataType`                                  | DEP-19: each value is compared by its own type, and nothing is read back from the page; with the local data source, a column's `sortValue` gives the value it sorts by.                                                                                                                                                |
| `language.searchPlaceholder`                             | `messages.searchPlaceholder`: the search box's placeholder text, none by default. The label "Search" (`messages.searchLabel`) stays the box's name.                                                                                                                                                                    |
| `language.zeroRecords`                                   | `messages.noMatch`, default "No matching rows.": the body's message while the table is ready with no rows and its search or a column filter applies. Rows that the application's own criteria emptied show `messages.empty` ("No data."), which the application sets for that case itself.                             |
| `orderCellsTop`, `titleRow`                              | DEP-79: one header row in 1.0; no column groups (multi-row headers).                                                                                                                                                                                                                                                   |
| `orderDescReverse`                                       | Matched with DataTables' default, `true`: in the local data source, descending order is the exact reverse of ascending, so rows tied on every sort entry keep the given order, reversed when the lead entry is descending. The setting `false` is not offered. With the connection helper, the server orders the rows. |
| `orderFixed`, `orderMulti`, `ordering.handler`           | DEP-76: the sort is your controlled state. Wrap or replace `onsort` after spreading the connection helper's or local source's props (`{...connection.table}`); a single-column sort also replaces `messages.sortDescription`, whose default names Shift+click.                                                         |
| `pagingType`                                             | DEP-77: one pager; a different pager is your own, built from the same props.                                                                                                                                                                                                                                           |
| `search.caseInsensitive`, `search.regex`, `search.smart` | DEP-78: the local data source always searches smart and case-insensitive, never by a regular expression. The connection helper sends the global search and a text filter with `regex` false, and a categorical filter's escaped values with `regex` true; the server decides its own search.                           |
| `tabIndex`                                               | DEP-63: the focus order is the document's; the table's region is a Tab stop only while its content overflows.                                                                                                                                                                                                          |

## Features

| DataTables                                                                                                             | SvelteDT                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paging.boundaryNumbers`, `paging.buttons`, `paging.firstLast`, `paging.numbers`, `paging.previousNext`, `paging.type` | DEP-77, as for `pagingType`.                                                                                                                                                                                                                                |
| `search.columns`                                                                                                       | A column map entry's `searchable: false`: with the local data source it keeps the column out of the global search, while the column's own filter still reads it; with the connection helper it is sent as `columns[i][searchable]`, and the server decides. |
| `search.placeholder`                                                                                                   | `messages.searchPlaceholder`, as for `language.searchPlaceholder`.                                                                                                                                                                                          |

## Events

| DataTables | SvelteDT |
| ---------- | -------- |

## Sent parameters

| DataTables | SvelteDT |
| ---------- | -------- |

## Returned data

| DataTables   | SvelteDT                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| `DT_RowAttr` | DEP-36: no attributes from the answer go onto the row element; the table's `rowClass` gives a row classes.   |
| `DT_RowData` | Stays on the row object as the server sent it, so every snippet and callback that receives the row reads it. |

## API

| DataTables | SvelteDT |
| ---------- | -------- |

## AutoFill: options

| DataTables | SvelteDT |
| ---------- | -------- |

## AutoFill: events

| DataTables | SvelteDT |
| ---------- | -------- |

## AutoFill: API

| DataTables | SvelteDT |
| ---------- | -------- |

## Buttons: options

| DataTables | SvelteDT |
| ---------- | -------- |

## Buttons: features

| DataTables | SvelteDT |
| ---------- | -------- |

## Buttons: events

| DataTables | SvelteDT |
| ---------- | -------- |

## Buttons: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## Buttons: API

| DataTables | SvelteDT |
| ---------- | -------- |

## ColReorder: options

| DataTables | SvelteDT |
| ---------- | -------- |

## ColReorder: events

| DataTables | SvelteDT |
| ---------- | -------- |

## ColReorder: API

| DataTables | SvelteDT |
| ---------- | -------- |

## ColumnControl: options

| DataTables | SvelteDT |
| ---------- | -------- |

## ColumnControl: buttons

| DataTables | SvelteDT |
| ---------- | -------- |

## ColumnControl: content

| DataTables | SvelteDT |
| ---------- | -------- |

## ColumnControl: API

| DataTables | SvelteDT |
| ---------- | -------- |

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

| DataTables | SvelteDT |
| ---------- | -------- |

## KeyTable: events

| DataTables | SvelteDT |
| ---------- | -------- |

## KeyTable: API

| DataTables | SvelteDT |
| ---------- | -------- |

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

| Departure | SvelteDT |
| --------- | -------- |

## Not answered yet

### Options

- equivalent: `ajax.submitAs`, `columns`, `columns.className`, `columns.data`, `columns.defaultContent`, `columns.name`,
  `columns.orderable`, `columns.orderData`, `columns.orderSequence`, `columns.render`, `columns.search`,
  `columns.searchable`, `columns.title`, `columns.type`, `columns.visible`, `columns.width`, `data`, `deferRender`,
  `displayStart`, `formatNumber`, `info`, `infoCallback`, `language`, `language.aria`, `language.aria.orderable`,
  `language.aria.orderableRemove`, `language.aria.orderableReverse`, `language.aria.paginate`,
  `language.aria.paginate.first`, `language.aria.paginate.last`, `language.aria.paginate.next`,
  `language.aria.paginate.number`, `language.aria.paginate.previous`, `language.aria.sortAscending`,
  `language.aria.sortDescending`, `language.emptyTable`, `language.info`, `language.infoEmpty`, `language.infoFiltered`,
  `language.infoPostFix`, `language.lengthLabels`, `language.lengthMenu`, `language.loadingRecords`,
  `language.paginate`, `language.paginate.first`, `language.paginate.last`, `language.paginate.next`,
  `language.paginate.previous`, `language.processing`, `language.search`, `language.thousands`, `lengthChange`,
  `lengthMenu`, `order`, `ordering`, `pageLength`, `paging`, `processing`, `rowId`, `search`, `search.return`,
  `search.search`, `searchCols`, `searchDelay`, `searching`
- departure: `ajax`, `ajax.data`, `ajax.dataSrc`, `autoWidth`, `caption`, `columns.contentPadding`,
  `columns.createdCell`, `columns.widthCalc`, `createdRow`, `DataTable.ext.errMode`, `destroy`, `dom`, `drawCallback`,
  `footerCallback`, `headerCallback`, `initComplete`, `language.ajax`, `language.decimal`, `language.entries`,
  `language.url`, `layout`, `on`, `orderClasses`, `ordering.indicators`, `preDrawCallback`, `renderer`, `retrieve`,
  `rowCallback`, `scrollCollapse`, `scrollX`, `scrollY`, `serverSide`, `stateDuration`, `stateLoadCallback`,
  `stateLoaded`, `stateLoadParams`, `stateSave`, `stateSaveCallback`, `stateSaveParams`, `typeDetect`
- open: `deferLoading`

### Features

- equivalent: `info`, `info.callback`, `info.empty`, `info.postfix`, `info.search`, `info.text`, `pageLength`,
  `pageLength.menu`, `pageLength.text`, `paging`, `search`, `search.processing`, `search.text`
- departure: `div`, `div.className`, `div.html`, `div.id`, `div.text`

### Events

- equivalent: `childRow`, `column-sizing`, `column-visibility`, `dt-error`, `length`, `order`, `page`, `preXhr`,
  `requestChild`, `search`, `xhr`
- departure: `destroy`, `draw`, `info`, `init`, `options`, `preDraw`, `preInit`, `processing`, `rowInvalidate`,
  `stateLoaded`, `stateLoadParams`, `stateSaveParams`

### Sent parameters

- equivalent: `draw`, `start`, `length`, `search[value]`, `search[regex]`, `order[i][column]`, `order[i][dir]`,
  `order[i][name]`, `columns[i][data]`, `columns[i][name]`, `columns[i][searchable]`, `columns[i][orderable]`,
  `columns[i][search][value]`, `columns[i][search][regex]`

### Returned data

- equivalent: `draw`, `recordsTotal`, `recordsFiltered`, `data`, `error`, `DT_RowId`, `DT_RowClass`

### API

- equivalent: `clear()`, `column().dataSrc()`, `column().init()`, `column().name()`, `column().order()`,
  `column().orderable()`, `column().search()`, `column().title()`, `column().visible()`, `columns().dataSrc()`,
  `columns().init()`, `columns().names()`, `columns().order()`, `columns().orderable()`, `columns().search()`,
  `columns().titles()`, `columns().visible()`, `data()`, `i18n()`, `order()`, `page()`, `page.info()`, `page.len()`,
  `processing()`, `row().data()`, `row().id()`, `row().remove()`, `row.add()`, `rows().data()`, `rows().ids()`,
  `rows().remove()`, `rows.add()`, `search()`
- departure: `$()`, `ajax`, `ajax.json()`, `ajax.params()`, `ajax.reload()`, `ajax.url()`, `ajax.url().load()`, `any()`,
  `caption()`, `caption.node()`, `cell()`, `cell().data()`, `cell().index()`, `cell().invalidate()`, `cell().node()`,
  `cell().render()`, `cells()`, `cells().data()`, `cells().every()`, `cells().indexes()`, `cells().invalidate()`,
  `cells().nodes()`, `cells().render()`, `column()`, `column().data()`, `column().footer()`, `column().header()`,
  `column().index()`, `column().nodes()`, `column().render()`, `column().search.fixed()`, `column().type()`,
  `column().width()`, `column.index()`, `columns()`, `columns().data()`, `columns().every()`, `columns().footer()`,
  `columns().header()`, `columns().indexes()`, `columns().nodes()`, `columns().render()`, `columns().search.fixed()`,
  `columns().types()`, `columns().widths()`, `columns.adjust()`, `count()`, `DataTable.ajax()`, `DataTable.datetime()`,
  `DataTable.feature.register()`, `DataTable.isDataTable()`, `DataTable.key()`, `DataTable.tables()`,
  `DataTable.type()`, `DataTable.types()`, `DataTable.use()`, `DataTable.util.debounce()`,
  `DataTable.util.diacritics()`, `DataTable.util.escapeHtml()`, `DataTable.util.escapeRegex()`, `DataTable.util.get()`,
  `DataTable.util.set()`, `DataTable.util.stripHtml()`, `DataTable.util.throttle()`, `DataTable.util.unique()`,
  `DataTable.versionCheck()`, `destroy()`, `dom()`, `draw()`, `each()`, `eq()`, `error()`, `filter()`, `flatten()`,
  `get()`, `includes()`, `indexOf()`, `init()`, `iterator()`, `join()`, `lastIndexOf()`, `length`, `map()`, `off()`,
  `on()`, `one()`, `order.fixed()`, `order.listener()`, `pluck()`, `pop()`, `push()`, `ready()`, `reduce()`,
  `reduceRight()`, `reverse()`, `row()`, `row().child`, `row().child()`, `row().child().hide()`,
  `row().child().remove()`, `row().child().show()`, `row().child.hide()`, `row().child.isShown()`,
  `row().child.remove()`, `row().child.show()`, `row().index()`, `row().invalidate()`, `row().node()`, `rows()`,
  `rows().every()`, `rows().indexes()`, `rows().invalidate()`, `rows().nodes()`, `search.fixed()`, `settings()`,
  `shift()`, `slice()`, `sort()`, `splice()`, `state()`, `state.clear()`, `state.loaded()`, `state.save()`, `table()`,
  `table().body()`, `table().container()`, `table().footer()`, `table().footer.structure()`, `table().header()`,
  `table().header.structure()`, `table().node()`, `tables()`, `tables().body()`, `tables().containers()`,
  `tables().footer()`, `tables().header()`, `tables().nodes()`, `to$()`, `toArray()`, `toJQuery()`, `trigger()`,
  `unique()`, `unshift()`

### AutoFill: options

- departure: `autoFill`, `autoFill.alwaysAsk`, `autoFill.columns`, `autoFill.editor`, `autoFill.enable`,
  `autoFill.focus`, `autoFill.horizontal`, `autoFill.update`, `autoFill.vertical`, `language.autoFill`,
  `language.autoFill.button`, `language.autoFill.cancel`, `language.autoFill.fill`, `language.autoFill.fillHorizontal`,
  `language.autoFill.fillVertical`, `language.autoFill.increment`, `language.autoFill.info`

### AutoFill: events

- departure: `autoFill`, `preAutoFill`

### AutoFill: API

- departure: `autoFill().disable()`, `autoFill().enable()`, `autoFill().enabled()`

### Buttons: options

- equivalent: `buttons`, `buttons.buttons`
- departure: `buttons.buttons.action`, `buttons.buttons.async`, `buttons.buttons.attr`, `buttons.buttons.available`,
  `buttons.buttons.className`, `buttons.buttons.destroy`, `buttons.buttons.dropIcon`, `buttons.buttons.enabled`,
  `buttons.buttons.extend`, `buttons.buttons.init`, `buttons.buttons.key`, `buttons.buttons.name`,
  `buttons.buttons.namespace`, `buttons.buttons.split`, `buttons.buttons.tag`, `buttons.buttons.text`,
  `buttons.buttons.titleAttr`, `buttons.name`

### Buttons: features

- equivalent: `buttons`, `buttons.buttons`
- departure: `buttons.buttons.action`, `buttons.buttons.async`, `buttons.buttons.attr`, `buttons.buttons.available`,
  `buttons.buttons.className`, `buttons.buttons.destroy`, `buttons.buttons.dropIcon`, `buttons.buttons.enabled`,
  `buttons.buttons.extend`, `buttons.buttons.init`, `buttons.buttons.key`, `buttons.buttons.name`,
  `buttons.buttons.namespace`, `buttons.buttons.split`, `buttons.buttons.tag`, `buttons.buttons.text`,
  `buttons.buttons.titleAttr`, `buttons.name`

### Buttons: events

- departure: `buttons-action`, `buttons-processing`

### Buttons: buttons

- equivalent: `columnsToggle`, `columnsVisibility`, `columnToggle`, `columnVisibility`, `colvis`, `pageLength`
- departure: `copy`, `copyHtml5`, `csv`, `csvHtml5`, `excel`, `excelHtml5`, `pdf`, `pdfHtml5`, `print`
- open: `collection`, `colOrder`, `columnOrder`, `colvisGroup`, `colvisRestore`, `spacer`

### Buttons: API

- departure: `button()`, `button().action()`, `button().active()`, `button().add()`, `button().collectionRebuild()`,
  `button().disable()`, `button().enable()`, `button().index()`, `button().node()`, `button().popover()`,
  `button().processing()`, `button().remove()`, `button().text()`, `button().trigger()`, `buttons()`,
  `buttons().action()`, `buttons().active()`, `buttons().collectionRebuild()`, `buttons().container()`,
  `buttons().containers()`, `buttons().destroy()`, `buttons().disable()`, `buttons().enable()`, `buttons().nodes()`,
  `buttons().processing()`, `buttons().remove()`, `buttons().text()`, `buttons().trigger()`, `buttons.exportData()`,
  `buttons.exportInfo()`, `buttons.info()`, `DataTable.fileSave()`

### ColReorder: options

- equivalent: `colReorder`, `colReorder.order`
- open: `colReorder.columns`, `colReorder.enable`, `colReorder.headerRows`

### ColReorder: events

- equivalent: `column-reorder`, `columns-reordered`

### ColReorder: API

- equivalent: `colReorder.move()`, `colReorder.order()`, `colReorder.reset()`
- departure: `colReorder.transpose()`
- open: `colReorder.disable()`, `colReorder.enable()`

### ColumnControl: options

- equivalent: `columnControl`, `columns.columnControl`, `language.columnControl`
- departure: `columnControl.className`, `columnControl.content`, `columnControl.target`

### ColumnControl: buttons

- equivalent: `ccSearchClear`

### ColumnControl: content

- equivalent: `colVis`, `colVisDropdown`, `order`, `orderAddAsc`, `orderAddDesc`, `orderAsc`, `orderClear`, `orderDesc`,
  `orderRemove`, `orderStatus`, `reorder`, `reorderLeft`, `reorderRight`, `search`, `searchClear`, `searchDropdown`,
  `searchList`, `searchText`
- departure: `dropdown`, `rowGroup`, `rowGroupAdd`, `rowGroupClear`, `rowGroupRemove`, `searchDateTime`, `searchNumber`,
  `spacer`, `title`
- open: `info`

### ColumnControl: API

- equivalent: `column().columnControl.searchClear()`, `column().columnControl.searchList()`,
  `columns().columnControl.searchClear()`, `columns().columnControl.searchList()`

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

- departure: `keys`, `keys.blurable`, `keys.className`, `keys.clipboard`, `keys.clipboardOrthogonal`, `keys.columns`,
  `keys.editOnFocus`, `keys.editor`, `keys.focus`, `keys.keys`, `keys.tabIndex`

### KeyTable: events

- departure: `key`, `key-blur`, `key-focus`, `key-prefocus`, `key-refocus`, `key-return-submit`

### KeyTable: API

- departure: `cell().focus()`, `cell.blur()`, `keys.disable()`, `keys.enable()`, `keys.enabled()`, `keys.move()`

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

- DEP-01, DEP-02, DEP-03, DEP-04, DEP-05, DEP-06, DEP-07, DEP-08, DEP-09, DEP-10, DEP-11, DEP-12, DEP-13, DEP-15,
  DEP-16, DEP-17, DEP-18, DEP-19, DEP-20, DEP-21, DEP-25, DEP-26, DEP-27, DEP-28, DEP-29, DEP-30, DEP-31, DEP-32,
  DEP-33, DEP-35, DEP-36, DEP-37, DEP-38, DEP-39, DEP-40, DEP-41, DEP-42, DEP-43, DEP-44, DEP-45, DEP-46, DEP-47,
  DEP-48, DEP-49, DEP-50, DEP-51, DEP-52, DEP-53, DEP-54, DEP-55, DEP-56, DEP-57, DEP-58, DEP-59, DEP-60, DEP-61,
  DEP-62, DEP-63, DEP-64, DEP-65, DEP-66, DEP-67, DEP-68, DEP-69, DEP-70, DEP-71, DEP-72, DEP-73, DEP-74, DEP-75,
  DEP-76, DEP-77, DEP-78, DEP-79
