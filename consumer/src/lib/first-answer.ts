// The first page for a server load: the orders route's answer to the request, as the fields the connection helper
// reads. When the route fails, one line goes to the server's log and the load gets no answer, so the page asks for its
// first page in the browser and the table shows its own failed state, with "Try again", if that fails too. The line
// names the kind of failure, never the answer's body: a backend's error text can carry its internals.
// `fields` are the fields of a row that the page shows.
import { plainRows } from "./plain-rows.ts";

export async function firstAnswer(
  fetch: typeof globalThis.fetch,
  request: URLSearchParams,
  fields: readonly string[],
) {
  const fail = (why: string): undefined => {
    console.error(`The first page was not loaded: ${why}.`);
    return undefined;
  };
  let text: string;
  try {
    const answer = await fetch(`/connection/orders?${request}`);
    if (!answer.ok) return fail(`the orders route answered ${answer.status}`);
    text = await answer.text();
  } catch (e) {
    // The name and the system's code only: a fetch error's message can repeat the whole address, a token included
    const name = e instanceof Error ? e.name : typeof e;
    const code: unknown =
      e instanceof Error
        ? (e.cause as { code?: unknown } | undefined)?.code
        : undefined;
    return fail(
      `the request to the orders route failed (${name}${typeof code === "string" ? ` ${code}` : ""})`,
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // The parser's message quotes the body, so it is left out
    return fail("the orders route's answer is not JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return fail("the orders route's answer is not an object");
  const { data, recordsTotal, recordsFiltered, error, errorCode } =
    body as Record<string, unknown>;
  // An answer that reports an error is the backend's own failure: the page shows it, with "Try again"; its rows and
  // counts are not read, so none of what the backend put there reaches the page
  if (error) {
    console.error("The first page is an error answer of the orders route.");
    return {
      data: [],
      error: true,
      errorCode: typeof errorCode === "string" ? errorCode : undefined,
    };
  }
  // One that is no page (a list of rows and two counts) is malformed: the browser asks for the first page itself
  if (
    !Array.isArray(data) ||
    !isCount(recordsTotal) ||
    !isCount(recordsFiltered)
  )
    return fail("the orders route's answer is not a page of rows");
  // What a load returns is written into the page's HTML: only the fields the helper reads, never the backend's text, and
  // of the rows only the fields the page shows
  return {
    data: plainRows(data, fields),
    recordsTotal,
    recordsFiltered,
    error: false,
  };
}

// A count as the helper reads one: a whole number, 0 or more, or its digits as text
const isCount = (value: unknown): boolean => {
  const count =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
};
