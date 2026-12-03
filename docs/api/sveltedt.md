# sveltedt

`@hniedner/sveltedt`: the table and the pager. Their look comes from the stylesheet `@hniedner/sveltedt/styles.css`,
whose tokens and classes are in [the styling guide](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md).

## Interfaces

### DataTableFilterOption

#### Properties

##### label

> `readonly` **label**: `string`

##### value

> `readonly` **value**: `string`

***

### DataTableMessages

#### Properties

##### badgeOptions

> `readonly` **badgeOptions**: (`filter`) => `string`

###### Parameters

###### filter

`Readonly`\<\{ `label`: `string`; `options`: readonly `string`[]; \}\>

###### Returns

`string`

##### badgeText

> `readonly` **badgeText**: (`filter`) => `string`

###### Parameters

###### filter

`Readonly`\<\{ `label`: `string`; `text`: `string`; \}\>

###### Returns

`string`

##### cancel

> `readonly` **cancel**: `string`

##### clearFilter

> `readonly` **clearFilter**: (`words`) => `string`

###### Parameters

###### words

`string`

###### Returns

`string`

##### clearFilters

> `readonly` **clearFilters**: `string`

##### empty

> `readonly` **empty**: `string`

##### emptyOption

> `readonly` **emptyOption**: `string`

##### failed

> `readonly` **failed**: `string`

##### filterButton

> `readonly` **filterButton**: (`label`) => `string`

###### Parameters

###### label

`string`

###### Returns

`string`

##### filterDialog

> `readonly` **filterDialog**: (`label`) => `string`

###### Parameters

###### label

`string`

###### Returns

`string`

##### filterText

> `readonly` **filterText**: (`label`) => `string`

###### Parameters

###### label

`string`

###### Returns

`string`

##### findOptions

> `readonly` **findOptions**: (`label`) => `string`

###### Parameters

###### label

`string`

###### Returns

`string`

##### invalidInput

> `readonly` **invalidInput**: `string`

##### loading

> `readonly` **loading**: `string`

##### noOptions

> `readonly` **noOptions**: `string`

##### pressEnter

> `readonly` **pressEnter**: `string`

##### reset

> `readonly` **reset**: `string`

##### retry

> `readonly` **retry**: `string`

##### rowCount

> `readonly` **rowCount**: (`count`) => `string`

###### Parameters

###### count

`number`

###### Returns

`string`

##### searchLabel

> `readonly` **searchLabel**: `string`

##### sortableHint

> `readonly` **sortableHint**: `string`

##### sortDescription

> `readonly` **sortDescription**: (`state`) => `string`

###### Parameters

###### state

`Readonly`\<\{ `direction`: [`SortDirection`](#sortdirection) \| `null`; `rank`: `number` \| `null`; \}\>

###### Returns

`string`

##### sortRank

> `readonly` **sortRank**: (`rank`) => `string`

###### Parameters

###### rank

`number`

###### Returns

`string`

##### stillLoading

> `readonly` **stillLoading**: `string`

##### stopped

> `readonly` **stopped**: `string`

##### textHiddenCharacter

> `readonly` **textHiddenCharacter**: `string`

##### textTooLong

> `readonly` **textTooLong**: (`maxLength`) => `string`

###### Parameters

###### maxLength

`number`

###### Returns

`string`

***

### DataTableProps

#### Type Parameters

##### Row

`Row`

#### Properties

##### actions?

> `optional` **actions?**: `Snippet`\<\[\]\>

##### busy?

> `optional` **busy?**: `boolean`

##### caption

> **caption**: `string`

##### columns

> **columns**: readonly [`DataTableColumn`](#datatablecolumn)\<`Row`\>[]

##### criteria?

> `optional` **criteria?**: `Snippet`\<\[\]\>

##### filters?

> `optional` **filters?**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](#datatablefilterstate)\>\> \| `null`

##### getRowId

> **getRowId**: (`context`) => `string` \| `number`

###### Parameters

###### context

###### row

`Row`

###### Returns

`string` \| `number`

##### heading?

> `optional` **heading?**: `Snippet`\<\[\]\>

##### maxLength?

> `optional` **maxLength?**: `number`

##### messages?

> `optional` **messages?**: `Partial`\<[`DataTableMessages`](#datatablemessages)\>

##### oncancel?

> `optional` **oncancel?**: () => `void`

###### Returns

`void`

##### onclearfilter?

> `optional` **onclearfilter?**: (`change`) => `void`

###### Parameters

###### change

`Readonly`\<\{ `id`: `string`; \}\>

###### Returns

`void`

##### onclearfilters?

> `optional` **onclearfilters?**: () => `void`

###### Returns

`void`

##### onfilter?

> `optional` **onfilter?**: (`change`) => `void`

###### Parameters

###### change

`Readonly`\<\{ `id`: `string`; `state`: [`DataTableFilterState`](#datatablefilterstate); \}\>

###### Returns

`void`

##### onreset?

> `optional` **onreset?**: () => `void`

###### Returns

`void`

##### onretry?

> `optional` **onretry?**: () => `void`

###### Returns

`void`

##### onsearch?

> `optional` **onsearch?**: (`text`) => `void`

###### Parameters

###### text

`string`

###### Returns

`void`

##### onsort?

> `optional` **onsort?**: (`next`) => `void`

###### Parameters

###### next

[`DataTableSortEntry`](#datatablesortentry)[]

###### Returns

`void`

##### panels?

> `optional` **panels?**: `Snippet`\<\[\]\>

##### regionLabel

> **regionLabel**: `string`

##### rows

> **rows**: readonly `Row`[]

##### search?

> `optional` **search?**: `string` \| `null`

##### searchDelay?

> `optional` **searchDelay?**: `number`

##### searchOnEnter?

> `optional` **searchOnEnter?**: `boolean`

##### sort?

> `optional` **sort?**: readonly [`DataTableSortEntry`](#datatablesortentry)[] \| `null`

##### status?

> `optional` **status?**: [`DataTableStatus`](#datatablestatus)

***

### DataTableSortEntry

#### Properties

##### direction

> `readonly` **direction**: [`SortDirection`](#sortdirection)

##### id

> `readonly` **id**: `string`

***

### PaginationMessages

#### Properties

##### firstPage

> `readonly` **firstPage**: `string`

##### info

> `readonly` **info**: (`range`) => `string`

###### Parameters

###### range

`Readonly`\<\{ `first`: `number`; `last`: `number`; `total`: `number`; \}\>

###### Returns

`string`

##### infoFiltered

> `readonly` **infoFiltered**: (`unfilteredTotal`) => `string`

###### Parameters

###### unfilteredTotal

`number`

###### Returns

`string`

##### invalidInput

> `readonly` **invalidInput**: `string`

##### lastPage

> `readonly` **lastPage**: `string`

##### nextPage

> `readonly` **nextPage**: `string`

##### pageLabel

> `readonly` **pageLabel**: (`page`) => `string`

###### Parameters

###### page

`number`

###### Returns

`string`

##### pageNumber

> `readonly` **pageNumber**: (`page`) => `string`

###### Parameters

###### page

`number`

###### Returns

`string`

##### previousPage

> `readonly` **previousPage**: `string`

##### sizeLabel

> `readonly` **sizeLabel**: `string`

##### sizeOption

> `readonly` **sizeOption**: (`size`) => `string`

###### Parameters

###### size

`number`

###### Returns

`string`

***

### PaginationProps

#### Properties

##### label

> **label**: `string`

##### limit

> **limit**: `number`

##### messages?

> `optional` **messages?**: `Partial`\<[`PaginationMessages`](#paginationmessages)\>

##### offset

> **offset**: `number`

##### onpage

> **onpage**: (`offset`) => `void`

###### Parameters

###### offset

`number`

###### Returns

`void`

##### onsize?

> `optional` **onsize?**: (`size`) => `void`

###### Parameters

###### size

`number`

###### Returns

`void`

##### sizes?

> `optional` **sizes?**: readonly `number`[]

##### total

> **total**: `number`

##### unfilteredTotal?

> `optional` **unfilteredTotal?**: `number`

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

#### Type Parameters

##### Row

`Row`

#### Type Declaration

##### filter?

> `readonly` `optional` **filter?**: [`DataTableFilter`](#datatablefilter) \| `null`

##### id

> `readonly` **id**: `string`

##### label

> `readonly` **label**: `string`

##### sortable?

> `readonly` `optional` **sortable?**: readonly \[[`SortDirection`](#sortdirection), `...SortDirection[]`\]

***

### DataTableFilter

> **DataTableFilter** = \{ `kind`: `"text"`; \} \| \{ `emptyOption?`: `boolean`; `kind`: `"categorical"`; `options`: readonly [`DataTableFilterOption`](#datatablefilteroption)[]; \}

***

### DataTableFilterState

> **DataTableFilterState** = \{ `kind`: `"text"`; `text`: `string`; \} \| \{ `kind`: `"categorical"`; `selected`: readonly `string`[]; \}

***

### DataTableStatus

> **DataTableStatus** = `"loading"` \| `"ready"` \| `"failed"` \| `"stopped"`

***

### Pagination

> **Pagination** = `ReturnType`\<*typeof* [`Pagination`](#pagination-1)\>

The pager. Its props are [PaginationProps](#paginationprops).

***

### SortDirection

> **SortDirection** = `"asc"` \| `"desc"`

## Variables

### DataTable

> `const` **DataTable**: `$$IsomorphicComponent`

The data table. Its props are [DataTableProps](#datatableprops).

***

### Pagination

> `const` **Pagination**: `Component`

The pager. Its props are [PaginationProps](#paginationprops).
