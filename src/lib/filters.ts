import { isSeen } from "./checks.js";
import { cellText } from "./client-text.js";
import { HIDES_RESET } from "./faults.js";
import type { TableFault } from "./faults.ts";
import { nextFilters } from "./intents.js";
import type {
  DataTableColumn,
  DataTableFilter,
  DataTableFilterState,
  DataTableMessages,
  DataTableProps,
} from "./types.ts";

type CategoricalFilter = Extract<DataTableFilter, { kind: "categorical" }>;

// A categorical filter whose `options` is an empty list, as a page that loads its options from the server starts
const noOptions = (filter: unknown): boolean => {
  const { kind, options } = (filter ?? {}) as Record<string, unknown>;
  return (
    kind === "categorical" && Array.isArray(options) && options.length === 0
  );
};

// A column's entry of `filters`, neither checked yet, read from its own keys only: a column id such as `constructor` or
// `__proto__` would otherwise read what every object inherits (FILT-31)
const entryOf = (filters: unknown, id: string): unknown =>
  filters != null && Object.hasOwn(filters, id)
    ? (filters as Record<string, unknown>)[id]
    : undefined;

// Whether an entry of `filters`, not checked yet, selects a value
const selects = (entry: unknown): boolean => {
  const { selected } = (entry ?? {}) as Record<string, unknown>;
  return Array.isArray(selected) && selected.length > 0;
};

// A column's filter, or null when it has none: left out, null, or categorical with no options yet (FILT-32), unless
// `filters` selects a value, which is then a choice of its own (#1825). Not checked here: what is left may be a fault
// of FILT-32's table.
export function filterOf<Filter>(
  column: { readonly id: string; readonly filter?: Filter | null },
  filters: unknown,
): Filter | null {
  const filter = column.filter ?? null;
  return noOptions(filter) && !selects(entryOf(filters, column.id))
    ? null
    : filter;
}

// The words of a choice: its label, else its value, each where something of it can be seen, else the word for no value
// where the value is empty, else the numbers of the value's characters. What a text holds is often the data's, so it
// never makes the filter invalid
const wordsOf = (value: string, label: string, emptyLabel: string): string =>
  [label, value].find(isSeen) ??
  (Array.from(
    value,
    (char) =>
      // Array.from gives no empty text, so each has a code point
      // Stryker disable next-line OptionalChaining: see above
      `U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0")}`,
  ).join(" ") ||
    emptyLabel);

// The options a categorical filter offers: its given ones, then with `emptyOption` one more for no value, whose value
// is '' (FILT-53), unless one of them has it, then each of the values `selected` no option has (#1825). Sets, as an
// address can bring many values
export function offered(
  { options, emptyOption }: CategoricalFilter,
  emptyLabel: string,
  selected: readonly string[],
): { value: string; label: string }[] {
  // Two options with one value are one choice, at the first one's place and with the last one's label. Each is read
  // as text, as an answer's list can hold a number or a null
  const labels = new Map(
    options.map(({ value, label }) => [cellText(value), cellText(label)]),
  );
  for (const value of emptyOption ? ["", ...selected] : selected)
    if (!labels.has(value)) labels.set(value, "");
  return Array.from(labels, ([value, label]) => ({
    value,
    label: wordsOf(value, label, emptyLabel),
  }));
}

// A dialog shows a find field above its list while the list holds more than 10 entries: a filter's options (FILT-52)
// and the chooser's columns (COL-44)
export const findable = (count: number): boolean => count > 10;

// The options whose label contains `find`, ignoring case, in their order (FILT-18). Adapted from ontoprism,
// frontend/src/lib/components/data-table/DataTableFilterPopover.svelte (Apache License 2.0, the owner's own project)
export function narrowed<Option extends { label: string }>(
  options: readonly Option[],
  find: string,
): Option[] {
  const text = find.toLowerCase();
  return options.filter((option) => option.label.toLowerCase().includes(text));
}

// One badge of an applied filter: the column's id and the badge's visible words (FILT-08)
export interface Badge {
  id: string;
  text: string;
}

// A column's entry of `filters`, in valid input; it can be blank (`applies`)
export const filterState = (
  filters: DataTableProps<never>["filters"],
  id: string,
): DataTableFilterState | undefined =>
  entryOf(filters, id) as DataTableFilterState | undefined;

// The badges of the applied filters, in column order whatever the key order of `filters` (FILT-31), those of the
// hidden columns last, each label marked (FILT-23). A text filter applies while its text is not blank, a categorical
// one while something is selected; the input is valid here (FILT-32). A categorical badge names the selected options
// by label in the order `offered` gives (FILT-22).
export function badges<Row>(
  columns: readonly DataTableColumn<Row>[],
  filters: DataTableProps<Row>["filters"],
  words: BadgeWords,
  hidden: readonly string[],
): Badge[] {
  const isHidden = (column: DataTableColumn<Row>) => hidden.includes(column.id);
  const found: Badge[] = [];
  for (const column of [
    ...columns.filter((column) => !isHidden(column)),
    ...columns.filter(isHidden),
  ]) {
    const label = isHidden(column)
      ? words.hiddenColumn(column.label)
      : column.label;
    const badge = badgeText(
      column,
      label,
      filterState(filters, column.id),
      words,
    );
    if (badge !== null) found.push(badge);
  }
  return found;
}

type BadgeWords = Pick<
  DataTableMessages,
  "badgeText" | "badgeOptions" | "emptyOption" | "hiddenColumn"
>;

// Whether a filter state narrows the rows: a text that is not blank, a selection that is not empty (FILT-08)
export const applies = (state: DataTableFilterState): boolean =>
  state.kind === "text" ? state.text.trim() !== "" : state.selected.length > 0;

// Whether the table's own search or a column filter narrows the rows (STATE-03)
const narrows = ({
  search,
  filters,
}: Pick<DataTableProps<never>, "search" | "filters">): boolean =>
  (search ?? "").trim() !== "" || Object.values(filters ?? {}).some(applies);

// The empty body's message: an empty page while the total says there are rows (#1815); no match while the table's own
// search or a column filter applies; no data otherwise, the rows the application's own criteria emptied included
// (STATE-03, STATE-30)
const emptyOf = (
  props: Pick<DataTableProps<never>, "search" | "filters" | "pageInfo">,
  words: DataTableMessages,
): string =>
  props.pageInfo?.total
    ? words.emptyPage
    : narrows(props)
      ? words.noMatch
      : words.empty;

// The same, kept while a newer answer is on its way: the rows shown, none, are still the last one's
export function emptyWords(
  read: () => readonly [
    Parameters<typeof emptyOf>[0] & Pick<DataTableProps<never>, "busy">,
    DataTableMessages,
  ],
): () => string {
  let said: string | undefined;
  return () => {
    const [props, words] = read();
    if (!props.busy || said === undefined) said = emptyOf(props, words);
    return said;
  };
}

// The next `filters` after a change of one column's: its entry set, or no key for the column while the state applies
// nothing (FILT-70)
export const changedFilters = (
  filters: DataTableProps<never>["filters"],
  { id, state }: Readonly<{ id: string; state: DataTableFilterState }>,
): Record<string, DataTableFilterState> =>
  nextFilters(filters ?? {}, id, applies(state) ? state : null);

// A column's badge, with the label it shows, or null while its state applies nothing
function badgeText<Row>(
  column: DataTableColumn<Row>,
  label: string,
  state: DataTableFilterState | undefined,
  words: BadgeWords,
): Badge | null {
  if (state === undefined || !applies(state)) return null;
  if (state.kind === "text")
    return {
      id: column.id,
      text: words.badgeText({ label, text: state.text }),
    };
  // An applied categorical state sits on a column whose filter is categorical (FILT-32 refuses the rest)
  const selected = new Set(state.selected);
  const options = offered(
    column.filter as CategoricalFilter,
    words.emptyOption,
    state.selected,
  )
    .filter((option) => selected.has(option.value))
    .map((option) => option.label);
  return {
    id: column.id,
    text: words.badgeOptions({ label, options }),
  };
}

// The values a categorical filter selects after a press on `pressed`: its options' values in the options' order, each
// kept while `isSelected` holds it, the pressed one flipped (FILT-04)
export function toggled(
  options: readonly { value: string }[],
  isSelected: (value: string) => boolean,
  pressed: string,
): string[] {
  return options
    .map((option) => option.value)
    .filter((value) =>
      value === pressed ? !isSelected(value) : isSelected(value),
    );
}

// "Reset table" shows while `onreset` is given and a column is sortable or has a filter. The alert state keeps it for
// every fault checked after RND-05's column rows (each code not in HIDES_RESET: a row or answer fault, a fault of SORT-15,
// FILT-32, COL-25, SEL-10, CHILD-09, THEME-31, FTR-06, THEME-38, THEME-61 and STK-11), where the columns have passed their
// checks: it is the way back from a state the table cannot show, often a server answer (FILT-30). There a search is
// reason enough, as the alert takes its field away
export function resetShown<Row>(
  fault: TableFault | null,
  columns: readonly DataTableColumn<Row>[],
  given: Pick<DataTableProps<Row>, "filters" | "onreset" | "onsearch">,
): boolean {
  const hidesReset: readonly (string | null)[] = HIDES_RESET;
  return (
    typeof given.onreset === "function" &&
    !hidesReset.includes(fault) &&
    ((fault !== null && given.onsearch != null) ||
      columns.some(
        (column) => column.sortable || filterOf(column, given.filters),
      ))
  );
}
