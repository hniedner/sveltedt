// A signed-in user's pages: no cache may keep one for another user, the browser's own for Back included. A page that
// fetches its rows in the browser needs this as much as one that is rendered with them
// In SvelteKit 2 the type comes from "@sveltejs/kit"
import type { Handle } from "@sveltejs/kit/hooks";

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  // With your own authentication: whether `locals.user` is set. This cookie is a stand-in that anyone can write
  if (event.cookies.get("example-user") === undefined) return response;
  // A copy: the headers of a redirect, and of an answer of another server passed on, cannot be written
  const kept = new Response(response.body, response);
  kept.headers.set("cache-control", "private, no-store");
  return kept;
};
