# The local data source: spec

- **Name:** the local data source of SvelteDT (PRD-B21): a pure query function, `createQuery`, and later its reactive
  wrapper. It sorts, filters, searches and pages rows the application holds, in the browser, on a Node server and in
  tests.
- **Status:** parts 1 and 2 of the source's spec: the query function's shape, its page and its refusals; the order.
  Later parts add their statements to this file; the trace at the end says which requirements the statements so far
  cover.
- **Scope:** part 1: the options and the query the function reads, the page it returns, a bad query, bad options,
  and a sort or filter on a column the map lacks. Part 2: the order of the rows, by each value's type, a collator for
  the given locale and the column map's `value`, `type` and `sortValue`. Later parts: the filters and the global
  search (part 3), each with the refusal of a column entry's fields it reads, what a later query reuses (part 4), the reactive wrapper (part 5), the export paths (`spec/package.md`).
  The decision to build the source rather than adopt a library is `docs/decisions/008-local-data-source.md`.

## Conventions

- **Statement form** as in `spec/table.md`: one observable behaviour, an example or example table (the test runs
  every row), the reason, the layer and a `Traces:` line; each test carries its statement's id.
- **Layer.** Every statement is tested at the public interface: a test in the `node` environment imports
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
  start in part 2. A refusal leaves the function as it was: the next query is answered as if the refused one had not
  been asked.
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

**LOCAL-06** `createQuery` MUST refuse options whose rows are not a list of objects, whose column map or one of its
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
  (ICU 79.1). Whether every supported browser's ICU agrees is checked on the site's data by the consumer test of the
  export paths (PRD 5.3).
- Layer: public interface.
- Traces: PRD-B21.

**LOCAL-12** `createQuery` MUST refuse a well-formed locale that no collator of the host supports, naming `locale`.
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
  reads '2024-00-10', WebKit alone a 60th second; MEASURED the same day), so such text is empty. A date-only text is
  UTC, a date
  and time without an offset is local time (ECMAScript), so text with and without an offset compares by the host's
  time zone; giving every value an offset avoids it.
- Layer: public interface.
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

**LOCAL-19** `createQuery` MUST refuse a column entry whose `value` or `sortValue` is given and not a function, or whose
`type` is given and not `'string'`, `'number'` or `'date'`, naming the column id and the field; the map and its
entries MUST be read once, at creation, each field as `entry[field]` reads it.
- Examples (map `{ v: entry }`):

  | Entry | Message names |
  |---|---|
  | `{ value: 'name' }`, `{ value: null }` | `"v"`, `value` |
  | `{ sortValue: 5 }`, `{ sortValue: {} }` | `"v"`, `sortValue` |
  | `{ type: 'numeric' }`, `{ type: null }`, `{ type: 'Number' }` | `"v"`, `type` |

  `{ value: undefined, type: undefined }` is not refused. Rows a, b hold `v` '3.14', '3.2': with the entry
  `Object.create({ type: 'number' })` ascending a, b; with `{ type: 'number' }` and then, after `createQuery`, the
  entry's `type` set to `'string'`, a key `w: {}` added and `v` deleted from the map, a sort by `v` still gives a, b.
- Reason: a field of the wrong shape would fail, or be ignored, at the first sort, far from the mistake; the type
  does not reach a JavaScript caller. A map read once is the map the check passed, and the order a later query
  reuses (part 4) cannot go stale. The filters' fields are refused with the statements that read them (part 3).
- Layer: public interface.
- Traces: PRD-B21.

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

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B21 | LOCAL-01 to LOCAL-19 | in part: the filters and search, the reuse between queries, the wrapper and the export paths come with later parts |
| PRD-S4 | LOCAL-10, LOCAL-15, LOCAL-16 | in part: the source's other refusals of row data come with later parts; the table's are `spec/table.md`'s |
| PRD-B26 | LOCAL-01 | in part: the rest is `spec/table.md`'s |
| PRD-K2 | LOCAL-07 | in part: the export path's conditions are `spec/package.md`'s |
