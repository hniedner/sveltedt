import { untrack } from "svelte";
import { named } from "./client-text.js";

// The places already named, for each list of rows
const told = new WeakMap<readonly unknown[], Set<string>>();

// What a function of the application gives for a row, or `fallback` where it throws: that costs its own part of the row,
// never the table (#1864). The console hears of it once for each place and list of rows, by the row's position alone:
// what was thrown, and a row's id, may hold a value. `rows` is read only then, so no cell depends on the list
export function attempt<T, F>(
  run: () => T,
  fallback: F,
  rows: () => readonly unknown[],
  row: unknown,
  place: string,
  column?: { readonly id: string },
): T | F {
  try {
    return run();
  } catch {
    untrack(() => {
      const list = rows();
      const at = column
        ? `${place} of the column id ${named(column.id)}`
        : place;
      const places = told.get(list) ?? new Set();
      told.set(list, places);
      if (!places.has(at))
        console.error(`SvelteDT: ${at} threw at row ${list.indexOf(row)}.`);
      places.add(at);
    });
    return fallback;
  }
}
