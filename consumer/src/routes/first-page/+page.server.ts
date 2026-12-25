// The first page, loaded on the server: the request the connection helper would send for the page's query, answered
// by the orders route; its answer goes to the page, which shows it without a request of its own. When the route
// fails, the page gets no answer and asks for the first page itself.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { firstAnswer } from "../../lib/first-answer.ts";
import { fields, map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => ({
  answer: await firstAnswer(
    fetch,
    createConnectionRequest({ columns: map }, query),
    fields,
  ),
});
