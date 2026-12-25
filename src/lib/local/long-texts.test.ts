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
