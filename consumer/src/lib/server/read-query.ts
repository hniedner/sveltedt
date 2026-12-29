// The query a request's body holds, for the routes that answer with `createLocalQuery`. Everything in it comes from the
// browser, and anyone can send it by hand, so what a query's cost grows with is capped here, before a row is read.
import { error } from "@sveltejs/kit";
import type { DataTableQuery } from "@coding_doc/sveltedt";

// The most a query may ask for: set each to what your page offers. A refusal names the one it went over
const MOST = {
  // 100 options of 100 letters each in Latin, Cyrillic, Chinese, Korean and most other scripts
  bytes: 32_000,
  // The page size
  rows: 100,
  // The columns sorted by: each is a sort of all rows
  sorts: 2,
  // The columns filtered: each filter reads its column in all rows
  filters: 8,
  // The options selected in one filter
  options: 100,
  // The letters of a text, which the table's own fields hold to 255, and of a selected option: raise it for longer ones
  letters: 255,
  // The words of the search and all text filters together: each that a row holds is looked for in its cells
  words: 16,
};
const refuse = (most: keyof typeof MOST): never =>
  error(400, `Invalid query: more than MOST.${most} allows.`);

// The words of a text as the search reads them: a phrase in quotes is one, a line break is a space, and the same word
// again is none
const wordsIn = (text: string): number =>
  new Set(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\r\n\u2028\u2029]/g, " ")
      .match(/!?["“][^"”]+["”]|[^ ]+/g),
  ).size;

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function readQuery(request: Request): Promise<DataTableQuery> {
  // The body's declared length, before it is read: a browser sends it, and the server reads no more
  const length = request.headers.get("content-length");
  if (length === null) error(400, "Invalid query.");
  if (!(Number(length) <= MOST.bytes)) refuse("bytes");
  const query = (parse(await request.text()) ?? {}) as Record<string, unknown>;
  const { limit } = query;
  if (!Number.isInteger(limit) || Number(limit) < 1)
    error(400, "Invalid query.");
  if (Number(limit) > MOST.rows) refuse("rows");
  if (Array.isArray(query.sort) && query.sort.length > MOST.sorts)
    refuse("sorts");
  // What a filter does not have is undefined
  const filters = Object.values(query.filters ?? {}) as ({
    text?: unknown;
    selected?: unknown;
  } | null)[];
  const texts = [query.search, ...filters.map((filter) => filter?.text)].map(
    (text) => (typeof text === "string" ? text : ""),
  );
  const selected = filters.map((filter) =>
    Array.isArray(filter?.selected) ? (filter.selected as unknown[]) : [],
  );
  if (filters.length > MOST.filters) refuse("filters");
  if (selected.some((options) => options.length > MOST.options))
    refuse("options");
  if (
    [...texts, ...selected.flat()].some(
      (text) => typeof text === "string" && [...text].length > MOST.letters,
    )
  )
    refuse("letters");
  if (texts.reduce((sum, text) => sum + wordsIn(text), 0) > MOST.words)
    refuse("words");
  // The query function checks the rest: the shape, the directions, the column ids. A route over a database checks them
  // itself
  return query as unknown as DataTableQuery;
}
