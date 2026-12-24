// @vitest-environment node
// The module of the guide's section on a table whose rows are relations (#1816)
import { describe, expect, it } from "vitest";
import {
  endsOf,
  otherEnd,
  relationId,
  touching,
  type Relation,
} from "./src/linked-relations.ts";

const relation = (source: string, kind: string, target: string): Relation => ({
  source,
  kind,
  target,
});
const heart = relation("heart", "is a", "organ");
const valve = relation("valve", "part of", "heart");
const lung = relation("lung", "is a", "organ");
const loop = relation("cell", "derives from", "cell");
const all = [heart, valve, lung, loop];

describe("relationId", () => {
  it("tells relations apart by both ends, their direction and their kind", () => {
    const ids = [
      heart,
      relation("organ", "is a", "heart"),
      relation("heart", "part of", "organ"),
      relation("heart is a", "", "organ"),
      relation("heart", "is", "a organ"),
    ].map(relationId);
    expect(new Set(ids).size).toBe(5);
  });
  it("gives the same relation from another answer the same id", () => {
    expect(relationId({ ...heart })).toBe(relationId(heart));
  });
  it("tells several of one kind between the same two records apart by their number", () => {
    expect(relationId({ ...heart, number: 2 })).not.toBe(relationId(heart));
    expect(relationId({ ...heart, number: 1 })).toBe(relationId(heart));
  });
});

describe("from relations to records and back", () => {
  it("gives the records at the ends of the relations, each once", () => {
    expect([...endsOf([heart, valve, loop])]).toEqual([
      "heart",
      "organ",
      "valve",
      "cell",
    ]);
  });
  it("gives the relations that have a record at either end, in their order", () => {
    expect(touching(all, new Set(["heart"]))).toEqual([heart, valve]);
    expect(touching(all, new Set(["organ", "cell"]))).toEqual([
      heart,
      lung,
      loop,
    ]);
    expect(touching(all, new Set())).toEqual([]);
  });
  it("points at the end that is not the record the table is about, else at the source", () => {
    expect(otherEnd(valve, "heart")).toBe("valve");
    expect(otherEnd(heart, "heart")).toBe("organ");
    expect(otherEnd(lung, "heart")).toBe("lung");
    expect(otherEnd(loop, "cell")).toBe("cell");
  });
});
