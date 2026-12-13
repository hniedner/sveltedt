// The highlighted exchange's tokens (spec/site.md, section 14, GAL-28): the tab's text split into tokens of the shape
// Tabs.svelte renders, `[text, class?]`. Run on the module's functions; the page's wiring is GAL-04's and GAL-24's.
import { describe, expect, it } from "vitest";
import { requestTokens, responseTokens } from "./exchange.ts";

type Tokens = ReturnType<typeof requestTokens>;

// The tab's text: the tokens' texts joined, as "Copy" rebuilds it (GAL-26)
const joined = (tokens: Tokens) => tokens.map(([text]) => text).join("");
// The coloured tokens alone, in order, but the punctuation; the white space between them has no class
const coloured = (tokens: Tokens) =>
  tokens.filter(([, kind]) => kind !== undefined && kind !== "json-punct");

// @spec("GAL-28")
describe("GAL-28: the highlighted exchange's tokens join to the tab's text and give each kind its own class", () => {
  it("a request: one JSON object of the decoded parameters in the order sent, keys and strings", () => {
    const tokens = requestTokens("order%5B0%5D%5Bdir%5D=asc&draw=1&q=a%20b%22");
    expect(joined(tokens)).toBe(
      '{\n  "order[0][dir]": "asc",\n  "draw": "1",\n  "q": "a b\\""\n}',
    );
    expect(coloured(tokens)).toEqual([
      ['"order[0][dir]"', "json-key"],
      ['"asc"', "json-string"],
      ['"draw"', "json-key"],
      ['"1"', "json-string"],
      ['"q"', "json-key"],
      ['"a b\\""', "json-string"],
    ]);
    expect(
      tokens.filter(([, kind]) => kind === "json-punct").map(([text]) => text),
    ).toEqual(["{", ":", ",", ":", ",", ":", "}"]);
  });

  it("a status other than 200: the status, and no body", () => {
    expect(responseTokens(400, undefined)).toEqual([
      ["Status "],
      ["400", "json-number"],
    ]);
  });

  it("a 200 body: each kind of JSON its class, the text indented by two spaces", () => {
    const body = {
      draw: 3,
      data: [
        {
          name: 'Aiko "A"',
          ok: true,
          x: null,
          n: -1.5,
          e: 1e21,
          "a:b": "c: d",
        },
      ],
    };
    const tokens = responseTokens(200, body);
    expect(joined(tokens)).toBe(`Status 200\n${JSON.stringify(body, null, 2)}`);
    expect(coloured(tokens)).toEqual([
      ["200", "json-number"],
      ['"draw"', "json-key"],
      ["3", "json-number"],
      ['"data"', "json-key"],
      ['"name"', "json-key"],
      ['"Aiko \\"A\\""', "json-string"],
      ['"ok"', "json-key"],
      ["true", "json-number"],
      ['"x"', "json-key"],
      ["null", "json-number"],
      ['"n"', "json-key"],
      ["-1.5", "json-number"],
      ['"e"', "json-key"],
      ["1e+21", "json-number"],
      ['"a:b"', "json-key"],
      ['"c: d"', "json-string"],
    ]);
  });
});
