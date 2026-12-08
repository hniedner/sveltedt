# DataTables' core reference index, a snapshot

This file lists the entries of the reference index of DataTables 3.1.6, the current release when it was taken, by name
only. The migration guide from DataTables ([migrate-from-datatables.md](guides/migrate-from-datatables.md)) gives each
entry once, with its SvelteDT equivalent or the reason there is none, or lists it as not answered yet; its docs test
(DOC-07 to DOC-09 of `spec/package.md`) compares the two (PRD-D8).

- **Source.** Options, features and events: the files of `docs/option/`, `docs/feature/` and `docs/event/` in
  [DataTables/DataTablesSrc](https://github.com/DataTables/DataTablesSrc) at tag `3.1.6` (commit
  `ad9897880a85092ce06b176a7c7f09552a2eb889`), one file per entry, from which the reference index on datatables.net is
  built; on 2026-12-07 the site's index of core options and of core events held the same names. Sent parameters and
  returned data: the tables of the [server-side processing manual](https://datatables.net/manual/server-side), the
  row properties `DT_Row*` included.
- **Taken** 2026-12-07, with
  `gh api "repos/DataTables/DataTablesSrc/git/trees/<commit>?recursive=1" --jq '.tree[].path'` (the file names under
  the three folders, without `.xml`) and the manual page. Each section is in case-insensitive name order, except the
  server-side ones, which keep the manual's order. A new DataTables release is taken the same way, by hand.
- **Not in this snapshot.** The extensions' entries (Buttons, Select, Responsive and the others: about 375 options,
  54 events and 94 features on datatables.net), a later part of the guide; the 176 methods of the API index, a later
  part too, each to be answered by a prop, callback, snippet or departure; and four parameters that the 3.1.6 source
  sends but the manual does not list (`search[fixed]`, `search[groups]`, `search[groupsFixed]`,
  `columns[i][search][fixed]`).

The names are taken from DataTables, which carries this notice:

```text
The MIT License (MIT)

Copyright (C) 2008-present, SpryMedia Ltd.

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
