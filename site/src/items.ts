// The local page's 25 synthetic items (spec/site.md, section 11), in an order that no column sorts them in. Item n has
// no region when n is a multiple of 5, else a region by n modulo 4, and an amount of ((17n modulo 25) + 1) times
// 12.5, so each region, and no region, holds 5 items and no two amounts are equal.
export interface Item {
  id: string;
  name: string;
  region: string;
  amount: number;
}

const REGIONS = ["North", "South", "East", "West"];

export const items: readonly Item[] = Array.from({ length: 25 }, (_, k) => {
  const n = ((k * 7) % 25) + 1;
  return {
    id: `i${n}`,
    name: `Item ${n}`,
    region: n % 5 === 0 ? "" : (REGIONS[n % 4] ?? ""),
    amount: (((n * 17) % 25) + 1) * 12.5,
  };
});
