// The local data source's query function (PRD-B21): rows the application holds in, one page out. Pure
// and free of module state, so a server shares nothing between requests. The files it imports name each other with
// `.ts` and import no Svelte, so a plain Node process loads them from source (LOCAL-07); the build writes `.js`.
/**
 * `@coding_doc/sveltedt/query`: the local data source's query function, which sorts, filters, searches and pages rows
 * the application holds, with no Svelte: the same function runs in the browser, on a Node server and in tests. Its
 * reactive wrapper for `DataTable` and `Pagination` is `@coding_doc/sveltedt/local`.
 *
 * @module query
 */
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import { checkOptions, readTableColumns } from "./options.ts";
import { checkFilters, checkIds, readQuery } from "./read-query.ts";
import { rowTests, type RowTest } from "./row-tests.ts";
import { rankColumn, sortedPositions, sortKeys } from "./sort.ts";
import { watch, type Look } from "./watch.ts";

export { isQueryRefusal, type QueryRefusal } from "./refusals.ts";

/** How the local data source reads one column, by the column's id in the column map. Every field is optional. */
export interface LocalColumn<Row> {
  /**
   * The value to sort, filter and search by; default the row's property of the column's id (a getter of the row's
   * class included, a name every object inherits excluded). Unlike the table
   * column's `value`, which gives the text a cell shows, this is the value itself. Without a `type`, a sort reads a
   * number, bigint, boolean, `Date` or string by its own kind; `''`, null, undefined, NaN and an invalid date are
   * empty and sort first; a list or an object, as JSON can hold one, is sorted by the text its cell shows; a function
   * or a symbol makes a sort by the column throw.
   */
  readonly value?: ((context: { readonly row: Row }) => unknown) | undefined;
  /**
   * How a sort reads the value; default each value's own kind. `'number'` reads decimal text as a number (other text
   * is empty), `'date'` reads ISO 8601 text with its hyphens and colons (`2024-01-05T10:00Z`), and a date alone without
   * hyphens too (`20240105`), and a number as the time in milliseconds, `'string'` compares the text a cell shows. Other
   * text in a column of dates is empty, as are a time without colons and a date outside the calendar. A date alone is
   * read as UTC and a date with a time but no zone as local time, so give a zone when a list mixes them. Under `'number'`
   * and `'date'` a boolean, a list and an object are empty. Under `'number'` and `'string'` a `Date` makes the sort
   * throw: give its time or its `toISOString()` as `sortValue`.
   */
  readonly type?: "string" | "number" | "date" | undefined;
  /** The value to sort by, in place of `value`; filters and the search still read `value`. Read as `value` is. */
  readonly sortValue?:
    ((context: { readonly row: Row }) => unknown) | undefined;
  /**
   * The text that the column's filters and the global search match, in place of the value's text; `''` for a row
   * with no value, which the categorical filter's option for no value keeps; null or undefined, as for a field that
   * a server's JSON holds as null or leaves out, counts as `''`. Without it, a string is its own text; a
   * number, bigint or boolean is `String(value)`; a `Date` is `String(date)`, which depends on the host's time zone,
   * so a server and a browser in different zones can match different rows; `''`, null, undefined, NaN and an invalid
   * date are empty; a list or an object is read as its cell shows it; a function or a symbol makes a filter or search
   * that reads the column throw. A number the cell
   * shows formatted is searched by its own text: a cell showing "1,234.50" for 1234.5 is found by "1234.5", not by
   * "1,234.50", unless `filterValue` returns the shown text. Likewise a boolean shown as an icon or "Yes"/"No" is found
   * by "true" and "false" unless it gets a `filterValue` or `searchable: false`.
   */
  readonly filterValue?:
    ((context: { readonly row: Row }) => string | null | undefined) | undefined;
  /** Whether the global search reads this column; default true. The column's own filter reads it either way. */
  readonly searchable?: boolean | undefined;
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
  readonly value?: ((context: { readonly row: Row }) => string) | undefined;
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
  readonly tableColumns?: readonly LocalTableColumn<Row>[] | undefined;
  /**
   * How long one query may take, in milliseconds; past it the query throws an `Error` that names the column at work then,
   * and gives no page. Default: where there is no `window`, on a server or in a web
   * worker, 10,000 and 0.1 for each row, else, in a browser, no limit.
   * `Infinity` is none. A query runs without a pause, so while it runs a server answers nobody else: the limit ends what
   * texts stored to be slow would hold for minutes. It is looked at between two steps, so a query can end a little late, or
   * give its page after all where only the last step passed the limit.
   * Nothing is kept of a column whose sort was stopped, so the next query sorts it anew. The error is no `QueryRefusal`: the rows are at fault, or
   * a busy machine, not the query.
   */
  readonly maxTime?: number | undefined;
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
 * Creates the query function of the local data source over the given rows. It answers a query with one page,
 * the count of rows that pass its filters and search, and the count of all rows. A bad option or query, or a sort or
 * filter on a column id the map lacks, throws an `Error` that names it (a {@link QueryRefusal} when the query is at
 * fault): an id of more than 64 characters by its length alone, any other with its control, format and separator
 * characters escaped (`\u2028`). The message is plain text, to escape as any text where a page shows it.
 *
 * The query is the reader's request, never a permission: an empty selection filters nothing. On a server, pass only the
 * rows this reader may see.
 *
 * Its time grows with the rows times the words of the search and the filters that they hold, and with a sort of all
 * rows for each column sorted by; reading a text into words, or a text as a number, takes time linear in the text's
 * length. A server that reads the query from a request first caps, as it would for a database, the size of the request,
 * `limit`, the number of columns sorted by and of columns filtered, the length of the search and filter texts (the
 * table's fields hold at most 255 characters by default), the number and the length of the selected values, and the
 * words of all texts together; the guide on rows you already have has the function to copy, which counts words as the
 * search does. A sort that names a column twice throws, and so does a search or a text filter of more than 255 words,
 * and a word or selected value too long to match (about 32,000 characters in V8, the engine of Node and Chrome), with a
 * message that holds none of its text.
 *
 * Between queries the function keeps only integers of the rows (4 bytes per row each): the ranks of each column sorted so
 * far, the order of the last sort and the positions of the rows that passed the last filters and search. A column's
 * values for the order (`sortValue` or `value`) are read once; a page change reads no row's value; a change of the
 * filters or the search reads the search texts again (`filterValue` or `value`), built per query and kept nowhere.
 */
export function createLocalQuery<Row>(
  options: LocalQueryOptions<Row>,
): (query: DataTableQuery) => LocalPage<Row> {
  checkOptions(options);
  const { rows } = options;
  // A copy of the map just checked: a later change to it or its entries changes nothing here. Each field is read as
  // checkEntry read it, so an entry's inherited field counts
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
  const { maxTime } = options;
  // The query at work looks at its time by it
  let look: Look;
  // Each sorted column's ranks, read once a query has read all its rows (LOCAL-29)
  const ranks = new Map<string, Int32Array>();
  const rankOf = (id: string): Int32Array => {
    let rank = ranks.get(id);
    if (rank === undefined) {
      rank = rankColumn(
        sortKeys(rows, id, columns[id], look),
        collator,
        (weight) => look(() => id, weight),
      );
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
        : passing(order, rowTests({ rows, look }, columns, read, shown));
    return { sort, order, filters, positions };
  };
  return (query) => {
    look = watch(rows.length, maxTime);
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
