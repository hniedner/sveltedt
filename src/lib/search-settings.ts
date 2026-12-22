// The search options' checks and the settings they read (#1736, #1737), shared by the table, which shows them, and
// the connection helper, which holds them; pure, and free of the helper's refusal texts, which the table's bundle
// does not need
import { isObject } from "./checks.js";
import type { DataTableSearchOption } from "./types.ts";

/** The search settings: each option's id with the value of one of its choices. */
export type SearchSettings = Readonly<Record<string, string>>;

// A text with a character that is not white space
const isWords = (value: unknown): boolean =>
  typeof value === "string" && value.trim() !== "";
// Whether a list's values (each read by `key`) are each found once
const allOnce = <T>(list: readonly T[], key: (item: T) => unknown): boolean =>
  new Set(list.map(key)).size === list.length;
// A choice as its type says: a text value and words
const isChoice = (choice: unknown): boolean =>
  isObject(choice) &&
  typeof choice["value"] === "string" &&
  isWords(choice["label"]);
// At least two choices, each as its type says, each value once
const isChoices = (choices: unknown): boolean =>
  Array.isArray(choices) &&
  choices.length >= 2 &&
  Array.from(choices).every(isChoice) &&
  allOnce(choices as { value: string }[], (choice) => choice.value);
// An option as its type says: a text id, words, and its choices
const isOption = (option: unknown): boolean =>
  isObject(option) &&
  typeof option["id"] === "string" &&
  isWords(option["label"]) &&
  isChoices(option["choices"]);

/**
 * Whether the options are as their type says: a list of options (a text id, words, two choices or more, each with a
 * text value and words, each value once), each id once.
 */
export const isOptions = (options: unknown): boolean =>
  Array.isArray(options) &&
  Array.from(options).every(isOption) &&
  allOnce(options as DataTableSearchOption[], (option) => option.id);

/** Whether `given` is settings as their type says: none (undefined or null), or a record of texts. */
export const isSettings = (given: unknown): boolean =>
  given == null ||
  (isObject(given) && Object.values(given).every((v) => typeof v === "string"));

// The value an option holds for `given`: the given value when it is one of the option's choices, else its first
const valueOf = (option: DataTableSearchOption, given: unknown): string =>
  option.choices.some((choice) => choice.value === given)
    ? (given as string)
    : option.choices[0].value;

/**
 * The settings `given` (as `isSettings` allows) reads as under `options`: every option's id with its value, the first
 * choice for an option given none or a value that is no choice of it, an entry naming no option dropped. Own keys
 * only, so an id such as `constructor` reads nothing inherited.
 */
export const settingsOf = (
  options: readonly DataTableSearchOption[],
  given: unknown,
): SearchSettings => {
  const record = (given ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    options.map((option) => [
      option.id,
      valueOf(
        option,
        Object.hasOwn(record, option.id) ? record[option.id] : undefined,
      ),
    ]),
  );
};
