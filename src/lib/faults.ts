import { DEV } from "esm-env";
import type { PagerFault } from "./pager.ts";

// The codes checked after RND-05's column rows: RND-05's own row and answer faults (the status, the rows, the page
// position, the row ids), which a server answer most plausibly causes, then those of SORT-15, FILT-32, COL-25, SEL-10,
// CHILD-09, THEME-31, FTR-06, THEME-38, THEME-61 and STK-11. When one of these is the fault, the columns have passed
// RND-05's checks (id, label, content); the rows, their own sort, filter, class, alignment or footer settings, the
// column state, the selection, the child rows, the density, a variant or the sticky offset may be the fault. So the
// controls that read the columns (FILT-30) can still show. A new code of these groups goes in this array.
export const KEEPS_RESET = [
  "statusUnknown",
  "rowsNotList",
  "pageInfoInvalid",
  "rowIdEmpty",
  "rowIdDuplicate",
  "rowIdUnreadable",
  "sortableInvalid",
  "sortHandlerMissing",
  "sortInvalid",
  "sortColumnUnknown",
  "sortColumnNotSortable",
  "sortDirectionNotAllowed",
  "sortColumnDuplicate",
  "filterInvalid",
  "filterHandlerMissing",
  "filterStateInvalid",
  "searchInvalid",
  "searchOptionsInvalid",
  "searchSettingsInvalid",
  "searchSettingsHandlerMissing",
  "searchDelayInvalid",
  "maxLengthInvalid",
  "columnStateInvalid",
  "selectionInvalid",
  "detailInvalid",
  "classInvalid",
  "alignInvalid",
  "footerInvalid",
  "densityInvalid",
  "variantInvalid",
  "stickyTopInvalid",
] as const;

// The code of each fault of the table: RND-05's table, then SORT-15's, FILT-32's, COL-25's, SEL-10's, CHILD-09's,
// THEME-31's, FTR-06's, THEME-61's and STK-11's
export type TableFault =
  | "captionEmpty"
  | "regionLabelEmpty"
  | "noColumns"
  | "columnIdEmpty"
  | "columnIdDuplicate"
  | "columnLabelEmpty"
  | "columnLabelDuplicate"
  | "columnContentMissing"
  | (typeof KEEPS_RESET)[number];

// STK-10's warning, naming the ancestor whose overflow keeps the sticky header from sticking. For the developer, as the
// fault texts: behind DEV, so a production bundle holds no part of it (CON-14 proves it on the consumer's build)
export function stickyWarning(name: string): string {
  // Equivalent: the one caller (StickyHeader's STK-10 effect) returns on !DEV first, and CON-14 proves that a production
  // build holds none of the text. Under Vitest DEV is true, so `!DEV` made false is equivalent there too. The directive
  // masks by mutator, so it also hides `!DEV` made true, which STK-10's rows in sticky.test.ts still kill
  // Stryker disable next-line StringLiteral,ConditionalExpression: see above
  if (!DEV) return "";
  return `SvelteDT: the sticky header cannot stick inside ${name}, whose overflow is not visible or clip.`;
}

// The code of each fault of either component: the table's, then the pager's (PAGE-16)
type FaultCode = TableFault | PagerFault;

// The line of RND-17 for the table and of PAGE-41 for the pager; in development a table fault's text ends in its place
// (RND-05). The texts are for the developer: English only, no entry of `messages`, and none holds a value from the
// input (RND-09, PAGE-41). They sit behind DEV, so a production bundle drops them and keeps the code (CON-14 proves it
// on the consumer's build).
export function faultLine(code: FaultCode, place = ""): string {
  if (!DEV) return `SvelteDT: ${code}`;
  const texts: Record<FaultCode, string> = {
    captionEmpty: "Table caption must not be empty",
    regionLabelEmpty: "Table region label must not be empty",
    noColumns: "Table has no columns",
    columnIdEmpty: "A column id is empty",
    columnIdDuplicate: "Two columns share an id",
    columnLabelEmpty: "A column label is empty",
    columnLabelDuplicate: "Two columns share a label",
    columnContentMissing: "A column has no value and no cell",
    statusUnknown: "Table status is not known",
    rowsNotList: "Table has no list of rows",
    pageInfoInvalid: "The page position is not valid",
    rowIdEmpty: "A row id is empty",
    rowIdDuplicate: "Two rows share an id",
    rowIdUnreadable: "A row id could not be read",
    sortableInvalid:
      "A column's sortable must be a list of directions such as ['asc', 'desc']",
    sortHandlerMissing: "A sortable column has no onsort handler",
    sortInvalid: "The sort is not valid",
    sortColumnUnknown: "The sort names an unknown column",
    sortColumnNotSortable: "The sort names a column that cannot be sorted",
    sortDirectionNotAllowed:
      "The sort uses a direction a column does not allow",
    sortColumnDuplicate: "The sort names a column twice",
    filterInvalid: "A column filter is not valid",
    filterHandlerMissing: "A filter has no onfilters handler",
    filterStateInvalid: "An applied filter is not valid",
    searchInvalid: "The applied search is not valid",
    searchOptionsInvalid: "The search options are not valid",
    searchSettingsInvalid: "The applied search settings are not valid",
    searchSettingsHandlerMissing:
      "Search options are given without onsearchsettings",
    searchDelayInvalid: "The search delay is not a valid number",
    maxLengthInvalid: "The text length limit is not a valid number",
    classInvalid: "A class setting is not valid",
    alignInvalid: "A column alignment is not valid",
    footerInvalid: "A column footer is not valid",
    densityInvalid: "The density is not valid",
    variantInvalid: "A table variant setting is not valid",
    stickyTopInvalid: "The sticky top offset is not a valid number",
    columnStateInvalid: "The column state is not valid",
    selectionInvalid: "The row selection is not valid",
    detailInvalid: "The row details are not valid",
    totalInvalid: "The row total is not a valid number",
    offsetInvalid: "The page offset is not a valid number",
    limitInvalid: "The page size is not a valid number",
    labelEmpty: "Pager label must not be empty",
    sizesInvalid: "The page sizes are not valid",
    limitNotInSizes: "The page size is not one of the offered sizes",
    pageHandlerMissing: "The pager has no onpage handler",
    sizeHandlerMissing: "The page-size select has no onsize handler",
    unfilteredTotalInvalid: "The unfiltered row total is not a valid number",
  };
  return `SvelteDT: ${code}: ${texts[code]}${place === "" ? "" : `: ${place}`}.`;
}
