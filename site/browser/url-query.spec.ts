// The consumer's address page keeps the connection helper's query in its address (CON-52, its contract check):
// `format` writes a query as address parameters and `parse` reads them back, as untrusted text. No page: Playwright's
// loader runs the consumer's module, which Vitest cannot (its transform reads consumer/tsconfig.json, whose base
// SvelteKit writes only in the consumer's install). The module is typed by the consumer's own check (CON-09), where
// its import of the package resolves; here it is loaded by a computed path, with the types its exports promise.
import type { ConnectionQuery } from "@coding_doc/sveltedt/connection";
import { expect, test } from "@playwright/test";

const { format, LIMIT, parse } = (await import(
  new URL("../../consumer/src/lib/url-query.ts", import.meta.url).href
)) as {
  format: (query: ConnectionQuery) => string;
  LIMIT: number;
  parse: (params: URLSearchParams) => ConnectionQuery;
};

const SORTS: ConnectionQuery["sort"][] = [
  [],
  [{ id: "name", direction: "asc" }],
  [{ id: "name", direction: "desc" }],
];
// Text the address has to carry: a space, the separators, the escape and fragment characters, non-ASCII letters, an
// already percent-encoded look-alike, and 255 code points of which the first is an astral one (256 UTF-16 units)
const TEXTS = [
  "Order 1",
  "a&b",
  "a=b",
  "a+b",
  "100%",
  "a%20b",
  "x#y",
  "Zoë Ünï ß 日本",
  `😀${"x".repeat(254)}`,
];
const OFFSETS = [0, 5, 10];

const query = (
  sort: ConnectionQuery["sort"],
  name: string | undefined,
  search: string | undefined,
  offset: number,
): ConnectionQuery => ({
  sort,
  filters: name === undefined ? {} : { name: { kind: "text", text: name } },
  search: search ?? "",
  offset,
  limit: LIMIT,
});
const read = (text: string) => parse(new URLSearchParams(text));

// @spec("CON-52")
test.describe("CON-52, the address's query", () => {
  test("parse(format(q)) is q for every query the page can reach", () => {
    let checked = 0;
    for (const sort of SORTS)
      for (const name of [undefined, ...TEXTS])
        for (const search of [undefined, ...TEXTS])
          for (const offset of OFFSETS) {
            const q = query(sort, name, search, offset);
            expect(read(format(q))).toEqual(q);
            checked++;
          }
    expect(checked).toBe(3 * 10 * 10 * 3);
  });

  test("the empty query is the empty address; each field is written under its key, in order, and only off its default", () => {
    expect(format(query([], undefined, undefined, 0))).toBe("");
    // A cleared filter field leaves no key: its text is ""
    expect(format(query([], "", "", 0))).toBe("");
    expect(format(query(SORTS[1] ?? [], "a b", "c&d", 5))).toBe(
      "sort=name&name=a+b&search=c%26d&offset=5",
    );
    expect(format(query(SORTS[2] ?? [], undefined, undefined, 10))).toBe(
      "sort=-name&offset=10",
    );
  });

  // Each untrusted value gives its own field's default; the other fields keep what the address held
  const KEPT = { name: "Zoë 1", search: "a&b", offset: "5", sort: "-name" };
  const keptWith = (field: keyof typeof KEPT, value: string) =>
    new URLSearchParams({ ...KEPT, [field]: value });
  const DEFAULTS = {
    sort: [] as ConnectionQuery["sort"],
    name: {} as ConnectionQuery["filters"],
    search: "",
    offset: 0,
  };
  const keptQuery = (except: keyof typeof KEPT): ConnectionQuery => ({
    sort:
      except === "sort" ? DEFAULTS.sort : [{ id: "name", direction: "desc" }],
    filters:
      except === "name"
        ? DEFAULTS.name
        : { name: { kind: "text", text: KEPT.name } },
    search: except === "search" ? DEFAULTS.search : KEPT.search,
    offset: except === "offset" ? DEFAULTS.offset : 5,
    limit: LIMIT,
  });
  const untrusted: [keyof typeof KEPT, string, string][] = [
    ["sort", "up", "up"],
    ["sort", "name,-name", "name,-name"],
    ["sort", "-id", "-id"],
    ["sort", "a column the page no longer has", "-price"],
    ["name", "256 astral code points", "😀".repeat(256)],
    ["name", "256 ASCII code points", "x".repeat(256)],
    ["name", "white space alone", "  "],
    ["name", "white space at its end", "Order "],
    ["search", "a no-break space", "\u00a0"],
    ["search", "a control character", "a\u0000b"],
    ["search", "256 astral code points", "😀".repeat(256)],
    ["search", "256 ASCII code points", "x".repeat(256)],
    ["offset", "-3", "-3"],
    ["offset", "1.5", "1.5"],
    ["offset", "5e2", "5e2"],
    ["offset", "1234567890", "1234567890"],
    ["offset", "empty", ""],
  ];
  for (const [field, label, value] of untrusted)
    test(`${field} of ${label}: that field's default, the others kept`, () => {
      expect(parse(keptWith(field, value))).toEqual(keptQuery(field));
    });

  test("an offset of nine digits is kept, and other keys are ignored", () => {
    expect(read("offset=123456789&x=1&limit=100").offset).toBe(123456789);
    expect(read("offset=123456789&x=1&limit=100").limit).toBe(LIMIT);
    expect(read("x=1&limit=100")).toEqual(query([], undefined, undefined, 0));
  });
});
