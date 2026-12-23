// The fault rows of the column filters (FILT-32) and of the search, its options and its limits, which validate.ts asks
// after SORT-15's
import { firstFault, hasDuplicate, isEmpty, isObject } from "./checks.js";
import type { TableFault } from "./faults.js";
import { filterOf, offered } from "./filters.js";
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

// The values a categorical filter accepts as selected: those of the options it offers, FILT-53's '' included. Read only
// for a filter whose shape filterInvalid has passed
const optionValues = (filter: Record<string, unknown>): string[] =>
  // Stryker disable next-line StringLiteral: equivalent, the empty option's label is not read, only the values
  offered(filter as unknown as Parameters<typeof offered>[0], "").map(
    ({ value }) => value,
  );

// One filter as its type says (the filterInvalid rows of FILT-32); the label of FILT-53's option counts for the duplicate check
function filterShapeFault(filter: unknown, emptyLabel: string): boolean {
  // Not null here; a filter that is no object has no kind, and is refused with the kinds that are none of the two
  const { kind, emptyOption, options } = filter as Record<string, unknown>;
  if (kind === "text") return emptyOption === true;
  // Array.from reads a hole, which `some` and `map` skip, as undefined: no option, as null is. A non-list reads as
  // none, refused by its own row before any row reads `given`
  const given = (
    Array.isArray(options) ? Array.from(options as unknown[]) : []
  ) as {
    value: unknown;
    label: unknown;
  }[];
  return [
    // Neither a text nor a categorical filter
    () => kind !== "categorical",
    // Options that are not a list (an empty list is no filter: filterOf)
    () => !Array.isArray(options),
    // An option that is no object, or has an empty value or label
    () =>
      given.some(
        (option) =>
          !isObject(option) ||
          isEmpty(option["value"]) ||
          isEmpty(option["label"]),
      ),
    // An emptyOption that is neither a boolean nor left out
    () => emptyOption != null && typeof emptyOption !== "boolean",
    // Two options with one value
    () => hasDuplicate(given.map((option) => option.value)),
    // Two options with one label, the option of FILT-53 included; every label is a string here (the option row above)
    () => {
      const labels = (given as { label: string }[]).map((option) =>
        option.label.trim(),
      );
      return hasDuplicate(
        emptyOption === true ? [...labels, emptyLabel.trim()] : labels,
      );
    },
  ].some((holds) => holds());
}

// A categorical entry's selection as its filter allows: a list of its option values, none twice; Array.from reads a
// hole, which `some` skips, as undefined, no option's value
function selectionFault(selected: unknown, allowed: string[]): boolean {
  if (!Array.isArray(selected)) return true;
  const values = Array.from(selected as unknown[]);
  return (
    values.some((value) => !allowed.includes(value as string)) ||
    hasDuplicate(values)
  );
}

// An applied entry as its column's filter allows (FILT-32, filterStateInvalid)
function entryFault(entry: unknown, filter: unknown): boolean {
  if (!isObject(entry) || !isObject(filter) || entry["kind"] !== filter["kind"])
    return true;
  return entry["kind"] === "text"
    ? typeof entry["text"] !== "string"
    : selectionFault(entry["selected"], optionValues(filter));
}

export const hasFilter = (column: FilterInput["columns"][number]): boolean =>
  filterOf(column) !== null;

// A column whose filter is not as its type says, `emptyLabel` the shown label of FILT-53's option
export const filterInvalid =
  (emptyLabel: string) =>
  (column: FilterInput["columns"][number]): boolean =>
    hasFilter(column) && filterShapeFault(filterOf(column), emptyLabel);

// The filter faults of FILT-32's table, the first row that applies; a filter given as null, or categorical with an
// empty options list, is no filter, as left out (filterOf). `emptyOption` is the shown label of the option of FILT-53;
// it takes part in the duplicate-label check
export function filterFault(
  input: FilterInput,
  emptyOption: string,
): TableFault | null {
  const { columns, filters } = input;
  return firstFault<TableFault>([
    ["filterInvalid", () => columns.some(filterInvalid(emptyOption))],
    [
      "filterHandlerMissing",
      () => columns.some(hasFilter) && typeof input.onfilters !== "function",
    ],
    // `filters` given and not an object
    ["filterStateInvalid", () => filters != null && !isObject(filters)],
    // An entry that is not as its column's filter allows
    [
      "filterStateInvalid",
      () =>
        isObject(filters) &&
        Object.entries(filters).some(([id, entry]) =>
          entryFault(
            entry,
            filterOf(columns.find((column) => column.id === id) ?? {}),
          ),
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
