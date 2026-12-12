/**
 * `@coding_doc/sveltedt/local`: the local data source's reactive wrapper, which sorts, filters, searches and pages rows
 * the application holds for `DataTable` and `Pagination`. Its query function, for a server or a test, is
 * `@coding_doc/sveltedt/query`.
 *
 * @module local
 */
export { createLocalSource } from "./source.svelte.js";
export type { LocalSource, LocalSourceOptions } from "./source.svelte.ts";
export type { LocalColumn, LocalColumns, LocalTableColumn } from "./query.ts";
