// The filters and the search: the text of each row in a column (LOCAL-24), and a test per row for each filter or search
// that applies (LOCAL-23)
import { cellText, escapeRegex, named } from "../client-text.ts";
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import type { LocalColumn, LocalColumns } from "./query.ts";
import { refuse } from "./refusals.ts";
import {
  applies,
  caseless,
  finder,
  fold,
  holds,
  isMarks,
  LONG,
  parseSearch,
  pattern,
  type Words,
} from "./search.ts";
import {
  accessor,
  callFor,
  isEmpty,
  readEach,
  type Callback,
  type Shown,
  type Source,
} from "./values.ts";

// Each row's text in a column, undefined where it could not be read
type Texts = readonly (string | undefined)[];

// A value's text, as a cell shows it, or undefined for the two kinds no data holds, which are a mistake in the map
const valueText = (value: unknown): string | undefined =>
  isEmpty(value)
    ? ""
    : ["function", "symbol"].includes(typeof value)
      ? undefined
      : cellText(value);

// Each row's text from the entry's filterValue, which must return a text, or null or undefined for none, or from a table
// column's value, read as the cell shows it
function filterTexts<Row>(
  source: Source<Row>,
  id: string,
  read: Callback<Row>,
  field = "filterValue",
): Texts {
  const call = callFor(id, field, read);
  return readEach(source, id, (row, index) => {
    const held = call(row, index);
    const text = field === TABLE_VALUE ? cellText(held) : (held ?? "");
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
  source: Source<Row>,
  id: string,
  entry: LocalColumn<Row>,
  remedy: string,
  shown?: Callback<Row>,
): Texts {
  if (entry.filterValue !== undefined)
    return filterTexts(source, id, entry.filterValue);
  if (shown !== undefined) return filterTexts(source, id, shown, TABLE_VALUE);
  const value = accessor(id, entry, ["value"]);
  return readEach(source, id, (row, index) => {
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

// Names a table column's value in a message, and tells `filterTexts` to read it as the cell shows it
const TABLE_VALUE = "value of tableColumns";

// Undefined where the row could not be read, so nobody knows
export type RowTest = (index: number) => boolean | undefined;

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

// Whether a text may be put in a Set, or looked up in one. V8 finds texts of 16,384 letters and more there by their
// length alone, so it goes through all it met of one length: 2,000 rows of 17,000 letters took 2.4 s, and nearly as
// long when only looked up in a Set of one text (Node 26, 2026-12-26)
const isShort = (text: string): boolean => text.length <= LONG;

// What stands for a text in a Set: a short one itself, a longer one a number, the same for equal texts only. Its pieces
// are short, so each gets its number by a lookup, and so does the row of their numbers. The letter before a short one
// makes it no whole number: early Node 20, 22 and 24 find those by their value, and 32,000 chosen ones took 3 s
function textKeys(): (text: string) => string | number {
  const numbers = new Map<string, number>();
  const numberOf = (text: string): number => {
    const number = numbers.get(text) ?? numbers.size;
    numbers.set(text, number);
    return number;
  };
  return (text) => {
    if (isShort(text)) return `x${text}`;
    const pieces: number[] = [];
    for (let at = 0; at < text.length; at += LONG)
      pieces.push(numberOf(text.slice(at, at + LONG)));
    return numberOf(pieces.join());
  };
}

// A text filter's test: its words, or a text of marks alone as it is, as the filter's badge says "contains"; none for a
// text without either
function textTest<Row>(
  source: Source<Row>,
  id: string,
  entry: LocalColumn<Row>,
  text: string,
  shown: Shown<Row>,
): RowTest | undefined {
  const words = parseSearch(text);
  const marks = text.trim();
  if (!applies(words) && !isMarks(marks)) return undefined;
  // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
  const texts = searchTexts(source, id, entry, "", shown.get(id));
  const found = applies(words)
    ? (cell: string) => holds(words, [fold(cell)])
    : finder(marks);
  return (index) => {
    const text = texts[index];
    if (text === undefined) return undefined;
    const passes = found(text);
    source.look(() => id);
    return passes;
  };
}

// The test of the selected values, of which there is one at least
function selectedTest<Row>(
  source: Source<Row>,
  id: string,
  entry: LocalColumn<Row>,
  chosen: readonly string[],
): RowTest {
  const values = chosen.map(selectedKey);
  // The same function for the selected values and the cells: another one would give the same key to another text
  const keyOf = textKeys();
  // Looked up, not tried one by one: on a server the client chooses how many there are, and how long
  const caselessKeys = new Set(values.map(keyOf));
  const starts = new Set(values.map(startOf));
  // Each distinct text, compared once (#1764)
  const distinct = new Map<string | number | undefined, string>();
  // Stryker disable next-line StringLiteral: wording; the tests fix only that no searchable is named
  const cellKeys = searchTexts(source, id, entry, "").map((cell) => {
    source.look(() => id);
    if (cell === undefined) return null;
    const text = fold(cell);
    // A long text gets its key only where it starts as a selected value does. Those without one are one entry, which no
    // value starts as
    const key =
      isShort(text) || starts.has(startOf(text)) ? keyOf(text) : undefined;
    distinct.set(key, text);
    return key;
  });
  const matching = new Set<string | number | undefined>();
  for (const [key, text] of distinct) {
    source.look(() => id);
    if (starts.has(startOf(text)) && caselessKeys.has(keyOf(caseless(text))))
      matching.add(key);
  }
  return (index) => {
    const key = cellKeys[index];
    return key === null ? undefined : matching.has(key);
  };
}

// A column filter's test, or none when it does not apply: an empty selection (LOCAL-26)
function filterTest<Row>(
  source: Source<Row>,
  id: string,
  entry: LocalColumn<Row>,
  state: DataTableFilterState,
  shown: Shown<Row>,
): RowTest | undefined {
  if (state.kind === "text")
    return textTest(source, id, entry, state.text, shown);
  return state.selected.length === 0
    ? undefined
    : selectedTest(source, id, entry, state.selected);
}

// The same of a row with a cell that could not be read, by its other cells: no with an excluded word in one of them, yes
// with every word in them and none excluded, else undefined, as nobody knows
const holdsInPart = (
  words: Words,
  texts: readonly string[],
): boolean | undefined =>
  holds({ ...words, include: [] }, texts)
    ? (words.exclude.length === 0 && holds(words, texts)) || undefined
    : false;

// The global search's test over the searchable columns, or none when its text holds no word
function searchTest<Row>(
  source: Source<Row>,
  columns: LocalColumns<Row>,
  search: string,
  shown: Shown<Row>,
): RowTest | undefined {
  const words = parseSearch(search);
  if (!applies(words)) return undefined;
  const cells = Object.entries(columns)
    .filter(([, entry]) => entry.searchable !== false)
    .map(([id, entry]): [id: string, texts: Texts] => [
      id,
      searchTexts(source, id, entry, ", or searchable: false", shown.get(id)),
    ]);
  // A table column the map does not name joins the search by its shown text only (LOCAL-59)
  for (const [id, value] of shown)
    if (!Object.hasOwn(columns, id))
      cells.push([id, filterTexts(source, id, value, TABLE_VALUE)]);
  return (index) => {
    const row = cells.map(([, texts]) => texts[index]);
    const texts = row.filter((text) => text !== undefined).map(fold);
    if (texts.length < row.length) return holdsInPart(words, texts);
    const found = holds(words, texts);
    // A search past its time names the column whose cell in this row takes longest; one of no column takes no time
    if (cells[0])
      source.look(() => {
        const times = cells.map(([id], at) => {
          const start = performance.now();
          holds(words, [texts[at]]);
          return [performance.now() - start, id] as const;
        });
        return times.sort((a, b) => b[0] - a[0])[0][1];
      });
    return found;
  };
}

export function rowTests<Row>(
  source: Source<Row>,
  columns: LocalColumns<Row>,
  read: Required<DataTableQuery>,
  shown: Shown<Row>,
): RowTest[] {
  const tests = Object.entries(read.filters).map(([id, state]) =>
    filterTest(source, id, columns[id], state, shown),
  );
  tests.push(searchTest(source, columns, read.search, shown));
  return tests.filter((test) => test !== undefined);
}
