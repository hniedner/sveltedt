// @vitest-environment node
// What the linked views' routes (#1803) refuse, and that a refusal is a 400; what they answer is proved in the browser
import { describe, expect, it } from "vitest";
import {
  answerLinkedMatches,
  answerLinkedTable,
  MAX_IDS,
  MAX_MATCHES,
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
      answerLinkedTable({ ...body, nodes: ["r1", "r8", "unknown"] }),
    ).toMatchObject({ recordsTotal: 300, recordsFiltered: 2 });
    expect(answerLinkedTable({ ...body, nodes: [] })).toMatchObject({
      recordsFiltered: 0,
    });
  });

  it.each([
    ["no object", null],
    ["ids that are no list", { ...body, nodes: "r1" }],
    ["an id that is no text", { ...body, nodes: [1] }],
    ["too many ids", { ...body, nodes: Array(MAX_IDS + 1).fill("r1") }],
    ["a page too long", { ...body, length: 101 }],
    ["no search", { ...body, search: undefined }],
    ["a pattern", { ...body, search: { value: "a", regex: true } }],
    ["another column's order", { ...body, order: [{ column: 1, dir: "asc" }] }],
  ])("refuses %s", (_, sent) => {
    expect(answerLinkedTable(sent)).toBeUndefined();
  });
});

it("the matches' route answers as many ids as asked, with the count of all, and refuses more than its maximum", () => {
  const answer = answerLinkedMatches({ ...body, length: 100 }) as {
    nodes: string[];
  };
  expect(answer).toMatchObject({ matched: 300 });
  expect(answer.nodes).toHaveLength(100);
  expect(
    answerLinkedMatches({ ...body, length: MAX_MATCHES + 1 }),
  ).toBeUndefined();
  expect(answerLinkedMatches("")).toBeUndefined();
});
