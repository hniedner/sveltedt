// The checks of createLocalQuery's options (LOCAL-19, LOCAL-60), and the table columns read once
import { isObject } from "../checks.ts";
import { named } from "../client-text.ts";
import type { LocalColumn, LocalQueryOptions } from "./query.ts";
import { refuse } from "./refusals.ts";
import type { Callback, Shown } from "./values.ts";

// A well-formed BCP 47 tag: Intl reads it, where a malformed one makes it throw (for a string, only a RangeError, by
// ECMA-402); whether a collator supports it is the order's to find
function isLocale(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    Intl.getCanonicalLocales(value);
  } catch {
    return false;
  }
  return true;
}

const isFunction = (value: unknown): boolean => typeof value === "function";
const TYPES: readonly unknown[] = ["string", "number", "date"];

// Each field of a column entry that the order reads: its check and the words of a refusal (LOCAL-19)
const ENTRY_FIELDS: readonly (readonly [
  keyof LocalColumn<unknown>,
  (value: unknown) => boolean,
  string,
])[] = [
  [
    "value",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "sortValue",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "filterValue",
    isFunction,
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "a function",
  ],
  [
    "type",
    (value) => TYPES.includes(value),
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "'string', 'number' or 'date'",
  ],
  [
    "searchable",
    (value) => typeof value === "boolean",
    // Stryker disable next-line StringLiteral: wording that no statement fixes
    "true or false",
  ],
];

function checkEntry(id: string, entry: unknown): void {
  if (!isObject(entry))
    refuse(
      `The column map entry of the column id ${named(id)} must be an object.`,
    );
  for (const [field, check, words] of ENTRY_FIELDS) {
    const value = (entry as Readonly<Record<string, unknown>>)[field];
    if (value !== undefined && !check(value))
      refuse(`The ${field} of the column id ${named(id)} must be ${words}.`);
  }
}

function checkRows(rows: unknown): void {
  if (!Array.isArray(rows)) refuse("The option rows must be a list.");
  const index = (rows as unknown[]).findIndex(
    (row) => typeof row !== "object" || row === null,
  );
  if (index !== -1)
    refuse(`The option rows must hold row objects; row ${index} does not.`);
}

export function checkOptions<Row>(options: LocalQueryOptions<Row>): void {
  checkRows(options.rows);
  if (!isObject(options.columns))
    refuse(
      "The option columns must be an object of column entries by column id.",
    );
  for (const id of Object.keys(options.columns))
    checkEntry(id, options.columns[id]);
  checkLocale(options.locale);
  checkMaxTime(options.maxTime);
}

// Each item's id and value read once, so what is searched is what was checked: a list of objects (a hole is none),
// each with a text id and a value that is a function or absent, no id twice; other keys ignored (LOCAL-60). The table
// columns with a value, by id
export function readTableColumns<Row>(list: unknown): Shown<Row> {
  const shown = new Map<string, Callback<Row>>();
  if (list === undefined) return shown;
  if (!Array.isArray(list))
    refuse("The option tableColumns must be a list of the table's columns.");
  const seen = new Map<string, number>();
  for (let index = 0; index < (list as unknown[]).length; index++) {
    const [id, value] = readItem((list as unknown[])[index], index);
    once(seen, id, index);
    if (value !== undefined) shown.set(id, value as Callback<Row>);
  }
  return shown;
}

// Notes the id's item, or refuses an id an earlier item gave
function once(seen: Map<string, number>, id: string, index: number): void {
  const first = seen.get(id);
  if (first !== undefined)
    refuse(
      `The option tableColumns names one column id in items ${first} and ${index}.`,
    );
  seen.set(id, index);
}

function readItem(item: unknown, index: number): [string, unknown] {
  const [id, value] = isObject(item) ? [item.id, item.value] : [];
  if (typeof id !== "string" || (value !== undefined && !isFunction(value)))
    refuse(
      `The option tableColumns must hold objects with a text id and a value function or none; item ${index} does not.`,
    );
  return [id as string, value];
}

function checkLocale(locale: unknown): void {
  if (!isLocale(locale))
    refuse("The option locale must be a BCP 47 language tag.");
  // An unsupported locale would order by the host's own without a word (LOCAL-12)
  if (Intl.Collator.supportedLocalesOf(locale as string).length === 0)
    refuse(
      "The option locale names a language that this host's Intl.Collator does not support.",
    );
}

function checkMaxTime(maxTime: unknown): void {
  // NaN is not above 0 either
  if (maxTime !== undefined && !(typeof maxTime === "number" && maxTime > 0))
    refuse("The option maxTime must be a number of milliseconds above 0.");
}
