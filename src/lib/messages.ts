import type {
  DataTableMessages,
  PageSizeMessages,
  PaginationMessages,
} from "./types.ts";

// Numbers group the English way whatever the runtime's locale (I18N-01)
const number = new Intl.NumberFormat("en-US");

// The pager's information line, which the table's live count also says (PAGE-37, PAGE-38, A11Y-53)
const info: PaginationMessages["info"] = ({ first, last, total }) =>
  `Showing ${number.format(first)} to ${number.format(last)} of ${number.format(total)} ${total === 1 ? "row" : "rows"}`;
const infoFiltered: PaginationMessages["infoFiltered"] = (total) =>
  `(filtered from ${number.format(total)} total ${total === 1 ? "row" : "rows"})`;

// The English default of every fixed word the table shows or announces (RND-06, SORT-17). The alert texts hold no
// value taken from the input (RND-09).
export const defaultMessages: DataTableMessages = {
  loading: "Loading data…",
  failed: "The data could not be loaded.",
  empty: "No data.",
  noMatch: "No matching rows.",
  emptyPage: "No rows on this page.",
  stopped: "Loading stopped",
  unreadable: "Not readable",
  unreadableRow:
    "The row above could not be read for this search, filter or sort.",
  stillLoading: "Still loading",
  cancel: "Cancel",
  retry: "Try again",
  rowCount: (count) =>
    `${number.format(count)} ${count === 1 ? "row" : "rows"} displayed`,
  info,
  infoFiltered,
  invalidInput: "This table cannot be shown.",
  sortableHint: "Column names that are buttons sort the table.",
  emptyOption: "(empty)",
  filterButton: (label) => `Filter ${label}`,
  filterDialog: (label) => `${label} filter`,
  filterText: (label) => `Filter ${label} text`,
  findOptions: (label) => `Find ${label} options`,
  noOptions: "No options match.",
  badgeText: ({ label, text }) => `${label}: contains “${text}”`,
  badgeOptions: ({ label, options }) => `${label}: ${options.join(", ")}`,
  clearFilter: (words) => `Clear filter ${words}`,
  hiddenColumn: (label) => `${label} (hidden column)`,
  clearFilters: "Clear column filters",
  reset: "Reset table",
  columns: "Columns",
  moveEarlier: "Move earlier",
  moveLater: "Move later",
  moveToStart: "Move to start",
  moveToEnd: "Move to end",
  columnMore: "More actions",
  findColumns: "Find columns",
  noColumns: "No columns match.",
  columnMoved: ({ label, position, count }) =>
    `${label} moved to position ${number.format(position)} of ${number.format(count)}`,
  columnResized: ({ label, width }) =>
    `${label} width ${number.format(width)} pixels`,
  columnWidth: (label) => `${label} width`,
  columnWidthValue: (width) => number.format(width),
  narrower: "Narrower",
  wider: "Wider",
  searchLabel: "Search",
  // None by default: a placeholder is the application's hint for its own data (FILT-71)
  searchPlaceholder: "",
  pressEnter: "Press Enter to apply.",
  textHiddenCharacter:
    "The text contains a hidden character, often from pasted text. Clear the field and type the text again.",
  textTooLong: (maxLength) =>
    `Use at most ${number.format(maxLength)} characters.`,
  sortRank: (rank) => String(rank),
  sortDescription: ({ direction, rank, multiSort }) => {
    const hint = (what: string) =>
      multiSort
        ? `Shift+click, Shift+Enter or Shift+Space ${what} the sort.`
        : "";
    if (direction === null) return hint("adds this column to");
    const words = direction === "asc" ? "ascending" : "descending";
    return `sorted ${words}${rank === null ? "" : `, priority ${rank}`}. ${hint("changes only this column in")}`.trim();
  },
  sortSummary: ({ entries }) =>
    `Sort: ${entries
      .map(
        ({ displayLabel, direction }) =>
          `${displayLabel} ${direction === "asc" ? "ascending" : "descending"}`,
      )
      .join(", then ")}`,
  selectPage: "Select all rows on this page",
  detailsColumn: "Details",
  skipTable: "Skip past table",
  endOfTable: "End of table",
};

// Their own, not read from the pager's words, so a bundle without `PageSize` holds nothing of it
const sizeLabel = "rows per page";
const sizeOption = (size: number): string => number.format(size);

// The pager's English words, the information line's included (PAGE-37, PAGE-38), and the alert text of PAGE-16
export const defaultPagerMessages: PaginationMessages = {
  firstPage: "First page",
  previousPage: "Previous page",
  nextPage: "Next page",
  lastPage: "Last page",
  pageLabel: (page) => `Page ${number.format(page)}`,
  pageNumber: (page) => number.format(page),
  sizeLabel,
  sizeOption,
  info,
  infoFiltered,
  invalidInput: "Page navigation cannot be shown.",
};

// PageSize's words: the pager's label and options, and an alert text of its own that names the select (PAGE-43)
export const defaultPageSizeMessages: PageSizeMessages = {
  sizeLabel,
  sizeOption,
  invalidInput: "Rows per page cannot be shown.",
};

type Call = (...args: unknown[]) => unknown;

// The defaults with each given entry that is one of the defaults' own keys, of its default's type and not a blank
// text; an undefined, null, wrongly typed or blank entry keeps the default (RND-06, PAGE-19). A given function's call
// that returns no text (undefined, null, not a text) takes that call's default, so no "undefined" is shown; an empty
// text is the consumer's choice for display text, never for a name (SHOWN)
export function mergeMessages<Words extends object>(
  defaults: Words,
  given: Partial<Words> | undefined,
): Words {
  // The message functions whose text is only shown, so an empty one is the consumer's choice. Any other's becomes an
  // accessible name (an aria-label, a field's label, an option's text) or a control's or an alert's only text (a
  // badge's, a page button's, the column a badge or the sort summary names, the too-long alert): an empty name breaks
  // WCAG 4.1.2, an empty label 2.5.3 and an empty alert says nothing, so for them an empty or blank call takes the
  // default too (RND-06, PAGE-19)
  const SHOWN: ReadonlySet<string> = new Set([
    "rowCount",
    "info",
    "infoFiltered",
    "columnMoved",
    "columnResized",
    "sortRank",
    "sortDescription",
    "sortSummary",
  ]);
  // Whether a word is a text with something in it
  const said = (word: unknown): word is string =>
    typeof word === "string" && word.trim() !== "";
  // A given message function whose call takes `english`'s text when it gives no text, or an empty one for a name
  function guarded(key: string, own: Call, english: Call): Call {
    const kept = SHOWN.has(key)
      ? (text: unknown): text is string => typeof text === "string"
      : said;
    return (...args) => {
      const text = own(...args);
      return kept(text) ? text : english(...args);
    };
  }
  const taken = Object.entries(given ?? {}).flatMap(([key, word]) => {
    // A key the defaults lack (an inherited name such as __proto__ in untyped data) is not taken; nothing reads one,
    // so dropping this line changes no output
    // Stryker disable next-line ConditionalExpression,BooleanLiteral,ArrayDeclaration: equivalent, see above
    if (!Object.hasOwn(defaults, key)) return [];
    const fallback: unknown = defaults[key as keyof Words];
    if (typeof word !== typeof fallback) return [];
    if (typeof word === "string") return said(word) ? [[key, word]] : [];
    // Every default is a text or a function, so a word of its type that is no text is a function
    return [[key, guarded(key, word as Call, fallback as Call)]];
  });
  return { ...defaults, ...(Object.fromEntries(taken) as Partial<Words>) };
}
