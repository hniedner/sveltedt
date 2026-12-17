// The guide's restoredSelection (spec/package.md CON-54, its contract check): a selection read back from the address
// or from storage keeps only what the categorical filter offers now. No page, as for first-answer.spec.ts:
// Playwright's loader runs the consumer's module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { restoredSelection } = (await import(
  new URL("../../consumer/src/lib/restored-selection.ts", import.meta.url).href
)) as {
  restoredSelection: (
    restored: readonly string[],
    filter: {
      kind: "categorical";
      options: { value: string; label: string }[];
      emptyOption?: boolean;
    },
  ) => unknown;
};

const options = ["Books", "Games", "Tools"].map((value) => ({
  value,
  label: value,
}));
const ROWS: [
  string,
  string[],
  Parameters<typeof restoredSelection>[1],
  unknown,
][] = [
  [
    "keeps the options, in their restored order",
    ["Tools", "Nope", "Books"],
    { kind: "categorical", options },
    { kind: "categorical", selected: ["Tools", "Books"] },
  ],
  [
    "drops '' while emptyOption is false",
    ["", "Games"],
    { kind: "categorical", options, emptyOption: false },
    { kind: "categorical", selected: ["Games"] },
  ],
  [
    "keeps '' with emptyOption",
    ["", "Games"],
    { kind: "categorical", options, emptyOption: true },
    { kind: "categorical", selected: ["", "Games"] },
  ],
  [
    "gives undefined while the options are empty",
    ["Tools"],
    { kind: "categorical", options: [] },
    undefined,
  ],
  [
    "keeps a value once",
    ["Tools", "Books", "Tools"],
    { kind: "categorical", options },
    { kind: "categorical", selected: ["Tools", "Books"] },
  ],
  [
    "gives undefined while the options are empty, also with emptyOption",
    [""],
    { kind: "categorical", options: [], emptyOption: true },
    undefined,
  ],
  [
    "gives undefined when it keeps none",
    ["Nope"],
    { kind: "categorical", options },
    undefined,
  ],
];

// @spec("CON-54")
for (const [name, restored, filter, expected] of ROWS)
  test(`CON-54 contract: restoredSelection ${name}`, () => {
    expect(restoredSelection(restored, filter)).toStrictEqual(expected);
  });
