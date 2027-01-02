import { isCount } from "../checks.js";

// The rows and the two counts of an answer
export interface Answer<Row> {
  readonly rows: readonly Row[];
  readonly total: number;
  readonly unfilteredTotal: number;
}

// A count given as a number or as its decimal text (digits only), read as a number; `undefined` for anything else
function readCount(value: unknown): number | undefined {
  const count =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  // A count of -0, which JSON can hold, is 0
  return isCount(count) ? (count as number) + 0 : undefined;
}

const MISMATCH = "The answer does not match the request";
// The Error of a refused answer. The message is fixed words, never text from the answer; `code` is the answer's
// `errorCode` when it is a string, else `null`.
const failure = (message: string, code: unknown): Error =>
  Object.assign(new Error(message), {
    code: typeof code === "string" ? code : null,
  });
const mismatch = (reason: string, code: unknown = null): Error =>
  failure(`${MISMATCH}: ${reason}.`, code);
// Whether the answer about the row after a page speaks for rows the page leaves out: its first row is none the page
// shows. A server that takes rows out after it cut the page, as for rights read late, answers short pages too, and
// the place after its last row holds a row shown already. That one can differ from the row shown, by a signed address
// made anew or a field the page's own mapping dropped, so the two are compared by the fields that tell the shown rows
// apart (an id is one): one of them alike is a row shown already, and no row, no field to compare, or one JSON cannot
// hold, says nothing
export function isLeftOut(
  found: readonly unknown[],
  shown: readonly unknown[],
): boolean {
  try {
    // Without a row this throws
    const [first] = found as Record<string, unknown>[];
    const telling = Object.keys(first)
      .map((key) => ({
        own: JSON.stringify(first[key]),
        // A field a shown row lacks is `undefined` here
        others: new Set<string | undefined>(
          (shown as Record<string, unknown>[]).map((row) =>
            JSON.stringify(row[key]),
          ),
        ),
      }))
      .filter(
        ({ others }) => others.size === shown.length && !others.has(undefined),
      );
    return (
      telling.length > 0 && telling.every(({ own, others }) => !others.has(own))
    );
  } catch {
    return false;
  }
}
// What the console says of such a page, in development only
export const leftOutWarning = (
  limit: number,
  received: number,
  offset: number,
): string =>
  `SvelteDT: this page may leave out rows: ${limit} were asked for and ${received} received, and the server has one at offset ${offset} that the page does not show. Does the server cap "length"? Then offer no larger page size. Or its sort has equal values: end it with a unique column. Shown in development only.`;

// What the console says, in development only, of a filtered total that ends the pager before the rows received
export const lowTotalWarning = (
  total: number,
  received: number,
  offset: number,
): string =>
  `SvelteDT: recordsFiltered is ${total}, but the page at offset ${offset} has ${received} rows. The pager ends at that count, so rows after it cannot be reached. Does the server count too few? Then send the number of all rows that match. Or does it ignore "start"? Then answer with the rows from there on. Shown in development only.`;

// What the console says, in development only, of an answer with more rows than asked for
export const surplusWarning = (
  limit: number,
  received: number,
  offset: number,
): string =>
  `SvelteDT: ${limit} rows were asked for at offset ${offset} and ${received} received. The table draws them all, and the pager counts ${limit} to a page. Does the server ignore "length"? Then let it answer with that many rows at most. Shown in development only.`;

function read<Row>(
  body: unknown,
  sent: number | undefined,
): Answer<Row> | Error {
  if (typeof body !== "object" || body === null)
    return mismatch("it is not an object");
  const { data, draw, error, errorCode, recordsFiltered, recordsTotal } =
    body as {
      data?: unknown;
      draw?: unknown;
      error?: unknown;
      errorCode?: unknown;
      recordsFiltered?: unknown;
      recordsTotal?: unknown;
    };
  if (error) return failure("The answer reports an error.", errorCode);
  if (!Array.isArray(data)) return mismatch("data is not a list", errorCode);
  return counted(
    data as readonly Row[],
    { draw, recordsFiltered, recordsTotal },
    sent,
    errorCode,
  );
}

// Whether an answer's `draw` fits: not given, no request sent (a given first page), or read as the one `sent`
const drawMatches = (draw: unknown, sent: number | undefined): boolean =>
  draw === undefined || sent === undefined || readCount(draw) === sent;

// The answer, or the mismatch when a count is not a count or a `draw` that is given is not the one `sent`
function counted<Row>(
  rows: readonly Row[],
  counts: { draw: unknown; recordsFiltered: unknown; recordsTotal: unknown },
  sent: number | undefined,
  code: unknown,
): Answer<Row> | Error {
  const { draw, recordsFiltered, recordsTotal } = counts;
  const total = readCount(recordsFiltered);
  if (total === undefined)
    return mismatch("recordsFiltered is not a count", code);
  const unfilteredTotal = readCount(recordsTotal);
  if (unfilteredTotal === undefined)
    return mismatch("recordsTotal is not a count", code);
  if (!drawMatches(draw, sent))
    return mismatch("draw is not the one sent", code);
  return { rows, total, unfilteredTotal };
}

// An answer body read as given: its `data` is the rows, the list itself, each count is read by `readCount`, and a
// `draw` that is given must read to `sent`, the draw of the request answered (no check when `sent` is undefined: an
// answer the helper did not ask for, loaded on the server). An `Error` when the answer's `error` is truthy, when a check
// fails, naming the first one, or when a property of the body throws when read.
export function readAnswer<Row>(
  body: unknown,
  sent: number | undefined,
): Answer<Row> | Error {
  try {
    return read(body, sent);
  } catch {
    return mismatch("it cannot be read");
  }
}

// The answer as read, or undefined where its request was replaced. Asked before the reading and after it, as a getter of
// the answer can cancel a request or start one
export function readCurrent<Row>(
  body: unknown,
  sent: number,
  signal: AbortSignal,
): Answer<Row> | Error | undefined {
  const read = signal.aborted ? undefined : readAnswer<Row>(body, sent);
  return signal.aborted ? undefined : read;
}
