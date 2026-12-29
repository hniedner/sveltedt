import { describe, expect, it } from "vitest";
import { takesLinearTime } from "../../test/growth.ts";
import { cellText, fewMarks } from "./client-text.ts";
import { createLocalQuery } from "./local/query.ts";

// A list's text, as JSON from strangers can hold lists within lists. The engine reads it in time that grows with the
// square of their depth: a search of 1,000 rows, 2,000 deep each (4 KB), took 3 s (Node 26, 2026-12-27)
describe("the text of a list", () => {
  const nested = (depth: number, inner = '"x"'): unknown =>
    JSON.parse(`${"[".repeat(depth)}${inner}${"]".repeat(depth)}`);

  it.each<[string, unknown]>([
    ["empty", []],
    ["an empty list within", [1, []]],
    ["two empty lists within", [[], []]],
    ["null and undefined", [null, [null, undefined], 1]],
    ["a hole", Object.assign(new Array<unknown>(2), { 1: 1 })],
    ["lists at each place", [[1, 2], [3, [4], "a,b"], [[["é"]]]]],
    ["other values", [true, 1n, { a: 1 }, new Date(0)]],
  ])("is the one the engine gives: %s", (_name, list) => {
    expect(cellText(list)).toBe(String(list));
  });

  it("is its own where its class gives one, within a list too", () => {
    class Price extends Array<number> {
      override toString(): string {
        return `${this[0] ?? 0} EUR`;
      }
    }
    expect(cellText(Price.of(3, 4))).toBe("3 EUR");
    expect(cellText(["a", Price.of(3, 4)])).toBe("a,3 EUR");
  });

  it("is none where an item has none", () => {
    expect(cellText(["a", [{ toString: 1 }]])).toBe("");
    expect(cellText([Symbol("a")])).toBe("");
  });

  it("is the engine's for lists that hold themselves or each other, and for one that stands twice", () => {
    const [itself, other, twice]: unknown[][] = [["a"], ["b"], ["c"]];
    itself.push(itself, other, "d");
    other.push(itself, twice, twice);
    expect(cellText(itself)).toBe(String(itself));
    expect(cellText(itself)).toBe("a,,b,,c,c,d");
  });

  it("is there with 100 lists in one another, and none with more, in whichever place", () => {
    expect(cellText(nested(100))).toBe("x");
    expect(cellText(nested(101))).toBe("");
    expect(cellText(["a", nested(99)])).toBe("a,x");
    expect(cellText(["a", nested(100), "b"])).toBe("");
    expect(cellText(nested(1_000_000))).toBe("");
    // Side by side they are no deeper
    expect(cellText(Array.from({ length: 300 }, () => ["y"]))).toBe(
      Array(300).fill("y").join(),
    );
  });

  it("is the engine's for 99 lists around one that holds itself", () => {
    const itself: unknown[] = ["a"];
    itself.push(itself);
    let list: unknown = itself;
    for (let depth = 1; depth < 100; depth++) list = [list];
    expect(cellText(list)).toBe("a,");
  });

  it("is none alike in the search, a filter and the sort of a list too deep", () => {
    const query = createLocalQuery({
      rows: [
        { id: "plain", v: ["b"] },
        { id: "101 deep", v: nested(101, '"xy"') },
        { id: "100 deep", v: nested(100, '"xy"') },
      ],
      columns: { v: {} },
      locale: "en",
    });
    const ids = (asked: object) =>
      query({ limit: 9, ...asked }).rows.map(({ id }) => id);
    expect(ids({ search: "xy" })).toEqual(["100 deep"]);
    expect(ids({ search: "!xy" })).toEqual(["plain", "101 deep"]);
    expect(ids({ filters: { v: { kind: "text", text: "xy" } } })).toEqual([
      "100 deep",
    ]);
    expect(ids({ sort: [{ id: "v", direction: "asc" }] })).toEqual([
      "101 deep",
      "plain",
      "100 deep",
    ]);
  });

  it("is found as JSON where `value` writes it so, for lists of one's own that go deeper", () => {
    const query = createLocalQuery({
      rows: [{ v: nested(150, '"xy"') }],
      columns: { v: { value: ({ row }) => JSON.stringify(row.v) } },
      locale: "en",
    });
    expect(query({ search: "xy", limit: 1 }).total).toBe(1);
  });

  it(
    "takes time that grows with the list, not with the square of its depth",
    { timeout: 60_000 },
    () => {
      const { small, large, linear } = takesLinearTime(
        (depth) => {
          const rows = Array.from({ length: 50 }, () => ({
            v: nested(depth),
          }));
          const query = createLocalQuery({
            rows,
            columns: { v: {} },
            locale: "en",
          });
          expect(query({ search: "xy", limit: 1 }).total).toBe(0);
        },
        4000,
        10,
      );
      expect(linear, `1,000 deep: ${small} ms, 4,000: ${large} ms`).toBe(true);
    },
  );
});

// Tried again at each mark of a run, such a run cost 30 times its length: 0.4 s here in Node 26, 1 s in Node 24
it("a text's marks are looked at once: 10,000 texts whose runs hold just the 30 that stay are read at once", () => {
  const text = `a${"\u0F73".repeat(30)}`.repeat(8);
  const start = process.threadCpuUsage().user;
  for (let n = 0; n < 10_000; n++) fewMarks(text);
  expect((process.threadCpuUsage().user - start) / 1e6).toBeLessThan(0.2);
  expect(fewMarks(text)).toBe(text);
});

it("30 marks in a row stay and later ones go, in each run, a mark of two units counted as one", () => {
  for (const mark of ["\u0301", "\u{1D165}"]) {
    const runs = (count: number) =>
      `x${mark.repeat(count)}y${mark.repeat(2)}z${mark.repeat(count)}`;
    expect(fewMarks(runs(30))).toBe(runs(30));
    expect(fewMarks(runs(31))).toBe(runs(30));
    expect(fewMarks(runs(90))).toBe(runs(30));
  }
});
