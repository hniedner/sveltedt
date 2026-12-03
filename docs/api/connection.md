# connection

`@coding_doc/sveltedt/connection`: the connection helper, which connects `DataTable` and `Pagination` to a server that
speaks the DataTables server-side protocol.

## Interfaces

### Connection

What `createConnection` returns: the props of `DataTable` and, once an answer is mapped, of `Pagination`. `Row` is
the application's claim about the rows of its answers, which the helper passes on unread.

#### Type Parameters

##### Row

`Row`

#### Properties

##### pager

> `readonly` **pager**: `Readonly`\<`Required`\<`Pick`\<[`PaginationProps`](sveltedt.md#paginationprops), `"offset"` \| `"limit"` \| `"total"` \| `"unfilteredTotal"` \| `"onpage"` \| `"onsize"`\>\>\> \| `undefined`

The props of `Pagination` once an answer is mapped; `undefined` before the first answer.

##### reload

> `readonly` **reload**: () => `void`

Sends the current query again, the page included; `table.onretry` is the same function.

###### Returns

`void`

##### table

> `readonly` **table**: `Readonly`\<`Required`\<`Pick`\<[`DataTableProps`](sveltedt.md#datatableprops)\<`Row`\>, `"rows"` \| `"status"` \| `"busy"` \| `"onfilter"` \| `"onclearfilter"` \| `"onclearfilters"` \| `"onsearch"` \| `"onreset"` \| `"oncancel"` \| `"onretry"`\>\>\> & `object`

The props of `DataTable` the helper holds: pass each to the table's prop of the same name, beside the
application's own (columns, caption and the rest).

###### Type Declaration

###### filters

> `readonly` **filters**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](sveltedt.md#datatablefilterstate)\>\>

The applied filters, by column id.

###### onsort

> `readonly` **onsort**: (`next`) => `void`

Sends the next order.

###### Parameters

###### next

[`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

###### Returns

`void`

###### search

> `readonly` **search**: `string`

The applied global search text.

###### sort

> `readonly` **sort**: readonly [`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

The applied order, the lead first.

***

### ConnectionColumn

One entry of the column map: entry `i` describes the backend's column `i`, so the order of the list is the
backend's order.

#### Properties

##### data

> `readonly` **data**: `string`

The column's data source on the server, sent as `columns[i][data]`.

##### id?

> `readonly` `optional` **id?**: `string`

The table column id the entry serves; absent: no table column sorts or filters by it.

##### name?

> `readonly` `optional` **name?**: `string`

The name the server knows the column by, never a free label; default `""`.

##### orderable?

> `readonly` `optional` **orderable?**: `boolean`

Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a sort on an
entry with `orderable: false` is still sent.

##### searchable?

> `readonly` `optional` **searchable?**: `boolean`

Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a filter on
an entry with `searchable: false` is still sent.

***

### ConnectionJsonOptions

The options of the JSON form: `send` receives the plain object, which the application stringifies itself.

#### Extends

- `ConnectionBaseOptions`

#### Properties

##### columns

> `readonly` **columns**: readonly [`ConnectionColumn`](#connectioncolumn)[]

The column map: entry `i` describes the backend's column `i`.

###### Inherited from

`ConnectionBaseOptions.columns`

##### form

> `readonly` **form**: `"json"`

The JSON form.

##### onerror

> `readonly` **onerror**: (`error`) => `void`

Called once for each failure: an answer's failure (an answer that cannot be mapped, its message naming the check
that failed, or a truthy `error`), a `send` failure passed as it is (a rejection or a thrown value; a missing
promise is a `TypeError` the helper provokes), and a refused sort or filter (a sort entry or a filter names a
column id that no map entry serves). For a failure of a sent request, `table.busy` is false and `table.status` is
`'failed'` before the call; the same status holds for a refusal on the load path (which leaves `busy` as it was);
a refused `onsort` or `onfilter` leaves both as they were.

An answer's failure carries `code`, a string or `null`; a rejection is your `send`'s own error: if your
transport's errors carry a string `code` (axios does), tell them apart in `send`.

A rejection's value is passed as it is and may hold the request's headers: do not forward it to telemetry
unredacted. `code` is the server's string, untrusted text: never render it as HTML.

Stated limits: `onerror` must not throw; a refused `reload()` while a request runs (reachable only by changing
the column map's entries meanwhile) sets `'failed'` and leaves `busy` and that request as they are, the request's
own end then applying; a `send` that throws synchronously, with an `onerror` that calls `reload()`, repeats
without end, and so does a refused sort or filter on the load path with an `onerror` that calls `reload()`: both
are synchronous recursion that ends in a stack overflow.

###### Parameters

###### error

`unknown`

###### Returns

`void`

###### Inherited from

`ConnectionBaseOptions.onerror`

##### query

> `readonly` **query**: [`ConnectionQuery`](#connectionquery)

The initial query, read once, at creation.

###### Inherited from

`ConnectionBaseOptions.query`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

The application's transport, as in [ConnectionParamsOptions](#connectionparamsoptions), called with the `request` as a
[ConnectionRequest](#connectionrequest) and the abort `signal`.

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

The options of the bracketed and the dotted form: `send` receives a `URLSearchParams`. Type a separately written
`send` by its member, not by `ConnectionOptions["send"]`. Stated limit: a `form` the types do not allow (plain
JavaScript) is sent bracketed.

#### Extends

- `ConnectionBaseOptions`

#### Properties

##### columns

> `readonly` **columns**: readonly [`ConnectionColumn`](#connectioncolumn)[]

The column map: entry `i` describes the backend's column `i`.

###### Inherited from

`ConnectionBaseOptions.columns`

##### form?

> `readonly` `optional` **form?**: `"bracketed"` \| `"dotted"`

The form of the request: the bracketed one when not given; the dotted one keeps list indexes in brackets and joins
object keys with a dot.

##### onerror

> `readonly` **onerror**: (`error`) => `void`

Called once for each failure: an answer's failure (an answer that cannot be mapped, its message naming the check
that failed, or a truthy `error`), a `send` failure passed as it is (a rejection or a thrown value; a missing
promise is a `TypeError` the helper provokes), and a refused sort or filter (a sort entry or a filter names a
column id that no map entry serves). For a failure of a sent request, `table.busy` is false and `table.status` is
`'failed'` before the call; the same status holds for a refusal on the load path (which leaves `busy` as it was);
a refused `onsort` or `onfilter` leaves both as they were.

An answer's failure carries `code`, a string or `null`; a rejection is your `send`'s own error: if your
transport's errors carry a string `code` (axios does), tell them apart in `send`.

A rejection's value is passed as it is and may hold the request's headers: do not forward it to telemetry
unredacted. `code` is the server's string, untrusted text: never render it as HTML.

Stated limits: `onerror` must not throw; a refused `reload()` while a request runs (reachable only by changing
the column map's entries meanwhile) sets `'failed'` and leaves `busy` and that request as they are, the request's
own end then applying; a `send` that throws synchronously, with an `onerror` that calls `reload()`, repeats
without end, and so does a refused sort or filter on the load path with an `onerror` that calls `reload()`: both
are synchronous recursion that ends in a stack overflow.

###### Parameters

###### error

`unknown`

###### Returns

`void`

###### Inherited from

`ConnectionBaseOptions.onerror`

##### query

> `readonly` **query**: [`ConnectionQuery`](#connectionquery)

The initial query, read once, at creation.

###### Inherited from

`ConnectionBaseOptions.query`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

The application's transport: it resolves with the parsed answer body, not a `Response`. The helper calls it with
one object holding the `request` and an abort `signal`, which is aborted when a later request is sent, the request
is cancelled (`table.oncancel`) or the component unmounts while this one runs. A rejection, a synchronous throw or
a missing promise is a failure, passed to `onerror` as it is.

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

The query. The helper reads the whole query once, at creation, and then holds the live query: read it back from
`table.sort`, `table.filters`, `table.search` and `pager` (`pager` is `undefined` before the first answer).

#### Properties

##### filters?

> `readonly` `optional` **filters?**: `Readonly`\<`Record`\<`string`, [`DataTableFilterState`](sveltedt.md#datatablefilterstate)\>\>

The applied filter of each column, by table column id; default none.

##### limit

> `readonly` **limit**: `number`

The page size.

##### offset?

> `readonly` `optional` **offset?**: `number`

Where the first page starts, a row index; default 0.

##### search?

> `readonly` `optional` **search?**: `string`

The global search text, sent as given; default `""`.

##### sort?

> `readonly` `optional` **sort?**: readonly [`DataTableSortEntry`](sveltedt.md#datatablesortentry)[]

The order, the lead first; default none.

***

### ConnectionRequest

The request as the plain object of the JSON form (`form: "json"`) a DataTables 2.x client builds, without its
`fixed` lists; the other forms receive the same fields as a `URLSearchParams`.

#### Properties

##### columns

> `readonly` **columns**: readonly `object`[]

One entry per column map entry, in its order: `data`, `name`, `searchable` and `orderable` as the map gives them
(`name` `""` and the booleans `true` when not given), and `search`, the column's filter: a text filter's text with
`regex` false, a categorical filter's selected values as the pattern `^(v1|v2)$` (each escaped) with `regex` true,
or `""` and false without a filter or with no option selected.

##### draw

> `readonly` **draw**: `number`

The request's number, counting from 1; an answer that gives `draw` must give this one.

##### length

> `readonly` **length**: `number`

The query's limit.

##### order

> `readonly` **order**: readonly `object`[]

The order, the lead first: each entry's `column` the index of the map entry serving the sorted column id, `dir`
its direction and `name` that entry's `name`.

##### search

> `readonly` **search**: `object`

The global search: its `value` the search text, its `regex` always false.

###### regex

> `readonly` **regex**: `boolean`

Always false: the text is never a regular expression.

###### value

> `readonly` **value**: `string`

The search text.

##### start

> `readonly` **start**: `number`

The query's offset.

## Type Aliases

### ConnectionOptions

> **ConnectionOptions** = [`ConnectionParamsOptions`](#connectionparamsoptions) \| [`ConnectionJsonOptions`](#connectionjsonoptions)

The options of `createConnection`: one of the two forms' options.

## Functions

### createConnection()

> **createConnection**\<`Row`\>(`options`): [`Connection`](#connection)\<`Row`\>

Connects `DataTable` and `Pagination` to a server that speaks the DataTables server-side protocol.

Call it in a component's script: it registers an `onMount`, which must run while that component initialises, and
Svelte does not run it on the server. It sends one request on mount and one more for each `pager.onpage`,
`pager.onsize`, `table.onsort`, `table.onfilter`, `table.onclearfilter`, `table.onclearfilters`, `table.onsearch`,
`table.onreset`, `table.onretry` and `reload()` (none when a sort or a filter is refused), and maps each answer; a
later request, `table.oncancel` and unmounting abort the one still running. It reads `options` when it builds each
request, except the query: it is read once, at creation, and then held by the helper.

Read `pager` from the returned object, never destructured from it: it is a getter, so a copy would hold the value it
had when it was copied. `table` is a plain object, so `const { table } = connection` is fine; read `table.rows`,
`table.status`, `table.busy`, `table.sort`, `table.filters` and `table.search` from it, not destructured.

#### Type Parameters

##### Row

`Row` = `unknown`

#### Parameters

##### options

[`ConnectionOptions`](#connectionoptions)

#### Returns

[`Connection`](#connection)\<`Row`\>
