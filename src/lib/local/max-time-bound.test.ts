// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DataTableFilterState, DataTableQuery } from "../types.ts";
import {
  createLocalQuery,
  isQueryRefusal,
  type LocalQueryOptions,
} from "./query.ts";

// A query can be stopped only where it looks at the clock, so the longest stretch of computing between two looks is how
// late it can end. The slowest texts known, at the sizes the guide allows, took at most 0.1 s in Node 20 to 26
// (2026-12-29); a step added without a look over such rows takes seconds and fails here
const BOUND = 1_000;

const spent = () => {
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1_000;
};
let last = 0;
let longest = 0;
const look = () => {
  longest = Math.max(longest, spent() - last);
  last = spent();
};
beforeEach(() => {
  const now = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => {
    look();
    return now();
  });
});
afterEach(() => vi.restoreAllMocks());

type Texts = Readonly<Record<string, unknown>>;

/** Asks once; tells whether the query was stopped. */
function ask(options: LocalQueryOptions<Texts>, query: DataTableQuery) {
  const answer = createLocalQuery(options);
  longest = 0;
  last = spent();
  let stopped = false;
  try {
    answer(query);
  } catch (error) {
    stopped = (error as Error).message.includes("maxTime");
    if (!stopped && !isQueryRefusal(error)) throw error;
  }
  look();
  return stopped;
}

const IDS = Array.from({ length: 20 }, (_, c) => `c${c}`);
const columnsOf = (ids: readonly string[]) =>
  Object.fromEntries(ids.map((id) => [id, {}]));
const rowsOf = (
  count: number,
  ids: readonly string[],
  cell: (row: number, column: number) => unknown,
): Texts[] =>
  Array.from({ length: count }, (_, row) =>
    Object.fromEntries(ids.map((id, column) => [id, cell(row, column)])),
  );
const on = (ids: readonly string[], state: DataTableFilterState) =>
  Object.fromEntries(ids.map((id) => [id, state]));

describe("a query is never long without a look at the clock", () => {
  const marks = `\u0F40${"\u0F73".repeat(30)}`.repeat(9).slice(0, 248);
  const almost = Array.from(
    "갂갃간갅갆갇갈갉갊갋갌갍갎갏감갑",
    (letter) => `각${letter}${"각".repeat(12)}`,
  ).join(" ");
  const lists = JSON.stringify(
    Array.from(
      { length: 40 },
      () => JSON.parse(`${"[".repeat(97)}1${"]".repeat(97)}`) as unknown,
    ),
  );
  const sort = [{ id: "c0", direction: "asc" as const }];
  const cased = (row: number) => (row % 2 === 0 ? "abcdefgh" : "ABCDEFGH");
  const one = ["c0"];

  it.each<[string, () => Texts[], Omit<DataTableQuery, "limit">]>([
    [
      "a sort of texts with many marks",
      () => rowsOf(10_000, one, (row) => `${cased(row)}${marks}${row}`),
      { sort },
    ],
    [
      "a sort of long texts with many marks",
      () =>
        rowsOf(1_000, one, (row) => `${cased(row)}${marks.repeat(32)}${row}`),
      { sort },
    ],
    [
      "a search of words that almost match, and only the last column holds",
      () =>
        rowsOf(10_000, IDS, (_row, column) =>
          column === 19 ? almost : "각".repeat(255),
        ),
      { search: almost },
    ],
    [
      "text filters",
      () => rowsOf(10_000, IDS, () => marks),
      { filters: on(IDS.slice(0, 8), { kind: "text", text: "a zz" }) },
    ],
    [
      "a text filter of marks alone",
      () => rowsOf(10_000, one, () => '"'.repeat(8_000)),
      { filters: on(one, { kind: "text", text: `"" ${'"'.repeat(250)}` }) },
    ],
    [
      "filters by selected values",
      () => rowsOf(10_000, IDS, (row) => `${marks}${row}`),
      {
        filters: on(IDS.slice(0, 8), {
          kind: "categorical",
          selected: Array.from({ length: 100 }, (_, n) => `${marks}${n}`),
        }),
      },
    ],
    [
      "a filter by a selected value over long texts of one length",
      () => rowsOf(2_000, one, (row) => `${"x".repeat(17_000)}${10_000 + row}`),
      { filters: on(one, { kind: "categorical", selected: ["us"] }) },
    ],
    [
      "a filter by a selected value that long texts start as",
      () =>
        rowsOf(10_000, one, (row) => `${"aß".repeat(3_995)}${10_000 + row}`),
      {
        filters: on(one, {
          kind: "categorical",
          selected: [`${"aß".repeat(3_995)}10001`],
        }),
      },
    ],
    [
      "a search of lists",
      () => rowsOf(5_000, one, () => JSON.parse(lists) as unknown),
      { search: "zz" },
    ],
  ])(
    "%s",
    (_name, rows, query) => {
      const list = rows();
      const columns = columnsOf(Object.keys(list[0]));
      // Long enough to get past the reading of 200,000 cells, which this clock makes slower
      ask(
        { rows: list, columns, locale: "en", maxTime: 1_500 },
        {
          limit: 10,
          ...query,
        },
      );
      expect(longest).toBeLessThan(BOUND);
    },
    60_000,
  );
});

// Texts of random letters, marks and repeats from many scripts, and random requests within the guide's limits
it("a query over random texts is answered or stopped soon after its time", () => {
  let seed = 20_261_229;
  const below = (n: number): number => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return (seed >>> 8) % n;
  };
  const scripts = [
    [0x20, 0x7e],
    [0xc0, 0x24f],
    [0x300, 0x36f],
    [0x370, 0x5ff],
    [0x900, 0xdff],
    [0xe00, 0xfff],
    [0x1ab0, 0x1bff],
    [0x3040, 0x30ff],
    [0xac00, 0xafff],
    [0xfb50, 0xfdff],
    [0x1d15e, 0x1d1ad],
  ];
  const letter = () => {
    const [first, end] = scripts[below(scripts.length)];
    return String.fromCodePoint(first + below(end - first + 1));
  };
  const text = (length: number): string => {
    let made = "";
    while (made.length < length)
      made += Array.from({ length: 1 + below(8) }, letter)
        .join("")
        .repeat(1 + below(60));
    return made.slice(0, length);
  };
  let stops = 0;
  for (let run = 0; run < 40; run++) {
    const ids = IDS.slice(0, 1 + below(20));
    const length = [20, 255, 255, 1_000][below(4)];
    const pool = Array.from({ length: 5 }, () => text(length));
    const any = () => pool[below(5)];
    const rows = rowsOf(
      Math.min(10_000, Math.floor(3e6 / (ids.length * length))),
      ids,
      (row) => `${any().slice(0, length - 5)}${(row * 7919) % 10_000}`,
    );
    const words = () =>
      Array.from(
        { length: 1 + below(16) },
        () => `${below(4) === 0 ? "!" : ""}${any().slice(0, 1 + below(14))}`,
      ).join(" ");
    const query = {
      limit: 10,
      sort: ids
        .slice(0, below(3))
        .map((id) => ({ id, direction: "asc" as const })),
      search: below(2) === 0 ? "" : words(),
      filters: on(
        ids.slice(0, below(4)),
        below(2) === 0
          ? { kind: "text", text: words() }
          : { kind: "categorical", selected: [any(), any().slice(0, 9)] },
      ),
    };
    const columns = columnsOf(ids);
    if (ask({ rows, columns, locale: "en", maxTime: 50 }, query)) stops++;
    expect(longest, `run ${run}`).toBeLessThan(BOUND);
  }
  // Else the texts are too quick to say anything
  expect(stops).toBeGreaterThan(0);
}, 120_000);
