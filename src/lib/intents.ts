// The query rules shared by the helpers that hold a query for `DataTable` and `Pagination`: what each change the table
// or the pager asks for does to the query. Pure: the caller holds the query and decides when to apply the result.
import type { DataTableFilterState, DataTableSortEntry } from "./types.ts";

/** The query a helper holds: the order, the filters by column id, the search text, the page's offset and size. */
export interface HeldQuery {
  readonly sort: readonly DataTableSortEntry[];
  readonly filters: Readonly<Record<string, DataTableFilterState>>;
  readonly search: string;
  readonly offset: number;
  readonly limit: number;
}

/** One change of the query, as the table's and the pager's callbacks ask for it. */
export type QueryIntent =
  | { readonly kind: "sort"; readonly sort: readonly DataTableSortEntry[] }
  | {
      readonly kind: "filter";
      readonly id: string;
      readonly state: DataTableFilterState;
    }
  | { readonly kind: "clearfilter"; readonly id: string }
  | { readonly kind: "clearfilters" }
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
  filter: (query, { id, state }) => ({
    ...query,
    filters: { ...query.filters, [id]: state },
    offset: 0,
  }),
  clearfilter: (query, { id }) => ({
    ...query,
    filters: Object.fromEntries(
      Object.entries(query.filters).filter(([key]) => key !== id),
    ),
    offset: 0,
  }),
  clearfilters: (query) => ({ ...query, filters: {}, offset: 0 }),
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
 * The query after `intent`; `query` is left as it is. A table of rules, not a switch: library code keeps its
 * complexity at 5 or less. TypeScript cannot pair a rule with its intent through the key, hence the one cast; the
 * `Rules` type makes each rule take its own kind and requires a rule for every kind.
 */
export const nextQuery = (query: HeldQuery, intent: QueryIntent): HeldQuery =>
  (RULES[intent.kind] as (q: HeldQuery, i: QueryIntent) => HeldQuery)(
    query,
    intent,
  );
