// The linked-views guide's restriction read from an address. No page, as for answer-options.spec.ts: Playwright's loader
// runs the consumer's module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { onlyIds } = (await import(
  new URL("../../consumer/src/lib/restriction.ts", import.meta.url).href
)) as { onlyIds: (params: URLSearchParams) => string[] | null };

const ids = (count: number) =>
  Array.from({ length: count }, (_, index) => `o${index}`).join(",");
const ROWS: [string, string, number | string[] | null][] = [
  ["no restriction gives null, all rows", "page=2", null],
  [
    "ids are read in their order, each once",
    "only=o03,o07,o03",
    ["o03", "o07"],
  ],
  ["an empty restriction shows no row", "only=", []],
  ["ids of another form alone show no row", "only=x,..,%00,o1%0A,7", []],
  ["an id of another form is left out", "only=o03,<b>", ["o03"]],
  ["100 ids are read", `only=${ids(100)}`, 100],
  ["101 ids show no row", `only=${ids(101)}`, []],
];
for (const [name, address, expected] of ROWS)
  test(name, () => {
    const read = onlyIds(new URLSearchParams(address));
    expect(typeof expected === "number" ? read?.length : read).toEqual(
      expected,
    );
  });
