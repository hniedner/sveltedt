// The 20 example orders in pieces of five, each with the number of all, which the page of rows in pieces asks for one
// after the other. Your route reads your own data store instead: the rows from `from` on, in an order that stays.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";

export const GET: RequestHandler = ({ url }) => {
  const from = url.searchParams.get("from") ?? "";
  if (!/^\d{1,9}$/.test(from)) error(400, "Invalid start.");
  const start = Number(from);
  return json({ rows: orders.slice(start, start + 5), total: orders.length });
};
