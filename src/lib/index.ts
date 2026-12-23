/**
 * `@coding_doc/sveltedt`: the table and the pager. Their look comes from the stylesheet `@coding_doc/sveltedt/styles.css`,
 * whose tokens and classes are in [the styling guide](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md).
 *
 * - **Components:** {@link DataTable}, {@link Pagination}, {@link PageSize}
 * - **Their props:** {@link DataTableProps}, {@link PaginationProps}, {@link PageSizeProps}
 * - **What the table is given:** {@link DataTableColumn}, {@link DataTableFilter}, {@link DataTableSelection},
 *   {@link DataTableColumnState}, {@link DataTableSearchOption}, {@link DataTablePageInfo}
 * - **What it reports:** {@link DataTableSortEntry}, {@link DataTableFilterState}, {@link DataTableSelectRowEvent}
 * - **Its words:** {@link DataTableMessages}, {@link PaginationMessages}, {@link PageSizeMessages},
 *   {@link MessageOverrides}
 *
 * @module sveltedt
 */
export { default as DataTable } from "./DataTable.svelte";
export { default as Pagination } from "./Pagination.svelte";
export { default as PageSize } from "./PageSize.svelte";
export type {
  DataTableColumn,
  DataTableColumnState,
  DataTableDensity,
  DataTableFilter,
  DataTableFilterOption,
  DataTableFilterState,
  DataTableMessages,
  DataTablePageInfo,
  DataTableProps,
  DataTableQuery,
  DataTableQueryProps,
  DataTableSearchChoice,
  DataTableSearchOption,
  DataTableSelection,
  DataTableSelectRowEvent,
  DataTableSortEntry,
  DataTableSortSummaryEntry,
  DataTableStatus,
  MessageOverrides,
  PageSizeMessages,
  PageSizeProps,
  PaginationMessages,
  PaginationProps,
  PaginationQueryProps,
  SortDirection,
} from "./types.ts";
