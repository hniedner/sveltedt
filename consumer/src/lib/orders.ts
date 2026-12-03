// 20 example orders, in no particular order. Your rows come from your own data; each needs a unique, stable id.
export interface Order {
  id: string;
  name: string;
}

const NUMBERS = "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08";

export const orders: readonly Order[] = NUMBERS.split(" ").map((number) => ({
  id: `o${number}`,
  name: `Order ${number}`,
}));
