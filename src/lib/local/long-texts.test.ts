// @vitest-environment node
// Every way a text of any length goes into the query function, with texts made to be slow: the time grows with the
// text's length, not faster. A person who can store one cell, or send one search, would otherwise hold a server's
// process. The engine's own functions are behind some of it: `normalize` and a collator's `compare` take time that grows
// with the square of a run of combining marks in the wrong order. A new use of a text belongs in this list
import { describe, expect, it } from "vitest";
import { takesLinearTime } from "../../../test/growth.ts";
import { createLocalQuery } from "./query.ts";
import type { DataTableQuery } from "../types.ts";
import type { LocalColumn } from "./query.ts";

const TEXTS: Record<string, (length: number) => string> = {
  "accents in the wrong order": (n) =>
    `a${"\u0301".repeat(n / 2)}${"\u0316".repeat(n / 2)}`,
  "Hebrew points in the wrong order": (n) =>
    `\u05d0${"\u05b1".repeat(n / 2)}${"\u05b0".repeat(n / 2)}`,
  "opening quotes": (n) => "\u201c ".repeat(n / 2),
  "straight quotes": (n) => '" '.repeat(n / 2),
  "digits with a letter at the end": (n) => `${"1".repeat(n)}x`,
  "a number with a long fraction": (n) => `1.${"0".repeat(n)}x`,
  "a date with a long fraction": (n) => `2026-01-01T00:00:00.${"0".repeat(n)}x`,
  "spaces before a letter": (n) => `${" ".repeat(n)}x`,
  "line breaks": (n) => "\r\n".repeat(n / 2),
  "one letter": (n) => "a".repeat(n),
};
const query = (
  cells: readonly string[],
  asked: Omit<DataTableQuery, "limit">,
  entry: LocalColumn<{ v: string }> = {},
) =>
  createLocalQuery<{ v: string }>({
    rows: cells.map((v) => ({ v })),
    columns: { v: entry },
    locale: "en",
  })({ limit: 10, ...asked });
const sort = [{ id: "v", direction: "asc" as const }];
const USES: Record<string, (text: string) => unknown> = {
  "the search": (text) => query(["x"], { search: text }),
  "a cell that is searched": (text) => query([text], { search: "x" }),
  "a text filter": (text) =>
    query(["x"], { filters: { v: { kind: "text", text } } }),
  "a cell that a text filter reads": (text) =>
    query([text], { filters: { v: { kind: "text", text: "x" } } }),
  "a cell that a selection reads": (text) =>
    query([text], { filters: { v: { kind: "categorical", selected: ["x"] } } }),
  "a value selected again and again": (text) =>
    query(["x", "y"], {
      filters: { v: { kind: "categorical", selected: Array.from(text) } },
    }),
  "two cells that are sorted as text": (text) =>
    query([`${text}\u0317`, `${text}\u0318`], { sort }),
  "two cells that are sorted as numbers": (text) =>
    query([text, `${text}1`], { sort }, { type: "number" }),
  "two cells that are sorted as dates": (text) =>
    query([text, `${text}1`], { sort }, { type: "date" }),
};

describe.each(Object.entries(USES))("a long text as %s", (_use, run) => {
  it.each(Object.entries(TEXTS))(
    "%s: time that grows with its length",
    (_text, of) => {
      const { small, large, linear } = takesLinearTime(
        (length) => run(of(length)),
        24_000,
      );
      expect(linear, `6,000: ${small} ms, 24,000: ${large} ms`).toBe(true);
    },
  );
});

it("a word with more marks than a text of any language has is found by its first 30 and more", () => {
  const point = "\u05b0";
  const rows = [`\u05d0${point.repeat(30)}`, `\u05d0${point.repeat(40)}`];
  expect(query(rows, { search: rows[1] }).rows).toHaveLength(2);
  expect(
    query(rows, { search: `\u05d0${point.repeat(29)}` }).rows,
  ).toHaveLength(2);
});

it("a value selected 8,000 times is tried once for each different cell", () => {
  const cells = Array.from({ length: 10_000 }, (_, index) => `c${index}`);
  const time = (times: number) => {
    const selected = Array.from({ length: times }, () => "w");
    return takesLinearTime(
      () => query(cells, { filters: { v: { kind: "categorical", selected } } }),
      1,
    ).large;
  };
  expect(time(8_000)).toBeLessThan(time(1) * 5 + 50);
});

// Over 1,000 characters the text is compared a piece at a time
it("orders long texts by their first difference, wherever it is, and a text before a longer one that starts with it", () => {
  const long = "a".repeat(2_500);
  const cells = [`${long}c`, `${long}b2`, long, `${long}b10`, `b${long}`];
  const sorted = (direction: "asc" | "desc") =>
    query(cells, { sort: [{ id: "v", direction }] }).rows.map(({ v }) =>
      cells.indexOf(v),
    );
  expect(sorted("asc")).toEqual([2, 1, 3, 0, 4]);
  expect(sorted("desc")).toEqual([4, 0, 3, 1, 2]);
  // The second is as long as one piece, and the first goes on past it
  const one = ["a".repeat(1_000) + "b", "a".repeat(1_000)];
  expect(query(one, { sort }).rows.map(({ v }) => v)).toEqual([one[1], one[0]]);
  // Two that differ in case alone, past the first piece, tie: the rows keep their order
  const tied = [`${long}X`, `${long}x`];
  expect(query(tied, { sort }).rows.map(({ v }) => v)).toEqual(tied);
  // As do two whose numbers have other zeros in front, one of them before the cut
  const start = "x".repeat(900);
  const zeros = ["07", "7"].map((n) => `${start}${n}${"x".repeat(110)}1b`);
  expect(query(zeros, { sort }).rows.map(({ v }) => v)).toEqual(zeros);
  // The second ends with the number the cut stands before
  const ends = [`${"x".repeat(1_010)}1 b`, `${"x".repeat(1_010)}1`];
  expect(query(ends, { sort }).rows.map(({ v }) => v)).toEqual(
    ends.toReversed(),
  );
});

it.each([
  ["2", "10"],
  ["1234567", "1234568"],
  ["9".repeat(40), `1${"0".repeat(40)}`],
  ["\u0662", "\u0661\u0660"],
])(
  "orders a number across the 1,000th character by its value: %s before %s",
  (low, high) => {
    for (const before of [
      960, 994, 999, 1_000, 1_010, 1_037, 1_039, 1_040, 1_041, 2_037, 2_079,
      2_081,
    ]) {
      const cells = [high, low].map((end) => "a".repeat(before) + end);
      expect(query(cells, { sort }).rows.map(({ v }) => v)).toEqual(
        cells.toReversed(),
      );
    }
  },
);

it("orders long texts the same way whatever order the rows come in, and by the text ahead of a number as by all of it", () => {
  const x = "x".repeat(1_037);
  const digit = "\u{1d7ce}";
  for (const three of [
    [`${x}1😀122`, `${x}2 1 👍`, `${x}👍 122😀`],
    [`${x}${digit.repeat(8)}`, `x${x}${digit}1aa`, `${x}5`],
    [`${x}1a`, `${x}12`, `${x}007`],
    [`${x}-1`, `${x}1`, `${x}a`],
    [x.slice(7), `${x.slice(7)}1234567890a`, `${x.slice(7)}123456789012`],
  ]) {
    const [a = "", b = "", c = ""] = three;
    const orders = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ].map((cells) => query(cells, { sort }).rows.map(({ v }) => v));
    // Compared whole, as texts this short can be
    const whole = three.toSorted(
      new Intl.Collator("en", { numeric: true, sensitivity: "accent" }).compare,
    );
    expect(orders).toEqual(orders.map(() => whole));
  }
});

it("orders texts of up to 1,000 characters as the platform does, whole", () => {
  const platform = new Intl.Collator("en", {
    numeric: true,
    sensitivity: "accent",
  });
  for (const [a, b] of [
    [`Lot 007 ${"x".repeat(951)} 12 b`, `Lot 7 ${"x".repeat(951)} 5 b`],
    [`\u200d${"x".repeat(959)}12 b`, `\u200d${"x".repeat(959)}5 b`],
    [`é${"x".repeat(960)}1 b`, `e${"x".repeat(960)}2 b`],
    [`${"x".repeat(998)}10`, `${"x".repeat(999)}9`],
  ])
    for (const cells of [
      [a, b],
      [b, a],
    ])
      expect(query(cells, { sort }).rows.map(({ v }) => v)).toEqual(
        cells.toSorted(platform.compare),
      );
});

it("cuts no character of two units in half, nor a number written in such digits", () => {
  const adlam = (digits: string) =>
    Array.from(digits, (digit) =>
      String.fromCodePoint(0x1e950 + Number(digit)),
    ).join("");
  for (let before = 985; before <= 1_045; before++) {
    const x = "x".repeat(before);
    for (const [low, high] of [
      [`${x}😀`, `${x}a`],
      [x + adlam("100060"), x + adlam("1000500")],
      [x + adlam("9".repeat(8)), x + adlam(`1${"0".repeat(8)}`)],
    ]) {
      const cells = [high, low];
      expect(
        query(cells, { sort }).rows.map(({ v }) => v),
        `${before} before it`,
      ).toEqual([low, high]);
    }
  }
});

it("orders random long texts of digits, letters and faces the same way from both ends", () => {
  const parts = [..."01289 -ab", "😀"];
  let state = 20261226;
  const next = (below: number) =>
    (state = (state * 48271) % 2147483647) % below;
  const cells = Array.from(
    { length: 1_500 },
    () =>
      "x".repeat(1_030 + next(8)) +
      Array.from({ length: 6 }, () => parts[next(parts.length)]).join(""),
  );
  const sorted = (given: string[]) => {
    const all = createLocalQuery<{ v: string }>({
      rows: given.map((v) => ({ v })),
      columns: { v: {} },
      locale: "en",
    })({ sort, limit: 2_000 }).rows.map(({ v }) => v);
    return all;
  };
  const once = sorted(cells);
  // Equal texts keep the order given, so one consistent order leaves a sorted list as it is
  expect(sorted(once)).toEqual(once);
  const back = sorted(once.toReversed());
  const place = new Map(once.map((v, at) => [v, at]));
  // Turned round, only texts that compare equal may change places, and those stand side by side
  const equal = (a: string, b: string) =>
    query([a, b], { sort }).rows[0]?.v === a &&
    query([b, a], { sort }).rows[0]?.v === b;
  const wrong = back.filter(
    (v, at) => v !== once[at] && !(place.has(v) && equal(v, once[at] ?? "")),
  );
  expect(wrong).toEqual([]);
});

it("orders a number of more than 1,000 digits, to an end", () => {
  const cells = ["9".repeat(3_000), "1".repeat(3_000), "5"];
  expect(query(cells, { sort }).rows.map(({ v }) => v[0])).toEqual([
    "5",
    "1",
    "9",
  ]);
});

it("orders texts by the first 30 marks of a run, and by no later one", () => {
  const marked = (count: number, last: string) =>
    `a${"\u0301".repeat(count - 1)}${last}`;
  const order = (cells: string[]) =>
    query(cells, { sort }).rows.map(({ v }) => cells.indexOf(v));
  const [low, high] = ["\u0301", "\u0302"];
  expect(order([marked(30, high), marked(30, low)])).toEqual([1, 0]);
  expect(order([marked(31, high), marked(31, low)])).toEqual([0, 1]);
});
