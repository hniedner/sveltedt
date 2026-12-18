// The 20 example orders as JSON, which the page of rows that arrive later fetches once it is shown. Your route reads
// your own data store instead.
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../lib/orders.ts";

export const GET: RequestHandler = () => json(orders);
