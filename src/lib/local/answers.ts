// The work of `createLocalQuery`, which a table's source shares (`source.svelte.ts`)
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import { checkOptions, readTableColumns } from "./options.ts";
import { checkFilters, checkIds, readQuery } from "./read-query.ts";
import { rowTests, type RowTest } from "./row-tests.ts";
import { rankColumn, sortedPositions, sortKeys } from "./sort.ts";
import { watch, type Look } from "./watch.ts";
import type { LocalColumn, LocalPage, LocalQueryOptions } from "./query.ts";

// ---- What a later query reuses (LOCAL-29 to LOCAL-32): the order of the last answered sort and the positions of the
// rows that passed its filters and search, in that order, each under a key of the query parts it was computed from

interface Kept {
  readonly sort: string;
  readonly order: Int32Array;
  readonly filters: string;
  readonly positions: Int32Array;
  // The positions of the rows that the filters and the search could not read
  readonly unread: ReadonlySet<number>;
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
  unread: new Set(),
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

// The positions of the order that pass every test; the order itself when none applies. A row that a test could not read
// stays, and goes into `unread`, unless another test is sure of its no
const passing = (
  order: Int32Array,
  tests: readonly RowTest[],
  unread: Set<number>,
): Int32Array =>
  tests.length === 0
    ? order
    : order.filter((index) =>
        tests.every((test) => {
          const passes = test(index);
          if (passes === undefined) unread.add(index);
          return passes !== false;
        }),
      );

// The rows that could not be read before the others, each part in its order: whoever asked sees them on the first page
const unreadFirst = (
  positions: Int32Array,
  isUnread: (index: number) => boolean,
): Int32Array =>
  Int32Array.from([
    ...positions.filter(isUnread),
    ...positions.filter((index) => !isUnread(index)),
  ]);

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

// An answer with those of its rows that a filter, the search or the sort could not read
export interface Answered<Row> extends LocalPage<Row> {
  readonly unread: ReadonlySet<Row>;
}

// `createLocalQuery`'s function, for the source of a table, which shows a row that could not be read and says so: with
// `onunread` such a row stays in the answer, first. It hears once of each function and column that failed
export function answerer<Row>(
  options: LocalQueryOptions<Row>,
  onunread?: (failure: Error) => void,
): (query: DataTableQuery) => Answered<Row> {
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
  // A search reads its texts anew, so its failure comes again with the next one
  const told = new Set<string>();
  const unread =
    onunread &&
    ((failure: Error): void => {
      if (told.has(failure.message)) return;
      told.add(failure.message);
      onunread(failure);
    });
  // Each sorted column's ranks, read once a query has read all its rows (LOCAL-29), and the positions it could not read
  const ranks = new Map<string, Int32Array>();
  const unsorted = new Map<string, ReadonlySet<number>>();
  const rankOf = (id: string): Int32Array => {
    let rank = ranks.get(id);
    if (rank === undefined) {
      const keys = sortKeys({ rows, look, unread }, id, columns[id]);
      rank = rankColumn(keys, collator, (weight) => look(() => id, weight));
      ranks.set(id, rank);
      unsorted.set(
        id,
        new Set(keys.flatMap((key, index) => (key ? [] : [index]))),
      );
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
    if (filters === kept.filters)
      return { ...kept, sort, order, positions: within(order, kept) };
    const missed = new Set<number>();
    const tests = rowTests({ rows, look, unread }, columns, read, shown);
    const positions = passing(order, tests, missed);
    return { sort, order, filters, positions, unread: missed };
  };
  return (query) => {
    look = watch(rows.length, maxTime);
    const read = readQuery(query);
    checkIds(read, columns);
    checkFilters(read.filters);
    // Kept once the query is answered, so the query after a refused one is compared with the last answered one
    kept = next(read);
    const missed = [
      kept.unread,
      ...read.sort.map(({ id }) => unsorted.get(id)),
    ].filter((set) => set?.size);
    const isUnread = (index: number): boolean =>
      missed.some((set) => set?.has(index));
    const all = missed.length
      ? unreadFirst(kept.positions, isUnread)
      : kept.positions;
    const page = Array.from(
      all.subarray(read.offset, read.offset + read.limit),
    );
    return {
      rows: page.map((position) => rows[position]),
      total: all.length,
      unfilteredTotal: rows.length,
      unread: new Set(page.filter(isUnread).map((position) => rows[position])),
    };
  };
}
