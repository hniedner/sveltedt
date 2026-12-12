// The saved column states, by visitor: the value of a cookie the column-state page's load sets. Any client can ask the
// load for a new visitor, so the map keeps at most `CAP` of them and drops the oldest: with the route's cap on a state,
// at most 16 MB. Your application keys the
// states by its signed-in user instead (from your authentication, `locals.user` after your hook, for example) and keeps
// them in its own database; a map in memory is lost when the server restarts.
import type { DataTableColumnState } from "@coding_doc/sveltedt";
import { read } from "../column-state.ts";

export const VISITOR = "sdt-visitor";
export const states = new Map<string, DataTableColumnState>();
const CAP = 1000;

// A new visitor, with the default state
export function newVisitor(): string {
  if (states.size >= CAP) states.delete(states.keys().next().value ?? "");
  const visitor = crypto.randomUUID();
  states.set(visitor, read(undefined));
  return visitor;
}
