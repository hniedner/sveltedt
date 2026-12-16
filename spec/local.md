# The local data source: spec

- **Name:** the local data source of SvelteDT (PRD-B21): a pure query function, `createLocalQuery`, and its reactive
  wrapper, `createLocalSource`. It sorts, filters, searches and pages rows the application holds, in the browser, on
  a Node server and in tests.
- **Status:** parts 1 to 7 of the source's spec: the query function's shape, its page and its refusals; the order;
  the filters and the global search; what a later query reuses; the reactive wrapper; its time budgets; its memory.
  Later parts add their statements to this file; the trace at the end says which requirements the statements so far
  cover.
- **Scope:** part 1: the options and the query the function reads, the page it returns, a bad query, bad options,
  and a sort or filter on a column the map lacks. Part 2: the order of the rows, by each value's type, a collator for
  the given locale and the column map's `value`, `type` and `sortValue`. Part 3: the text and categorical filters,
  the global search, the text they read and the map's `filterValue` and `searchable`. Part 4: which values of the rows
  a later query of the same function reads again. Part 5 (section 7): the reactive wrapper, which holds a query
  for `DataTable` and `Pagination`, and its readable and writable query. Part 6 (section 8): PRD-P4's time budgets
  at 10,000 rows. Part 7 (section 9): PRD-P4's memory: what the source keeps between queries. The export paths, a
  plain Node import of the packed query function and the wrapper in a consumer's build are PKG-01, PKG-11 and CON-48
  of `spec/package.md`.
  The decision to build the source rather than adopt a library is `docs/decisions/008-local-data-source.md`.

## Conventions

- **Statement form** as in `spec/table.md`: one observable behaviour, an example or example table (the test runs
  every row), the reason, the layer and a `Traces:` line; each test carries its statement's id.
- **Layer.** Every statement of sections 1 to 6 is tested at the public interface: a test in the `node` environment
  imports `createLocalQuery` from `src/lib/local/query.ts` and calls it, except LOCAL-07, which runs the file in a plain
  Node process, and LOCAL-42, which runs it in a browser; LOCAL-16 and LOCAL-46 run in a browser as well. Sections 7
  to 9 state their own layer.
- **The options.** `createLocalQuery({ rows, columns, locale })` reads `rows`, a list of the application's row objects;
  `columns`, the column map: an object whose own keys are column ids, each holding an entry `{ value, type,
  sortValue, filterValue, searchable }`, every field optional, the three functions taking one object `{ row }`
  (`spec/table.md`, Conventions, "One object argument"); `locale`, a BCP 47 language tag; and, optional,
  `tableColumns`, the table's columns, each read as `{ id, value }` (LOCAL-58). It returns the function `query(q)`.
  Parts 2 and 3 state what each field of an entry does.
- **The query** `q` is a `DataTableQuery`, `{ sort, filters, search, offset, limit }`, the shape the connection
  helper reads (`spec/connection.md`, Conventions): `sort` a list of `{ id, direction }`, lead first (default `[]`);
  `filters` the applied filter of each column id (default `{}`); `search` the global search text (default `""`);
  `offset` (default 0) and `limit` (required).
- **What `query(q)` returns:** `{ rows, total, unfilteredTotal }`: the page of rows, the count of rows that pass the
  query's filters and search, and the count of all rows. They are the table's `rows`, and the pager's `total` and
  `unfilteredTotal` (PRD-B26).
- **A refusal** is a thrown `Error` whose message names what it refuses: an option, a field of the query, or a column
  id. No message holds a value of any row (PRD-S4); part 1 reads no row value, so the statements that trace PRD-S4
  start in part 2. A refusal leaves the function as it was: the next query is answered as if the refused one had not
  been asked, though the sort values the refused query read for a whole column are not read again (LOCAL-29).
- **A column id in a refusal** is named by one rule, the connection helper's too (`spec/connection.md`, CONN-58): an
  id of more than 64 UTF-16 units by its length alone ("an id of 65 characters"); any other in double quotes as JSON
  writes it, each control, format, line-separator or paragraph-separator character (Unicode Cc, Cf, Zl, Zp) written as
  `\u` and four lower-case hex digits, a character past U+FFFF as its two UTF-16 units (LOCAL-63).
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
  | `{ sort: [{ id: 'id', direction: 'asc' }, null], limit: 10 }`, `{ sort: [{ id: 'id', direction: 'asc' }, { id: 'name', direction: 'up' }], limit: 10 }` | `sort` |
  | `{ sort: [{ id: 'id', direction: 'asc' }, { id: 'id', direction: 'desc' }], limit: 10 }` (a column named twice) | `sort`, and "at most once" |
  | `{ filters: [], limit: 10 }`, `{ filters: null, limit: 10 }` | `filters` |
  | `{ search: 3, limit: 10 }` | `search` |
  | `null`, `'q'` | `query` |

  After a refusal, the same function answers `{ offset: 5, limit: 2 }` with r5, r6.
- Reason: a bad query is a caller's mistake the type does not reach (a JavaScript caller, or a query read from a URL);
  answering it with a guessed page would hide the mistake. The message names the field so it is found. A column named
  twice in the sort is refused as the table refuses it (`sortColumnDuplicate`): its second entry could order nothing,
  and a sort's work then stays within one entry per column of the map.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-05** `query(q)` MUST refuse a sort entry or a filter that names a column id the map does not hold as its own
key, naming the id (one of more than 64 characters by its length alone) and whether it is a sort or a filter.
- Examples (map `{ id: {}, name: {} }`):

  | Query (with `limit: 10`) | Message names |
  |---|---|
  | `sort: [{ id: 'city', direction: 'asc' }]` | `"city"`, and that it is a sort |
  | `sort: [{ id: 'id', direction: 'asc' }, { id: 'city', direction: 'desc' }]` | `"city"`, and that it is a sort |
  | `filters: { city: { kind: 'text', text: 'x' } }` | `"city"`, and that it is a filter |
  | `sort: [{ id: 'toString', direction: 'asc' }]` | `"toString"`, and that it is a sort |
  | `filters: { constructor: { kind: 'text', text: 'x' } }` | `"constructor"`, and that it is a filter |
  | `sort: [{ id: 'x'.repeat(64), direction: 'asc' }]` | the 64 `x` in quotes, and that it is a sort |
  | `sort: [{ id: 'x'.repeat(65), direction: 'asc' }]` | "an id of 65 characters", and that it is a sort |
  | `filters: { [a 100,000-character id]: { kind: 'text', text: 'x' } }` | "an id of 100000 characters", and that it is a filter; the message is under 200 characters |

  A sort and a filter on `id` and `name` are not refused.
- Reason: a column the map lacks has no value to order or match by; answering without it would show rows in an order
  or with a filter the user did not get, silently. Only the map's own keys count, so a name every object inherits is no
  column. The connection helper refuses the same case (`spec/connection.md`). The id comes from the client, and a
  server may log or return the message, so a long id is not repeated (as LOCAL-46 does for a word).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-06** `createLocalQuery` MUST refuse options whose rows are not a list of objects, whose column map or one of its
entries is not an object, or whose locale is not a well-formed BCP 47 language tag, naming the option or the column
id, and the index of the first row that is not an object.
- Examples:

  | Options (others as the Examples convention) | Message names |
  |---|---|
  | `rows: {}`, `rows: null` | `rows` |
  | `rows: [{ id: 'r0' }, null]`, `rows: [{ id: 'r0' }, 'r1']` | `rows` and row 1 |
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

**LOCAL-63** Every refusal that names a column id MUST name it by the rule of the Conventions, whether the id comes
from the query or from the map.
- Examples (the test runs every row; each id as the id of a sort entry that the map `{ id: {} }` does not hold, with
  `limit: 10`; the message holds what the row names, and no character of the id raw past those shown; the same ids as
  CONN-58's):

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

  The rule holds for the other messages too: the third id as a filter's column id the map does not hold; as the id of
  a map entry that is not an object (`{ ['a\u2028b']: 5 }`); as a filter's column id the map holds whose state has
  neither shape (`{ kind: 'x' }`); and as the id of a map entry whose `value` is `5`, whose `value` throws (sorted by
  it), whose `value` gives `{}` (sorted by it, and searched for `r`), or whose `filterValue` gives `5` (searched for
  `r`): each message holds `"a\u2028b"` with the escape, no U+2028.
- Reason: the id may be the client's text, and a server may log or return the message (LOCAL-05). A line separator
  would split a log line, a bidi control would reorder what a reader sees, and an invisible format character would
  hide which id it was. JSON's own escapes keep the rest readable, and the connection helper names an id the same way.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-64** An `Error` the query function throws for what the query says, decidable from the query and the map's
keys alone (LOCAL-04, LOCAL-05, LOCAL-27, LOCAL-46), MUST have the `name` `"QueryRefusal"`; every other `Error` the
query module throws keeps the `name` `"Error"`. `isQueryRefusal(e)`, exported from `@coding_doc/sveltedt/query`, MUST
return true for a non-null object whose `name` is `"QueryRefusal"` and whose `message` is a text, and false for
anything else.
- Examples (the test runs every row):

  | Thrown by | `name` |
  |---|---|
  | each query of LOCAL-04's table | `"QueryRefusal"` |
  | each query of LOCAL-05's table | `"QueryRefusal"` |
  | the filter state `{ kind: 'x' }` (LOCAL-27) | `"QueryRefusal"` |
  | the search word too long to match (LOCAL-46) | `"QueryRefusal"` |
  | `createLocalQuery` with each option LOCAL-06 refuses, and a map entry of an unknown type | `"Error"` |
  | `createLocalQuery` with `tableColumns` of `5`, of `[5]`, or naming an id twice (LOCAL-60) | `"Error"` |
  | `createLocalQuery` with the locale `'xx'`, which the host does not support (LOCAL-12) | `"Error"` |
  | a sort by a column whose `value` gives `{}` (LOCAL-10) | `"Error"` |
  | a search for `r` over a column whose `value` gives `{}`, and over one whose `filterValue` gives `5` | `"Error"` |
  | a sort by a column whose `value` throws (LOCAL-28), with its `cause` | `"Error"` |

  A refusal stays an `Error` with the message it had: `String(e)` and the first line of `e.stack` begin
  "QueryRefusal: ", `Object.keys(e)` is empty and `JSON.stringify(e)` is `{}`. Its `name` can be assigned and
  deleted as a plain `Error`'s: assigned `'Other'`, it reads `"Other"`; deleted, it reads `"Error"`. `isQueryRefusal`
  is false for `null`, `undefined`, the text `'QueryRefusal'`, `new Error('x')`, `{}`, `{ name: 'QueryRefusal' }` and
  a function named `QueryRefusal` with a text `message`, and true for `{ name: 'QueryRefusal', message: 'm' }`.
  `createLocalSource` with the sort `[{ id: 'city', direction: 'asc' }]` calls `onerror` once with an error that
  `isQueryRefusal` accepts.
- Reason: a server answers a query it cannot answer with HTTP 400, and its own faults (its rows, map, options or host)
  with 500, logged. Told apart only by message text, which changed in 0.16.0, a route answered every throw 400 and
  never logged a server bug. A `name`, as the platform's `AbortError` is told apart, needs no class to share between
  module copies, and the string is the contract for logs and grouping. A refusal's message holds fixed words, a field
  name, and a column id named by the Conventions' rule or its length, so it may go back to the client; a fault's names
  the server's map and kinds and may not. `structuredClone` and `postMessage` keep only the platform's own names, so
  the guard is false for an error passed from a worker.
- Layer: public interface.
- Traces: PRD-B21.

## 3. Where it runs (LOCAL)

**LOCAL-07** The query module MUST load and answer in a plain Node process on its own, with no bundler, no Svelte and
no other file of the package.
- Example: a copy of `src/lib/local/query.ts`, alone in an empty folder, imported by `node` (the Node the tests run
  on), answers `createLocalQuery({ rows: R, columns: M, locale: 'en' })({ limit: 2 })` with r0, r1, total 25,
  unfilteredTotal 25.
- Reason: the same function runs in the browser, on a Node server and in tests (PRD-B21, PRD-K2's `default`
  condition), and the site's server uses it (PRD 5.3). Alone in a folder, any import of Svelte or of another file
  would fail to resolve.
- Layer: public interface, in a child Node process.
- Traces: PRD-B21, PRD-K2.

## 4. The order (LOCAL)

Examples of this part: rows `{ id, v }` named by their ids a, b, c, ... in the given order, holding the listed values
of `v` in turn; the map `{ v: {} }` and the locale `'en'` unless a row says otherwise; the query `{ sort: [{ id: 'v',
direction }], limit: 100 }`; an order is written as the ids, or as the values where they tell it better. An empty
value is `''`, null, undefined, NaN or an invalid date (a `Date` whose time is NaN).

**LOCAL-08** A sort entry MUST order the rows by its column's values, each compared by its own type: numbers and
bigints by numeric value, dates by time, booleans false before true, strings by the collator of LOCAL-11.
- Examples (ascending):

  | Values of a, b, c, d | Order |
  |---|---|
  | 10, -2, 3.5, 0 | -2, 0, 3.5, 10 |
  | Infinity, 1, -Infinity, -0 | -Infinity, -0, 1, Infinity |
  | 3n, 2.5, 10n, -1 | -1, 2.5, 3n, 10n |
  | `new Date('2024-03-01')`, `new Date('2023-12-31')`, `new Date('2024-01-15')` | b, c, a |
  | true, false, true | b, a, c |
  | 'item10', 'item2', 'Item1' | 'Item1', 'item2', 'item10' |

- Reason: PRD-B21 (2): nothing is detected from strings; a value is compared as what it is (DEP-19), so a number
  column orders by value and a text column by text, whatever the text holds.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-09** In a column holding values of several types, ascending order MUST put empty values first, then booleans,
then numbers and bigints together, then dates, then strings.
- Example: a to f hold 'x', `new Date('2024-01-01')`, 5n, true, null, 3: ascending e, d, f, c, b, a; descending a, b,
  c, f, d, e.
- Reason: a fixed order between types makes a mixed column's order the same on every run and every host; this order
  puts empties first (LOCAL-13) and text, the most common kind, last.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-10** A query that sorts by a column holding a value that is not empty and none of the types of LOCAL-08 MUST be
refused, naming the column id, the value's `typeof` word, the index of the first row in the given order that holds
one, and `sortValue` as the remedy; the message holds no row value.
- Examples (the value is b's; a and c hold 1 and 2):

  | b holds | Message names |
  |---|---|
  | `{ secret: 's3cr3t' }`, `['s3cr3t']` | `"v"`, `object`, row 1, `sortValue` |
  | `Symbol('s3cr3t')` | `"v"`, `symbol`, row 1, `sortValue` |
  | `() => 's3cr3t'` | `"v"`, `function`, row 1, `sortValue` |

  No message holds `s3cr3t`. The same function answers a query without that sort, and the refusal is repeated when the
  sort is asked again.
- Reason: an object has no order the source could guess, and ordering it by its text would put every plain object at
  "[object Object]"; refusing names what to give instead. The row's index finds the row without the message carrying
  its value (PRD-S4, messages reach screenshots and logs).
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

**LOCAL-11** Strings MUST be compared by `new Intl.Collator(locale, { numeric: true, sensitivity: 'accent' })`, the
locale being the option's: digit groups compare by value; accents, spaces and punctuation count; case, width, kana and
compatibility forms do not, so such values tie.
- Examples (the locale `'en'` unless named; "before" means first in ascending order whichever row holds it; a tie
  keeps the given order, LOCAL-13):

  | First | Second | Result |
  |---|---|---|
  | 'item2' | 'item10' | before |
  | 'a b', 'a-b' | 'ab' | before |
  | 'e' | 'é' | before |
  | '3.2' | '3.14' | before (as text, digit group 2 before 14) |
  | '-2' | '-10' | before |
  | 'ss', 'ae', 's', 'x2', '1', '1/2' | 'ß', 'æ', 'ſ', 'x²', '①', '½' | before, each with its pair |
  | 'Apple', '１０', 'ＡＢＣ', 'ｶ', 'か' | 'apple', '10', 'ABC', 'カ', 'カ' | tie, each with its pair |
  | 'ﬁ', 'ﬀ', 'ﬆ', 'Ǆ', 'ℌ', 'ⓐ', '𝐀' | 'fi', 'ff', 'st', 'DŽ', 'H', 'a', 'A' | tie, each with its pair |
  | `'a\u00A0b'` (no-break space), `'e\u0301'` (e and a combining accent), '007', `'a\u200Bb'` (zero-width space), `'a\u00ADb'` (soft hyphen), '٣' | 'a b', 'é', '7', 'ab', 'ab', '3' | tie, each with its pair |
  | 'i' | 'ı' | before |
  | 'ı' (`'tr'`) | 'i' (`'tr'`) | before |
  | 'IŞIK', 'İ' (`'tr'`) | 'ışık', 'i' (`'tr'`) | tie, each with its pair |
  | 'Istanbul' (`'tr'`) | 'istanbul' (`'tr'`) | before |

- Reason: PRD-B21 (1) and DEP-20: an explicit locale orders text alike on the server and in the browser; digit groups
  by value put "item2" before "item10"; the table is B21's full list of what ties, measured 2026-12-04 in Node 26.13.1
  (ICU 79.1). Whether every supported browser's ICU agrees is LOCAL-42.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-42** In a browser, each row of LOCAL-11's table MUST give the result it gives in Node.
- Example: the test loads `src/lib/local/query.ts`, its types removed, into an empty page of each browser the site's
  browser tests run, and orders each pair of LOCAL-11's table in both given orders with `createLocalQuery` under the
  row's locale; each row gives its result ("before" or "tie"), as in Node.
  Break that turns it red: a planted row 'a' before 'a', which holds in no engine, as a row on which an engine's ICU
  data disagrees with Node's would.
- Reason: PRD-B21 (1) orders text alike on the server and in the browser only where their ICU data agree (INFERRED in
  the PRD); a server-rendered first page that a browser orders otherwise changes its rows when the page hydrates.
  The site's and the consumer's example rows differ only in digits and cannot show a difference, so the proof is
  LOCAL-11's own table. A row on which a supported engine disagrees becomes a stated limit in `docs/features.md`.
- Layer: public interface, in a browser.
- Traces: PRD-B21.

**LOCAL-12** `createLocalQuery` MUST refuse a well-formed locale that no collator of the host supports, naming `locale`.
- Examples: `'zz'` and `'qaa'` are refused; `'en-ZZ'` (a supported language in an unknown region) and `'de-DE'` are
  not.
- Reason: `Intl.Collator` given an unsupported locale orders by the host's own locale without a word (MEASURED
  2026-12-04: `'zz'` resolves to `'en-US'` in Node 26.13.1), so a server and a browser in different locales would order
  the same rows differently; refusing keeps PRD-B21's explicit locale explicit. `Intl.Collator.supportedLocalesOf`
  decides support.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-13** Ascending order MUST put empty values first; descending order MUST be the exact reverse of ascending, rows
tied on the sort's value included, so tied rows keep the given order ascending and the reverse of it descending.
- Example: a to h hold 'b', '', null, 'a', undefined, NaN, `new Date('x')`, 'A': ascending b, c, e, f, g, d, h, a;
  descending a, h, d, g, f, e, c, b. With `{ offset: 2, limit: 3 }` ascending: e, f, g.
- Reason: PRD-B21: "descending order is the exact reverse of ascending, ties within one column included, and empty
  values sort first ascending", as DataTables (`orderDescReverse`, dataTables.mjs l.4881-4883); so a second click on a
  header turns the list over and nothing else.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-14** With several sort entries, each entry MUST order only the rows tied on every entry before it; rows tied
on every entry MUST keep the given order, reversed when the lead entry is descending.
- Examples (r0 to r5 hold `a` 1, 2, 1, 2, 1, 2 and `b` 'x', 'y', 'y', 'x', 'x', 'x'; map `{ a: {}, b: {} }`):

  | Sort | Order |
  |---|---|
  | a asc | r0, r2, r4, r1, r3, r5 |
  | a desc | r5, r3, r1, r4, r2, r0 |
  | a asc, b asc | r0, r4, r2, r3, r5, r1 |
  | a asc, b desc | r2, r0, r4, r1, r3, r5 |
  | a desc, b asc | r5, r3, r1, r4, r0, r2 |
  | a desc, b desc | r1, r5, r3, r2, r4, r0 |

- Reason: PRD-B21 follows DataTables, which reverses the given order before sorting when the lead column is
  descending (dataTables.mjs l.4881-4883); a later entry's direction does not touch the ties of all entries. So
  "a desc, b desc" is the exact reverse of "a asc, b asc".
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-15** A column whose entry declares `type: 'number'` MUST order its values as numbers: numbers and bigints as
they are, a string of decimal text (white space around it, a sign, digits, a point and an exponent) by `Number()` when
that is finite, any other string (blank, hexadecimal, `'Infinity'`, `'1e999'`, a formatted number) as empty; a value of any other kind is refused
as in LOCAL-10.
- Example: a to o hold '3.14', '3.2', ' 10 ', 'n/a', '', 7, null, '-2', 1n, '1,234', ' ', '0x10', 'Infinity', '1e3',
  '1e999': ascending d, e, g, j, k, l, m, o, h, i, a, b, f, c, n. Under `type: 'number'`, b holding true or `new Date(0)` is
  refused as LOCAL-10's rows.
- Reason: PRD-B21 (2) and DEP-19: numbers held as text need a declared type to order by value ("3.2" before "3.14" as
  text, after it as numbers); text that is no number has no place among numbers, so it is empty, as a missing value.
  Only decimal text counts, so text that reads as a number by accident ('0x10', 'Infinity', '1e999') is no number either.
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

**LOCAL-16** A column whose entry declares `type: 'date'` MUST order its values as dates: a `Date` by its time, a
string in ECMAScript's date time string format (ISO 8601: `2024-01-05`, `2024-01-05T10:00:00Z`) by the time it gives,
with a space allowed in place of the `T` and any number of digits in the fraction of a second (cut to the
millisecond); any other string, and one whose date or time is outside the calendar or the clock, as empty; a value of
any other kind is refused as in LOCAL-10.
- Examples: a to h hold '2024-01-05', '2023-12-31T23:00:00Z', 'not a date', `new Date('2024-01-01')`, '',
  '2024-13-01', '01/02/2024', null: ascending c, e, f, g, h, b, d, a. Under `type: 'date'`, with a and c holding
  '2024-01-01' and '2024-01-02', b holding 5 or true is refused as LOCAL-10's rows. Each text reads as:

  | Text | Reads as |
  |---|---|
  | '2024-01-05T10:00:00+02:00' | 2024-01-05T08:00:00.000Z |
  | '2024-01-05T10:00Z' | 2024-01-05T10:00:00.000Z |
  | '2024', '2024-02', '+002024-01-05' | 2024-01-01, 2024-02-01, 2024-01-05, each at 00:00 UTC |
  | '2024-01-05 10:00:00.0019Z', '2024-01-05T10:00:00.0009Z' | 2024-01-05T10:00:00.001Z, 2024-01-05T10:00:00.000Z |
  | '2024-02-29', '2024-01-01T24:00:00Z', '2024-01-01 24:00:00.0000Z' | 2024-02-29, 2024-01-02, 2024-01-02, each at 00:00 UTC |
  | '2024-01-01T24:00:00+02:00' | 2024-01-01T22:00:00.000Z |
  | '2024-1-5', '2024-02-30', '2023-02-29', '2024-00-10', '2024-01-00', '2024-01-01T24:30:00Z', '2024-01-01T10:60:00Z', '2024-01-01T10:00:60Z', '2024-01-05T10:00:00+24:00', '-000000-01-01' | empty |

- Reason: dates held as text need a declared type (DEP-20: as text, "2024-01-05" ties "2024-1-5"); only the ISO format
  reads the same on every host, where `Date.parse` of other text depends on the engine; a database's timestamp (a
  space for the `T`) and a microsecond fraction are read alike too (MEASURED 2026-12-04: Node 26.13.1, Chromium 159,
  Firefox 159 and WebKit 27.2 give the same time for each row above that is not empty). Outside the calendar or the
  clock the engines differ ('2024-02-30' is 1 March in Node, Chromium and Firefox and none in WebKit; Firefox alone
  reads '2024-00-10', and with a space for the `T` an hour past 24 and a minute, second or offset minute past 59;
  WebKit alone a 60th second with the `T`; MEASURED the same day and 2026-12-06), so such text is empty. A date-only
  text is UTC, a date and time without an offset is local time (ECMAScript), so text with and without an offset
  compares by the host's time zone; giving every value an offset avoids it.
- Layer: public interface, and in each browser of the site's browser tests, as LOCAL-42 loads the source, since Node's
  own parser already refuses most text outside the clock: the test reads each text of the table above, a text at the
  edge of each range, and the texts that an engine's own parser reads though they are outside the calendar or the
  clock, as the time given or as empty.
  Break that turns it red: a planted source without any one range of the month, hour, minute, second or offset,
  each in at least one engine (MEASURED 2026-12-06).
- Traces: PRD-B21, PRD-S4.

**LOCAL-17** A column whose entry declares `type: 'string'` MUST order its strings, numbers, bigints and booleans as
the text `String(value)` gives, by LOCAL-11's collator; a value of any other kind is refused as in LOCAL-10.
- Example: a to f hold 10, 9, '9a', true, null, 2n: ascending e, f, b, c, a, d. Under `type: 'string'`, b holding
  `{}`, `Object.create(null)`, `new Date(0)`, `Symbol('s')` or `() => 1` is refused as LOCAL-10's rows.
- Reason: a column of codes held as numbers, or of mixed values, ordered as the text the table shows. An object's text
  ("[object Object]", or a promise's from a `sortValue` written `async`) says nothing of its order, and a date's
  depends on the time zone, so they are refused, as without a type.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-18** The value a column sorts by MUST be `sortValue({ row })` when the entry gives `sortValue`, else
`value({ row })` when it gives `value`, else the row's property of the column id, read through its prototype chain (so
a getter of its class counts); a missing property, and a name that every object inherits from `Object.prototype` and the row does not hold
itself, is empty; a declared type reads that value.
- Examples (a to c hold `v` 'low', 'high', 'mid' and `n` 1, 3, 2):

  | Entry of `v` | Ascending |
  |---|---|
  | `{}` | b, a, c |
  | `{ sortValue: ({ row }) => row.n }` | a, c, b |
  | `{ value: ({ row }) => -row.n }` | b, c, a |
  | `{ value: ({ row }) => row.v, sortValue: ({ row }) => row.n }` | a, c, b |
  | `{ type: 'number', sortValue: ({ row }) => String(-row.n) }` | b, c, a (as text: a, c, b) |

  Rows of a class whose getter `v` returns 'low', 'high', 'mid': ascending b, a, c. Rows made by
  `Object.create({ v: 'z' })`, with `v` 'a' only on b: a and c read 'z', ascending b, a, c. With the map `{ toString: {} }`,
  rows a {}, b `{ toString: 'x' }` and c {}: a and c are empty, ascending a, c, b. The functions receive the row
  object itself.
- Reason: the value to sort by is often not the value held (a status sorted by severity); `sortValue` gives it without
  changing what the filters and the search read (part 3). The prototype chain is read as the property access `row[id]`
  reads it, so a getter of the row's class is the row's data (a Svelte class
  keeps a `$state` field as one); a name every object inherits is not, so a column id such as `toString` reads no
  function (as LOCAL-05).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-19** `createLocalQuery` MUST refuse a column entry whose `value`, `sortValue` or `filterValue` is given and not
a function, whose `type` is given and not `'string'`, `'number'` or `'date'`, or whose `searchable` is given and not a
boolean, naming the column id and the field; the map and its entries MUST be read once, at creation, each field as
`entry[field]` reads it.
- Examples (map `{ v: entry }`):

  | Entry | Message names |
  |---|---|
  | `{ value: 'name' }`, `{ value: null }` | `"v"`, `value` |
  | `{ sortValue: 5 }`, `{ sortValue: {} }` | `"v"`, `sortValue` |
  | `{ filterValue: 'name' }`, `{ filterValue: null }` | `"v"`, `filterValue` |
  | `{ type: 'numeric' }`, `{ type: null }`, `{ type: 'Number' }` | `"v"`, `type` |
  | `{ searchable: 'no' }`, `{ searchable: 0 }`, `{ searchable: null }` | `"v"`, `searchable` |

  `{ value: undefined, type: undefined }` is not refused. Rows a, b hold `v` '3.14', '3.2': with the entry
  `Object.create({ type: 'number' })` ascending a, b; with `{ type: 'number' }` and then, after `createLocalQuery`, the
  entry's `type` set to `'string'`, a key `w: {}` added and `v` deleted from the map, a sort by `v` still gives a, b. Likewise
  `Object.create({ searchable: false })` keeps `v` out of the search, and with `{ searchable: false, filterValue: () =>
  'x' }` set, after `createLocalQuery`, to `searchable: true` and another `filterValue`, the search 'x' still finds no
  row and the text filter 'x' still finds every row.
- Reason: a field of the wrong shape would fail, or be ignored, at the first sort, far from the mistake; the type
  does not reach a JavaScript caller. A map read once is the map the check passed, and the order a later query
  reuses (part 4) cannot go stale. `searchable: 'no'` would be read as true and search a column the application meant
  to keep out.
- Layer: public interface.
- Traces: PRD-B21.

## 5. The filters and the search (LOCAL)

Examples of this section: rows `{ id, v }` named a, b, c, ... as in section 4, the map `{ v: {} }` and the locale `'en'`
unless a row says otherwise. A text filter `t` is the query `{ filters: { v: { kind: 'text', text: t } }, limit: 100
}`; a selection `s` is `{ filters: { v: { kind: 'categorical', selected: s } }, limit: 100 }`; a search `t` is
`{ search: t, limit: 100 }`. An answer is written as the ids of its rows; "all" is every row. DataTables means
DataTables 3.1.5, its source's search builder run in Node on the same rows (MEASURED 2026-12-04).

**LOCAL-20** A text filter MUST keep the rows whose search text (LOCAL-24; with `tableColumns`, LOCAL-58) matches the
filter's text as DataTables' smart search does: the text splits at spaces into words, a word in straight or curly double
quotes is one phrase with its spaces, and each word must occur in the search text, in any order, ignoring case and
diacritics; a word after a leading `!` must not occur, when that word, with each of `/ . * + ? | ( ) [ ] { } \ $ ^ -`
behind a backslash, is longer than one character; every character means itself. A text that leaves no word (empty, white
space only, `"`, `""`, `!`, `!x`) is no filter.
- Examples (a to h hold 'Red apple', 'red pear', 'Pipe', 'Café', 'naïve', 'x-y', '50"', ''):

  | Text filter | Rows |
  |---|---|
  | 'red', 'RED' | a, b |
  | 'apple red', 'RED APPLE', '"red apple' (a quote that closes nothing) | a |
  | '"red apple"', '“red apple”' | a |
  | '"apple red"', 'x.y', '.*' | none |
  | 'ear' | b |
  | '!red' | c, d, e, f, g, h |
  | 'red !pear' | a |
  | '!"red apple"' | b, c, d, e, f, g, h |
  | 'cafe', 'CAFÉ' | d |
  | 'naive' | e |
  | 'x-y' | f |
  | '!-' | a, b, c, d, e, g, h |
  | '50"' (a quote inside a word is dropped) | g |
  | '!50"' | a, b, c, d, e, f, h |
  | '!r', '', '   ', '"', '""', '!' | all |
  | '“red apple"' (a curly quote that a straight one closes: it searches `“red apple`) | none |
  | '"red" pear' | b |
  | '"red apple" red', '"apple" "red"' | a |
  | 'red pe\tar' (a tab splits no word) | none |

  Combining marks are removed from text already decomposed too: rows a, b holding `'Cafe\u0301 au lait'` (e and a
  combining accent) and 'Cafe': '"cafe au"' finds a, 'CAFÉ' finds a and b (DataTables keeps the marks of decomposed
  text and finds none for '"cafe au"').

- Reason: PRD-B21: a column's text filter is DataTables' smart search, quirks included, so a migrating user's searches
  find what they found (every row above gives DataTables' answer; DataTables' manual states none of the quirks, so
  the rules are its source's, `filterCreateSearch`, ported with its MIT notice). The server side shares the grammar
  (the backend's PRD-F35), so a table finds the same rows whichever source it has.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-21** The search MUST treat the dotted and the dotless i alike: `ı` and `İ` match `i` and `I`, in the text and
in the search text, in every locale.
- Examples (a to e hold 'IŞIK', 'ışık', 'Diyarbakır', 'İstanbul', 'istanbul'):

  | Text filter | Rows | DataTables |
  |---|---|---|
  | 'ışık', 'isik', 'IŞIK' | a, b | b; a; a |
  | 'DIYARBAKIR' | c | none |
  | 'istanbul', 'İSTANBUL' | d, e | d, e |

  The locale `'tr'` answers the same.
- Reason: DEP-21 (PRD-B21 (3)): a user finds the word whichever i they typed; DataTables' case folding never maps `ı`
  to `i`.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-22** A line break (LF, CR, CR LF), U+2028 and U+2029 MUST each count as one space, in the text searched and in
the filter's or search's text.
- Examples (a to f hold `'red\napple'`, `'red\r\napple'`, `'red\rapple'`, `'red\u2028apple'`, `'red\u2029apple'`,
  'redapple'):

  | Text filter | Rows |
  |---|---|
  | '"red apple"', `'"red\r\napple"'` | a, b, c, d, e |
  | `'red\napple'`, `'red\u2029apple'` | all (the words red and apple) |

  DataTables gives a, c, d for '"red apple"' and no row for `'red\u2029apple'`: it makes CR, LF and U+2028 each a space
  (so CR LF two) and keeps U+2029, and a text holding U+2029 matches no search there, not even 'red'.
- Reason: DEP-18 (PRD-B21 (4)): a row is found by its words whatever separates them; the server side splits a search
  at the same five characters (the backend's SPEC-F7.3), so both sources answer alike.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-23** The global search MUST keep the rows that match its text by LOCAL-20 to LOCAL-22 over the search texts of
the row's searchable columns (the map's entries without `searchable: false`, and with `tableColumns` the columns of
LOCAL-59; their texts LOCAL-58's): each word may match a different column,
no word or phrase matches across two columns, and a `!` word excludes a row when it occurs in any of them. Filters and
the search MUST combine: a row is kept when it passes every filter and the search; `total` counts the kept rows, the
page holds them in the sort's order. A filter reads its column whatever its `searchable`.
- Examples (a `{ name: 'apple', colour: 'red', note: 'sweet' }`, b `{ name: 'pear', colour: 'green', note: 'red' }`,
  c `{ name: 'pipe', colour: 'grey', note: 'pipe' }`; map `{ name: {}, colour: {}, note: { searchable: false } }`):

  | Query (with `limit: 100`) | Rows | `total` |
  |---|---|---|
  | `search: 'red'` | a | 1 |
  | `search: 'apple red'` | a | 1 |
  | `search: '"apple red"'`, `search: '"apple  red"'`, `search: '"apple "'` | none | 0 |
  | `search: '!pipe'`, `search: '!sweet !p'` | a, b; a, b, c | 2; 3 |
  | `search: '!red'`, `search: '!green'` | b, c; a, c | 2; 2 |
  | `filters: { colour: { kind: 'text', text: 'gr' } }, search: 'p'` | b, c | 2 |
  | `filters: { colour: { kind: 'text', text: 'gr' } }, search: 'pear'` | b | 1 |
  | `filters: { note: { kind: 'text', text: 'red' } }` | b | 1 |
  | `sort: [{ id: 'name', direction: 'desc' }], search: 'pe', offset: 1, limit: 1` | b | 2 |

  `unfilteredTotal` is 3 in every row. With a's `note` `{ secret: 's3cr3t' }`, the search 'apple' still finds a,
  and the text filter 'x' on `note` is refused as LOCAL-24 says. DataTables joins the cells with two spaces, so it finds a for '"apple  red"'
  and '"apple "'.
- Reason: PRD-B21 and PRD-B25: the global search is the smart search over all the row's columns that the application
  lets it read; keeping each cell apart means a phrase is found where it is written, not across the gap between two
  cells. Filters and search narrowing together is DataTables' and the server side's rule.
- Layer: public interface.
- Traces: PRD-B21, PRD-B25, PRD-B26.

**LOCAL-24** A column's search text MUST be `filterValue({ row })` when its entry gives `filterValue` (with
`tableColumns`, the search and a text filter read LOCAL-58's text); else the
column's value (LOCAL-18's `value` or property, never `sortValue`) as text: a string as it is; a number, bigint or
boolean as `String(value)`; a valid `Date` as `String(date)`; `''`, null, undefined, NaN and an invalid date as the
empty text. Another kind of value, or a `filterValue` that returns no string, MUST be refused when a filter or the
search that applies reads it, naming the column id, the `typeof` word, the first row's index and the remedy
(`filterValue`, or `searchable: false` for the search); the message holds no row value.
- Examples (a text filter on `v`; the last column: a text filter that finds the row, and one that does not):

  | `v` holds (entry `{}`) | Found by | Not found by |
  |---|---|---|
  | 42 | '42' | '42.0' |
  | 10n | '10' | '10n' |
  | -0, 1e21, 2.50 | '0', '1e+21', '2.5' | '-0', '2.50' |
  | true, false | 'true', 'false' | 'yes' |
  | `new Date(Date.UTC(2024, 0, 15, 12))` | '2024', the quoted `String()` of that date | '2024-01-15' |
  | NaN, `new Date('x')` | '!nan' | 'nan', 'invalid' |

  With the entry `{ filterValue: ({ row }) => (row.v === 1 ? 'one' : '') }`, rows a, b holding 1, 2: 'one' finds a,
  '1' finds none. With `{ filterValue: ({ row }) => row.v }`, rows a, b holding 'Café', `'red\napple'`: 'cafe' and
  the selection `['CAFE']` find a, '"red apple"' finds b. With `{ value: ({ row }) => row.w, sortValue: ({ row }) => row.n }` and a `{ w: 'kiwi', n: 1 }`:
  'kiwi' finds a, '1' finds none. Rows a, b, c holding 'x', `{ secret: 's3cr3t' }`, 'y': the text filter 'x' is
  refused naming `"v"`, `object`, row 1 and `filterValue`; the search 'x' likewise, naming `searchable` too; the text
  filter '!x' and the search '!x' (no word) and the selection `[]` are answered. With
  `{ filterValue: () => 5 }` the text filter 'x' is refused naming `"v"`, `filterValue`, `number` and row 0. No
  message holds `s3cr3t`.
- Reason: PRD-B21 follows DataTables, whose search reads a value's `toString()` (booleans as "true" and "false", a
  date as `Date.toString()`: owner, 2026-12-04, "dates are searchable without a filterValue"). Stated limit: a date's
  text depends on the host's time zone, so a server and a browser in different zones can match different rows; a
  `filterValue` gives a fixed text. The empty values are those of the order (LOCAL-13), where DataTables would search
  "NaN" and "Invalid Date". An object's text ("[object Object]") would let a search for "object" find every row, so
  it is refused with the remedy; the row's index finds the row without the message carrying its value (PRD-S4).
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

**LOCAL-25** An empty search text MUST hold no word: a word never matches it, and a `!` word does not exclude it.
- Examples (a to d hold '', null, NaN, 'xy'):

  | Text filter, or search | Rows |
  |---|---|
  | 'x' | d |
  | '!x' (one character: no filter) | all |
  | '!xy' | a, b, c |
  | 'x !xy' | none |

- Reason: PRD-B21 asks for empty values in search; DataTables' search text of an empty cell is the empty text, which
  holds no word and so passes every `!` word (measured), as on the server side (the backend's SPEC-F5.2).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-26** A categorical filter MUST keep the rows whose search text (LOCAL-24) equals one of the selected values,
ignoring case and diacritics as the search does (LOCAL-20 to LOCAL-22); `''` selected MUST keep the rows whose search
text is empty; an empty selection is no filter.
- Examples (a to j hold 'Red', 'red', 'Green', '', null, undefined, 'Café', 3, true, NaN; k holds 'İstanbul'):

  | Selection | Rows |
  |---|---|
  | `['red']` | a, b |
  | `['RED', 'green']` | a, b, c |
  | `['']` | d, e, f, j |
  | `['red', '']` | a, b, d, e, f, j |
  | `['cafe']`, `['3']`, `['true']`, `['istanbul']` | g; h; i; k |
  | `['re']`, `['ed']`, `['3.0']`, `[' red']` | none |
  | `[]` | all, `total` 11 |

  Rows a to d holding 'C++', 'a (b)', 'x.y', 'xzy': `['C++']`, `['a (b)']` and `['x.y']` each keep their own row
  only. Rows a, b holding 'Café' and `'Cafe\u0301'` (decomposed): `['cafe']` keeps both.

- Reason: PRD-B7 and PRD-B21: a categorical filter matches only its given values, and the option for "no value"
  matches rows without one; the connection helper sends a selection as an anchored case-insensitive match
  (`spec/connection.md`, CONN-10) and DataTables folds diacritics in it, so a server and the local source keep the
  same rows; NaN and an invalid date have no value here, as in the order. An empty selection sends nothing there
  either (FILT-08 of `spec/table.md`).
- Layer: public interface.
- Traces: PRD-B21, PRD-B7.

**LOCAL-27** `query(q)` MUST refuse a filter whose state is not a text filter `{ kind: 'text', text }` with a text, or
a categorical filter `{ kind: 'categorical', selected }` with a list of texts, naming the column id and that it is a
filter.
- Examples (the query `{ filters: { v: state }, limit: 10 }`): each of `null`, `'x'`, `{}`, `{ kind: 'range' }`,
  `{ kind: 'text' }`, `{ kind: 'text', text: 3 }`, `{ kind: 'categorical' }`, `{ kind: 'categorical', selected: 'a' }`,
  `{ kind: 'categorical', selected: [1] }`, `{ kind: 'categorical', selected: ['a', 1] }`, a `selected` list with a
  hole (`new Array(2)`), `{ kind: ['text'], text: 'x' }` and `{ kind: 'toString', text: 'x' }` is refused naming `"v"`
  and the filter. After a refusal the same function
  answers `{ limit: 10 }` with all rows.
- Reason: a state of the wrong shape would match all rows or none without a word; the type does not reach a
  JavaScript caller or a state read from a URL.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-28** When a column's `value`, `sortValue` or `filterValue`, or the row's property it reads by default, throws, `query(q)` MUST throw an `Error` naming the
column id, the field and the index of the row, with the thrown value as its `cause` and none of its message.
- Examples (rows a, b holding `v` 1, 2; the function throws `new Error('s3cr3t')` for b):

  | Entry | Query | Message names |
  |---|---|---|
  | `{ value: f }` | sort by v; text filter '1'; search '1' | `"v"`, `value`, row 1 |
  | `{ sortValue: f }` | sort by v | `"v"`, `sortValue`, row 1 |
  | `{ filterValue: f }` | text filter '1'; search '1'; selection `['1']` | `"v"`, `filterValue`, row 1 |
  | `{}`, rows of a class whose getter `v` is f | sort by v; text filter '1' | `"v"`, `value`, row 1 |
  | `{}`, with `tableColumns: [{ id: 'v', value: f }]` | text filter '1'; search '1' | `"v"`, `tableColumns`, `value`, row 1 |

  No message holds `s3cr3t`; `cause` is the thrown error. The same function answers a query that reads no `v`; in
  the `tableColumns` row that includes a sort by v and the selection `['1']`, which do not call f (LOCAL-58).
- Reason: the application's function may put a row value in its message (PRD-S4: messages reach screenshots and
  logs); the source's own message names where it failed, and the cause stays for a developer's debugger.
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

**LOCAL-58** With `tableColumns`, the text that the global search and a text filter match for a column MUST be, the
first that applies: `filterValue({ row })` when its map entry gives one; `value({ row })` of the table column of that
id, when it has a `value`; else LOCAL-24's text. A categorical filter MUST read LOCAL-24's text whatever
`tableColumns` holds, and a sort never reads a table column's `value`.
- Examples (rows a `{ amount: 12.5, status: 'in_progress' }`, b `{ amount: 1234.5, status: 'done' }`; the map
  `{ amount: {}, status: {} }`; `tableColumns` T: amount's `value` gives
  `row.amount.toLocaleString('en', { minimumFractionDigits: 2 })` ("12.50", "1,234.50"), status's gives "In
  progress" and "Done"):

  | Options | Query (with `limit: 10`) | Rows |
  |---|---|---|
  | T | search '12.50'; search '1,234'; search '1234' | a; b; none |
  | T | text filter status '"in progress"' | a |
  | T | selection status `['in_progress']`; selection status `['In progress']` | a; none |
  | T | sort amount desc | b, a |
  | no `tableColumns` | search '12.50'; search '12.5' | none; a |
  | T, the map's amount `{ filterValue: ({ row }) => String(row.amount) }` | search '12.5'; search '12.50' | a; none |
  | T, the map's amount `{ value: ({ row }) => row.amount * 2 }` | search '12.50'; search '25' | a; none |
  | T, the map's amount `{ searchable: false }` | search '12.50'; text filter amount '12.50' | none; a |
  | T with amount `{ id: 'amount' }` (no `value`, a column the table draws by its `cell` snippet) | search '12.5'; search '12.50' | a; none |

  Other keys of a table column are not read: amount with a `cell` and a `label` as well is searched by its `value`,
  whatever the snippet shows (stated limit: the search reads the column's `value`, the text it gives for the cell,
  not what a snippet renders).
- Reason: PRD-B21 and PRD-B25: a user types what a cell shows; a search for the shown "12.50" that finds no row is
  anomalous. The map's `filterValue` stays the explicit search text, as DataTables' orthogonal `filter` data does.
  The categorical filter keeps the value's text: its options hold the application's values, which the connection
  helper sends to a server (LOCAL-26). Practice FETCHED 2026-12-12 splits: DataTables searches a plain render
  function's output (the shown text) but its own `render.number` searches the raw number; MUI X's quick filter
  matches the formatted value; AG Grid's quick filter and TanStack Table's global filter the value. Stated limit,
  the mirror of the default: with `tableColumns` a number shown "1,234.50" is found by "1,234", not by "1234"; a
  `filterValue` that returns both texts finds either.
- Layer: public interface.
- Traces: PRD-B21, PRD-B25.

**LOCAL-59** A column of `tableColumns` with a `value` whose id the map does not hold MUST join the global search by
that text, and only the search: a sort or a filter on it is refused as LOCAL-05 says. A column of `tableColumns`
without a `value` whose id the map does not hold MUST NOT be searched. No row's property of such an id is read.
- Examples (rows a `{ amount: 12.5 }`, b `{ amount: 30 }`, each with a getter `status` and a getter `note` that count
  their reads, `status` giving 'in_progress' or 'done', `note` 'hidden'; the map `{ amount: {}, code: { value:
  ({ row }) => 'c' + row.amount } }`; `tableColumns` `{ id: 'amount' }`, status with a `value` giving "In progress"
  or "Done", and `{ id: 'note' }`):

  | Query (with `limit: 10`) | Rows, or refused |
  |---|---|
  | search 'progress' | a |
  | search 'hidden' | none |
  | search 'c30' (the map's code, not in `tableColumns`) | b |
  | sort status asc; text filter status 'x'; sort note asc | refused, naming `"status"`, `"status"`, `"note"` (LOCAL-05) |

  Over every row of the table, the getters `status` and `note` are read 0 times. A column the table hides is searched
  all the same: the query function knows no visibility (DataTables searches hidden columns too). To keep a shown
  column out of the search, leave it out of `tableColumns`; a map entry `{ searchable: false }` would put the id in
  the map, where a sort or filter on it is no longer refused.
- Reason: a column the user sees but the search skips is anomalous; reading the row's property for it would give
  "an order or a filter the user did not get" (LOCAL-05's reason), so it joins the search by its shown text only.
- Layer: public interface.
- Traces: PRD-B21, PRD-B25.

**LOCAL-60** `createLocalQuery` MUST refuse a `tableColumns` that is given and is not a list, holds an item that is not
an object, an `id` that is not a string, a `value` given that is not a function, or one id twice, naming
`tableColumns` and the index of the item (both indexes for an id given twice). Every other key of an item is ignored.
A `value` that returns no string MUST be refused when a search or text filter reads it, as LOCAL-24 refuses a
`filterValue` that returns none, naming the column id, `tableColumns`, the `typeof` word and the first row's index.
The list is read once, at creation.
- Examples:

  | `tableColumns` | Refused, naming |
  |---|---|
  | `{}`, `'x'`, `null` | `tableColumns` |
  | `[null]`, `['amount']` | `tableColumns`, item 0 |
  | `[{ id: 'a' }, { id: 3 }]`, `[{ id: 'a' }, {}]` | `tableColumns`, item 1 |
  | `[{ id: 'a', value: 'x' }]` | `tableColumns`, item 0 |
  | `[{ id: 'a' }, { id: 'a' }]` | `tableColumns`, items 0 and 1 |
  | a list of length 3 holding `{ id: 'a' }` and `{ id: 'b' }` at 0 and 2 (item 1 a hole) | `tableColumns`, item 1 |

  Not refused: `tableColumns` absent or `undefined`, `[]`, and items with other keys (`label`, `cell`, `sortable`).
  With `[{ id: 'v', value: () => 5 }]` and the map `{ id: {}, v: {} }`, the search 'x' and the text filter 'x' on v are
  each refused naming `"v"`, `tableColumns`, `number` and row 0,
  and a query that reads no search text is answered. A list changed after creation (an item pushed, an item's
  `value` replaced) changes no answer, and each item's `id` and `value` are read once (a getter that gives a function
  once and then none is searched by that function).
- Reason: as LOCAL-06: a wrong shape refused at creation names the mistake where it is made. A real table column
  carries many keys, so only `id` and `value` count. Two items with one id would leave which text is searched to
  their order.
- Layer: public interface.
- Traces: PRD-B21, PRD-S4.

## 6. What a later query reuses (LOCAL)

A query function keeps, between the queries it answers, each sorted column's ranks, the order of the last answered
sort and the positions of the rows that passed the last answered filters and search: integers, never a row's value or
text (PRD-B21, PRD-P4). What it reads again is seen by counting the calls of the map's functions. Examples of this
section: rows a `{ v: 2, w: 'x' }`, b `{ v: 1, w: 'y' }`, c `{ v: 3, w: 'x' }`; the map `{ v: { sortValue: Sv,
filterValue: Fv }, w: { sortValue: Sw, filterValue: Fw } }`, each function returning the row's `v` or `w` (`Fv` as
text) and counting its calls; the locale `'en'`. A query is written as its fields; `limit` is 2 unless it is given.
Two queries are **alike** when their sorts hold the same `{ id, direction }` entries in the same order, their filters
the same column ids with the same kind and the same text or the same selected values in the same order (in any key
order of `filters`), and their searches the same text.

The sequence below runs on one function, in order; the counts are the calls each query makes.

| # | Query | Page | `total` | Sv | Sw | Fv | Fw |
|---|---|---|---|---|---|---|---|
| 1 | sort v asc | b, a | 3 | 3 | 0 | 0 | 0 |
| 2 | sort v asc, offset 2 | c | 3 | 0 | 0 | 0 | 0 |
| 3 | sort v desc | c, a | 3 | 0 | 0 | 0 | 0 |
| 4 | sort w asc, v desc | c, a | 3 | 0 | 3 | 0 | 0 |
| 5 | sort w asc, v desc; filter w text 'x' | c, a | 2 | 0 | 0 | 0 | 3 |
| 6 | as 5, offset 1 | a | 2 | 0 | 0 | 0 | 0 |
| 7 | sort v asc; filter w text 'x' | a, c | 2 | 0 | 0 | 0 | 0 |
| 8 | sort v asc; filter v text '2' | a | 1 | 0 | 0 | 3 | 0 |
| 9 | sort v asc; filter w text 'x' | a, c | 2 | 0 | 0 | 0 | 3 |
| 10 | sort by `'z'` (refused, LOCAL-05) | - | - | 0 | 0 | 0 | 0 |
| 11 | sort v asc; filter w text 'x'; offset 1 | c | 2 | 0 | 0 | 0 | 0 |
| 12 | sort v asc; filter w selection `['x']` | a, c | 2 | 0 | 0 | 0 | 3 |
| 13 | sort v asc; filter w selection `['y']` | b | 1 | 0 | 0 | 0 | 3 |
| 14 | sort v asc; filter v selection `['y']` | none | 0 | 0 | 0 | 3 | 0 |
| 15 | sort w asc, v asc | a, c | 3 | 0 | 0 | 0 | 0 |
| 16 | sort w asc, v desc | c, a | 3 | 0 | 0 | 0 | 0 |
| 17 | limit 3 | a, b, c | 3 | 0 | 0 | 0 | 0 |
| 18 | limit 1 | a | 3 | 0 | 0 | 0 | 0 |
| 19 | search 'y' | b | 1 | 0 | 0 | 3 | 3 |
| 20 | (nothing but the limit) | a, b | 3 | 0 | 0 | 0 | 0 |

**LOCAL-29** Within one query function, a column's sort values (its `sortValue`, else its `value`, else the row's
property) MUST be read once per row, by the first query that reads them for every row; no later query of the function
MUST read them again, whichever direction or place in the sort it gives the column.
- Examples: the sequence's queries 1, 3, 4, 7, 15 and 16 (Sv and Sw called 3 times each, in all). With the map `{ v: { value:
  V } }`, V counting: sort v asc calls V 3 times; sort v desc, and then sort v asc again, none. With rows a, b, c
  holding `v` 1, `{}`, 3 and `w` 1, 2, 3, the sort w asc, v asc is refused (LOCAL-10) after Sw is called 3 times, and
  the next sort w desc calls Sw none.
- Reason: PRD-B21: a sort change recomputes the order and the ranks of a newly sorted column only, so a column's
  values (an application's function each) are read once however often the user sorts by it.
- Layer: public interface.
- Traces: PRD-B21, PRD-P4.

**LOCAL-30** A query alike the last query the function answered, its `offset` or `limit` aside, MUST read no value of
any row: it calls none of the map's functions or a `tableColumns` value and reads no row's property. A refused query is
not answered, so the query after it is compared with the last query answered before it.
- Examples: the sequence's queries 2, 6, 11 and 18 call nothing. With rows a, b, c holding `v` 2, 1, 3 and `w` 'x',
  `{}`, 'x' and the map `{ v: { value: V }, w: {} }`: sort v asc with the text filter '2' on v gives a (V called 6
  times); sort v desc with the text filter 'x' on w is refused (LOCAL-24); the first query again gives a, total 1,
  and calls V none. After `{ filters: { v: { kind: 'text', text: '2' }, w:
  { kind: 'categorical', selected: ['x'] } }, search: 'x' }`, the same with `filters` written `{ w: ..., v: ... }`
  and `offset: 1` calls nothing. With rows of a class whose getter `v` counts its reads and the map `{ v: {} }`, after
  sort v asc with search '2', a page change reads no `v`.
- Reason: PRD-B21: the source keeps the positions of its sorted and filtered rows between page changes, so paging is
  a slice (PRD-P4's page-change budget).
- Layer: public interface.
- Traces: PRD-B21, PRD-P4.

**LOCAL-31** A query whose filters and search are alike the last answered query's, its sort aside, MUST read no
search text: it calls no `filterValue` or `tableColumns` value, and reads no value for a filter or the search.
- Examples: the sequence's queries 7, 15, 16, 17 and 20 (filters and search alike, or none in both, and nothing
  read). With the map `{ v: {
  value: V } }`, after sort v asc with the text filter '1' or '2' on v (V called 6 times: 3 for the order, 3 for the
  filter), sort v desc with the same filter calls V none.
- Reason: PRD-B21: a sort change recomputes the order and the positions, not which rows pass.
- Layer: public interface.
- Traces: PRD-B21, PRD-P4.

**LOCAL-32** The function MUST keep no search text between queries: a query whose filters or search are not alike
the last answered query's reads again the search text of every column that one of its filters or its search reads.
- Examples: the sequence's queries 5, 8, 9, 12, 13, 14 and 19: query 9 returns to query 7's filter, and Fw is called 3
  times again; query 13 changes only the selected value, and query 14 only the column. The search 'x' after the
  search 'y' calls Fv and Fw 3 times each.
  With the map `{ v: {}, w: {} }` and `tableColumns: [{ id: 'w', value: T }]`, T counting: search 'x' calls T 3
  times; then the same with `offset: 1` none (LOCAL-30); sort v asc with search 'x' none (LOCAL-31); search 'y' 3
  (here); sort w asc with search 'y' none (a sort never reads T, LOCAL-58).
- Reason: PRD-P4: search text is built per search and kept nowhere; a text cache measured 1.6 to 4.3 times the rows'
  own size.
- Layer: public interface.
- Traces: PRD-B21, PRD-P4.

## 7. The reactive wrapper (LOCAL)

`createLocalSource({ rows, columns, locale, query, onerror, tableColumns })` holds a query over rows the application
holds and answers each change at once, through `createLocalQuery`, with the props of `DataTable` and `Pagination`
(PRD-B21). It reads `columns`, `locale`, `query` and `tableColumns` once, at creation; `onerror` at each failure. `rows`
is a function returning the list: the wrapper calls it at creation and again whenever what it reads changes, before the
page updates; a page whose rows come from a `load` function or a prop passes `() => data.rows`. It returns `{ table,
pager }`: `table` holds `rows`, `status`, `busy`, `searchDelay`, `sort`, `filters`, `search`, `pageInfo` (LOCAL-57) and
the intents `onsort`, `onfilters`, `onsearch` and `onreset`; `pager` holds `offset`, `limit`, `total`,
`unfilteredTotal`, `onpage` and `onsize`, or is `undefined`; and `query`, which reads the query held and takes a written
one (LOCAL-52 to LOCAL-56). A **failure** is anything `createLocalQuery` or `rows` throws.

- **Layer.** Every statement is tested at the component layer: a probe component, mounted in the simulated DOM, calls
  `createLocalSource` in its script with `rows` reading its own `$state.raw` list, and renders `DataTable` with the
  returned `table` props and, while `pager` is given, `Pagination` with the `pager` props and the sizes 5, 10, 25
  and 50. Its `onerror` records each call. LOCAL-34 renders the probe on the server first and hydrates that body.
  For the query's statements the probe also takes `oncreate`, called with the source in its script after creation,
  and `follow`, whose returned query an `$effect` of the probe writes.
- **Examples.** R is the 25 rows `{ id: 'r0' }` to `{ id: 'r24' }`; the map `{ id: {}, obj: { value: () => ({}),
  searchable: false } }` (`obj` holds a value no sort orders, LOCAL-10, and the search skips it); the locale `'en'`; the
  initial query `{ limit: 10 }` unless a row gives another. The table's columns are `id` (sortable, a text filter) and
  `obj` (sortable). A page is written as its first and last row; the pager's line as its text.

**LOCAL-33** The wrapper MUST give, at creation, the first page of its query: `table.rows` that page, `status`
`'ready'`, `busy` false, `searchDelay` 0, `sort`, `filters` and `search` the query's (their defaults when not given),
and `pager` the query's `offset` and `limit` with the answer's `total` and `unfilteredTotal`; `table` has no `oncancel`
and no `onretry`.
- Examples: R, `{ limit: 10 }`: rows r0 to r9, the first of them R's first object (`===`), "Showing 1 to 10 of 25 rows",
  the live count the same line, no "Cancel" or "Try again" button; `{ limit: 10, offset: undefined }`, then the
  page size 25: rows r0 to r24, "Showing 1 to 25 of 25 rows"; with `{ sort: [{ id: 'id', direction: 'desc' }], search:
  'r1', limit: 5 }`: rows r19 to r15, "Showing 1 to 5 of 11 rows (filtered from 25 total rows)", the search field
  holding "r1".
- Reason: the same table and pager props as the connection helper without its transport (PRD-B21); the computation
  is synchronous, so there is no loading state, nothing to cancel and nothing to retry, and a search applies as the
  user types (PRD-B6).
- Layer: component.
- Traces: PRD-B21, PRD-B6, PRD-B26.

**LOCAL-34** The server-rendered page MUST show the first page, and hydrating it MUST keep the same rows and pager
without calling `onerror`.
- Examples: R, `{ limit: 10 }`: the server body holds rows r0 to r9 and "Showing 1 to 10 of 25 rows"; hydrated, the
  same, `onerror` never called. R, `{ sort: [{ id: 'obj', direction: 'asc' }], limit: 10 }`: the server body holds
  the failed notice, no pager and no "Try again"; hydrated, the same, `onerror` called once in the browser.
- Reason: no effect runs on the server, so the first page is computed at creation, on the server and in the browser
  alike (PRD section 5.3).
- Layer: component (server render, then hydration).
- Traces: PRD-B21.

**LOCAL-35** Each intent MUST change the held query by the rule the connection helper follows and show its answer at
once: a sort, a filter, clearing one or all filters and the search go to the first page; a page size keeps the page
holding the first row shown; a reset restores the initial sort and clears the filters and the search, keeping the size.
- Examples (from R, `{ limit: 10 }`, each row in order):

  | Intent | Rows | Pager line |
  |---|---|---|
  | page 3 | r20 to r24 | Showing 21 to 25 of 25 rows |
  | sort id descending | r24 to r15 | Showing 1 to 10 of 25 rows |
  | page 2 | r14 to r5 | Showing 11 to 20 of 25 rows |
  | size 25 | r24 to r0 | Showing 1 to 25 of 25 rows |
  | text filter id "r1" | r19 to r1 | Showing 1 to 11 of 11 rows (filtered from 25 total rows) |
  | clear all filters | r24 to r0 | Showing 1 to 25 of 25 rows |
  | text filter id "r1" | r19 to r1 | Showing 1 to 11 of 11 rows (filtered from 25 total rows) |
  | search "r19" | r19 | Showing 1 to 1 of 1 row (filtered from 25 total rows) |
  | clear the filter | r19 | Showing 1 to 1 of 1 row (filtered from 25 total rows) |
  | reset | r0 to r24 | Showing 1 to 25 of 25 rows |

  Created sorted id descending: after a text filter, and the given query object's `sort` emptied, a reset shows r24
  to r15 again ("Showing 1 to 10 of 25 rows"): the initial sort is read once, at creation. Created with sort `'name'`,
  and with a sort naming `id` twice (each failed, LOCAL-37), and `{ limit: 10 }` written: a reset shows r0 to r9,
  with no `onerror` after creation's; the sort a reset restores is none when the initial sort breaks its type (here,
  the query function's: each column at most once), as the connection helper's does for its own (CONN-54, which takes
  a sort naming a column twice). Stated limit, as the connection helper's: an initial sort of its type that the rows
  cannot answer (an id the map lacks, a column no sort orders) is restored by a reset and refused again.
  On "page 2" the live count empties at once and reads "Showing 11 to 20 of 25 rows" 400 ms later: the probe spreads
  `table`, which gives `pageInfo` (LOCAL-57, A11Y-53), so a page change that keeps the count is announced too. From
  R's first page, `{ limit: 10 }`, the search "r1" and the text filter id "r1" (each: r1 and r10 to r18, "Showing 1
  to 10 of 11 rows (filtered from 25 total rows)") empty the live count at once and show that line 400 ms later.
- Reason: one set of query rules for every helper (PRD-B21: "the same table props, pager props and query").
- Layer: component.
- Traces: PRD-B21.

**LOCAL-36** An intent whose query fails MUST call `onerror` once with the failure and change nothing: the rows,
`sort`, `filters`, `search`, the pager and `status` stay as they were.
- Examples (from R, `{ limit: 10 }`, page 2 shown): sort by `obj` (the failure names `obj`); `onfilters` with an entry
  for the id `'nope'`, which the map lacks. Each: `onerror` called once with an `Error`, rows r10 to r19, "Showing 11
  to 20 of 25 rows", `status` `'ready'`, `table.sort` `[]`.
- Reason: a refused change leaves the table as the user saw it, as the connection helper's refused sort does.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-37** A failure at creation MUST give `status` `'failed'`, no rows and no `pager`, and then call `onerror`
once, during creation, before the source is returned; without `onerror` it MUST write the failure with one
`console.error`.
- Examples (each row a creation; R unless the row says otherwise):

  | Failure | `onerror` receives |
  |---|---|
  | locale `'x-invalid-tag-!!'` | an `Error` |
  | query `{ limit: 0 }` | an `Error` |
  | query `{ sort: [{ id: 'obj', direction: 'asc' }], limit: 10 }` | an `Error` |
  | query `null`, held as `{}` (its limit missing; `query` reads it so) | an `Error` naming the limit |
  | `rows` throws the string `'down'` | `'down'`, as it is |
  | `rows` returns `'abc'` | an `Error` |
  | `rows` sets a `$state` value | Svelte's `state_unsafe_mutation` error |
  | `rows` returns a new list at each call, its row 3 holding `id` `{}`, sorted by `id` | an `Error` |

  Each: the failed notice, no row, no pager, no "Try again" button, `onerror` called once before the probe's script
  ends; the first row without `onerror`: one `console.error` call with the failure.
- Reason: the failure is the rows' or the query's, the same at every try, so the table shows it and offers no retry
  (PRD-B15).
- Layer: component.
- Traces: PRD-B21, PRD-B15.

**LOCAL-38** A new list from `rows` MUST be answered with the held query (its sort, filters, search and size) before
the page updates; `rows` returning the same list again MUST read no row.
- Examples: at creation in the browser `rows` is called once. From R sorted id descending with the text filter "r1",
  the list becomes R's first 15 rows: rows r14 to r1
  (6 rows: r1, r10 to r14), "Showing 1 to 6 of 6 rows (filtered from 15 total rows)". The probe sets its list to a new
  list with the same rows, then to the same list object: the first is answered, the second reads no row (an `id`
  getter on the rows counts its reads).
- Reason: PRD-B21: a change of the rows recomputes all of it; the probe's rows are its own state, as a page's from
  `load`.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-39** The page MUST start at the first page when the initial offset is at or past the total; after a new list,
at the last page when the held offset is at or past the new total; an offset within the total MUST stay as it is.
- Examples (10 a page unless given):

  | Rows at creation | Initial offset | New list | Offset after |
  |---|---|---|---|
  | 25 rows | 30 | - | 0 |
  | 25 rows | 25 | - | 0 |
  | 25 rows | 20 | - | 20 |
  | 25 rows | 5 | - | 5 |
  | none | 0 | - | 0 |
  | 30 rows | 20 | 20 rows | 10 |
  | 30 rows | 20 | 25 rows | 20 |
  | 30 rows | 20 | 18 rows | 10 |
  | 40 rows | 30 | 25 rows | 20 |
  | 25 rows | 5 | 12 rows | 5 |
  | 30 rows | 20 | none | 0 |
  | 60 rows, limit 50 | 50 | 25 rows | 0 |

- Reason: a page past the end shows nothing; the initial rule is DataTables' (`setStartPosition`), the new-rows rule
  departs from it (DEP-70): the last page is the one the user was nearest.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-40** A new list that fails MUST give the state of LOCAL-37 and call `onerror` once; a later list that is
answered, or an intent that is answered, MUST give `status` `'ready'` again. While failed, an intent that fails calls
`onerror` once and changes nothing.
- Examples: from R, the list becomes one whose row 3 holds `id` `{}` while sorted by `id`: failed, `onerror` once;
  then R again: rows r0 to r9, `'ready'`. Created sorted by `obj` (failed): sort by `id` gives r0 to r9, `'ready'`.
  Created with the locale `'x-invalid-tag-!!'`: every intent calls `onerror` once and the table stays failed. `rows`
  that throws after mount, then returns R again: failed, then r0 to r9, `'ready'`. While failed on a list, `rows`
  returning that list again calls no `onerror`. An `onerror` that, at creation, makes `rows` return R: r0 to r9,
  `'ready'`. An
  `onerror` that appends the failure to a `$state` list the probe shows, and `rows` that starts throwing after mount:
  `onerror` once, the list shows one entry, no update loop.
- Reason: the rows can be corrected without recreating the table; a deterministic failure is reported, not retried.
- Layer: component.
- Traces: PRD-B21, PRD-B15.

**LOCAL-41** The given list MUST stay as it was and MUST NOT be read for its entries reactively: a list changed in
place is not read again, even a deeply reactive one.
- Examples: the probe holds R in a deep `$state` list and pushes a 26th row into it: the pager still says "of 25
  rows" and R's length is 26 only through the push (the source added nothing).
- Reason: rows are kept as given, never deeply reactive (PRD-P4: no copy of the rows); a new list is the change.
- Layer: component.
- Traces: PRD-B21, PRD-P4.

**LOCAL-61** The wrapper MUST read `tableColumns` once, at creation (each item's `id` and `value`), and give what it
read to every query function it builds, so LOCAL-58 to LOCAL-60 hold for it and a list changed later reaches none. A
table column's `value` that reads state other than its row MUST be read again only when the search or a text filter
changes or `rows` gives a new list: a change of that state alone answers nothing again.
- Examples (rows R2 `[{ id: 'a', len: 1 }, { id: 'b', len: 2 }]`; the section's map, which lacks `len`, so `len` joins
  the search by its shown text (LOCAL-59); `tableColumns`
  `[{ id: 'len', value: ({ row }) => `${row.len} ${unit}` }]`, `unit` the probe's `$state`, at first 'cm'):

  | Step | Rows |
  |---|---|
  | the search 'cm' | a, b |
  | `unit` set to 'in', nothing else | a, b (the search is not run again) |
  | then the search 'in'; the search 'cm' | a, b; none |
  | with `rows: () => { void unit; return R2.slice(); }`: the search 'cm', then `unit` set to 'in' | a, b; then none |
  | the given list's item replaced by one whose `value` gives 'zzz', another such item pushed, then a new list R2: the search 'cm'; the search 'zzz' | a, b; none |
  | an item whose getter `id` throws | `createLocalSource` returns; `onerror` called once with the thrown error; `status` `'failed'` (as LOCAL-37) |

- Reason: the table column's `value` gives the text a cell shows for its row (`DataTableColumn`); the query function
  keeps no text and reads it per search (LOCAL-32), and the wrapper reruns only what `rows` reads. A `value` that reads
  more than its row is seen at the next search, or at once when `rows` reads the same state and returns a new list
  (the same list is not answered again, LOCAL-38), at the cost of ranking a sorted column again (LOCAL-29). On a
  server a `value` must read only its row: one that reads what only a browser has throws there, as LOCAL-28 says.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-43** A page whose rows arrive later, and which passes `DataTable` the `status` `'loading'` in place of the
source's and shows no pager until they arrive, MUST show the loading state, then the rows' first page; passing
`'failed'` when they never arrive MUST show the failed state; the source MUST NOT call `onerror` for either.
- Examples: a probe whose `rows` returns its `$state.raw` list, empty at first, and fills it when its `load` resolves;
  it passes `status={fetched === 'done' ? source.table.status : fetched}`, where `fetched` is `'loading'`, then
  `'done'` or `'failed'`, and renders `Pagination` only once `fetched` is `'done'`. Before `load` settles: "Loading
  data…" in the status element, an empty live count, no row and no pager. `load` resolves with R: rows r0 to r9,
  "Showing 1 to 10 of 25 rows", the live count the same line. `load` rejects: the failed notice, an empty live
  count, no pager and no "Try again" button. `onerror` never called.
- Reason: the source answers the rows it is given at once, so an empty list is an empty, ready table; the page knows
  that its rows are still on their way (PRD-B21). This is the pattern of the guide `docs/guides/local-rows.md`; a `rows`
  function that may return `undefined` to mean "loading" waits for an adopter's request (widening the type later breaks
  no caller).
- Layer: component (the probe `test/LocalFetchProbe.svelte`).
- Traces: PRD-B21, PRD-B15.

**LOCAL-44** A search text and a text filter's text MUST be split into the words of LOCAL-20 in time linear in their
length.
- Examples: over one row holding 'x', the search and the text filter `“ ` (an opening curly quote and a space)
  written 50,000 times, 100,000 characters, are each answered within 500 ms, with no row (each part is the word `“`);
  so is the search `"x" ` followed by that text (the phrase `x`, then the same words).
  The words of every LOCAL-20 example stay as they are.
- Reason: on a server the client chooses the text (the guide's "On a server"), and the route caps its length; a split
  whose time grew with the square of the length would make that cap far weaker than it reads (a 100,000-character text
  took seconds).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-45** A column whose entry declares `type: 'number'` MUST read a text as a number (LOCAL-15) in time linear in
its length.
- Examples: rows a, b holding 80,000 digits `1` followed by `x`, and `'2'`: ascending order is a, b, the first text
  being no number, given within 500 ms.
- Reason: as LOCAL-44: the rows may hold text the application did not write.
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-46** `query(q)` MUST refuse a search word, a text filter's word or a selected value that the host's regular
expressions cannot hold, with an `Error` that says it is too long to match and holds none of its text.
- Examples: over rows a, b, c holding 'x', 'y', '一', the search, the text filter and the selection of one word of
  40,000 `x`, and of one word of 40,000 `一`, are each refused in V8 and Firefox with a message under 200 characters
  that says "too long to match"; the search 'y' then gives b.
- Reason: the host builds a regular expression per word, and one of 32,767 characters or more is too large for it in
  V8, the engine of Node and Chrome, and in Firefox, one whose escaped text holds about a million in WebKit (MEASURED
  2026-12-06: Chromium 159, Firefox 159, WebKit 27.2); its own error would repeat the whole text, which a server may
  log or return, and is no refusal that names the problem. A route caps its texts (the guide's "On a server"), so the
  table's fields never reach this.
- Layer: public interface, and in each browser of the site's browser tests, as LOCAL-42 loads the source, with the
  example's words at 1,100,000 characters, past every engine's limit. Break that turns it red: a planted source that
  tests no two-byte text (Chromium and Firefox) or lets the host's own error through (each engine).
- Traces: PRD-B21.

**LOCAL-52** `query` MUST give the query held, with every field given, as the props hold it, the same object while it
is unchanged.
- Examples (from R, `{ limit: 10 }`, each row in order):

  | Then | `query` |
  |---|---|
  | created | `sort` `[]`, `filters` `{}`, `search` `''`, `offset` 0, `limit` 10; `query.sort === table.sort` |
  | page 2 | `offset` 10, a new object |
  | page 2 again | the same object, rows r10 to r19 |
  | sort by `obj` (refused) | the same object |

  An `$effect` that reads `query` runs once at creation and once for page 2, and not again for the refused sort, a
  written copy of the query held, or page 2 asked again.
- Reason: a page keeps the query where it chooses (the address bar, a store) by reading it (PRD-B21: "the same
  table props, pager props and query as PRD-B20"); a reader that compares objects sees a change only when there is
  one, as with the connection helper's `query` (CONN-46).
- Layer: component.
- Traces: PRD-B21.

**LOCAL-53** A written query MUST become the query held, each field it leaves out taking its default, and be answered
at once: the rows, the pager and `status` `'ready'`. Its offset is taken as given, unless it is at or past the total:
then the page starts at the first page, as at creation (LOCAL-39).
- Examples (from R, `{ limit: 10 }`, page 2 shown, unless a row says otherwise):

  | Write | Rows | Pager line, `query` |
  |---|---|---|
  | `{ limit: 5, search: 'r1' }` | r1, r10 to r13 | Showing 1 to 5 of 11 rows (filtered from 25 total rows); `sort` `[]` |
  | `{ sort: [{ id: 'id', direction: 'desc' }], offset: 20, limit: 10 }` | r4 to r0 | Showing 21 to 25 of 25 rows |
  | `{ offset: 30, limit: 10 }` | r0 to r9 | Showing 1 to 10 of 25 rows; `offset` 0 |
  | `{ offset: 25, limit: 10 }` | r0 to r9 | Showing 1 to 10 of 25 rows; `offset` 0 |
  | `{ search: 'r1', offset: 11, limit: 5 }` | r1, r10 to r13 | Showing 1 to 5 of 11 rows (filtered from 25 total rows); `offset` 0 |
  | created sorted by `obj` (failed); `{ limit: 10 }` | r0 to r9 | `'ready'`, `onerror` once in all (creation's) |
  | created with filters `{ id: null }` (failed); `{ limit: 10 }` | r0 to r9 | `'ready'`, `onerror` once in all |
  | `{ limit: 5 }` in the probe's script, after creation | r0 to r4 | no `onerror` |

  The last row rendered on the server shows r0 to r4, and hydrating that body keeps the same rows, with no `onerror`.
  From sort id descending and search `r1`, `{ limit: 10 }` gives sort `[]`, search `''` and r0 to r9: a field left out
  takes its default, not its current value. Created sorted by `obj` (failed), `{ offset: 10, limit: 10 }` gives
  `query`, `status` `'ready'`, rows r10 to r19 and the pager's offset 10 before the assignment returns.
- Reason: a written query is a whole query, as the initial one is, so the same value always gives the same page. An
  offset at or past the total starts at the first page, as DataTables does with an initial `displayStart` at or past
  the rows (`draw.ts` of DataTablesSrc at c0349d443603, l.904-912; its `page(n)` past the end does the same,
  `page.ts` l.27-30), so a query read from the address shows the same page whether the page is loaded or navigated to.
  The connection helper keeps a written offset as given (CONN-47): only its server knows the total.
- Layer: component; the script row server render, then hydration.
- Traces: PRD-B21.

**LOCAL-54** A written query the rows cannot answer MUST call `onerror` once with the failure and change nothing, as a
refused intent does (LOCAL-36): the rows, `query` (the same object), the pager and `status` stay as they were.
- Examples (from R, `{ limit: 10 }`, page 2 shown; each write alone):

  | Write | The failure |
  |---|---|
  | `null` | an `Error`: the query must be an object |
  | `{ filters: { id: null }, limit: 10 }` | an `Error` naming the filter |
  | `{ sort: [{ id: 'id', direction: 'asc,(select 1)' }], limit: 10 }` | an `Error` naming the sort |
  | `{ limit: 0 }` | an `Error` naming the limit |
  | `{ sort: [{ id: 'nope', direction: 'asc' }], limit: 10 }` | an `Error` naming `nope` |
  | `{ sort: [{ id: 'obj', direction: 'asc' }], limit: 10 }` | an `Error` naming `obj` |

  Each: rows r10 to r19, "Showing 11 to 20 of 25 rows", `'ready'`. Written in the probe's script after creation, sort
  `nope`: `onerror` once before the script ends, rows r0 to r9. From R, `{ limit: 0 }` refused, then
  `{ offset: 10, limit: 5 }` gives r10 to r14 with no further `onerror`.
- Reason: the query function's checks (sections 1 and 2) hold for a written query as for every other, so a query
  parsed from the address bar that breaks its type is refused, never answered; a refused change leaves the table as
  the user saw it.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-55** A written query equal in value to the query held MUST do nothing: no `onerror`, no value of any row read,
`query` and `table.rows` the same objects. While the query held breaks its type (the query function's type: a sort
names each column at most once), no query equals it.
- Examples (rows of a class whose getter `id` counts its reads, R's ids, `{ limit: 10 }`, unless a row says otherwise):

  | Query held; write | Then |
  |---|---|
  | page 2; `{ offset: 10, limit: 10, search: undefined }` | no `id` read, no `onerror`, the same objects |
  | filters `{ id: text 'r1', obj: categorical [] }`; the same filters in the other key order | the same |
  | created sorted by `obj` (failed); the same query | no `onerror` after creation's, `'failed'` |
  | created `{ limit: 0 }` (failed); the same query | `onerror` once more, `'failed'` |
  | created with a sort naming `id` twice (failed); the same query | `onerror` once more, `'failed'` |

- Reason: a page that writes the query it keeps at mount and after each of its own navigations would otherwise
  answer it again, and report a failure the user has already been told about (LOCAL-40: a failure is reported, not
  retried), as the connection helper's (CONN-49). A held query that breaks its type equals no query, as the
  connection's (CONN-54).
- Layer: component.
- Traces: PRD-B21.

**LOCAL-56** A write inside an `$effect` MUST NOT make that effect depend on the source's state.
- Example: the probe's effect writes `{ limit: 10, search: term }`, `term` a value of a test state module; after
  `table.onsort([{ id: 'id', direction: 'desc' }])` the effect does not run again, `table.sort` stays that sort, rows
  r24 to r15.
- Reason: a page that writes its query from the address bar in an effect would otherwise write its stale query back
  over each sort, filter or page the user asks for.
- Layer: component.
- Traces: PRD-B21.

**LOCAL-57** `table.pageInfo` MUST hold `pager`'s `offset`, `limit`, `total` and `unfilteredTotal`, and be
`undefined` while `pager` is.
- Example (from R, `{ limit: 10 }`, in order; offset, limit, total, unfilteredTotal): creation 0, 10, 25, 25; page 3
  20, 10, 25, 25; size 25 0, 25, 25, 25; sort id descending the same; search "r1" 0, 25, 11, 25; text filter id "r19"
  0, 25, 1, 25; `query = { limit: 5, offset: 5 }` 5, 5, 25, 25; then `rows` throws: `undefined`.
- Reason: a table spread from the source's props says where its rows stand, as its pager does (A11Y-53).
- Layer: component.
- Traces: PRD-B21.

**LOCAL-62** The wrapper MUST copy the sort list and the filters record of each query it takes (`query` at creation,
a written query, the list `table.onsort` receives, the record `table.onfilters` receives), each sort entry, filter
state and selected list with them, MUST keep the sort "Reset table" restores apart from the sort it shows, and MUST read
the column map once, at creation, each entry's fields with it: a later in-place change to any of those objects changes
neither `query`, the page nor what "Reset table" restores, and a changed map reaches no query function built for new
rows.
- Examples (the test runs every row; the change comes after creation; in the first four rows the page is the one
  `pager.onpage(10)` shows next, in the next two the one `table.onreset()` shows after `table.onsort([{ id: 'id',
  direction: 'asc' }])` in the first and after `pager.onpage(10)` in the second):

  | Taken | Changed in place | The page |
  |---|---|---|
  | created `{ sort: S, limit: 10 }`, S `[{ id: 'id', direction: 'desc' }]` | `S[0].direction = 'asc'` | r14 to r5; `query.sort` id descending |
  | written `{ filters: F, limit: 10 }`, F `{ id: { kind: 'text', text: 'r1' } }` | `F.id.text = 'r2'` | r19 alone, "Showing 11 to 11 of 11 rows (filtered from 25 total rows)" |
  | `table.onsort(L)`, L `[{ id: 'id', direction: 'desc' }]` | `L[0].direction = 'asc'` | r14 to r5 |
  | `table.onfilters(F)`, F `{ id: { kind: 'text', text: 'r1' } }` | `F.id.text = 'r2'` | r19 alone |
  | created `{ sort: S, limit: 10 }`, S `[{ id: 'id', direction: 'desc' }]` | `S[0].direction = 'asc'` | r24 to r15 |
  | from S, `table.onsort([{ id: 'id', direction: 'asc' }])`, then `table.onreset()` | `table.sort[0].direction = 'asc'` | r24 to r15 |

  The map: created with the map C of the Examples, `C.id.searchable = false`, then a new list of the same rows and
  `table.onsearch('r1')`: r1 to r18, "Showing 1 to 10 of 11 rows (filtered from 25 total rows)".
- Reason: as the connection helper's (CONN-57): an application that edits its own list or map in place would otherwise
  change the page and "Reset table" silently. The map was read once by each query function but given again, the
  application's own object, to each one built for new rows.
- Layer: component.
- Traces: PRD-B21.

## 8. Time budgets at 10,000 rows (LOCAL, milestone 10)

These statements add no option. The **local reference page** is the test site's `budget-local.html` (PRD-P4): the
reactive wrapper over `syntheticRows(n)` of the site's dataset (n = 10,000, or 100,000 with `?rows=100000`), all 16 of
its fields as columns, locale `en`, pages of 1000 rows, Name sortable, a categorical filter on Department with its
8 values, `Pagination` under the table, the shipped stylesheet and the example token set, and nothing else styled.
A run **starts** at a press (the click's time stamp) and **ends** as a run of TIME-01 (`spec/table.md`, section 21)
ends: with a task posted from the first frame after it. The figures are taken where TIME-01's are, in CI's `budget` job.

**LOCAL-47** On the local reference page with 10,000 rows, the median of 30 runs of each action MUST be at most its
budget.
- Examples (the test runs every row; each run checks the frame it ends on, as the row says, and that no part was added
  before the run ended; a kept row is drawn at once, as ROWS-02 draws it):

  | Action | 30 runs | The frame shows | Budget (target) | Break that turns it red |
  |---|---|---|---|---|
  | page change | in one page, presses on Next page and Previous page in turn, each after the last part of the one before | 100 + k × 250 rows, below 1000, none of the rows drawn before | 200 ms (P2's page-swap budget, TIME-01) | `?plant=page`: the budget's time of busy work in the first cell read after the press |
  | new sort | one per page load: a press on Name, the first sort of the page | the rows drawn before that the sorted page keeps and 100 + k × 250 new ones, below 1000 in all, in ascending order of Name, and Name's header `aria-sort="ascending"` | record 020's (500 ms) | `?plant=sort`: the same after the press |
  | new filter | one per page load: Department's filter dialog opened, then a press on its first option, the first filter of the page | the rows drawn before that the filtered page keeps and 100 + k × 250 new ones, below 1000 in all, each of that department | record 020's (500 ms) | `?plant=filter`: the same after the press |

  Each break is a test of its own, which asserts that every planted run and the planted median are over the budget.
- Reason: PRD-P4's time figures: a page change on an unchanged sort and filter within P2's page-swap budget (no
  request is sent; the slice is inside it), and a new sort or a new filter within the target 500 ms. A run per page
  load makes every sort the first one, which ranks all 10,000 Names with the collator (LOCAL-29), and every filter the
  first. The budgets of the sort and the filter are decision record 020's, which recalibrated record 017's;
  TIME-02 holds them to that record.
- Layer: real browser (Chromium, in CI's `budget` job).
- Traces: PRD-P4.

**LOCAL-48** The three actions of LOCAL-47 MUST be measured on the local reference page with 100,000 rows, 30 runs each,
each run checked as there, and their medians written beside the 10,000-row figures, with no budget.
- Examples: the job's reports hold `local-100k-page.json`, `local-100k-sort.json` and `local-100k-filter.json`; the
  guide `docs/guides/local-rows.md` publishes record 020's medians at both sizes and calls 100,000 rows beyond the
  recommended size.
- Reason: PRD-P4: the same actions at 100,000 rows are measured and published as beyond the recommended size.
- Layer: real browser (Chromium, in CI's `budget` job).
- Traces: PRD-P4.

## 9. Memory at 10,000 and 100,000 rows (LOCAL, milestone 10)

These statements add no option. The **memory page** is the test site's `budget-memory.html` (PRD-P4): it holds
`syntheticRows(n)` of the site's dataset from its load (n = 10,000, or the count of `?rows=`, 0 to 100,000) and, when
the test starts it, creates the reactive wrapper over them with all 16 of its fields as columns, locale `en` and pages
of 1000 rows, with no table (the page shows only its heading "Local source memory"); the test passes each step's sort
and filters to the wrapper as the table would. The **heap figure** is Chromium's, over the DevTools Protocol: a forced
collection, then `usedSize + backingStorageSize` of `Runtime.getHeapUsage`, read again until two readings agree. What
the source **adds** at a step is that figure less the one read before the wrapper was created. The **sequence** is 17
steps: sort by Name; by Name and Salary; by Name, Salary and Start; then a filter on Department (4 of its 8 values);
then one on Status as well (2 of its 3); then twelve changes cycling four times through three states of sort and filters
among those columns (Salary descending with 3 departments; Start and Name with the same 3 departments, a change of the
sort alone; Name descending with both filters of step 5).

**LOCAL-49** On the memory page, what the local source adds per row between 10,000 and 100,000 rows MUST equal what its
Int32Arrays hold, within a tolerance of at most 2 bytes per row, at every step of the sequence, and MUST NOT grow with
the number of query changes.
- Examples (the test runs every row; G is the growth per row: the median of five runs of what the source adds at
  100,000 rows, less that at 10,000, over 90,000; k the columns sorted so far; F the rows that pass the filters):

  | Steps | The formula, bytes per row | Holds when |
  |---|---|---|
  | 0 (the source as created) to 3 (no filter: the positions are the order itself) | 4 × (k + 1) + 4 × (F at 100,000 − F at 10,000) / 90,000 | G is at most the formula plus the tolerance |
  | 4 to 17 | the same | G is within the tolerance of the formula, above or below it |
  | each of the three states of the changes | | its G in the fourth cycle less its G in the first is at most the tolerance |
  | before the steps | | a held Int32Array of 1,000,000 elements moves the heap figure by 4,000,000 to 4,100,000 bytes, or the test fails "could not check" |
  | each reading | | two consecutive readings are equal within the first 10, or the test fails "could not check" |
  | every step | | the source refused nothing; from step 4, some rows pass and not all |

  The job's report `local-memory.json` holds every step's G, formula and medians, and the published figures: at
  10,000 and 100,000 rows the rows' own bytes (the heap with the rows held less the page's with none), their size as
  JSON, the cell count, what the source adds after step 17, and for Name, Salary and Start what the first sort of the
  column allocates (an upper bound on the peak while ranking: the sampled heap with collected objects counted, every
  64 bytes, and the Int32Arrays it creates; ICU's memory outside the heap is not counted). The guide
  `docs/guides/local-rows.md` publishes them from decision record 020.
- Reason: PRD-P4's memory test: beside the rows, the page and the query, the source keeps only Int32Arrays, one rank
  per row for each column sorted so far, the order and the filtered positions, however many queries have run.
  Between the two sizes, what does not grow with the rows (the page of 1000, the query, the source's own objects)
  cancels out. `usedSize` alone leaves out the arrays' storage, so the figure adds `backingStorageSize`. The tolerance
  is `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, fixed by record 020 from CI's runs, at most 2 so one
  more kept list of 4 bytes per row stays clearly outside it; TIME-02 of `spec/table.md` holds it to that record.
- Layer: real browser (Chromium, in CI's `budget` job).
- Traces: PRD-P4.

**LOCAL-50** Each planted fault of the memory page MUST put the growth of LOCAL-49 off its formula at every step from
4 to 17.
- Examples (each row is a test of its own, which runs LOCAL-49's measurement on the planted page):

  | Plant | What the page keeps beside the source | Expected |
  |---|---|---|
  | `?plant=order` | one more order of all rows, an Int32Array | steps 4 to 17 each off the formula by more than the tolerance |
  | `?plant=fold` | each row's Name as the search reads it (line breaks to spaces, decomposed, combining marks dropped, the dotless i as i): a cached search column | the same |

- Reason: PRD-P4: one cached text column and one extra kept order must turn the test red. For this dataset's ASCII
  names the folded text is the name itself, so the cached column adds only its 4-byte references per row: the
  smallest such fault.
- Layer: real browser (Chromium, in CI's `budget` job).
- Traces: PRD-P4.

**LOCAL-51** Between queries the local query function MUST keep its lists as Int32Arrays and nothing else in array
buffers: the ranks of each column sorted so far, the order and, while a filter leaves some rows out, the positions
of those that pass.
- Examples (10,000 rows, the 17 steps of LOCAL-49's sequence; after each, a full collection; k the columns sorted so
  far, F the rows that pass):

  | After a step | Live Int32Arrays added | Array-buffer bytes added |
  |---|---|---|
  | no row filtered out (steps 1 to 3) | k + 1 | 4 × 10,000 × (k + 1) |
  | some rows filtered out (steps 4 to 17) | k + 2 | 4 × (10,000 × (k + 1) + F) |

  Breaks that turn it red: the order as a Uint32Array (the bytes hold, the count does not) or as an Array.
- Reason: PRD-P4: a unit test checks that each kept list is an Int32Array. A kept text is not an array buffer, so
  LOCAL-49 and LOCAL-50 are what catch one, and LOCAL-32 that the search keeps none of its text.
- Layer: public interface: a test in the `node` environment calls `createLocalQuery` and counts with Node's `v8`
  module (`--expose-gc` set in the test).
- Traces: PRD-P4.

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
| LOCAL-08 | PRD-B21 |
| LOCAL-09 | PRD-B21 |
| LOCAL-10 | PRD-B21, PRD-S4 |
| LOCAL-11 | PRD-B21 |
| LOCAL-12 | PRD-B21 |
| LOCAL-13 | PRD-B21 |
| LOCAL-14 | PRD-B21 |
| LOCAL-15 | PRD-B21, PRD-S4 |
| LOCAL-16 | PRD-B21, PRD-S4 |
| LOCAL-17 | PRD-B21 |
| LOCAL-18 | PRD-B21 |
| LOCAL-19 | PRD-B21 |
| LOCAL-20 | PRD-B21 |
| LOCAL-21 | PRD-B21 |
| LOCAL-22 | PRD-B21 |
| LOCAL-23 | PRD-B21, PRD-B25, PRD-B26 |
| LOCAL-24 | PRD-B21, PRD-S4 |
| LOCAL-25 | PRD-B21 |
| LOCAL-26 | PRD-B21, PRD-B7 |
| LOCAL-27 | PRD-B21 |
| LOCAL-28 | PRD-B21, PRD-S4 |
| LOCAL-29 | PRD-B21, PRD-P4 |
| LOCAL-30 | PRD-B21, PRD-P4 |
| LOCAL-31 | PRD-B21, PRD-P4 |
| LOCAL-32 | PRD-B21, PRD-P4 |
| LOCAL-33 | PRD-B21, PRD-B6, PRD-B26 |
| LOCAL-34 | PRD-B21 |
| LOCAL-35 | PRD-B21 |
| LOCAL-36 | PRD-B21 |
| LOCAL-37 | PRD-B21, PRD-B15 |
| LOCAL-38 | PRD-B21 |
| LOCAL-39 | PRD-B21 |
| LOCAL-40 | PRD-B21, PRD-B15 |
| LOCAL-41 | PRD-B21, PRD-P4 |
| LOCAL-42 | PRD-B21 |
| LOCAL-43 | PRD-B21, PRD-B15 |
| LOCAL-44 | PRD-B21 |
| LOCAL-45 | PRD-B21 |
| LOCAL-46 | PRD-B21 |
| LOCAL-47 | PRD-P4 |
| LOCAL-48 | PRD-P4 |
| LOCAL-49 | PRD-P4 |
| LOCAL-50 | PRD-P4 |
| LOCAL-51 | PRD-P4 |
| LOCAL-52 | PRD-B21 |
| LOCAL-53 | PRD-B21 |
| LOCAL-54 | PRD-B21 |
| LOCAL-55 | PRD-B21 |
| LOCAL-56 | PRD-B21 |
| LOCAL-57 | PRD-B21 |
| LOCAL-58 | PRD-B21, PRD-B25 |
| LOCAL-59 | PRD-B21, PRD-B25 |
| LOCAL-60 | PRD-B21, PRD-S4 |
| LOCAL-61 | PRD-B21 |
| LOCAL-62 | PRD-B21 |
| LOCAL-63 | PRD-B21 |
| LOCAL-64 | PRD-B21 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B21 | LOCAL-01 to LOCAL-46, LOCAL-52 to LOCAL-64 | in part: the export paths are PKG-01, PKG-11 and CON-48 of `spec/package.md`; the site's page is LPAGE-01 to LPAGE-05 of `spec/site.md`; the guide `docs/guides/local-rows.md` shows the consumer's local page (DOC-01) |
| PRD-S4 | LOCAL-10, LOCAL-15, LOCAL-16, LOCAL-24, LOCAL-28, LOCAL-60 | in part: the table's refusals are `spec/table.md`'s |
| PRD-B26 | LOCAL-01, LOCAL-23, LOCAL-33 | in part: the rest is `spec/table.md`'s |
| PRD-B25 | LOCAL-23, LOCAL-58, LOCAL-59 | in part: the search field is `spec/table.md`'s |
| PRD-B7 | LOCAL-26 | in part: the filter's options are `spec/table.md`'s |
| PRD-P4 | LOCAL-29 to LOCAL-32, LOCAL-41, LOCAL-47 to LOCAL-51 | in part: the budgets' and the tolerance's records are held by TIME-02 of `spec/table.md` |
| PRD-B6 | LOCAL-33 | in part: the search field's timing is `spec/table.md`'s |
| PRD-B15 | LOCAL-37, LOCAL-40, LOCAL-43 | in part: the failed state is `spec/table.md`'s |
| PRD-K2 | LOCAL-07 | in part: the export paths' conditions are PKG-01 of `spec/package.md` |
