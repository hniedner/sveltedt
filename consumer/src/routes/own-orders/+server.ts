// A route whose users each see their own rows only. The rows are limited to the user's first, by a comparison of the
// server's own; the client's query then runs over what is left, so nothing it asks, and no count, can tell of the rest.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { createLocalQuery, isQueryRefusal } from "@coding_doc/sveltedt/query";
import { records, regionsOf } from "../../lib/server/own-orders.ts";
import { readQuery } from "../../lib/server/read-query.ts";

export const POST: RequestHandler = async ({ cookies, request }) => {
  // Take the user from your own authentication (`locals.user` after your hook, for example): this cookie is a stand-in
  // that anyone can write
  const regions = regionsOf(cookies.get("example-user"));
  if (regions === undefined) error(401, "Sign in first.");
  const query = await readQuery(request);
  // The user's rows, with only the fields the page shows. A user with no region gets no row
  const rows = records
    .filter(({ region }) => regions.includes(region))
    .map(({ id, name, region }) => ({ id, name, region }));
  // Only the columns the page shows: a sort or a filter on another one, `margin` for example, is refused
  const answer = createLocalQuery({
    rows,
    columns: { name: {}, region: {} },
    locale: "en",
  });
  try {
    // One user's rows: no cache may keep them for another
    return json(answer(query), {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (thrown) {
    // What the query function cannot answer is the client's fault. Anything else it throws is one of the server's own
    // rows, map or host: rethrown, so SvelteKit logs it and answers HTTP 500
    if (isQueryRefusal(thrown)) error(400, "Invalid query.");
    throw thrown;
  }
};
