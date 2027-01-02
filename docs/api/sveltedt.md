# sveltedt

`@coding_doc/sveltedt`: the table and the pager. Their look comes from the stylesheet `@coding_doc/sveltedt/styles.css`,
whose tokens and classes are in [the styling guide](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md).

- **Components:** [DataTable](#datatable), [Pagination](#pagination), [PageSize](#pagesize)
- **Their props:** [DataTableProps](#datatableprops), [PaginationProps](#paginationprops), [PageSizeProps](#pagesizeprops)
- **What the table is given:** [DataTableColumn](#datatablecolumn), [DataTableFilter](#datatablefilter), [DataTableSelection](#datatableselection),
  [DataTableColumnState](#datatablecolumnstate), [DataTableSearchOption](#datatablesearchoption), [DataTablePageInfo](#datatablepageinfo)
- **What it reports:** [DataTableSortEntry](#datatablesortentry), [DataTableFilterState](#datatablefilterstate), [DataTableSelectRowEvent](#datatableselectrowevent)
- **Its words:** [DataTableMessages](#datatablemessages), [PaginationMessages](#paginationmessages), [PageSizeMessages](#pagesizemessages),
  [MessageOverrides](#messageoverrides)

## Variables

### DataTable

> `const` **DataTable**: `$$IsomorphicComponent`

The data table. Its props are [DataTableProps](#datatableprops).

***

### PageSize

> `const` **PageSize**: `Component`

The pager's page-size select on its own, for the start of the line above the table. Its props are
[PageSizeProps](#pagesizeprops).

***

### Pagination

> `const` **Pagination**: `Component`

The pager. Its props are [PaginationProps](#paginationprops).

## Interfaces

### DataTableColumnState

The application's column state, which it stores as the user's preference. A state that is not an object, whose
`hidden` is missing or not a list, or whose `order` is given and not a list, or whose `widths` is given and not an
object, shows the invalid-input alert. Other keys are kept: `oncolumnstate` passes them on unchanged.

#### Properties

##### hidden

> `readonly` **hidden**: readonly `string`[]

The ids of the hidden columns. An id that names no column hides nothing, and a list that names every column
hides none, so a stored preference outlives a release that removed the one column a user kept. Hiding is a view
preference, not access control: leave a column a user must not see out of `columns`.

##### order?

> `readonly` `optional` **order?**: readonly `string`[] \| `null`

The display order after the sticky columns, a list of column ids; null or absent: the given order. Columns it does
not name follow in their given order; an id that names no column, and a column named again after its first place,
change nothing, so a stored order outlives a release that adds or removes a column.

##### widths?

> `readonly` `optional` **widths?**: `Readonly`\<`Record`\<`string`, `number`\>\> \| `null`

The column widths in CSS px, by column id. While it is given (an empty object included) and `oncolumnstate` is
given, the columns are resizable: each data column's header cell ends with a separator that Left, Right, Home and
End and a pointer drag resize, the table has a fixed layout and is as wide as its shown columns' widths together,
plus 40 px for each of the box column and the details column, which are 40 px wide with no separator, and every
cell's text wraps inside its cell. A column without an entry, or whose entry is not a finite number, is 150 px
wide; a width below 50 is drawn at 50, above 1000 at 1000. Entries of hidden columns are kept. Each chooser entry,
a hidden column's too, then holds "Narrower" and "Wider". Null or absent: the browser's layout, from the content,
and no separator or width buttons. The widths are set in the browser, as a strict content-security policy refuses
them in the markup: a server-rendered table that gives widths shows equal columns at the region's width until it
hydrates.

***

### DataTableFilterOption

One option of a categorical filter. Since 1.4.1, two options with one value are one choice, at the place of the first and with the
label of the last; two with one label are two choices. A value or a label of another type, as a server's list can hold
one, is read as text.

#### Properties

##### label

> `readonly` **label**: `string`

What the option shows; where nothing in it can be seen, the option shows its value.

##### value

> `readonly` **value**: `string`

What the filter state holds while the option is selected.

***

### DataTableMessages

Every fixed word of the table: the state messages, the live count, the sort words, the filter, search and column
words and the alert texts. The `messages` prop replaces any of the English defaults. `info` and `infoFiltered` are
the pager's keys: the live count says the pager's line with them where the table is given `pageInfo` (without it,
`rowCount`), so give them to both components (one object passed to both says the same line in both). The English
defaults are `defaultMessages` in `src/lib/messages.ts` (`dist/messages.js` in the installed package). A complete
translation typed as `DataTableMessages` must give every key, including `endOfTable` and `columnWidthValue`, both
added in 0.18.0; the `messages` prop takes any of the keys ([MessageOverrides](#messageoverrides)) and needs neither.

#### Extends

- `Pick`\<[`PaginationMessages`](#paginationmessages), `"info"` \| `"infoFiltered"`\>

#### Properties

##### badgeOptions

> `readonly` **badgeOptions**: (`filter`) => `string`

The visible words of a categorical filter's badge, called with the column's label and the selected options'
labels. For a hidden column the label is the one `hiddenColumn` gives.

###### Parameters

###### filter

`Readonly`\<\{ `label`: `string`; `options`: readonly `string`[]; \}\>

###### Returns

`string`

##### badgeText

> `readonly` **badgeText**: (`filter`) => `string`

The visible words of a text filter's badge, called with the column's label and the applied text. For a hidden
column the label is the one `hiddenColumn` gives.

###### Parameters

###### filter

`Readonly`\<\{ `label`: `string`; `text`: `string`; \}\>

###### Returns

`string`

##### cancel

> `readonly` **cancel**: `string`

The label of the button that stops a running load (`oncancel`).

##### clearFilter

> `readonly` **clearFilter**: (`words`) => `string`

The name of a badge's button, called with the badge's words.

###### Parameters

###### words

`string`

###### Returns

`string`

##### clearFilters

> `readonly` **clearFilters**: `string`

The label of the button that clears every applied filter.

##### columnMore

> `readonly` **columnMore**: `string`

The words of a chooser entry's icon button that opens the entry's line of rarer actions (`moveToStart`,
`moveToEnd`, and `narrower` and `wider` while the columns are resizable), one entry's line at a time; with the
label they are its name and `title`.

##### columnMoved

> `readonly` **columnMoved**: (`move`) => `string`

The words the status region adds once a move, by the chooser or a grip, shows in `columnState`, called with the
moved column's label, its new position (from 1) among all given columns, hidden ones included, as the chooser
lists them, and their count.

###### Parameters

###### move

`Readonly`\<\{ `count`: `number`; `label`: `string`; `position`: `number`; \}\>

###### Returns

`string`

##### columnResized

> `readonly` **columnResized**: (`resize`) => `string`

The words the status region adds once a press on the chooser's `narrower` or `wider` shows in `columnState`, called
with the column's label and its new width in CSS px. A separator announces its own value (`columnWidthValue`).

###### Parameters

###### resize

`Readonly`\<\{ `label`: `string`; `width`: `number`; \}\>

###### Returns

`string`

##### columns

> `readonly` **columns**: `string`

The label of the button that opens the column chooser, and the name of the chooser's dialog.

##### columnWidth

> `readonly` **columnWidth**: (`label`) => `string`

The name of a column's separator, which resizes it, called with the column's label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### columnWidthValue

> `readonly` **columnWidthValue**: (`width`) => `string`

The value a column's separator announces (`aria-valuetext`), called with the column's drawn width in CSS px. Its
bounds, 50 and 1000, stay plain numbers: ARIA gives them no text.

###### Parameters

###### width

`number`

###### Returns

`string`

##### detailsColumn

> `readonly` **detailsColumn**: `string`

The header of the details column (`detail`), hidden visually: the column holds each row's details button.

##### empty

> `readonly` **empty**: `string`

The body's message when the table is ready with no rows and neither its search nor a column filter applies.

##### emptyOption

> `readonly` **emptyOption**: `string`

The label of a categorical filter's option for "no value".

##### emptyPage

> `readonly` **emptyPage**: `string`

The body's message, in place of the two above, when the table is ready with no rows while the `total` of `pageInfo`
says there are some: the page lies past the last one, or the server gave none for it.

##### endOfTable

> `readonly` **endOfTable**: `string`

The words of the skip link's target at the end of the table: its accessible name, which a screen reader says where focus lands (it has no visible text).

##### failed

> `readonly` **failed**: `string`

The alert when the rows could not be loaded (status `'failed'`).

##### filterButton

> `readonly` **filterButton**: (`label`) => `string`

The name of a column's filter button, called with the column's label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### filterDialog

> `readonly` **filterDialog**: (`label`) => `string`

The name of a column's filter dialog, called with the column's label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### filterText

> `readonly` **filterText**: (`label`) => `string`

The visible label and the name of a text filter's field, called with the column's label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### findColumns

> `readonly` **findColumns**: `string`

The name of the column chooser's find field, shown while it lists more than 10 columns.

##### findOptions

> `readonly` **findOptions**: (`label`) => `string`

The name of a categorical filter's find field, called with the column's label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### hiddenColumn

> `readonly` **hiddenColumn**: (`label`) => `string`

A hidden column's label where the table names it: in its filter's badge and in the sort summary, called with the
label.

###### Parameters

###### label

`string`

###### Returns

`string`

##### info

> `readonly` **info**: (`range`) => `string`

The information line, called with the first and the last row shown (both 0 when the page holds no row) and the
total.

###### Parameters

###### range

`Readonly`\<\{ `first`: `number`; `last`: `number`; `total`: `number`; \}\>

###### Returns

`string`

###### Inherited from

[`PaginationMessages`](#paginationmessages).[`info`](#info-1)

##### infoFiltered

> `readonly` **infoFiltered**: (`unfilteredTotal`) => `string`

Added to the information line while the total differs from `unfilteredTotal`, called with `unfilteredTotal`.

###### Parameters

###### unfilteredTotal

`number`

###### Returns

`string`

###### Inherited from

[`PaginationMessages`](#paginationmessages).[`infoFiltered`](#infofiltered-1)

##### invalidInput

> `readonly` **invalidInput**: `string`

The one text of the alert for invalid input (props the table cannot show).

##### loading

> `readonly` **loading**: `string`

The status message while the rows load.

##### moveEarlier

> `readonly` **moveEarlier**: `string`

The words of a chooser entry's icon button that moves its column one place earlier; with the label they are its
name and `title`.

##### moveLater

> `readonly` **moveLater**: `string`

The words of a chooser entry's icon button that moves its column one place later; with the label they are its name
and `title`.

##### moveToEnd

> `readonly` **moveToEnd**: `string`

The words of a chooser entry's icon button that moves its column to the end in one press, last among the
columns that can move; with the label they are its name and `title`. The move is announced with `columnMoved`,
as a step is.

##### moveToStart

> `readonly` **moveToStart**: `string`

The words of a chooser entry's icon button that moves its column to the start in one press; with the label they
are its name and `title`. The start is that of the columns that can move: the sticky columns and the box column
stay in front, so the column comes first after them. The move is announced with `columnMoved`, as a step is.

##### narrower

> `readonly` **narrower**: `string`

The words of a chooser entry's icon button that makes its column one step narrower; with the label they are its
name and `title`.

##### noColumns

> `readonly` **noColumns**: `string`

The status message in the column chooser while its find field matches no column.

##### noMatch

> `readonly` **noMatch**: `string`

The body's message when the table is ready with no rows while its search or a column filter applies.

##### noOptions

> `readonly` **noOptions**: `string`

The status message in place of a categorical filter's options while its find field matches none.

##### pressEnter

> `readonly` **pressEnter**: `string`

The hint under the search field and a text filter's field while `searchOnEnter` is set.

##### reset

> `readonly` **reset**: `string`

The label of the button that asks the application to restore the order and the filters (`onreset`).

##### retry

> `readonly` **retry**: `string`

The label of the button that loads again (`onretry`).

##### rowCount

> `readonly` **rowCount**: (`count`) => `string`

The live count that announces the rows shown, called with their number.

###### Parameters

###### count

`number`

###### Returns

`string`

##### searchLabel

> `readonly` **searchLabel**: `string`

The visible label and the name of the global search field.

##### searchPlaceholder

> `readonly` **searchPlaceholder**: `string`

The global search field's placeholder text; default `""`, no placeholder. The label stays the field's name, and a
text filter's field never shows it.

##### selectPage

> `readonly` **selectPage**: `string`

The name of the box in the box column's header, which selects or clears the rows on the page (`onselectpage`).

##### skipTable

> `readonly` **skipTable**: `string`

The link before the table's other controls that moves focus past the table, shown only while focused.

##### sortableHint

> `readonly` **sortableHint**: `string`

Added to the caption while a shown column is sortable: says that the column names that are buttons sort.

##### sortDescription

> `readonly` **sortDescription**: (`state`) => `string`

The description of a sort button, called with the column's direction (null: not sorted), its rank (null unless two
or more columns are sorted) and `multiSort`, false only where the table's `multiSort` is: a translation then leaves
out what it says of Shift, as the default does.

###### Parameters

###### state

`Readonly`\<\{ `direction`: [`SortDirection`](#sortdirection) \| `null`; `multiSort`: `boolean`; `rank`: `number` \| `null`; \}\>

###### Returns

`string`

##### sortRank

> `readonly` **sortRank**: (`rank`) => `string`

The rank shown beside a sorted column's name while two or more columns are sorted, called with the rank.

###### Parameters

###### rank

`number`

###### Returns

`string`

##### sortSummary

> `readonly` **sortSummary**: (`summary`) => `string`

The whole order in words, shown before the table while a column of the order is hidden, called with the order's
entries, the lead first. The default writes each column by its `displayLabel`, so a reworded `hiddenColumn` reads
the same here as in the badges; its other words ("Sort:", "ascending", "descending", "then") are its own, so a
translation replaces this function, which gets each column's `label` and `hidden` too, to place the mark where its
language wants it.

###### Parameters

###### summary

`Readonly`\<\{ `entries`: readonly [`DataTableSortSummaryEntry`](#datatablesortsummaryentry)[]; \}\>

###### Returns

`string`

##### stillLoading

> `readonly` **stillLoading**: `string`

Added to the status message once a load or a busy refresh has shown its progress indicator for 5 seconds (the
indicator shows after 1 second), while it still runs.

##### stopped

> `readonly` **stopped**: `string`

The message when the user stopped the load (status `'stopped'`).

##### textHiddenCharacter

> `readonly` **textHiddenCharacter**: `string`

The refusal of a search or filter text that holds a control character.

##### textTooLong

> `readonly` **textTooLong**: (`maxLength`) => `string`

The refusal of a search or filter text longer than `maxLength`, called with `maxLength`.

###### Parameters

###### maxLength

`number`

###### Returns

`string`

##### unreadable

> `readonly` **unreadable**: `string`

The text of a cell whose column's `value` threw for the row.

##### unreadableRow

> `readonly` **unreadableRow**: `string`

The text of the row under a row for which `isUnreadable` gives true.

##### wider

> `readonly` **wider**: `string`

The words of a chooser entry's icon button that makes its column one step wider; with the label they are its name
and `title`.

***

### DataTablePageInfo

Where the rows shown stand among all rows: the numbers of the pager's information line (`PaginationProps`), checked
as the pager checks them. `offset`, `total` and `unfilteredTotal` are whole numbers of 0 or more, `limit` one of 1 or
more (each a safe integer); an `offset` past `total` is allowed, as the pager allows it.

#### Properties

##### limit

> `readonly` **limit**: `number`

The page size.

##### offset

> `readonly` **offset**: `number`

Where the shown page starts, a row index.

##### total

> `readonly` **total**: `number`

The row count the pages cover.

##### unfilteredTotal?

> `readonly` `optional` **unfilteredTotal?**: `number` \| `null`

The row count before filtering; null (from a JSON answer) is taken as not given.

***

### DataTableProps

The props of `DataTable`. The table shows the rows, the order and the filters it is given and never sorts or
filters the rows itself; the application (or the connection helper) answers each callback.

#### Type Parameters

##### Row

`Row`

#### Properties

##### actions?

> `optional` **actions?**: `Snippet`\<\[\]\>

Rendered after `heading`: the application's own actions.

##### busy?

> `optional` **busy?**: `boolean`

A newer answer is on its way while the rows shown stay; default false. Set it while an answer is on its way, or the
table announces the rows it still shows: the live count speaks 400 ms after a change of the query.

##### caption

> **caption**: `string`

The table's caption, which names it.

##### cellBorders?

> `optional` **cellBorders?**: `boolean` \| `null`

A border in `--sdt-border` between the columns of the header, body and footer cells, so that with the row dividers
and the header's rule each side two cells share has one; default false. Null or undefined is the default; any
value but a boolean shows the invalid-input alert.

##### cellClass?

> `optional` **cellClass?**: ((`context`) => `string` \| `null` \| `undefined`) \| `null`

Classes for a body cell (`td`, or `th` for a row header), after the column's `class`: a string, or undefined or
null for none. `column` is the column definition given. Called, and held to the same rules, as `rowClass`; not
called for the cells of a hidden column, which are not drawn (a column state that hides every column hides
none).

##### columns

> **columns**: readonly [`DataTableColumn`](#datatablecolumn)\<`Row`\>[]

The columns, in this order, the sticky ones first.

##### columnState?

> `optional` **columnState?**: [`DataTableColumnState`](#datatablecolumnstate) \| `null`

The application's column state: the columns it hides, their order and their widths (`DataTableColumnState`). Null or
absent: every column shows, in the given order, and none is resizable. The table shows the state it is given and
never changes it itself. Give a plain object: of one whose fields are getters, as the `$state` fields of a class are,
the next state in `oncolumnstate` lacks fields that did not change, such as the widths.

##### criteria?

> `optional` **criteria?**: `Snippet`\<\[\]\>

The application's own criteria controls: between the filter badges and "Clear column filters"; shown also while
the invalid-input alert shows.

##### density?

> `optional` **density?**: [`DataTableDensity`](#datatabledensity) \| `null`

The cells' padding: `'normal'`, the default, or `'compact'`, which gives the header, body and footer cells
`--sdt-compact-cell-padding-inline` and `--sdt-compact-cell-padding-block` instead of the normal padding. Null or
undefined is the default; any other value shows the invalid-input alert.

##### detail?

> `optional` **detail?**: `Snippet`\<\[\{ `row`: `Row`; \}\]\> \| `null`

The details of a row, rendered in a detail row under it while its id is in `expanded`; null or absent: no child
rows. While it is given the table shows a leading column, after the box column, with one disclosure button per row,
named by `detailName`; `detailName` and `onexpand` are required with it, and a `detail` that is not a snippet shows
the invalid-input alert; the types leave `detailName` and `onexpand` optional (see `selection`). The table opens no row itself: a row opens only once `expanded`, set from `onexpand`,
holds its id. The table does not catch what `detail` throws: wrap the table in a `<svelte:boundary>` of your own.

##### detailName?

> `optional` **detailName?**: (`context`) => `string`

The accessible name of the row's details button, for example `'Details for ' + row.name`. Called for the rows
given while `detail` is given, and again, more than once per row, when the row is a new object or reactive state
it reads changes; it must only read, and give the same answer for the same row and state. For a text in which
nothing can be seen or where it throws, the button is named by the row's id.

###### Parameters

###### context

###### row

`Row`

###### Returns

`string`

##### expanded?

> `optional` **expanded?**: readonly (`string` \| `number`)[] \| `null`

The ids of the rows whose details are open; null or absent: none. An id on no row of the page opens nothing and
is kept; 1 and "1" are the same id. A value that is not a list, or an entry that is neither a string nor a finite
number (a row object in place of its id), shows the invalid-input alert. The table shows the open rows it is given
and never changes them itself.

##### filters?

> `optional` **filters?**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\> \| `null`

The filters the server applied, by column id; null or absent: none. A selected value that no option of a categorical
filter has is offered as a choice of its own, after the options and in the order of `selected`, with the value as its
label (an empty one: the word `emptyOption` of `messages`; one in which nothing can be seen: the numbers of its characters,
such as `U+200B`); it goes once it is not selected and the dialog is
closed. So a filter whose options are not loaded yet, or no longer list the value, shows what is selected. An entry
for a column without a filter or of the other kind, and a `selected` that is not a list of texts,
show the invalid-input alert.

##### getRowId

> **getRowId**: (`context`) => `string` \| `number`

The row's id: a string or a finite number, unique among the rows; 1 and "1" are the same id.

###### Parameters

###### context

###### row

`Row`

###### Returns

`string` \| `number`

##### heading?

> `optional` **heading?**: `Snippet`\<\[\]\>

Rendered first after the "Skip past table" link, above the search field and the toolbar: the application's heading
for the table.

##### hover?

> `optional` **hover?**: `boolean` \| `null`

The data row under the pointer shows the hover surface (`--sdt-hover`), where the device can hover; default
true. Null or undefined is the default; any value but a boolean shows the invalid-input alert.

##### isUnreadable?

> `optional` **isUnreadable?**: (`context`) => `boolean`

Whether a search, a filter or the sort could not read the row, as `createLocalSource` finds out (its `table` holds this
prop): where true, a line right under the row says so, in the words of `messages.unreadableRow`.

###### Parameters

###### context

###### row

`Row`

###### Returns

`boolean`

##### maxLength?

> `optional` **maxLength?**: `number`

The longest text a filter field or the search field accepts, in code points; a whole number, 1 or more; default
255. Above 510 a text can hold more than the 255 words that `createLocalQuery` and `createLocalSource` read; they
refuse it.

##### messages?

> `optional` **messages?**: [`MessageOverrides`](#messageoverrides)\<[`DataTableMessages`](#datatablemessages)\>

Replaces any of the English defaults; an entry that is undefined, null, not of its default's type or a blank text
keeps the default. A function's call that returns undefined, null or not a text gives that call's default; an
empty text is kept as your choice, except where it would be an accessible name or a control's or an alert's only
text (a button's, a field's, an option's, an alert's), which is never empty.

##### multiSort?

> `optional` **multiSort?**: `boolean`

`false`: a press sorts by one column only, with Shift as without it, and the sort buttons' descriptions no longer
name Shift. A `sort` of two or more columns, as a server's default order can be, is still shown as given. Any other
value: Shift with a press adds a column to the sort. Since 1.8.0.

##### oncancel?

> `optional` **oncancel?**: () => `void`

Called with no argument on a press of "Cancel", which shows beside the status message while the still-loading
text shows, a busy refresh included; the table stops nothing itself and ignores what this returns.

###### Returns

`void`

##### oncolumnstate?

> `optional` **oncolumnstate?**: (`next`) => `void`

Called with the whole next column state when the user changes it; the button "Columns", which opens the column
chooser, shows while this is given and no invalid-input alert shows. While it is given, each header cell of a column
that is not `sticky` also holds a grip. A press on a column's checkbox in the chooser gives `columnState` with that column's id added to `hidden`,
or every occurrence of it removed; the box of the last shown column calls nothing. The other keys of `columnState`,
and ids that name no column, are passed on as given, the same objects, not copies. The table shows the change only
once `columnState` changes, and a second press before that builds on `columnState` as the table applies it, not on
the first press: set `columnState` at once, before any saving that takes time. While `hidden` names every column,
which hides none, a press on a box builds on every column shown: only the ids that name no column are kept. A press
on an entry's "Move to start", "Move earlier", "Move later" or "Move to end" gives `columnState` with `order`
listing every given column once, in the order shown after the move, and no other id; `hidden` and the other keys
are passed on as given. "Move to start" and "Move earlier" of the first entry, and "Move later" and "Move to end"
of the last, call nothing. A drag of a header cell's grip, by mouse, pen or touch, released over another column's
header cell or one of its cells, or a drag of an entry's grip released over another entry, gives the same with the
dragged column in that column's place; a release anywhere else, Escape during the drag or a cancelled pointer calls nothing. That
Escape goes no further than the grip: a `keydown` listener on the document or around the table does not see it,
unless it listens in the capture phase. The grip is no Tab stop and hidden from assistive technology: the chooser's
buttons are the keyboard and screen-reader way. While `columnState.widths` is given, Left, Right, Home and End on a
column's separator give `columnState` with that column's next width, within 50 and 1000, in `widths` (Left widens
in a right-to-left table), and nothing when the width would not change; the other keys and entries are passed on
as given. With Alt, Ctrl or Meta held, a key is left to the browser. A press on a chooser entry's "Narrower" or
"Wider" gives the same with that column's width one step of 10 narrower or wider, and nothing at the bound. A drag
of a separator, by mouse, pen or touch, gives the same once, on the release, with the width there in whole px,
wherever the pointer is; nothing when the width is the one the drag started at, after Escape during the drag (which
goes no further than the separator, as for the grip) or after a cancelled pointer. During the drag the column is
drawn at the dragged width, and after it at the width `columnState` gives; a key on a separator gives nothing
during a pointer drag. A `columnState` that hides the dragged column ends a drag of its grip or separator with no
call, and one that changes `order` may end it the same way (when that column's header cell moves); hiding another
column ends no drag.

###### Parameters

###### next

[`DataTableColumnState`](#datatablecolumnstate)

###### Returns

`void`

##### onexpand?

> `optional` **onexpand?**: (`next`) => `void`

Called once on a press of a row's details button, with the whole next `expanded` list: a new list holding the
entries as given, with the row's id, as `getRowId` gave it, added at the end, or with every entry that is the same
id left out while the row's details are open. The table shows the change only once `expanded` changes.

###### Parameters

###### next

(`string` \| `number`)[]

###### Returns

`void`

##### onfilters?

> `optional` **onfilters?**: (`next`) => `void`

Called with the whole next `filters` record on each change of a column filter: a new object with the other
entries as given and the changed column's state, or no key for that column while its state applies nothing (a
blank text, an empty selection, a pressed badge); `{}` on a press of "Clear column filters". Required while any
column has a filter. The record is built on the `filters` given at the change: set `filters` to it at once, before
any saving that takes time, or a second change made before `filters` answers builds on the record without the
first (the presses in one categorical filter's open dialog excepted: each builds on the one before).

###### Parameters

###### next

`Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\>

###### Returns

`void`

##### onpointrow?

> `optional` **onpointrow?**: (`rowId`) => `void`

Called with the id, as `getRowId` gives it, of the row the user now points at, or null for none, to show the same
record in a second view (a map, a chart, a graph). It is the row under a mouse or a pen or the row that holds
visible keyboard focus (`:focus-visible`), whichever moved last, and the other when that one ends; a row's details
row counts as its row. A touch is no pointer here (only
the focus a tap gives a text field in a cell counts), so let nothing depend on the call. It is called once for each
change of that id, never twice in a row with the same one, and not only on a user's move: also when rows move under
a pointer that rests and moved last, with null once the row is no longer drawn (or, since 1.5.0, the next row
where focus moves on to it), and with null when the table is removed while a row
is pointed at. Before 1.4.1 the row under a resting mouse always came first. The table itself changes nothing: to mark the row pointed at in the second view, set `pointedRow`.
Focus that comes back to the control that had it last, as when the window comes to the front, is no move.
Two limits: content of a cell that stops the propagation of the pointer or focus events hides them, and when a
focused control is removed from a row that stays, Firefox and WebKit tell only at the next pointer or focus event.

###### Parameters

###### rowId

`string` \| `number` \| `null`

###### Returns

`void`

##### onreset?

> `optional` **onreset?**: () => `void`

Called with no argument on a press of "Reset table"; the button shows while this is given and a column is
sortable or offers a filter (applied or not). In a table with only a search it shows while an alert stands in
place of the search field. It never shows with an invalid-input alert but one about a prop checked
after the columns: the status, the rows, their ids or `pageInfo`, or the sort, filters, search, search delay,
maximum length, column state, selection, details, classes, alignment, footer, density, variants or sticky
offset.

###### Returns

`void`

##### onretry?

> `optional` **onretry?**: () => `void`

Called with no argument on a press of "Try again", which shows while the status is stopped or failed and the
input is valid; the table ignores what this returns.

###### Returns

`void`

##### onsearch?

> `optional` **onsearch?**: (`text`) => `void`

Called with the search text; the search field shows while this is given and the input is valid.

###### Parameters

###### text

`string`

###### Returns

`void`

##### onsearchsettings?

> `optional` **onsearchsettings?**: (`next`) => `void`

Called with the whole next settings record, every option's id with its value, when the user chooses in a select;
the select shows `searchSettings` again until it changes, so a change the application ignores shows nothing it did
not apply. The record is built on the `searchSettings` given at the choice: set `searchSettings` to it at once, as
the connection helper does, or a choice in a second select before that builds on the record without the first.
Text typed in the search field and not applied yet stays as it is.

###### Parameters

###### next

`Readonly`\<`Record`\<`string`, `string`\>\>

###### Returns

`void`

##### onselectpage?

> `optional` **onselectpage?**: (`selected`) => `void`

Called once on a press of the header box: false while every selectable row on the page is selected, true
otherwise. With no selectable rows on the page the box calls nothing.

###### Parameters

###### selected

`boolean`

###### Returns

`void`

##### onselectrow?

> `optional` **onselectrow?**: (`event`) => `void`

Called once on a press of a row's box, with the row's id and the box's next state, and `range: true` when Shift
was held. A press on the box of a row that `isSelectable` refuses, or on the row outside its box, calls nothing.

###### Parameters

###### event

[`DataTableSelectRowEvent`](#datatableselectrowevent)

###### Returns

`void`

##### onsort?

> `optional` **onsort?**: (`next`) => `void`

Called with the whole next order on a sort press; required while any column is sortable.

###### Parameters

###### next

[`DataTableSortEntry`](#datatablesortentry)[]

###### Returns

`void`

##### orderColumn?

> `optional` **orderColumn?**: `boolean` \| `null`

The body cells of each sorted column show the sorted-column surface of the column's rank in the order:
`--sdt-sorted-1` for the lead column, `--sdt-sorted-2` for the second, `--sdt-sorted-3` for the third and later;
header cells are not painted. A column hidden from view keeps its place in the order, so the next shown column
may show rank 2. A selected row, and with `hover` the row under the pointer where the device can hover, shows
its own surface over it.
Default false; null or undefined is the default; any value but a boolean shows the invalid-input alert.

##### pageInfo?

> `optional` **pageInfo?**: [`DataTablePageInfo`](#datatablepageinfo) \| `null`

Where the rows shown stand among all rows: the four numbers the pager is given. The live count then speaks the
pager's line in place of the row count ("0 to 0" where `rows` is empty: give the pager `emptyPage` then, so that both say
the same), also after a change of the page or the page size; a new total
with no change of the query empties it until the next one, so a total that changes by itself is not spoken (set
`busy` while an answer is on its way, or its new total is held unspoken too). Null or
undefined: not given. Not of its type: the fault `pageInfoInvalid`. Other keys are not read, so the
pager's own props object may be passed.

##### panels?

> `optional` **panels?**: `Snippet`\<\[\]\>

The application's own panels: after the toolbar and before the status line, in every state.

##### pointedRow?

> `optional` **pointedRow?**: `string` \| `number` \| `null`

The id of one row to draw as if the pointer were over it, for a record pointed at in a second view: the hover
surface (`--sdt-hover`), also where `hover` is false or the device cannot hover; a selected row keeps its selected
surface. Compared as text, as row ids are. It scrolls to nothing and turns no page: an id that is not on the page
draws nothing. Null or absent: none.

##### regionLabel

> **regionLabel**: `string`

The name of the scrolling region that holds the table; `caption` names the table itself. Give it the caption's text
unless the page has a reason to name the region differently, and leave out the words "table" and "region": a screen
reader says the role itself. Entering the test site's table, NVDA 2026.3 with Firefox 159.0 said "Orders table,
region, Orders, table, with 26 rows and 3 columns, caption, Orders". That site names the region "Orders table" and
the caption "Orders", two different texts so that its tests can tell the names apart. Only "Orders table, region"
comes from this name; the rest is NVDA reading the captioned table (inferred from that one page).

##### rowClass?

> `optional` **rowClass?**: ((`context`) => `string` \| `null` \| `undefined`) \| `null`

Classes for a body row's `tr`, beside the table's own: a string, or undefined or null for none. Called again, and
more than once per row, when the row is a new object or reactive state it reads changes; it must only read, and
give the same answer for the same row and state. A result of another type is read as text; where it throws,
there is no class.

##### rows

> **rows**: readonly `Row`[]

The rows to show, in this order; every row is drawn, with no virtualisation (proved up to 1000 rows). In the
browser, more than 250 rows whose ids are not drawn yet (a mount or a new page) are added in parts: the first 100
at once, then 250 more after each frame, or after 100 ms in a hidden page, which gets no frames. Rows already
drawn keep their elements, and the row count, the header box and the detail rows speak for every row given. A list
changed in place (a `push`, `unshift` or `splice` on your own `$state` list) is drawn as a new list is. A
table rendered on the server holds every row. Code that reads every row right after such a change waits for the
parts: in a test with fake timers, run them with an async call (`await vi.runAllTimersAsync()`), as each part's
timer starts in a microtask; otherwise wait until the table holds as many rows as you gave
(`waitFor`, `expect.poll`); the last row can be there before the others, where the rows before it are new.

##### search?

> `optional` **search?**: `string` \| `null`

The applied global search; null or absent: none.

##### searchDelay?

> `optional` **searchDelay?**: `number`

Milliseconds of typing pause before a filter field or the search field emits; a whole number, 0 or more; default
400.

##### searchOnEnter?

> `optional` **searchOnEnter?**: `boolean`

A text filter's field and the search field emit only on Enter, not after a pause; default false.

##### searchOptions?

> `optional` **searchOptions?**: readonly [`DataTableSearchOption`](#datatablesearchoption)[] \| `null`

The search options the user chooses beside the search field, such as matching the words or the meaning: one
labelled select per option, after the search field, with one entry per choice; null, absent or an empty list: none.
Give an option only where the server supports it, so the table shows no control the server cannot answer (the
connection helper's `searchOptions` passes them on). Options that are not a list, an option id given twice, a
choice value given twice within one option, fewer than two choices or a blank label show the invalid-input alert, and so does a list with an
option while `onsearchsettings` is not given. They show where the search field does.

##### searchSettings?

> `optional` **searchSettings?**: `Readonly`\<`Record`\<`string`, `string`\>\> \| `null`

The applied search settings, by option id: each select shows its option's entry, or the option's first choice for
none or a value that is no choice of it; an entry that names no option is ignored. Null or absent: every option at
its first choice. Not a record of texts: the invalid-input alert.

##### selection?

> `optional` **selection?**: [`DataTableSelection`](#datatableselection)\<`Row`\> \| `null`

The application's row selection; null or absent: no box column. While it is given the table shows a first column
of boxes: one per row, and one in the header for the selectable rows on the page (`isSelectable`), checked while
all of them are selected, mixed while some are, and `aria-disabled` while there are none. `onselectrow` and
`onselectpage` are required with it; a selection that is not an object or lacks either function shows the
invalid-input alert. The types leave the set optional, so spreads and wrapping components compose; the alert and
its console line find a half-given one.

##### sort?

> `optional` **sort?**: readonly [`DataTableSortEntry`](#datatablesortentry)[] \| `null`

The order the server applied, the lead first; null or absent: no order.

##### status?

> `optional` **status?**: [`DataTableStatus`](#datatablestatus)

Where the rows stand; default `'ready'`.

##### stickyHeader?

> `optional` **stickyHeader?**: `boolean` \| `"region"` \| `null`

The header row sticks below the top of the viewport while the document scrolls its rows under it:
the region then scrolls nothing itself, so a wide table scrolls the page sideways. It sticks only while
`stickyTop` plus its height is at most 30 % of the viewport's height. No ancestor of the table may set `overflow`
other than `visible` or `clip`; in a development build a console warning names the nearest one that does. A table
wider than its container then overflows it and paints over what lies beside it, so give it a container that can
grow, or no neighbour in its row. The table becomes a stacking context, so a positioned element in a cell that is
not in the top layer stays inside it; the header row takes the body's surface, which hides a background set on
`thead` (one on the row or a cell still shows). It sticks only in a browser: where `ResizeObserver` or
`matchMedia` is missing (a jsdom test, a server render until hydration) it does not. A control inside the component
that receives keyboard focus under the bar, the stuck header or a sticky column is scrolled clear of them. Default
false; null or undefined is the default; any value but a boolean or `'region'` shows the invalid-input alert.

`'region'`, since 1.5.0: the table scrolls in its own region instead, in both directions, and the header row sticks
to the region's top while it takes at most half of the region's height; `stickyTop` is then ignored. Give the
component's root (the class `sdt`) a `max-block-size` or a `block-size` in your stylesheet: without one the region
is as tall as its table. What stands above the region lies in an element of its own there (`sdt-above`). Once the
rows of a new page (seen only with `pageInfo`), page size, sort, filter or search are drawn, the region goes back
to its top, unless focus is in a row. An ancestor's `overflow` does not matter there. Choose it for good: a change to
or from `'region'` draws the table and its controls anew, so a text typed and not applied yet goes, and so does focus.

##### stickyTop?

> `optional` **stickyTop?**: `number` \| `null`

The distance in CSS px from the viewport's top at which the sticky header sticks: the height of the application's
fixed bar; ignored with `stickyHeader` `'region'`. Default 0; null or undefined is the default; any value but a
finite number of 0 or more shows the invalid-input alert.

##### striped?

> `optional` **striped?**: `boolean` \| `null`

Every other data row, from the first, shows the stripe surface (`--sdt-stripe`); default true. Null or undefined
is the default; any value but a boolean shows the invalid-input alert.

***

### DataTableQuery

A query over a table's rows: the order, the filters and the search the table applies, and the page the pager shows.
The connection helper and the local data source read it in this shape. A field left out takes its default. Filters that
are no plain object (`null`, a `Map`, a promise) are refused: read as none, they would show more rows.

#### Properties

##### filters?

> `readonly` `optional` **filters?**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\>

The applied filter of each column, by column id; default none.

##### limit

> `readonly` **limit**: `number`

The page size.

##### offset?

> `readonly` `optional` **offset?**: `number`

Where the page starts, a row index; default 0.

##### search?

> `readonly` `optional` **search?**: `string`

The global search text; default `""`.

##### sort?

> `readonly` `optional` **sort?**: readonly [`DataTableSortEntry`](#datatablesortentry)[]

The order, the lead first; default none.

***

### DataTableQueryProps

The props of `DataTable` that carry the rows and the applied query (order, filters, search) and take its changes,
for a helper that holds the query. It leaves out the loading state (`status`, `busy`, `oncancel`, `onretry`) and
`searchDelay`, which a helper adds as fits its source (the connection helper's `table` adds the first four and
`pageInfo`, the local data source's `status`, `busy`, `searchDelay` and `pageInfo`). Spread the set onto the table
(`{...source.table}`), or pass each to the table's prop of the same name, beside the application's own (columns,
caption and the rest). Write the spread first: a prop after it overrides the set's value, and the spread overrides
a prop before it.

#### Extends

- `Readonly`\<`Pick`\<[`DataTableProps`](#datatableprops)\<`Row`\>, `"rows"`\>\>

#### Type Parameters

##### Row

`Row`

#### Properties

##### filters

> `readonly` **filters**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\>

The applied filters, by column id.

##### onfilters

> `readonly` **onfilters**: (`next`) => `void`

Takes the next filters.

###### Parameters

###### next

`Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\>

###### Returns

`void`

##### onreset

> `readonly` **onreset**: () => `void`

Restores the initial order and clears the filters and the search.

###### Returns

`void`

##### onsearch

> `readonly` **onsearch**: (`text`) => `void`

Takes the next search text.

###### Parameters

###### text

`string`

###### Returns

`void`

##### onsort

> `readonly` **onsort**: (`next`) => `void`

Takes the next order.

###### Parameters

###### next

[`DataTableSortEntry`](#datatablesortentry)[]

###### Returns

`void`

##### rows

> `readonly` **rows**: readonly `Row`[]

The rows to show, in this order; every row is drawn, with no virtualisation (proved up to 1000 rows). In the
browser, more than 250 rows whose ids are not drawn yet (a mount or a new page) are added in parts: the first 100
at once, then 250 more after each frame, or after 100 ms in a hidden page, which gets no frames. Rows already
drawn keep their elements, and the row count, the header box and the detail rows speak for every row given. A list
changed in place (a `push`, `unshift` or `splice` on your own `$state` list) is drawn as a new list is. A
table rendered on the server holds every row. Code that reads every row right after such a change waits for the
parts: in a test with fake timers, run them with an async call (`await vi.runAllTimersAsync()`), as each part's
timer starts in a microtask; otherwise wait until the table holds as many rows as you gave
(`waitFor`, `expect.poll`); the last row can be there before the others, where the rows before it are new.

###### Inherited from

`Readonly.rows`

##### search

> `readonly` **search**: `string`

The applied global search text.

##### sort

> `readonly` **sort**: readonly [`DataTableSortEntry`](#datatablesortentry)[]

The applied order, the lead first.

***

### DataTableSearchChoice

One choice of a search option: the value the application's server reads, and the words the user reads.

#### Properties

##### label

> `readonly` **label**: `string`

The choice's words, shown to the user; not blank.

##### value

> `readonly` **value**: `string`

The value held in the search settings and handed to the application's `send`; unique within its option.

***

### DataTableSearchOption

A search option the user chooses beside the search field, such as matching the words or the meaning: an `id`, its
words and at least two choices, the first the default. Declare an option only where the server supports it (search
by meaning only where the server has it): the table shows no control for an option it is not given.

#### Properties

##### choices

> `readonly` **choices**: readonly [`DataTableSearchChoice`](#datatablesearchchoice)[]

Its choices, at least two, the first the default; each value once.

##### id

> `readonly` **id**: `string`

The option's key in the search settings; unique among the options.

##### label

> `readonly` **label**: `string`

The option's words, the label of its control; not blank.

***

### DataTableSelection

The application's row selection, which the table shows in a first column of boxes. The application owns the
selected set, across pages, and the anchor of a range; the table only asks it.

#### Type Parameters

##### Row

`Row`

#### Properties

##### isSelectable?

> `readonly` `optional` **isSelectable?**: (`context`) => `boolean`

Whether the row can be selected; absent or null: every row can. Called as `isSelected`, with `{ row }`, and its
value read by truthiness: `undefined` refuses, a Promise allows. A refused row's box stays a Tab stop with
`aria-disabled`, shows what `isSelected` says and emits nothing when pressed; `name` can say why it is refused.
The header box speaks for the selectable rows on the page only, so `onselectpage(false)` never asks to clear a
refused row, and the application adds no refused row on `onselectpage(true)` or a range. It shapes the boxes,
not what the application accepts: a server still checks the ids it is sent. Where it throws, the row cannot be
selected. A value given that is not a function shows the invalid-input alert.

###### Parameters

###### context

###### row

`Row`

###### Returns

`boolean`

##### isSelected

> `readonly` **isSelected**: (`context`) => `boolean`

Whether the row is selected, which its box shows; a value that is not a boolean is read as true or false. Called
for the rows given, again when they or reactive state it reads change; it must only read. Where it throws,
the box is disabled.

###### Parameters

###### context

###### row

`Row`

###### Returns

`boolean`

##### name

> `readonly` **name**: (`context`) => `string`

The accessible name of the row's box, for example `'Select row ' + row.name`. Called as `isSelected`; for a text in
which nothing can be seen or where it throws, the box is named by the row's id.

###### Parameters

###### context

###### row

`Row`

###### Returns

`string`

***

### DataTableSelectRowEvent

What a press on a row's box asks for: the row, by its id, and the state its box should take.

#### Properties

##### range?

> `readonly` `optional` **range?**: `true`

Present, and true, when Shift was held: the application selects or clears from its anchor to this row. Absent
otherwise.

##### rowId

> `readonly` **rowId**: `string` \| `number`

The row's id, as `getRowId` gave it.

##### selected

> `readonly` **selected**: `boolean`

The box's next state: the opposite of what the box shows, which is what `isSelected` said for the row.

***

### DataTableSortEntry

One entry of the sort order; the order lists the lead column first.

#### Extended by

- [`DataTableSortSummaryEntry`](#datatablesortsummaryentry)

#### Properties

##### direction

> `readonly` **direction**: [`SortDirection`](#sortdirection)

The column's direction.

##### id

> `readonly` **id**: `string`

The id of the sorted column.

***

### DataTableSortSummaryEntry

One entry of the order as the sort summary states it (`sortSummary`): the order's entry and its column's words.

#### Extends

- [`DataTableSortEntry`](#datatablesortentry)

#### Properties

##### direction

> `readonly` **direction**: [`SortDirection`](#sortdirection)

The column's direction.

###### Inherited from

[`DataTableSortEntry`](#datatablesortentry).[`direction`](#direction)

##### displayLabel

> `readonly` **displayLabel**: `string`

The label as the table writes the column: `hiddenColumn(label)` while it is hidden, `label` otherwise.

##### hidden

> `readonly` **hidden**: `boolean`

Whether the column is hidden.

##### id

> `readonly` **id**: `string`

The id of the sorted column.

###### Inherited from

[`DataTableSortEntry`](#datatablesortentry).[`id`](#id-1)

##### label

> `readonly` **label**: `string`

The column's label, as given.

***

### PageSizeMessages

Every fixed word of `PageSize`. The keys are the pager's, so one object passed to both components shows the same
label and options in both. `invalidInput` has its own default here, which names the select, not the page
navigation; an `invalidInput` given replaces it, so one object passed to both shows the same alert text in both, as
with [DataTableMessages](#datatablemessages): pass each its own text to tell them apart. The English defaults are
`defaultPageSizeMessages` in `src/lib/messages.ts` (`dist/messages.js` in the installed package).

#### Extends

- `Pick`\<[`PaginationMessages`](#paginationmessages), `"sizeLabel"` \| `"sizeOption"`\>

#### Properties

##### invalidInput

> `readonly` **invalidInput**: `string`

The one text of the alert for invalid input (props the select cannot show).

##### sizeLabel

> `readonly` **sizeLabel**: `string`

The label of the page-size select.

###### Inherited from

[`PaginationMessages`](#paginationmessages).[`sizeLabel`](#sizelabel-1)

##### sizeOption

> `readonly` **sizeOption**: (`size`) => `string`

The text of a page-size option, called with the size.

###### Parameters

###### size

`number`

###### Returns

`string`

###### Inherited from

[`PaginationMessages`](#paginationmessages).[`sizeOption`](#sizeoption-1)

***

### PageSizeProps

The props of `PageSize`, the pager's page-size select on its own.

#### Properties

##### limit

> **limit**: `number`

The page size; one of `sizes`, or the alert shows.

##### messages?

> `optional` **messages?**: [`MessageOverrides`](#messageoverrides)\<[`PageSizeMessages`](#pagesizemessages)\>

Replaces any of the English defaults; an entry that is undefined, null, not of its default's type or a blank text
keeps the default. A function's call that returns undefined, null or not a text gives that call's default; an
empty text is kept as your choice, except where it would be an accessible name or a control's or an alert's only
text (a button's, a field's, an option's, an alert's), which is never empty.

##### onsize

> **onsize**: (`size`) => `void`

Called with the size chosen.

###### Parameters

###### size

`number`

###### Returns

`void`

##### sizes

> **sizes**: readonly `number`[]

The page sizes offered; empty: no select (an invalid `limit` still shows the alert).

***

### PaginationMessages

Every fixed word of the pager: the step names, the page and size words, the information line and the alert text.
The keys are the pager's own: `invalidInput`, `info` and `infoFiltered` are also keys of [DataTableMessages](#datatablemessages)
(the table's live count says this line where it is given `pageInfo`), so one object passed to both components shows
the same alert text and line in both; pass each its own `invalidInput` to tell the alerts apart. The English
defaults are `defaultPagerMessages` in `src/lib/messages.ts` (`dist/messages.js` in the installed package).

#### Properties

##### firstPage

> `readonly` **firstPage**: `string`

The name of the step to the first page.

##### info

> `readonly` **info**: (`range`) => `string`

The information line, called with the first and the last row shown (both 0 when the page holds no row) and the
total.

###### Parameters

###### range

`Readonly`\<\{ `first`: `number`; `last`: `number`; `total`: `number`; \}\>

###### Returns

`string`

##### infoFiltered

> `readonly` **infoFiltered**: (`unfilteredTotal`) => `string`

Added to the information line while the total differs from `unfilteredTotal`, called with `unfilteredTotal`.

###### Parameters

###### unfilteredTotal

`number`

###### Returns

`string`

##### invalidInput

> `readonly` **invalidInput**: `string`

The one text of the alert for invalid input (props the pager cannot show).

##### lastPage

> `readonly` **lastPage**: `string`

The name of the step to the last page.

##### nextPage

> `readonly` **nextPage**: `string`

The name of the step to the next page.

##### pageLabel

> `readonly` **pageLabel**: (`page`) => `string`

The name of a page's button, called with the page number.

###### Parameters

###### page

`number`

###### Returns

`string`

##### pageNumber

> `readonly` **pageNumber**: (`page`) => `string`

The visible text of a page's button, called with the page number.

###### Parameters

###### page

`number`

###### Returns

`string`

##### previousPage

> `readonly` **previousPage**: `string`

The name of the step to the previous page.

##### sizeLabel

> `readonly` **sizeLabel**: `string`

The label of the page-size select.

##### sizeOption

> `readonly` **sizeOption**: (`size`) => `string`

The text of a page-size option, called with the size.

###### Parameters

###### size

`number`

###### Returns

`string`

***

### PaginationProps

The props of `Pagination`.

#### Properties

##### emptyPage?

> `optional` **emptyPage?**: `boolean`

True where the page has no rows although `total` counts some at its place, as past the last row a search engine
gives: the information line then says "Showing 0 to 0". The connection helper sets it.

##### label

> **label**: `string`

Names the pager's nav landmark.

##### limit

> **limit**: `number`

The page size.

##### messages?

> `optional` **messages?**: [`MessageOverrides`](#messageoverrides)\<[`PaginationMessages`](#paginationmessages)\>

Replaces any of the English defaults; an entry that is undefined, null, not of its default's type or a blank text
keeps the default. A function's call that returns undefined, null or not a text gives that call's default; an
empty text is kept as your choice, except where it would be an accessible name or a control's or an alert's only
text (a button's, a field's, an option's, an alert's), which is never empty.

##### offset

> **offset**: `number`

Where the shown page starts, a row index.

##### onpage

> **onpage**: (`offset`) => `void`

Called with the offset of the page pressed.

###### Parameters

###### offset

`number`

###### Returns

`void`

##### onsize?

> `optional` **onsize?**: (`size`) => `void`

Called with the size chosen; required while `sizes` is not empty (the type leaves it optional; the pager's alert finds the miss).

###### Parameters

###### size

`number`

###### Returns

`void`

##### sizes?

> `optional` **sizes?**: readonly `number`[]

The page sizes offered; absent or empty: no page-size select.

##### total

> **total**: `number`

The row count the pages cover.

##### unfilteredTotal?

> `optional` **unfilteredTotal?**: `number` \| `null`

The row count before filtering, as the server reports it; the information line names it while it differs from
`total`; null (from a JSON answer) is taken as not given.

## Type Aliases

### DataTable

> **DataTable**\<`Row`\> = `InstanceType`\<*typeof* [`DataTable`](#datatable-1)\>

The data table. Its props are [DataTableProps](#datatableprops).

#### Type Parameters

##### Row

`Row`

***

### DataTableColumn

> **DataTableColumn**\<`Row`\> = `object` & (\{ `cell?`: `Snippet`\<\[\{ `column`: [`DataTableColumn`](#datatablecolumn)\<`Row`\>; `row`: `Row`; \}\]\>; `value`: (`context`) => `string`; \} \| \{ `cell`: `Snippet`\<\[\{ `column`: [`DataTableColumn`](#datatablecolumn)\<`Row`\>; `row`: `Row`; \}\]\>; `value?`: (`context`) => `string`; \})

One column of the table. A cell shows the column's `cell` snippet when it has one, else the text that `value`
returns for the row; a column has at least one of the two (the table refuses a column with neither, for callers the
type does not reach).

- `value({ row })`: the cell's text for the row. It must only read its row.
- `cell`: a snippet that renders the cell; its argument holds the `row` and this `column`.

Where `value` throws, the cell reads `messages.unreadable`. The table does not catch what `cell` throws: the error
reaches the application. To show a fallback in the table's place, wrap the table in a `<svelte:boundary>` of your own with a `failed` snippet.

#### Type Parameters

##### Row

`Row`

#### Type Declaration

##### align?

> `readonly` `optional` **align?**: `"start"` \| `"center"` \| `"end"` \| `null`

The inline alignment of the column's header, body and footer cells; absent or null: `"start"`.

##### class?

> `readonly` `optional` **class?**: `string` \| `null`

Classes for the column's header cell, each of its body cells and its footer cell, added as given beside the table's
own.

##### filter?

> `readonly` `optional` **filter?**: [`DataTableFilter`](#datatablefilter) \| `null`

The filter the column offers; absent or null: none.

##### footer?

> `readonly` `optional` **footer?**: `string` \| `Snippet`\<\[\{ `column`: [`DataTableColumn`](#datatablecolumn)\<`Row`\>; \}\]\> \| `null`

The column's footer: plain text, shown as text, or a snippet given this column (a snippet, not a function that
returns text). While a shown column has one, the table ends with one footer row, each footer under its column.
Absent, null, or text that is empty or only white space: none. A snippet always counts, also one that renders
nothing, so give null to show no footer. The table computes nothing for it.

##### headerClass?

> `readonly` `optional` **headerClass?**: `string` \| `null`

Classes for the column's header cell only, after `class`.

##### id

> `readonly` **id**: `string`

The column's id, unique among the columns; sort entries and filters name the column by it.

##### label

> `readonly` **label**: `string`

The column's name, shown in its header cell; unique among the columns after trimming.

##### rowHeader?

> `readonly` `optional` **rowHeader?**: `boolean` \| `null`

`true`: each body cell of the column is a row header, `th scope="row"`, with a body cell's classes and look; any
other value: `td`. More than one column may be one.

##### sortable?

> `readonly` `optional` **sortable?**: readonly \[[`SortDirection`](#sortdirection), `...SortDirection[]`\]

The directions a sort press steps through, in this order, at least one and each at most once; absent: the column
is not sortable.

##### sticky?

> `readonly` `optional` **sticky?**: `boolean` \| `null`

`true`: the column sticks at the inline start while the table scrolls sideways, the document with
`stickyHeader: true`, else the region; any other value: it scrolls. Sticky columns come first, in their given
order, whatever `columnState.order` says, and cannot be moved; the box and details columns stick before them. The
table computes their offsets from the drawn widths, and scrolls a control that receives keyboard focus under them
clear of them. Since 1.4.1 they stick only while together they take at most 70 % of the width that scrolls, the
region's or, with `stickyHeader: true`, the viewport's: past that, as one long value can bring it, they scroll with
the other columns.

***

### DataTableDensity

> **DataTableDensity** = `"normal"` \| `"compact"`

How much room the cells give their content: `normal`, or `compact`, which lowers the header, body and footer cells'
padding to the compact padding tokens and changes nothing else.

***

### DataTableFilter

> **DataTableFilter** = \{ `kind`: `"text"`; \} \| \{ `emptyOption?`: `boolean`; `kind`: `"categorical"`; `options`: readonly [`DataTableFilterOption`](#datatablefilteroption)[]; \}

A column's filter: a text filter, or a categorical one that may offer one more option for "no value".

#### Union Members

##### Type Literal

\{ `kind`: `"text"`; \}

###### kind

> `readonly` **kind**: `"text"`

A text filter: one field.

***

##### Type Literal

\{ `emptyOption?`: `boolean`; `kind`: `"categorical"`; `options`: readonly [`DataTableFilterOption`](#datatablefilteroption)[]; \}

###### emptyOption?

> `readonly` `optional` **emptyOption?**: `boolean`

Offers one more option, for rows with no value, whose value is `''`; default false.

###### kind

> `readonly` **kind**: `"categorical"`

A categorical filter: a list of options to select.

###### options

> `readonly` **options**: readonly [`DataTableFilterOption`](#datatablefilteroption)[]

The options offered, in this order. An empty list is no filter yet: the column shows no filter button
while `filters` selects nothing for it, so a page can load its options from the server and start with none.

***

### DataTableFilterState

> **DataTableFilterState** = \{ `kind`: `"text"`; `text`: `string`; \} \| \{ `kind`: `"categorical"`; `selected`: readonly `string`[]; \}

The applied filter of one column.

#### Union Members

##### Type Literal

\{ `kind`: `"text"`; `text`: `string`; \}

###### kind

> `readonly` **kind**: `"text"`

A text filter's state.

###### text

> `readonly` **text**: `string`

The text applied.

***

##### Type Literal

\{ `kind`: `"categorical"`; `selected`: readonly `string`[]; \}

###### kind

> `readonly` **kind**: `"categorical"`

A categorical filter's state.

###### selected

> `readonly` **selected**: readonly `string`[]

The values of the selected options; `''` for the option for "no value".

***

### DataTableStatus

> **DataTableStatus** = `"loading"` \| `"ready"` \| `"failed"` \| `"stopped"`

Where the rows stand: on their way (`loading`), shown (`ready`), not arrived (`failed`) or the load ended by the
user before an answer (`stopped`).

***

### MessageOverrides

> **MessageOverrides**\<`Words`\> = `{ readonly [Key in keyof Words]?: Words[Key] }`

The words given in place of the defaults, for the `messages` prop of each component: any of the entries of `Words`
(such as [DataTableMessages](#datatablemessages)), an entry left out or `undefined` keeping its default.

#### Type Parameters

##### Words

`Words`

***

### PageSize

> **PageSize** = `ReturnType`\<*typeof* [`PageSize`](#pagesize-1)\>

The pager's page-size select on its own, for the start of the line above the table. Its props are
[PageSizeProps](#pagesizeprops).

***

### Pagination

> **Pagination** = `ReturnType`\<*typeof* [`Pagination`](#pagination-1)\>

The pager. Its props are [PaginationProps](#paginationprops).

***

### PaginationQueryProps

> **PaginationQueryProps** = `Readonly`\<`Pick`\<[`PaginationProps`](#paginationprops), `"offset"` \| `"limit"` \| `"total"` \| `"onpage"`\>\> & `object`

The props of `Pagination` that carry the page and the counts and take the page and size changes, for a helper that
holds the query. Spread the set onto the pager (`{...source.pager}`), or pass each to the pager's prop of the same
name, beside the application's own (`label`, `sizes`). Write the spread first, as for [DataTableQueryProps](#datatablequeryprops).

#### Type Declaration

##### emptyPage?

> `readonly` `optional` **emptyPage?**: `true`

True where the answer has no rows at a place its total counts; else not given.

##### onsize

> `readonly` **onsize**: `NonNullable`\<[`PaginationProps`](#paginationprops)\[`"onsize"`\]\>

Takes the next page size.

##### unfilteredTotal

> `readonly` **unfilteredTotal**: `number`

The row count before filtering, as the answer reports it.

***

### SortDirection

> **SortDirection** = `"asc"` \| `"desc"`

A sort direction: ascending or descending.
