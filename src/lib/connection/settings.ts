// The search settings the connection helper holds for its declared search options (#1736): the definitions'
// refusal, and a record of settings read against them. Pure: the helper decides when to hold and report the result.
import { isObject } from "../checks.js";
import { queryRefusal } from "../intents.js";
import type { DataTableSearchOption } from "../types.ts";

/** The search settings: each declared option's id with the value of one of its choices. */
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
 * The refusal of the declared options when they break their type: not a list, an option that is not as its type says
 * (an id, words, two choices or more, each with a value and words, each value once), or an id given twice.
 */
export function optionsRefusal(options: unknown): Error | undefined {
  if (
    Array.isArray(options) &&
    Array.from(options).every(isOption) &&
    allOnce(options as DataTableSearchOption[], (option) => option.id)
  )
    return undefined;
  return queryRefusal(
    "The search options are not a list of options with a text id, words and two choices or more, each id and each value of an option once.",
  );
}

// The value an option holds for `given`: the given value when it is one of the option's choices, else its first
const valueOf = (option: DataTableSearchOption, given: unknown): string =>
  option.choices.some((choice) => choice.value === given)
    ? (given as string)
    : option.choices[0].value;

/**
 * The settings `given` reads as under `options`: every option's id with its value, the first choice for an option
 * given none or a value that is no choice of it, an entry naming no option dropped; none given (undefined or null) is
 * every option at its first choice. A refusal when `given` breaks its type: not a record, or an entry that is not a
 * text. Read own keys only, so an id such as `constructor` reads nothing inherited.
 */
export function readSettings(
  options: readonly DataTableSearchOption[],
  given: unknown,
): SearchSettings | Error {
  const record = given ?? {};
  if (
    !isObject(record) ||
    !Object.values(record).every((v) => typeof v === "string")
  )
    return queryRefusal(
      "The query has a searchSettings its type does not allow.",
    );
  return Object.fromEntries(
    options.map((option) => [
      option.id,
      valueOf(
        option,
        Object.hasOwn(record, option.id) ? record[option.id] : undefined,
      ),
    ]),
  );
}

/** Whether two settings read under the same options hold the same values; both absent is the same too. */
export const sameSettings = (
  a: SearchSettings | undefined,
  b: SearchSettings | undefined,
): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What the helper holds of its search options at creation (#1736). */
export interface InitialSearch {
  /** The declared options; none when not given or refused. */
  readonly declared: readonly DataTableSearchOption[] | undefined;
  /** The refusal of the declared options, reported at mount: one, or none. */
  readonly refusedOptions: readonly Error[];
  /**
   * The initial query's settings as held: read under the options, every option at its first choice when refused (so
   * nothing that breaks the type is held, as CONN-54 holds a refused query as the empty one); none without options.
   */
  readonly settings: SearchSettings | undefined;
  /** The refusal of the initial query's settings. */
  readonly refused: Error | undefined;
  /** The settings a reset restores: the initial ones, or every option at its first choice when those were refused. */
  readonly reset: SearchSettings | undefined;
  /**
   * Whether reading changed a value given for a declared option (a value that is no choice of it): a first page the
   * server loaded under the given value then answers another query, and is dropped.
   */
  readonly changed: boolean;
}

// Nothing held: no options, or options refused
const none = (refusedOptions: readonly Error[]): InitialSearch => ({
  declared: undefined,
  refusedOptions,
  settings: undefined,
  refused: undefined,
  reset: undefined,
  changed: false,
});

// Whether `read` holds another value than `given` gives for one of its ids
const differs = (given: unknown, read: SearchSettings): boolean =>
  isObject(given) &&
  Object.keys(read).some(
    (id) => Object.hasOwn(given, id) && given[id] !== read[id],
  );

/** The search options `options` declares, and the initial query's settings `given` read under them. */
export function initialSearch(options: unknown, given: unknown): InitialSearch {
  if (options === undefined) return none([]);
  const refusal = optionsRefusal(options);
  if (refusal !== undefined) return none([refusal]);
  const declared = options as readonly DataTableSearchOption[];
  const read = readSettings(declared, given);
  if (read instanceof Error) {
    const defaults = readSettings(declared, undefined) as SearchSettings;
    return {
      declared,
      refusedOptions: [],
      settings: defaults,
      refused: read,
      reset: defaults,
      // Stryker disable next-line BooleanLiteral: equivalent, refused settings fail the table whether or not a given
      // page is kept: the mount reports the refusal and sends nothing either way
      changed: false,
    };
  }
  return {
    declared,
    refusedOptions: [],
    settings: read,
    refused: undefined,
    reset: read,
    changed: differs(given, read),
  };
}
