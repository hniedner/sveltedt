// DOC-02 of spec/package.md: the table equals the spec's, the real repo passes, and each canary row gives its finding.
// The planted texts use fake ids only (PRD-X1.., TST-01, TST-02): a real statement id here would count as tested.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { HERE } from "./gate-step.ts";
import { IN_RELEASE, notYet, repoInput } from "./check-notyet.ts";
import type { NotYetInput } from "./check-notyet.ts";

const ROOT = join(HERE, "..");

test("DOC-02: the table lists the musts in 0.1.0 without a statement test, as the spec does", () => {
  assert.deepEqual(IN_RELEASE, [
    [
      "PRD-S7",
      "the release workflow (#171), set up for trusted publishing (#164), and the owner's acceptance (#167)",
    ],
    [
      "PRD-G1",
      "in part: the changed-lines floor of 95 % (the gate's coverage step); the release-wide floor over `src/lib` is not yet a check of its own",
    ],
    ["PRD-G3", "`pnpm gate` and CI's `gate`"],
    [
      "PRD-D2",
      "the API reference generated from the types (#157) and its docs test (#156)",
    ],
    ["PRD-D7", "`CONTRIBUTING.md`"],
  ]);
});

test("DOC-02: the real repo has every untested must in the README section or the table", () => {
  assert.deepEqual(notYet(repoInput(ROOT)), []);
});

const prd = (id: string, priority: string): string =>
  `#### ${id}\n\nText of ${id}.\n\n- **Reason:** Because.\n- **Priority:** ${priority}\n\n`;
const statement = (id: string, traces: string): string =>
  `**${id}** The thing MUST work.\n- Reason: Because.\n- Layer: static check.\n- Traces: ${traces}.\n\n`;
const section = (...ids: string[]): string =>
  `# Title\n\n## What 0.1.0 does not do yet\n\n${ids.map((id) => `- ${id}: later\n`).join("")}\n## Next\n\ntext\n`;

const BASE: NotYetInput = {
  prd:
    ["PRD-X1", "PRD-X2", "PRD-X3", "PRD-X4"]
      .map((id) => prd(id, "must"))
      .join("") + prd("PRD-X5", "should"),
  specs: {
    "spec/t.md":
      statement("TST-01", "PRD-X1") + statement("TST-02", "PRD-X2, PRD-X5"),
  },
  tests: { "a.test.ts": "// TST-01\n" },
  stylesheet: "a { color: red; }\n",
  readme: section("PRD-X2", "PRD-X4"),
  table: ["PRD-X3"],
};
const NO_SECTION = 'README.md has no section "What 0.1.0 does not do yet"';
const untested = (id: string): string =>
  `${id}: a must with no test, in neither the README section nor the table`;

const ROWS: { row: string; change: Partial<NotYetInput>; expect: string[] }[] =
  [
    { row: "the section names PRD-X2 and PRD-X4", change: {}, expect: [] },
    {
      row: "the section names PRD-X4 only",
      change: { readme: section("PRD-X4") },
      expect: [untested("PRD-X2")],
    },
    {
      row: "the section names PRD-X2 only",
      change: { readme: section("PRD-X2") },
      expect: [untested("PRD-X4")],
    },
    {
      row: "PRD-X4 named outside the section, PRD-X2 in it",
      change: { readme: `PRD-X4 is mentioned here.\n\n${section("PRD-X2")}` },
      expect: [untested("PRD-X4")],
    },
    {
      row: "no section, the table row only",
      change: { readme: "# Title\n\nPRD-X2 and PRD-X4 named, no section.\n" },
      expect: [NO_SECTION, untested("PRD-X2"), untested("PRD-X4")],
    },
    {
      row: "TST-01 named by a stylesheet comment, not a marker, test file empty",
      change: {
        tests: { "a.test.ts": "" },
        stylesheet: "/* TST-01 */\na { color: red; }\n",
      },
      expect: [untested("PRD-X1")],
    },
    {
      row: "TST-01 in a stylesheet marker, test file empty",
      change: {
        tests: { "a.test.ts": "" },
        stylesheet: '/* @spec("TST-01") */\na { color: red; }\n',
      },
      expect: [],
    },
    {
      row: "the table also holds PRD-X5 and PRD-X9",
      change: { table: ["PRD-X3", "PRD-X5", "PRD-X9"] },
      expect: [
        "PRD-X5: in the table but not a PRD must",
        "PRD-X9: in the table but no PRD requirement",
      ],
    },
  ];

for (const { row, change, expect } of ROWS) {
  test(`DOC-02: ${row}`, () => {
    assert.deepEqual(notYet({ ...BASE, ...change }), expect);
  });
}
