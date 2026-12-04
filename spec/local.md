# The local data source: spec

- **Name:** the local data source of SvelteDT (PRD-B21): a pure query function, `createQuery`, and later its reactive
  wrapper. It sorts, filters, searches and pages rows the application holds, in the browser, on a Node server and in
  tests.
- **Status:** part 1 of the source's spec: the query function's shape, its page and its refusals. Later parts add
  their statements to this file; the trace at the end says which requirements the statements so far cover.
- **Scope:** part 1: the options and the query the function reads, the page it returns, a bad query, bad options,
  and a sort or filter on a column the map lacks. Later parts: the order (part 2), the filters and the global
  search (part 3), each with the refusal of a column entry's fields it reads, what a later query reuses (part 4), the reactive wrapper (part 5), the export paths (`spec/package.md`).
  The decision to build the source rather than adopt a library is `docs/decisions/008-local-data-source.md`.

## Conventions

- **Statement form** as in `spec/table.md`: one observable behaviour, an example or example table (the test runs
  every row), the reason, the layer and a `Traces:` line; each test carries its statement's id.
- **Layer.** Every statement of part 1 is tested at the public interface: a test in the `node` environment imports
  `createQuery` from `src/lib/local/query.ts` and calls it, except LOCAL-07, which runs the file in a plain Node
  process.
- **The options.** `createQuery({ rows, columns, locale })` reads `rows`, a list of the application's row objects;
  `columns`, the column map: an object whose own keys are column ids, each holding an entry `{ value, type,
  sortValue, filterValue, searchable }`, every field optional, the three functions taking one object `{ row }`
  (`spec/table.md`, Conventions, "One object argument"); and `locale`, a BCP 47 language tag. It returns the function
  `query(q)`. Parts 2 and 3 state what each field of an entry does.
- **The query** `q` is a `DataTableQuery`, `{ sort, filters, search, offset, limit }`, the shape the connection
  helper reads (`spec/connection.md`, Conventions): `sort` a list of `{ id, direction }`, lead first (default `[]`);
  `filters` the applied filter of each column id (default `{}`); `search` the global search text (default `""`);
  `offset` (default 0) and `limit` (required).
- **What `query(q)` returns:** `{ rows, total, unfilteredTotal }`: the page of rows, the count of rows that pass the
  query's filters and search, and the count of all rows. They are the table's `rows`, and the pager's `total` and
  `unfilteredTotal` (PRD-B26).
- **A refusal** is a thrown `Error` whose message names what it refuses: an option, a field of the query, or a column
  id. No message holds a value of any row (PRD-S4); part 1 reads no row value, so the statements that trace PRD-S4
  start in part 2.
- **Examples.** R is a list of 25 rows `{ id: 'r0' }` to `{ id: 'r24' }`, in that order; M is the map `{ id: {} }`.
  Unless a row says otherwise, the options are `{ rows: R, columns: M, locale: 'en' }`. A page is written as the ids
  of its rows.

## 1. The page (LOCAL)

**LOCAL-01** With no sort, filter or search, `query(q)` MUST return the rows from index `offset` of the given list, at
most `limit` of them, in the given order, with `total` and `unfilteredTotal` both the number of rows.
- Examples:

  | Rows | Query | `rows` | `total` | `unfilteredTotal` |
  |---|---|---|---|---|
  | R | `{ limit: 10 }` | r0 to r9 | 25 | 25 |
  | R | `{ offset: 10, limit: 10 }` | r10 to r19 | 25 | 25 |
  | R | `{ offset: 20, limit: 10 }` | r20 to r24 | 25 | 25 |
  | R | `{ offset: 0, limit: 100 }` | r0 to r24 | 25 | 25 |
  | R | `{ offset: 25, limit: 10 }` | none | 25 | 25 |
  | R | `{ offset: 40, limit: 10 }` | none | 25 | 25 |
  | `[]` | `{ limit: 10 }` | none | 0 | 0 |
  | R | `{ sort: [], filters: {}, search: '', offset: 5, limit: 2 }` | r5, r6 | 25 | 25 |

- Reason: the table shows one page and the pager counts all rows (PRD-B21, PRD-B26). An offset at or past the end
  gives an empty page rather than a refusal: the function answers the query it is given, and where a page that fell
  off the end goes is for whoever holds the query to decide.
- Layer: public interface.
- Traces: PRD-B21, PRD-B26.

**LOCAL-02** The rows of the page MUST be the given row objects themselves, not copies.
- Example: R, `{ limit: 10 }`: `rows[0]` is R's first entry and `rows[9]` its tenth (`===`).
- Reason: the table keys and renders the application's own row objects (PRD-B1's row identity), and an application
  that changes a row it was shown changes its own row.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-03** The list `query(q)` returns MUST be a new list each time, and the given list MUST stay as it was.
- Examples (each row: a call, then the returned list emptied and an entry pushed to it, then the same call again):

  | Rows | Query | Second answer | The given list afterwards |
  |---|---|---|---|
  | R | `{ limit: 10 }` | r0 to r9 | r0 to r24 |
  | R | `{ limit: 100 }` (the page is the whole list) | r0 to r24 | r0 to r24 |

- Reason: a page that shared a list with the source or the application would let one caller's change reach the next
  answer or the application's rows.
- Layer: public interface.
- Traces: PRD-B21.

## 2. Refusals (LOCAL)

**LOCAL-04** `query(q)` MUST refuse a query whose field is not of its shape, naming that field.
- Examples (each row a query; the message names the word in the last column):

  | Query | Named |
  |---|---|
  | `{ offset: -1, limit: 10 }`, `{ offset: 1.5, limit: 10 }`, `{ offset: '0', limit: 10 }`, `{ offset: NaN, limit: 10 }`, `{ offset: Infinity, limit: 10 }` | `offset` |
  | `{}`, `{ limit: 0 }`, `{ limit: -1 }`, `{ limit: 2.5 }`, `{ limit: '10' }`, `{ limit: Infinity }` | `limit` |
  | `{ sort: 'id', limit: 10 }`, `{ sort: [{ id: 'id', direction: 'up' }], limit: 10 }`, `{ sort: [{ direction: 'asc' }], limit: 10 }`, `{ sort: [null], limit: 10 }` | `sort` |
  | `{ sort: [{ id: 'id', direction: 'asc' }, null], limit: 10 }`, `{ sort: [{ id: 'id', direction: 'asc' }, { id: 'id', direction: 'up' }], limit: 10 }` | `sort` |
  | `{ filters: [], limit: 10 }`, `{ filters: null, limit: 10 }` | `filters` |
  | `{ search: 3, limit: 10 }` | `search` |
  | `null`, `'q'` | `query` |

  After a refusal, the same function answers `{ offset: 5, limit: 2 }` with r5, r6.
- Reason: a bad query is a caller's mistake the type does not reach (a JavaScript caller, or a query read from a URL);
  answering it with a guessed page would hide the mistake. The message names the field so it is found.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-05** `query(q)` MUST refuse a sort entry or a filter that names a column id the map does not hold as its own
key, naming the id and whether it is a sort or a filter.
- Examples (map `{ id: {}, name: {} }`):

  | Query (with `limit: 10`) | Message names |
  |---|---|
  | `sort: [{ id: 'city', direction: 'asc' }]` | `"city"`, and that it is a sort |
  | `sort: [{ id: 'id', direction: 'asc' }, { id: 'city', direction: 'desc' }]` | `"city"`, and that it is a sort |
  | `filters: { city: { kind: 'text', text: 'x' } }` | `"city"`, and that it is a filter |
  | `sort: [{ id: 'toString', direction: 'asc' }]` | `"toString"`, and that it is a sort |
  | `filters: { constructor: { kind: 'text', text: 'x' } }` | `"constructor"`, and that it is a filter |

  A sort and a filter on `id` and `name` are not refused.
- Reason: a column the map lacks has no value to order or match by; answering without it would show rows in an order
  or with a filter the user did not get, silently. Only the map's own keys count, so a name every object inherits is no
  column. The connection helper refuses the same case (`spec/connection.md`).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-06** `createQuery` MUST refuse options whose rows are not a list, whose column map or one of its entries is
not an object, or whose locale is not a well-formed BCP 47 language tag, naming the option or the column id.
- Examples:

  | Options (others as the Examples convention) | Message names |
  |---|---|
  | `rows: {}`, `rows: null` | `rows` |
  | `columns: []`, `columns: null`, `columns: 'id'` | `columns` |
  | `columns: { id: null }`, `columns: { id: 'x' }`, `columns: { id: [] }` | `"id"` |
  | `locale: undefined`, `locale: 5`, `locale: ''`, `locale: 'x'`, `locale: 'en_US'` | `locale` |

  `columns: {}`, and the locales `'en'`, `'de-DE'` and `'tr'`, are not refused.
- Reason: options of the wrong shape would fail later, at the first query, far from the mistake; refusing at creation
  names it where it is made. A missing or malformed locale cannot be the explicit locale PRD-B21's order needs, so
  that a server and a browser order alike; which locales the order supports is part 2's. The type does not reach a
  JavaScript caller.
- Layer: public interface.
- Traces: PRD-B21.

## 3. Where it runs (LOCAL)

**LOCAL-07** The query module MUST load and answer in a plain Node process on its own, with no bundler, no Svelte and
no other file of the package.
- Example: a copy of `src/lib/local/query.ts`, alone in an empty folder, imported by `node` (the Node the tests run
  on), answers `createQuery({ rows: R, columns: M, locale: 'en' })({ limit: 2 })` with r0, r1, total 25,
  unfilteredTotal 25.
- Reason: the same function runs in the browser, on a Node server and in tests (PRD-B21, PRD-K2's `default`
  condition), and the site's server uses it (PRD 5.3). Alone in a folder, any import of Svelte or of another file
  would fail to resolve.
- Layer: public interface, in a child Node process.
- Traces: PRD-B21, PRD-K2.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| LOCAL-01 | PRD-B21, PRD-B26 |
| LOCAL-02 | PRD-B21 |
| LOCAL-03 | PRD-B21 |
| LOCAL-04 | PRD-B21 |
| LOCAL-05 | PRD-B21 |
| LOCAL-06 | PRD-B21 |
| LOCAL-07 | PRD-B21, PRD-K2 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B21 | LOCAL-01 to LOCAL-07 | in part: the order, the filters and search, the reuse between queries, the wrapper and the export paths come with later parts |
| PRD-B26 | LOCAL-01 | in part: the rest is `spec/table.md`'s |
| PRD-K2 | LOCAL-07 | in part: the export path's conditions are `spec/package.md`'s |
