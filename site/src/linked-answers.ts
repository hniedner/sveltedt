// The two routes of the linked views' server page (#1803), as functions of the posted JSON body: the table's rows,
// restricted to the ids in the application's own key `nodes`, and the ids of every record the table's search and
// filters match, or none of them when they are more than the route answers. They stand in for a DataTables backend: recordsTotal stays that of all records.
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import type { DataTableQuery, DataTableSortEntry } from "@coding_doc/sveltedt";
import { records, type LinkedRecord } from "./linked-records.ts";

/** The most ids `nodes` may hold, as datatables-backend's `ranked` takes. */
export const MAX_IDS = 256;
// The most ids the matches' two routes answer: unasked, and once the user has asked for all
const GRAPH_CAP = 100;
const GRAPH_CAP_ALL = 150;
const MAX_PAGE = 100;
const MAX_TEXT = 255;

const over = (rows: readonly LinkedRecord[]) =>
  createLocalQuery({ rows, columns: { name: {}, kind: {} }, locale: "en" });
const all = over(records);

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;
const isWhole = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_TEXT;

// The text of a `search` object; undefined for anything else, a pattern included
function textOf(holder: unknown): string | undefined {
  if (!isFields(holder) || !isFields(holder.search)) return undefined;
  const { value, regex } = holder.search;
  return isText(value) && regex === false ? value : undefined;
}

// The search and the name column's filter, or undefined when the body does not hold both as text
function criteriaOf(
  body: Fields,
): Pick<DataTableQuery, "search" | "filters"> | undefined {
  const search = textOf(body);
  const name = Array.isArray(body.columns)
    ? textOf(body.columns[0])
    : undefined;
  if (search === undefined || name === undefined) return undefined;
  return {
    search,
    filters: name === "" ? {} : { name: { kind: "text", text: name } },
  };
}

// The order by name the body asks for, none without one, or undefined when it asks for another
function sortOf({ order }: Fields): DataTableSortEntry[] | undefined {
  if (!Array.isArray(order) || order.length > 1) return undefined;
  const entry: unknown = order[0];
  if (entry === undefined) return [];
  if (!isFields(entry) || entry.column !== 0) return undefined;
  const { dir } = entry;
  return dir === "asc" || dir === "desc"
    ? [{ id: "name", direction: dir }]
    : undefined;
}

// The records `nodes` names, all without it, or undefined when it is no list of at most MAX_IDS texts. An id no
// record has names none
function restrictedTo({ nodes }: Fields) {
  if (nodes === undefined) return all;
  if (!Array.isArray(nodes) || nodes.length > MAX_IDS || !nodes.every(isText))
    return undefined;
  const ids = new Set<string>(nodes);
  return over(records.filter((record) => ids.has(record.id)));
}

/** The table's page, or undefined for a body to refuse. */
export function answerLinkedTable(body: unknown): object | undefined {
  if (!isFields(body)) return undefined;
  const { draw, start, length } = body;
  const [criteria, sort, rows] = [
    criteriaOf(body),
    sortOf(body),
    restrictedTo(body),
  ];
  if (!isWhole(draw) || !isWhole(start) || !isWhole(length)) return undefined;
  if (length < 1 || length > MAX_PAGE || !criteria || !sort || !rows)
    return undefined;
  const page = rows({ ...criteria, sort, offset: start, limit: length });
  return {
    draw,
    recordsTotal: records.length,
    recordsFiltered: page.total,
    data: page.rows,
  };
}

// The ids of all records that match, or null in their place when they are more than `cap`; undefined for a body to
// refuse. The answer has the form of datatables-backend's recipe
const matchesUpTo =
  (cap: number) =>
  (body: unknown): object | undefined => {
    const criteria = isFields(body) ? criteriaOf(body) : undefined;
    if (criteria === undefined) return undefined;
    const page = all({ ...criteria, limit: cap });
    const tooMany = page.total > cap;
    return {
      nodes: tooMany ? null : page.rows.map((row) => row.id),
      matched: page.total,
      total: records.length,
      too_many: tooMany,
      error: null,
    };
  };
export const answerLinkedMatches = matchesUpTo(GRAPH_CAP);
export const answerAllLinkedMatches = matchesUpTo(GRAPH_CAP_ALL);
