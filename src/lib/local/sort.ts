// The sort of the local data source: a key per value, a rank per row and the rows' positions in order
import { cellText, fewMarks, named } from "../client-text.ts";
import type { LocalColumn } from "./query.ts";
import { refuse } from "./refusals.ts";
import { accessor, isEmpty, readEach, type Source } from "./values.ts";

// A sort key: the place of the value's kind in a mixed column (LOCAL-09), and what is compared within that kind
type Key = readonly [kind: number, value: unknown];
const [EMPTY, BOOLEAN, NUMBER, DATE, STRING] = [0, 1, 2, 3, 4];
const EMPTY_KEY: Key = [EMPTY, 0];
// A reader gives undefined for a kind it does not take; the sort refuses that value (LOCAL-10)
type Reader = (value: unknown) => Key | undefined;

const numberKey = (value: number | bigint): Key =>
  Number.isNaN(value) ? EMPTY_KEY : [NUMBER, value];
const dateKey = (time: number): Key =>
  Number.isNaN(time) ? EMPTY_KEY : [DATE, time];

const textKey = (text: string): Key => [STRING, fewMarks(text)];

// A list or an object, as JSON can hold one where the column's type says text; a date is a value of its own
const isData = (value: unknown): boolean =>
  typeof value === "object" && !(value instanceof Date);

// What JSON can hold in a column of numbers or dates that is neither: empty there, as a text that reads as none is
const isNoNumber = (value: unknown): boolean =>
  typeof value === "boolean" || isData(value);

const KINDS: Readonly<Record<string, number>> = {
  boolean: BOOLEAN,
  number: NUMBER,
  bigint: NUMBER,
  string: STRING,
};
// Each value by its own kind (LOCAL-08)
const ownKey: Reader = (value) =>
  value instanceof Date
    ? [DATE, value.getTime()]
    : typeof value === "string" || isData(value)
      ? textKey(cellText(value))
      : (typeof value) in KINDS
        ? [KINDS[typeof value], value]
        : undefined;

// ECMAScript's date time string format, a time allowed after each date form (a year, a year and month, a full date),
// a space allowed for the T and any digits in the fraction (LOCAL-16), with its fields captured: 1 year, 2 month,
// 3 day, 4 hour, 5 minute, 6 second, 7 fraction, 8 and 9 the offset
const ISO_DATE =
  /^([+-]\d{6}|\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))?)?$/;
// Each captured field's lowest and highest value, the day's aside: dayExists refuses every day outside its month.
// Date.parse gets the text with a T for the space (parseIsoDate). With the T, every engine refuses an hour, minute or
// offset out of range itself, and only WebKit reads a 60th second (MEASURED 2026-12-18 in Node 26.15 and Playwright
// 1.66's Chromium, Firefox and WebKit, each guard dropped in turn against LOCAL-16's tables). So the hour, minute and
// offset guards are equivalent there and stay for an engine that reads such a text
const ISO_RANGES: readonly (readonly [number, number, number])[] = [
  [2, 1, 12],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [4, 0, 24],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [5, 0, 59],
  // Stryker disable next-line ArrayDeclaration: V8 refuses it itself; the browser test of LOCAL-16 kills it in WebKit
  [6, 0, 59],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [8, 0, 23],
  // Stryker disable next-line ArrayDeclaration: equivalent in every engine measured, see above
  [9, 0, 59],
];
const inRanges = (fields: RegExpExecArray): boolean =>
  ISO_RANGES.every(
    ([at, lowest, highest]) =>
      fields[at] === undefined ||
      // `>= lowest` made true is equivalent in V8, which refuses month 00 itself; LOCAL-16's browser test kills it in
      // Firefox. Vitest kills the line's other ConditionalExpression mutants
      // Stryker disable next-line ConditionalExpression: see above
      (Number(fields[at]) >= lowest && Number(fields[at]) <= highest),
  );
function dayExists(fields: RegExpExecArray): boolean {
  if (fields[3] === undefined) return true;
  const date = new Date(0);
  date.setUTCFullYear(
    Number(fields[1]),
    Number(fields[2]) - 1,
    Number(fields[3]),
  );
  return date.getUTCDate() === Number(fields[3]);
}
// 24 is only the end of a day: 24:00, 24:00:00 or 24:00:00.000
const endsDay = (fields: RegExpExecArray): boolean =>
  // The check made true, or its "24" made empty, is equivalent in V8, which refuses every hour-24 text the check
  // refuses (24:30, 24:00:01, 24:00:00.0001 are NaN; MEASURED 2026-12-17). Whether Firefox or WebKit read any of them
  // since the space became a T (d76d6bfa) is not measured: the check stays for them. Made false, vitest kills it
  // Stryker disable next-line ConditionalExpression,StringLiteral: see above
  fields[4] !== "24" ||
  // Without `^` equivalent: the one point follows the first four digits, so a match starts at 0. Without `$`
  // equivalent in V8, which refuses a fraction past 24:00:00 itself (24:00:00.001 is NaN; MEASURED 2026-12-17)
  // Stryker disable next-line Regex: see above
  /^0000\.0+$/.test(`${fields[5]}${fields[6] ?? "00"}${fields[7] ?? ".0"}`);
// Engines differ on text outside the calendar or the clock (2024-02-30 is 1 March in V8 and Firefox, NaN in WebKit;
// MEASURED 2026-12-04), so it is empty here; within them, every engine reads the format alike
const isIsoDate = (fields: RegExpExecArray | null): boolean =>
  fields !== null &&
  fields[1] !== "-000000" &&
  inRanges(fields) &&
  dayExists(fields) &&
  endsDay(fields);
// The space the pattern allows for the T is outside ECMAScript's format, so Date.parse would read that text with the
// engine's own parser, which in V8 takes a year below 0100 as 1950 to 2049: it gets the T. A date in ISO 8601's basic
// form, 20240105, gets its hyphens first
function parseIsoDate(given: string): number {
  const text = given.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
  return isIsoDate(ISO_DATE.exec(text))
    ? Date.parse(text.replace(" ", "T"))
    : NaN;
}

// Decimal text of a finite number: a sign, digits, a point and an exponent; hexadecimal, Infinity, '1e999' and blank
// text are no number here
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const textNumber = (text: string): Key =>
  numberKey(
    DECIMAL.test(text.trim()) && Number.isFinite(Number(text))
      ? Number(text)
      : NaN,
  );
const READERS: Readonly<Record<string, Reader>> = {
  number: (value) =>
    typeof value === "string"
      ? textNumber(value)
      : KINDS[typeof value] === NUMBER
        ? numberKey(value as number | bigint)
        : isNoNumber(value)
          ? EMPTY_KEY
          : undefined,
  // A number is the time in milliseconds, as `Date` reads one
  date: (value) =>
    value instanceof Date
      ? dateKey(value.getTime())
      : typeof value === "string"
        ? dateKey(parseIsoDate(value))
        : typeof value === "number"
          ? dateKey(value)
          : isNoNumber(value)
            ? EMPTY_KEY
            : undefined,
  // The text a cell shows; not a date's, which depends on the zone
  string: (value) =>
    (typeof value) in KINDS || isData(value)
      ? textKey(cellText(value))
      : undefined,
};

const order = (a: unknown, b: unknown): number =>
  // `a > b` made false (0, not 1) is equivalent in V8 and WebKit, whose sorts give the right order without it, as the
  // ranks compare in order; Firefox's does not, and LPAGE-02's browser rows (local.spec.ts) kill it there. Vitest
  // kills the line's other ConditionalExpression mutants
  // Stryker disable next-line ConditionalExpression: see above
  (a as number) < (b as number) ? -1 : (a as number) > (b as number) ? 1 : 0;

// Two texts by the collator, a piece of 1,000 to 1,040 characters at a time: over the start two texts share, Firefox's
// takes time that grows with the square of its length when no letter in it is without a mark. A text of up to 1,000
// characters is one piece. A longer one is cut before the first number that starts in the 40 characters after them, and
// a zero stands there for the number. Each text is cut by itself, never by what it is compared with, or three texts
// could each come before the next. A number of more than 40 digits, or a letter and its mark, can still be cut in two,
// and where one text has other zeros in front of an earlier number, the two are cut at different places
const NUMBER_START = /(?<=[^\p{Nd}\udc00-\udfff])\p{Nd}/u;
function cut(text: string): readonly [piece: string, rest: string] {
  // Not between the two units of one character
  const end = (text.codePointAt(1_039) ?? 0) > 0xffff ? 1_041 : 1_040;
  const at = text.slice(999, end).search(NUMBER_START);
  return at < 0
    ? [text.slice(0, end), text.slice(end)]
    : [`${text.slice(0, 999 + at)}0`, text.slice(999 + at)];
}
function compareTexts(
  a: string,
  b: string,
  collator: Intl.Collator,
  look: (weight: number) => void,
): number {
  let restA = a;
  let restB = b;
  while (Math.max(restA.length, restB.length) > 1_000) {
    look(16);
    const ofA = cut(restA);
    const ofB = cut(restB);
    const found = collator.compare(ofA[0], ofB[0]);
    if (found !== 0) return found;
    restA = ofA[1];
    restB = ofB[1];
  }
  // One piece each; a text made to be slow takes 0.1 ms a letter
  look(1 + (restA.length >> 6));
  return collator.compare(restA, restB);
}

function compareKeys(
  a: Key,
  b: Key,
  collator: Intl.Collator,
  look: (weight: number) => void,
): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return a[0] === STRING
    ? compareTexts(a[1] as string, b[1] as string, collator, look)
    : order(a[1], b[1]);
}

// One key per row, undefined where it could not be read, or a refusal naming the column, the kind and the first row holding it (LOCAL-10, PRD-S4)
export function sortKeys<Row>(
  source: Source<Row>,
  id: string,
  entry: LocalColumn<Row>,
): (Key | undefined)[] {
  const value = accessor(id, entry, ["sortValue", "value"]);
  const reader = entry.type === undefined ? ownKey : READERS[entry.type];
  return readEach(source, id, (row, index) => {
    const held = value(row, index);
    const key = isEmpty(held) ? EMPTY_KEY : reader(held);
    if (key === undefined)
      refuse(
        `The column id ${named(id)} cannot sort a value of kind ${typeof held} (row ${index})` +
          `${
            // Stryker disable next-line ConditionalExpression,EqualityOperator,StringLiteral: wording that no statement fixes
            entry.type === undefined ? "" : ` as type '${entry.type}'`
          }; give its entry a sortValue that returns a ` +
          // Stryker disable next-line StringLiteral: wording that no statement fixes
          `${entry.type ?? "number, bigint, boolean, date or string"}.`,
      );
    return key as Key;
  });
}

// Each row's rank in the column's ascending order; rows whose keys compare equal share a rank. A row that could not be
// read has an empty one's: `query.ts` puts it first
export function rankColumn(
  found: readonly (Key | undefined)[],
  collator: Intl.Collator,
  look: (weight: number) => void,
): Int32Array {
  const keys = found.map((key) => key ?? EMPTY_KEY);
  const ascending = keys
    .map((_, index) => index)
    .sort((a, b) => compareKeys(keys[a], keys[b], collator, look));
  const rank = new Int32Array(keys.length);
  for (let place = 1; place < ascending.length; place++) {
    const [before, at] = [ascending[place - 1], ascending[place]];
    rank[at] =
      compareKeys(keys[before], keys[at], collator, look) === 0
        ? rank[before]
        : place;
  }
  return rank;
}

// The positions of the rows in the sort's order: each entry orders the ties of the ones before it; rows tied on
// every entry keep the given order, reversed when the lead entry is descending (LOCAL-13, LOCAL-14)
export function sortedPositions(
  entries: readonly { readonly rank: Int32Array; readonly sign: number }[],
  count: number,
): Int32Array {
  const tie = entries[0].sign;
  const compare = (a: number, b: number): number => {
    for (const { rank, sign } of entries)
      // `/` for `*` is equivalent: the sign is 1 or -1 and the difference not 0
      // Stryker disable next-line ArithmeticOperator: see above
      if (rank[a] !== rank[b]) return sign * (rank[a] - rank[b]);
    // Stryker disable next-line ArithmeticOperator: `/` for `*` is equivalent, a and b are distinct positions
    return tie * (a - b);
  };
  return Int32Array.from({ length: count }, (_, index) => index).sort(compare);
}
