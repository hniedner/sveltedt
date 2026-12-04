// The local data source's query function (PRD-B21, spec/local.md): rows the application holds in, one page out. Pure
// and free of module state, so a server shares nothing between requests. One file whose relative imports are
// type-only, so a plain Node process loads it from source (LOCAL-07).
import type { DataTableQuery } from "../types.ts";

/** How the local data source reads one column, by the column's id in the column map. Every field is optional. */
export interface LocalColumn<Row> {
  /**
   * The value to sort, filter and search by; default the row's own property of the column's id. Unlike the table
   * column's `value`, which gives the text a cell shows, this is the value itself.
   */
  readonly value?: (context: { readonly row: Row }) => unknown;
  /** How the value is read for sorting; default each value's own type. */
  readonly type?: "string" | "number" | "date";
  /** The value to sort by, in place of `value`. */
  readonly sortValue?: (context: { readonly row: Row }) => unknown;
  /** The text that the column's filter and the global search match, in place of the value's text. */
  readonly filterValue?: (context: { readonly row: Row }) => string;
  /** Whether the global search reads this column; default true. */
  readonly searchable?: boolean;
}

/**
 * The options of `createQuery`, read once: for other rows, another map or another locale, create a new query
 * function. The rows are kept as given and must not be changed while the function is in use.
 */
export interface LocalQueryOptions<Row> {
  /** The rows, in their given order. */
  readonly rows: readonly Row[];
  /** The column map: an entry for each column id that a query sorts or filters by, or the search reads. */
  readonly columns: Readonly<Record<string, LocalColumn<Row>>>;
  /** The BCP 47 language tag whose collation orders text. */
  readonly locale: string;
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

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): boolean =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const isSortEntry = (entry: unknown): boolean =>
  isRecord(entry) &&
  typeof entry.id === "string" &&
  (entry.direction === "asc" || entry.direction === "desc");

// A well-formed BCP 47 tag: Intl reads it, where a malformed one makes it throw (for a string, only a RangeError, by
// ECMA-402); whether a collator supports it is the order's (spec/local.md part 2)
function isLocale(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    Intl.getCanonicalLocales(value);
    return true;
  } catch {
    return false;
  }
}

const refuse = (message: string): never => {
  throw new Error(message);
};

function checkOptions<Row>(options: LocalQueryOptions<Row>): void {
  if (!Array.isArray(options.rows)) refuse("The option rows must be a list.");
  if (!isRecord(options.columns))
    refuse(
      "The option columns must be an object of column entries by column id.",
    );
  const id = Object.keys(options.columns).find(
    (key) => !isRecord(options.columns[key]),
  );
  if (id !== undefined)
    refuse(
      `The column map entry of the column id ${JSON.stringify(id)} must be an object.`,
    );
  if (!isLocale(options.locale))
    refuse("The option locale must be a BCP 47 language tag.");
}

// Each field of the query, in the order a refusal names them: its default, its check and the words of a refusal
const QUERY_FIELDS: readonly (readonly [
  keyof DataTableQuery,
  unknown,
  (value: unknown) => boolean,
  string,
])[] = [
  ["offset", 0, isCount, "a whole number of 0 or more"],
  [
    "limit",
    undefined,
    (value) => isCount(value) && value !== 0,
    "a whole number of 1 or more",
  ],
  [
    "sort",
    [],
    (value) => Array.isArray(value) && value.every(isSortEntry),
    "a list of { id, direction } entries, direction 'asc' or 'desc'",
  ],
  ["filters", {}, isRecord, "an object of filter states by column id"],
  ["search", "", (value) => typeof value === "string", "a text"],
];

// The query with its defaults, or a refusal naming its first field that is not of its shape
function readQuery(query: unknown): Required<DataTableQuery> {
  if (!isRecord(query)) refuse("The query must be an object.");
  const read: Record<string, unknown> = {};
  for (const [field, fallback, check, words] of QUERY_FIELDS) {
    const value = (query as Readonly<Record<string, unknown>>)[field];
    read[field] = value === undefined ? fallback : value;
    if (!check(read[field])) refuse(`The query's ${field} must be ${words}.`);
  }
  return read as unknown as Required<DataTableQuery>;
}

// A refusal when the sort or the filters name a column id that is not an own key of the map
function checkIds(query: Required<DataTableQuery>, columns: object): void {
  const unmapped = (ids: readonly string[]) =>
    ids.find((id) => !Object.hasOwn(columns, id));
  const sorted = unmapped(query.sort.map((entry) => entry.id));
  if (sorted !== undefined)
    refuse(
      `The column map has no entry for the sort's column id ${JSON.stringify(sorted)}.`,
    );
  const filtered = unmapped(Object.keys(query.filters));
  if (filtered !== undefined)
    refuse(
      `The column map has no entry for the filter's column id ${JSON.stringify(filtered)}.`,
    );
}

/**
 * Creates the query function of the local data source over the given rows (PRD-B21). It answers a query with one
 * page, the count of rows that pass its filters and search, and the count of all rows. A bad option or query, or a
 * sort or filter on a column id the map lacks, throws an `Error` that names it.
 *
 * The function answers any page size: a server that reads the query from a request caps `limit` first, as it would
 * for a database.
 */
export function createQuery<Row>(
  options: LocalQueryOptions<Row>,
): (query: DataTableQuery) => LocalPage<Row> {
  checkOptions(options);
  const { rows, columns } = options;
  return (query) => {
    const read = readQuery(query);
    checkIds(read, columns);
    return {
      rows: rows.slice(read.offset, read.offset + read.limit),
      total: rows.length,
      unfilteredTotal: rows.length,
    };
  };
}
