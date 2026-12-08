// The gallery's static data mode (spec/site.md, section 14, GAL-07): a `send` for createConnection that answers each
// request in the browser with the people handler, so the handler the gallery shows is the one that answers, and no
// request leaves the page. Importing people.ts builds the dataset's first 50,000 rows.
import { answerPeople } from "./people.ts";

/** One exchange: the request's query string, the answer's status and, for 200, its body. */
export interface Exchange {
  readonly request: string;
  readonly status: 200 | 400;
  readonly body?: unknown;
}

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
    if (answer.status === 400) {
      record({ request: request.toString(), status: 400 });
      return Promise.reject(new Error("The handler answered 400."));
    }
    record({ request: request.toString(), status: 200, body: answer.body });
    return Promise.resolve(answer.body);
  };
}
