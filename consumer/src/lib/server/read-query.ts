// The query a request's body holds, for the routes that answer with `createLocalQuery`. Everything in it comes from the
// browser, and anyone can send it by hand, so what a query's cost grows with is capped here, before a row is read.
import { error } from "@sveltejs/kit";
import type { DataTableQuery } from "@coding_doc/sveltedt";

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function readQuery(request: Request): Promise<DataTableQuery> {
  // The body's declared length, before it is read: a browser sends it, the server reads no more, and 4,000 bytes
  // hold a search and two filters of the longest texts the table's fields give
  const length = request.headers.get("content-length");
  if (length === null || !(Number(length) <= 4000))
    error(400, "Invalid query.");
  const query = (parse(await request.text()) ?? {}) as Record<string, unknown>;
  // The page size
  const { limit } = query;
  if (!Number.isInteger(limit) || Number(limit) < 1 || Number(limit) > 100)
    error(400, "Invalid query.");
  // The columns sorted by: each is a sort of all rows. These pages have at most two
  if (Array.isArray(query.sort) && query.sort.length > 2)
    error(400, "Invalid query.");
  // Each text: the table's own fields send at most 255 characters; and the selected values, more than
  // a page of yours offers. What a filter does not have is undefined
  const filters = Object.values(query.filters ?? {}) as ({
    text?: unknown;
    selected?: unknown;
  } | null)[];
  for (const filter of filters)
    if (Array.isArray(filter?.selected) && filter.selected.length > 100)
      error(400, "Invalid query.");
  // The words too: each that a row holds is looked for in its cells, so many of them take long over many rows. 16 are
  // more than a person types. A word ends at a space, a line break or a phrase's quote; one too many is the safe side
  for (const text of [query.search, ...filters.map((filter) => filter?.text)])
    if (
      typeof text === "string" &&
      ([...text].length > 255 || text.split(/[\s"“”]/).length > 16)
    )
      error(400, "Invalid query.");
  // The query function checks the rest: the shape, the directions, the column ids. A route over a database checks them
  // itself
  return query as unknown as DataTableQuery;
}
