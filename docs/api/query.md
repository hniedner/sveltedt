# query

`@coding_doc/sveltedt/query`: the local data source's query function, which sorts, filters, searches and pages rows
the application holds, with no Svelte: the same function runs in the browser, on a Node server and in tests. Its
reactive wrapper for `DataTable` and `Pagination` is `@coding_doc/sveltedt/local`.

## Variables

### isQueryRefusal

> `const` **isQueryRefusal**: (`error`) => `error is QueryRefusal`

Whether `error` is a `QueryRefusal`: an object with a text `message` whose `name` is `"QueryRefusal"`, not checked to
be an `Error`, so it also recognises the refusals of `@coding_doc/sveltedt/connection` and of another copy of the
package. Answer it with HTTP 400, and let every other error reach the log as a fault; wrap only the query call, so no
other code's error is taken for one. An error passed from a worker is not recognised: `structuredClone` keeps only
the platform's own error names.

#### Parameters

##### error

`unknown`

#### Returns

`error is QueryRefusal`

## Functions

### createLocalQuery()

> **createLocalQuery**\<`Row`\>(`options`): (`query`) => [`LocalPage`](#localpage)\<`Row`\>

Creates the query function of the local data source over the given rows. It answers a query with one page,
the count of rows that pass its filters and search, and the count of all rows. A bad option or query, or a sort or
filter on a column id the map lacks, throws an `Error` that names it (a [QueryRefusal](#queryrefusal) when the query is at
fault): an id of more than 64 characters by its length alone, any other with its control, format and separator
characters escaped (`\u2028`). The message is plain text, to escape as any text where a page shows it.

The query is the reader's request, never a permission: an empty selection filters nothing. On a server, pass only the
rows this reader may see.

Its time grows with the rows times the words of the search and the filters that they hold, and with a sort of all
rows for each column sorted by; reading a text into words, or a text as a number, takes time linear in the text's
length. A server that reads the query from a request first caps, as it would for a database, the size of the request,
`limit`, the number of columns sorted by and of columns filtered, the length of the search and filter texts (the
table's fields hold at most 255 characters by default), the number and the length of the selected values, and the
words of all texts together; the guide on rows you already have has the function to copy, which counts words as the
search does. A sort that names a column twice throws, and so does a search or a text filter of more than 255 words,
and a word or selected value too long to match (about 32,000 characters in V8, the engine of Node and Chrome), with a
message that holds none of its text.

Between queries the function keeps only integers of the rows (4 bytes per row each): the ranks of each column sorted so
far, the order of the last sort and the positions of the rows that passed the last filters and search. A column's
values for the order (`sortValue` or `value`) are read once; a page change reads no row's value; a change of the
filters or the search reads the search texts again (`filterValue` or `value`), built per query and kept nowhere.

#### Type Parameters

##### Row

`Row`

#### Parameters

##### options

[`LocalQueryOptions`](#localqueryoptions)\<`Row`\>

#### Returns

(`query`) => [`LocalPage`](#localpage)\<`Row`\>

## Interfaces

### LocalColumn

How the local data source reads one column, by the column's id in the column map. Every field is optional.

#### Type Parameters

##### Row

`Row`

#### Properties

##### filterValue?

> `readonly` `optional` **filterValue?**: (`context`) => `string` \| `null` \| `undefined`

The text that the column's filters and the global search match, in place of the value's text; `''` for a row
with no value, which the categorical filter's option for no value keeps; null or undefined, as for a field that
a server's JSON holds as null or leaves out, counts as `''`. Without it, a string is its own text; a
number, bigint or boolean is `String(value)`; a `Date` is `String(date)`, which depends on the host's time zone,
so a server and a browser in different zones can match different rows; `''`, null, undefined, NaN and an invalid
date are empty; a list or an object is read as its cell shows it; a function or a symbol makes a filter or search
that reads the column throw. A number the cell
shows formatted is searched by its own text: a cell showing "1,234.50" for 1234.5 is found by "1234.5", not by
"1,234.50", unless `filterValue` returns the shown text. Likewise a boolean shown as an icon or "Yes"/"No" is found
by "true" and "false" unless it gets a `filterValue` or `searchable: false`.

###### Parameters

###### context

###### row

`Row`

###### Returns

`string` \| `null` \| `undefined`

##### searchable?

> `readonly` `optional` **searchable?**: `boolean`

Whether the global search reads this column; default true. The column's own filter reads it either way.

##### sortValue?

> `readonly` `optional` **sortValue?**: (`context`) => `unknown`

The value to sort by, in place of `value`; filters and the search still read `value`. Read as `value` is.

###### Parameters

###### context

###### row

`Row`

###### Returns

`unknown`

##### type?

> `readonly` `optional` **type?**: `"string"` \| `"number"` \| `"date"`

How a sort reads the value; default each value's own kind. `'number'` reads decimal text as a number (other text
is empty), `'date'` reads ISO 8601 text with its hyphens and colons (`2024-01-05T10:00Z`), and a date alone without
hyphens too (`20240105`), and a number as the time in milliseconds, `'string'` compares the text a cell shows. Other
text in a column of dates is empty, as are a time without colons and a date outside the calendar. A date alone is
read as UTC and a date with a time but no zone as local time, so give a zone when a list mixes them. Under `'number'`
and `'date'` a boolean, a list and an object are empty. Under `'number'` and `'string'` a `Date` makes the sort
throw: give its time or its `toISOString()` as `sortValue`.

##### value?

> `readonly` `optional` **value?**: (`context`) => `unknown`

The value to sort, filter and search by; default the row's property of the column's id (a getter of the row's
class included, a name every object inherits excluded). Unlike the table
column's `value`, which gives the text a cell shows, this is the value itself. Without a `type`, a sort reads a
number, bigint, boolean, `Date` or string by its own kind; `''`, null, undefined, NaN and an invalid date are
empty and sort first; a list or an object, as JSON can hold one, is sorted by the text its cell shows; a function
or a symbol makes a sort by the column throw.

###### Parameters

###### context

###### row

`Row`

###### Returns

`unknown`

***

### LocalPage

One answer: the table's `rows`, and the pager's `total` and `unfilteredTotal`.

#### Type Parameters

##### Row

`Row`

#### Properties

##### rows

> `readonly` **rows**: `Row`[]

The page: at most `limit` rows from `offset`, a new list of the given row objects.

##### total

> `readonly` **total**: `number`

The number of rows that pass the query's filters and search.

##### unfilteredTotal

> `readonly` **unfilteredTotal**: `number`

The number of all rows.

***

### LocalQueryOptions

The options of `createLocalQuery`, read once: for other rows, another map or another locale, create a new query
function. The rows are kept as given and must not be changed while the function is in use.

#### Type Parameters

##### Row

`Row`

#### Properties

##### columns

> `readonly` **columns**: [`LocalColumns`](#localcolumns)\<`Row`\>

The column map: an entry for each column id that a query sorts or filters by, or the search reads.

##### locale

> `readonly` **locale**: `string`

The BCP 47 language tag whose collation orders text: digit groups by value, accents and punctuation counted,
case, width and kana ignored. A tag the host's `Intl.Collator` does not support throws.

##### maxTime?

> `readonly` `optional` **maxTime?**: `number`

How long one query may take, in milliseconds; past it the query throws an `Error` that names the column at work then,
and gives no page. Default: where there is no `window`, on a server or in a web
worker, 10,000 and 0.1 for each row, else, in a browser, no limit.
`Infinity` is none. A query runs without a pause, so while it runs a server answers nobody else: the limit ends what
texts stored to be slow would hold for minutes. It is looked at between two steps, so a query can end a little late, or
give its page after all where only the last step passed the limit.
Nothing is kept of a column whose sort was stopped, so the next query sorts it anew. The error is no `QueryRefusal`: the rows are at fault, or
a busy machine, not the query.

##### rows

> `readonly` **rows**: readonly `Row`[]

The row objects, in their given order.

##### tableColumns?

> `readonly` `optional` **tableColumns?**: readonly [`LocalTableColumn`](#localtablecolumn)\<`Row`\>[]

The table's columns (`DataTableColumn`s fit), so the global search and a text filter match the text a cell shows.
A column's text is then its map entry's `filterValue`, else this column's `value`, else the value's own text; a
categorical filter and a sort read the map as without it. A column with a `value` that the map does not name is
searched by that text and cannot be sorted or filtered; to keep one out of the search, leave it out of this list.
A map entry's `searchable: false` keeps its column out as without it. Ids match exactly. A number shown "1,234.50"
is then found by "1,234", not by "1234": a `filterValue` that returns both texts finds either. Read once; other
keys of a column are not read, so pass your columns array (an inline literal with them fails TypeScript's
excess-property check).

***

### LocalTableColumn

A column of the table as the local data source reads it for `tableColumns`: its `id` and `value`, the text its cell
shows. A `DataTableColumn` fits as it is; its other keys are not read.

#### Type Parameters

##### Row

`Row`

#### Properties

##### id

> `readonly` **id**: `string`

The column's id: the map's entry of that id, if any, is the same column.

##### value?

> `readonly` `optional` **value?**: (`context`) => `string`

The text the cell shows for the row, which the global search and a text filter match; `''` is its whole text.
Without it the column has no shown text: the map's text, if the map names the id, is searched instead. It must read
only its row: one that reads other state is read again at the next change of the filters or the search, and on a
server one that reads what only a browser has throws there. Each such change calls it once per row for the global
search and once more for a text filter on the column, while they apply; with neither, it is not called.

###### Parameters

###### context

###### row

`Row`

###### Returns

`string`

***

### QueryRefusal

An `Error` for a query that cannot be answered, decidable from the query and the map's keys alone (save a word too
long for the host to match, about 32,000 characters in V8); its message may go back to the client. Every other
`Error` is a fault (rows, map, options, host, network) and keeps its own `name`.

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

### LocalColumns

> **LocalColumns**\<`Row`\> = `Readonly`\<`Record`\<`string`, [`LocalColumn`](#localcolumn)\<`Row`\>\>\>

The column map: an entry for each column id, read by `createLocalQuery` and `createLocalSource`.

#### Type Parameters

##### Row

`Row`
