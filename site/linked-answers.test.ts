// @vitest-environment node
// What the linked views' routes (#1803) refuse, and that a refusal is a 400; what they answer is proved in the browser
import { describe, expect, it } from "vitest";
import {
  answerAllLinkedMatches,
  answerLinkedMatches,
  answerLinkedTable,
  MAX_IDS,
} from "./src/linked-answers.ts";

const text = { value: "", regex: false };
const body = {
  draw: 1,
  start: 0,
  length: 10,
  search: text,
  columns: [{ search: text }],
  order: [],
};

describe("the table's route", () => {
  it("answers the restricted rows, with the total of all records", () => {
    expect(
      answerLinkedTable({ ...body, nodes: ["1", "8", "unknown"] }),
    ).toMatchObject({ recordsTotal: 300, recordsFiltered: 2 });
    expect(answerLinkedTable({ ...body, nodes: [] })).toMatchObject({
      recordsFiltered: 0,
    });
  });

  it.each([
    ["no object", null],
    ["ids that are no list", { ...body, nodes: "1" }],
    ["an id that is no text", { ...body, nodes: [1] }],
    ["too many ids", { ...body, nodes: Array(MAX_IDS + 1).fill("1") }],
    ["a page too long", { ...body, length: 101 }],
    ["no search", { ...body, search: undefined }],
    ["a pattern", { ...body, search: { value: "a", regex: true } }],
    ["another column's order", { ...body, order: [{ column: 1, dir: "asc" }] }],
  ])("refuses %s", (_, sent) => {
    expect(answerLinkedTable(sent)).toBeUndefined();
  });
});

describe("the matches' routes", () => {
  // 138 names hold a "1"; 100 hold "city"
  const asked = (value: string) => ({
    ...body,
    search: { value, regex: false },
  });

  it("answer the ids of all matches up to their own maximum, and above it none, with both counts", () => {
    const none = { nodes: null, matched: 138, total: 300, too_many: true };
    expect(answerLinkedMatches(asked("1"))).toMatchObject(none);
    const all = answerAllLinkedMatches(asked("1")) as { nodes: string[] };
    expect(all).toMatchObject({ matched: 138, too_many: false });
    expect(all.nodes).toHaveLength(138);
    const cities = answerLinkedMatches(asked("city")) as { nodes: string[] };
    expect(cities.nodes).toHaveLength(100);
    expect(answerAllLinkedMatches(body)).toMatchObject({ nodes: null });
  });

  it("refuse what is no object", () => {
    expect(answerLinkedMatches("")).toBeUndefined();
  });
});
