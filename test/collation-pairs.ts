// LOCAL-11's table (spec/local.md), the one copy that LOCAL-11's test in Node (src/lib/local/order.test.ts) and
// LOCAL-42's in each browser (site/browser/local-collation.spec.ts) both read. Outside src/lib: the package packs that.
export type Result = "before" | "tie";
/** First value, second value, the locale, and the result of ordering the two ascending. */
export type Pair = [string, string, string, Result];

/**
 * The ids, rows a and b given in that order, of the ascending order a result means, in both given orders: "before"
 * puts the first value first either way, a tie keeps the given order.
 */
export const expectedOrders = (result: Result) => ({
  firstThenSecond: ["a", "b"],
  secondThenFirst: result === "before" ? ["b", "a"] : ["a", "b"],
});

const pair = (
  first: string,
  second: string,
  result: Result,
  locale = "en",
): Pair => [first, second, locale, result];
const pairs = (firsts: string[], seconds: string[], result: Result) =>
  firsts.map((first, i) => pair(first, seconds[i], result));

export const COLLATION_PAIRS: Pair[] = [
  pair("item2", "item10", "before"),
  pair("a b", "ab", "before"),
  pair("a-b", "ab", "before"),
  pair("e", "é", "before"),
  pair("3.2", "3.14", "before"),
  pair("-2", "-10", "before"),
  ...pairs(
    ["ss", "ae", "s", "x2", "1", "1/2"],
    ["ß", "æ", "ſ", "x²", "①", "½"],
    "before",
  ),
  ...pairs(
    ["Apple", "１０", "ＡＢＣ", "ｶ", "か"],
    ["apple", "10", "ABC", "カ", "カ"],
    "tie",
  ),
  ...pairs(
    ["ﬁ", "ﬀ", "ﬆ", "Ǆ", "ℌ", "ⓐ", "𝐀"],
    ["fi", "ff", "st", "DŽ", "H", "a", "A"],
    "tie",
  ),
  ...pairs(
    ["a\u00A0b", "e\u0301", "007", "a\u200Bb", "a\u00ADb", "٣"],
    ["a b", "é", "7", "ab", "ab", "3"],
    "tie",
  ),
  pair("i", "ı", "before"),
  pair("ı", "i", "before", "tr"),
  pair("IŞIK", "ışık", "tie", "tr"),
  pair("İ", "i", "tie", "tr"),
  pair("Istanbul", "istanbul", "before", "tr"),
];

/** The pair as a readable label with every character outside printable ASCII written as its code point. */
export const show = (text: string): string =>
  text.replace(
    /[^\x21-\x7e]/gu,
    (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`,
  );
