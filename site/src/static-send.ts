// The gallery's static data mode (spec/site.md, section 14, GAL-07): a `send` for createConnection that answers each
// request in the browser with the people handler, so the handler the gallery shows is the one that answers, and no
// request leaves the page. Importing people.ts builds the dataset's first 50,000 rows.
import { answerPeople, type PeopleAnswer } from "./people.ts";

/** One exchange: the request's query string and the handler's answer (its status and, for 200, its body). */
export type Exchange = { readonly request: string } & PeopleAnswer;

/**
 * A `send` for `createConnection` that answers with `answerPeople` and passes each exchange to `record` before it
 * settles. It resolves with the body of a 200 and rejects a 400, as a transport over `fetch` rejects a failed answer,
 * so the table shows its failed state.
 */
export function createStaticSend(
  record: (exchange: Exchange) => void,
): (context: { readonly request: URLSearchParams }) => Promise<unknown> {
  return ({ request }) => {
    const answer = answerPeople(request);
    record({ request: request.toString(), ...answer });
    return answer.status === 200
      ? Promise.resolve(answer.body)
      : Promise.reject(
          new Error(`The handler answered ${String(answer.status)}.`),
        );
  };
}
