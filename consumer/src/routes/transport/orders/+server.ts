// The route the transport page posts its query to: it answers with the local data source's query function over the
// 20 example orders, which every visitor may see. Your route queries your own data store instead, from the same query.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { createLocalQuery, isQueryRefusal } from "@coding_doc/sveltedt/query";
import { orders } from "../../../lib/orders.ts";
import { readQuery } from "../../../lib/server/read-query.ts";

const answer = createLocalQuery({
  rows: orders,
  columns: { name: {} },
  locale: "en",
});

export const POST: RequestHandler = async ({ request }) => {
  const query = await readQuery(request);
  try {
    return json(answer(query));
  } catch (thrown) {
    if (isQueryRefusal(thrown)) error(400, "Invalid query.");
    throw thrown;
  }
};
