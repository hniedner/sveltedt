// A DataTables server-side route over the 20 example orders: it reads the request the connection helper sends,
// matches the global search and the Order column's search as text that the name contains, ignoring case, and answers
// one page of the matching rows. Your route queries your own data store instead.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";

// A whole number, 0 or more, or undefined for anything else
function whole(text: string | null): number | undefined {
  const number = Number(text);
  return text !== null && Number.isSafeInteger(number) && number >= 0
    ? number
    : undefined;
}

export const GET: RequestHandler = ({ url }) => {
  const query = url.searchParams;
  const draw = whole(query.get("draw"));
  const start = whole(query.get("start"));
  const length = whole(query.get("length"));
  if (draw === undefined || start === undefined || !length)
    error(400, "Invalid paging.");
  const search = (query.get("search[value]") ?? "").toLowerCase();
  const name = (query.get("columns[1][search][value]") ?? "").toLowerCase();
  const matching = orders.filter((order) => {
    const text = order.name.toLowerCase();
    return text.includes(search) && text.includes(name);
  });
  return json({
    draw,
    recordsTotal: orders.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
  });
};
