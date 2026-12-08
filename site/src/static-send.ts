// The gallery's static data mode (spec/site.md, section 14): a `send` for createConnection that answers in the browser.
// STUB for the red (GAL-07): neither records nor answers.

/** One exchange of the static data mode: the request's query string, the answer's status and, for 200, its body. */
export interface Exchange {
  request: string;
  status: number;
  body?: unknown;
}

/** A `send` for `createConnection` that answers with `answerPeople`, passing each exchange to `record`. */
export function createStaticSend(
  record: (exchange: Exchange) => void,
): (context: { request: URLSearchParams }) => Promise<unknown> {
  void record;
  return () => Promise.resolve(undefined);
}
