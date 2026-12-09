// The first page, loaded on the server: the request the connection helper would send for the page's query, sent to
// the orders route; its answer body goes to the page, which shows it without a request of its own.
import { error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => {
  const request = createConnectionRequest({ columns: map }, query);
  const answer = await fetch(`/connection/orders?${request}`);
  if (!answer.ok) error(502, "The orders route did not answer.");
  return { answer: (await answer.json()) as unknown };
};
