// The client's and the data's texts, one rule for the connection helper, the local data source and the table

// A column id as a refusal names it (LOCAL-05, LOCAL-63): past 64 UTF-16 units by its length alone, else as JSON writes
// it (its short escapes `\n`, `\t` and the like included) with every other control, format and separator character as
// `\u` and four hex digits, an astral one as its two units,
// so a client's id cannot split a log line, reorder its text or hide in it (CONN-58)
const UNSEEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
export const named = (id: string): string =>
  id.length > 64
    ? `an id of ${id.length} characters`
    : JSON.stringify(id).replace(UNSEEN, (char) =>
        Array.from(
          char.split(""),
          (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
        ).join(""),
      );

// The text with each of `/ . * + ? | ( ) [ ] { } \ $ ^ -` behind a backslash: adapted from DataTables 3.1.5
// (dataTables.mjs: reRegexCharacters and escapeRegex), MIT License, Copyright SpryMedia Limited and other contributors
// (full text in NOTICE); the set is theirs (CONN-10)
export const escapeRegex = (text: string): string =>
  text.replace(/[/.*+?|()[\]{}\\$^-]/g, "\\$&");

// The text with no more than 30 combining marks in a row, more than any language writes and as many as Unicode's
// "stream-safe" text holds: the engines' `normalize` and a collator's `compare` take time that grows with the square of
// such a run (24,000 marks: 0.6 s)
// Every run is matched, a short one too: passed over, each of its marks would be tried as a start
export const fewMarks = (text: string): string =>
  // A shorter text cannot hold so many: only faster
  // Stryker disable next-line ConditionalExpression,EqualityOperator: see above
  text.length > 30 ? text.replace(/(\p{M}{1,30})\p{M}*/gu, "$1") : text;

// Whether the list holds lists more than 100 deep. The engine takes time that grows with the square of the depth to give
// such a list's text: 1,000 of 4 KB each, 2,000 deep, took 3 s (Node 26, 2026-12-27). `open` are the lists being read:
// one that holds itself is no deeper for it, and the engine gives nothing for it there
const isDeep = (list: readonly unknown[], open: unknown[] = []): boolean => {
  open.push(list);
  const deep =
    open.length > 100 ||
    list.some(
      (item) =>
        Array.isArray(item) && !open.includes(item) && isDeep(item, open),
    );
  open.pop();
  return deep;
};

// The text a cell shows of a column's `value`: its type says text, but an answer can hold any JSON there. What gives no
// text, as `{"toString": 1}` does not, shows nothing, and so does a list too deep, in the search, the filters and the
// sort too
export function cellText(value: unknown): string {
  try {
    return Array.isArray(value) && isDeep(value)
      ? ""
      : `${(value ?? "") as string}`;
  } catch {
    return "";
  }
}

// Whether a letter of the text holds four marks or more, which would paint over what is above and below its cell
export const isPiled = (text: string): boolean => /\p{M}{4}/u.test(text);
