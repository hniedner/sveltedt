// The query read and checked: its shape, its column ids and its filter states
import { isCount, isObject, isRecord, isSortList } from "../checks.ts";
import { named } from "../client-text.ts";
import type { DataTableQuery } from "../types.ts";
import { refuseQuery } from "./refusals.ts";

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
    "a plain object of filter states by column id",
  ],
  [
    "search",
    "",
    (value) => typeof value === "string",
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a text",
  ],
];

// The query with a default for each field left undefined (a null is not, unlike in `filled`), or a refusal naming its
// first field that is not of its shape
export function readQuery(query: unknown): Required<DataTableQuery> {
  if (!isObject(query)) refuseQuery("The query must be an object.");
  const read: Record<string, unknown> = {};
  for (const [field, fallback, check, words] of QUERY_FIELDS) {
    const value = (query as Readonly<Record<string, unknown>>)[field];
    read[field] = value === undefined ? fallback : value;
    if (!check(read[field]))
      refuseQuery(`The query's ${field} must be ${words}.`);
  }
  return read as unknown as Required<DataTableQuery>;
}

// A refusal when the sort or the filters name a column id that is not an own key of the map. The id is the
// client's text, named by `named` (LOCAL-05).
export function checkIds(
  query: Required<DataTableQuery>,
  columns: object,
): void {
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
    isObject(state) &&
    typeof state.kind === "string" &&
    Object.hasOwn(FILTER_SHAPES, state.kind)
      ? FILTER_SHAPES[state.kind]
      : undefined;
  return shape !== undefined && shape[1]((state as never)[shape[0]]);
};

// A refusal of a filter state that is neither shape (LOCAL-27)
export function checkFilters(filters: Readonly<Record<string, unknown>>): void {
  const id = Object.keys(filters).find((key) => !isFilterState(filters[key]));
  if (id !== undefined)
    refuseQuery(
      `The filter of the column id ${named(id)} must be { kind: 'text', text } with a text, or ` +
        // Stryker disable next-line StringLiteral: wording that no statement fixes
        "{ kind: 'categorical', selected } with a list of texts.",
    );
}
