// The fault tables of validate.ts, validate-filters.ts and pager.ts: each lists its rows in the order of its spec table
// (RND-05, SORT-15, FILT-32, PAGE-16), and the first row whose test holds names the fault.

// A row of a fault table: the fault, and the test that finds it
type Check<Fault> = readonly [Fault, () => boolean];

// The fault of the first row whose test holds, in the table's order, or null when none does
export const firstFault = <Fault>(
  table: readonly Check<Fault>[],
): Fault | null => table.find(([, holds]) => holds())?.[0] ?? null;

export const hasDuplicate = (values: readonly unknown[]): boolean =>
  new Set(values).size !== values.length;

// A text that is not a string counts as empty: callers the type does not reach can pass one (RND-05, PAGE-16)
export const isEmpty = (text: unknown): boolean =>
  typeof text !== "string" || text.trim() === "";

// Whether a reader can see anything of a text: a letter, a number, a mark of punctuation or a symbol that is not one of
// the blank ones among them (an empty Braille cell, a note without a head, two blank hieroglyphs)
export const isSeen = (text: string): boolean =>
  /(?![\p{DI}\u2800\u{1d159}\u{13441}\u{13442}])[\p{L}\p{N}\p{P}\p{S}]/u.test(
    text,
  );

// A plain object, not null and not a list
export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// A plain object, of this window or another: what else holds its entries elsewhere (a Map, a promise not awaited, an
// object that inherits them, a class's `$state` fields) reads as a record without any, so its filters would count as none
export function isRecord(value: unknown): value is Record<string, unknown> {
  if (!isObject(value)) return false;
  const parent = Object.getPrototypeOf(value) as object | null;
  // Of all prototypes only the language's own, in each window, has this method itself
  return parent === null || Object.hasOwn(parent, "isPrototypeOf");
}

// An entry of the order as its type says: an object with a string id and a direction, asc or desc (SORT-15)
export const isSortEntry = (entry: unknown): boolean =>
  isObject(entry) &&
  typeof entry["id"] === "string" &&
  (entry["direction"] === "asc" || entry["direction"] === "desc");

// A sort as its type says: sort entries only, each column at most once, read index by index, so a hole is no entry
// (LOCAL-04, LOCAL-35)
export function isSortList(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++)
    if (!isSortEntry(value[index])) return false;
  return !hasDuplicate(value.map((entry: { id: string }) => entry.id));
}

// A whole number, 0 or more
export const isCount = (value: unknown): boolean =>
  Number.isSafeInteger(value) && (value as number) >= 0;

// A row id as RND-05 allows it: a string or a finite number
export const isRowId = (id: unknown): id is string | number =>
  typeof id === "string" || Number.isFinite(id);

// A row id's text form: two ids are the same row id when their keys are equal, so the number 1 and the string "1" are
// one id (the spec's Conventions)
export const rowKey = (id: string | number): string => String(id);
