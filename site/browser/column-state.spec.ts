// The consumer's column-state page reads a stored column state field by field (spec/package.md CON-55, its contract
// check). No page: Playwright's loader runs the consumer's module, as for url-query.spec.ts, with the types its export
// promises.
import type { DataTableColumnState } from "@coding_doc/sveltedt";
import { expect, test } from "@playwright/test";

const { read } = (await import(
  new URL("../../consumer/src/lib/column-state.ts", import.meta.url).href
)) as { read: (stored: unknown) => DataTableColumnState };

const EMPTY = { hidden: [], order: null, widths: {} };
const ROWS: [string, unknown, DataTableColumnState][] = [
  ["undefined", undefined, EMPTY],
  ["null", null, EMPTY],
  ["a string", "x", EMPTY],
  ["a list", [], EMPTY],
  ["fields of the wrong type", { hidden: "a", order: "b", widths: [1] }, EMPTY],
  ["a list holding a number", { hidden: ["a", 1] }, EMPTY],
  [
    "a list of 101 ids",
    { hidden: Array.from({ length: 101 }, (_, i) => `c${i}`) },
    EMPTY,
  ],
  [
    "widths with 101 entries",
    {
      widths: Object.fromEntries(
        Array.from({ length: 101 }, (_, i) => [`c${i}`, 100]),
      ),
    },
    EMPTY,
  ],
  [
    "ids that name no column, and widths that are not finite numbers",
    {
      hidden: ["gone"],
      order: ["gone", "name"],
      widths: { gone: 90, name: "1", code: Number.NaN },
    },
    { hidden: ["gone"], order: ["gone", "name"], widths: { gone: 90 } },
  ],
];

// @spec("CON-55")
test.describe("CON-55, read", () => {
  for (const [name, stored, state] of ROWS)
    test(`read gives each field only where it has its type: ${name}`, () => {
      expect(read(stored)).toEqual(state);
    });
});
