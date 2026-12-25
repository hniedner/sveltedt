// The first page of the address's query, loaded on the server as the first-page page loads its own. The address is
// read inside `untrack`, every field of it, so the page's own navigations to a new address do not run this load
// again: the helper asks for those pages itself. `parse` builds only queries the helper accepts, so the request builds.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { firstAnswer } from "../../lib/first-answer.ts";
import { fields } from "../../lib/first-page.ts";
import { map, parse } from "../../lib/url-query.ts";

export const load: PageServerLoad = async ({ fetch, url, untrack }) => {
  const query = untrack(() => parse(url.searchParams));
  return {
    answer: await firstAnswer(
      fetch,
      createConnectionRequest({ columns: map }, query),
      fields,
    ),
  };
};
