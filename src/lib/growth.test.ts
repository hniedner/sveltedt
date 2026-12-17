import { describe, expect, it } from "vitest";
import { takesLinearTime } from "../../test/growth.ts";

// The helper the LOCAL-44 and LOCAL-45 rows prove linear time with: it tells a linear call from a quadratic one. Both
// workloads allocate nothing (a counting loop whose state depends on every step, so it is not folded away), so the
// time is the loop's and not the allocator's or the collector's
describe("takesLinearTime", () => {
  let state = 1;
  const step = (): void => {
    state = (Math.imul(state, 31) + 7) | 0;
  };
  // Steps grow with the size
  const linear = (size: number): void => {
    for (let at = 0; at < size * 250; at += 1) step();
  };
  // Steps grow with the square of the size
  const quadratic = (size: number): void => {
    const side = size / 20;
    for (let row = 0; row < side; row += 1)
      for (let column = 0; column < side; column += 1) step();
  };
  it("accepts a call whose time grows with its size", () => {
    expect(takesLinearTime(linear, 100_000, 5).linear).toBe(true);
  });
  it("refuses a call whose time grows with the square of its size", () => {
    expect(takesLinearTime(quadratic, 100_000, 5).linear).toBe(false);
  });
});
