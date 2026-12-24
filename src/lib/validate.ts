import { DEV } from "esm-env";
import {
  firstFault,
  hasDuplicate,
  isEmpty,
  isObject,
  isRowId,
  isSortEntry,
  rowKey,
} from "./checks.js";
import { faultLine, type TableFault } from "./faults.js";
import { pageInfoValid } from "./pager.js";
import {
  filterFault,
  filterInvalid,
  hasFilter,
  searchFault,
} from "./validate-filters.js";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSelection,
  DataTableStatus,
} from "./types.ts";

// undefined never reaches here: DataTable.svelte defaults status to 'ready' first; null does, and is refused (RND-05)
// Listed as the keys of a Record over the union, so a status added to the type and missing here fails to compile
// Stryker disable BooleanLiteral: equivalent, only the keys are read
const STATUSES: readonly unknown[] = Object.keys({
  loading: true,
  ready: true,
  failed: true,
  stopped: true,
} satisfies Record<DataTableStatus, true>);
// Stryker restore BooleanLiteral

// No type guard on purpose: Array.isArray would widen a readonly array to any[]
const isList = (value: unknown): boolean => Array.isArray(value);

// The fields of a column the shared tests below read, as unknown where a caller the types do not reach can pass anything;
// a column of any row type fits
interface Column {
  readonly id: string;
  readonly label: string;
  readonly value?: unknown;
  readonly cell?: unknown;
  readonly sortable?: unknown;
}

// The tests of RND-05's column rows, each for one column; validateTable asks whether a column fails, faultPlace which
// is the first. A column that is not an object has no id (RND-05); a cell snippet is a function too
const idEmpty = (column: Column): boolean =>
  isEmpty((column as Partial<Column> | null)?.id);
const labelEmpty = (column: Column): boolean => isEmpty(column.label);
const contentMissing = (column: Column): boolean =>
  typeof column.value !== "function" && typeof column.cell !== "function";

/**
 * The row-wise checks of the same input: `rowFault`, and for `hooks` `rowClassInvalid` or `cellClassInvalid`. The table
 * keeps each in a `$derived` of its own, so a change that only another check reads (a press on a row's box reads the
 * selection, `rowClass` the application's state) does not call `getRowId` or a class hook for every row again.
 */
export interface CachedChecks {
  readonly rows: () => TableFault | null;
  readonly hooks: () => boolean;
}

// What the checks read beside the props: the status with its default, the word for an empty option, and the row-wise
// checks
interface TableChecks {
  readonly status: unknown;
  readonly emptyOption: string;
  readonly cached: CachedChecks;
}

// The code of the first fault, in the order of RND-05's table, SORT-15's, FILT-32's, COL-25's, SEL-10's, CHILD-09's,
// THEME-31's, FTR-06's, THEME-61's and then STK-11's, or null when the input is valid
//
// `input` is the table's props, read one by one, so the table's $derived runs again only for a prop that a check read:
// a copy of them all would call the selection's functions and `detailName` for every row at each change of `busy`
export function validateTable<Row>(
  input: DataTableProps<Row>,
  { status, emptyOption, cached }: TableChecks,
): TableFault | null {
  const { rows, columns, caption, regionLabel } = input;
  // The sort faults come after every fault of RND-05's table (SORT-15), the filter faults after those (FILT-32)
  return (
    firstFault<TableFault>([
      ["captionEmpty", () => isEmpty(caption)],
      ["regionLabelEmpty", () => isEmpty(regionLabel)],
      ["noColumns", () => !isList(columns) || columns.length === 0],
      // Array.from reads a hole, which `some` skips, as undefined: no column, as null is
      ["columnIdEmpty", () => Array.from(columns).some(idEmpty)],
      [
        "columnIdDuplicate",
        () => hasDuplicate(columns.map((column) => column.id)),
      ],
      ["columnLabelEmpty", () => columns.some(labelEmpty)],
      // Every label is a string here: isEmpty above refused the rest
      [
        "columnLabelDuplicate",
        () => hasDuplicate(columns.map((column) => column.label.trim())),
      ],
      ["columnContentMissing", () => columns.some(contentMissing)],
      ["statusUnknown", () => !STATUSES.includes(status)],
      // Only with status ready are rows that are not a list a fault; with loading, failed or stopped they are not
      // (STATE-08, STATE-22), and a sort fault still counts
      ["rowsNotList", () => !isList(rows) && status === "ready"],
      // Null or undefined is not given
      [
        "pageInfoInvalid",
        () => input.pageInfo != null && !pageInfoValid(input.pageInfo),
      ],
    ]) ??
    cached.rows() ??
    propFault(input, emptyOption, cached.hooks)
  );
}

// The faults of the props after RND-05's table, each group after the one before
const propFault = <Row>(
  input: DataTableProps<Row>,
  emptyOption: string,
  hooks: CachedChecks["hooks"],
): TableFault | null =>
  sortFault(input.columns, input.sort, input.onsort) ??
  filterFault(input, emptyOption) ??
  searchFault(input) ??
  stateFault(input) ??
  layoutFault(input, hooks);

// The look's faults (THEME-31, FTR-06, THEME-61), then the sticky offset's (STK-11): an offset that is no finite
// number of 0 or more would place the header where it hides rows; null or undefined is the default
const layoutFault = <Row>(
  input: DataTableProps<Row>,
  hooks: CachedChecks["hooks"],
): TableFault | null => {
  const top = input.stickyTop;
  return (
    styleFault(input, hooks) ??
    (top == null || (Number.isFinite(top) && top >= 0)
      ? null
      : "stickyTopInvalid")
  );
};

// The faults of the state the application keeps for the table: the column state's (COL-25), then the selection's
// (SEL-10), then the child rows' (CHILD-09)
const stateFault = <Row>(input: DataTableProps<Row>): TableFault | null =>
  columnStateFault(input.columnState) ??
  rowSelectionFault(input) ??
  detailFault(input);

// Whether a list has a hole (`[, 'a']`, plain JavaScript): `filter` skips holes, so it keeps fewer entries
const holed = (list: readonly unknown[]): boolean =>
  list.filter(() => true).length !== list.length;

// COL-25: the column state given and not an object, `hidden` not a list or holding a hole, `order` given and not a
// list, `widths` given and not an object: a wrong shape (a hole in `hidden` names nothing, and a chooser press would
// pass it back as undefined). Null is no state, no order and no widths; content that no longer fits the columns (an
// id that names no column, one named twice, every column hidden) is no fault, the table normalises it
function columnStateFault(columnState: unknown): TableFault | null {
  if (!given(columnState)) return null;
  const state = isObject(columnState) ? columnState : {};
  const { hidden, order, widths } = state;
  return firstFault<TableFault>([
    [
      "columnStateInvalid",
      () =>
        !isObject(columnState) || !isList(hidden) || holed(hidden as unknown[]),
    ],
    ["columnStateInvalid", () => given(order) && !isList(order)],
    ["columnStateInvalid", () => given(widths) && !isObject(widths)],
  ]);
}

// SEL-10: a selection given that is not an object with `isSelected` and `name` functions, with an `isSelectable` given
// that is not a function, or given without both callbacks; then a fault of `rowsNamed`, which calls `isSelectable` as
// well. Null and undefined are no selection, and no `isSelectable`
function rowSelectionFault<Row>(input: DataTableProps<Row>): TableFault | null {
  const { selection } = input;
  if (!given(selection)) return null;
  if (!selectionShaped(selection, input)) return "selectionInvalid";
  return rowsNamed(input.rows, (row) => {
    selection.isSelected({ row });
    selection.isSelectable?.({ row });
    return selection.name({ row });
  })
    ? null
    : "selectionInvalid";
}

// The shape SEL-10 asks of a given selection: an object with both functions and an `isSelectable` that is a function
// or not given, passed with both callbacks
const selectionShaped = <Row>(
  selection: unknown,
  { onselectrow, onselectpage }: DataTableProps<Row>,
): selection is DataTableSelection<Row> =>
  isObject(selection) &&
  functions(selection.isSelected, selection.name, onselectrow, onselectpage) &&
  (!given(selection.isSelectable) || functions(selection.isSelectable));

// CHILD-09: `expanded` given and not a list of row ids; `detail` given and not a function, or given without both
// functions, or with a fault of `rowsNamed`. Null and undefined are no list and no detail; `detailName` is read only
// with `detail`, and an id on no row of the page is no fault
function detailFault<Row>(input: DataTableProps<Row>): TableFault | null {
  const { detail, detailName, expanded } = input;
  const named = (): boolean =>
    typeof detailName === "function" &&
    rowsNamed(input.rows, (row) => detailName({ row }));
  return firstFault<TableFault>([
    [
      "detailInvalid",
      () =>
        given(expanded) &&
        // Array.from reads a hole, which `every` skips, as undefined: no row id
        !(isList(expanded) && Array.from(expanded as unknown[]).every(isRowId)),
    ],
    [
      "detailInvalid",
      () => given(detail) && !(functions(detail, input.onexpand) && named()),
    ],
  ]);
}

const functions = (...values: unknown[]): boolean =>
  values.every((value) => typeof value === "function");

// For each row given, the name `nameOf` reads (a box's, SEL-10, or a details button's, CHILD-09) is a text with a
// character and no call throws. Run before the markup, as THEME-56's hooks, so a throw never reaches it. `rows` may be
// left out while not ready (STATE-08); rows given then are read as RND-05 reads their ids
function rowsNamed<Row>(
  rows: DataTableProps<Row>["rows"],
  nameOf: (row: Row) => unknown,
): boolean {
  if (!isList(rows)) return true;
  try {
    // The catch's block emptied returns undefined, which both callers read as false; this range holds only that
    // block (a directive must lead a statement, and none starts on the catch's line)
    // Stryker disable BlockStatement: equivalent, see above
    return rows.every((row) => !isEmpty(nameOf(row)));
  } catch {
    return false;
  }
}

// Stryker restore BlockStatement
// As STATUSES, held to the type of a column's align
// Stryker disable BooleanLiteral: equivalent, only the keys are read
const ALIGNS: readonly unknown[] = Object.keys({
  start: true,
  center: true,
  end: true,
} satisfies Record<NonNullable<DataTableColumn<unknown>["align"]>, true>);
// Stryker restore BooleanLiteral
// A setting given as undefined or null counts as not given (the class hooks and the tokens)
const given = <T>(value: T): value is NonNullable<T> =>
  value !== undefined && value !== null;

const notClass = (value: unknown): boolean =>
  given(value) && typeof value !== "string";

// THEME-56: a class hook given that is not a function, or, for the rows a ready table shows, a call that throws or
// returns anything but a text, undefined or null. A hook that writes state throws too (Svelte's state_unsafe_mutation,
// since the table runs this check in a $derived). Running before the markup, it keeps a hook that throws from reaching
// it; a hook that answers differently on a second call is outside the contract ("must only read"). `some` stops at the
// first bad call; the check runs again when what that call read changes, and then reads the rest. A ready table's rows
// are a list here: `validateTable` reports `rowsNotList` first
function hookInvalid<Row, Hook>(
  hook: Hook | null | undefined,
  { rows, status }: Pick<DataTableProps<Row>, "rows" | "status">,
  badFor: (hook: Hook, row: Row) => boolean,
): boolean {
  if (!given(hook)) return false;
  if (typeof hook !== "function") return true;
  try {
    return status === "ready" && rows.some((row) => badFor(hook, row));
  } catch {
    return true;
  }
}

/** Whether `rowClass` breaks THEME-56, called for each shown row. */
export const rowClassInvalid = <Row>(
  input: Pick<DataTableProps<Row>, "rows" | "status" | "rowClass">,
): boolean =>
  hookInvalid(input.rowClass, input, (rowClass, row) =>
    notClass(rowClass({ row })),
  );

/**
 * Whether `cellClass` breaks THEME-56, called for each drawn cell. A hidden column's cells are not drawn, so it is not
 * called for them (THEME-28): `hidden` is the table's own list of the hidden ids, as the markup reads it.
 */
export const cellClassInvalid = <Row>(
  input: Pick<
    DataTableProps<Row>,
    "rows" | "columns" | "status" | "cellClass"
  > & { readonly hidden: readonly string[] },
): boolean =>
  hookInvalid(input.cellClass, input, (cellClass, row) =>
    input.columns.some(
      (column) =>
        !input.hidden.includes(column.id) &&
        notClass(cellClass({ row, column })),
    ),
  );

// THEME-31's faults, with THEME-56's as classInvalid, then FTR-06's: a footer given and neither text nor a snippet (no
// place, as alignInvalid), then THEME-61's: `striped` or `hover` given and not a boolean, then THEME-38's: a density
// given and not 'normal' or 'compact', then `cellBorders`, `orderColumn` or `stickyHeader` given and not a boolean (one
// variantInvalid row). Null and undefined are the default.
// They stay after SORT-15's, FILT-32's and the search's; COL-25's, SEL-10's and CHILD-09's go before this call
// (THEME-55).
function styleFault<Row>(
  input: DataTableProps<Row>,
  hooks: CachedChecks["hooks"],
): TableFault | null {
  const {
    columns,
    striped,
    hover,
    cellBorders,
    orderColumn,
    stickyHeader,
    density,
  } = input;
  const notText = (value: unknown): boolean =>
    given(value) && typeof value !== "string";
  const notBoolean = (value: unknown): boolean =>
    given(value) && typeof value !== "boolean";
  return firstFault<TableFault>([
    [
      "classInvalid",
      () =>
        columns.some(
          (column) => notText(column.class) || notText(column.headerClass),
        ) || hooks(),
    ],
    [
      "alignInvalid",
      () =>
        columns.some(
          (column) => given(column.align) && !ALIGNS.includes(column.align),
        ),
    ],
    [
      "footerInvalid",
      () =>
        columns.some(
          (column) =>
            notText(column.footer) && typeof column.footer !== "function",
        ),
    ],
    ["variantInvalid", () => [striped, hover].some(notBoolean)],
    [
      "densityInvalid",
      () => given(density) && density !== "normal" && density !== "compact",
    ],
    [
      "variantInvalid",
      () => [cellBorders, orderColumn, stickyHeader].some(notBoolean),
    ],
  ]);
}

// A row's id in its text form, so the number 1 and the string "1" are one id; null when it cannot be read
function readId<Row>(
  getRowId: (context: { readonly row: Row }) => unknown,
  row: Row,
): string | null {
  try {
    const id: unknown = getRowId({ row });
    return isRowId(id) ? rowKey(id) : null;
  } catch {
    return null;
  }
}

// An unreadable row id is reported last: an empty or shared id in another row comes first in RND-05's table. Rows
// that are not a list have no ids to check.
export function rowFault<Row>(
  rows: readonly Row[],
  getRowId: (context: { readonly row: Row }) => unknown,
): TableFault | null {
  if (!isList(rows)) return null;
  const ids = Array.from(rows, (row) => readId(getRowId, row));
  const read = ids.filter((id) => id !== null);
  return firstFault<TableFault>([
    ["rowIdEmpty", () => read.some(isEmpty)],
    ["rowIdDuplicate", () => hasDuplicate(read)],
    ["rowIdUnreadable", () => read.length < ids.length],
  ]);
}

// A sortable given as null is not sortable, as left out (SORT-15)
const isSortable = (column: Column): boolean =>
  (column.sortable ?? undefined) !== undefined;

// A sortable column whose directions are no list, none, one other than asc and desc, or one twice: a direction named
// twice would make a press repeat it, and the column would never leave the order
function sortableInvalid(column: Column): boolean {
  const sortable: unknown = column.sortable;
  return (
    isSortable(column) &&
    (!isList(sortable) ||
      (sortable as unknown[]).length === 0 ||
      (sortable as unknown[]).some((d) => d !== "asc" && d !== "desc") ||
      hasDuplicate(sortable as unknown[]))
  );
}

// The first row of SORT-15's table that applies; each row is checked across all columns or entries before the next
function sortFault<Row>(
  columns: DataTableProps<Row>["columns"],
  sort: DataTableProps<Row>["sort"],
  onsort: DataTableProps<Row>["onsort"],
): TableFault | null {
  const order = sort ?? [];
  const columnOf = (id: string) => columns.find((column) => column.id === id);
  return firstFault<TableFault>([
    ["sortableInvalid", () => columns.some(sortableInvalid)],
    [
      "sortHandlerMissing",
      () => columns.some(isSortable) && typeof onsort !== "function",
    ],
    [
      "sortInvalid",
      () =>
        sort != null &&
        // Array.from reads a hole, which `every` skips, as undefined: no entry, as null is
        (!isList(sort) || !Array.from(sort as unknown[]).every(isSortEntry)),
    ],
    ["sortColumnUnknown", () => order.some((entry) => !columnOf(entry.id))],
    // Stryker disable OptionalChaining: the row above leaves every entry a known column, the next row a sortable one
    [
      "sortColumnNotSortable",
      () => order.some((entry) => !columnOf(entry.id)?.sortable),
    ],
    [
      "sortDirectionNotAllowed",
      () =>
        order.some(
          (entry) => !columnOf(entry.id)?.sortable?.includes(entry.direction),
        ),
    ],
    // Stryker restore OptionalChaining
    ["sortColumnDuplicate", () => hasDuplicate(order.map((entry) => entry.id))],
  ]);
}

// The place of RND-05 for RND-17's development line: the indexes of the column or row the fault lies in, the first
// that fails its row's test, or for two that share an id or a label the first pair; "" for a fault with no place.
// Never an id or a value (RND-09). Called only for the fault validateTable found, so the lists it reads are lists
export function faultPlace<Row>(
  fault: TableFault,
  input: Pick<DataTableProps<Row>, "columns" | "rows" | "getRowId" | "filters">,
  emptyOption: string,
): string {
  const { columns, rows, getRowId, filters } = input;
  const ids = (): (string | null)[] =>
    Array.from(rows, (row) => readId(getRowId, row));
  const column = (fails: (column: Column) => boolean): string =>
    at("columns", [columns.findIndex(fails)]);
  const places: Partial<Record<TableFault, () => string>> = {
    columnIdEmpty: () => column(idEmpty),
    columnIdDuplicate: () =>
      at("columns", firstPair(columns.map((each) => each.id))),
    columnLabelEmpty: () => column(labelEmpty),
    columnLabelDuplicate: () =>
      at("columns", firstPair(columns.map((each) => each.label.trim()))),
    columnContentMissing: () => column(contentMissing),
    rowIdEmpty: () =>
      at("rows", [ids().findIndex((id) => id !== null && isEmpty(id))]),
    rowIdDuplicate: () => at("rows", firstPair(ids())),
    rowIdUnreadable: () => at("rows", [ids().indexOf(null)]),
    sortableInvalid: () => column(sortableInvalid),
    sortHandlerMissing: () => column(isSortable),
    filterInvalid: () => column(filterInvalid(emptyOption)),
    filterHandlerMissing: () => column(hasFilter(filters)),
  };
  return places[fault]?.() ?? "";
}

// RND-17's line for the table: faultPlace runs in development only, so a production bundle drops it with the texts.
// Here, not in faults.ts, which the filter helpers import: there it would bring this module into their bundles. The
// production place is never read, since faultLine writes the code alone there. The range holds only this statement,
// whose one string is that place (a directive must lead a statement, and none starts on its line)
// Stryker disable StringLiteral: equivalent, see above
export const tableFaultLine = <Row>(
  code: TableFault,
  input: Parameters<typeof faultPlace<Row>>[1],
  emptyOption: string,
): string => faultLine(code, DEV ? faultPlace(code, input, emptyOption) : "");
// Stryker restore StringLiteral

// `columns[1] and columns[2]`
const at = (list: string, indexes: readonly number[]): string =>
  indexes.map((index) => `${list}[${index}]`).join(" and ");

// The first index whose key an earlier index has, and that earlier one; a null key (an unreadable row id) is skipped.
// It runs only for a duplicate fault, which hasDuplicate found among the same keys (a Set compares them as this Map
// does), so a pair is always found
function firstPair(keys: readonly unknown[]): number[] {
  const seen = new Map<unknown, number>();
  for (const [index, key] of keys.entries()) {
    const earlier = seen.get(key);
    if (earlier !== undefined) return [earlier, index];
    if (key !== null) seen.set(key, index);
  }
  // Stryker disable next-line ArrayDeclaration: unreachable, see above
  return [];
}
