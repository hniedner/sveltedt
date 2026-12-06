// The one consumer file that imports ./query, for the consumer's type check (CON-09): broken types of that export
// fail the check here. Nothing imports this module, so the app's build leaves it out.
import { createLocalQuery } from "@coding_doc/sveltedt/query";
import { orders } from "./orders.ts";
import type { Order } from "./orders.ts";

const query = createLocalQuery({
  rows: orders,
  columns: { name: {} },
  locale: "en",
});

export const firstPage: {
  rows: Order[];
  total: number;
  unfilteredTotal: number;
} = query({ limit: 5 });
