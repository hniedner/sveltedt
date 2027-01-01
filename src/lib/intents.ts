// The query rules shared by the helpers that hold a query for `DataTable` and `Pagination`: what each change the table
// or the pager asks for does to the query, the whole next value a table callback emits, and whether a query is of its
// type. Pure: the caller holds the query and decides when to apply the result.
import {
  firstFault,
  isCount,
  isObject,
  isRecord,
  isSortEntry,
  rowKey,
} from "./checks.js";
import type {
  DataTableFilterState,
  DataTableProps,
  DataTableQuery,
  DataTableSortEntry,
} from "./types.ts";

/** The query a helper holds: every field of `DataTableQuery`, its defaults applied. */
export type HeldQuery = Required<DataTableQuery>;

/**
 * A copy of a sort list, each entry read as its type names it (`id`, `direction`), so a later change the caller makes
 * in place reaches nothing (CONN-57, LOCAL-62) and a field an entry inherits, such as a class's `$state` field, counts
 * as the checks read it. A value that is no list, or an entry that is no object, is kept as it is for the type checks
 * to refuse; `map` keeps a hole a hole.
 */
export const copySort = <T>(sort: T): T =>
  (Array.isArray(sort)
    ? sort.map((entry: unknown) =>
        isObject(entry)
          ? { id: entry["id"], direction: entry["direction"] }
          : entry,
      )
    : sort) as T;

// What the console says, in development only, of `onfilters(null)`, which plain JavaScript can call: it has always
// cleared the filters, while a query with null filters is refused
export function warnOfNull(filters: unknown): void {
  if (filters === null)
    console.warn(
      "SvelteDT: onfilters was called with null, which cleared every filter. If that was meant, call it with {}: a query whose filters are null is refused, and a later version may refuse this too. Shown in development only.",
    );
}

// A filter state read as its kind's type names it, its selected list copied; anything else kept as it is for the type
// checks to refuse
const copyState = (state: unknown): unknown => {
  if (!isObject(state)) return state;
  const { kind } = state;
  if (kind !== "categorical") return { kind, text: state["text"] };
  const selected = state["selected"];
  return {
    kind,
    selected: Array.isArray(selected) ? selected.slice() : selected,
  };
};

/**
 * A copy of a filters record, each filter state and selected list copied too (CONN-57, LOCAL-62). An entries copy
 * keeps an id such as `__proto__` an own key (FILT-31); a value that is no record (a list too) is kept as it is.
 */
const copyFilters = <T>(filters: T): T =>
  (isRecord(filters)
    ? Object.fromEntries(
        Object.entries(filters).map(([id, state]) => [id, copyState(state)]),
      )
    : filters) as T;

// `query` with each default applied, field by field: a field given as `undefined` or `null` takes its default too. Only
// `filters` keep a null, for the type checks to refuse: from a database or a JSON text it can mean "unknown", and a limit
// of the rows read as none would show more of them without a word
const filled = ({
  sort,
  filters = {},
  search,
  offset,
  limit,
}: DataTableQuery): HeldQuery => ({
  sort: sort ?? [],
  filters,
  search: search ?? "",
  offset: offset ?? 0,
  limit,
});

/** `query` with its defaults (`filled`), its sort list and its filters record as copies (CONN-57, LOCAL-62). */
export function hold(query: DataTableQuery): HeldQuery {
  const held = filled(query);
  return {
    ...held,
    sort: copySort(held.sort),
    filters: copyFilters(held.filters),
  };
}

// The query as one text: its sort entries by id and direction, its filters by id in sorted order, each by its kind and
// its text or its selected values in their order (another order is another request, CONN-10), then the search, the
// offset and the limit
export const queryKey = (query: HeldQuery): string =>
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

// The query a table's props show, as one text; a table not given its page has no offset and no limit.
// A prop given as null is absent, which its type does not say. `filled` sees to that for the sort and the search, but
// keeps null filters
export const tableQueryKey = (
  {
    sort,
    filters,
    search,
  }: Pick<DataTableProps<never>, "sort" | "filters" | "search">,
  page: DataTableProps<never>["pageInfo"],
): string =>
  queryKey(
    filled({
      sort,
      filters: filters ?? undefined,
      search,
      offset: page?.offset,
      limit: page?.limit ?? 0,
    } as DataTableQuery),
  );

/** Whether two held queries are the same in value: the same request, the same page (CONN-49). */
export const sameQuery = (a: HeldQuery, b: HeldQuery): boolean =>
  queryKey(a) === queryKey(b);

// A filter state as its type says: a text filter's text, or a categorical filter's selected values, each a string
const isFilterState = (state: unknown): boolean =>
  isObject(state) &&
  (state["kind"] === "categorical"
    ? isTexts(state["selected"])
    : state["kind"] === "text" && typeof state["text"] === "string");
// A list each of whose places holds a value `test` accepts: a hole is a place too, so a sparse list fails
const isListOf = (
  values: unknown,
  test: (value: unknown) => boolean,
): boolean => Array.isArray(values) && Array.from(values).every(test);
const isTexts = (values: unknown): boolean =>
  isListOf(values, (value) => typeof value === "string");

/**
 * An `Error` for a query the helper cannot answer, decidable from the query and the column map alone (its shape, a
 * column id no map entry serves); its message may go back to the client. Every other `Error` is a fault (the answer,
 * `send`, the network) and keeps its own `name`.
 */
export interface QueryRefusal extends Error {
  /** The contract: `"QueryRefusal"`, for logs and grouping too. */
  readonly name: "QueryRefusal";
}

// The name of a refusal, the same text as in local/refusals.ts
const REFUSAL = "QueryRefusal";

// A refusal: an Error whose name is REFUSAL, non-enumerable as the prototype's is, so JSON reads it as before (CONN-59)
export const queryRefusal = (message: string): QueryRefusal =>
  Object.defineProperty(new Error(message), "name", {
    value: REFUSAL,
    writable: true,
    configurable: true,
  }) as QueryRefusal;

/**
 * Whether `error` is a `QueryRefusal`: an object with a text `message` whose `name` is `"QueryRefusal"`, not checked to
 * be an `Error`, so it also recognises the refusals of `@coding_doc/sveltedt/query` and of another copy of the package.
 * Answer it with HTTP 400, and let every other error reach the log as a fault; wrap only the request's creation, so no
 * other code's error is taken for one. An error passed from a worker is not recognised: `structuredClone` keeps only
 * the platform's own error names.
 */
export function isQueryRefusal(error: unknown): error is QueryRefusal {
  if (typeof error !== "object" || error === null) return false;
  if ((error as { name?: unknown }).name !== REFUSAL) return false;
  return typeof (error as { message?: unknown }).message === "string";
}

// A written query with its defaults filled, read once, or its refusal when it breaks its type, in plain JavaScript or
// parsed from text (CONN-53): the refusal names the first field, in the query's order, that the type does not allow
export function misfit(query: unknown): HeldQuery | Error {
  if (!isObject(query)) return queryRefusal("The query is not an object.");
  const held = hold(query as unknown as DataTableQuery);
  const field = firstFault<string>([
    ["sort", () => !isListOf(held.sort, isSortEntry)],
    [
      "filters",
      () =>
        !isRecord(held.filters) ||
        !Object.values(held.filters).every(isFilterState),
    ],
    ["search", () => typeof held.search !== "string"],
    ["offset", () => !isCount(held.offset)],
    ["limit", () => !isCount(held.limit) || held.limit === 0],
  ]);
  return field === null
    ? held
    : queryRefusal(`The query has a ${field} its type does not allow.`);
}

// The refusal of a page or size the pager's numbers do not allow, which plain JavaScript or a caller's arithmetic can
// pass: refused as a written query with that offset or limit is, before the query changes (CONN-53, LOCAL-36). A page
// not given is no page, not the first one a written query's default would read
export function pagerMisfit(
  intent: Extract<QueryIntent, { kind: "page" | "size" }>,
): Error | undefined {
  const held =
    intent.kind === "page"
      ? misfit({ offset: intent.offset ?? Number.NaN, limit: 1 })
      : misfit({ limit: intent.limit });
  return held instanceof Error ? held : undefined;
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
// a reset restores the initial order, clears the filters and the search and keeps the size. A sort or filters taken
// is a copy, so neither the caller's list nor the helper's initial sort is the one shown (CONN-57, LOCAL-62)
const RULES: Rules = {
  sort: (query, { sort }) => ({ ...query, sort: copySort(sort), offset: 0 }),
  filters: (query, { filters }) => ({
    ...query,
    filters: copyFilters(filters),
    offset: 0,
  }),
  search: (query, { search }) => ({ ...query, search, offset: 0 }),
  reset: (query, { sort }) => ({
    ...query,
    sort: copySort(sort),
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
