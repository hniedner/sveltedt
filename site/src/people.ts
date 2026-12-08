// The people handler (spec/site.md section 7, API-06 to API-10): DataTables' server-side protocol over PRD-W3's first
// 50,000 rows. The site's server answers `/api/people` with it, and the gallery's static data mode calls it in the
// browser, so the handler the gallery shows is the one that answers. It reads the request, refuses what it cannot
// answer, and hands the order, the search and the page to the package's query function.
import type { DataTableSortEntry } from "@coding_doc/sveltedt";
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import { syntheticRows, type Person } from "./dataset.ts";

/** A row of the answer: the dataset row's id and the six columns the handler serves. */
export interface PeopleRow {
  id: string;
  name: string;
  position: string;
  office: string;
  age: number;
  start: string;
  salary: number;
}

/** The handler's answer: the protocol's body with status 200, or a refusal with no body. */
export type PeopleAnswer =
  | {
      status: 200;
      body: {
        draw: number;
        recordsTotal: number;
        recordsFiltered: number;
        data: PeopleRow[];
      };
    }
  | { status: 400 };

// The columns by index, as the request's `columns[i]` and `order[i][column]` count them; a column is read by its index
// into this list, never by the sent `columns[i][data]`, as DataTables' own ssp.class.php does
const COLUMNS = [
  "name",
  "position",
  "office",
  "age",
  "start",
  "salary",
] as const;
const INDEXES = COLUMNS.map((_, i) => String(i));

// Built once, when the module loads: the rows and the query function, which keeps the ranks of each column it has
// sorted by between requests
const rows = syntheticRows(50_000);
const query = createLocalQuery<Person>({
  rows,
  columns: {
    name: {},
    position: {},
    office: {},
    age: {},
    start: { type: "date" },
    salary: {},
  },
  locale: "en",
});

// The keys the handler reads; a request that sends one of them twice is refused, since which value to read would be a
// guess (PHP's `$_GET` keeps the last, `URLSearchParams.get` the first)
const READ = [
  "draw",
  "start",
  "length",
  "search[value]",
  "search[regex]",
  ...INDEXES.flatMap((i) => [
    `order[${i}][column]`,
    `order[${i}][dir]`,
    `columns[${i}][orderable]`,
    `columns[${i}][search][value]`,
  ]),
];
const ORDER_KEY = /^order\[(0|[1-9]\d*)\]\[(?:column|dir)\]$/;
// The search field's default `maxLength` (DEP-66), in code points
const MAX_SEARCH = 255;
const REFUSED = { status: 400 } as const;

/** A count the protocol sends: the decimal text of a safe non-negative integer, else undefined. */
export function count(text: string | null): number | undefined {
  const number = Number(text);
  return text !== null && /^\d+$/.test(text) && Number.isSafeInteger(number)
    ? number
    : undefined;
}

// The sort the `order[i]` entries ask for, or undefined when they cannot be answered: an index past the columns, a gap
// before an entry, an entry with one key, an unknown column or direction, or a column named twice. An entry on a column
// not sent as orderable is skipped, as ssp.class.php skips it.
function sortOf(request: URLSearchParams): DataTableSortEntry[] | undefined {
  const entries = new Set<number>();
  for (const key of request.keys()) {
    const index = ORDER_KEY.exec(key)?.[1];
    if (index !== undefined) entries.add(Number(index));
  }
  const sort: DataTableSortEntry[] = [];
  const named = new Set<string>();
  for (let i = 0; i < entries.size; i++) {
    if (!entries.has(i) || i >= COLUMNS.length) return undefined;
    const column = request.get(`order[${String(i)}][column]`);
    const direction = request.get(`order[${String(i)}][dir]`);
    if (
      column === null ||
      !INDEXES.includes(column) ||
      named.has(column) ||
      (direction !== "asc" && direction !== "desc")
    )
      return undefined;
    named.add(column);
    if (request.get(`columns[${column}][orderable]`) === "true")
      sort.push({ id: COLUMNS[Number(column)], direction });
  }
  return sort;
}

/** Answers a request's query string over the dataset's first 50,000 rows. */
export function answerPeople(request: URLSearchParams): PeopleAnswer {
  if (READ.some((key) => request.getAll(key).length > 1)) return REFUSED;
  const draw = count(request.get("draw"));
  const start = count(request.get("start"));
  const length = count(request.get("length"));
  const search = request.get("search[value]") ?? "";
  const sort = sortOf(request);
  if (
    draw === undefined ||
    start === undefined ||
    length === undefined ||
    length < 1 ||
    length > 1000 ||
    sort === undefined ||
    request.get("search[regex]") === "true" ||
    [...search].length > MAX_SEARCH ||
    INDEXES.some((i) => request.get(`columns[${i}][search][value]`))
  )
    return REFUSED;
  const page = query({ sort, search, offset: start, limit: length });
  return {
    status: 200,
    body: {
      draw,
      recordsTotal: page.unfilteredTotal,
      recordsFiltered: page.total,
      data: page.rows.map(
        ({ id, name, position, office, age, start, salary }) => ({
          id,
          name,
          position,
          office,
          age,
          start,
          salary,
        }),
      ),
    },
  };
}
