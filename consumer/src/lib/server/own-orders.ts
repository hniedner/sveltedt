// The orders with their region and their margin, and which regions' orders each user may see: a stand-in for your
// database and its access rules.
import { orders } from "../orders.ts";

const REGIONS = ["north", "south"] as const;
export const records = orders.map((order, index) => ({
  ...order,
  region: REGIONS[index % 2] ?? "north",
  margin: index * 5,
}));

const MAY_SEE = new Map<string, readonly string[]>([
  ["ann", ["north"]],
  // May see no region yet
  ["bob", []],
]);

// The regions whose orders a user may see, an empty list for none; undefined for no such user
export const regionsOf = (
  user: string | undefined,
): readonly string[] | undefined =>
  user === undefined ? undefined : MAY_SEE.get(user);
