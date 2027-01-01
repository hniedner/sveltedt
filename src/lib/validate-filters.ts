// The fault rows of the column filters (FILT-32) and of the search, its options and its limits, which validate.ts asks
// after SORT-15's
import { firstFault, isObject, isRecord } from "./checks.js";
import type { TableFault } from "./faults.js";
import { filterOf } from "./filters.js";
import { isOptions, isSettings } from "./search-settings.js";

// The props the filter checks read, as unknown: callers the types do not reach can pass anything
interface FilterInput {
  columns: readonly { id: string; filter?: unknown }[];
  filters?: unknown;
  onfilters?: unknown;
  search?: unknown;
  searchOptions?: unknown;
  searchSettings?: unknown;
  onsearchsettings?: unknown;
  searchDelay?: unknown;
  maxLength?: unknown;
}

// One filter as its type says (the filterInvalid rows of FILT-32): its shape alone. What an option's value and label
// hold is often the data's, which must not take the table away: any value is read as text (offered)
function filterShapeFault(filter: unknown): boolean {
  // Not null here; a filter that is no object has no kind, and is refused with the kinds that are none of the two
  const { kind, emptyOption, options } = filter as Record<string, unknown>;
  if (kind === "text") return emptyOption === true;
  return [
    // Neither a text nor a categorical filter
    () => kind !== "categorical",
    // Options that are not a list (an empty list is no filter: filterOf)
    () => !Array.isArray(options),
    // An option that is no object. Array.from reads a hole, which `some` skips, as undefined: no option, as null is
    () =>
      Array.isArray(options) &&
      Array.from(options as unknown[]).some((option) => !isObject(option)),
    // An emptyOption that is neither a boolean nor left out
    () => emptyOption != null && typeof emptyOption !== "boolean",
  ].some((holds) => holds());
}

// A list of texts; Array.from reads a hole, which `every` skips, as undefined
const isTexts = (list: unknown): boolean =>
  Array.isArray(list) &&
  Array.from(list as unknown[]).every((text) => typeof text === "string");

// An applied entry as its column's filter allows (FILT-32, filterStateInvalid)
function entryFault(entry: unknown, filter: unknown): boolean {
  if (!isObject(entry) || !isObject(filter) || entry["kind"] !== filter["kind"])
    return true;
  return entry["kind"] === "text"
    ? typeof entry["text"] !== "string"
    : !isTexts(entry["selected"]);
}

export const hasFilter =
  (filters: unknown) =>
  (column: FilterInput["columns"][number]): boolean =>
    filterOf(column, filters) !== null;

// A column whose filter is not as its type says. An empty options list passes, whatever `filters` selects; for the
// handler, below, a selected value makes it a filter
export const filterInvalid = (
  column: FilterInput["columns"][number],
): boolean => hasFilter(null)(column) && filterShapeFault(column.filter);

// The filter faults of FILT-32's table, the first row that applies; a filter given as null, or categorical with an
// empty options list and no value selected, is no filter, as left out (filterOf)
export function filterFault(input: FilterInput): TableFault | null {
  const { columns, filters } = input;
  return firstFault<TableFault>([
    ["filterInvalid", () => columns.some(filterInvalid)],
    [
      "filterHandlerMissing",
      () =>
        columns.some(hasFilter(filters)) &&
        typeof input.onfilters !== "function",
    ],
    // `filters` given and not an object
    ["filterStateInvalid", () => filters != null && !isRecord(filters)],
    // An entry that is not as its column's filter allows
    [
      "filterStateInvalid",
      () =>
        isObject(filters) &&
        Object.entries(filters).some(([id, entry]) =>
          entryFault(entry, columns.find((column) => column.id === id)?.filter),
        ),
    ],
  ]);
}

// A whole number of at least `min`; Number.isInteger refuses everything that is no number, NaN and Infinity included
const wholeFrom = (value: unknown, min: number): boolean =>
  Number.isInteger(value) && (value as number) >= min;

// The search, its delay and its length limit; the application sets the last two, so null is a fault for them
export function searchFault(input: FilterInput): TableFault | null {
  const { search, searchOptions, searchSettings, searchDelay, maxLength } =
    input;
  return firstFault<TableFault>([
    ["searchInvalid", () => search != null && typeof search !== "string"],
    [
      "searchOptionsInvalid",
      () => searchOptions != null && !isOptions(searchOptions),
    ],
    [
      "searchSettingsInvalid",
      // Null and undefined read as no settings
      () => !isSettings(searchSettings),
    ],
    [
      "searchSettingsHandlerMissing",
      () =>
        Array.isArray(searchOptions) &&
        searchOptions.length > 0 &&
        typeof input.onsearchsettings !== "function",
    ],
    [
      "searchDelayInvalid",
      () => searchDelay !== undefined && !wholeFrom(searchDelay, 0),
    ],
    [
      "maxLengthInvalid",
      () => maxLength !== undefined && !wholeFrom(maxLength, 1),
    ],
  ]);
}
