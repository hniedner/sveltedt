// A DataTables server-side route over the 20 example orders: it reads the request the connection helper sends,
// matches the global search and the Order column's search as text that the name contains, ignoring case, sorts by the
// name when the first order entry names its column, and answers one page of the matching rows. Your route queries your
// own data store instead.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";
import { plainRows } from "../../../lib/plain-rows.ts";

const byName = new Intl.Collator("en");
// Each row with the fields the table shows, as text: a stored value of another kind must not fail every request
const rows = plainRows(orders, ["id", "name"]).map((row) => ({
  id: row?.id,
  name: `${(row?.name ?? "") as string}`,
}));

// A whole number written in one to nine digits, as a number; undefined for anything else
function whole(text: string | null): number | undefined {
  return text !== null && /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

export const GET: RequestHandler = ({ url }) => {
  const query = url.searchParams;
  const draw = whole(query.get("draw"));
  const start = whole(query.get("start"));
  const length = whole(query.get("length"));
  // Refuse what the page never sends, a page of more than 100 rows included
  if (draw === undefined || start === undefined || !length || length > 100)
    error(400, "Invalid paging.");
  const search = query.get("search[value]") ?? "";
  const name = query.get("columns[1][search][value]") ?? "";
  // The table's own fields send at most 255 characters by default
  if ([...search].length > 255 || [...name].length > 255)
    error(400, "Invalid search.");
  const matching = rows.filter(({ name: shown }) => {
    const text = shown.toLowerCase();
    return (
      text.includes(search.toLowerCase()) && text.includes(name.toLowerCase())
    );
  });
  if (query.get("order[0][column]") === "1") {
    const sign = query.get("order[0][dir]") === "desc" ? -1 : 1;
    matching.sort((a, b) => sign * byName.compare(a.name, b.name));
  }
  return json({
    draw,
    recordsTotal: rows.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
  });
};
