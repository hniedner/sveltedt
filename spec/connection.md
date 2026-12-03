# The connection helper: spec

- **Name:** `createConnection`, the connection helper of SvelteDT (`@hniedner/sveltedt/connection`, PKG-06 of
  `spec/package.md`), which connects `DataTable` and `Pagination` to a server that speaks the DataTables
  server-side protocol (PRD-B20).
- **Status:** parts 1 and 2 of the helper's spec. Later parts add their statements to this file; the trace at the end
  says which requirements the statements so far cover.
- **Scope:** part 1: the request the helper sends (its keys, its three forms, the query's sort, filters, search,
  offset and limit, `draw`), the return to the first page and "Reset table", the answer it maps and the answers it
  refuses, `onerror`, dropping a superseded answer, aborting a superseded or unmounted request, `busy` and `loading`,
  the pager props before the first answer, `reload()`, the empty option of a categorical filter (in CONN-10; the id
  CONN-11 stays unused), the checked-in set of the requests it sends (CONN-37) and datatables-backend's answers to
  them (CONN-38). Part 2 (section 3): cancel, the stopped state and `onretry` (PRD-B23, PRD-B24). The text of both
  parts holds 37 statements. Later parts: writing the query; the first page loaded on the server, which needs the
  site's server route; and the contract tests against the recorded backends (PRD-W11), which need recordings not yet
  made.

## Conventions

- **Statement form** as in `spec/table.md`: one observable behaviour, an example or example table (the test runs
  every row), the reason, the layer and a `Traces:` line; each test carries its statement's id.
- **Layer.** Every statement here is tested at the component layer: a probe component, mounted in the simulated DOM,
  calls `createConnection` in its script and renders `DataTable` with the returned `table` props and, once `pager`
  is given, `Pagination` with the returned `pager` props. Its `send` is a fake that records each call and returns a
  promise the test settles. Time is never involved.
- **The options.** `send({ request, signal })`, the application's transport: it returns a promise of the answer body,
  parsed, and rejects for every answer that is not a success (an HTTP status outside 2xx included); `columns`, the
  column map, a list whose entry `i` describes the backend's column `i`: `{ data, name, id, searchable, orderable }`,
  `data` a string, `name` a string (default `""`), `id` the table column id the entry serves (optional),
  `searchable` and `orderable` booleans (default `true`). A given `name` is the name the server knows the column by,
  never a free label: a server may resolve a column by `name` when it is not empty and by `data` otherwise, and may
  read `order[i][name]` or ignore it in favour of the index. `form`, `'bracketed'` (default), `'dotted'` or `'json'`;
  `query`, the initial query (required); `onerror(error)`. A later part adds the option of a first page loaded on
  the server (PRD-B20); every statement of this part is without it. Where a statement says what `send` receives, it
  means the `request` of the one object `send` is called with.
- **The query** is `{ sort, filters, search, offset, limit }` with the shapes of `spec/table.md`: `sort` a list of
  `{ id, direction }`, lead first (default `[]`); `filters` the applied filter of each column id (default `{}`);
  `search` the global search text (default `""`); `offset` (default 0) and `limit` (required) the pager's.
- **What it returns:** `{ table, pager, query, reload }`. `table` holds `rows`, `status`, `busy`, `sort`, `filters`,
  `search`, `onsort`, `onfilter`, `onclearfilter`, `onclearfilters`, `onreset`, `onsearch`, `oncancel` and `onretry`
  (section 3); `pager` holds `offset`, `limit`, `total`, `unfilteredTotal`, `onpage` and `onsize`, or is `undefined`
  (CONN-25); `query` reads the current query. A column id is "served" when a map entry's `id` is that id; the first such
  entry serves it. A sort entry without an `id` is served by no entry. The "decimal text" of a number is its digits
  only, without sign, space, point or exponent (`'57'`, `'057'`).
- **Examples.** The map M is `[{ data: 'name', name: 'n', id: 'name' }, { data: 'code', name: 'c', id: 'code' },
  { data: 'status', name: 's', id: 'status' }]`, its `data` and `name` both names the server knows; the initial query
  Q0 is sort `[name asc]`, no filter, search `""`, offset 0, limit 10. Status has a categorical filter (`spec/table.md`
  section 11). A request is written as its key-value pairs in the bracketed form, `draw=1`; a missing value is `""`.
  An answer is the body `send` resolves with; A1 is `{ draw: 1, recordsTotal: 1000, recordsFiltered: 57, data: D }`, D
  a list of 10 rows. Unless a row says otherwise, the form is bracketed, the map M and the query Q0.

## 1. The request (CONN)

**CONN-01** On mount, with no first page given and every column id of the initial query's sort and filters served,
the helper MUST call `send` exactly once, with one object whose `request` is the request of the initial query and
whose `signal` is an `AbortSignal` that is not aborted.
- Example: Q0, `send` not settled: one call, with one argument; its `request` holds `draw=1`, `start=0`, `length=10`,
  `order[0][column]=0` and `order[0][dir]=asc`; its `signal` is an `AbortSignal`, `aborted` false. No further call
  while nothing changes.
- Reason: the table needs its first page, and the application's transport needs the signal to abort the request
  (PRD-B20); `send` takes one object by the rule the props of `DataTable` and `Pagination` follow (`spec/table.md`,
  Conventions, "One object argument"), so a later release can add a field without breaking a `send`.
- Layer: component.
- Traces: PRD-B20.

**CONN-02** The request MUST hold exactly these keys, each once: `draw`, `start`, `length`, `search[value]`,
`search[regex]`; for every entry `i` of the map, in index order, `columns[i][data]`, `columns[i][name]`,
`columns[i][searchable]`, `columns[i][orderable]`, `columns[i][search][value]` and `columns[i][search][regex]`; for
every sort entry `i`, `order[i][column]`, `order[i][dir]` and `order[i][name]`.
- Examples (the test compares the set of pairs; their order is not stated):

  | Map, query | Request |
  |---|---|
  | M, Q0 | `draw=1`, `start=0`, `length=10`, `search[value]=`, `search[regex]=false`; `columns[0][data]=name`, `columns[0][name]=n`, `columns[0][searchable]=true`, `columns[0][orderable]=true`, `columns[0][search][value]=`, `columns[0][search][regex]=false`; the same six for 1 (`code`, `c`) and 2 (`status`, `s`); `order[0][column]=0`, `order[0][dir]=asc`, `order[0][name]=n`: 26 pairs |
  | M plus a fourth entry `{ data: 'internal' }` (no `name`, no `id`), Q0 | the 26 pairs and the six for 3, with `columns[3][data]=internal` and `columns[3][name]=` |
  | M, the query `{ limit: 10 }` only (sort, filters, search and offset left to their defaults) | `draw=1`, `start=0`, `length=10`, `search[value]=`, `search[regex]=false` and the six pairs for each of 0, 1 and 2, no `order` key: 23 pairs |

  No other key: no `_` cache-buster, no key from the table's column order or hiding, which the helper never reads.
- Reason: these are the parameters the DataTables manual lists as sent (FETCHED 2026-11-20,
  datatables.net/manual/server-side); a backend reads columns by index, so every entry is sent, in map order, whatever
  the table shows (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-03** `columns[i][searchable]` and `columns[i][orderable]` MUST be the map entry's `searchable` and
`orderable`, `true` when not given.
- Examples (the test runs every row; entry 1 of M changed):

  | Entry 1 | `columns[1][searchable]` | `columns[1][orderable]` |
  |---|---|---|
  | as in M | `true` | `true` |
  | `orderable: false` | `true` | `false` |
  | `searchable: false, orderable: false` | `false` | `false` |

- Reason: a backend skips a column marked not searchable or not orderable, and DataTables' defaults are `true`
  (FETCHED 2026-11-18, columns.searchable); the `ssp.class.php` helper compares both with `'true'` (FETCHED
  2026-11-20, its source).
- Layer: component.
- Traces: PRD-B20.

**CONN-04** With `form` not given or `'bracketed'`, `send` MUST receive a `URLSearchParams` whose keys are the
bracketed ones and whose booleans are `true` and `false` and numbers their decimal text.
- Examples (the test runs every row): `form` not given, and `form: 'bracketed'`: the request is a `URLSearchParams`;
  `get('columns[0][search][value]')` is `""`, `get('columns[0][searchable]')` is `"true"`, `get('start')` is `"0"`.
- Reason: the bracketed form is what a DataTables client sends by default; most backends read it (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-05** With `form: 'dotted'`, `send` MUST receive a `URLSearchParams` with the values of the bracketed form under
keys that keep the list indexes in brackets and join object keys with a dot.
- Examples (the test runs every row):

  | Bracketed key | Dotted key |
  |---|---|
  | `columns[0][data]` | `columns[0].data` |
  | `columns[0][search][value]` | `columns[0].search.value` |
  | `order[0][column]` | `order[0].column` |
  | `search[value]` | `search.value` |
  | `draw` | `draw` |

  No bracketed key with an object key in brackets remains. With the sort `[]` there is no key starting with `order`.
- Reason: Spring MVC cannot bind the bracketed form; spring-data-jpa-datatables reads this one ("changing
  `column[0][data]` into `column[0].data`", its README and `jquery.spring-friendly.js`, FETCHED 2026-11-20).
- Layer: component.
- Traces: PRD-B20.

**CONN-06** With `form: 'json'`, `send` MUST receive the plain object a DataTables 2.x client builds, without its
`fixed` lists, its numbers and booleans as such.
- Example: M, Q0: the request deep-equals `{ draw: 1, start: 0, length: 10, search: { value: '', regex: false },
  columns: [{ data: 'name', name: 'n', searchable: true, orderable: true, search: { value: '', regex: false } },
  { data: 'code', name: 'c', searchable: true, orderable: true, search: { value: '', regex: false } },
  { data: 'status', name: 's', searchable: true, orderable: true, search: { value: '', regex: false } }],
  order: [{ column: 0, dir: 'asc', name: 'n' }] }`. It is an object, not a string: the
  application stringifies it and sets its own content type. With the sort `[]`, `order` is `[]`. With offset 20 and
  limit 25: `start: 20`, `length: 25`, numbers.
- Reason: a backend that binds a JSON body (spring-data-jpa-datatables' `@RequestBody DataTablesInput`, FETCHED
  2026-11-20) expects what the client's `JSON.stringify(d)` gives (PRD-B20). The client's `search.fixed` and
  `columns[i].search.fixed` lists (READ, DataTables 2.1.8 source) carry its own fixed searches, which the helper has
  none of.
- Layer: component.
- Traces: PRD-B20.

**CONN-07** `start` MUST be the query's offset and `length` its limit.
- Examples (the test runs every row): offset 0, limit 10: `start=0`, `length=10`; offset 20, limit 25: `start=20`,
  `length=25`; from offset 20, limit 10, answered, `pager.onpage(30)`: one request, `start=30`, `length=10`, and
  `pager.offset` 30 before it is settled.
- Reason: the pager is offset-based, as the protocol is (PRD-B9, PRD-B20).
- Layer: component.
- Traces: PRD-B20, PRD-B9.

**CONN-08** Each sort entry, lead first, MUST give `order[i]` with the map index of the entry serving its column id,
its direction as `asc` or `desc` and that entry's `name`; an empty sort MUST give no order entry.
- Examples (the test runs every row):

  | Map, sort | Order sent |
  |---|---|
  | M, `[name asc]` | `order[0][column]=0`, `order[0][dir]=asc`, `order[0][name]=n` |
  | M, `[code desc, name asc]` | `order[0][column]=1`, `order[0][dir]=desc`, `order[0][name]=c`, `order[1][column]=0`, `order[1][dir]=asc`, `order[1][name]=n` |
  | M reversed (Status 0, Code 1, Name 2), `[name asc]` | `order[0][column]=2`, `order[0][dir]=asc`, `order[0][name]=n` |
  | M, `[]` | no key starting with `order` |

- Reason: the backend reads the column by its index and, from a 2.x client, also by name; the lead goes first
  (PRD-B4, PRD-B20).
- Layer: component.
- Traces: PRD-B20, PRD-B4.

**CONN-09** A column's text filter MUST send its text as given in `columns[i][search][value]` with
`columns[i][search][regex]=false`; a column without a filter MUST send `""` and `false`.
- Examples (the test runs every row; Name's filter):

  | `filters.name` | `columns[0][search][value]` | `columns[0][search][regex]` |
  |---|---|---|
  | `{ kind: 'text', text: 'Beta ' }` | `Beta ` (the space kept) | `false` |
  | `{ kind: 'text', text: 'a.b' }` | `a.b` | `false` |
  | `{ kind: 'text', text: '' }` | `""` | `false` |
  | none | `""` | `false` |

- Reason: what a text filter matches is the server's (PRD-D6); the helper passes the text on unchanged (PRD-B6).
- Layer: component.
- Traces: PRD-B20, PRD-B6.

**CONN-10** A categorical filter with selected values MUST send `^(v1|v2|…)$`, the values in the order of
`selected`, each with `/ . * + ? | ( ) [ ] { } \ $ ^ -` escaped by a backslash, and `regex=true`; with none
selected, `""` and `false`.
- Examples (the test runs every row; Status's filter):

  | `selected` | `columns[2][search][value]` | `columns[2][search][regex]` |
  |---|---|---|
  | `['active']` | `^(active)$` | `true` |
  | `['inactive', 'active']` | `^(inactive\|active)$` | `true` |
  | `['a.b', 'x-(1)', 'a/b']` | `^(a\.b\|x\-\(1\)\|a\/b)$` | `true` |
  | one value of the ten characters `*+?[]{}\$^` (in JavaScript `'*+?[]{}\\$^'`) | `^(\*\+\?\[\]\{\}\\\$\^)$` | `true` |
  | `[]` | `""` | `false` |
  | `['']`, the empty option of FILT-53 in `spec/table.md` | `^()$` | `true` |
  | `['active', '']` | `^(active\|)$` | `true` |
  | `['', 'active']` | `^(\|active)$` | `true` |

  `['']` is a selection, unlike `[]`: its empty value is sent as an empty alternative. A `\|` in a cell is the
  character `|`. A value holding the character itself: `['a|b']` sends `^(a\|b)$`
  (backslash, then pipe), `true`.

- Reason: the protocol has one search value per column, so "one of these values" is an anchored alternation that a
  backend honouring `regex` matches exactly (PRD-B7); one value keeps the group form, so the server sees one shape.
  The `ssp.class.php` helper of DataTables' examples reads no `regex` and runs every column search as
  `LIKE '%value%'` (FETCHED 2026-11-20, its source, master): there a categorical filter matches no row, and the
  server guide (PRD-D6) says so. The escaped characters are those of DataTables' own `escapeRegex` (FETCHED
  2026-11-20, DataTables 2.3.2); a JavaScript backend compiling the value with the `u` or `v` flag rejects `\-`
  (MEASURED 2026-11-20, Node 26), which the server guide also says. The empty alternative adds the empty value, and no
  other, to what the group matches, so "no value" needs no word a server must know; that `^()$` with `regex=true`
  finds exactly the rows without a value is the backend reviewer's claim (2026-11-20), not measured here, and whether
  a server counts a null as empty is the server's (PRD-D6).
- Layer: component.
- Traces: PRD-B20, PRD-B7.

**CONN-12** The global search MUST send its text as given in `search[value]`, with `search[regex]=false`.
- Examples (the test runs every row): search `beta`: `search[value]=beta`; search `a.b`: `search[value]=a.b`; search
  `""`: `search[value]=`; in every row `search[regex]=false`.
- Reason: the search box emits plain text; what matches is the server's (PRD-B25).
- Layer: component.
- Traces: PRD-B20, PRD-B25.

**CONN-37** For each state of the fixture set, `send` MUST receive on mount, in each form, the request recorded for
that state in `test/fixtures/connection-requests.json`.
- Examples (the test runs every row; the map is M with a fourth entry `{ data: 'note', searchable: false,
  orderable: false }`, no name and no id; unless a row says otherwise, the query is Q0):

  | State | Query |
  |---|---|
  | first page | Q0 |
  | a later page and another page size | offset 50, limit 25 |
  | a sort | sort `[code desc]` |
  | a two-key sort | sort `[code desc, name asc]` |
  | no sort | sort `[]` |
  | a column text filter | Name's text `Beta` |
  | a categorical filter | Status `['active', 'inactive']` |
  | a categorical value holding `\|` | Status `['a\|b']` |
  | categorical values with escaped characters | Status `['a.b', 'x-(1)', '*+?[]{}\\$^']` (JavaScript text) |
  | the empty option alone | Status `['']` |
  | the empty option with a value | Status `['active', '']` |
  | a global search | search `beta` |
  | white space kept | Name's text `  Beta  Gamma `, Status `[' x  y ']`, search ` a b ` |
  | characters form encoding changes | Name's text `Zoë`, search `a+b&c=d%` |

  The file is one JSON object: `statement` (`"CONN-37"`), `columns` (the map) and `states`, a list of `{ name,
  query, bracketed, dotted, json }` in the order of the table. `query` is the state as the helper was given it, in
  the shapes of "The query" above, for a reader of the file; the request is what a backend checks. `bracketed` and
  `dotted` each hold `pairs`, a list of `[key, value]` lists of two texts in the order sent, and `body`, their
  form-encoded text as `URLSearchParams.toString()` writes it (a space as `+`, `|` as `%7C`); `json` is the plain
  object of CONN-06. Each of the other two forms parses to `json`, with its numbers and booleans as their text
  (`"1"`, `"true"`) and without an empty `order` (no sort sends no order key, CONN-08), when a key is split at
  `[`, `]` and `.` and a number names a list index; the test checks this. An empty value is sent as `key=`, so a
  parser must keep blank values. The test fails when the requests sent and the file differ; `pnpm test
  src/lib/connection/fixtures.test.ts -u` rewrites the file, and its diff is reviewed as a change of what the helper
  sends. A state the probe's table refuses (an error on the console) fails the test before the file is compared.
- Reason: datatables-backend's tests read this file at a pinned SvelteDT commit and parse each request, so its 1.0
  is proven against what the helper really sends and a change of the wire shows on both sides (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-13** A sort intent MUST set the query at once, with offset 0, and send one request for it.
- Examples (the test runs every row; from offset 20, limit 10, the first answer settled unless a row says otherwise;
  the props are read before the request is settled):

  | Intent | The one request | `table`, `pager` |
  |---|---|---|
  | `table.onsort([code desc])` | `start=0`, `order[0][column]=1`, `order[0][dir]=desc` | `sort` `[code desc]`, `offset` 0 |
  | `table.onsort([code desc])` before the first answer (from Q0, request 1 running) | `start=0`, `order[0][column]=1`, `order[0][dir]=desc` | `sort` `[code desc]`; `pager` still `undefined` |

- Reason: a new order puts other rows on every page, so the user is shown the top of it. DataTables' draw after an
  order goes back to the first page ("The paging will be reset back to the first page", FETCHED 2026-11-20,
  datatables.net/reference/api/draw()). The sort marks follow the intent before the answer, so the user sees what
  was asked.
- Layer: component.
- Traces: PRD-B20, PRD-B4.

**CONN-28** A filter or search intent MUST set the query at once, with offset 0, and send one request for it (as
CONN-13, for the filter and search intents).
- Examples (the test runs every row; from offset 20, limit 10, the first answer settled unless a row says otherwise;
  one intent each; the props are read before the request is settled):

  | Intent | The one request | `table`, `pager` |
  |---|---|---|
  | `table.onfilter({ id: 'name', state: { kind: 'text', text: 'beta' } })` | `start=0`, `columns[0][search][value]=beta` | `filters.name` as given |
  | `table.onclearfilter({ id: 'name' })`, Name filtered by "beta" | `start=0`, `columns[0][search][value]=` | no `filters.name` |
  | `table.onclearfilters()`, Name filtered, search `x` | `start=0`, every column search `""`, `search[value]=x` | `filters` `{}`, `search` `x` |
  | `table.onsearch('beta')` | `start=0`, `search[value]=beta` | `search` `beta` |
  | `table.onsearch('beta')` before the first answer (from Q0, request 1 running) | `start=0`, `search[value]=beta` | `search` `beta`; `pager` still `undefined` |

- Reason: after the rows change, the old page may not exist; DataTables' default draw goes back to the first page
  ("The paging will be reset back to the first page", FETCHED 2026-11-20, datatables.net/reference/api/draw()). The
  marks and boxes follow the intent before the answer, so the user sees what was asked.
- Layer: component.
- Traces: PRD-B20, PRD-B8, PRD-B25.

**CONN-27** A page-size intent MUST set the query at once, with the offset of the page of the new size that holds
the first row shown, and send one request for it.
- Examples (the test runs every row; the first answer settled; the props are read before the request is settled):

  | From | Intent | The one request | `pager` |
  |---|---|---|---|
  | offset 20, limit 10 | `pager.onsize(25)` | `start=0`, `length=25` | `offset` 0, `limit` 25 |
  | offset 60, limit 10 | `pager.onsize(25)` | `start=50`, `length=25` | `offset` 50, `limit` 25 |
  | offset 50, limit 25 | `pager.onsize(10)` | `start=50`, `length=10` | `offset` 50, `limit` 10 |

- Reason: DataTables keeps the first row shown on screen when the page size changes ("Keep the start record on the
  current page", `start -= start % len`, READ 2026-11-20, DataTables 2.1.8 source), so the offset stays a whole
  number of pages of the new size (PRD-B20).
- Layer: component.
- Traces: PRD-B20, PRD-B9.

**CONN-14** `table.onreset()` MUST send one request with the initial order, no column filter, an empty search, offset
0 and the current page size.
- Examples (the test runs every row; the first answer settled, then sort `[code desc]`, Name filtered by "beta", search
  `x`, limit 25, offset 50, each answered):

  | Initial sort | The one request | `table`, `pager`, read before it is settled |
  |---|---|---|
  | `[name asc]` (Q0) | `order[0][column]=0`, `order[0][dir]=asc`; every column search `""`; `search[value]=`; `start=0`, `length=25` | `sort` `[name asc]`, `filters` `{}`, `search` `""`, `offset` 0, `limit` 25 |
  | `[]` | no `order` key; the rest as above | `sort` `[]`; the rest as above |

- Reason: "Reset table" undoes what narrows and orders the rows (PRD-B8); the page size is the user's reading
  preference, not a narrowing, and "Reset table" shows only for sort and filters (FILT-30).
- Layer: component.
- Traces: PRD-B20, PRD-B8.

**CONN-15** `draw` MUST be 1 in the first request and one more in every later request, whatever sent it.
- Example: mount, answered by A1; `pager.onpage(10)`, answered by A1 with `draw: 2`; `pager.onpage(20)`: `draw` 1,
  2, 3.
- Reason: the answer echoes `draw` as a check that it answers the request sent (CONN-18); which request an answer
  belongs to the helper knows from the call of `send` itself (CONN-22) (PRD-B20). Stated limit, not tested: the
  counter starts at 1 for each helper and has no upper bound; at ten requests a second it reaches 2^31-1, where a
  backend reading `draw` as a 32-bit integer would overflow, after 6.8 years.
- Layer: component.
- Traces: PRD-B20.

**CONN-16** A sort on a column id that no map entry serves, in a sort intent, in the initial query or in the
query of a `reload()`, MUST send nothing, keep the query, and call `onerror` once with an `Error` naming that column
id when it has one.
- Examples (the test runs every row; map M without entry 1's `id`; for an intent, the first answer settled):

  | Intent or mount | `send` calls after it | `table.sort` | `onerror` |
  |---|---|---|---|
  | `table.onsort([code asc])` | none | `[name asc]` | once, message holds `code` |
  | mount with sort `[code asc]` | none | `[code asc]` | once, message holds `code` |
  | `reload()` after that mount | none | `[code asc]` | once more, message holds `code` |
  | mount with sort `[{ direction: 'asc' }]` (no `id`; plain JavaScript) | none | as given | once (no id to name) |

  After a refused mount, `table.status` is `'failed'`.

- Reason: without an index the backend cannot be told which column; sending the request without it would show rows
  that do not match the marks, and an entry without an `id` would otherwise match the first map entry without one,
  and the sort would go to the wrong column with no error (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-29** A filter on a column id that no map entry serves, in a filter intent, in the initial query or in the
query of a `reload()`, MUST send nothing, keep the query, and call `onerror` once with an `Error` naming that column
id (as CONN-16, for the filters).
- Examples (the test runs every row; map M without entry 1's `id`; for an intent, the first answer settled):

  | Intent or mount | `send` calls after it | `table.filters` | `onerror` |
  |---|---|---|---|
  | `table.onfilter({ id: 'code', state: { kind: 'text', text: 'B' } })` | none | `{}` | once, message holds `code` |
  | mount with filters `{ code: { kind: 'text', text: 'B' } }` | none | as given | once, message holds `code` |
  | `reload()` after that mount | none | as given | once more, message holds `code` |

  After the refused mount, `table.status` is `'failed'`.

- Reason: without an index the backend cannot be told which column; sending the request without it would show rows
  that do not match the boxes (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

## 2. The answer (CONN)

**CONN-17** For an answer it can map, the helper MUST set `table.rows` to the answer's `data` itself,
`pager.total` to `recordsFiltered`, `pager.unfilteredTotal` to `recordsTotal`, `table.status` to `'ready'` and
`table.busy` to `false`.
- Examples (the test runs every row):

  | Answer | Result |
  |---|---|
  | A1 | `table.rows === D`; `pager.total` 57, `pager.unfilteredTotal` 1000; `'ready'`, not busy; `onerror` not called |
  | A1 with `draw: '1'` or `draw: '01'`, or without `draw` | the same: a `draw` given as text is read as its decimal number |
  | A1 with `recordsFiltered: '57'` and `recordsTotal: '1000'` | the same: `pager.total` the number 57, `pager.unfilteredTotal` 1000 |
  | A1 with `recordsFiltered: '057'` | the same: `pager.total` 57 |
  | A1 with `error: ''`, `error: null`, `error: false`, `error: 0` or `errorCode: 'X'` | the same: no error |
  | A1 with an extra field `debug: 1`, each row holding `DT_RowId` | the same; each row as given |

- Reason: rows are passed on as given, never deeply reactive (PRD-B20, MEASURED 2026-11-17 in the PRD); the filtered
  count is the total and the unfiltered one is the information line's (PRD-B26). DataTables reads both counts with
  `parseInt` and an `error` by its truth (READ 2026-11-20, DataTables 2.1.8 source); a count as text is common (a
  PostgreSQL `COUNT` arrives as a string through node-postgres, INFERRED).
- Layer: component.
- Traces: PRD-B20, PRD-B26.

**CONN-18** An answer it cannot map MUST be a failure: `table.status` `'failed'`, `table.busy` `false`, `table.rows`
as before, and `onerror` called once with an `Error`.
- Examples (the test runs every row; the request sent `draw=1`):

  | Answer | Why | The message after `The answer does not match the request: ` |
  |---|---|---|
  | `null`, `'ok'`, `undefined` | not an object | `it is not an object.` |
  | A1 without `recordsTotal`; without `recordsFiltered`; without `data` | a field missing | `recordsTotal is not a count.`; `recordsFiltered is not a count.`; `data is not a list.` |
  | A1 with `recordsFiltered` -1, 1.5, `'5x'`, `'-1'`, `''`, 2^53, `null`, `'1e3'`, `'+5'`, `' 5'`, `'5.0'`, `'9007199254740993'` | neither a safe non-negative integer nor its decimal text (the same for `recordsTotal`) | `<that field> is not a count.` |
  | A1 with `data: {}`; `[]` | `data` is not a list (the answer `[]` is an object without a list `data`) | `data is not a list.` |
  | A1 with `draw` 2, `'2'`, `null`, `'1a'`, `' 1'`, `'1e0'`, `'+1'`, `'1.0'` | `draw` given and neither the number sent nor its decimal text | `draw is not the one sent.` |
  | A1 whose `recordsTotal` is a getter that throws, or whose `data` is a revoked `Proxy` | cannot be read | `it cannot be read.` |

  With A1 on screen, the second request answered by A1 with `draw: 2` and without `data`: `'failed'`, `busy` false,
  message `... data is not a list.` With A1 on screen, `pager.onpage(10)`, its request sent with `draw=2` and answered
  by A1 (`draw: 1`, the first request's): `'failed'`, `table.rows === D`, message `... draw is not the one sent.` In
  every row `onerror` receives an `Error` with no `cause`, whose message names the first check that fails, in the
  order: cannot be read; not an object; truthy `error` (CONN-19); `data`; `recordsFiltered`; `recordsTotal`; `draw`;
  and holds no value from the answer.

- Reason: a wrong table is worse than none; a total that is not a safe integer breaks the pager (PRD-B9); the manual's
  `draw` echoes the request's counter, and an answer for another request is the helper's failure (PRD-B20). The
  field's name lets a server's developer fix the answer without the network log; it is the protocol's, never a value
  (PRD-S4). DataTables names the kind of failure ('Invalid JSON response', 'Ajax error'; FETCHED 2026-11-24,
  DataTablesSrc ad98978 js/core/ajax.ts l.104-108).
- Layer: component.
- Traces: PRD-B20, PRD-B9.

**CONN-19** An answer whose `error` is true as a JavaScript condition MUST be a failure whatever its counts and
data.
- Examples (the test runs every row; in each row `table.status` is `'failed'` and `onerror` is called once):

  | Answer | Result |
  |---|---|
  | A1 with `error: 'SQL near WHERE'` | `'failed'` |
  | A1 with `error: true` | `'failed'` |
  | `{ draw: 1, recordsTotal: 0, recordsFiltered: 0, data: [], error: 'x', errorCode: 'invalid_filter' }` | `'failed'`, not `'ready'` with the empty text |
  | `{ error: 'x' }` alone (no `draw`, counts or `data`) | `'failed'` |

  In each row `onerror` receives an `Error` whose message is `The answer reports an error.`, which holds no text from
  the answer. (`error` given as `''`, `null`, `false` or `0` is no error: CONN-17.)
- Reason: the manual's `error` means the script failed, so its counts and rows are not to be trusted; DataTables
  tests it by its truth (READ 2026-11-20, 2.1.8 source) (PRD-B20, PRD-B15). A refused request answered with 0 rows
  would read as "no data" (PRD-B15); DataTables' reference script answers a fatal error as `{"error": msg}` alone,
  with HTTP 200 (`ssp.class.php` ad98978 l.533-540, FETCHED 2026-11-24).
- Layer: component.
- Traces: PRD-B20, PRD-B15.

**CONN-26** After a failure caused by an answer, no text from that answer MUST appear on screen.
- Examples (the test runs every row; the document is read after the failure, and holds the failed text):

  | Answer | Text the document does not hold |
  |---|---|
  | A1 with `error: 'SQL near WHERE'` | `SQL near WHERE` |
  | A1 with `error: true` and `data` `[{ id: 'x1', name: 'leak-41' }]` | `leak-41` |
  | A1 with `error: 'x'`, `errorCode: 'invalid_filter'` | `invalid_filter` |

  In every row the document holds the failed message (`messages.failed`, "The data could not be loaded.").

- Reason: server text and error messages may hold row values and reach screenshots (PRD-S4, PRD-B20); what
  `onerror` receives is the application's to log. The rows beside an `error` are server text too (CONN-19); an
  application that wants its own text for a code passes it as `messages.failed`.
- Layer: component.
- Traces: PRD-B20, PRD-S4.

**CONN-20** A `send` that rejects or throws MUST be a failure: `table.status` `'failed'`, `table.busy` `false`,
`table.rows` as before, and `onerror` called once with the rejection itself.
- Examples (the test runs every row): `send` rejects with `Error('boom: row 7')`: the failed message (`messages.failed`,
  "The data could not be loaded.") shows; `boom` and `row 7` are absent from the document; `send` rejects with an
  `Error` E: `onerror(E)`, the same object; `send` throws E when called: the same; A1 on screen,
  `table.onsort([code desc])`, its `send` rejects: `'failed'`, `busy` false, `table.sort` `[code desc]`,
  `table.rows === D`; `send` returns `undefined` (plain JavaScript, no promise): `'failed'`, `onerror` called once with
  a `TypeError`.
- Reason: the application's transport rejects every answer that is not a success (an HTTP status outside 2xx
  included); the application decides what it means (PRD-B20). The rejection reaches `onerror` only: the failed state
  shows `messages.failed` and nothing from the rejection.
- Layer: component.
- Traces: PRD-B20.

**CONN-21** The `Error` of an answer's failure MUST carry `code`: the answer's `errorCode` when that is a string,
else `null`.
- Examples (the test runs every row):

  | Answer | `code` |
  |---|---|
  | A1 with `error: 'x'`, `errorCode: 'TIMEOUT'` | `'TIMEOUT'` |
  | A1 with `error: 'x'`, `errorCode: 42` | `null` |
  | A1 with `error: 'x'` | `null` |
  | A1 with `error: 'x'`, `error_code: 'TIMEOUT'` (the name before datatables-backend 0.9.0) | `null` |
  | A1 without `recordsTotal`, with `errorCode: 'TIMEOUT'` | `'TIMEOUT'` |
  | `{ error: 'x' }` alone | `null` |

- Reason: the application can tell a refusal it knows from any other without reading server text (PRD-B20); the
  code is passed as given, the helper maps none.
- Layer: component.
- Traces: PRD-B20.

**CONN-38** Each answer of datatables-backend's answer set in `test/fixtures/datatables-backend-answers.json`, given
to the helper as the answer of its first request, MUST give the result its row states.
- Examples (the test runs every row; `send` resolves with the answer's `body` when its `status` is 2xx and rejects
  otherwise, as the options say):

  | Answer of the set | Result |
  |---|---|
  | each entry of `answers`, one per state of CONN-37 in its order | `'ready'`; `table.rows` its `data` itself, `pager.total` its `recordsFiltered`, `pager.unfilteredTotal` its `recordsTotal`; `onerror` not called |
  | each of the first eight entries of `refusals`: `invalid_filter`, `invalid_character`, `value_too_long`, `too_many_words`, `request_too_large`, `invalid_date`, `invalid_number`, `page_out_of_range` (PRD-E2's codes), each status 200 with an `error` | `'failed'`; `onerror` once, message `The answer reports an error.`, `code` that code (CONN-19, CONN-21) |
  | the ninth, `malformed (422)` | `'failed'`; `onerror` once, with the rejection (CONN-20) |

  The file is a byte-for-byte copy of `tests/fixtures/sveltedt/answers.json` of hniedner/datatables-backend at
  commit `49afc7122650a4629018e67a489aa2d21c91a21b` (its pull request #382), sha256
  `bbf66c48e87fe958786f52cf5755a03a0e133ef218f690a488e34b762055537b`. The test fails when the file's checksum is not
  the pin's, when the set's `requests.sha256` is not the checksum of CONN-37's file (the requests changed, so the
  set must be answered again), or when its states or refusals are not those of the table. The pin is a full commit
  hash, moved on purpose only, never a branch: a new set is copied from a new pin, which this statement and the test
  then name. When datatables-backend tags v1.0.0 with this file unchanged, the pin moves to that release.
- Reason: the answer mapper is proven against what a real backend sends for the requests the helper really sends
  (CONN-37), so a change of the wire on either side fails a test in both repositories (PRD-B20). datatables-backend's
  tests produce the same set on SQLite and on OpenSearch (its reviewer's report, 2026-12-02, not checked here).
- Layer: component.
- Traces: PRD-B20.

**CONN-22** The answer or rejection of a request that a later request superseded MUST change nothing and MUST NOT call
`onerror`.
- Examples (the test runs every row; request 1 is sent, then a later intent sends request 2, as the row says; D2 is a
  list of rows other than D):

  | Before | The later intent | Settled, in this order | `table` and `pager` | `onerror` |
  |---|---|---|---|---|
  | mount, request 1 running | `table.onsort([code desc])` | request 1 with A1 | still `'loading'`, no rows | not called |
  | mount, request 1 running | `reload()` | request 1 rejects | still `'loading'` | not called |
  | mount, request 1 running | `table.onsort([code desc])` | request 2 with A1 with `draw: 2` and data D2, then request 1 with A1 | `rows === D2`, request 2's totals | not called |
  | A1 on screen, `pager.onpage(10)` running | `pager.onpage(20)` | the `onpage(10)` request (draw 2) rejects | `'ready'`, `busy` true, `rows === D` | not called |

- Reason: only the latest request's answer matches the marks and boxes on screen (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-30** The signal of a request MUST be aborted when a later request is sent, the request is cancelled (CONN-33,
CONN-34) or the component unmounts while it is still running, and MUST NOT be aborted once it has settled.
- Examples (the test runs every row):

  | Before | Then | Signal of request 1 | Signal of request 2 |
  |---|---|---|---|
  | mount, request 1 running | `table.onsort([code desc])` | aborted | not aborted |
  | mount, request 1 running | the component unmounts | aborted | none sent |
  | mount, request 1 running | `table.oncancel()` | aborted | none sent |
  | A1 settled | `pager.onpage(10)` | not aborted | not aborted |
  | A1 settled | `pager.onpage(10)`, then the component unmounts | not aborted | aborted |
  | the map `M` without the entry of column id `code`, mount, request 1 running | `table.onsort([code asc])`, refused (CONN-16) | not aborted | none sent |

- Reason: a request whose result will not be used need not run on. This is best practice with no PRD sentence behind
  it (DEP-59), traced to PRD-B20. One signal covers both triggers: the helper aborts it whether a later request or
  the unmount ends the request's use, and so does a cancel. TanStack Query aborts the signal of a query that is out of date or inactive,
  and React's guide asks an effect's cleanup to "either abort the fetch or ignore its result" (FETCHED 2026-11-24);
  DataTables lets a superseded server-side request run (DEP-59). A refused intent sends nothing, so it aborts
  nothing (CONN-16). The test calls the documented `unmount` that Testing Library's `render` returns.
- Layer: component.
- Traces: PRD-B20.

**CONN-31** The answer or rejection of a request still running when the component unmounts MUST change nothing and
MUST NOT call `onerror`.
- Examples (the test runs every row; each request is settled after the component unmounted):

  | Before the unmount | The request settles | `table` and `pager` | `onerror` |
  |---|---|---|---|
  | mount, request 1 running | request 1 rejects with a `DOMException` named `AbortError` | `'loading'`, `pager` `undefined` | not called |
  | mount, request 1 running | request 1 with A1 | `'loading'`, no rows, `pager` `undefined` | not called |
  | A1 on screen, `pager.onpage(10)` running | request 2 with `null` | `'ready'`, `busy` true, `rows === D` | not called |

- Reason: unmounting aborts the running request (CONN-30), and the rejection that follows is the application's
  cancellation, not a failure. This extends PRD-B20's rule for a cancelled request ("only the latest request's
  answer is used"; the `oncancel` sentence excepts a cancelled request's rejection) to the unmount; an answer with
  nowhere to show it must not reach `onerror` either.
- Layer: component.
- Traces: PRD-B20.

**CONN-32** When a request fails, the helper MUST set `table.status` `'failed'` and `table.busy` `false` BEFORE it
calls `onerror`; when the sort is refused on the load path (CONN-16), it MUST set `table.status` `'failed'` BEFORE it
calls `onerror` and leave `table.busy` as it was. So an intent called from inside `onerror` leaves the helper in the
state that call set (`'loading'`), never overwritten by the failure that called it.
- Examples (the test runs every row; the `send` of the retry is not answered):

  | The failure | Called from `onerror` | `send` calls | `onerror` calls | `table.status` | `table.busy` |
  |---|---|---|---|---|---|
  | `send` rejects | the connection's `reload()` | 2 | 1 | `'loading'` | `false` |
  | the answer is `null` (CONN-18) | the connection's `reload()` | 2 | 1 | `'loading'` | `false` |
  | `send` rejects | `table.onsort` with `[name desc]` | 2 | 1 | `'loading'` | `false` |
  | the mount's `load()` refuses the sort (no entry serves `code`) | `table.onsort` with `[name asc]` | 1 | 1 | `'loading'` | `false` |

- Reason: a retry from `onerror` is a normal consumer pattern (PRD-B20: `onretry` and `reload()` send the current
  query again); if the failure were written after `onerror`, it would overwrite the retry's `'loading'`. After a
  failure the retry runs as `'loading'` with `busy` false, rows kept or not (CONN-23).
- Layer: component.
- Traces: PRD-B20.

**CONN-23** A request MUST run as `table.busy` true with the rows kept while an answer is on screen, and as
`table.status` `'loading'` while none is.
- Examples (the test runs every row):

  | Before the request | While it runs |
  |---|---|
  | mounted, nothing answered | `'loading'`, `busy` false |
  | A1 on screen | `'ready'`, `busy` true, `rows === D` |
  | an answer of 0 rows on screen | `'ready'`, `busy` true |
  | the last request failed | `'loading'`, `busy` false |

- Reason: rows on screen stay readable while the next page loads; a first load or one after a failure has nothing to
  keep (PRD-B15, PRD-B20).
- Layer: component.
- Traces: PRD-B20, PRD-B15.

**CONN-24** `reload()` and `table.onretry()` MUST each send the current query again, with the next `draw`, when every
column id of its sort and filters is served (else CONN-16, or CONN-29 for a filter).
- Examples (the test runs every row, once with `reload()` and once with `table.onretry()`, called once after the
  settles named):

  | Before the call | The request it sends |
  |---|---|
  | A1 | `draw=2`; every other pair as in request 1 |
  | request 1 answered by an answer it cannot map (CONN-18) | `draw=2`; every other pair as in request 1 |
  | A1, then `pager.onpage(10)` answered by an answer it cannot map | `draw=3`; every other pair as in request 2, `start=10` included |
  | mount, `table.onsort([code desc])`, cancelled (CONN-34) | `draw=3`; `order[0][column]=1`, `order[0][dir]=desc`; `table.status` `'loading'` |

  With the stopped state on screen (mount, cancelled), a press of "Try again" in the probe sends one request, `draw=2`.

- Reason: the application retries a failed, stopped or stale page without changing what the user chose (PRD-B20);
  `table.onretry` is the `onretry` of `DataTable`, so "Try again" does what `reload()` does (PRD-B24). After a
  failed page change the query keeps the page asked for (CONN-25), so `reload()` sends that page again. DataTables'
  `ajax.reload()` returns to the first page unless its `resetPaging` is `false` (FETCHED 2026-11-24,
  datatables.net/reference/api/ajax.reload()); `reload()` here is a retry, as PRD-B20 says.
- Layer: component.
- Traces: PRD-B20, PRD-B24.

**CONN-25** `pager` MUST be `undefined` until the first answer the helper maps, and given from then on.
- Examples (the test runs every row):

  | After | `pager` | `Pagination` in the probe |
  |---|---|---|
  | mount, nothing settled | `undefined` | none |
  | the first request fails | `undefined` | none |
  | A1 | `offset` 0, `limit` 10, `total` 57, `unfilteredTotal` 1000 | shown |
  | A1, then `pager.onpage(10)` answered by an answer it cannot map (CONN-18) | `offset` 10, `limit` 10, `total` 57, `unfilteredTotal` 1000 | shown |
  | the row above, then `reload()`, cancelled (CONN-34) | `offset` 10, `limit` 10, `total` 57, `unfilteredTotal` 1000 | shown |

  After a failed or stopped page change the pager stays at the page asked for, with the totals of the last answer mapped.

- Reason: the pager has no state for a total not yet known, so the application shows it only once its props exist
  (PRD-B20, PRD-B9). A retry (`reload()`, CONN-24) sends the page that failed, as DataTables
  keeps the start of a failed page change (FETCHED 2026-11-23, DataTablesSrc ad98978, js/core/page.ts l.58-64), and
  the failed and the stopped states show no rows that the pager could contradict (STATE-07 and STATE-20 in
  `spec/table.md`).
- Layer: component.
- Traces: PRD-B20, PRD-B9.

## 3. Cancel and Try again (CONN)

These statements add `table.oncancel` and `table.onretry`, the `oncancel` and `onretry` of `DataTable` (PRD-B23,
PRD-B24); `table.onretry` is in CONN-24. A request is "cancelled" when `table.oncancel()` is called while it runs.
An answer is "on screen" while a request runs as `busy` with the rows kept (CONN-23); while one runs as `'loading'`
(none answered yet, or after a failure, whose rows the failed state does not show) none is.
In the outside-in rows the probe passes both to `DataTable`, the test runs with fake timers, waits 6000 ms after the
request is sent, until "Cancel" shows (STATE-17 in `spec/table.md`), and presses it.

**CONN-33** `table.oncancel()` while a request runs with an answer on screen MUST abort that request's signal, set
`table.busy` `false`, return the query to the one the answer on screen was asked with, and send no request.
- Examples (the test runs every row; A1 on screen, from Q0, then the intents named, unsettled, then
  `table.oncancel()`):

  | Intents | After the cancel |
  |---|---|
  | `pager.onpage(10)` | `pager.offset` 0 |
  | `pager.onsize(25)` | `pager.limit` 10 |
  | `table.onsort([code desc])` | `table.sort` `[name asc]` |
  | `table.onfilter({ id: 'name', state: { kind: 'text', text: 'beta' } })` | `table.filters` `{}` |
  | `table.onsearch('beta')` | `table.search` `""` |
  | `table.onsort([code desc])`, then `table.onsearch('beta')` | `table.sort` `[name asc]`, `table.search` `""`; both signals aborted |

  In every row: `table.status` `'ready'`, `busy` false, `table.rows === D`, the signal of the last request aborted,
  `send` not called again, `onerror` not called; then `pager.onpage(10)` sends `order[0][column]=0`,
  `search[value]=` and `start=10`: the query returned, not only the props. With A1 answered after
  `pager.onpage(20)`, then `table.onsort([code desc])`, cancelled: `pager.offset` 20, sort `[name asc]`. With an answer
  of 0 rows on screen, `table.onsearch('x')`, cancelled: `'ready'`, `busy` false, `table.search` `""`. With the map
  `M` without the entry of `code` and the initial sort `[code asc]` (refused on mount, CONN-16),
  `table.onsort([name asc])` answered by A1, `table.onsort([name desc])` running, then `table.onreset()` refused
  (`'failed'`), cancelled: `'ready'`, `busy` false, `table.sort` `[name asc]`.
  Outside in: A1 on screen, `table.onsort([code desc])` and `table.onsearch('beta')`, "Cancel" pressed: Name's header
  has `aria-sort="ascending"`, the search box holds `""`, the pager's size select reads 10; "Cancel" is gone and focus
  is on the table (A11Y-28 in `spec/table.md`).
- Reason: the rows on screen stay the answer, so the marks, boxes and pager must say what that answer was asked
  with (PRD-B20: "so the sort and filter marks and the filter boxes match the rows"); the return is to what is already
  shown, so it needs no request.
- Layer: component.
- Traces: PRD-B20, PRD-B23.

**CONN-34** `table.oncancel()` while a request runs with no answer on screen MUST abort that request's signal, set
`table.status` `'stopped'`, keep the query, and send no request.
- Examples (the test runs every row; then `table.oncancel()`):

  | Before the cancel | After it |
  |---|---|
  | mount, request 1 running | `'stopped'`, `pager` `undefined` |
  | mount, `table.onsort([code desc])` running | `'stopped'`, `table.sort` `[code desc]` |
  | A1, `pager.onpage(10)` answered by `null`, `reload()` running | `'stopped'`, `pager.offset` 10 |

  In every row: `busy` false, the signal of the last request aborted, `send` not called again, `onerror` not called.
  Outside in: mount, "Cancel" pressed: the document holds "Loading stopped" and "Try again".
- Reason: with nothing on screen there is no answered query to return to; the stopped state says the user ended the
  load and keeps what was asked, so "Try again" sends it (PRD-B20, PRD-B24).
- Layer: component.
- Traces: PRD-B20, PRD-B24.

**CONN-35** The answer or rejection of a cancelled request MUST change nothing and MUST NOT call `onerror`.
- Examples (the test runs every row; the request settles after the cancel):

  | Cancelled | It settles | `table` and `pager` |
  |---|---|---|
  | mount, request 1 running | with A1 | `'stopped'`, `pager` `undefined` |
  | mount, request 1 running | rejects with a `DOMException` named `AbortError` | `'stopped'` |
  | mount, request 1 running | rejects with `Error('x')` | `'stopped'` |
  | mount, request 1 running | with `null` | `'stopped'` |
  | A1 on screen, `pager.onpage(10)` running | with A1 with `draw: 2` and data D2 | `'ready'`, `rows === D`, `pager.offset` 0 |

  In every row `onerror` is not called.
- Reason: the user chose to stop; a transport may reject an aborted request with any error, or answer anyway, and
  neither is the user's failure nor the rows asked for (PRD-B20: "dropped ... whatever error the application's `send`
  raises").
- Layer: component.
- Traces: PRD-B20.

**CONN-36** `table.oncancel()` while no request runs MUST change nothing and send nothing.
- Examples (the test runs every row):

  | Before the cancel | After it |
  |---|---|
  | A1 on screen | `'ready'`, `busy` false; request 1's signal not aborted |
  | request 1 rejected | `'failed'`; `onerror` called once, as before |
  | mount, cancelled | `'stopped'` |
  | A1 on screen, `pager.onpage(10)`, cancelled | `'ready'`, `busy` false, `rows === D`, `pager.offset` 0 |
  | mount with a sort no entry serves (CONN-16) | `'failed'`; `onerror` called once, as before |

  In every row `send` is not called again.
- Reason: a press can arrive after the answer that ends the wait; it must not stop, fail or return anything then.
- Layer: component.
- Traces: PRD-B20.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| CONN-01 | PRD-B20 |
| CONN-02 | PRD-B20 |
| CONN-03 | PRD-B20 |
| CONN-04 | PRD-B20 |
| CONN-05 | PRD-B20 |
| CONN-06 | PRD-B20 |
| CONN-07 | PRD-B20, PRD-B9 |
| CONN-08 | PRD-B20, PRD-B4 |
| CONN-09 | PRD-B20, PRD-B6 |
| CONN-10 | PRD-B20, PRD-B7 |
| CONN-12 | PRD-B20, PRD-B25 |
| CONN-13 | PRD-B20, PRD-B4 |
| CONN-14 | PRD-B20, PRD-B8 |
| CONN-15 | PRD-B20 |
| CONN-16 | PRD-B20 |
| CONN-17 | PRD-B20, PRD-B26 |
| CONN-18 | PRD-B20, PRD-B9 |
| CONN-19 | PRD-B20, PRD-B15 |
| CONN-20 | PRD-B20 |
| CONN-21 | PRD-B20 |
| CONN-22 | PRD-B20 |
| CONN-23 | PRD-B20, PRD-B15 |
| CONN-24 | PRD-B20, PRD-B24 |
| CONN-25 | PRD-B20, PRD-B9 |
| CONN-26 | PRD-B20, PRD-S4 |
| CONN-27 | PRD-B20, PRD-B9 |
| CONN-28 | PRD-B20, PRD-B8, PRD-B25 |
| CONN-29 | PRD-B20 |
| CONN-30 | PRD-B20 |
| CONN-31 | PRD-B20 |
| CONN-32 | PRD-B20 |
| CONN-33 | PRD-B20, PRD-B23 |
| CONN-34 | PRD-B20, PRD-B24 |
| CONN-35 | PRD-B20 |
| CONN-36 | PRD-B20 |
| CONN-37 | PRD-B20 |
| CONN-38 | PRD-B20 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B20 | CONN-01 to CONN-10, CONN-12 to CONN-38 | in part: the export path is PKG-06 of `spec/package.md`; reading and writing the query, and the first page loaded on the server come with later parts |
| PRD-B4 | CONN-08, CONN-13 | in part: the rest is `spec/table.md`'s |
| PRD-B6 | CONN-09 | in part: the rest is `spec/table.md`'s |
| PRD-B7 | CONN-10 | in part: the rest is `spec/table.md`'s |
| PRD-B8 | CONN-14, CONN-28 | in part: the rest is `spec/table.md`'s |
| PRD-B9 | CONN-07, CONN-18, CONN-25, CONN-27 | in part: the rest is `spec/table.md`'s |
| PRD-B15 | CONN-19, CONN-23 | in part: the rest is `spec/table.md`'s |
| PRD-B23 | CONN-33 | in part: the rest is `spec/table.md`'s |
| PRD-B24 | CONN-24, CONN-34 | in part: the rest is `spec/table.md`'s |
| PRD-B25 | CONN-12, CONN-28 | in part: the rest is `spec/table.md`'s |
| PRD-B26 | CONN-17 | in part: the rest is `spec/table.md`'s |
| PRD-S4 | CONN-26 | in part: the rest is `spec/table.md`'s |

PRD-D6, the server guide, is cited in the reasons of CONN-09 and CONN-10 and traced by none: its text is the guide's.
