// Every kind of value JSON can hold, where a type says text: what a server's answer can bring into a row, a choice or a
// name (src/lib/json-values.test.ts). A new way for data to reach the table is tried with this list
export interface JsonRow {
  id: string;
  v: unknown;
}

const nested = (depth: number): string =>
  `${"[".repeat(depth)}1${"]".repeat(depth)}`;
// More than 100 lists in one another have no text
const DEEP = nested(500);
export const JSON_VALUES: readonly string[] = [
  "null",
  "true",
  "false",
  "0",
  "-1.5",
  "1e21",
  "1798150000000",
  '""',
  '"  "',
  '"text"',
  '"Zoë (a|b) \\\\ $1"',
  '"5"',
  '"2024-01-01"',
  '"<b>x</b>"',
  '"\\u0000\\ud83d\\u200b"',
  "[]",
  "[null]",
  '["red","blue"]',
  '[1,[2,{"a":null}]]',
  nested(100),
  DEEP,
  "{}",
  '{"a":{"b":[1]}}',
  '{"toString":1}',
  '{"toString":null,"valueOf":null}',
  '{"__proto__":{"toString":1}}',
  '{"constructor":1,"length":3}',
  '{"value":"a","label":"b"}',
];

// The text a cell shows of the value: `String`'s, or nothing for one that has none and for a list too deep
export function shownText(value: unknown): string {
  try {
    if (JSON.stringify(value) === DEEP) return "";
    return `${(value ?? "") as string}`;
  } catch {
    return "";
  }
}
