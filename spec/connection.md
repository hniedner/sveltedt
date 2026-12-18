# The connection helper: spec

- **Name:** `createConnection`, the connection helper of SvelteDT (`@coding_doc/sveltedt/connection`, an export of
  `package.json`), which connects `DataTable` and `Pagination` to a server that speaks the DataTables
  server-side protocol (PRD-B20).
- **Status:** parts 1 to 4 of the helper's spec. Later parts add their statements to this file; each statement's
  `Traces:` line names the requirements it covers.
- **Scope:** part 1: the request the helper sends (its keys, its three forms, the query's sort, filters, search,
  offset and limit, `draw`), the return to the first page and "Reset table", the answer it maps and the answers it
  refuses, `onerror`, dropping a superseded answer, aborting a superseded or unmounted request, `busy` and `loading`,
  the pager props before the first answer, `reload()`, the empty option of a categorical filter (in CONN-10; the id
  CONN-11 stays unused), the checked-in set of the requests it sends (CONN-37) and datatables-backend's answers to
  them (CONN-38). Part 2 (section 3): cancel, the stopped state and `onretry` (PRD-B23, PRD-B24). Part 3 (section 4):
  the first page loaded on the server and the request builder for it (PRD-B20). Part 4 (section 5): reading and
  writing the query (PRD-B20). The text of the four parts holds 53 statements. A later part: the contract tests
  against the recorded backends (PRD-W11), which need recordings not yet made.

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
  `query`, the initial query (required); `onerror(error)`; `answer`, the answer body for `query`, loaded on the
  server (section 4). Every statement of sections 1 to 3 is without `answer`. Where a statement says what `send` receives, it
  means the `request` of the one object `send` is called with.
- **The query** is `{ sort, filters, search, offset, limit }` with the shapes of `spec/table.md`: `sort` a list of
  `{ id, direction }`, lead first (default `[]`); `filters` the applied filter of each column id (default `{}`);
  `search` the global search text (default `""`); `offset` (default 0) and `limit` (required) the pager's.
- **What it returns:** `{ table, pager, query, reload }`. `table` holds `rows`, `status`, `busy`, `sort`, `filters`,
  `search`, `pageInfo` (CONN-55), `onsort`, `onfilters`, `onreset`, `onsearch`, `oncancel` and `onretry`
  (section 3); `pager` holds `offset`, `limit`, `total`, `unfilteredTotal`, `onpage` and `onsize`, or is `undefined`
  (CONN-25); `query` reads the current query. A column id is "served" when a map entry's `id` is that id; the first such
  entry serves it. A sort entry without an `id` is served by no entry. The "decimal text" of a number is its digits
  only, without sign, space, point or exponent (`'57'`, `'057'`).
- **A column id in a refusal** is named by one rule, the local query function's too (`spec/local.md`, LOCAL-63): an
  id of more than 64 UTF-16 units by its length alone ("an id of 65 characters"); any other in double quotes as JSON
  writes it, each control, format, line-separator or paragraph-separator character (Unicode Cc, Cf, Zl, Zp) written as
  `\u` and four lower-case hex digits, a character past U+FFFF as its two UTF-16 units (CONN-58).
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

**CONN-56** While the table's `columnState` hides a column and gives a display order other than the map's, the
request MUST still hold every map entry, the hidden one too, in map order with its `name`, and each `order[i][column]`
MUST be the map index of the entry serving the sorted column.
- Examples (the test runs every row; the probe's table given `columnState` `{ hidden: ['name'], order: ['code',
  'status', 'name'] }`, so its header row reads Code, Status):

  | Step | The request |
  |---|---|
  | mount (Q0: sort `[name asc]`, the sorted column hidden) | CONN-02's 26 pairs of M and Q0, exactly |
  | answer A1, then a press of the "Code" header's sort button | `draw=2`, `start=0`, `length=10`, `search[value]=`, `search[regex]=false`, the six pairs of each map entry as in CONN-02 (0 `name`, `n`; 1 `code`, `c`; 2 `status`, `s`), `order[0][column]=1`, `order[0][dir]=asc`, `order[0][name]=c`: 26 pairs, exactly |

  - Break that turns it red: a helper that sends the shown columns only, or in display order (Code sent as column 0).
- Reason: a backend reads `order[i][column]` as an index into `columns`, so a column state restored from the
  application's server (PRD-B33) must not shift it: the backend project's condition for keeping it out of the protocol.
- Layer: component.
- Traces: PRD-B20, PRD-B33.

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

**CONN-06** With `form: 'json'`, `send` MUST receive the plain object a DataTables 2.x or 3.x client builds, without
its `fixed` and `groups` keys, its numbers and booleans as such.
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
  | `table.onfilters({ name: { kind: 'text', text: 'beta' } })` | `start=0`, `columns[0][search][value]=beta` | `filters` as given |
  | `table.onfilters({ code: { kind: 'text', text: 'B' } })`, Name filtered by "beta" | `start=0`, `columns[0][search][value]=`, `columns[1][search][value]=B` | `filters` as given, no `filters.name` |
  | `table.onfilters({})`, Name filtered, search `x` | `start=0`, every column search `""`, `search[value]=x` | `filters` `{}`, `search` `x` |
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
0 and the current page size, when every column id of the initial sort is served; else it is refused as a sort intent
is (CONN-16), before the query changes.
- Examples (the test runs every row; the first answer settled, then sort `[code desc]`, Name filtered by "beta", search
  `x`, limit 25, offset 50, each answered):

  | Initial sort | The one request | `table`, `pager`, read before it is settled |
  |---|---|---|
  | `[name asc]` (Q0) | `order[0][column]=0`, `order[0][dir]=asc`; every column search `""`; `search[value]=`; `start=0`, `length=25` | `sort` `[name asc]`, `filters` `{}`, `search` `""`, `offset` 0, `limit` 25 |
  | `[]` | no `order` key; the rest as above | `sort` `[]`; the rest as above |

- Reason: "Reset table" undoes what narrows and orders the rows (PRD-B8); the page size is the user's reading
  preference, not a narrowing, and "Reset table" shows only for sort and filters (FILT-30). The initial order is the
  one of `options.query`, also after a written query (CONN-47), or none when that sort breaks its type (CONN-54).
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

**CONN-16** A sort on a column id that no map entry serves, in a sort intent, a reset (CONN-14), the initial query or
the query of a `reload()`, MUST send nothing, keep the query, and call `onerror` once with an `Error` naming that column
id when it has one.
- Examples (the test runs every row; map M without entry 1's `id`; for an intent, the first answer settled):

  | Intent or mount | `send` calls after it | `table.sort` | `onerror` |
  |---|---|---|---|
  | `table.onsort([code asc])` | none | `[name asc]` | once, message holds `code` |
  | `table.onsort([{ direction: 'asc' }])` (no `id`; plain JavaScript) | none | `[name asc]` | once, "The query has a sort its type does not allow." (CONN-53; no id to name) |
  | mount with sort `[code asc]` | none | `[code asc]` | once, message holds `code` |
  | `reload()` after that mount | none | `[code asc]` | once more, message holds `code` |
  | mount with sort `[{ direction: 'asc' }]` (no `id`; plain JavaScript) | none | as given | once, "The query has a sort its type does not allow." (CONN-54; no id to name) |

  A refused intent leaves `table.status` and `table.busy` as they were: `'ready'` and not busy after the first answer, and
  with a request running (after `table.onsort([name desc])`) still busy, that request not aborted.

  After a refused mount, `table.status` is `'failed'`. A `table.onsort` entry whose `id` is null, a Symbol, a BigInt or
  a function, a null entry and a hole in the list are refused as the entry with no `id` is, with the same message;
  none is thrown out of `onsort`. `table.onsort(null)` and `table.onsort(undefined)` clear the sort, as a written sort
  of that value does. Only the sort is checked: an initial query refused for another field (CONN-54) is repaired by a
  sort where the sort's rule resets that field (an offset breaking its type becomes 0).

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
  | `table.onfilters({ code: { kind: 'text', text: 'B' } })` | none | `{}` | once, message holds `code` |
  | mount with filters `{ code: { kind: 'text', text: 'B' } }` | none | as given | once, message holds `code` |
  | `reload()` after that mount | none | as given | once more, message holds `code` |

  A refused `table.onfilters` leaves `table.status` and `table.busy` as they were, a running request running (as CONN-16).
  After the refused mount, `table.status` is `'failed'`. A filter given as null in a `table.onfilters` call, which only
  plain JavaScript can pass, is refused as written filters that break their type are (CONN-53), not thrown out of
  `onfilters`; `table.onfilters(null)` and `table.onfilters(undefined)` clear the filters, as written filters of that
  value do.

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
  set must be answered again), or when its states, refusals or statuses are not those of the table. The pin is a
  full commit hash, moved on purpose only, never a branch: a new set is copied from a new pin, which this statement
  and the test then name. When datatables-backend tags v1.0.0 with this file unchanged, the pin moves to that
  release.
- Reason: the answer mapper is proven against what a real backend sends for the requests the helper really sends
  (CONN-37), so a change of the wire on either side fails a test in both repositories (PRD-B20).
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
  | A1 on screen, `table.onsort([code desc])` running, the map's entry for `code` losing its `id` in place, `reload()` refused (`'failed'`, `busy` true), then `table.onsort([name asc])` | `'loading'`, `busy` false |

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
  | `table.onfilters({ name: { kind: 'text', text: 'beta' } })` | `table.filters` `{}` |
  | `table.onsearch('beta')` | `table.search` `""` |
  | `table.onsort([code desc])`, then `table.onsearch('beta')` | `table.sort` `[name asc]`, `table.search` `""`; both signals aborted |

  In every row: `table.status` `'ready'`, `busy` false, `table.rows === D`, the signal of the last request aborted,
  `send` not called again, `onerror` not called; then `pager.onpage(10)` sends `order[0][column]=0`,
  `search[value]=` and `start=10`: the query returned, not only the props. With A1 answered after
  `pager.onpage(20)`, then `table.onsort([code desc])`, cancelled: `pager.offset` 20, sort `[name asc]`. With an answer
  of 0 rows on screen, `table.onsearch('x')`, cancelled: `'ready'`, `busy` false, `table.search` `""`. With the map
  `M` without the entry of `code` and the initial sort `[code asc]` (refused on mount, CONN-16),
  `table.onsort([name asc])` answered by A1, `table.onsort([name desc])` running, then `table.onreset()` refused
  (the query kept, `'ready'`, `busy` true), cancelled: `'ready'`, `busy` false, `table.sort` `[name asc]`. With the
  map's entry for `code` losing its `id` in place while `table.onsort([code desc])` runs after A1, `reload()` refused
  (`'failed'`, `busy` true), cancelled: `'ready'`, `busy` false, `table.sort` `[code asc]`.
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

## 4. The first page loaded on the server (CONN)

These statements add the option `answer`: the body the backend answered for the initial `query`, loaded on the server
(in a SvelteKit `load` function, for example) and passed in with that query, so the server's HTML already shows rows
and no request goes out on mount (PRD-B20). It is what `send` would have resolved with, read by the same checks
(section 2), except `draw`, which is not checked: the helper did not send that request. It counts as the answer of
draw 1. DataTables' `deferLoading` is the same option for HTML rows: it skips the first request, and the first draw
counts it (FETCHED 2026-12-08, datatables.net/reference/option/deferLoading). In the server-render rows the probe is
rendered by `svelte/server` and its body hydrated in the simulated DOM, as LOCAL-34 of `spec/local.md` does.

**CONN-39** With `answer` given and mapped, the helper MUST give at creation `table.rows` its `data` itself,
`table.status` `'ready'`, `table.busy` `false` and `pager` with the query's `offset` and `limit` and the answer's
totals, and MUST NOT call `send` on mount.
- Examples (the test runs every row; read after mount, nothing settled):

  | `answer`, query | `table`, `pager` |
  |---|---|
  | A1, Q0 | `rows === D`, `'ready'`, not busy; `offset` 0, `limit` 10, `total` 57, `unfilteredTotal` 1000 |
  | A1 with `draw: 7`, Q0; A1 with `draw: 'abc'`, Q0 | the same: the draw is not checked |
  | A1 with `recordsFiltered: '57'` and `recordsTotal: '1000'`, Q0 | the same: the counts read as numbers (CONN-17) |
  | A1, Q0 with offset 20 | the same, `offset` 20 |

  In every row `send` is not called and `onerror` is not called; the probe shows `Pagination`. `answer` given as
  `undefined` is no answer: the helper sends on mount (CONN-01), `draw=1`, `'loading'`, `pager` `undefined`.
- Reason: the server's HTML shows rows, and the browser must not ask for the page it already has (PRD-B20); with the
  totals known, the pager has its props from the start (CONN-25 holds without `answer`).
- Layer: component.
- Traces: PRD-B20.

**CONN-40** After a given answer, the first request the helper sends MUST hold `draw=2`, each later one one more,
and every other pair by the rules of sections 1 to 3.
- Examples (the test runs every row; A1 given, Q0; the requests unsettled unless a row says otherwise):

  | Then | The requests |
  |---|---|
  | `pager.onpage(10)` | `draw=2`, `start=10`, `length=10`, `order[0][column]=0` |
  | `pager.onpage(10)`, answered by A1 with `draw: 2`, then `table.onsort([code desc])` | `draw=2`, `start=10`; then `draw=3`, `start=0`, `order[0][column]=1`, `order[0][dir]=desc` |
  | `reload()` | `draw=2`; every other pair as the request of Q0 (CONN-02) |
  | `table.oncancel()` | none: nothing runs (CONN-36); `'ready'`, `rows === D` |
  | `pager.onpage(10)`, then `table.oncancel()` | `draw=2`; then `'ready'`, `rows === D`, `pager.offset` 0 (CONN-33) |
  | the query sort `[code desc]`, search `b`, offset 20, limit 5; `pager.onpage(25)`, then `table.oncancel()`, then `reload()` | `draw=2`; then `pager.offset` 20, `pager.limit` 5, `table.sort` `[code desc]`, `table.search` `b`; then `draw=3`, `start=20`, `length=5`, `search[value]=b`, `order[0][column]=1` |

- Reason: the server sent the request of draw 1 for the given answer (`createConnectionRequest` builds it with `draw=1`,
  CONN-44), so the helper's own requests go on from it. DataTables does the same: its
  `drawCount` starts at 0 (`js/model/settings.ts` l.572), the deferred first draw adds one (`js/core/draw.ts`
  l.501-503) and each Ajax request adds one more (`js/core/ajax.ts` l.164) and sends it as `draw` (l.195), so its
  first request after `deferLoading` sends `draw=2` (FETCHED 2026-12-08, DataTablesSrc 2ca6128). The given answer is
  on screen, so the rules of a request with an answer on screen hold (CONN-23, CONN-33).
- Layer: component.
- Traces: PRD-B20.

**CONN-41** An `answer` the helper cannot map, or given with a query whose sort or filters name a column id no map
entry serves, MUST give `table.status` `'failed'` at creation and `pager` `undefined`, MUST NOT call `send` on mount,
and MUST call `onerror` once, at mount, with the failure's `Error`.
- Examples (the test runs every row; Q0 unless a row says otherwise; `onerror` read in the probe's script, then after
  mount):

  | `answer`, query | `onerror` at mount |
  |---|---|
  | `null` | message `The answer does not match the request: it is not an object.` |
  | A1 without `data` | message `... data is not a list.` |
  | A1 without `recordsTotal` | message `... recordsTotal is not a count.` |
  | `{ error: 'SQL near WHERE', errorCode: 'E' }` | message `The answer reports an error.`, `code` `'E'` |
  | A1, the map M without entry 1's `id`, sort `[code asc]` | message holds `code` (CONN-16) |
  | A1, the map M without entry 1's `id`, filters `{ code: { kind: 'text', text: 'B' } }` | message holds `code` (CONN-29) |
  | `null`, the map M without entry 1's `id`, sort `[code asc]` | once: message holds `code` (the refusal; the unreadable page is reported only if a write replaces the query, CONN-52) |

  In every row `onerror` has not been called when the probe's script runs, the document holds the failed message
  (`messages.failed`) and no text from the answer, and `send` is not called. Then `table.onretry()` sends one request,
  `draw=2`, in the rows whose query is served.
- Reason: a first page that cannot be read is a failure like any answer's (CONN-18, CONN-19), and a query the helper
  cannot send would fail at the first sort or page (CONN-16, CONN-29); showing the failed state from the start says
  so before the user acts, and "Try again" loads the page in the browser (PRD-B20, PRD-B24). `onerror` waits for the
  mount because Svelte runs no `onMount` on the server, so a server render never calls the application's error
  handler, and the browser calls it once; the local data source reports at creation instead, because its failure
  comes from the page's own rows and map, which the browser computes again anyway (LOCAL-34 of `spec/local.md`).
- Layer: component.
- Traces: PRD-B20.

**CONN-42** The server render of a page with `answer` MUST show the given page, or the failed message when CONN-41
holds, and MUST NOT call `send` or `onerror`.
- Examples (the test runs every row; Q0):

  | `answer` | The server's body |
  |---|---|
  | A1 | the names `Row 0` to `Row 9` in body rows, and "Showing 1 to 10 of 57 rows (filtered from 1,000 total rows)" |
  | `null` | the failed message (`messages.failed`), no pager and no body row |
  | `{ error: 'SQL near WHERE' }` | the failed message, and not `SQL near WHERE` |

- Reason: the point of the option is the server's HTML showing rows (PRD-B20); no effect runs on the server, so the
  state is set at creation, and the server has no request to send and no error handler to call.
- Layer: component (server render).
- Traces: PRD-B20, PRD-S4.

**CONN-43** Hydrating the server render of a page with `answer` MUST keep its body rows and pager line, the same row
elements, and MUST NOT call `send`.
- Examples (the test runs every row; Q0; the server body of CONN-42 hydrated):

  | `answer` | After hydration |
  |---|---|
  | A1 | the same names and pager line; the first body row the server's element (`===`); `onerror` not called |
  | `null` | the failed message, the server's alert element (`===`); `onerror` called once |

- Reason: the browser takes over the server's rows without a request or a redraw (PRD-B20; PRD section 5.3); the
  failure reaches the application once, in the browser (CONN-41).
- Layer: component (server render, then hydration).
- Traces: PRD-B20.

**CONN-44** `createConnectionRequest(options, query)` MUST return the request `createConnection` sends on mount for
that query with those `columns` and that `form`, `draw=1`.
- Examples (the test runs every row):

  | Options, query | The request returned |
  |---|---|
  | each state of CONN-37, in each form | the state's recorded request: the same pairs in the same order and the same `body` text, or the same plain object for `json` |
  | M, `{ limit: 10 }`, and the same with `offset`, `sort`, `filters` and `search` given as `undefined` (every field but the required `limit` left to its default), in each form | the request a mounted probe's `send` receives for that query, compared as `toString()` or deep-equal |
  | a whole options object (with `send`, `onerror`, and a `query` other than the one passed) | the request of the query passed, not of `options.query`; `send` and `onerror` never called |

  Its type, without a cast (a type check): `ConnectionRequest` for a literal `{ columns, form: 'json' }` and for a
  `ConnectionJsonOptions`; `URLSearchParams` for `{ columns }`, a `form` of `'bracketed'` or `'dotted'` and a
  `ConnectionParamsOptions`; `ConnectionRequest | URLSearchParams` for a `ConnectionOptions`, a `form` typed as the
  union of the three and an optional `form: 'json'`; a `form` the types do not allow (`'jsn'`) is refused. It reads only `columns` and `form`; it holds no state, so each call returns a new
  object.
- Reason: a server that loads the first page from a DataTables backend must send the request the helper would have
  sent for the same query, or the rows on screen do not match the marks; the encoding (the column entries, the order
  names, the escaped categorical pattern, the form) is what PRD-B20 gives the helper because it is easy to get wrong.
  Draw 1 is the request the given answer counts as (CONN-40). The function imports no Svelte code, so a later export
  path with a `default` condition could carry it for a server that is not SvelteKit.
- Layer: component (the pure function beside the mounted probe).
- Traces: PRD-B20.

**CONN-45** `createConnectionRequest` MUST throw, and return no request, when a sort entry or a filter names a column
id that no map entry serves; the `Error`'s message is the helper's (CONN-16, CONN-29).
- Examples (the test runs every row; the map M without entry 1's `id`):

  | Query | Thrown |
  |---|---|
  | sort `[code asc]` | an `Error` whose message holds `code` |
  | filters `{ code: { kind: 'text', text: 'B' } }` | an `Error` whose message holds `code` |
  | sort `[{ direction: 'asc' }]` (no `id`; plain JavaScript) | an `Error` |
  | the map M; sort `[{ id: 'name', direction: 'asc,(select 1)' }]`, search `{ $ne: '' }`, and `null`, in each form | an `Error` whose message holds `sort`, `search`, and `object` (CONN-54) |

  In every row the message equals the one `onerror` receives from a probe mounted with the same map and query.

- Reason: the function has no `onerror`; a request without the column would show rows that do not match the marks,
  so it fails loudly with the message the helper gives for the same query, never skipping the entry (PRD-B20).
- Layer: component.
- Traces: PRD-B20.

**CONN-58** A refusal that names a column id MUST name it by the rule of the Conventions, as the local query function
does (`spec/local.md`, LOCAL-63).
- Examples (the test runs every row; each id as the id of a sort entry that no entry of the map M serves, thrown by
  `createConnectionRequest` (CONN-45); the message holds what the row names, and no character of the id raw past those
  shown; the same ids as LOCAL-63's):

  | Id | Named |
  |---|---|
  | `'x'.repeat(64)` | the 64 `x` in double quotes |
  | `'x'.repeat(65)` | "an id of 65 characters" |
  | `'\u{1F600}'.repeat(33)` | "an id of 66 characters" (UTF-16 units, not characters) |
  | `'a\u2028b'` | `"a\u2028b"`, the escape as six characters, no U+2028 in the message |
  | `'a\u2029b'` | `"a\u2029b"` |
  | `'\u202Eevil'` | `"\u202eevil"` |
  | `'x\u0085y'` | `"x\u0085y"` |
  | `'\uFEFFid'` | `"\ufeffid"` |
  | `'\u{E0001}t'` | `"\udb40\udc01t"` |
  | `'q"\\'` | `"q\"\\"`, as JSON writes it |

  The rule holds for a filter too: the third id as a filter's column id no entry serves gives `"a\u2028b"` with the
  escape; and `table.onsort([{ id: '\uFEFFid', direction: 'asc' }])` on a mounted probe calls `onerror` once with a
  message holding `"\ufeffid"`.
- Reason: `createConnectionRequest` runs on a server with a query read from the address, and a server may log or
  return its message; a line separator would split a log line, a bidi control would reorder what a reader sees, and an
  unbounded id would repeat the client's text at any length. One rule with the local query function, so a server
  that uses both names an id the same way.
- Layer: component.
- Traces: PRD-B20.

**CONN-59** An `Error` that `createConnectionRequest` throws, or that `onerror` receives, for what the query says
(CONN-16, CONN-29, CONN-45, CONN-53, CONN-54) MUST have the `name` `"QueryRefusal"`, as the local query function's
refusals do (`spec/local.md`, LOCAL-64); every other `Error` the helper throws or reports keeps its own `name`.
`isQueryRefusal(e)`, exported from `@coding_doc/sveltedt/connection`, MUST decide as the query module's does.
- Examples (the test runs every row; the map M without entry 1's `id` where a row names `code`):

  | Thrown or reported | `name` |
  |---|---|
  | each row of CONN-45's table, thrown by `createConnectionRequest` | `"QueryRefusal"` |
  | `table.onsort([code asc])` on a mounted probe, received by `onerror` | `"QueryRefusal"` |
  | a written query whose sort is `'id'` (CONN-53), received by `onerror` | `"QueryRefusal"` |
  | A1 with `error: 'x'` (CONN-21), received by `onerror` | `"Error"` |
  | a `send` that rejects with a `TypeError` (CONN-20), received by `onerror` | `"TypeError"` |

  `isQueryRefusal` gives the answers of LOCAL-64's list for the same values, as the query module's does, and so for
  `{ name: 'QueryRefusal', message: 5 }` (false), an object that inherits both from its prototype (true) and one of
  another name whose `message` throws when read (false, without reading it); it is true for a refusal the local query
  function throws; the query module's `isQueryRefusal` is true for a refusal `createConnectionRequest` throws. A
  refusal's `name` can be assigned and deleted as a plain `Error`'s, as LOCAL-64 states: assigned `'Other'`, it reads
  `"Other"`; deleted, it reads `"Error"`.
- Reason: `createConnectionRequest` runs on a server with a query read from the address; the route answers a refusal
  with HTTP 400 and must answer its own faults with 500, logged, without reading message text (LOCAL-64's reason). In
  the browser `onerror` receives the same error, and `String(error)` reads "QueryRefusal: ...".
- Layer: component.
- Traces: PRD-B20.

## 5. The query, read and written (CONN)

These statements add `query`, a getter and a setter on the returned object (PRD-B20: "a readable and writable
query"). A page reads it to keep the query where it chooses (the address bar, a store) and writes it to restore one.
"Equal" queries are equal in value once their defaults are filled: the same sort entries (`id`, `direction`) in the
same order, the same filters whatever their key order, each with the same text or the same selected values in the
same order, and the same search, offset and limit. A write is "before mount" while the probe's script runs (the
probe's `onconnect` writes it) or during a server render; the probe's `follow` option writes, in an `$effect` of the
probe, the query it returns, as a page that keeps its query in the address bar does. DataTables has no query object:
its API sets each part (`order()`, `search()`, `page()`, `page.len()`) and then `draw()` sends one request (FETCHED
2026-12-09, datatables.net/reference/api/draw()); a write here is those calls and the `draw()` in one.

**CONN-46** `query` MUST give the current query, every field given, with the props' own values, and the same object
while the query is unchanged.
- Examples (the test runs every row):

  | After | `query` |
  |---|---|
  | mount with `{ limit: 10 }` | `sort` `[]`, `filters` `{}`, `search` `""`, `offset` 0, `limit` 10 |
  | mount, nothing settled | Q0's fields; `query.sort === table.sort`, and so for `filters` and `search` |
  | A1, then `pager.onpage(10)` | `offset` 10, the pager's `offset` and `limit` |
  | mount, then A1 settled | the object read before it (`===`) |
  | A1, then `pager.onpage(0)` (no field changes) | the object read before it; the request `draw=2` still sent |
  | A1, `table.onsort([code desc])`, then `table.oncancel()` (CONN-33) | Q0's fields again, `query.sort === table.sort` |

- Reason: a page that keeps the query elsewhere reads one value instead of five props (PRD-B20); the same object
  while nothing changed keeps a `$derived` over it, and an effect that writes it elsewhere, from running for nothing.
- Layer: component.
- Traces: PRD-B20.

**CONN-47** A written query MUST become the query, each field it leaves out taking its default, and the helper MUST
send one request for it, aborting a running one; the offset is taken as given.
- Examples (the test runs every row; A1 settled first):

  | Write | `query`, the request |
  |---|---|
  | `{ limit: 25, search: 'b' }` | `sort` `[]` (not Q0's), `search` `'b'`, `limit` 25; `draw=2`, `start=0`, `length=25`, `search[value]=b`, no `order` key |
  | `pager.onpage(10)`, then `{ sort: [code desc], offset: 7, limit: 10 }` | request 2's signal aborted; `draw=3`, `start=7`, `length=10`, `order[0][column]=1`, `order[0][dir]=desc` |
  | `{ limit: 25, search: 'b' }` in the JSON form | the object with `draw` 2, `start` 0, `length` 25, `search` `{ value: 'b', regex: false }`, `order` `[]` |

  After `{ sort: [code desc], limit: 10 }` is answered, `table.onreset()` sends `order[0][column]=0`,
  `order[0][dir]=asc`: "Reset table" restores the sort of `options.query` (CONN-14), not the written one.
- Reason: a written query is a whole query, as the initial one is, so the same value always gives the same request;
  one write is one request, as DataTables' `draw()` after its setters (PRD-B20). A written offset is the page's
  own: the page wrote it.
- Layer: component.
- Traces: PRD-B20.

**CONN-48** A written query whose sort or filters name a column id that no map entry serves MUST send nothing, change
nothing (`query` the same object, `table.status`, `table.busy`, a running request) and call `onerror` once with an
`Error` naming that id.
- Examples (the test runs every row; map M without entry 1's `id`; A1 settled first):

  | Write | Then |
  |---|---|
  | sort `[code asc]` | `onerror` once, message holds `code`; one `send` call in all; `'ready'`, not busy |
  | filters `{ code: { kind: 'text', text: 'B' } }` | the same |
  | `pager.onpage(10)`, then sort `[code asc]` | `onerror` once; request 2 not aborted, still busy; `query` the object of offset 10 |

- Reason: a write is refused as a sort or filter intent is (CONN-16, CONN-29): the request could not tell the backend
  the column, and the rows on screen stay the ones the marks describe.
- Layer: component.
- Traces: PRD-B20.

**CONN-49** A written query equal to the current one MUST do nothing: no request, no `onerror`, `query` the same
object.
- Examples (the test runs every row; A1 settled first unless a row says otherwise):

  | Query, write | Then |
  |---|---|
  | Q0; Q0 with `offset: undefined` | one `send` call in all |
  | Q0 with Name filtered by "a" and Code by "b"; the same filters in the other key order | one `send` call in all |
  | Q0, `pager.onpage(10)`; Q0 with `offset: 10` | two `send` calls; request 2 not aborted |
  | Q0, request 1 rejected (not A1); a copy of Q0 | one `send` call, `onerror` once (the rejection), `'failed'` |
  | Q0 with A1 given, nothing settled; `follow` returning Q0, run at mount | no `send` call; `rows === D` |

  A write that differs from the query in one field sends one request, for each of: a sort direction, the order of
  the sort entries, the order of a categorical filter's selected values, a filter's kind, a filter's text, the
  search, the offset and the limit (from sort `[name asc, code asc]`, Status selected `['active', 'inactive']`, Name
  filtered by "a", search `x`, offset 10, limit 10).
- Reason: `reload()` is the way to send the same query again (CONN-24); a page that writes its query from the address
  bar at mount, and again after each navigation of its own, would otherwise send a request at mount though a first
  page was given (CONN-39), and one more after each intent.
- Layer: component.
- Traces: PRD-B20.

**CONN-50** A write inside an `$effect` MUST NOT make that effect depend on the helper's state.
- Examples (the test runs every row):
  - query `{ limit: 10 }`, `follow` returning `{ limit: 10, search }`, `search` a state of the test, `""`: A1, then
    `table.onsort([code desc])`: `follow` has run once, `table.sort` is `[code desc]`, two `send` calls. Then the
    test's `search` becomes `b`: `follow` runs again and request 3 holds `search[value]=b`.
  - map M without entry 1's `id`, query `{ limit: 10 }`, `follow` returning sort `[code asc]`, an `onerror` that adds
    the error to a list in state: `onerror` called once, the list holds one entry, one `send` call (the mount's).
- Reason: without it the page's effect would run again on each change of the query, writing its own query back over
  the user's sort or page, and an `onerror` that sets state would run the effect, and the refusal, again without end.
- Layer: component.
- Traces: PRD-B20.

**CONN-51** A write while the probe is not mounted (before mount, or after unmount) that CONN-53 does not refuse MUST
set the query, send nothing and call no `onerror`; the mount then sends that query, or refuses it there. While not
mounted `reload()`, `table.onretry` and every intent MUST send nothing either: before mount an intent is a write of
the query it gives (a refused one is reported at mount, as a refused write is), after unmount none calls `onerror`.
- Examples (the test runs every row):

  | Write | Then |
  |---|---|
  | `{ limit: 25 }` in the script | `query` read in the script has the defaults and `limit` 25; after mount one `send` call: `draw=1`, `start=0`, `length=25`, no `order` key; `onerror` not called |
  | sort `[code asc]` in the script, map M without entry 1's `id` | `query` read in the script holds that sort; `onerror` not called in the script, then once at mount, message holds `code`; `'failed'`; no `send` call |
  | `{ limit: 25 }` after A1 and an unmount | `query` has `limit` 25; one `send` call in all; `onerror` not called |
  | `{ limit: -5 }` (refused, CONN-53) after A1 and an unmount | `query` the object read before it; `onerror` not called |
  | `reload()`, `table.onretry()`, `table.onsort([code desc])`, `table.onsearch('b')`, `table.onreset()` or `pager.onpage(10)` after A1 and an unmount | one `send` call in all; `onerror` not called |
  | `reload()`, `table.onretry()`, `table.onsort([code desc])`, `table.onsearch('b')` or `table.onreset()` in the script | one `send` call in all, the mount's, `draw=1`, with the sort or search the intent set; `onerror` not called |
  | `table.onsort([code asc])` in the script, map M without entry 1's `id` | `onerror` not called in the script, then once at mount, message holds `code`; the mount sends the query without that sort |

- Reason: a page may restore its query in its script, on the server too, where no effect runs and no request can be
  sent, whether it writes the query or calls an intent; the mount is where the browser takes over (CONN-41 reports a refused initial query the same way). After
  unmount nothing is left to show an answer.
- Layer: component.
- Traces: PRD-B20.

**CONN-52** With `answer` given, a different query written before mount MUST drop that first page: `table.status`
`'loading'`, no rows and `pager` `undefined` from then on, and the mount sends the written query with `draw=2`; a
first page that could not be read is still reported at mount, and the refusal of the replaced initial query
(CONN-41) is not.
- Examples (the test runs every row):

  | `answer`; write in the script | Then |
  |---|---|
  | A1; `{ limit: 10, offset: 10 }` | in the script: `'loading'`, `rows` `[]`, `pager` `undefined`; after mount one request, `draw=2`, `start=10`, `length=10`; `onerror` not called |
  | `null`; `{ limit: 5 }` | after mount one request, `draw=2`, `length=5`; `onerror` not called in the script, then once at mount (CONN-41's message) |
  | A1; a copy of Q0 | the page kept: `rows === D`, no `send` call (CONN-49) |
  | A1; `table.onsearch('b')` (an intent, a write of its query, CONN-51) | after mount one request, `draw=2`, `search[value]=b`; `onerror` not called |
  | A1 with sort `[code asc]`, map M without entry 1's `id` (failed at creation, CONN-41); `{ limit: 10 }` | after mount one request, `draw=2`; `onerror` not called: the refused query is gone |
  | `null` with sort `[code asc]`, map M without entry 1's `id`; `{ limit: 10 }` | after mount one request, `draw=2`; `onerror` once at mount, CONN-41's message for the page: the refused query is gone, the unreadable page is not |
  | A1, and `null`; `{ limit: 10, offset: 10 }`, rendered by `svelte/server` | the body holds the loading message (`messages.loading`), no row, no pager, not the failed message; `send` and `onerror` not called |

  A query known only in the browser (one saved in `localStorage`) is written in an `$effect`, so the server's HTML
  and the hydrated page show the same state.
- Reason: the given page answers the initial query only (CONN-39); shown under a different query it would contradict
  the marks, the boxes and the pager. The server sent draw 1 for it (CONN-40). A first page that could not be read
  is a fault of the server's load, reported as CONN-41 reports it, whether or not it is shown.
- Layer: component; the last row server render.
- Traces: PRD-B20.

**CONN-53** A written query whose fields break its type MUST be refused: nothing changes, nothing is sent, and
`onerror` is called once with an `Error` naming the first such field (in the order sort, filters, search, offset,
limit); before mount the query is kept and the refusal reported at mount, and a server render calls no `onerror`;
after unmount a refused write changes nothing. A `pager.onpage` or `pager.onsize` whose number breaks the type of
the offset or the limit is refused the same way, before the query changes.
- Examples (the test runs every row; A1 settled first; the write in plain JavaScript or as parsed text):

  | Write | The message holds |
  |---|---|
  | sort `[{ id: 'name', direction: 'asc,(select 1)' }]` | `sort` |
  | sort `'name'` | `sort` |
  | search `{ $ne: '' }` | `search` |
  | filters `{ name: null }` | `filters` |
  | filters `{ status: { kind: 'categorical', selected: 'a' } }` | `filters` |
  | filters `{ name: { kind: 'text', text: { $ne: '' } } }`; `{ name: { kind: 'regex', selected: [] } }`; `{ status: { kind: 'categorical', selected: ['a', 1] } }`; filters 5 | `filters` |
  | sort a list with a hole (`new Array(1)`) | `sort` |
  | offset -1; offset `'10'` | `offset` |
  | limit 0; limit `NaN` | `limit` |
  | `null` | `not an object` |
  | sort `'name'` and filters 5; filters 5 and search `{ $ne: '' }`; search `{ $ne: '' }` and offset -1; offset -1 and limit 0 | the first of the two: `sort`; `filters`; `search`; `offset` |

  In every row `query` is the object read before it, one `send` call in all, `'ready'`. Not refused: every field at
  its emptiest (sort `[]`, Status selected `[]`, Name's text `""`, search `""`, offset 0), and sort and search given
  as `null`, which take their defaults as `undefined` does. `pager.onpage(-1)`, `pager.onpage(1.5)` and, with no page
  given, `pager.onpage(undefined)` and `pager.onpage(null)` name `offset`; `pager.onsize(0)`, `pager.onsize(NaN)` and
  `pager.onsize(undefined)` name `limit`; in each `pager` keeps its numbers and the table shows no alert.

  Written `{ limit: -5 }` in the script: `query` stays Q0's, `onerror` not called in the script, then once at mount,
  message holds `limit`, and the mount sends Q0; with A1 given, the page kept and no `send` call. With `answer`
  `null` and the script writing `{ limit: -5 }`, then `{ offset: -1, limit: 10 }`: at mount `onerror` three times, in
  that order: the answer's failure (CONN-41), `limit`, `offset`. Rendered by `svelte/server` with a refused write:
  `send` and `onerror` not called.
- Reason: a query parsed from the page's address is text anyone can put in a link; without the check it would reach
  the backend as typed by the link (a direction a backend writes into its SQL, an object in place of a search text),
  or throw from the page's effect. The backend checks every request anyway (PRD-B20; the guide's server section); the
  helper refuses what its type does not allow, as `DataTable` refuses props it cannot show.
- Layer: component; the last example server render.
- Traces: PRD-B20.

**CONN-54** An initial query whose fields break its type (CONN-53's checks) MUST be refused as an initial query with
an unserved column id is (CONN-16, CONN-41): nothing is sent, `table.status` is `'failed'`, `onerror` is called once,
at mount, with an `Error` naming the field, and `reload()` refuses it again.
- Examples (the test runs every row; without `answer` unless a row says otherwise):

  | Initial query | The message holds |
  |---|---|
  | sort `[{ id: 'name', direction: 'asc,(select 1)' }]`, limit 10 | `sort` |
  | search `{ $ne: '' }`, limit 10 | `search` |
  | sort `'name'`, limit 10 | `sort` |
  | filters `{ name: null }`, limit 10 | `filters` |
  | `{ limit: 0 }` | `limit` |
  | `null`, 5, `'limit=10'`, `[]` (no object; `query` reads the empty query) | `not an object` |

  In every row `onerror` is not called in the probe's script, once after mount and once more after `reload()`, and
  `send` is never called. With A1 given and search `{ $ne: '' }`: `'failed'` in the script, `onerror` once at mount,
  no `send` call, no row, and `reload()` refuses it again; rendered by `svelte/server`, an alert and no row, neither
  `send` nor `onerror` called, and hydrated, the same alert element (`===`), `onerror` once, no `send` call. The table
  shows its invalid-input alert for the props of such a query (RND-05 of `spec/table.md`) where the refused field is
  one of them (sort, filters, search), and its failed notice for the limit row and the no-object row,
  whose props are valid; `query`
  reads it as given, its defaults filled. A valid query written over it is taken, with no `onerror` for the replaced
  one (as CONN-52):
  in the script with sort `'name'`, `{ limit: 25 }` gives one request at mount, `length=25`; with A1 given and search
  `{ $ne: '' }`, `{ limit: 10 }` in the script gives one request, `draw=2`; after mount, filters `{ name: null }`
  refused, `{ limit: 10 }` gives one request and a page change after it the next; without that write, `table.onreset()` clears
  the filter and sends one request; filters given as a list (`[]`) are taken over the same way. Created with sort
  `'name'`, `table.onreset()` restores no sort: one request, no `order` key ("Reset table" restores the initial sort
  only when its type holds). `createConnectionRequest` throws the
  same refusal (CONN-45).
- Reason: a page that keeps its query in the address passes that text as the initial query and to
  `createConnectionRequest` too; refused there, a link cannot send a direction a backend writes into its SQL or an
  object as the search, and a malformed query never throws at creation, on the server or in the browser (PRD-B20).
- Layer: component; the server render row server render, then hydration.
- Traces: PRD-B20.

**CONN-55** `table.pageInfo` MUST hold `pager`'s `offset`, `limit`, `total` and `unfilteredTotal`, and be `undefined`
while `pager` is.
- Example (in order, each intent answered with A1; offset, limit, total, unfilteredTotal): mount `undefined`; A1 0, 10,
  57, 1000; `pager.onpage(10)` 10, 10, 57, 1000; `pager.onsize(25)` 0, 25; `table.onsort([code desc])`, then
  `pager.onpage(25)` and `table.onsearch('beta')`, then `pager.onpage(25)` and a text filter on Name: each 0, 25;
  `query = { ...query, offset: 50 }` 50, 25. After each intent and again after its answer, `pageInfo` equals `pager`'s
  four numbers read beside it. A1 shown, then `pager.onpage(10)` answered: the live count reads "Showing
  11 to 20 of 57 rows (filtered from 1,000 total rows)" (A11Y-53).
- Reason: a table spread from the helper's props says where its rows stand, as its pager does (A11Y-53).
- Layer: component.
- Traces: PRD-B20.

**CONN-57** The helper MUST copy the sort list and the filters record of each query it takes (`options.query`, a
written query, the list `table.onsort` receives, the record `table.onfilters` receives), each sort entry, filter state
and selected list with them, and MUST keep the sort "Reset table" restores apart from the sort it shows: a later
in-place change to any of those objects changes neither `query`, the next request nor what "Reset table" restores.
- Examples (the test runs every row; A1 settled first, then the change; in the first five rows the request is the one
  `pager.onpage(10)` sends next, in the last two the one `table.onreset()` sends after `table.onsort([code desc])` is
  answered):

  | Taken | Changed in place | The request |
  |---|---|---|
  | `options.query` Q0, S its sort list | `S.push({ id: 'code', direction: 'desc' })` | `order[0][column]=0`, `order[0][dir]=asc`, no `order[1]` key; `query.sort` is `[name asc]` |
  | `options.query` Q0, S its sort list | `S[0].direction = 'desc'` | `order[0][dir]=asc` |
  | written `{ filters: F, limit: 10 }`, F `{ status: categorical ['active'] }` | `F.status.selected.push('inactive')`, `F.name = { kind: 'text', text: 'x' }` | Status filtered by `active` alone, no filter on Name, as before the change |
  | `table.onsort(L)`, L `[code desc]` | `L.push({ id: 'name', direction: 'asc' })` | `order[0][column]=1`, no `order[1]` key |
  | `table.onfilters(F)`, F `{ name: text 'a' }` | `F.name.text = 'b'` | `columns[0][search][value]=a` |
  | `options.query` Q0, S its sort list | `S[0].direction = 'desc'` | `order[0][column]=0`, `order[0][dir]=asc` |
  | `table.onsort([code desc])`, then `table.onreset()`, each answered | `table.sort[0].direction = 'desc'` | `order[0][column]=0`, `order[0][dir]=asc` |

  Each entry and filter state is read by the fields its type names, so a field it inherits counts as the type checks
  read it: `table.onsort([e])`, `e` a class instance whose `id` (`code`) and `direction` (`desc`) are accessors of its
  prototype, as Svelte 5 compiles `$state` fields, sends `order[0][column]=1`, `order[0][dir]=desc`; `table.onfilters({
  name: Object.create(text 'a') })` sends `columns[0][search][value]=a`.
- Reason: an application keeps its own lists in `$state` and builds the next query from the last one; a list held by
  reference would turn its later edit into a silent change of the request and of "Reset table", which nothing reports
  (PRD-B20). A copy per query taken costs one pass over its few entries.
- Layer: component.
- Traces: PRD-B20.
