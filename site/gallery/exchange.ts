// The highlighted exchange (spec/site.md, section 14; GAL-28): the staff page's "Request" and "Response" as JSON,
// split in the browser into tokens of the shape Tabs.svelte renders, `[text, class?]`, joined their text. JSON from
// `JSON.stringify` needs no grammar: a string followed by a colon is a key, then strings, numbers (with true, false
// and null), and the punctuation between; white space has no class.
type Token = readonly [string, string?];

const TOKEN =
  /("(?:[^"\\]|\\.)*")(?=\s*:)|("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)|([{}[\],:])/g;
const KINDS = ["json-key", "json-string", "json-number", "json-punct"];

function jsonTokens(json: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  for (const match of json.matchAll(TOKEN)) {
    if (match.index > at) tokens.push([json.slice(at, match.index)]);
    const kind =
      KINDS[match.slice(1).findIndex((group) => group !== undefined)];
    tokens.push([match[0], kind]);
    at = match.index + match[0].length;
  }
  // JSON.stringify's text ends in a token, so nothing follows the last
  return tokens;
}

// The request's parameters as one object: each name as sent and its value, decoded, in the order sent
export const requestTokens = (query: string): Token[] =>
  jsonTokens(
    JSON.stringify(Object.fromEntries(new URLSearchParams(query)), null, 2),
  );

// "Status" and the status; for 200, the body on the lines after it
export const responseTokens = (status: number, body: unknown): Token[] => [
  ["Status "],
  [String(status), "json-number"],
  ...(status === 200
    ? [["\n"] as Token, ...jsonTokens(JSON.stringify(body, null, 2))]
    : []),
];
