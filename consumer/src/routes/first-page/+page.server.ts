// The first page, loaded on the server: the request the connection helper would send for the page's query, sent to
// the orders route; its answer goes to the page, which shows it without a request of its own.
import { error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => {
  const request = createConnectionRequest({ columns: map }, query);
  const answer = await fetch(`/connection/orders?${request}`);
  if (!answer.ok) error(502, "The orders route did not answer.");
  // What a load returns is written into the page's HTML: only the fields the helper reads, whether the answer
  // reports an error and its code, never the backend's text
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
