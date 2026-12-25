// The address page's query in the page's address, and back: the column map its server load and page share, and
// `parse` and `format`. The address is text anyone can put in a link, so `parse` builds the query field by field and a
// value the page could not have written gives that field's default. `format` writes every field the page's table can
// change, so `parse(format(query))` is the same query: a field it dropped would be lost on the next page press.
import type {
  ConnectionColumn,
  ConnectionQuery,
} from "@coding_doc/sveltedt/connection";

export const map: ConnectionColumn[] = [
  { data: "id", name: "id" },
  { data: "name", name: "name", id: "name" },
];

// The page size; the page offers no other, so the address does not carry it
export const LIMIT = 5;

// What `parse` reads: the address's parameters, `page.url.searchParams` among them (read-only there)
type Params = Pick<URLSearchParams, "get">;

// The longest text the table's filter and search fields accept, in code points (its `maxLength` default)
const MAX = 255;

// The text at `key`, or "" when it is absent or one the table's fields never give: longer than they accept, with white
// space around it, or with a control character in it
function text(params: Params, key: string): string {
  const value = params.get(key) ?? "";
  return [...value].length > MAX ||
    value !== value.trim() ||
    /\p{Cc}/u.test(value)
    ? ""
    : value;
}

export function parse(params: Params): ConnectionQuery {
  const sort = params.get("sort");
  const name = text(params, "name");
  const offset = params.get("offset") ?? "";
  return {
    sort:
      sort === "name" || sort === "-name"
        ? [{ id: "name", direction: sort === "name" ? "asc" : "desc" }]
        : [],
    filters: name === "" ? {} : { name: { kind: "text", text: name } },
    search: text(params, "search"),
    offset: /^\d{1,9}$/.test(offset) ? Number(offset) : 0,
    limit: LIMIT,
  };
}

export function format(query: ConnectionQuery): string {
  const params = new URLSearchParams();
  const lead = query.sort?.[0];
  if (lead) params.set("sort", lead.direction === "desc" ? "-name" : "name");
  const name = query.filters?.name;
  if (name?.kind === "text" && name.text !== "") params.set("name", name.text);
  if (query.search) params.set("search", query.search);
  if (query.offset) params.set("offset", String(query.offset));
  return params.toString();
}
