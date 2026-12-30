// A stand-in for a route of datatables-backend whose Category column has `options=True`: it reads the page, the
// search and the Category filter of the request, and answers the rows and, under `columnControl`, the categories there are, as the
// backend writes them. Your route queries your own data store instead.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";

const CATEGORIES = ["Books", "Games", "Add-ons & more"];
const rows = orders.map((order, index) => ({
  ...order,
  category: CATEGORIES[index % CATEGORIES.length],
}));

// A whole number written in one to nine digits, as a number; undefined for anything else
const whole = (text: string | null): number | undefined =>
  text !== null && /^\d{1,9}$/.test(text) ? Number(text) : undefined;

export const GET: RequestHandler = ({ url }) => {
  const query = url.searchParams;
  const draw = whole(query.get("draw"));
  const start = whole(query.get("start"));
  const length = whole(query.get("length"));
  if (draw === undefined || start === undefined || !length || length > 100)
    error(400, "Invalid paging.");
  // The helper writes the selected values as `^(v1|v2)$`, each escaped by backslashes, as "Add\-ons": they are read back
  // and compared, so no pattern of the request is run
  const wanted = query.get("columns[2][search][value]") ?? "";
  const values = (wanted.slice(2, -2).match(/(?:\\.|[^\\|])+/gs) ?? []).map(
    (value) => value.replace(/\\(.)/gs, "$1"),
  );
  const search = (query.get("search[value]") ?? "").toLowerCase();
  const matching = rows.filter(
    ({ name, category }) =>
      (wanted === "" || values.includes(category)) &&
      `${name} ${category}`.toLowerCase().includes(search),
  );
  return json({
    draw,
    recordsTotal: rows.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
    columnControl: {
      category: CATEGORIES.map((value) => ({
        label: value.replaceAll("&", "&amp;"),
        value,
      })),
    },
  });
};
