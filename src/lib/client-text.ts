// The client's text in a refusal and in a pattern, one rule for the connection helper and the local data source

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
