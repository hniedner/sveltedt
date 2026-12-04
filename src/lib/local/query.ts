// The local data source's query function (PRD-B21, spec/local.md): rows the application holds in, one page out. Pure
// and free of module state, so a server shares nothing between requests. One file whose relative imports are
// type-only, so a plain Node process loads it from source (LOCAL-06).
import type { DataTableFilterState, DataTableSortEntry } from "../types.ts";

/**
 * How the local data source reads one column, by the column's id in the column map. Every field is optional.
 *
 * - `value({ row })`: the value to sort, filter and search by; default the row's own property of the column's id.
 * - `type`: how the value is read for sorting; default each value's own type.
 * - `sortValue({ row })`: the value to sort by, in place of `value`.
 * - `filterValue({ row })`: the text that filters and the search match, in place of the value's text.
 * - `searchable`: whether the global search reads the column; default true.
 */
export interface LocalColumn<Row> {
  /** The value to sort, filter and search by; default the row's own property of the column's id. */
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
  /** The column map: the entry of each column id the query may sort, filter or search by. */
  readonly columns: Readonly<Record<string, LocalColumn<Row>>>;
  /** The BCP 47 language tag whose collation orders text. */
  readonly locale: string;
}

/** The query: the shape of the connection helper's query, which the table's and the pager's props hold. */
export interface LocalQuery {
  /** The order, the lead first; default none. */
  readonly sort?: readonly DataTableSortEntry[];
  /** The applied filter of each column, by column id; default none. */
  readonly filters?: Readonly<Record<string, DataTableFilterState>>;
  /** The global search text; default `""`. */
  readonly search?: string;
  /** Where the page starts, a row index; default 0. */
  readonly offset?: number;
  /** The page size, 1 or more. */
  readonly limit: number;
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
const isFunction = (value: unknown): boolean => typeof value === "function";
const isSortEntry = (entry: unknown): boolean =>
  isRecord(entry) &&
  typeof entry.id === "string" &&
  (entry.direction === "asc" || entry.direction === "desc");

const refuse = (message: string): never => {
  throw new Error(message);
};

// Each field of a column entry: its check and the words of a refusal
const COLUMN_FIELDS: Readonly<
  Record<string, readonly [(value: unknown) => boolean, string]>
> = {
  value: [isFunction, "a function"],
  type: [
    (value) => value === "string" || value === "number" || value === "date",
    "'string', 'number' or 'date'",
  ],
  sortValue: [isFunction, "a function"],
  filterValue: [isFunction, "a function"],
  searchable: [(value) => typeof value === "boolean", "a boolean"],
};

function checkEntry(id: string, entry: unknown): void {
  if (!isRecord(entry))
    refuse(
      `The column map entry of the column id ${JSON.stringify(id)} must be an object.`,
    );
  const record = entry as Readonly<Record<string, unknown>>;
  for (const [field, [check, words]] of Object.entries(COLUMN_FIELDS)) {
    if (record[field] !== undefined && !check(record[field]))
      refuse(
        `The ${field} of the column map entry of the column id ${JSON.stringify(id)} must be ${words}.`,
      );
  }
}

function checkOptions<Row>(options: LocalQueryOptions<Row>): void {
  if (!Array.isArray(options.rows)) refuse("The option rows must be a list.");
  if (!isRecord(options.columns))
    refuse(
      "The option columns must be an object of column entries by column id.",
    );
  for (const [id, entry] of Object.entries(options.columns))
    checkEntry(id, entry);
}

// Each field of the query, in the order a refusal names them: its default, its check and the words of a refusal
const QUERY_FIELDS: readonly (readonly [
  keyof LocalQuery,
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
function readQuery(query: unknown): Required<LocalQuery> {
  if (!isRecord(query)) refuse("The query must be an object.");
  const read: Record<string, unknown> = {};
  for (const [field, fallback, check, words] of QUERY_FIELDS) {
    const value = (query as Readonly<Record<string, unknown>>)[field];
    read[field] = value === undefined ? fallback : value;
    if (!check(read[field])) refuse(`The query's ${field} must be ${words}.`);
  }
  return read as unknown as Required<LocalQuery>;
}

// A refusal when the sort or the filters name a column id that is not an own key of the map
function checkIds(query: Required<LocalQuery>, columns: object): void {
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
 * sort or filter on a column id the map lacks, throws an `Error` that names it and holds no row value.
 */
export function createQuery<Row>(
  options: LocalQueryOptions<Row>,
): (query: LocalQuery) => LocalPage<Row> {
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
