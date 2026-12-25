// The guide's answerOptions (#1825, its contract check): the choices of a column from an answer of datatables-backend. No
// page, as for first-answer.spec.ts: Playwright's loader runs the consumer's module, which the consumer's own check
// types (CON-09).
import { expect, test } from "@playwright/test";

const { answerOptions } = (await import(
  new URL("../../consumer/src/lib/answer-options.ts", import.meta.url).href
)) as { answerOptions: (answer: unknown, name: string) => unknown };

const entry = (value: string | number, label = String(value)) => ({
  value,
  label,
});
const ROWS: [string, unknown, unknown][] = [
  [
    "gives the value as the label, not the one escaped for HTML",
    { columnControl: { status: [entry("a & b", "a &amp; b"), entry("open")] } },
    [entry("a & b"), entry("open")],
  ],
  [
    "gives a whole number as text",
    { columnControl: { status: [entry(7)] } },
    [entry("7")],
  ],
  [
    "gives a value once that is listed as a number and as text",
    { columnControl: { status: [entry(1), entry("2"), entry("1")] } },
    [entry("1"), entry("2")],
  ],
  [
    "leaves out the entry for rows without a value",
    { columnControl: { status: [entry(""), entry("open")] } },
    [entry("open")],
  ],
  [
    "keeps two values that differ in white space alone, each as it is",
    { columnControl: { status: [entry("open"), entry("open ")] } },
    [entry("open"), entry("open ")],
  ],
  [
    "leaves out an entry that is null or has no value",
    {
      columnControl: {
        status: [
          null,
          { value: null },
          { value: { toString: 1 } },
          {},
          entry("open"),
        ],
      },
    },
    [entry("open")],
  ],
  ["gives an empty list as one", { columnControl: { status: [] } }, []],
  [
    "gives undefined for a column without a list",
    { columnControl: { other: [entry("open")] } },
    undefined,
  ],
  ["gives undefined for an answer without lists", { data: [] }, undefined],
  ["gives undefined for null", null, undefined],
];

for (const [name, answer, expected] of ROWS)
  test(`answerOptions ${name}`, () => {
    expect(answerOptions(answer, "status")).toStrictEqual(expected);
  });
