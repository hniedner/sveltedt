// The route the column-state page posts each change of its column state to. It changes data, so your application's
// own checks come first: the signed-in user from your authentication, where this example takes the visitor's cookie,
// and a defence against cross-site requests. A page of another site can post a form or plain text without asking,
// which SvelteKit's origin check (`csrf`, on by default) refuses; it can post JSON only after a CORS preflight, which
// this app does not answer, so the route takes JSON only. If your app allows credentialed CORS requests from other
// origins, add a CSRF token.
import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { read } from "../../../lib/column-state.ts";
import { states, VISITOR } from "../../../lib/server/column-states.ts";

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const POST: RequestHandler = async ({ cookies, request }) => {
  // The media type, before any parameter (`; charset=utf-8`), in any case: it is JSON all the same, and a page of
  // another site still needs the preflight for it
  const type = request.headers.get("content-type")?.split(";").at(0)?.trim();
  if (type?.toLowerCase() !== "application/json")
    error(415, "Send the column state as JSON.");
  // The body's declared length, before it is read: 16,000 bytes hold the state of 100 columns whose ids
  // have up to 40 characters. A body sent without
  // one (chunked) is refused too.
  const length = request.headers.get("content-length");
  if (length === null || !(Number(length) <= 16000))
    error(413, "The column state is too large.");
  // Only a visitor the page's load gave out
  const visitor = cookies.get(VISITOR);
  if (visitor === undefined || !states.has(visitor))
    error(401, "Open the page first.");
  // Stored as `read` gives it, so a body of the wrong shape stores the default
  states.set(visitor, read(parse(await request.text())));
  return new Response(null, { status: 204 });
};
