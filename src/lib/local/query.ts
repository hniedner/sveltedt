// The local data source's query function (PRD-B21): rows the application holds in, one page out. Pure
// and free of module state, so a server shares nothing between requests. One file whose relative imports are
// type-only, so a plain Node process loads it from source (LOCAL-07).
/**
 * `@coding_doc/sveltedt/query`: the local data source's query function, which sorts, filters, searches and pages rows
 * the application holds, with no Svelte: the same function runs in the browser, on a Node server and in tests. Its
 * reactive wrapper for `DataTable` and `Pagination` is `@coding_doc/sveltedt/local`.
 *
 * @module query
 */
import type { DataTableFilterState, DataTableQuery } from "../types.ts";

/** How the local data source reads one column, by the column's id in the column map. Every field is optional. */
export interface LocalColumn<Row> {
  /**
   * The value to sort, filter and search by; default the row's property of the column's id (a getter of the row's
   * class included, a name every object inherits excluded). Unlike the table
   * column's `value`, which gives the text a cell shows, this is the value itself. Without a `type`, a sort reads a
   * number, bigint, boolean, `Date` or string by its own kind; `''`, null, undefined, NaN and an invalid date are
   * empty and sort first; a value of any other kind makes a sort by the column throw.
   */
  readonly value?: (context: { readonly row: Row }) => unknown;
  /**
   * How a sort reads the value; default each value's own kind. `'number'` reads decimal text as a number (other text
   * is empty), `'date'` reads ISO 8601 text (other text, and a date outside the calendar, is empty; a date alone is
   * read as UTC and a date with a time but no zone as local time, so give a zone when a list mixes them), `'string'`
   * compares the text of a string, number, bigint or boolean.
   */
  readonly type?: "string" | "number" | "date";
  /** The value to sort by, in place of `value`; filters and the search still read `value`. Read as `value` is. */
  readonly sortValue?: (context: { readonly row: Row }) => unknown;
  /**
   * The text that the column's filters and the global search match, in place of the value's text; `''` for a row
   * with no value, which the categorical filter's option for no value keeps. Without it, a string is its own text; a
   * number, bigint or boolean is `String(value)`; a `Date` is `String(date)`, which depends on the host's time zone,
   * so a server and a browser in different zones can match different rows; `''`, null, undefined, NaN and an invalid
   * date are empty; a value of any other kind makes a filter or search that reads the column throw. A number the cell
   * shows formatted is searched by its own text: a cell showing "1,234.50" for 1234.5 is found by "1234.5", not by
   * "1,234.50", unless `filterValue` returns the shown text. Likewise a boolean shown as an icon or "Yes"/"No" is found
   * by "true" and "false" unless it gets a `filterValue` or `searchable: false`.
   */
  readonly filterValue?: (context: { readonly row: Row }) => string;
  /** Whether the global search reads this column; default true. The column's own filter reads it either way. */
  readonly searchable?: boolean;
}

/** The column map: an entry for each column id, read by `createLocalQuery` and `createLocalSource`. */
export type LocalColumns<Row> = Readonly<Record<string, LocalColumn<Row>>>;

/**
 * A column of the table as the local data source reads it for `tableColumns`: its `id` and `value`, the text its cell
 * shows. A `DataTableColumn` fits as it is; its other keys are not read.
 */
export interface LocalTableColumn<Row> {
  /** The column's id: the map's entry of that id, if any, is the same column. */
  readonly id: string;
  /**
   * The text the cell shows for the row, which the global search and a text filter match; `''` is its whole text.
   * Without it the column has no shown text: the map's text, if the map names the id, is searched instead. It must read
   * only its row: one that reads other state is read again at the next change of the filters or the search, and on a
   * server one that reads what only a browser has throws there. Each such change calls it once per row for the global
   * search and once more for a text filter on the column, while they apply; with neither, it is not called.
   */
  readonly value?: (context: { readonly row: Row }) => string;
}

/**
 * The options of `createLocalQuery`, read once: for other rows, another map or another locale, create a new query
 * function. The rows are kept as given and must not be changed while the function is in use.
 */
export interface LocalQueryOptions<Row> {
  /** The row objects, in their given order. */
  readonly rows: readonly Row[];
  /** The column map: an entry for each column id that a query sorts or filters by, or the search reads. */
  readonly columns: LocalColumns<Row>;
  /**
   * The BCP 47 language tag whose collation orders text: digit groups by value, accents and punctuation counted,
   * case, width and kana ignored. A tag the host's `Intl.Collator` does not support throws.
   */
  readonly locale: string;
  /**
   * The table's columns (`DataTableColumn`s fit), so the global search and a text filter match the text a cell shows.
   * A column's text is then its map entry's `filterValue`, else this column's `value`, else the value's own text; a
   * categorical filter and a sort read the map as without it. A column with a `value` that the map does not name is
   * searched by that text and cannot be sorted or filtered; to keep one out of the search, leave it out of this list.
   * A map entry's `searchable: false` keeps its column out as without it. Ids match exactly. A number shown "1,234.50"
   * is then found by "1,234", not by "1234": a `filterValue` that returns both texts finds either. Read once; other
   * keys of a column are not read, so pass your columns array (an inline literal with them fails TypeScript's
   * excess-property check).
   */
  readonly tableColumns?: readonly LocalTableColumn<Row>[];
}

/** One answer: the table's `rows`, and the pager's `total` and `unfilteredTotal`. */
export interface LocalPage<Row> {
  /** The page: at most `limit` rows from `offset`, a new list of the given row objects. */
  readonly rows: Row[];
  /** The number of rows that pass the query's filters and search. */
  readonly total: number;
  /** The number of all rows. */
  readonly unfilteredTotal: number;
}

// isRecord, isCount, isSortEntry and isSortList have twins in checks.ts (isObject, isSortEntry, isSortList) and
// pager.ts (isCount), which this file cannot import (LOCAL-07); a change to one is made to its twin
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): boolean =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const isSortEntry = (entry: unknown): entry is { id: string } =>
  isRecord(entry) &&
  typeof entry.id === "string" &&
  (entry.direction === "asc" || entry.direction === "desc");

// A well-formed BCP 47 tag: Intl reads it, where a malformed one makes it throw (for a string, only a RangeError, by
// ECMA-402); whether a collator supports it is the order's to find
function isLocale(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    Intl.getCanonicalLocales(value);
  } catch {
    return false;
  }
  return true;
}

// A fault of the rows, the map, the options or the host; `refuseQuery` only where the query alone decides
const refuse = (message: string): never => {
  throw new Error(message);
};

/**
 * An `Error` for a query that cannot be answered, decidable from the query and the map's keys alone (save a word too
 * long for the host to match, about 32,000 characters in V8); its message may go back to the client. Every other
 * `Error` is a fault (rows, map, options, host, network) and keeps its own `name`.
 */
export interface QueryRefusal extends Error {
  /** The contract: `"QueryRefusal"`, for logs and grouping too. */
  readonly name: "QueryRefusal";
}

// The name set non-enumerable, as the prototype's is, so `JSON.stringify` reads the error as before (LOCAL-64, CONN-59)
function queryRefusal(message: string): QueryRefusal {
  const error = new Error(message);
  Object.defineProperty(error, "name", {
    value: "QueryRefusal",
    writable: true,
    configurable: true,
  });
  return error as QueryRefusal;
}

// A refusal of what the query says, decidable from the query and the map's keys alone; `refuse` is for the rest
const refuseQuery = (message: string): never => {
  throw queryRefusal(message);
};

/**
 * Whether `error` is a `QueryRefusal`: an object with a text `message` whose `name` is `"QueryRefusal"`, not checked to
 * be an `Error`, so it also recognises the refusals of `@coding_doc/sveltedt/connection` and of another copy of the
 * package. Answer it with HTTP 400, and let every other error reach the log as a fault; wrap only the query call, so no
 * other code's error is taken for one. An error passed from a worker is not recognised: `structuredClone` keeps only
 * the platform's own error names.
 */
export const isQueryRefusal = (error: unknown): error is QueryRefusal =>
  typeof error === "object" &&
  error !== null &&
  (error as { readonly name?: unknown }).name === "QueryRefusal" &&
  typeof (error as { readonly message?: unknown }).message === "string";

const isFunction = (value: unknown): boolean => typeof value === "function";
const TYPES: readonly unknown[] = ["string", "number", "date"];

// Each field of a column entry that the order reads: its check and the words of a refusal (LOCAL-19)
const ENTRY_FIELDS: readonly (readonly [
  keyof LocalColumn<unknown>,
  (value: unknown) => boolean,
  string,
])[] = [
  [
    "value",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "sortValue",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "filterValue",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "type",
    (value) => TYPES.includes(value),
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "'string', 'number' or 'date'",
  ],
  [
    "searchable",
    (value) => typeof value === "boolean",
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "true or false",
  ],
];

function checkEntry(id: string, entry: unknown): void {
  if (!isRecord(entry))
    refuse(
      `The column map entry of the column id ${named(id)} must be an object.`,
    );
  for (const [field, check, words] of ENTRY_FIELDS) {
    const value = (entry as Readonly<Record<string, unknown>>)[field];
    if (value !== undefined && !check(value))
      refuse(`The ${field} of the column id ${named(id)} must be ${words}.`);
  }
}

function checkRows(rows: unknown): void {
  if (!Array.isArray(rows)) refuse("The option rows must be a list.");
  const index = (rows as unknown[]).findIndex(
    (row) => typeof row !== "object" || row === null,
  );
  if (index !== -1)
    refuse(`The option rows must hold row objects; row ${index} does not.`);
}

function checkOptions<Row>(options: LocalQueryOptions<Row>): void {
  checkRows(options.rows);
  if (!isRecord(options.columns))
    refuse(
      "The option columns must be an object of column entries by column id.",
    );
  for (const id of Object.keys(options.columns))
    checkEntry(id, options.columns[id]);
  checkLocale(options.locale);
}

// Each item's id and value read once, so what is searched is what was checked: a list of objects (a hole is none),
// each with a text id and a value that is a function or absent, no id twice; other keys ignored (LOCAL-60). The table
// columns with a value, by id
function readTableColumns<Row>(list: unknown): Shown<Row> {
  const shown = new Map<string, Callback<Row>>();
  if (list === undefined) return shown;
  if (!Array.isArray(list))
    refuse("The option tableColumns must be a list of the table's columns.");
  const seen = new Map<string, number>();
  for (let index = 0; index < (list as unknown[]).length; index++) {
    const [id, value] = readItem((list as unknown[])[index], index);
    once(seen, id, index);
    if (value !== undefined) shown.set(id, value as Callback<Row>);
  }
  return shown;
}

// Notes the id's item, or refuses an id an earlier item gave
function once(seen: Map<string, number>, id: string, index: number): void {
  const first = seen.get(id);
  if (first !== undefined)
    refuse(
      `The option tableColumns names one column id in items ${first} and ${index}.`,
    );
  seen.set(id, index);
}

function readItem(item: unknown, index: number): [string, unknown] {
  const [id, value] = isRecord(item) ? [item.id, item.value] : [];
  if (typeof id !== "string" || (value !== undefined && !isFunction(value)))
    refuse(
      `The option tableColumns must hold objects with a text id and a value function or none; item ${index} does not.`,
    );
  return [id as string, value];
}

function checkLocale(locale: unknown): void {
  if (!isLocale(locale))
    refuse("The option locale must be a BCP 47 language tag.");
  // An unsupported locale would order by the host's own without a word (LOCAL-12)
  if (Intl.Collator.supportedLocalesOf(locale as string).length === 0)
    refuse(
      "The option locale names a language that this host's Intl.Collator does not support.",
    );
}

// Each field of the query, in the order a refusal names them: its default, its check and the words of a refusal
const QUERY_FIELDS: readonly (readonly [
  keyof DataTableQuery,
  unknown,
  (value: unknown) => boolean,
  string,
])[] = [
  [
    "offset",
    0,
    isCount,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a whole number of 0 or more",
  ],
  [
    "limit",
    undefined,
    (value) => isCount(value) && value !== 0,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a whole number of 1 or more",
  ],
  [
    "sort",
    [],
    isSortList,
    "a list of { id, direction } entries, direction 'asc' or 'desc', each column at most once",
  ],
  [
    "filters",
    {},
    isRecord,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "an object of filter states by column id",
  ],
  [
    "search",
    "",
    (value) => typeof value === "string",
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a text",
  ],
];

// A sort list: sort entries only, each column once. It reads each index, as the sort is read later, so a hole is no
// entry (every and map would skip it) and the first one that is not stops the check. Its twin is checks.ts's
// isSortList (LOCAL-07)
function isSortList(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++)
    if (!isSortEntry(value[index])) return false;
  return (
    new Set(value.map((entry: { id: string }) => entry.id)).size ===
    value.length
  );
}

// The query with its defaults, or a refusal naming its first field that is not of its shape
function readQuery(query: unknown): Required<DataTableQuery> {
  if (!isRecord(query)) refuseQuery("The query must be an object.");
  const read: Record<string, unknown> = {};
  for (const [field, fallback, check, words] of QUERY_FIELDS) {
    const value = (query as Readonly<Record<string, unknown>>)[field];
    read[field] = value === undefined ? fallback : value;
    if (!check(read[field]))
      refuseQuery(`The query's ${field} must be ${words}.`);
  }
  return read as unknown as Required<DataTableQuery>;
}

// A column id as a refusal names it (LOCAL-05, LOCAL-63): past 64 UTF-16 units by its length alone, else as JSON writes
// it (its short escapes `\n`, `\t` and the like included) with every other control, format and separator character as
// `\u` and four hex digits, an astral one as its two units, so
// a client's id cannot split a log line, reorder its text or hide in it. The connection's request.ts holds the same
// rule (CONN-58): this file imports nothing (LOCAL-07)
const UNSEEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const named = (id: string): string =>
  id.length > 64
    ? `an id of ${id.length} characters`
    : JSON.stringify(id).replace(UNSEEN, (char) =>
        Array.from(
          char.split(""),
          (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
        ).join(""),
      );

// A refusal when the sort or the filters name a column id that is not an own key of the map. The id is the
// client's text, named by `named` (LOCAL-05).
function checkIds(query: Required<DataTableQuery>, columns: object): void {
  const unmapped = (ids: readonly string[]) =>
    ids.find((id) => !Object.hasOwn(columns, id));
  const sorted = unmapped(query.sort.map((entry) => entry.id));
  if (sorted !== undefined)
    refuseQuery(
      `The column map has no entry for the sort's column id ${named(sorted)}.`,
    );
  const filtered = unmapped(Object.keys(query.filters));
  if (filtered !== undefined)
    refuseQuery(
      `The column map has no entry for the filter's column id ${named(filtered)}.`,
    );
}

// A sort key: the place of the value's kind in a mixed column (LOCAL-09), and what is compared within that kind
type Key = readonly [kind: number, value: unknown];
const [EMPTY, BOOLEAN, NUMBER, DATE, STRING] = [0, 1, 2, 3, 4];
const EMPTY_KEY: Key = [EMPTY, 0];
// A reader gives undefined for a kind it does not take; the sort refuses that value (LOCAL-10)
type Reader = (value: unknown) => Key | undefined;

// `includes` finds NaN too (SameValueZero)
const EMPTIES: readonly unknown[] = ["", null, undefined, NaN];
const isEmpty = (value: unknown): boolean =>
  EMPTIES.includes(value) ||
  (value instanceof Date && Number.isNaN(value.getTime()));
const numberKey = (value: number | bigint): Key =>
  Number.isNaN(value) ? EMPTY_KEY : [NUMBER, value];
const dateKey = (time: number): Key =>
  Number.isNaN(time) ? EMPTY_KEY : [DATE, time];

const KINDS: Readonly<Record<string, number>> = {
  boolean: BOOLEAN,
  number: NUMBER,
  bigint: NUMBER,
  string: STRING,
};
// Each value by its own kind (LOCAL-08)
const ownKey: Reader = (value) =>
  value instanceof Date
    ? [DATE, value.getTime()]
    : (typeof value) in KINDS
      ? [KINDS[typeof value], value]
      : undefined;

// ECMAScript's date time string format, a time allowed after each date form (a year, a year and month, a full date),
// a space allowed for the T and any digits in the fraction (LOCAL-16), with its fields captured: 1 year, 2 month,
// 3 day, 4 hour, 5 minute, 6 second, 7 fraction, 8 and 9 the offset
const ISO_DATE =
  /^([+-]\d{6}|\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))?)?$/;
// Each captured field's lowest and highest value, the day's aside: dayExists refuses every day outside its month.
// Date.parse gets the text with a T for the space (parseIsoDate). With the T, every engine refuses an hour, minute or
// offset out of range itself, and only WebKit reads a 60th second (MEASURED 2026-12-18 in Node 26.15 and Playwright
// 1.66's Chromium, Firefox and WebKit, each guard dropped in turn against LOCAL-16's tables). So the hour, minute and
// offset guards are equivalent there and stay for an engine that reads such a text
const ISO_RANGES: readonly (readonly [number, number, number])[] = [
  [2, 1, 12],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [4, 0, 24],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [5, 0, 59],
  // Stryker disable next-line ArrayDeclaration: V8 refuses it itself; the browser test of LOCAL-16 kills it in WebKit
  [6, 0, 59],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [8, 0, 23],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [9, 0, 59],
];
const inRanges = (fields: RegExpExecArray): boolean =>
  ISO_RANGES.every(
    ([at, lowest, highest]) =>
      fields[at] === undefined ||
      // `>= lowest` made true is equivalent in V8, which refuses month 00 itself; LOCAL-16's browser test kills it in
      // Firefox. Vitest kills the line's other ConditionalExpression mutants
      // Stryker disable next-line ConditionalExpression: see above
      (Number(fields[at]) >= lowest && Number(fields[at]) <= highest),
  );
function dayExists(fields: RegExpExecArray): boolean {
  if (fields[3] === undefined) return true;
  const date = new Date(0);
  date.setUTCFullYear(
    Number(fields[1]),
    Number(fields[2]) - 1,
    Number(fields[3]),
  );
  return date.getUTCDate() === Number(fields[3]);
}
// 24 is only the end of a day: 24:00, 24:00:00 or 24:00:00.000
const endsDay = (fields: RegExpExecArray): boolean =>
  // The check made true, or its "24" made empty, is equivalent in V8, which refuses every hour-24 text the check
  // refuses (24:30, 24:00:01, 24:00:00.0001 are NaN; MEASURED 2026-12-17). Whether Firefox or WebKit read any of them
  // since the space became a T (d76d6bfa) is not measured: the check stays for them. Made false, vitest kills it
  // Stryker disable next-line ConditionalExpression,StringLiteral: see above
  fields[4] !== "24" ||
  // Without `^` equivalent: the one point follows the first four digits, so a match starts at 0. Without `$`
  // equivalent in V8, which refuses a fraction past 24:00:00 itself (24:00:00.001 is NaN; MEASURED 2026-12-17)
  // Stryker disable next-line Regex: see above
  /^0000\.0+$/.test(`${fields[5]}${fields[6] ?? "00"}${fields[7] ?? ".0"}`);
// Engines differ on text outside the calendar or the clock (2024-02-30 is 1 March in V8 and Firefox, NaN in WebKit;
// MEASURED 2026-12-04), so it is empty here; within them, every engine reads the format alike
const isIsoDate = (fields: RegExpExecArray | null): boolean =>
  fields !== null &&
  fields[1] !== "-000000" &&
  inRanges(fields) &&
  dayExists(fields) &&
  endsDay(fields);
// The space the pattern allows for the T is outside ECMAScript's format, so Date.parse would read that text with the
// engine's own parser, which in V8 takes a year below 0100 as 1950 to 2049: it gets the T
const parseIsoDate = (text: string): number =>
  isIsoDate(ISO_DATE.exec(text)) ? Date.parse(text.replace(" ", "T")) : NaN;

// Decimal text of a finite number: a sign, digits, a point and an exponent; hexadecimal, Infinity, '1e999' and blank
// text are no number here
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const textNumber = (text: string): Key =>
  numberKey(
    DECIMAL.test(text.trim()) && Number.isFinite(Number(text))
      ? Number(text)
      : NaN,
  );
const READERS: Readonly<Record<string, Reader>> = {
  number: (value) =>
    typeof value === "string"
      ? textNumber(value)
      : KINDS[typeof value] === NUMBER
        ? numberKey(value as number | bigint)
        : undefined,
  date: (value) =>
    value instanceof Date
      ? dateKey(value.getTime())
      : typeof value === "string"
        ? dateKey(parseIsoDate(value))
        : undefined,
  // Text, numbers, bigints and booleans; an object's text says nothing of its order, a date's depends on the zone
  string: (value) =>
    (typeof value) in KINDS ? [STRING, String(value)] : undefined,
};

const order = (a: unknown, b: unknown): number =>
  // `a > b` made false (0, not 1) is equivalent in V8 and WebKit, whose sorts give the right order without it, as the
  // ranks compare in order; Firefox's does not, and LPAGE-02's browser rows (local.spec.ts) kill it there. Vitest
  // kills the line's other ConditionalExpression mutants
  // Stryker disable next-line ConditionalExpression: see above
  (a as number) < (b as number) ? -1 : (a as number) > (b as number) ? 1 : 0;

function compareKeys(a: Key, b: Key, collator: Intl.Collator): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return a[0] === STRING
    ? collator.compare(a[1] as string, b[1] as string)
    : order(a[1], b[1]);
}

// The row's property of the id, read through its prototype chain, so a getter of its class counts (a Svelte class's
// $state field is one); a name that every object inherits from Object.prototype is no column's value unless the row
// holds it itself
const property = (row: object, id: string): unknown =>
  Object.hasOwn(row, id) || !(id in Object.prototype)
    ? (row as Readonly<Record<string, unknown>>)[id]
    : undefined;

type Callback<Row> = (context: { readonly row: Row }) => unknown;
type Accessor<Row> = (row: Row, index: number) => unknown;

// The application's function called for one row; what it throws becomes the cause of an Error that names the column,
// the field and the row, never the thrown message, which may hold a row value (LOCAL-28, PRD-S4)
function callFor<Row>(
  id: string,
  field: string,
  read: Callback<Row>,
): Accessor<Row> {
  return (row, index) => {
    try {
      return read({ row });
    } catch (cause) {
      throw new Error(
        `The ${field} of the column id ${named(id)} threw at row ${index}.`,
        { cause },
      );
    }
  };
}

// The value a column reads by the first of the fields its entry gives, else the row's property of the id: sortValue
// or value for the order (LOCAL-18), value for the filters and the search (LOCAL-24)
function accessor<Row>(
  id: string,
  entry: LocalColumn<Row>,
  fields: readonly ("sortValue" | "value")[],
): Accessor<Row> {
  const field = fields.find((name) => entry[name] !== undefined);
  return field === undefined
    ? callFor(id, "value", ({ row }) => property(row as object, id))
    : callFor(id, field, entry[field] as Callback<Row>);
}

// One key per row, or a refusal naming the column, the kind and the first row holding it (LOCAL-10, PRD-S4)
function sortKeys<Row>(
  rows: readonly Row[],
  id: string,
  entry: LocalColumn<Row>,
): Key[] {
  const value = accessor(id, entry, ["sortValue", "value"]);
  const reader = entry.type === undefined ? ownKey : READERS[entry.type];
  return rows.map((row, index) => {
    const held = value(row, index);
    const key = isEmpty(held) ? EMPTY_KEY : reader(held);
    if (key === undefined)
      refuse(
        `The column id ${named(id)} cannot sort a value of kind ${typeof held} (row ${index})` +
          `${
            // Stryker disable next-line ConditionalExpression,EqualityOperator,StringLiteral: wording that no statement fixes
            entry.type === undefined ? "" : ` as type '${entry.type}'`
          }; give its entry a sortValue that returns a ` +
          // Stryker disable next-line StringLiteral: wording that no statement fixes
          "number, bigint, boolean, date or string.",
      );
    return key as Key;
  });
}

// Each row's rank in the column's ascending order; rows whose keys compare equal share a rank
function rankColumn(keys: readonly Key[], collator: Intl.Collator): Int32Array {
  const ascending = keys
    .map((_, index) => index)
    .sort((a, b) => compareKeys(keys[a], keys[b], collator));
  const rank = new Int32Array(keys.length);
  for (let place = 1; place < ascending.length; place++) {
    const [before, at] = [ascending[place - 1], ascending[place]];
    rank[at] =
      compareKeys(keys[before], keys[at], collator) === 0
        ? rank[before]
        : place;
  }
  return rank;
}

// The positions of the rows in the sort's order: each entry orders the ties of the ones before it; rows tied on
// every entry keep the given order, reversed when the lead entry is descending (LOCAL-13, LOCAL-14)
function sortedPositions(
  entries: readonly { readonly rank: Int32Array; readonly sign: number }[],
  count: number,
): Int32Array {
  const tie = entries[0].sign;
  const compare = (a: number, b: number): number => {
    for (const { rank, sign } of entries)
      // `/` for `*` is equivalent: the sign is 1 or -1 and the difference not 0
      // Stryker disable next-line ArithmeticOperator: see above
      if (rank[a] !== rank[b]) return sign * (rank[a] - rank[b]);
    // Stryker disable next-line ArithmeticOperator: `/` for `*` is equivalent, a and b are distinct positions
    return tie * (a - b);
  };
  return Int32Array.from({ length: count }, (_, index) => index).sort(compare);
}

// ---- The smart search. escapeRegex, diacritics and the word rules of parseSearch are adapted from DataTables 3.1.5
// (dataTables.mjs: reRegexCharacters and escapeRegex, _normalize, filterCreateSearch's smart branch, _filterString),
// MIT License, Copyright SpryMedia Limited and other contributors (full text in NOTICE). Adapted: each word is
// matched within one cell rather than over the cells joined (LOCAL-23); line breaks, U+2028 and U+2029 are spaces
// (DEP-18); the dotless i is i (DEP-21); combining marks are removed from decomposed text too; no HTML entities are
// decoded.

// DataTables' escape set: / . * + ? | ( ) [ ] { } \ $ ^ -; its twin is connection/request.ts's escaped (LOCAL-07)
const escapeRegex = (text: string): string =>
  text.replace(/[/.*+?|()[\]{}\\$^-]/g, "\\$&");

// Decomposed, without its combining marks (DataTables' _normalize, which keeps the marks of text already decomposed)
const diacritics = (text: string): string =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// The text as the search reads it, in a cell and in the search text alike (LOCAL-20 to LOCAL-22); İ loses its dot
// to diacritics
const fold = (text: string): string =>
  // Printable ASCII is its own folded text; returned as it is, a search of such rows takes about 40 % less time
  // (100,000 rows of 20 columns, Node 26, 2026-12-22; #1764)
  // Stryker disable next-line ConditionalExpression: made true, equivalent, only slower; false fails LOCAL-20
  /[^ -~]/.test(text)
    ? diacritics(text.replace(/\r\n|[\r\n\u2028\u2029]/g, " ")).replace(
        /\u0131/g,
        "i",
      )
    : text;

// Words that must occur, and words that must not, as case-insensitive patterns of escaped text
interface Words {
  readonly include: readonly RegExp[];
  readonly exclude: readonly RegExp[];
}
// Escaped text is always a valid pattern, so the host refuses one only as too large, when it builds or first compiles
// it: V8 and Firefox compile on the first match, apart for one-byte and two-byte text, hence the test of "Ā"; the
// one-byte compile failed at the length the two-byte one did in V8, Firefox and WebKit for each Latin-1 word measured
// (x, k, s, é, µ, ß, ÿ, a dot; 2026-12-06), so no test of one-byte text is needed. The host's message would repeat
// the whole text, so the refusal says what is wrong without it (LOCAL-46)
const pattern = (escaped: string): RegExp => {
  try {
    const compiled = new RegExp(escaped, "i");
    compiled.test("\u0100");
    return compiled;
  } catch {
    return refuseQuery(
      `A word of the search or a filter is too long to match (${escaped.length} characters once escaped).`,
    );
  }
};

// A word in straight or curly double quotes is a phrase; a quote that closes nothing stays
// Each without `^` is equivalent: a word is tried only when it starts with the quote, so a match starts at 0
const PHRASES: Readonly<Record<string, RegExp>> = {
  // Stryker disable next-line Regex: see above
  '"': /^"(.*)"$/,
  // Stryker disable next-line Regex: see above
  "\u201C": /^\u201C(.*)\u201D$/,
};
const unquote = (word: string): string =>
  (Object.hasOwn(PHRASES, word.charAt(0))
    ? PHRASES[word.charAt(0)].exec(word)?.[1]
    : undefined) ?? word;

// One part of the search text: a `!` word excludes only when longer than one character once escaped, and keeps its
// inner quotes; another word drops them; an empty word is none
function wordOf(part: string): {
  readonly exclude: boolean;
  readonly word: string;
} {
  const exclude = part.charAt(0) === "!";
  const word = unquote(exclude ? part.substring(1) : part);
  if (exclude) return { exclude, word: word.length > 1 ? word : "" };
  return { exclude, word: word.replace(/"/g, "") };
}

// DataTables' split of a search text into words and quoted phrases (filterCreateSearch)
const PARTS = /!?["\u201C][^"\u201D]+["\u201D]|[^ ]+/g;
// Its parts in time linear in the text's length (LOCAL-44): a phrase can close only up to the last closing quote, so
// from the first space after it the parts are the runs of non-spaces, which PARTS would try as phrases one by one
function parts(text: string): string[] {
  const last = Math.max(text.lastIndexOf('"'), text.lastIndexOf("\u201D"));
  const cut = text.indexOf(" ", last);
  // Stryker disable next-line EqualityOperator: `<= 0` is equivalent, a cut at 0 means no closing quote, so no phrase
  if (cut < 0) return text.match(PARTS) ?? [];
  return [
    ...(text.substring(0, cut).match(PARTS) ?? []),
    ...(text.substring(cut).match(/[^ ]+/g) ?? []),
  ];
}

// The words of a search text, split at spaces, a quoted phrase one word (LOCAL-20)
function parseSearch(text: string): Words {
  const words = parts(escapeRegex(fold(text)))
    .map(wordOf)
    .filter(({ word }) => word !== "");
  const of = (exclude: boolean) =>
    words
      .filter((word) => word.exclude === exclude)
      .map(({ word }) => pattern(word));
  return { include: of(false), exclude: of(true) };
}

const applies = (words: Words): boolean =>
  words.include.length + words.exclude.length > 0;

// Whether the cells hold every word and none excluded, each word within one cell (LOCAL-20, LOCAL-23)
const holds = (words: Words, cells: readonly string[]): boolean =>
  words.include.every((word) => cells.some((cell) => word.test(cell))) &&
  !words.exclude.some((word) => cells.some((cell) => word.test(cell)));

// ---- The search text of a column (LOCAL-24)
const TEXT_KINDS: readonly string[] = ["string", "number", "bigint", "boolean"];
// A value's text, or undefined for a kind that has none
const valueText = (value: unknown): string | undefined =>
  isEmpty(value)
    ? ""
    : value instanceof Date || TEXT_KINDS.includes(typeof value)
      ? String(value)
      : undefined;

// Each row's text from the entry's filterValue, which must return a text
function filterTexts<Row>(
  rows: readonly Row[],
  id: string,
  read: Callback<Row>,
  field = "filterValue",
): string[] {
  const call = callFor(id, field, read);
  return rows.map((row, index) => {
    const text = call(row, index);
    if (typeof text !== "string")
      refuse(
        `The ${field} of the column id ${named(id)} returned a value of kind ${typeof text} (row ${index}); ` +
          // Stryker disable next-line StringLiteral: wording that no statement fixes
          "it must return a text.",
      );
    return text as string;
  });
}

// Each row's search text of the column, not yet folded, or a refusal naming the column, the kind and the first row holding
// one with no text, and the remedy (PRD-S4)
function searchTexts<Row>(
  rows: readonly Row[],
  id: string,
  entry: LocalColumn<Row>,
  remedy: string,
  shown?: Callback<Row>,
): string[] {
  if (entry.filterValue !== undefined)
    return filterTexts(rows, id, entry.filterValue);
  if (shown !== undefined) return shownTexts(rows, id, shown);
  const value = accessor(id, entry, ["value"]);
  return rows.map((row, index) => {
    const held = value(row, index);
    const text = valueText(held);
    if (text === undefined)
      refuse(
        `The column id ${named(id)} cannot search a value of kind ${typeof held} (row ${index}); give its ` +
          `entry a filterValue that returns its text${remedy}.`,
      );
    return text as string;
  });
}

// Each row's text that a table column's value gives (LOCAL-58)
const shownTexts = <Row>(
  rows: readonly Row[],
  id: string,
  shown: Callback<Row>,
): string[] => filterTexts(rows, id, shown, TABLE_VALUE);
// The field a message names for a table column's value, apart from the map's own `value`
const TABLE_VALUE = "value of tableColumns";

// ---- The filters and the search: a test per row for each that applies (LOCAL-23)
type RowTest = (index: number) => boolean;

const FILTER_SHAPES: Readonly<
  Record<string, readonly [string, (value: unknown) => boolean]>
> = {
  text: ["text", (value) => typeof value === "string"],
  categorical: [
    "selected",
    (value) =>
      Array.isArray(value) &&
      Array.from(value).every((item) => typeof item === "string"),
  ],
};

const isFilterState = (state: unknown): boolean => {
  const shape =
    isRecord(state) &&
    typeof state.kind === "string" &&
    Object.hasOwn(FILTER_SHAPES, state.kind)
      ? FILTER_SHAPES[state.kind]
      : undefined;
  return shape !== undefined && shape[1]((state as never)[shape[0]]);
};

// A refusal of a filter state that is neither shape (LOCAL-27)
function checkFilters(filters: Readonly<Record<string, unknown>>): void {
  const id = Object.keys(filters).find((key) => !isFilterState(filters[key]));
  if (id !== undefined)
    refuseQuery(
      `The filter of the column id ${named(id)} must be { kind: 'text', text } with a text, or ` +
        // Stryker disable next-line StringLiteral: wording that no statement fixes
        "{ kind: 'categorical', selected } with a list of texts.",
    );
}

// A column filter's test, or none when it does not apply: a text without a word, an empty selection (LOCAL-26)
function filterTest<Row>(
  rows: readonly Row[],
  id: string,
  entry: LocalColumn<Row>,
  state: DataTableFilterState,
  shown: Shown<Row>,
): RowTest | undefined {
  if (state.kind === "text") {
    const words = parseSearch(state.text);
    if (!applies(words)) return undefined;
    // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
    const texts = searchTexts(rows, id, entry, "", shown.get(id));
    return (index) => holds(words, [fold(texts[index])]);
  }
  if (state.selected.length === 0) return undefined;
  const selected = state.selected.map((value) =>
    pattern(`^${escapeRegex(fold(value))}$`),
  );
  // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
  const texts = searchTexts(rows, id, entry, "");
  // One verdict per distinct text, so the selected values are tried once for each, not once for each row (#1764)
  const verdicts = new Map<string, boolean>();
  return (index) => {
    const text = texts[index];
    let verdict = verdicts.get(text);
    if (verdict === undefined) {
      const folded = fold(text);
      verdict = selected.some((value) => value.test(folded));
      verdicts.set(text, verdict);
    }
    return verdict;
  };
}

// The global search's test over the searchable columns, or none when its text holds no word
function searchTest<Row>(
  rows: readonly Row[],
  columns: LocalColumns<Row>,
  search: string,
  shown: Shown<Row>,
): RowTest | undefined {
  const words = parseSearch(search);
  if (!applies(words)) return undefined;
  const cells = Object.entries(columns)
    .filter(([, entry]) => entry.searchable !== false)
    .map(([id, entry]) =>
      searchTexts(rows, id, entry, ", or searchable: false", shown.get(id)),
    );
  // A table column the map does not name joins the search by its shown text only (LOCAL-59)
  for (const [id, value] of shown)
    if (!Object.hasOwn(columns, id)) cells.push(shownTexts(rows, id, value));
  return (index) =>
    holds(
      words,
      cells.map((texts) => fold(texts[index])),
    );
}

// The value of each table column that has one, by id (LOCAL-58)
type Shown<Row> = ReadonlyMap<string, Callback<Row>>;

function rowTests<Row>(
  rows: readonly Row[],
  columns: LocalColumns<Row>,
  read: Required<DataTableQuery>,
  shown: Shown<Row>,
): RowTest[] {
  const tests = Object.entries(read.filters).map(([id, state]) =>
    filterTest(rows, id, columns[id], state, shown),
  );
  tests.push(searchTest(rows, columns, read.search, shown));
  return tests.filter((test) => test !== undefined);
}

// ---- What a later query reuses (LOCAL-29 to LOCAL-32): the order of the last answered sort and the positions of the
// rows that passed its filters and search, in that order, each under a key of the query parts it was computed from

interface Kept {
  readonly sort: string;
  readonly order: Int32Array;
  readonly filters: string;
  readonly positions: Int32Array;
}
// No key is '': every key is a JSON list
// Stryker disable next-line ObjectLiteral: equivalent, the first query's keys match nothing kept either way
const NOTHING_KEPT: Kept = {
  // Stryker disable next-line StringLiteral: equivalent, no key is any other text either
  sort: "",
  order: new Int32Array(0),
  // Stryker disable next-line StringLiteral: equivalent, no key is any other text either
  filters: "",
  positions: new Int32Array(0),
};

const sortKey = (read: Required<DataTableQuery>): string =>
  JSON.stringify(read.sort.map(({ id, direction }) => [id, direction]));
const stateKey = (state: DataTableFilterState): unknown =>
  state.kind === "text" ? state.text : state.selected;
// The filters in any key order, and the search, alike when their keys are equal
const filterKey = (read: Required<DataTableQuery>): string =>
  JSON.stringify([
    read.search,
    Object.keys(read.filters)
      .sort()
      .map((id) => [id, read.filters[id].kind, stateKey(read.filters[id])]),
  ]);

// The positions of the order that pass every test; the order itself when none applies
const passing = (order: Int32Array, tests: readonly RowTest[]): Int32Array =>
  tests.length === 0
    ? order
    : order.filter((index) => tests.every((test) => test(index)));

// The given positions in the given order. A plain loop, not order.filter: with order.filter, under load, the mask
// (one byte per row) was at times still alive after a full collection, likely through the filter's closure; with the
// loop it never was (#737)
function inOrder(order: Int32Array, positions: Int32Array): Int32Array {
  const passed = new Uint8Array(order.length);
  for (const index of positions) passed[index] = 1;
  const ordered = new Int32Array(positions.length);
  let next = 0;
  for (const index of order) if (passed[index] === 1) ordered[next++] = index;
  return ordered;
}

// The kept positions in the given order, without testing a row again (LOCAL-31)
function within(order: Int32Array, kept: Kept): Int32Array {
  // Stryker disable next-line ConditionalExpression: made false, equivalent: the kept positions are in that order
  if (order === kept.order) return kept.positions;
  if (kept.positions.length === order.length) return order;
  return inOrder(order, kept.positions);
}

/**
 * Creates the query function of the local data source over the given rows (PRD-B21). It answers a query with one page,
 * the count of rows that pass its filters and search, and the count of all rows. A bad option or query, or a sort or
 * filter on a column id the map lacks, throws an `Error` that names it (a {@link QueryRefusal} when the query is at
 * fault): an id of more than 64 characters by its length alone, any other with its control, format and separator
 * characters escaped (`\u2028`). The message is plain text, to escape as any text where a page shows it.
 *
 * Its time grows with the rows times the words of the search and the filters and the selected values; reading a text
 * into words, or a text as a number, takes time linear in the text's length. A server that reads the query from a
 * request caps `limit`, the length of the search and filter texts and the number of selected values first, as it
 * would for a database (the table's field holds at most 255 characters). A sort that names a column twice throws, and
 * so does a word or selected value too long to match (about 32,000 characters in V8, the engine of Node and Chrome),
 * with a message that holds none of its text.
 *
 * Between queries the function keeps integers only (4 bytes per row each): the ranks of each column sorted so far,
 * the order of the last sort and the positions of the rows that passed the last filters and search. A column's
 * values for the order (`sortValue` or `value`) are read once; a page change reads no row's value; a change of the
 * filters or the search reads the search texts again (`filterValue` or `value`), built per query and kept nowhere.
 */
export function createLocalQuery<Row>(
  options: LocalQueryOptions<Row>,
): (query: DataTableQuery) => LocalPage<Row> {
  checkOptions(options);
  const { rows } = options;
  // The map read once: a later change to it or its entries changes nothing here. Each field is read as checkEntry
  // read it, so an entry's inherited field counts
  const columns: Record<string, LocalColumn<Row>> = Object.fromEntries(
    Object.entries(options.columns).map(([id, entry]) => [
      id,
      {
        value: entry.value,
        type: entry.type,
        sortValue: entry.sortValue,
        filterValue: entry.filterValue,
        searchable: entry.searchable,
      },
    ]),
  );
  // The table columns' values read once, as the map is: a later change to the list or its items changes nothing
  const shown = readTableColumns<Row>(options.tableColumns);
  const collator = new Intl.Collator(options.locale, {
    numeric: true,
    sensitivity: "accent",
  });
  // Each sorted column's ranks, read once a query has read all its rows (LOCAL-29)
  const ranks = new Map<string, Int32Array>();
  const rankOf = (id: string): Int32Array => {
    let rank = ranks.get(id);
    if (rank === undefined) {
      rank = rankColumn(sortKeys(rows, id, columns[id]), collator);
      ranks.set(id, rank);
    }
    return rank;
  };
  // The positions of the rows in the sort's order, or in the given order with no sort
  const ordered = (read: Required<DataTableQuery>): Int32Array =>
    read.sort.length === 0
      ? Int32Array.from(rows, (_, index) => index)
      : sortedPositions(
          read.sort.map(({ id, direction }) => ({
            rank: rankOf(id),
            sign: direction === "asc" ? 1 : -1,
          })),
          rows.length,
        );
  let kept = NOTHING_KEPT;
  // What the query needs, from what the last answered query left: a new order only for a new sort, the rows tested
  // only for new filters or search (LOCAL-30 to LOCAL-32)
  const next = (read: Required<DataTableQuery>): Kept => {
    const [sort, filters] = [sortKey(read), filterKey(read)];
    // Made false, equivalent: the ranks are kept per column, so sorting again reads no value (LOCAL-30) and gives the
    // same order; only its time differs
    // Stryker disable next-line ConditionalExpression: see above
    const order = sort === kept.sort ? kept.order : ordered(read);
    const positions =
      filters === kept.filters
        ? within(order, kept)
        : passing(order, rowTests(rows, columns, read, shown));
    return { sort, order, filters, positions };
  };
  return (query) => {
    const read = readQuery(query);
    checkIds(read, columns);
    checkFilters(read.filters);
    // Kept once the query is answered, so the query after a refused one is compared with the last answered one
    kept = next(read);
    const page = kept.positions.subarray(read.offset, read.offset + read.limit);
    return {
      rows: Array.from(page, (position) => rows[position]),
      total: kept.positions.length,
      unfilteredTotal: rows.length,
    };
  };
}
