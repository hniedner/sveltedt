// A DataTables server-side route over the 20 example orders: it reads the request the connection helper sends,
// matches the global search and the Order column's search as text that the name contains, ignoring case, sorts by the
// name when the first order entry names its column, and answers one page of the matching rows. Your route queries your
// own data store instead.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";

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
  const search = (query.get("search[value]") ?? "").toLowerCase();
  const name = (query.get("columns[1][search][value]") ?? "").toLowerCase();
  const matching = orders.filter((order) => {
    const text = order.name.toLowerCase();
    return text.includes(search) && text.includes(name);
  });
  if (query.get("order[0][column]") === "1") {
    const sign = query.get("order[0][dir]") === "desc" ? -1 : 1;
    matching.sort((a, b) => sign * a.name.localeCompare(b.name, "en"));
  }
  return json({
    draw,
    recordsTotal: orders.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
  });
};
