# connection

`@hniedner/sveltedt/connection`: the connection helper, which connects `DataTable` and `Pagination` to a server that
speaks the DataTables server-side protocol.

## Interfaces

### Connection

#### Type Parameters

##### Row

`Row`

#### Properties

##### pager

> `readonly` **pager**: `Readonly`\<`Required`\<`Pick`\<[`PaginationProps`](sveltedt.md#paginationprops), `"offset"` \| `"limit"` \| `"total"` \| `"unfilteredTotal"` \| `"onpage"` \| `"onsize"`\>\>\> \| `undefined`

##### reload

> `readonly` **reload**: () => `void`

###### Returns

`void`

##### table

> `readonly` **table**: `Readonly`\<`Required`\<`Pick`\<[`DataTableProps`](sveltedt.md#datatableprops)\<`Row`\>, `"rows"` \| `"status"` \| `"busy"` \| `"onfilter"` \| `"onclearfilter"` \| `"onclearfilters"` \| `"onsearch"` \| `"onreset"` \| `"oncancel"` \| `"onretry"`\>\>\> & `object`

###### Type Declaration

###### filters

> `readonly` **filters**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](sveltedt.md#datatablefilterstate)\>\>

###### onsort

> `readonly` **onsort**: (`next`) => `void`

###### Parameters

###### next

[`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

###### Returns

`void`

###### search

> `readonly` **search**: `string`

###### sort

> `readonly` **sort**: readonly [`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

***

### ConnectionColumn

#### Properties

##### data

> `readonly` **data**: `string`

##### id?

> `readonly` `optional` **id?**: `string`

##### name?

> `readonly` `optional` **name?**: `string`

##### orderable?

> `readonly` `optional` **orderable?**: `boolean`

##### searchable?

> `readonly` `optional` **searchable?**: `boolean`

***

### ConnectionJsonOptions

#### Extends

- `ConnectionBaseOptions`

#### Properties

##### columns

> `readonly` **columns**: readonly [`ConnectionColumn`](#connectioncolumn)[]

###### Inherited from

`ConnectionBaseOptions.columns`

##### form

> `readonly` **form**: `"json"`

##### onerror

> `readonly` **onerror**: (`error`) => `void`

###### Parameters

###### error

`unknown`

###### Returns

`void`

###### Inherited from

`ConnectionBaseOptions.onerror`

##### query

> `readonly` **query**: [`ConnectionQuery`](#connectionquery)

###### Inherited from

`ConnectionBaseOptions.query`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

###### Parameters

###### context

###### request

[`ConnectionRequest`](#connectionrequest)

###### signal

`AbortSignal`

###### Returns

`Promise`\<`unknown`\>

***

### ConnectionParamsOptions

#### Extends

- `ConnectionBaseOptions`

#### Properties

##### columns

> `readonly` **columns**: readonly [`ConnectionColumn`](#connectioncolumn)[]

###### Inherited from

`ConnectionBaseOptions.columns`

##### form?

> `readonly` `optional` **form?**: `"bracketed"` \| `"dotted"`

##### onerror

> `readonly` **onerror**: (`error`) => `void`

###### Parameters

###### error

`unknown`

###### Returns

`void`

###### Inherited from

`ConnectionBaseOptions.onerror`

##### query

> `readonly` **query**: [`ConnectionQuery`](#connectionquery)

###### Inherited from

`ConnectionBaseOptions.query`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

###### Parameters

###### context

###### request

`URLSearchParams`

###### signal

`AbortSignal`

###### Returns

`Promise`\<`unknown`\>

***

### ConnectionQuery

#### Properties

##### filters?

> `readonly` `optional` **filters?**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](sveltedt.md#datatablefilterstate)\>\>

##### limit

> `readonly` **limit**: `number`

##### offset?

> `readonly` `optional` **offset?**: `number`

##### search?

> `readonly` `optional` **search?**: `string`

##### sort?

> `readonly` `optional` **sort?**: readonly [`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

***

### ConnectionRequest

#### Properties

##### columns

> `readonly` **columns**: readonly `object`[]

##### draw

> `readonly` **draw**: `number`

##### length

> `readonly` **length**: `number`

##### order

> `readonly` **order**: readonly `object`[]

##### search

> `readonly` **search**: `object`

###### regex

> `readonly` **regex**: `boolean`

###### value

> `readonly` **value**: `string`

##### start

> `readonly` **start**: `number`

## Type Aliases

### ConnectionOptions

> **ConnectionOptions** = [`ConnectionParamsOptions`](#connectionparamsoptions) \| [`ConnectionJsonOptions`](#connectionjsonoptions)

## Functions

### createConnection()

> **createConnection**\<`Row`\>(`options`): [`Connection`](#connection)\<`Row`\>

#### Type Parameters

##### Row

`Row` = `unknown`

#### Parameters

##### options

[`ConnectionOptions`](#connectionoptions)

#### Returns

[`Connection`](#connection)\<`Row`\>
