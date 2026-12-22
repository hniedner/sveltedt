// The search settings the connection helper holds for its declared search options (#1736): the definitions'
// refusal, and a record of settings read against them. Pure: the helper decides when to hold and report the result.
import { isObject } from "../checks.js";
import { queryRefusal } from "../intents.js";
import { isOptions, isSettings, settingsOf } from "../search-settings.js";
import type { SearchSettings } from "../search-settings.ts";
import type { DataTableSearchOption } from "../types.ts";

export type { SearchSettings } from "../search-settings.ts";

/**
 * The refusal of the declared options when they break their type: not a list, an option that is not as its type says
 * (an id, words, two choices or more, each with a value and words, each value once), or an id given twice.
 */
export const optionsRefusal = (options: unknown): Error | undefined =>
  isOptions(options)
    ? undefined
    : queryRefusal(
        "The search options are not a list of options with a text id, words and two choices or more, each id and each value of an option once.",
      );

/**
 * The settings `given` reads as under `options` (`settingsOf`), or a refusal when `given` breaks its type: not a
 * record, or an entry that is not a text; none given (undefined or null) is every option at its first choice.
 */
export const readSettings = (
  options: readonly DataTableSearchOption[],
  given: unknown,
): SearchSettings | Error =>
  isSettings(given)
    ? settingsOf(options, given)
    : queryRefusal("The query has a searchSettings its type does not allow.");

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
