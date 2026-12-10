// The first page of the address's query, loaded on the server as the first-page page loads its own. The address is
// read inside `untrack`, every field of it, so the page's own navigations to a new address do not run this load
// again: the helper asks for those pages itself. `parse` builds only queries the helper accepts, so the request builds.
import { error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { map, parse } from "../../lib/url-query.ts";

export const load: PageServerLoad = async ({ fetch, url, untrack }) => {
  const query = untrack(() => parse(url.searchParams));
  const request = createConnectionRequest({ columns: map }, query);
  const answer = await fetch(`/connection/orders?${request}`);
  if (!answer.ok) error(502, "The orders route did not answer.");
  // Only the fields the helper reads, as the first-page load returns them
  const body = (await answer.json()) as Record<string, unknown>;
  const { data, recordsTotal, recordsFiltered, errorCode } = body;
  return {
    answer: {
      data,
      recordsTotal,
      recordsFiltered,
      error: Boolean(body.error),
      errorCode: typeof errorCode === "string" ? errorCode : undefined,
    },
  };
};
