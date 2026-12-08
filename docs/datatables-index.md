# DataTables' reference index, a snapshot

This file lists the entries of the reference index of DataTables 3.1.6, the current release when it was taken, and of
fourteen of its extensions, by name only. The migration guide from DataTables
([migrate-from-datatables.md](guides/migrate-from-datatables.md)) gives each entry once, with its SvelteDT equivalent
or the reason there is none, or lists it as not answered yet; its docs test (DOC-07 to DOC-09 of `spec/package.md`)
compares the two (PRD-D8). Each `## ` section is a kind: the six of the core, then each extension's, headed
`<Library>: <kind>`.

- **The rule (PRD-D8).** The snapshot takes names only from a source under an MIT notice, at a named commit. An
  extension that has left MIT keeps its last MIT release while that release's names are still the current ones;
  otherwise, and for an extension that never had an MIT source, the guide answers the extension once, by its name, with
  a link to its index on datatables.net. Every section below is taken from such a source.
- **Source.** Core options, features, events and API methods: the files of `docs/option/`, `docs/feature/`,
  `docs/event/` and `docs/api/` in [DataTables/DataTablesSrc](https://github.com/DataTables/DataTablesSrc) at tag
  `3.1.6` (commit `ad9897880a85092ce06b176a7c7f09552a2eb889`), one file per entry, from which the reference index on
  datatables.net is built; on 2026-12-07 the site's index of core options and of core events held the same names, and
  its API index the 176 API names, beside the extensions' methods it lists too. Sent parameters and returned data: the
  same source at the same commit. The parameters are those `ajaxParameters()` in `js/core/ajax.ts` builds, written in
  the form encoding of the [server-side processing manual](https://datatables.net/manual/server-side)
  (`columns[i][data]` for the object's `columns[i].data`); the returned data are the answer's `draw`, `recordsTotal`,
  `recordsFiltered`, `error` and `data` (the default `ajax.dataSrc`), read in the same file, and the row properties
  `DT_RowId` (the default `rowId`, `js/model/defaults.ts`), `DT_RowClass`, `DT_RowData` and `DT_RowAttr`
  (`js/core/draw.ts`). The manual's tables are the cross-check: on 2026-12-08 they held the same names, apart from the
  four parameters below.
- **Source of the extensions.** The files of `docs/option/`, `docs/feature/`, `docs/event/`, `docs/button/`,
  `docs/content/` and `docs/api/` in each extension's repository under [DataTables](https://github.com/DataTables), at
  its newest X.Y.Z tag, the version npm calls latest (SearchPanes: the next item): AutoFill `3.1.3` (commit
  `dff4c5f581544608fa8e65c4becc404945c316e9`), Buttons `4.1.4` (`b7f9b6f0bce41a1e5871764f3c87d509cbe87cdd`), ColReorder
  `3.1.3` (`d598bdd707662127a5a6d06bc07668052d37d4a7`), ColumnControl `2.1.3`
  (`b89bcda90c90b1784e8b3e456d90590979edf3a0`), FixedColumns `6.1.2` (`3b4515b7ea6ba181ed6d4f656e42b829c4c1b42a`),
  FixedHeader `5.1.2` (`6e79e740b9d516045a8252589d3316f74ce0f547`), KeyTable `3.1.2`
  (`aa2499bfabdb4ffad55cf53234bf787a172df8d9`), Responsive `4.1.1` (`0bdb06b41e8948ecfdc84e6daf593c5c5ad9077e`),
  RowGroup `2.1.1` (`9ac514fee19651bdf0d2431547dc11b18b54ecf8`), RowReorder `2.1.1`
  (`025085178766203f9389d4ba9e639703f439c0dd`), Scroller `3.1.1` (`765c735689d148f345b390767e7a2e2c53c1dde3`),
  SearchBuilder `2.1.1` (`184fb4dfd022d1c21da07e9b6b2db16c2c9a0b6c`) and Select `4.1.1`
  (`60545c462ae016652eec40667e142a0f2d943a0b`). On 2026-12-07 the site's index of options, features, events and buttons
  held the same names for Buttons, ColReorder, FixedColumns, FixedHeader, Responsive and Select, by its Library column,
  and on 2026-12-08 its API index held the names of their `docs/api/` files; on 2026-12-08 every index page, the content
  index included, held the other extensions' names the same way.
- **SearchPanes' source.** The same folders at `2.3.5` (`6ee874aeb86cc3b394258c77093e65d44cde9827`), SearchPanes' last
  release under the MIT licence. The licence file of `3.0.0` (published 2026-10-16) and of `3.0.1`, the version npm
  calls latest, says SearchPanes is part of the DataTables Plus suite; on 2026-12-08 the files under `docs/` of `3.0.1`
  had the same names as those of `2.3.5`, so its entries hold for the current release too.
- **Taken** 2026-12-07; the extensions' API methods, the entries of the extensions the 2026-12-07 check above does
  not name, and the server-side names from the source, on 2026-12-08; with
  `gh api "repos/DataTables/<repository>/git/trees/<commit>?recursive=1" --jq '.tree[].path'` (the file names under
  those folders, without `.xml`), the three source files named above and the manual page. Each section is in
  case-insensitive name order, except the server-side ones, which keep the manual's order. A new release is taken the
  same way, by hand.
- **Not in this snapshot.** The entries of StateRestore, CardView and Editor, their API methods included: their
  current releases are under the DataTables Plus licence, and no MIT source has their current names (StateRestore's
  last MIT release, `1.4.3`, has other names than `2.2.0`, the version npm calls latest), so under the rule above the
  guide answers each of them once, by its name, in its section
  [StateRestore, CardView and Editor](guides/migrate-from-datatables.md#staterestore-cardview-and-editor).
  DataTables DateTime (`/ref/datetime`): a date-picker component of its own, not an extension of the table; SvelteDT
  ships no date picker, and its uses inside SearchBuilder, ColumnControl (`searchDateTime`) and Editor are answered with
  them. The 28 files of the core's `docs/type/` (`integer`, `node`, `DataTable.Api` and the rest), the two of Buttons'
  (`button-selector`, `button-group-selector`) and the two of SearchBuilder's (`SearchBuilder.Condition`,
  `SearchBuilder.Criteria`), the only ones of the fourteen extensions: they name the types of the API's arguments and
  results, no entry a project sets or calls. And four parameters that the 3.1.6 source sends but the manual does not
  list (`search[fixed]`, `search[groups]`, `search[groupsFixed]`, `columns[i][search][fixed]`).

The names are taken from DataTables and its extensions, which carry this notice (SearchPanes in the licence file of
`2.3.5`); each extension's licence file gives the same permission text, apart from line breaks, under its own copyright
line, given below the core's:

```text
The MIT License (MIT)

Copyright (C) 2008-present, SpryMedia Ltd.

AutoFill: Copyright (c) 2008-2015 SpryMedia Limited
Buttons: Copyright (c) 2015-2016 SpryMedia Limited
ColReorder: Copyright (c) 2010-2015 SpryMedia Limited
ColumnControl: Copyright (c) SpryMedia Limited
FixedColumns: Copyright (c) 2010-2016 SpryMedia Limited
FixedHeader: Copyright (c) 2009-2015 SpryMedia Limited
KeyTable: Copyright (c) 2009-2015 SpryMedia Limited
Responsive: Copyright (c) 2014-2015 SpryMedia Limited
RowGroup: Copyright (c) 2017 SpryMedia Limited
RowReorder: Copyright (c) 2015 SpryMedia Limited
Scroller: Copyright (c) 2011-2015 SpryMedia Limited
SearchBuilder: Copyright (c) 2019 SpryMedia Limited
SearchPanes: Copyright (c) 2019 SpryMedia Limited
Select: Copyright (c) 2015-2016 SpryMedia Limited

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Options

- `ajax`
- `ajax.data`
- `ajax.dataSrc`
- `ajax.submitAs`
- `autoWidth`
- `caption`
- `columnDefs`
- `columnDefs.target`
- `columnDefs.targets`
- `columns`
- `columns.ariaTitle`
- `columns.cellType`
- `columns.className`
- `columns.contentPadding`
- `columns.createdCell`
- `columns.data`
- `columns.defaultContent`
- `columns.footer`
- `columns.name`
- `columns.orderable`
- `columns.orderData`
- `columns.orderDataType`
- `columns.orderSequence`
- `columns.render`
- `columns.search`
- `columns.searchable`
- `columns.title`
- `columns.type`
- `columns.visible`
- `columns.width`
- `columns.widthCalc`
- `createdRow`
- `data`
- `DataTable.ext.errMode`
- `deferLoading`
- `deferRender`
- `destroy`
- `displayStart`
- `dom`
- `drawCallback`
- `footerCallback`
- `formatNumber`
- `headerCallback`
- `info`
- `infoCallback`
- `initComplete`
- `language`
- `language.ajax`
- `language.aria`
- `language.aria.orderable`
- `language.aria.orderableRemove`
- `language.aria.orderableReverse`
- `language.aria.paginate`
- `language.aria.paginate.first`
- `language.aria.paginate.last`
- `language.aria.paginate.next`
- `language.aria.paginate.number`
- `language.aria.paginate.previous`
- `language.aria.sortAscending`
- `language.aria.sortDescending`
- `language.decimal`
- `language.emptyTable`
- `language.entries`
- `language.info`
- `language.infoEmpty`
- `language.infoFiltered`
- `language.infoPostFix`
- `language.lengthLabels`
- `language.lengthMenu`
- `language.loadingRecords`
- `language.paginate`
- `language.paginate.first`
- `language.paginate.last`
- `language.paginate.next`
- `language.paginate.previous`
- `language.processing`
- `language.search`
- `language.searchPlaceholder`
- `language.thousands`
- `language.url`
- `language.zeroRecords`
- `layout`
- `lengthChange`
- `lengthMenu`
- `on`
- `order`
- `orderCellsTop`
- `orderClasses`
- `orderDescReverse`
- `orderFixed`
- `ordering`
- `ordering.handler`
- `ordering.indicators`
- `orderMulti`
- `pageLength`
- `paging`
- `pagingType`
- `preDrawCallback`
- `processing`
- `renderer`
- `retrieve`
- `rowCallback`
- `rowId`
- `scrollCollapse`
- `scrollX`
- `scrollY`
- `search`
- `search.caseInsensitive`
- `search.regex`
- `search.return`
- `search.search`
- `search.smart`
- `searchCols`
- `searchDelay`
- `searching`
- `serverSide`
- `stateDuration`
- `stateLoadCallback`
- `stateLoaded`
- `stateLoadParams`
- `stateSave`
- `stateSaveCallback`
- `stateSaveParams`
- `tabIndex`
- `titleRow`
- `typeDetect`

## Features

- `div`
- `div.className`
- `div.html`
- `div.id`
- `div.text`
- `info`
- `info.callback`
- `info.empty`
- `info.postfix`
- `info.search`
- `info.text`
- `pageLength`
- `pageLength.menu`
- `pageLength.text`
- `paging`
- `paging.boundaryNumbers`
- `paging.buttons`
- `paging.firstLast`
- `paging.numbers`
- `paging.previousNext`
- `paging.type`
- `search`
- `search.columns`
- `search.placeholder`
- `search.processing`
- `search.text`

## Events

- `childRow`
- `column-sizing`
- `column-visibility`
- `destroy`
- `draw`
- `dt-error`
- `info`
- `init`
- `length`
- `options`
- `order`
- `page`
- `preDraw`
- `preInit`
- `preXhr`
- `processing`
- `requestChild`
- `rowInvalidate`
- `search`
- `stateLoaded`
- `stateLoadParams`
- `stateSaveParams`
- `xhr`

## Sent parameters

- `draw`
- `start`
- `length`
- `search[value]`
- `search[regex]`
- `order[i][column]`
- `order[i][dir]`
- `order[i][name]`
- `columns[i][data]`
- `columns[i][name]`
- `columns[i][searchable]`
- `columns[i][orderable]`
- `columns[i][search][value]`
- `columns[i][search][regex]`

## Returned data

- `draw`
- `recordsTotal`
- `recordsFiltered`
- `data`
- `error`
- `DT_RowId`
- `DT_RowClass`
- `DT_RowData`
- `DT_RowAttr`

## API

- `$()`
- `ajax`
- `ajax.json()`
- `ajax.params()`
- `ajax.reload()`
- `ajax.url()`
- `ajax.url().load()`
- `any()`
- `caption()`
- `caption.node()`
- `cell()`
- `cell().data()`
- `cell().index()`
- `cell().invalidate()`
- `cell().node()`
- `cell().render()`
- `cells()`
- `cells().data()`
- `cells().every()`
- `cells().indexes()`
- `cells().invalidate()`
- `cells().nodes()`
- `cells().render()`
- `clear()`
- `column()`
- `column().data()`
- `column().dataSrc()`
- `column().footer()`
- `column().header()`
- `column().index()`
- `column().init()`
- `column().name()`
- `column().nodes()`
- `column().order()`
- `column().orderable()`
- `column().render()`
- `column().search()`
- `column().search.fixed()`
- `column().title()`
- `column().type()`
- `column().visible()`
- `column().width()`
- `column.index()`
- `columns()`
- `columns().data()`
- `columns().dataSrc()`
- `columns().every()`
- `columns().footer()`
- `columns().header()`
- `columns().indexes()`
- `columns().init()`
- `columns().names()`
- `columns().nodes()`
- `columns().order()`
- `columns().orderable()`
- `columns().render()`
- `columns().search()`
- `columns().search.fixed()`
- `columns().titles()`
- `columns().types()`
- `columns().visible()`
- `columns().widths()`
- `columns.adjust()`
- `count()`
- `data()`
- `DataTable.ajax()`
- `DataTable.datetime()`
- `DataTable.feature.register()`
- `DataTable.isDataTable()`
- `DataTable.key()`
- `DataTable.tables()`
- `DataTable.type()`
- `DataTable.types()`
- `DataTable.use()`
- `DataTable.util.debounce()`
- `DataTable.util.diacritics()`
- `DataTable.util.escapeHtml()`
- `DataTable.util.escapeRegex()`
- `DataTable.util.get()`
- `DataTable.util.set()`
- `DataTable.util.stripHtml()`
- `DataTable.util.throttle()`
- `DataTable.util.unique()`
- `DataTable.versionCheck()`
- `destroy()`
- `dom()`
- `draw()`
- `each()`
- `eq()`
- `error()`
- `filter()`
- `flatten()`
- `get()`
- `i18n()`
- `includes()`
- `indexOf()`
- `init()`
- `iterator()`
- `join()`
- `lastIndexOf()`
- `length`
- `map()`
- `off()`
- `on()`
- `one()`
- `order()`
- `order.fixed()`
- `order.listener()`
- `page()`
- `page.info()`
- `page.len()`
- `pluck()`
- `pop()`
- `processing()`
- `push()`
- `ready()`
- `reduce()`
- `reduceRight()`
- `reverse()`
- `row()`
- `row().child`
- `row().child()`
- `row().child().hide()`
- `row().child().remove()`
- `row().child().show()`
- `row().child.hide()`
- `row().child.isShown()`
- `row().child.remove()`
- `row().child.show()`
- `row().data()`
- `row().id()`
- `row().index()`
- `row().invalidate()`
- `row().node()`
- `row().remove()`
- `row.add()`
- `rows()`
- `rows().data()`
- `rows().every()`
- `rows().ids()`
- `rows().indexes()`
- `rows().invalidate()`
- `rows().nodes()`
- `rows().remove()`
- `rows.add()`
- `search()`
- `search.fixed()`
- `settings()`
- `shift()`
- `slice()`
- `sort()`
- `splice()`
- `state()`
- `state.clear()`
- `state.loaded()`
- `state.save()`
- `table()`
- `table().body()`
- `table().container()`
- `table().footer()`
- `table().footer.structure()`
- `table().header()`
- `table().header.structure()`
- `table().node()`
- `tables()`
- `tables().body()`
- `tables().containers()`
- `tables().footer()`
- `tables().header()`
- `tables().nodes()`
- `to$()`
- `toArray()`
- `toJQuery()`
- `trigger()`
- `unique()`
- `unshift()`

## AutoFill: options

- `autoFill`
- `autoFill.alwaysAsk`
- `autoFill.columns`
- `autoFill.editor`
- `autoFill.enable`
- `autoFill.focus`
- `autoFill.horizontal`
- `autoFill.update`
- `autoFill.vertical`
- `language.autoFill`
- `language.autoFill.button`
- `language.autoFill.cancel`
- `language.autoFill.fill`
- `language.autoFill.fillHorizontal`
- `language.autoFill.fillVertical`
- `language.autoFill.increment`
- `language.autoFill.info`

## AutoFill: events

- `autoFill`
- `preAutoFill`

## AutoFill: API

- `autoFill().disable()`
- `autoFill().enable()`
- `autoFill().enabled()`

## Buttons: options

- `buttons`
- `buttons.buttons`
- `buttons.buttons.action`
- `buttons.buttons.async`
- `buttons.buttons.attr`
- `buttons.buttons.available`
- `buttons.buttons.className`
- `buttons.buttons.destroy`
- `buttons.buttons.dropIcon`
- `buttons.buttons.enabled`
- `buttons.buttons.extend`
- `buttons.buttons.init`
- `buttons.buttons.key`
- `buttons.buttons.name`
- `buttons.buttons.namespace`
- `buttons.buttons.split`
- `buttons.buttons.tag`
- `buttons.buttons.text`
- `buttons.buttons.titleAttr`
- `buttons.name`

## Buttons: features

- `buttons`
- `buttons.buttons`
- `buttons.buttons.action`
- `buttons.buttons.async`
- `buttons.buttons.attr`
- `buttons.buttons.available`
- `buttons.buttons.className`
- `buttons.buttons.destroy`
- `buttons.buttons.dropIcon`
- `buttons.buttons.enabled`
- `buttons.buttons.extend`
- `buttons.buttons.init`
- `buttons.buttons.key`
- `buttons.buttons.name`
- `buttons.buttons.namespace`
- `buttons.buttons.split`
- `buttons.buttons.tag`
- `buttons.buttons.text`
- `buttons.buttons.titleAttr`
- `buttons.name`

## Buttons: events

- `buttons-action`
- `buttons-processing`

## Buttons: buttons

- `collection`
- `colOrder`
- `columnOrder`
- `columnsToggle`
- `columnsVisibility`
- `columnToggle`
- `columnVisibility`
- `colvis`
- `colvisGroup`
- `colvisRestore`
- `copy`
- `copyHtml5`
- `csv`
- `csvHtml5`
- `excel`
- `excelHtml5`
- `pageLength`
- `pdf`
- `pdfHtml5`
- `print`
- `spacer`

## Buttons: API

- `button()`
- `button().action()`
- `button().active()`
- `button().add()`
- `button().collectionRebuild()`
- `button().disable()`
- `button().enable()`
- `button().index()`
- `button().node()`
- `button().popover()`
- `button().processing()`
- `button().remove()`
- `button().text()`
- `button().trigger()`
- `buttons()`
- `buttons().action()`
- `buttons().active()`
- `buttons().collectionRebuild()`
- `buttons().container()`
- `buttons().containers()`
- `buttons().destroy()`
- `buttons().disable()`
- `buttons().enable()`
- `buttons().nodes()`
- `buttons().processing()`
- `buttons().remove()`
- `buttons().text()`
- `buttons().trigger()`
- `buttons.exportData()`
- `buttons.exportInfo()`
- `buttons.info()`
- `DataTable.fileSave()`

## ColReorder: options

- `colReorder`
- `colReorder.columns`
- `colReorder.enable`
- `colReorder.headerRows`
- `colReorder.order`

## ColReorder: events

- `column-reorder`
- `columns-reordered`

## ColReorder: API

- `colReorder.disable()`
- `colReorder.enable()`
- `colReorder.move()`
- `colReorder.order()`
- `colReorder.reset()`
- `colReorder.transpose()`

## ColumnControl: options

- `columnControl`
- `columnControl.className`
- `columnControl.content`
- `columnControl.target`
- `columns.columnControl`
- `language.columnControl`

## ColumnControl: buttons

- `ccSearchClear`

## ColumnControl: content

- `colVis`
- `colVisDropdown`
- `dropdown`
- `info`
- `order`
- `orderAddAsc`
- `orderAddDesc`
- `orderAsc`
- `orderClear`
- `orderDesc`
- `orderRemove`
- `orderStatus`
- `reorder`
- `reorderLeft`
- `reorderRight`
- `rowGroup`
- `rowGroupAdd`
- `rowGroupClear`
- `rowGroupRemove`
- `search`
- `searchClear`
- `searchDateTime`
- `searchDropdown`
- `searchList`
- `searchNumber`
- `searchText`
- `spacer`
- `title`

## ColumnControl: API

- `column().columnControl.searchClear()`
- `column().columnControl.searchList()`
- `columns().columnControl.searchClear()`
- `columns().columnControl.searchList()`

## FixedColumns: options

- `fixedColumns`
- `fixedColumns.end`
- `fixedColumns.left`
- `fixedColumns.leftColumns`
- `fixedColumns.right`
- `fixedColumns.rightColumns`
- `fixedColumns.start`
- `language.fixedColumns.button`

## FixedColumns: buttons

- `fixedColumns`

## FixedColumns: API

- `fixedColumns()`
- `fixedColumns().end()`
- `fixedColumns().left()`
- `fixedColumns().right()`
- `fixedColumns().start()`

## FixedHeader: options

- `fixedHeader`
- `fixedHeader.footer`
- `fixedHeader.footerOffset`
- `fixedHeader.header`
- `fixedHeader.headerOffset`

## FixedHeader: events

- `fixedheader-mode`

## FixedHeader: API

- `fixedHeader.adjust()`
- `fixedHeader.disable()`
- `fixedHeader.enable()`
- `fixedHeader.enabled()`
- `fixedHeader.footerOffset()`
- `fixedHeader.headerOffset()`

## KeyTable: options

- `keys`
- `keys.blurable`
- `keys.className`
- `keys.clipboard`
- `keys.clipboardOrthogonal`
- `keys.columns`
- `keys.editOnFocus`
- `keys.editor`
- `keys.focus`
- `keys.keys`
- `keys.tabIndex`

## KeyTable: events

- `key`
- `key-blur`
- `key-focus`
- `key-prefocus`
- `key-refocus`
- `key-return-submit`

## KeyTable: API

- `cell().focus()`
- `cell.blur()`
- `keys.disable()`
- `keys.enable()`
- `keys.enabled()`
- `keys.move()`

## Responsive: options

- `columns.responsivePriority`
- `responsive`
- `responsive.breakpoints`
- `responsive.details`
- `responsive.details.display`
- `responsive.details.renderer`
- `responsive.details.target`
- `responsive.details.type`
- `responsive.orthogonal`

## Responsive: events

- `responsive-display`
- `responsive-resize`

## Responsive: API

- `column().responsiveHidden()`
- `columns().responsiveHidden()`
- `responsive.hasHidden()`
- `responsive.index()`
- `responsive.rebuild()`
- `responsive.recalc()`

## RowGroup: options

- `rowGroup`
- `rowGroup.className`
- `rowGroup.dataSrc`
- `rowGroup.emptyDataGroup`
- `rowGroup.enable`
- `rowGroup.endClassName`
- `rowGroup.endRender`
- `rowGroup.startClassName`
- `rowGroup.startRender`

## RowGroup: events

- `rowgroup-datasrc`

## RowGroup: API

- `rowGroup().dataSrc()`
- `rowGroup().disable()`
- `rowGroup().enable()`
- `rowGroup().enabled()`

## RowReorder: options

- `rowReorder`
- `rowReorder.cancelable`
- `rowReorder.dataSrc`
- `rowReorder.editor`
- `rowReorder.enable`
- `rowReorder.formOptions`
- `rowReorder.selector`
- `rowReorder.snapX`
- `rowReorder.update`

## RowReorder: events

- `pre-row-reorder`
- `row-reorder`
- `row-reorder-canceled`
- `row-reorder-changed`
- `row-reordered`

## RowReorder: API

- `rowReorder.disable()`
- `rowReorder.enable()`

## Scroller: options

- `scroller`
- `scroller.boundaryScale`
- `scroller.displayBuffer`
- `scroller.rowHeight`
- `scroller.serverWait`

## Scroller: API

- `row().scrollTo()`
- `scroller.measure()`
- `scroller.page()`
- `scroller.toPosition()`

## SearchBuilder: options

- `button.searchBuilder`
- `columns.searchBuilder.defaultCondition`
- `columns.searchBuilder.orthogonal`
- `columns.searchBuilderTitle`
- `columns.searchBuilderType`
- `language.searchBuilder.add`
- `language.searchBuilder.button`
- `language.searchBuilder.clearAll`
- `language.searchBuilder.condition`
- `language.searchBuilder.conditions`
- `language.searchBuilder.conditions.array`
- `language.searchBuilder.conditions.date`
- `language.searchBuilder.conditions.number`
- `language.searchBuilder.conditions.string`
- `language.searchBuilder.conditions[type]`
- `language.searchBuilder.data`
- `language.searchBuilder.delete`
- `language.searchBuilder.deleteTitle`
- `language.searchBuilder.left`
- `language.searchBuilder.leftTitle`
- `language.searchBuilder.logicAnd`
- `language.searchBuilder.logicOr`
- `language.searchBuilder.right`
- `language.searchBuilder.rightTitle`
- `language.searchBuilder.search`
- `language.searchBuilder.title`
- `language.searchBuilder.value`
- `language.searchBuilder.valueJoiner`
- `searchBuilder`
- `searchBuilder.columns`
- `searchBuilder.conditions`
- `searchBuilder.depthLimit`
- `searchBuilder.enterSearch`
- `searchBuilder.filterChanged`
- `searchBuilder.greyscale`
- `searchBuilder.liveSearch`
- `searchBuilder.logic`
- `searchBuilder.preDefined`

## SearchBuilder: features

- `searchBuilder`
- `searchBuilder.columns`
- `searchBuilder.conditions`
- `searchBuilder.depthLimit`
- `searchBuilder.enterSearch`
- `searchBuilder.filterChanged`
- `searchBuilder.greyscale`
- `searchBuilder.liveSearch`
- `searchBuilder.logic`
- `searchBuilder.preDefined`

## SearchBuilder: events

- `dtsb-inserted`

## SearchBuilder: buttons

- `searchBuilder`

## SearchBuilder: API

- `searchBuilder.container()`
- `searchBuilder.getDetails()`
- `searchBuilder.rebuild()`

## SearchPanes: options

- `button.searchPanes`
- `columns.searchPanes`
- `columns.searchPanes.className`
- `columns.searchPanes.collapse`
- `columns.searchPanes.combiner`
- `columns.searchPanes.controls`
- `columns.searchPanes.dtOpts`
- `columns.searchPanes.emptyMessage`
- `columns.searchPanes.header`
- `columns.searchPanes.hideCount`
- `columns.searchPanes.initCollapsed`
- `columns.searchPanes.name`
- `columns.searchPanes.options`
- `columns.searchPanes.orderable`
- `columns.searchPanes.orthogonal`
- `columns.searchPanes.preSelect`
- `columns.searchPanes.show`
- `columns.searchPanes.threshold`
- `columns.searchPanes.viewCount`
- `language.searchPanes`
- `language.searchPanes.clearMessage`
- `language.searchPanes.collapse`
- `language.searchPanes.collapseMessage`
- `language.searchPanes.count`
- `language.searchPanes.countFiltered`
- `language.searchPanes.emptyMessage`
- `language.searchPanes.emptyPanes`
- `language.searchPanes.loadMessage`
- `language.searchPanes.showMessage`
- `language.searchPanes.title`
- `searchPanes`
- `searchPanes.cascadePanes`
- `searchPanes.clear`
- `searchPanes.collapse`
- `searchPanes.columns`
- `searchPanes.controls`
- `searchPanes.dtOpts`
- `searchPanes.emptyMessage`
- `searchPanes.filterChanged`
- `searchPanes.hideCount`
- `searchPanes.i18n`
- `searchPanes.i18n.clearMessage`
- `searchPanes.i18n.collapse`
- `searchPanes.i18n.collapseMessage`
- `searchPanes.i18n.count`
- `searchPanes.i18n.countFiltered`
- `searchPanes.i18n.emptyMessage`
- `searchPanes.i18n.emptyPanes`
- `searchPanes.i18n.loadMessage`
- `searchPanes.i18n.showMessage`
- `searchPanes.i18n.title`
- `searchPanes.initCollapsed`
- `searchPanes.layout`
- `searchPanes.order`
- `searchPanes.orderable`
- `searchPanes.panes`
- `searchPanes.panes.className`
- `searchPanes.panes.dtOpts`
- `searchPanes.panes.header`
- `searchPanes.panes.options`
- `searchPanes.panes.options.className`
- `searchPanes.panes.options.label`
- `searchPanes.panes.options.value`
- `searchPanes.panes.preSelect`
- `searchPanes.preSelect`
- `searchPanes.threshold`
- `searchPanes.viewCount`
- `searchPanes.viewTotal`

## SearchPanes: features

- `searchPanes`
- `searchPanes.cascadePanes`
- `searchPanes.clear`
- `searchPanes.collapse`
- `searchPanes.columns`
- `searchPanes.controls`
- `searchPanes.dtOpts`
- `searchPanes.emptyMessage`
- `searchPanes.filterChanged`
- `searchPanes.hideCount`
- `searchPanes.i18n`
- `searchPanes.i18n.clearMessage`
- `searchPanes.i18n.collapse`
- `searchPanes.i18n.collapseMessage`
- `searchPanes.i18n.count`
- `searchPanes.i18n.countFiltered`
- `searchPanes.i18n.emptyMessage`
- `searchPanes.i18n.emptyPanes`
- `searchPanes.i18n.loadMessage`
- `searchPanes.i18n.showMessage`
- `searchPanes.i18n.title`
- `searchPanes.initCollapsed`
- `searchPanes.layout`
- `searchPanes.order`
- `searchPanes.orderable`
- `searchPanes.panes`
- `searchPanes.panes.className`
- `searchPanes.panes.dtOpts`
- `searchPanes.panes.header`
- `searchPanes.panes.options`
- `searchPanes.panes.options.className`
- `searchPanes.panes.options.label`
- `searchPanes.panes.options.value`
- `searchPanes.panes.preSelect`
- `searchPanes.preSelect`
- `searchPanes.threshold`
- `searchPanes.viewCount`
- `searchPanes.viewTotal`

## SearchPanes: buttons

- `searchPanes`
- `searchPanesClear`

## SearchPanes: API

- `searchPanes.clearSelections()`
- `searchPanes.container()`
- `searchPanes.rebuildPane()`
- `searchPanes.resizePanes()`

## Select: options

- `language.select`
- `language.select.aria.headerCheckbox`
- `language.select.aria.rowCheckbox`
- `language.select.cells`
- `language.select.columns`
- `language.select.rows`
- `select`
- `select.blurable`
- `select.className`
- `select.headerCheckbox`
- `select.info`
- `select.items`
- `select.keys`
- `select.keysWrap`
- `select.selectable`
- `select.selector`
- `select.style`
- `select.toggleable`

## Select: events

- `deselect`
- `select`
- `select-blur`
- `selectItems`
- `selectStyle`
- `user-select`

## Select: buttons

- `selectAll`
- `selectCells`
- `selectColumns`
- `selected`
- `selectedSingle`
- `selectNone`
- `selectRows`
- `showSelected`

## Select: API

- `cell().deselect()`
- `cell().select()`
- `cell().selected()`
- `cells().deselect()`
- `cells().select()`
- `column().deselect()`
- `column().select()`
- `column().selected()`
- `columns().deselect()`
- `columns().select()`
- `row().blur()`
- `row().deselect()`
- `row().focus()`
- `row().select()`
- `row().selected()`
- `rows().deselect()`
- `rows().select()`
- `select()`
- `select.blurable()`
- `select.info()`
- `select.items()`
- `select.keys()`
- `select.selectable()`
- `select.selector()`
- `select.style()`
- `select.toggleable()`
