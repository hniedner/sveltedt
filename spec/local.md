# The local data source: spec

- **Name:** the local data source of SvelteDT (PRD-B21): a pure query function, `createQuery`, and later its reactive
  wrapper. It sorts, filters, searches and pages rows the application holds, in the browser, on a Node server and in
  tests.
- **Status:** part 1 of the source's spec: the query function's shape, its page and its refusals. Later parts add
  their statements to this file; the trace at the end says which requirements the statements so far cover.
- **Scope:** part 1: the options and the query the function reads, the page it returns, a bad query, a bad column
  map, and a sort or filter on a column the map lacks. Later parts: the order (part 2), the filters and the global
  search (part 3), what a later query reuses (part 4), the reactive wrapper (part 5), the export paths (`spec/package.md`).
  The decision to build the source rather than adopt a library is `docs/decisions/008-local-data-source.md`.

## Conventions

- **Statement form** as in `spec/table.md`: one observable behaviour, an example or example table (the test runs
  every row), the reason, the layer and a `Traces:` line; each test carries its statement's id.
- **Layer.** Every statement of part 1 is tested at the public interface: a test in the `node` environment imports
  `createQuery` from `src/lib/local/query.ts` and calls it, except LOCAL-06, which runs the file in a plain Node
  process.
- **The options.** `createQuery({ rows, columns, locale })` reads `rows`, a list of the application's row objects;
  `columns`, the column map: an object whose own keys are column ids, each holding an entry `{ value, type,
  sortValue, filterValue, searchable }`, every field optional, the three functions taking one object `{ row }`
  (`spec/table.md`, Conventions, "One object argument"), `type` one of `'string'`, `'number'` and `'date'`,
  `searchable` a boolean; and `locale`, a BCP 47 language tag. It returns the function `query(q)`.
- **The query** `q` is `{ sort, filters, search, offset, limit }` with the shapes of `spec/table.md` and the
  connection helper's query (`spec/connection.md`, Conventions): `sort` a list of `{ id, direction }`, lead first
  (default `[]`); `filters` the applied filter of each column id (default `{}`); `search` the global search text
  (default `""`); `offset` (default 0) and `limit` (required).
- **What `query(q)` returns:** `{ rows, total, unfilteredTotal }`: the page of rows, the count of rows that pass the
  query's filters and search, and the count of all rows. They are the table's `rows`, and the pager's `total` and
  `unfilteredTotal` (PRD-B26).
- **A refusal** is a thrown `Error` whose message names what it refuses (an option, a field of the query, a column id
  and a field of its entry) and holds no value of any row (PRD-S4).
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
  gives an empty page rather than a refusal: the function answers the query it is given, and moving a page that fell
  off the end is the wrapper's (part 5), as DataTables moves it.
- Layer: public interface.
- Traces: PRD-B21, PRD-B26.

**LOCAL-02** `query(q)` MUST return the given row objects themselves, in a new list, and MUST leave the given list as
it was.
- Example: R, `{ limit: 10 }`: `rows[0]` is the very object R's first entry is (`===`); pushing to the returned list
  leaves a second call's answer as it was; R still holds 25 rows, r0 first.
- Reason: the table keys and renders the application's own row objects (PRD-B1's row identity), and the application
  keeps its list; a page that shared the source's list would let one caller's change reach the next answer.
- Layer: public interface.
- Traces: PRD-B21.

## 2. Refusals (LOCAL)

**LOCAL-03** `query(q)` MUST refuse a query whose field is not of its shape, naming that field.
- Examples (each row a query; the message names the word in the last column):

  | Query | Named |
  |---|---|
  | `{ offset: -1, limit: 10 }`, `{ offset: 1.5, limit: 10 }`, `{ offset: '0', limit: 10 }`, `{ offset: NaN, limit: 10 }`, `{ offset: Infinity, limit: 10 }` | `offset` |
  | `{}`, `{ limit: 0 }`, `{ limit: -1 }`, `{ limit: 2.5 }`, `{ limit: '10' }`, `{ limit: Infinity }` | `limit` |
  | `{ sort: 'id', limit: 10 }`, `{ sort: [{ id: 'id', direction: 'up' }], limit: 10 }`, `{ sort: [{ direction: 'asc' }], limit: 10 }`, `{ sort: [null], limit: 10 }` | `sort` |
  | `{ filters: [], limit: 10 }`, `{ filters: null, limit: 10 }` | `filters` |
  | `{ search: 3, limit: 10 }` | `search` |
  | `null`, `'q'` | `query` |

  A query whose offset and limit are both bad names `offset`. No message holds a row's value: with rows whose `id`
  values are distinct marker texts, no refusal of this table holds one of them.
- Reason: a bad query is a caller's mistake the type does not reach (a JavaScript caller, or a query read from a URL);
  answering it with a guessed page would hide the mistake. The message names the field so it is found, and holds no
  row value because messages reach screenshots and logs (PRD-S4).
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

**LOCAL-04** `query(q)` MUST refuse a sort entry or a filter that names a column id the map does not hold as its own
key, naming the id.
- Examples (map `{ id: {}, name: {} }`):

  | Query (with `limit: 10`) | Message names |
  |---|---|
  | `sort: [{ id: 'city', direction: 'asc' }]` | `"city"`, and that it is a sort |
  | `sort: [{ id: 'id', direction: 'asc' }, { id: 'city', direction: 'desc' }]` | `"city"`, and that it is a sort |
  | `filters: { city: { kind: 'text', text: 'x' } }` | `"city"`, and that it is a filter |
  | `sort: [{ id: 'toString', direction: 'asc' }]` | `"toString"` |
  | `filters: { constructor: { kind: 'text', text: 'x' } }` | `"constructor"` |

  A sort and a filter on `id` and `name` are not refused.
- Reason: a column the map lacks has no value to order or match by; answering without it would show rows in an order
  or with a filter the user did not get, silently. Only the map's own keys count, so a name every object inherits is no
  column. The connection helper refuses the same case (`spec/connection.md`).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-05** `createQuery` MUST refuse options whose rows are not a list or whose column map or one of its entries is
not of its shape, naming the option, or the column id and the field.
- Examples:

  | Options (others as the Examples convention) | Message names |
  |---|---|
  | `rows: {}`, `rows: null` | `rows` |
  | `columns: []`, `columns: null`, `columns: 'id'` | `columns` |
  | `columns: { id: null }`, `columns: { id: 'x' }` | `"id"` |
  | `columns: { id: { type: 'text' } }` | `"id"` and `type` |
  | `columns: { id: { value: 'id' } }` | `"id"` and `value` |
  | `columns: { id: { sortValue: 1 } }` | `"id"` and `sortValue` |
  | `columns: { id: { filterValue: true } }` | `"id"` and `filterValue` |
  | `columns: { id: { searchable: 'no' } }` | `"id"` and `searchable` |

  `columns: { id: {} }`, `columns: {}` and an entry with every field given as its shape says are not refused.
- Reason: a map entry of the wrong shape would fail later, at the first sort or search of that column, far from the
  mistake; refusing at creation names it where it is made. The type does not reach a JavaScript caller.
- Layer: public interface.
- Traces: PRD-B21.

## 3. Where it runs (LOCAL)

**LOCAL-06** The query module MUST load and answer in a plain Node process, with no bundler and no Svelte.
- Example: `node` (the version of `.node-version`) imports `src/lib/local/query.ts` by its file URL and prints the
  page of `createQuery({ rows: R, columns: M, locale: 'en' })({ limit: 2 })`: r0, r1, total 25, unfilteredTotal 25.
- Reason: the same function runs in the browser, on a Node server and in tests (PRD-B21, PRD-K2's `default`
  condition), and the site's server uses it (PRD 5.3). A value import of another `.ts` file would not load there.
- Layer: public interface, in a child Node process.
- Traces: PRD-B21, PRD-K2.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| LOCAL-01 | PRD-B21, PRD-B26 |
| LOCAL-02 | PRD-B21 |
| LOCAL-03 | PRD-B21, PRD-S4 |
| LOCAL-04 | PRD-B21 |
| LOCAL-05 | PRD-B21 |
| LOCAL-06 | PRD-B21, PRD-K2 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B21 | LOCAL-01 to LOCAL-06 | in part: the order, the filters and search, the reuse between queries, the wrapper and the export paths come with later parts |
| PRD-B26 | LOCAL-01 | in part: the rest is `spec/table.md`'s |
| PRD-S4 | LOCAL-03 | in part: the rest is `spec/table.md`'s and `spec/connection.md`'s |
| PRD-K2 | LOCAL-06 | in part: the export path's conditions are `spec/package.md`'s |
