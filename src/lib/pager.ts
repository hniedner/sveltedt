import type {
  DataTablePageInfo,
  PageSizeProps,
  PaginationMessages,
  PaginationProps,
} from "./types.ts";
import {
  firstFault,
  hasDuplicate,
  isCount,
  isEmpty,
  isObject,
} from "./checks.js";

// pageNumbers is adapted from vincjo/datatables' createPagesWithEllipsis (src/lib/src/server/
// AbstractTableHandler.svelte.ts, commit fe6f7bb1), MIT License, Copyright (c) 2020 vincjo (full text in NOTICE).
// Changed: 0-based pages, named gaps, no page array, a pure function.
export type PageItem = number | "gap-start" | "gap-end";

// The number row for page index `current` of `pages` pages: a page index, or a named gap (two need distinct keys);
// at most seven places (PAGE-02)
export function pageNumbers(current: number, pages: number): PageItem[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index);
  const last = pages - 1;
  // Stryker disable next-line StringLiteral: equivalent, a gap's name is only its key and every gap shows as one mark
  if (current <= 3) return [0, 1, 2, 3, 4, "gap-end", last];
  if (current >= pages - 4)
    // Stryker disable next-line StringLiteral: equivalent, a gap's name is only its key and every gap shows as one mark
    return [0, "gap-start", last - 4, last - 3, last - 2, last - 1, last];
  // Stryker disable next-line StringLiteral: equivalent while the two keys differ, which a mutant of one of them keeps
  return [0, "gap-start", current - 1, current, current + 1, "gap-end", last];
}

// Every field is meaningful only for input validatePager accepts
export interface PagerState {
  // The number of pages, at least 1
  pages: number;
  // The page that holds `offset`; past the end, the last page (PAGE-25)
  page: number;
  // The current page, or null while `offset` is above 0 and at or past `total` (PAGE-25)
  current: number | null;
  canPrevious: boolean;
  canNext: boolean;
  previous: number;
  next: number;
  last: number;
  // The information line's first and last row, counted from 1; both 0 with no row on the page (PAGE-37)
  firstRow: number;
  lastRow: number;
}

// Where the pager stands, from the pager statements' preamble: every target is on the page grid (PAGE-27)
export function pagerState(
  offset: number,
  limit: number,
  total: number,
): PagerState {
  const pages = Math.max(1, Math.ceil(total / limit));
  const last = (pages - 1) * limit;
  // Past the end: the last page, with no current page and no row (PAGE-25, PAGE-37); Previous goes to the last page
  // (PAGE-26)
  if (offset > 0 && offset >= total)
    return {
      pages,
      page: pages,
      current: null,
      canPrevious: true,
      canNext: false,
      previous: last,
      // Stryker disable next-line ArithmeticOperator: equivalent, Next is disabled past the end (canNext), so its target is never used
      next: pages * limit,
      last,
      firstRow: 0,
      lastRow: 0,
    };
  const page = Math.floor(offset / limit) + 1;
  // No rows are passed in, so the last row is the smaller of offset + limit and total (PAGE-37); with no row on the
  // page (a total of 0), first and last are 0
  const lastRow = Math.min(offset + limit, total);
  return {
    pages,
    page,
    current: page,
    canPrevious: offset > 0,
    // The page that holds `offset` ends before `total` (PAGE-05)
    canNext: page * limit < total,
    // The page that holds the row before the first one shown, so none is left out where `offset` is off the grid
    previous: Math.max(0, Math.ceil(offset / limit - 1) * limit),
    next: page * limit,
    last,
    firstRow: lastRow === 0 ? 0 : offset + 1,
    lastRow,
  };
}

// The information line of the pager (PAGE-37), which the table's live count also says (A11Y-53): the unfiltered total
// follows only when it differs (PAGE-38). Meaningful only for numbers validatePager accepts
export function infoLine(
  words: Pick<PaginationMessages, "info" | "infoFiltered">,
  { offset, limit, total, unfilteredTotal }: DataTablePageInfo,
  emptyPage = false,
): string {
  // A page without rows, within the total too: a search engine gives none past its window
  const { firstRow, lastRow } = pagerState(
    emptyPage ? total : offset,
    limit,
    total,
  );
  const line = words.info({ first: firstRow, last: lastRow, total });
  const note =
    unfilteredTotal != null && unfilteredTotal !== total
      ? words.infoFiltered(unfilteredTotal)
      : "";
  // An empty or blank part (the application's choice) leaves no space behind or before the other
  return [line, note].filter((part) => part.trim() !== "").join(" ");
}

// The codes of PAGE-16, each the console line of PAGE-41
export type PagerFault =
  | "totalInvalid"
  | "offsetInvalid"
  | "limitInvalid"
  | "labelEmpty"
  | "sizesInvalid"
  | "limitNotInSizes"
  | "pageHandlerMissing"
  | "sizeHandlerMissing"
  | "unfilteredTotalInvalid";

const isSize = (value: unknown): boolean => isCount(value) && value !== 0;

// The pager's checks of its four numbers (PAGE-16; unfilteredTotal given as null is not given), which the table's
// pageInfo shares (RND-05)
function numberChecks(input: {
  total?: unknown;
  offset?: unknown;
  limit?: unknown;
  unfilteredTotal?: unknown;
}): Record<
  "total" | "offset" | "limit" | "unfilteredTotal",
  readonly [PagerFault, () => boolean]
> {
  const { total, offset, limit, unfilteredTotal } = input;
  return {
    total: ["totalInvalid", () => !isCount(total)],
    offset: ["offsetInvalid", () => !isCount(offset)],
    limit: ["limitInvalid", () => !isSize(limit)],
    unfilteredTotal: [
      "unfilteredTotalInvalid",
      () => unfilteredTotal != null && !isCount(unfilteredTotal),
    ],
  };
}

/** Whether `info`, given, holds the four numbers as the pager checks them (PAGE-16); other keys are not read. */
export const pageInfoValid = (info: unknown): boolean =>
  isObject(info) && firstFault(Object.values(numberChecks(info))) === null;

// The checks of the page-size select, in the order of PAGE-16's table, which the pager's validation interleaves with
// its own and PageSize's runs alone (PAGE-43). sizes given as null is no sizes, as left out (PAGE-15). The cast holds
// only after `sizes`' own check: a caller keeps it before `inSizes` and `handler`, which read the list
function sizeChecks(
  limit: unknown,
  given: unknown,
  onsize: unknown,
): Record<
  "sizes" | "inSizes" | "handler",
  readonly [PagerFault, () => boolean]
> {
  const sizes = (given ?? []) as readonly unknown[];
  return {
    sizes: [
      "sizesInvalid",
      () =>
        // Array.from reads a hole as undefined, which every() alone skips ([10, , 25])
        !Array.isArray(sizes) ||
        !Array.from(sizes).every(isSize) ||
        hasDuplicate(sizes),
    ],
    inSizes: [
      "limitNotInSizes",
      () => sizes.length > 0 && !sizes.includes(limit),
    ],
    handler: [
      "sizeHandlerMissing",
      () => sizes.length > 0 && typeof onsize !== "function",
    ],
  };
}

// The code of the first fault, in the order of PAGE-16's table, or null when the input is valid
export function validatePager(input: PaginationProps): PagerFault | null {
  const number = numberChecks(input);
  const size = sizeChecks(input.limit, input.sizes, input.onsize);
  return firstFault<PagerFault>([
    number.total,
    number.offset,
    number.limit,
    ["labelEmpty", () => isEmpty(input.label)],
    size.sizes,
    size.inSizes,
    ["pageHandlerMissing", () => typeof input.onpage !== "function"],
    size.handler,
    number.unfilteredTotal,
  ]);
}

// PageSize's code of the first fault, in the same order (PAGE-43), or null when the input is valid
export function validatePageSize(input: PageSizeProps): PagerFault | null {
  const size = sizeChecks(input.limit, input.sizes, input.onsize);
  return firstFault<PagerFault>([
    numberChecks(input).limit,
    size.sizes,
    size.inSizes,
    size.handler,
  ]);
}
