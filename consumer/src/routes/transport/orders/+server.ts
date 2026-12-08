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
  // Cap first what the query's cost grows with: its texts and selected values, by the body's length, and the page
  // size. Then the query function checks the rest: it throws on a malformed query and on a column it has no entry for.
  const text = await request.text();
  const query = text.length <= 2000 ? parse(text) : undefined;
  const limit = (query as { limit?: unknown } | null | undefined)?.limit;
  if (typeof limit !== "number" || limit > 100) error(400, "Invalid query.");
  try {
    return json(answer(query as DataTableQuery));
  } catch {
    error(400, "Invalid query.");
  }
};
