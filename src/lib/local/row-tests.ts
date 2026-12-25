// The filters and the search: the text of each row in a column (LOCAL-24), and a test per row for each filter or search
// that applies (LOCAL-23)
import { cellText, escapeRegex, named } from "../client-text.ts";
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import type { LocalColumn, LocalColumns } from "./query.ts";
import { refuse } from "./refusals.ts";
import {
  applies,
  caseless,
  fold,
  holds,
  LONG,
  parseSearch,
  pattern,
} from "./search.ts";
import {
  accessor,
  callFor,
  isEmpty,
  type Callback,
  type Shown,
} from "./values.ts";

// A value's text, as a cell shows it, or undefined for the two kinds no data holds, which are a mistake in the map
const valueText = (value: unknown): string | undefined =>
  isEmpty(value)
    ? ""
    : ["function", "symbol"].includes(typeof value)
      ? undefined
      : cellText(value);

// Each row's text from the entry's filterValue, which must return a text, or from a table column's value, read as the
// cell shows it
function filterTexts<Row>(
  rows: readonly Row[],
  id: string,
  read: Callback<Row>,
  field = "filterValue",
): string[] {
  const call = callFor(id, field, read);
  return rows.map((row, index) => {
    const held = call(row, index);
    const text = field === TABLE_VALUE ? cellText(held) : held;
    if (typeof text !== "string")
      refuse(
        `The ${field} of the column id ${named(id)} returned a value of kind ${typeof held} (row ${index}); ` +
          // Stryker disable next-line StringLiteral: wording that no statement fixes
          "it must return a text.",
      );
    return text as string;
  });
}

// Each row's search text of the column, not yet folded and by its table column's value where that is given (LOCAL-58),
// or a refusal naming the column, the kind and the first row holding one with no text, and the remedy (PRD-S4)
function searchTexts<Row>(
  rows: readonly Row[],
  id: string,
  entry: LocalColumn<Row>,
  remedy: string,
  shown?: Callback<Row>,
): string[] {
  if (entry.filterValue !== undefined)
    return filterTexts(rows, id, entry.filterValue);
  if (shown !== undefined) return filterTexts(rows, id, shown, TABLE_VALUE);
  const value = accessor(id, entry, ["value"]);
  return rows.map((row, index) => {
    const held = value(row, index);
    const text = valueText(held);
    if (text === undefined)
      refuse(
        `The column id ${named(id)} cannot search a value of kind ${typeof held} (row ${index}); give its ` +
          `entry a filterValue that returns its text${remedy}.`,
      );
    return text as string;
  });
}

// The field a message names for a table column's value, apart from the map's own `value`
const TABLE_VALUE = "value of tableColumns";

export type RowTest = (index: number) => boolean;

// What a selected value is looked up by. One too long for the host's expressions is refused, as a word is
function selectedKey(value: string): string {
  const folded = fold(value);
  if (folded.length > LONG) pattern(`^${escapeRegex(folded)}$`);
  return caseless(folded);
}

// The length and the first letters of a text, in the form selected values are compared in, which keeps the length: enough
// to pass over nearly every cell without putting all of a long one in that form
const startOf = (text: string): string =>
  `${text.length} ${caseless(text.slice(0, 16))}`;

// A column filter's test, or none when it does not apply: a text without a word, an empty selection (LOCAL-26)
function filterTest<Row>(
  rows: readonly Row[],
  id: string,
  entry: LocalColumn<Row>,
  state: DataTableFilterState,
  shown: Shown<Row>,
): RowTest | undefined {
  if (state.kind === "text") {
    const words = parseSearch(state.text);
    if (!applies(words)) return undefined;
    // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
    const texts = searchTexts(rows, id, entry, "", shown.get(id));
    return (index) => holds(words, [fold(texts[index])]);
  }
  if (state.selected.length === 0) return undefined;
  // Looked up, not tried one by one: on a server the client chooses how many there are
  const selected = new Set(state.selected.map(selectedKey));
  // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
  const texts = searchTexts(rows, id, entry, "").map(fold);
  const starts = new Set([...selected].map(startOf));
  // Each distinct text is compared once (#1764)
  const matching = new Set(
    [...new Set(texts)].filter(
      (text) => starts.has(startOf(text)) && selected.has(caseless(text)),
    ),
  );
  return (index) => matching.has(texts[index]);
}

// The global search's test over the searchable columns, or none when its text holds no word
function searchTest<Row>(
  rows: readonly Row[],
  columns: LocalColumns<Row>,
  search: string,
  shown: Shown<Row>,
): RowTest | undefined {
  const words = parseSearch(search);
  if (!applies(words)) return undefined;
  const cells = Object.entries(columns)
    .filter(([, entry]) => entry.searchable !== false)
    .map(([id, entry]) =>
      searchTexts(rows, id, entry, ", or searchable: false", shown.get(id)),
    );
  // A table column the map does not name joins the search by its shown text only (LOCAL-59)
  for (const [id, value] of shown)
    if (!Object.hasOwn(columns, id))
      cells.push(filterTexts(rows, id, value, TABLE_VALUE));
  return (index) => {
    const folded = cells.map((texts) => fold(texts[index]));
    return holds(words, folded);
  };
}

export function rowTests<Row>(
  rows: readonly Row[],
  columns: LocalColumns<Row>,
  read: Required<DataTableQuery>,
  shown: Shown<Row>,
): RowTest[] {
  const tests = Object.entries(read.filters).map(([id, state]) =>
    filterTest(rows, id, columns[id], state, shown),
  );
  tests.push(searchTest(rows, columns, read.search, shown));
  return tests.filter((test) => test !== undefined);
}
