// The site's fixed list of 20 synthetic orders, in the order the list page shows them. The order is neither
// ascending nor descending, so a table that sorted the rows would show them differently.
export interface Order {
  id: string;
  name: string;
}

const NUMBERS = "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08";

export const orders: readonly Order[] = NUMBERS.split(" ").map((number) => ({
  id: `o${number}`,
  name: `Order ${number}`,
}));

// The list page's long list (LIST-01): the fixed list, then "Order 21" to "Order 1200" in ascending order, long enough
// for a page of 1000 rows and a page after it
export const longOrders: readonly Order[] = [
  ...orders,
  ...Array.from({ length: 1180 }, (_, i) => ({
    id: `o${String(i + 21)}`,
    name: `Order ${String(i + 21)}`,
  })),
];
