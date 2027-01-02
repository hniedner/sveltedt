# local

`@coding_doc/sveltedt/local`: the local data source's reactive wrapper, which sorts, filters, searches and pages rows
the application holds for `DataTable` and `Pagination`. Its query function, for a server or a test, is
`@coding_doc/sveltedt/query`.

## Functions

### createLocalSource()

> **createLocalSource**\<`Row`\>(`options`): [`LocalSource`](#localsource)\<`Row`\>

Sorts, filters, searches and pages rows the application holds, for `DataTable` and `Pagination`: the same
table and pager props as the connection helper, without its transport, each change computed at once.

Call it in a component's script: it reads `rows` again in an `$effect.pre`, which must be created while that
component initialises. On the server it computes the first page at creation, so the server-rendered page shows it.

Read `pager` and `table`'s values from the returned object, never destructured: they are getters.

#### Type Parameters

##### Row

`Row` = `unknown`

#### Parameters

##### options

[`LocalSourceOptions`](#localsourceoptions)\<`Row`\>

#### Returns

[`LocalSource`](#localsource)\<`Row`\>

## Interfaces

### LocalSource

What `createLocalSource` returns: the props of `DataTable` and, once a query is answered, of `Pagination`.

#### Type Parameters

##### Row

`Row`

#### Accessors

##### query

###### Get Signature

> **get** **query**(): `Required`\<[`DataTableQuery`](sveltedt.md#datatablequery)\>

The query held, every field given, with the props' own values (`query.sort` is `table.sort`; `offset` and `limit`
are the pager's). The same object while the query is unchanged. Read it from the returned object, never
destructured: it is a getter. A query that the rows cannot answer is held too, while `status` is `'failed'`, so
look at `status` before you write one into the page's address; an initial one that is no object reads as the empty
query. The source holds copies
of the sort and filters it is given, so a list or object changed later in place reaches nothing.

###### Returns

`Required`\<[`DataTableQuery`](sveltedt.md#datatablequery)\>

###### Set Signature

> **set** **query**(`query`): `void`

Writes a whole query: a field left out takes its default, not its current value (`sort`, `search` and
`offset` given as null too), so change one field with
`source.query = { ...source.query, offset: 20 }`. It is answered at once: the rows, the pager and `status`
`'ready'`, also when it replaces a query that failed. The offset is taken as given, unless it is at or past the
total: then the page starts at the first page, as at creation (the connection helper sends it as given, as only its
server knows the total, and then asks for the last page). Until `rows` first gives a list with a row in it, the offset is held as given, and those
first rows place it. A query equal in value to the one held does nothing, also while it is failed, unless it
breaks its type. A query the rows cannot answer (a column id the map lacks, a function of yours that throws for every
row) is held, the table is `'failed'`, and `onerror` is called once with an `Error` that
names the column. One that breaks its type calls `onerror` with an `Error` that names the field, and changes
nothing. In the
component's script it is answered at once, as creation is, also during a server render. A write never makes an
`$effect` depend on the source's state; read `query` inside `untrack` when the effect spreads it, or the effect
runs again on each change the user makes.

A query read from the page's address is text anyone can put in a link: build it field by field from what you
parsed (sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds
and options each column's filter has; a limit from your page sizes), never pass parsed JSON through.

###### Parameters

###### query

[`DataTableQuery`](sveltedt.md#datatablequery)

The whole query to hold; a field left out takes its default.

###### Returns

`void`

#### Properties

##### pager

> `readonly` **pager**: [`PaginationQueryProps`](sveltedt.md#paginationqueryprops) \| `undefined`

The props of `Pagination` once a query is answered; `undefined` while the source has failed, at any time (the
connection helper's `pager` is `undefined` only before its first answer).

##### table

> `readonly` **table**: [`DataTableQueryProps`](sveltedt.md#datatablequeryprops)\<`Row`\> & `object`

The props of `DataTable` the source holds: spread them onto the table first (`{...source.table}`).

###### Type Declaration

###### busy

> `readonly` **busy**: `false`

Never busy: each change is answered at once.

###### isUnreadable

> `readonly` **isUnreadable**: (`context`) => `boolean`

Whether the present filters, search or sort could not read a row: the table says so right under it.

###### Parameters

###### context

###### row

`Row`

###### Returns

`boolean`

###### pageInfo

> `readonly` **pageInfo**: [`DataTablePageInfo`](sveltedt.md#datatablepageinfo) \| `undefined`

`pager`'s four numbers, so the table's live count says the pager's line; `undefined` while `pager` is.

###### searchDelay

> `readonly` **searchDelay**: `0`

A search applies as the user types.

###### status

> `readonly` **status**: `"ready"` \| `"failed"`

`'ready'` while a page is answered, `'failed'` while none is: the source never loads, so never `'loading'`.

***

### LocalSourceOptions

The options of `createLocalSource`.

#### Type Parameters

##### Row

`Row`

#### Properties

##### columns

> `readonly` **columns**: [`LocalColumns`](query.md#localcolumns)\<`Row`\>

The column map, as `createLocalQuery`'s; read once, at creation.

##### locale

> `readonly` **locale**: `string`

The BCP 47 language tag whose collation orders text, as `createLocalQuery`'s; read once, at creation.

##### maxTime?

> `readonly` `optional` **maxTime?**: `number`

How long one query may take, in milliseconds, as `createLocalQuery`'s: on a server 10,000 and 0.1 for each row by
default, in a browser no limit; read once, at creation. A query stopped by it is a failure as any other: `onerror`
gets it, and the table is `'failed'`.

##### onerror?

> `readonly` `optional` **onerror?**: (`error`) => `void`

Called once for each failure: a query the rows cannot answer (an unknown column id, a bad query or locale), new rows
that fail, a `rows` function that throws; and once for each list and column where a function of yours throws for a
row, or a row holds a value no sort orders. Such a row costs no more than itself: it stays in the answer, first, and
`table.isUnreadable` is true for it. Only where no row can be read is the query refused. Not given: the failure goes to
`console.error`. `table.status` is `'failed'` before the call when the failure leaves no page. A failure at
creation is reported before `createLocalSource` returns. Stated limit: it must not throw. Optional, unlike the
connection helper's: a failure here comes from the page's own rows, column map or query, which the console shows
during development, while the helper's come at run time from a network and a server. A page or a page
size the pager's numbers do not allow, and a written query that breaks its type, change nothing. A query refused
for what it says (its shape, an unknown column id, a text of more than 255 words) is a `QueryRefusal`
(`isQueryRefusal` of `@coding_doc/sveltedt/query`).

###### Parameters

###### error

`unknown`

###### Returns

`void`

##### query

> `readonly` **query**: [`DataTableQuery`](sveltedt.md#datatablequery)

The initial query, read once, at creation, and then held.

##### rows

> `readonly` **rows**: () => readonly `Row`[]

Returns the row objects, in their given order: `() => data.rows`. Called once at creation and again whenever what
it reads changes; a new list is computed again, the same list is not. A list changed
in place is not seen: give a new list. The rows are kept as given, never made reactive. Rows that arrive later
(a fetch) start as an empty list, which the table shows as an empty, ready table: pass `DataTable` the `status`
`'loading'` until they arrive. It must only read: setting state in it throws Svelte's `state_unsafe_mutation`,
which the source reports as a failure to read the rows.

###### Returns

readonly `Row`[]

##### tableColumns?

> `readonly` `optional` **tableColumns?**: readonly [`LocalTableColumn`](query.md#localtablecolumn)\<`Row`\>[]

The table's columns, so the search and a text filter match the text a cell shows, as `createLocalQuery`'s; read
once, at creation. A column's `value` must read only its row: one that reads other state is read again at the
next change of the filters or the search, or at once when `rows` reads that state too and returns a new list
(`() => data.rows.slice()`).

## References

### LocalColumn

Re-exports [LocalColumn](query.md#localcolumn)

***

### LocalColumns

Re-exports [LocalColumns](query.md#localcolumns)

***

### LocalTableColumn

Re-exports [LocalTableColumn](query.md#localtablecolumn)
