// The first page and the visitor's saved column state, both loaded on the server, so its HTML shows the saved order
// and hidden columns. The state goes through `read`, as anything stored does.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { read } from "../../lib/column-state.ts";
import { firstAnswer } from "../../lib/first-answer.ts";
import { map, query } from "../../lib/first-page.ts";
import { newVisitor, states, VISITOR } from "../../lib/server/column-states.ts";

export const load: PageServerLoad = async ({ cookies, fetch }) => {
  let visitor = cookies.get(VISITOR);
  if (visitor === undefined || !states.has(visitor)) {
    visitor = newVisitor();
    // A year. SvelteKit makes it `secure` except on http://localhost; a browser keeps it on http://127.0.0.1 too, but
    // drops it on another plain-http host, where nothing is then saved.
    cookies.set(VISITOR, visitor, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return {
    columnState: read(states.get(visitor)),
    answer: await firstAnswer(
      fetch,
      createConnectionRequest({ columns: map }, query),
    ),
  };
};
