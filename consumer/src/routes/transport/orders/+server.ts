// The route the transport page posts its query to: it answers with the local data source's query function over the
// 20 example orders, the function the test site's server answers with. Your route queries your own data store
// instead, from the same query.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import type { DataTableQuery } from "@coding_doc/sveltedt";
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import { orders } from "../../../lib/orders.ts";

const answer = createLocalQuery({
  rows: orders,
  columns: { name: {} },
  locale: "en",
});

// The body as JSON; undefined for a body that is not
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const POST: RequestHandler = async ({ request }) => {
  // Cap first what a query's cost grows with. The body's declared length, before it is read: a browser sends it,
  // the server reads no more, and 2,000 bytes hold any query this page sends. Then the page size.
  const length = request.headers.get("content-length");
  if (length === null || !(Number(length) <= 2000))
    error(400, "Invalid query.");
  const query = parse(await request.text());
  const limit = (query as { limit?: unknown } | null | undefined)?.limit;
  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    error(400, "Invalid query.");
  // The query function checks the rest of the query (its shape, the directions, the column ids) and throws on what
  // it cannot answer; over these fixed rows and this map nothing else makes it throw. A route over a database checks
  // the query itself and answers its own faults with HTTP 500.
  try {
    return json(answer(query as DataTableQuery));
  } catch {
    error(400, "Invalid query.");
  }
};
