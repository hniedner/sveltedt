// P of spec/site.md, section 7 ("The people route"): the request the connection helper builds for the six people
// columns, each mapped as `{ data, name, id }` with its column's name, the query `{ limit: 10 }` and draw 1, as the
// pairs it sends. The helper's request builder is not in the package's exports (only `createConnection` is), so P is
// written out as `buildRequest` and `toParams` of src/lib/connection/request.ts produce it: draw, start, length,
// search, then for each column data, name, searchable, orderable and its empty search, and no order entry.
const COLUMNS = ["name", "position", "office", "age", "start", "salary"];

export const P: readonly (readonly [string, string])[] = [
  ["draw", "1"],
  ["start", "0"],
  ["length", "10"],
  ["search[value]", ""],
  ["search[regex]", "false"],
  ...COLUMNS.flatMap((name, i): [string, string][] => [
    [`columns[${String(i)}][data]`, name],
    [`columns[${String(i)}][name]`, name],
    [`columns[${String(i)}][searchable]`, "true"],
    [`columns[${String(i)}][orderable]`, "true"],
    [`columns[${String(i)}][search][value]`, ""],
    [`columns[${String(i)}][search][regex]`, "false"],
  ]),
];

/**
 * P with the pairs of `changes` set (a null value removes the pair) and `added` appended after them, so that a key
 * can be sent twice; as the query string a request carries.
 */
export function peopleQuery(
  changes: Readonly<Record<string, string | null>> = {},
  added: readonly (readonly [string, string])[] = [],
): URLSearchParams {
  const pairs = new Map(P);
  for (const [key, value] of Object.entries(changes))
    if (value === null) pairs.delete(key);
    else pairs.set(key, value);
  return new URLSearchParams([...pairs, ...added].map(([k, v]) => [k, v]));
}
