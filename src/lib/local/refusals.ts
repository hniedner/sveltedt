// A fault of the rows, the map, the options or the host; `refuseQuery` only where the query alone decides
export const refuse = (message: string): never => {
  throw new Error(message);
};

/**
 * An `Error` for a query that cannot be answered, decidable from the query and the map's keys alone (save a word too
 * long for the host to match, about 32,000 characters in V8); its message may go back to the client. Every other
 * `Error` is a fault (rows, map, options, host, network) and keeps its own `name`.
 */
export interface QueryRefusal extends Error {
  /** The contract: `"QueryRefusal"`, for logs and grouping too. */
  readonly name: "QueryRefusal";
}

// The name set non-enumerable, as the prototype's is, so `JSON.stringify` reads the error as before (LOCAL-64, CONN-59)
function queryRefusal(message: string): QueryRefusal {
  const error = new Error(message);
  Object.defineProperty(error, "name", {
    value: "QueryRefusal",
    writable: true,
    configurable: true,
  });
  return error as QueryRefusal;
}

// A refusal of what the query says, decidable from the query and the map's keys alone; `refuse` is for the rest
export const refuseQuery = (message: string): never => {
  throw queryRefusal(message);
};

/**
 * Whether `error` is a `QueryRefusal`: an object with a text `message` whose `name` is `"QueryRefusal"`, not checked to
 * be an `Error`, so it also recognises the refusals of `@coding_doc/sveltedt/connection` and of another copy of the
 * package. Answer it with HTTP 400, and let every other error reach the log as a fault; wrap only the query call, so no
 * other code's error is taken for one. An error passed from a worker is not recognised: `structuredClone` keeps only
 * the platform's own error names.
 */
export const isQueryRefusal = (error: unknown): error is QueryRefusal =>
  typeof error === "object" &&
  error !== null &&
  (error as { readonly name?: unknown }).name === "QueryRefusal" &&
  typeof (error as { readonly message?: unknown }).message === "string";
