import { firstFault, isObject, isSortEntry } from "../checks.js";
import { hold } from "../intents.js";
import type { HeldQuery } from "../intents.ts";
import { isCount } from "../pager.js";
import type {
  DataTableFilterState,
  DataTableQuery,
  DataTableSortEntry,
} from "../types.ts";
import type {
  ConnectionColumn,
  ConnectionQuery,
  ConnectionRequest,
  ConnectionRequestFor,
  ConnectionRequestOptions,
} from "./types.ts";

// The name the server knows a column by: none given is the empty text
const nameOf = (column: ConnectionColumn): string => column.name ?? "";

// The index of the first map entry serving `id`, -1 when none does; an entry without an `id` is served by none
export const servedIndex = (
  columns: readonly ConnectionColumn[],
  id: string | undefined,
): number => (id === undefined ? -1 : columns.findIndex((c) => c.id === id));

// The refusal when an entry of `entries`, or an id of `ids`, names a column that no map entry serves; none otherwise
// (CONN-16, CONN-29)
export function refusal(
  columns: readonly ConnectionColumn[],
  entries: readonly DataTableSortEntry[],
  ids: readonly string[] = [],
): Error | undefined {
  const entry = entries.find((e) => servedIndex(columns, e.id) < 0);
  if (entry !== undefined)
    return new Error(
      `No column map entry serves the sort's column id ${JSON.stringify(entry.id)}.`,
    );
  const id = ids.find((key) => servedIndex(columns, key) < 0);
  if (id === undefined) return undefined;
  return new Error(
    `No column map entry serves the filter's column id ${JSON.stringify(id)}.`,
  );
}

// The refusal of a whole query: the first sort entry, then the first filter, whose column id no map entry serves
export const refusalOf = (
  columns: readonly ConnectionColumn[],
  query: HeldQuery,
): Error | undefined =>
  refusal(columns, query.sort, Object.keys(query.filters));

// A filter state as its type says: a text filter's text, or a categorical filter's selected values, each a string
const isFilterState = (state: unknown): boolean =>
  isObject(state) &&
  (state["kind"] === "text"
    ? typeof state["text"] === "string"
    : state["kind"] === "categorical" && isTexts(state["selected"]));
// A list each of whose places holds a value `test` accepts: a hole is a place too, so a sparse list fails
const isListOf = (
  values: unknown,
  test: (value: unknown) => boolean,
): boolean => Array.isArray(values) && Array.from(values).every(test);
const isTexts = (values: unknown): boolean =>
  isListOf(values, (value) => typeof value === "string");

// A written query with its defaults filled, read once, or its refusal when it breaks its type, in plain JavaScript or
// parsed from text (CONN-53): the refusal names the first field, in the query's order, that the type does not allow
export function misfit(query: unknown): HeldQuery | Error {
  if (!isObject(query)) return new Error("The query written is not an object.");
  const held = hold(query as unknown as DataTableQuery);
  const field = firstFault<string>([
    ["sort", () => !isListOf(held.sort, isSortEntry)],
    [
      "filters",
      () =>
        !isObject(held.filters) ||
        !Object.values(held.filters).every(isFilterState),
    ],
    ["search", () => typeof held.search !== "string"],
    ["offset", () => !isCount(held.offset)],
    ["limit", () => !isCount(held.limit) || held.limit === 0],
  ]);
  return field === null
    ? held
    : new Error(`The query written has a ${field} its type does not allow.`);
}

// A new empty search for each use: in the JSON form the application holds the request, and an edit must reach no other
const noSearch = () => ({ value: "", regex: false });

// One selected value with each of `/ . * + ? | ( ) [ ] { } \ $ ^ -` behind a backslash: the set of DataTables' own
// escapeRegex (CONN-10)
const escaped = (value: string): string =>
  value.replace(/[/.*+?|()[\]{}\\$^-]/g, "\\$&");

// The column search a filter sends: a text as given (CONN-09); a selection as an anchored alternation of its escaped
// values, in the order selected, with regex true (CONN-10); an empty search ("", false) for no filter and for an empty
// selection
function searchOf(filter: DataTableFilterState | undefined) {
  if (filter === undefined) return noSearch();
  if (filter.kind === "text") return { value: filter.text, regex: false };
  if (filter.selected.length === 0) return noSearch();
  return {
    value: `^(${filter.selected.map(escaped).join("|")})$`,
    regex: true,
  };
}

// The request for one query as the plain object: the paging and search keys, the column entries, then one order entry
// per sort entry (spec/connection.md, section 1)
export function buildRequest(
  columns: readonly ConnectionColumn[],
  query: Required<ConnectionQuery>,
  draw: number,
): ConnectionRequest {
  return {
    draw,
    start: query.offset,
    length: query.limit,
    search: { value: query.search, regex: false },
    columns: columns.map((column, i) => ({
      data: column.data,
      name: nameOf(column),
      searchable: column.searchable ?? true,
      orderable: column.orderable ?? true,
      // The first filter whose column id this entry serves; looked up among the filters' own keys, so an id such as
      // `constructor` reads nothing inherited
      search: searchOf(
        Object.entries(query.filters).find(
          ([id]) => servedIndex(columns, id) === i,
        )?.[1],
      ),
    })),
    order: query.sort.map((entry) => {
      const column = servedIndex(columns, entry.id);
      return {
        column,
        dir: entry.direction,
        name: nameOf(columns[column]),
      };
    }),
  };
}

// The key of the entry `k` of the value at `key`: `k` itself at the top, else `[k]`, or `.k` when `dot` (dotted, and the
// value is no list: a list index is always `[i]`)
const below = (key: string, k: string, dot: boolean): string =>
  key === "" ? k : dot ? `${key}.${k}` : `${key}[${k}]`;

// The pairs of a request, bracketed or dotted: a list index is always written as `[i]`, an object key below the top as
// `[key]` or `.key`
export function toParams(
  request: ConnectionRequest,
  dotted: boolean,
): URLSearchParams {
  const params = new URLSearchParams();
  const walk = (value: unknown, key: string): void => {
    // Stryker disable next-line ConditionalExpression: equivalent, no value of a request is null
    if (typeof value === "object" && value !== null) {
      const dot = dotted && !Array.isArray(value);
      for (const [k, v] of Object.entries(value)) walk(v, below(key, k, dot));
    } else params.set(key, String(value));
  };
  walk(request, "");
  return params;
}

/**
 * The request `createConnection` sends on mount for `query`, with the given `columns` and `form`, as draw 1: the
 * request a server sends its DataTables backend for the first page it passes to `createConnection` as `answer`. It
 * reads only `columns` and `form`, so the helper's whole options object can be passed. A `URLSearchParams` in the
 * bracketed (default) or dotted form, the plain object for `form: "json"` ({@link ConnectionRequestFor}).
 *
 * Throws, with the message `onerror` would receive, when a sort entry or a filter names a column id that no map entry
 * serves. It does not check `query` against its type: build a query read from the page's address field by field, as
 * the connection guide's "Reading and writing the query" says. Exported from `./connection`, whose `svelte` condition a
 * SvelteKit server resolves; a server that is not built by a Svelte-aware bundler cannot import it.
 */
export function createConnectionRequest<
  Options extends ConnectionRequestOptions,
>(options: Options, query: ConnectionQuery): ConnectionRequestFor<Options> {
  const held = hold(query);
  const refused = refusalOf(options.columns, held);
  if (refused !== undefined) throw refused;
  const request = buildRequest(options.columns, held, 1);
  return (
    options.form === "json"
      ? request
      : toParams(request, options.form === "dotted")
  ) as ConnectionRequestFor<Options>;
}
