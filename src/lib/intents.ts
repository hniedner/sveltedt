// The query rules shared by the helpers that hold a query for `DataTable` and `Pagination`: what each change the table
// or the pager asks for does to the query, and the whole next value a table callback emits. Pure: the caller holds
// the query and decides when to apply the result.
import { rowKey } from "./checks.js";
import type {
  DataTableFilterState,
  DataTableQuery,
  DataTableSortEntry,
} from "./types.ts";

/** The query a helper holds: every field of `DataTableQuery`, its defaults applied. */
export type HeldQuery = Required<DataTableQuery>;

/** `query` with each default applied, field by field: a field given as `undefined` takes its default too. */
export const hold = (query: DataTableQuery): HeldQuery => ({
  sort: query.sort ?? [],
  filters: query.filters ?? {},
  search: query.search ?? "",
  offset: query.offset ?? 0,
  limit: query.limit,
});

// The query as one text: its sort entries by id and direction, its filters by id in sorted order, each by its kind and
// its text or its selected values in their order (another order is another request, CONN-10), then the search, the
// offset and the limit
const queryKey = (query: HeldQuery): string =>
  JSON.stringify([
    query.sort.map(({ id, direction }) => [id, direction]),
    Object.keys(query.filters)
      .sort()
      .map((id) => {
        const state = query.filters[id];
        return [
          id,
          state.kind,
          state.kind === "text" ? state.text : state.selected,
        ];
      }),
    query.search,
    query.offset,
    query.limit,
  ]);

/**
 * Whether two held queries are the same in value: the same request, the same page (CONN-49). A query whose fields break
 * its type, which a helper holds after refusing it as its initial one (CONN-54), is the same as no other.
 */
export function sameQuery(a: HeldQuery, b: HeldQuery): boolean {
  try {
    return queryKey(a) === queryKey(b);
  } catch {
    return false;
  }
}

/** One change of the query, as the table's and the pager's callbacks ask for it. */
export type QueryIntent =
  | { readonly kind: "sort"; readonly sort: readonly DataTableSortEntry[] }
  | {
      readonly kind: "filters";
      readonly filters: Readonly<Record<string, DataTableFilterState>>;
    }
  | { readonly kind: "search"; readonly search: string }
  // The sort a reset restores is the helper's initial one, which the intent carries
  | { readonly kind: "reset"; readonly sort: readonly DataTableSortEntry[] }
  | { readonly kind: "page"; readonly offset: number }
  | { readonly kind: "size"; readonly limit: number };

type Rules = {
  readonly [K in QueryIntent["kind"]]: (
    query: HeldQuery,
    intent: Extract<QueryIntent, { kind: K }>,
  ) => HeldQuery;
};

// A new order, filter or search starts at the first page; a new size keeps the page that holds the first row shown;
// a reset restores the initial order, clears the filters and the search and keeps the size
const RULES: Rules = {
  sort: (query, { sort }) => ({ ...query, sort, offset: 0 }),
  filters: (query, { filters }) => ({ ...query, filters, offset: 0 }),
  search: (query, { search }) => ({ ...query, search, offset: 0 }),
  reset: (query, { sort }) => ({
    ...query,
    sort,
    filters: {},
    search: "",
    offset: 0,
  }),
  page: (query, { offset }) => ({ ...query, offset }),
  size: (query, { limit }) => ({
    ...query,
    offset: query.offset - (query.offset % limit),
    limit,
  }),
};

/**
 * `filters` with the column's entry set to `state`, or without that entry for null; a new object, `filters` left as
 * it is. A computed key and an entries copy keep an id such as `__proto__` an own key (FILT-31).
 */
export const nextFilters = (
  filters: Readonly<Record<string, DataTableFilterState>>,
  id: string,
  state: DataTableFilterState | null,
): Record<string, DataTableFilterState> =>
  state === null
    ? Object.fromEntries(Object.entries(filters).filter(([key]) => key !== id))
    : { ...filters, [id]: state };

/**
 * The next `expanded` list after a press on the details button of the row `rowId`: a new list, `expanded` left as it
 * is. While the row is open, every entry that is the same row id is left out; otherwise its id is added at the end,
 * as given (CHILD-03).
 */
export const nextExpanded = (
  expanded: readonly (string | number)[],
  rowId: string | number,
): (string | number)[] => {
  const kept = expanded.filter((entry) => rowKey(entry) !== rowKey(rowId));
  return kept.length < expanded.length ? kept : [...expanded, rowId];
};

/**
 * The query after `intent`; `query` is left as it is. A table of rules, not a switch: library code keeps its
 * complexity at 5 or less. TypeScript cannot pair a rule with its intent through the key, hence the one cast; the
 * `Rules` type makes each rule take its own kind and requires a rule for every kind.
 */
export const nextQuery = (query: HeldQuery, intent: QueryIntent): HeldQuery =>
  (RULES[intent.kind] as (q: HeldQuery, i: QueryIntent) => HeldQuery)(
    query,
    intent,
  );
