import { describe, expect, it } from "vitest";
import { takesLinearTime } from "../../test/growth.ts";

// The helper the LOCAL-44 and LOCAL-45 rows prove linear time with: it tells a linear call from a quadratic one
describe("takesLinearTime", () => {
  // Every item is looked for in the list it is in: comparisons grow with the square of the list's length
  const scan = (length: number): void => {
    const list = Array.from({ length }, (_, item) => item);
    for (const item of list)
      if (list.indexOf(-item - 1) !== -1) throw new Error("unreachable");
  };
  const copy = (length: number): void => {
    let sink = 0;
    for (const item of Array.from({ length }, (_, at) => at)) sink += item;
    if (sink < 0) throw new Error("unreachable");
  };
  it("accepts a call whose time grows with its size", () => {
    expect(takesLinearTime((size) => copy(size * 100), 100_000, 5).linear).toBe(
      true,
    );
  });
  it("refuses a call whose time grows with the square of its size", () => {
    expect(takesLinearTime((size) => scan(size / 10), 100_000, 5).linear).toBe(
      false,
    );
  });
});
