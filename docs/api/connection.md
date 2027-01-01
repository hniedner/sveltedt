# connection

`@coding_doc/sveltedt/connection`: the connection helper, which connects `DataTable` and `Pagination` to a server that
speaks the DataTables server-side protocol.

## Functions

### createConnection()

> **createConnection**\<`Row`\>(`options`): [`Connection`](#connection)\<`Row`\>

Connects `DataTable` and `Pagination` to a server that speaks the DataTables server-side protocol.

Call it in a component's script: it registers an `onMount`, which must run while that component initialises, and
Svelte does not run it on the server. With `answer` given it shows that page from creation, on the server too, and
sends nothing on mount, unless that page lies past the last one; without it, it sends one request on mount. While mounted it sends one more for each
`pager.onpage`, `pager.onsize`, `table.onsort`, `table.onfilters`, `table.onsearch`, `table.onreset`,
`table.onretry`, `reload()` and write to `query` that changes it (none when a sort or a filter is refused; before
mount an intent only sets the query, which the mount sends), and maps each answer; a later request,
`table.oncancel` and unmounting abort the one still running. In development it sends one more after a page with two
rows or more, but fewer than the total says it holds, a given `answer` included: for the row after it. A row there
that the page does not show is named in the console, once, as the server may have left out rows. It reads `options`
when it builds each request, except the query, `answer` and `searchOptions`: these are read once, at creation, and
the query is then held by the helper, which `query` reads and writes.

`reload()` and the intents can be called from an `$effect`: the effect follows what the application reads in it, never
the helper's own state, so an answer or a failure does not run it again. `send` and `onerror` run untracked there too.
Reading `pager`, `query` or a `table` value in the effect does make it depend on them; read them inside `untrack`.

Read `pager` from the returned object, never destructured from it: it is a getter, so a copy would hold the value it
had when it was copied. `table` is a plain object, so `const { table } = connection` is fine; read `table.rows`,
`table.status`, `table.busy`, `table.sort`, `table.filters`, `table.search` and `table.pageInfo` from it, not
destructured; and so `query`, a getter and a setter.

#### Type Parameters

##### Row

`Row` = `unknown`

#### Parameters

##### options

[`ConnectionOptions`](#connectionoptions)

#### Returns

[`Connection`](#connection)\<`Row`\>

***

### createConnectionRequest()

> **createConnectionRequest**\<`Options`\>(`options`, `query`): [`ConnectionRequestFor`](#connectionrequestfor)\<`Options`\>

The request `createConnection` sends on mount for `query`, with the given `columns` and `form`, as draw 1: the
request a server sends its DataTables backend for the first page it passes to `createConnection` as `answer`. It
reads only `columns` and `form`, so the helper's whole options object can be passed. A `URLSearchParams` in the
bracketed (default) or dotted form, the plain object for `form: "json"` ([ConnectionRequestFor](#connectionrequestfor)). It does not
read `query.searchSettings`: add a search setting to the request yourself, as your `send` does.

Throws a `QueryRefusal`, the error `onerror` would receive, when a field of `query` breaks its type (as a written
query is refused) or a sort entry or a filter names a column id that no map entry serves. Exported from
`./connection`, whose `svelte` condition a SvelteKit server resolves; a server that is not built by a Svelte-aware
bundler cannot import it.

#### Type Parameters

##### Options

`Options` *extends* [`ConnectionRequestOptions`](#connectionrequestoptions)

#### Parameters

##### options

`Options`

##### query

[`DataTableQuery`](sveltedt.md#datatablequery) & [`ConnectionSearchSettings`](#connectionsearchsettings)

#### Returns

[`ConnectionRequestFor`](#connectionrequestfor)\<`Options`\>

***

### isQueryRefusal()

> **isQueryRefusal**(`error`): `error is QueryRefusal`

Whether `error` is a `QueryRefusal`: an object with a text `message` whose `name` is `"QueryRefusal"`, not checked to
be an `Error`, so it also recognises the refusals of `@coding_doc/sveltedt/query` and of another copy of the package.
Answer it with HTTP 400, and let every other error reach the log as a fault; wrap only the request's creation, so no
other code's error is taken for one. An error passed from a worker is not recognised: `structuredClone` keeps only
the platform's own error names.

#### Parameters

##### error

`unknown`

#### Returns

`error is QueryRefusal`

## Interfaces

### Connection

What `createConnection` returns: the props of `DataTable` and, once an answer is mapped, of `Pagination`. `Row` is
the application's claim about the rows of its answers, which the helper passes on unread.

#### Type Parameters

##### Row

`Row`

#### Accessors

##### query

###### Get Signature

> **get** **query**(): [`ConnectionHeldQuery`](#connectionheldquery)

The current query, every field given, with the props' own values (`query.sort` is `table.sort`; `offset` and
`limit` are the pager's, and are given before the first answer too). The same object while the query is
unchanged. Read it from the returned object, never destructured: it is a getter. The helper holds copies of the
sort and filters it is given, so a list or object changed later in place reaches nothing.

###### Returns

[`ConnectionHeldQuery`](#connectionheldquery)

###### Set Signature

> **set** **query**(`query`): `void`

Writes a whole query: a field left out takes its default, not its current value, so change one field with
`connection.query = { ...connection.query, offset: 20 }`. Reading `query` afterwards gives the query held, with its
defaults filled. A query equal in value to the current one does nothing (`reload()` sends it again). A query whose
fields break its type (plain JavaScript, or text parsed from the address) is refused, naming the field: `onerror`
once, nothing changes, nothing is sent; so is a sort or filter on a column id no map entry serves, as
`table.onsort` refuses it. Otherwise the query becomes the one written and one request is sent for it, aborting a
running one; the offset is taken as given, until an answer shows that it lies past the last page: then the helper
asks once for the last page. "Reset table" still restores the sort of `options.query`, or none if
that sort breaks its type.

A query read from the page's address is text anyone can put in a link: build it field by field from what you
parsed (sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds
and options each column's filter has; a limit from your page sizes), never pass parsed JSON through. A query the
table cannot show makes it show its invalid-input alert, and your backend checks every request in any case.

Before mount (in the component's script, or during a server render) a write only sets the query: the mount sends
it, or reports its refusal then, so a server render never calls `onerror`. A different query written then drops a
given `answer`, which no longer answers it: the table starts loading and the mount sends the query (an `answer`
that could not be read is still reported at mount). An intent then is a write of the query it gives, and `reload()`
and `table.onretry` send nothing. After unmount a write only sets the query, with no column id checked, and one
that breaks its type changes nothing; `reload()`, `table.onretry` and every intent send nothing and call no
`onerror`. A query known only in the browser (saved in `localStorage`) is written in an `$effect`, so the server's
HTML and the hydrated page agree, and that write, after the mount's own request, aborts it and sends the query
written. A write never makes an `$effect` depend on the helper's state; read `query` inside `untrack` when the
effect spreads it, or the effect runs again on each change the user makes.

###### Parameters

###### query

[`DataTableQuery`](sveltedt.md#datatablequery) & [`ConnectionSearchSettings`](#connectionsearchsettings)

The whole query to hold; a field left out takes its default.

###### Returns

`void`

#### Properties

##### pager

> `readonly` **pager**: [`PaginationQueryProps`](sveltedt.md#paginationqueryprops) \| `undefined`

The props of `Pagination` once an answer is mapped; `undefined` before the first answer.

##### reload

> `readonly` **reload**: () => `void`

Sends the current query again, the page included; `table.onretry` is the same function.

###### Returns

`void`

##### table

> `readonly` **table**: [`DataTableQueryProps`](sveltedt.md#datatablequeryprops)\<`Row`\> & `object`

The props of `DataTable` the helper holds: spread them onto the table first (`{...connection.table}`), then the
application's own (columns, caption and the rest).

###### Type Declaration

###### busy

> `readonly` **busy**: `boolean`

Whether a newer answer is on its way while the rows shown stay.

###### oncancel

> `readonly` **oncancel**: () => `void`

Cancels the running request.

###### Returns

`void`

###### onretry

> `readonly` **onretry**: () => `void`

Sends the current query again; the same function as `reload`.

###### Returns

`void`

###### onsearchsettings

> `readonly` **onsearchsettings**: (`next`) => `void`

Takes the next search settings: read as a written query's are, then sent from the first row with the order
and the search kept; equal settings send nothing, and while the helper holds none it does nothing.

###### Parameters

###### next

`Readonly`\<`Record`\<`string`, `string`\>\>

###### Returns

`void`

###### pageInfo

> `readonly` **pageInfo**: [`DataTablePageInfo`](sveltedt.md#datatablepageinfo) \| `undefined`

`pager`'s four numbers, so the table's live count says the pager's line; `undefined` while `pager` is.

###### searchOptions

> `readonly` **searchOptions**: readonly [`DataTableSearchOption`](sveltedt.md#datatablesearchoption)[] \| `undefined`

The declared search options; `undefined` without `searchOptions` or when they were refused.

###### searchSettings

> `readonly` **searchSettings**: `Readonly`\<`Record`\<`string`, `string`\>\> \| `undefined`

The held search settings; `undefined` while the helper holds none.

###### status

> `readonly` **status**: [`DataTableStatus`](sveltedt.md#datatablestatus)

Where the rows stand.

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

##### answer?

> `readonly` `optional` **answer?**: `unknown`

The answer body your backend gave for `query`, loaded on the server (in a SvelteKit `load`, for example): the table
shows it from creation, so the server's HTML holds its rows, and no request goes out on mount (in
development one can, for the row after a short page; it counts in `draw`). Where it shows that the page asked for
lies past the last one, the table starts loading instead, and the mount asks for the last page. It is read with the
checks of every answer, except `draw`, and counts as draw 1, so the next request sends `draw=2`. Build the
server's request with `createConnectionRequest`. When it cannot be read, or the query names a column id no map
entry serves, the table starts failed and `onerror` is called once, at mount, so never on the server. `undefined`
is no answer: the helper then loads the first page on mount.

What a SvelteKit `load` returns is written into the page's HTML: pass only `data`, `recordsTotal`,
`recordsFiltered` and whether there is an `error`, never the backend's error text, and rows holding only what
the page may show.

###### Inherited from

`ConnectionBaseOptions.answer`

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
promise is a `TypeError` the helper provokes), and a refused sort, filter or search (a sort entry or a
filter names a column id that no map entry serves, or a value breaks its type): a refusal is a `QueryRefusal`, so `String(error)`
reads "QueryRefusal: ..." (`isQueryRefusal`). For a failure of a sent request, `table.busy` is false and
`table.status` is `'failed'` before the call; the same status holds for a refusal on the load path (which leaves
`busy` as it was, but where a request for another query runs: that is aborted, and `busy` is false); a refused `onsort`, `onfilters`, `onsearch`, `onsearchsettings`, `onreset`,
`pager.onpage` or `pager.onsize` leaves both as they were.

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

> `readonly` **query**: [`DataTableQuery`](sveltedt.md#datatablequery) & [`ConnectionSearchSettings`](#connectionsearchsettings)

The initial query, read once, at creation. One whose fields break its type is refused as a sort on a column id no
map entry serves is: the table is failed (from creation with `answer` given, else after mount) and sends nothing,
`onerror` is called once, at mount, and the returned `query` reads it as given (a value not to write back into
the page's address) until a valid query replaces it: one written, or one a sort, a search, a filter or "Reset table"
asks for that changes the fields refused ("Reset table" restores no sort when the initial sort breaks its type).

###### Inherited from

`ConnectionBaseOptions.query`

##### searchOptions?

> `readonly` `optional` **searchOptions?**: readonly [`DataTableSearchOption`](sveltedt.md#datatablesearchoption)[]

The search options the user chooses beside the search field (matching the words or the meaning, say), passed on
in `table`: declare one only where your server supports it, so the table shows no control the server cannot
answer. With it the query holds `searchSettings`, which `send` receives in `query`: add the value to the request
yourself (`if (query.searchSettings?.mode === "meaning") request.set("mode", "meaning")`; in the JSON form, whose
request is a plain object, `{ ...request, mode: "meaning" }`), as the helper writes nothing of it into the request. A server load does the same for `createConnectionRequest`'s request, adding only a
value that is one of the option's choices: a first page loaded under a given value that is none of them answers
another query, so the helper drops it and the mount loads the first page under the first choice. A change goes to the first page and keeps the order, as a new
search does; "Reset table" restores the initial settings (every option at its first choice when the initial
settings were refused), and `table.oncancel` with rows on screen restores those the rows were asked with.
Options that break their type (not a list; an option without a text id, words, or two choices or more, each
with a text value and words; an id or a value of one option given twice) are refused at mount through `onerror`,
and the helper then holds no settings.
Read once, at creation: options given later, through a getter filled after mount, are not seen.

###### Inherited from

`ConnectionBaseOptions.searchOptions`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

The application's transport, as in [ConnectionParamsOptions](#connectionparamsoptions), called with the `request` as a
[ConnectionRequest](#connectionrequest) and the abort `signal`.

###### Parameters

###### context

###### query

[`ConnectionHeldQuery`](#connectionheldquery)

The query the request was built from, `searchSettings` included while `searchOptions` is given.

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

##### answer?

> `readonly` `optional` **answer?**: `unknown`

The answer body your backend gave for `query`, loaded on the server (in a SvelteKit `load`, for example): the table
shows it from creation, so the server's HTML holds its rows, and no request goes out on mount (in
development one can, for the row after a short page; it counts in `draw`). Where it shows that the page asked for
lies past the last one, the table starts loading instead, and the mount asks for the last page. It is read with the
checks of every answer, except `draw`, and counts as draw 1, so the next request sends `draw=2`. Build the
server's request with `createConnectionRequest`. When it cannot be read, or the query names a column id no map
entry serves, the table starts failed and `onerror` is called once, at mount, so never on the server. `undefined`
is no answer: the helper then loads the first page on mount.

What a SvelteKit `load` returns is written into the page's HTML: pass only `data`, `recordsTotal`,
`recordsFiltered` and whether there is an `error`, never the backend's error text, and rows holding only what
the page may show.

###### Inherited from

`ConnectionBaseOptions.answer`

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
promise is a `TypeError` the helper provokes), and a refused sort, filter or search (a sort entry or a
filter names a column id that no map entry serves, or a value breaks its type): a refusal is a `QueryRefusal`, so `String(error)`
reads "QueryRefusal: ..." (`isQueryRefusal`). For a failure of a sent request, `table.busy` is false and
`table.status` is `'failed'` before the call; the same status holds for a refusal on the load path (which leaves
`busy` as it was, but where a request for another query runs: that is aborted, and `busy` is false); a refused `onsort`, `onfilters`, `onsearch`, `onsearchsettings`, `onreset`,
`pager.onpage` or `pager.onsize` leaves both as they were.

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

> `readonly` **query**: [`DataTableQuery`](sveltedt.md#datatablequery) & [`ConnectionSearchSettings`](#connectionsearchsettings)

The initial query, read once, at creation. One whose fields break its type is refused as a sort on a column id no
map entry serves is: the table is failed (from creation with `answer` given, else after mount) and sends nothing,
`onerror` is called once, at mount, and the returned `query` reads it as given (a value not to write back into
the page's address) until a valid query replaces it: one written, or one a sort, a search, a filter or "Reset table"
asks for that changes the fields refused ("Reset table" restores no sort when the initial sort breaks its type).

###### Inherited from

`ConnectionBaseOptions.query`

##### searchOptions?

> `readonly` `optional` **searchOptions?**: readonly [`DataTableSearchOption`](sveltedt.md#datatablesearchoption)[]

The search options the user chooses beside the search field (matching the words or the meaning, say), passed on
in `table`: declare one only where your server supports it, so the table shows no control the server cannot
answer. With it the query holds `searchSettings`, which `send` receives in `query`: add the value to the request
yourself (`if (query.searchSettings?.mode === "meaning") request.set("mode", "meaning")`; in the JSON form, whose
request is a plain object, `{ ...request, mode: "meaning" }`), as the helper writes nothing of it into the request. A server load does the same for `createConnectionRequest`'s request, adding only a
value that is one of the option's choices: a first page loaded under a given value that is none of them answers
another query, so the helper drops it and the mount loads the first page under the first choice. A change goes to the first page and keeps the order, as a new
search does; "Reset table" restores the initial settings (every option at its first choice when the initial
settings were refused), and `table.oncancel` with rows on screen restores those the rows were asked with.
Options that break their type (not a list; an option without a text id, words, or two choices or more, each
with a text value and words; an id or a value of one option given twice) are refused at mount through `onerror`,
and the helper then holds no settings.
Read once, at creation: options given later, through a getter filled after mount, are not seen.

###### Inherited from

`ConnectionBaseOptions.searchOptions`

##### send

> `readonly` **send**: (`context`) => `Promise`\<`unknown`\>

The application's transport: it resolves with the parsed answer body, not a `Response`. The helper calls it with
one object holding the `request` and an abort `signal`, which is aborted when a later request is sent, or refused for a changed query, the request
is cancelled (`table.oncancel`) or the component unmounts while this one runs. A rejection, a synchronous throw or
a missing promise is a failure, passed to `onerror` as it is. In development it is called once more after a page
with two rows or more, but fewer than `recordsFiltered` says it holds, its `query` and `request` asking for the one
row after that page (`limit` 1); a failure of that call is not reported. So `send` only sends: what the page keeps
of the query, it reads from the connection.

###### Parameters

###### context

###### query

[`ConnectionHeldQuery`](#connectionheldquery)

The query the request was built from, `searchSettings` included while `searchOptions` is given.

###### request

`URLSearchParams`

###### signal

`AbortSignal`

###### Returns

`Promise`\<`unknown`\>

***

### ConnectionRequest

The request as the plain object of the JSON form (`form: "json"`) a DataTables 2.x or 3.x client builds, without its
`fixed` and `groups` keys; the other forms receive the same fields as a `URLSearchParams`.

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

***

### ConnectionRequestOptions

What `createConnectionRequest` reads of its options: the column map and the form, as `createConnection` takes them,
so the helper's whole options object can be passed.

#### Properties

##### columns

> `readonly` **columns**: readonly [`ConnectionColumn`](#connectioncolumn)[]

The column map: entry `i` describes the backend's column `i`.

##### form?

> `readonly` `optional` **form?**: `"json"` \| `"bracketed"` \| `"dotted"`

The form of the request: the bracketed one when not given.

***

### ConnectionSearchSettings

What the connection helper's query holds beyond `DataTableQuery`: the search settings.

#### Properties

##### searchSettings?

> `readonly` `optional` **searchSettings?**: `Readonly`\<`Record`\<`string`, `string`\>\>

The search settings, by search option id: read only while `searchOptions` is given, and held then with every
option's id, an option given no entry, or a value that is no choice of it, at its first choice, and an entry that
names no option dropped (a stored query outlives an option or a choice removed later). Not a record, or an entry
that is not a text, is refused as a field that breaks its type is. Without `searchOptions` it is not held.

***

### QueryRefusal

An `Error` for a query the helper cannot answer, decidable from the query and the column map alone (its shape, a
column id no map entry serves); its message may go back to the client. Every other `Error` is a fault (the answer,
`send`, the network) and keeps its own `name`.

#### Extends

- `Error`

#### Properties

##### cause?

> `optional` **cause?**: `unknown`

###### Inherited from

`Error.cause`

##### message

> **message**: `string`

###### Inherited from

`Error.message`

##### name

> `readonly` **name**: `"QueryRefusal"`

The contract: `"QueryRefusal"`, for logs and grouping too.

###### Overrides

`Error.name`

##### stack?

> `optional` **stack?**: `string`

###### Inherited from

`Error.stack`

## Type Aliases

### ConnectionHeldQuery

> **ConnectionHeldQuery** = `Required`\<[`DataTableQuery`](sveltedt.md#datatablequery)\> & [`ConnectionSearchSettings`](#connectionsearchsettings)

The query the helper holds: every field of `DataTableQuery`, its defaults applied, and `searchSettings` while
`searchOptions` is given (every option's id with its value), absent otherwise.

***

### ConnectionOptions

> **ConnectionOptions** = [`ConnectionParamsOptions`](#connectionparamsoptions) \| [`ConnectionJsonOptions`](#connectionjsonoptions)

The options of `createConnection`: one of the two forms' options.

***

### ConnectionQuery

> **ConnectionQuery** = [`DataTableQuery`](sveltedt.md#datatablequery) & [`ConnectionSearchSettings`](#connectionsearchsettings)

The query. The helper reads the whole query once, at creation, and then holds the live query: read it back, and
write a new one, through the returned object's `query`.

***

### ConnectionRequestFor

> **ConnectionRequestFor**\<`Options`\> = `"form"` *extends* keyof `Options` ? \[`Options`\[`"form"`\]\] *extends* \[`"json"`\] ? [`ConnectionRequest`](#connectionrequest) : `"json"` *extends* `Options`\[`"form"`\] ? [`ConnectionRequest`](#connectionrequest) \| `URLSearchParams` : `URLSearchParams` : `URLSearchParams`

The type of the request `createConnectionRequest` returns for options of type `Options`: the plain object for a
`form` that is always `"json"`, a `URLSearchParams` for a `form` that never is (or none), and either when `form`
may be `"json"` or not (a `ConnectionOptions`, a `form` typed as a union, an optional `"json"`). A `form` the types
do not allow, such as `"jsn"`, is a compile error; a `form` widened to `string` needs `as const` or `satisfies`.

#### Type Parameters

##### Options

`Options` *extends* [`ConnectionRequestOptions`](#connectionrequestoptions)
