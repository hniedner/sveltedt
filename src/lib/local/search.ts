// The smart search. diacritics and the word rules of parseSearch are adapted from DataTables 3.1.5
// (dataTables.mjs: _normalize, filterCreateSearch's smart branch, _filterString),
// MIT License, Copyright SpryMedia Limited and other contributors (full text in NOTICE). Adapted: each word is
// matched within one cell rather than over the cells joined (LOCAL-23); line breaks, U+2028 and U+2029 are spaces
// (DEP-18); the dotless i is i (DEP-21); combining marks are removed from decomposed text too; no HTML entities are
// decoded.
import { isSeen } from "../checks.ts";
import { escapeRegex, fewMarks } from "../client-text.ts";
import { refuseQuery } from "./refusals.ts";

// Decomposed, without its combining marks (DataTables' _normalize, which keeps the marks of text already decomposed)
const diacritics = (text: string): string =>
  fewMarks(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// The text as the search reads it, in a cell and in the search text alike (LOCAL-20 to LOCAL-22); İ loses its dot
// to diacritics
export const fold = (text: string): string =>
  // Printable ASCII is returned as it is, capitals too: a search of such rows takes about 40 % less time
  // (100,000 rows of 20 columns, Node 26, 2026-12-22; #1764)
  // Made true it is only slower, but that "A a" counts as one word; false fails LOCAL-20
  // Stryker disable next-line ConditionalExpression: see above
  /[^ -~]/.test(text)
    ? diacritics(text)
        .replace(/\r\n|[\r\n\u2028\u2029]/g, " ")
        .replace(/\u0131/g, "i")
        // An expression without the flag u does not find some capitals by their small letters: ẞ, ϴ, and those that take
        // two UTF-16 units (Deseret to Adlam). All others it finds either way (work.test.ts)
        .toLowerCase()
    : text;

// The form a case-insensitive expression without the flag u compares a text in (ECMAScript, Canonicalize): each UTF-16
// unit in capitals, but for the units that stay: halves of a pair, and those whose capital such an expression does not
// find, as it is more than one unit or lies in ASCII. Two texts have the same form exactly where `pattern` of the one, from its start to
// its end, finds the other. The units that stay are asked of the host, once, for the first text beyond ASCII; the runs
// between them are put in capitals whole, as one by one a long cell took 60 times as long
let turned: RegExp | undefined;
function turnedRuns(): RegExp {
  let stay = "";
  for (let code = 0x80; code < 0x10000; code++) {
    const unit = String.fromCharCode(code);
    const capital = unit.toUpperCase();
    // An engine's expressions can be older than its capitals: WebKit 27.2 has eight letters whose capitals they miss
    if (capital !== unit && !new RegExp(`^${unit}$`, "i").test(capital))
      stay += unit;
  }
  return new RegExp(`[^\\ud800-\\udfff${stay}]+`, "g");
}
export const caseless = (text: string): string =>
  // Stryker disable next-line ConditionalExpression,Regex: equivalent but for the time
  /[^\0-\x7f]/.test(text)
    ? text.replace((turned ??= turnedRuns()), (run) => run.toUpperCase())
    : text.toUpperCase();

// Words that must occur, and words that must not, as case-insensitive patterns of escaped text; one pattern may stand
// for several words that must not
export interface Words {
  readonly include: readonly RegExp[];
  readonly exclude: readonly RegExp[];
}
// Escaped text is always a valid pattern, so the host refuses one only as too large, when it builds or first compiles
// it: V8 and Firefox compile on the first match, apart for one-byte and two-byte text, hence the test of "Ā"; the
// one-byte compile failed at the length the two-byte one did in V8, Firefox and WebKit for each Latin-1 word measured
// (x, k, s, é, µ, ß, ÿ, a dot; 2026-12-06), so no test of one-byte text is needed. The host's message would repeat
// the whole text, so the refusal says what is wrong without it (LOCAL-46)
export const pattern = (escaped: string): RegExp => {
  try {
    const compiled = new RegExp(escaped, "i");
    compiled.test("\u0100");
    return compiled;
  } catch {
    return refuseQuery(
      `A word of the search or a filter is too long to match (${escaped.length} characters once escaped).`,
    );
  }
};

// A word in straight or curly double quotes is a phrase; a quote that closes nothing stays
// Each without `^` is equivalent: a word is tried only when it starts with the quote, so a match starts at 0
const PHRASES: Readonly<Record<string, RegExp>> = {
  // Stryker disable next-line Regex: see above
  '"': /^"(.*)"$/,
  // Stryker disable next-line Regex: see above
  "\u201C": /^\u201C(.*)\u201D$/,
};
const unquote = (word: string): string =>
  (Object.hasOwn(PHRASES, word.charAt(0))
    ? PHRASES[word.charAt(0)].exec(word)?.[1]
    : undefined) ?? word;

const LETTER = /[\p{L}\p{N}]/u;
// Whether a text says nothing a search reads as a word, but something its reader sees: marks alone, such as a quote
export const isMarks = (text: string): boolean =>
  text !== "" && !LETTER.test(text);

// Whether a text holds `marks`, in time that grows with the text alone (Knuth, Morris and Pratt): the engine's own
// search goes over all of a repeating text again at each place, 16 s for 5,000 quotes in 2,000 texts of 10,000
// (Node 26, 2026-12-27). An ordinary word is looked for by its pattern
export function finder(marks: string): (text: string) => boolean {
  // For each length found so far, the next shorter one that its end can also be the start of
  const shorter = [0];
  const grown = (found: number, sign: string): number => {
    let length = found;
    while (length > 0 && marks[length] !== sign) length = shorter[length - 1];
    return marks[length] === sign ? length + 1 : 0;
  };
  for (let at = 1; at < marks.length; at++)
    shorter.push(grown(shorter[at - 1], marks[at]));
  return (text) => {
    let length = 0;
    for (let at = 0; at < text.length && length < marks.length; at++)
      length = grown(length, text[at]);
    return length === marks.length;
  };
}

// Such a text its reader does see: no space and no invisible character
const isSymbol = (text: string): boolean => isSeen(text) && isMarks(text);

// One part of the search text: a `!` word excludes, and keeps its inner quotes, but not a single letter, digit or
// character one cannot see; another word drops its quotes; an empty word is none
function wordOf(part: string): {
  readonly exclude: boolean;
  readonly word: string;
} {
  const exclude = part.charAt(0) === "!";
  const word = unquote(exclude ? part.substring(1) : part);
  if (exclude)
    return {
      exclude,
      word: word.length > 1 || isSymbol(word) ? word : "",
    };
  return { exclude, word: word.replace(/"/g, "") };
}

// DataTables' split of a search text into words and quoted phrases (filterCreateSearch)
const PARTS = /!?["\u201C][^"\u201D]+["\u201D]|[^ ]+/g;
// Its parts in time linear in the text's length (LOCAL-44): a phrase can close only up to the last closing quote, so
// from the first space after it the parts are the runs of non-spaces, which PARTS would try as phrases one by one
function parts(text: string): string[] {
  const last = Math.max(text.lastIndexOf('"'), text.lastIndexOf("\u201D"));
  const cut = text.indexOf(" ", last);
  // Stryker disable next-line EqualityOperator: `<= 0` is equivalent, a cut at 0 means no closing quote, so no phrase
  if (cut < 0) return text.match(PARTS) ?? [];
  return [
    ...(text.substring(0, cut).match(PARTS) ?? []),
    ...(text.substring(cut).match(/[^ ]+/g) ?? []),
  ];
}

// The words of a search text, split at spaces, a quoted phrase one word (LOCAL-20). A word given again asks nothing
// more, and each is looked for in every cell
function wordsOf(text: string): { include: string[]; exclude: string[] } {
  // White space alone is no word, whichever: the table shows no filter for it
  const words = parts(text.trim() === "" ? "" : escapeRegex(fold(text)))
    .map(wordOf)
    .filter(({ word }) => word !== "");
  const of = (exclude: boolean) => [
    ...new Set(
      words.filter((word) => word.exclude === exclude).map(({ word }) => word),
    ),
  ];
  return { include: of(false), exclude: of(true) };
}
// Far below the length of an expression any host refuses
export const LONG = 10_000;
// Excluded words as few expressions of alternatives: a cell is read once for all of them, where one by one each was
// looked for to its end (200,000 cells, 255 words: 1,254 ms one by one, 6 ms together; Node 26, 2026-12-25). An
// expression stays far below the length a host refuses, so only a word too long by itself is refused
function together(words: readonly string[]): string[] {
  const joined: string[] = [];
  for (const word of words) {
    const last = joined.at(-1);
    if (last === undefined || last.length + word.length > LONG)
      joined.push(word);
    else joined[joined.length - 1] = `${last}|${word}`;
  }
  return joined;
}

// The most words of a search or a text filter. Each that every row holds is looked for in every row, so one request
// could hold a server for long. The table's own fields send at most 255 characters by default, so 128 words. Counted
// before any is made a pattern
const MOST_WORDS = 255;
export function parseSearch(text: string): Words {
  const { include, exclude } = wordsOf(text);
  const count = include.length + exclude.length;
  if (count > MOST_WORDS)
    refuseQuery(
      `The search or a text filter has ${count} words; at most ${MOST_WORDS} are read.`,
    );
  return {
    include: include.map(pattern),
    exclude: together(exclude).map(pattern),
  };
}

export const applies = (words: Words): boolean =>
  words.include.length + words.exclude.length > 0;

// Whether the cells hold every word and none excluded, each word within one cell (LOCAL-20, LOCAL-23)
export const holds = (words: Words, cells: readonly string[]): boolean =>
  words.include.every((word) => cells.some((cell) => word.test(cell))) &&
  !words.exclude.some((word) => cells.some((cell) => word.test(cell)));
