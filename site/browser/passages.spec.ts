// The ranked search guide's score. No page, as for answer-options.spec.ts: Playwright's loader runs the consumer's
// module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { scoreText } = (await import(
  new URL("../../consumer/src/lib/passages.ts", import.meta.url).href
)) as { scoreText: (row: unknown) => string };

test("scoreText gives two decimals of a number, also one sent as text, and nothing for any other value", () => {
  for (const [score, text] of [
    [0.8765, "0.88"],
    [0, "0.00"],
    ["0.5", "0.50"],
    [null, ""],
    [undefined, ""],
    ["", ""],
    [" ", ""],
    ["high", ""],
    [true, ""],
    [[1], ""],
    [{ toString: 1 }, ""],
  ])
    expect(scoreText({ score }), JSON.stringify(score)).toBe(text);
});
