// The first page and the visitor's saved column state, both loaded on the server, so its HTML shows the saved order
// and hidden columns. The state goes through `read`, as anything stored does.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { read } from "../../lib/column-state.ts";
import { firstAnswer } from "../../lib/first-answer.ts";
import { map, query } from "../../lib/first-page.ts";
import { states, VISITOR } from "../../lib/server/column-states.ts";

export const load: PageServerLoad = async ({ cookies, fetch, url }) => {
  let visitor = cookies.get(VISITOR);
  if (visitor === undefined) {
    visitor = crypto.randomUUID();
    cookies.set(VISITOR, visitor, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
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
