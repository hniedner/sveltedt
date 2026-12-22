/**
 * `@coding_doc/sveltedt/connection`: the connection helper, which connects `DataTable` and `Pagination` to a server that
 * speaks the DataTables server-side protocol.
 *
 * @module connection
 */
export { createConnection } from "./connection.svelte.js";
export { createConnectionRequest } from "./request.js";
export { isQueryRefusal } from "../intents.js";
export type { QueryRefusal } from "../intents.ts";
export type {
  Connection,
  ConnectionColumn,
  ConnectionHeldQuery,
  ConnectionJsonOptions,
  ConnectionOptions,
  ConnectionParamsOptions,
  ConnectionQuery,
  ConnectionRequest,
  ConnectionRequestFor,
  ConnectionRequestOptions,
  ConnectionSearchSettings,
} from "./types.ts";
