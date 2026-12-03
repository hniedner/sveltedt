// DOC-02 of spec/package.md: the table equals the spec's, the real repo passes, and each canary row gives its finding.
// The planted texts use fake ids only (PRD-X1.., TST-01, TST-02): a real statement id here would count as tested.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { GIT_ENV } from "./check-repo.fixture.ts";
import { HERE } from "./gate-step.ts";
import { IN_RELEASE, notYet, repoInput } from "./check-notyet.ts";
import type { NotYetInput } from "./check-notyet.ts";

const ROOT = join(HERE, "..");

test("DOC-02: the table holds the rows of the spec's table of musts in 0.1.0, in order", () => {
  const spec = readFileSync(join(ROOT, "spec/package.md"), "utf8");
  const doc02 = spec.slice(
    spec.indexOf("**DOC-02**"),
    spec.indexOf("## Trace"),
  );
  const rows = [...doc02.matchAll(/^ {2}\| (PRD-[A-Z]+\d+) \| (.+) \|$/gm)].map(
    ([, id, what]) => [id, what],
  );
  assert.deepEqual(IN_RELEASE, rows);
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
      row: "a Traces line naming PRD-X4 under a heading after TST-01, the section naming PRD-X2 only",
      change: {
        specs: {
          "spec/t.md": `${statement("TST-02", "PRD-X2, PRD-X5")}${statement("TST-01", "PRD-X1")}## Trace\n\n- Traces: PRD-X4.\n`,
        },
        readme: section("PRD-X2"),
      },
      expect: [untested("PRD-X4")],
    },
    {
      row: "PRD-X4 named after the section's end",
      change: { readme: `${section("PRD-X2")}\nPRD-X4 is mentioned here.\n` },
      expect: [untested("PRD-X4")],
    },
    {
      row: "PRD-X4 named in a ### heading inside the section",
      change: {
        readme: section("PRD-X2").replace(
          "\n## Next",
          "### Also PRD-X4\n\n## Next",
        ),
      },
      expect: [],
    },
    {
      row: "the test file names TST-010 and XTST-01, not TST-01",
      change: { tests: { "a.test.ts": "// TST-010 XTST-01\n" } },
      expect: [untested("PRD-X1")],
    },
    {
      row: "PRD-X5 (should) holds `- **Priority:** must` inside a line of its text",
      change: {
        prd: `${BASE.prd}`.replace(
          "Text of PRD-X5.",
          "Text of PRD-X5, see - **Priority:** must",
        ),
      },
      expect: [],
    },
    {
      row: "PRD-X6 with priority must-not, and the heading #### PRD-X7 (draft)",
      change: {
        prd:
          BASE.prd + prd("PRD-X6", "must-not") + prd("PRD-X7 (draft)", "must"),
      },
      expect: [
        'PRD-X6: no "- **Priority:**" line of must, should or later',
        'docs/PRD.md: "#### PRD-X7 (draft)" is not a requirement heading',
      ],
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

test("DOC-02: the repo input reads tracked spec/*.md and test files, not canaries, DOC-02's own test or untracked files", () => {
  const root = mkdtempSync(join(tmpdir(), "notyet-"));
  try {
    const files: Record<string, string> = {
      "docs/PRD.md": prd("PRD-X1", "must") + prd("PRD-X2", "must"),
      "spec/t.md": statement("TST-01", "PRD-X1"),
      "spec/sub/t.md": statement("TST-02", "PRD-X2"),
      "README.md": section(),
      "src/lib/styles.css": "a { color: red; }\n",
      "scripts/canaries/x.test.ts": "// TST-01\n",
      "scripts/check-notyet.test.ts": "// TST-01\n",
      "src/a.test.svelte": "<!-- TST-01 -->\n",
      "src/b.test.ts": "// TST-02\n",
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    }
    execFileSync("git", ["init", "-q"], { cwd: root, env: GIT_ENV });
    execFileSync("git", ["add", "."], { cwd: root, env: GIT_ENV });
    writeFileSync(join(root, "src/c.test.ts"), "// TST-01\n");
    const read = { ...repoInput(root), table: [] };
    assert.deepEqual(notYet(read), [untested("PRD-X1"), untested("PRD-X2")]);
    writeFileSync(join(root, "src/d.spec.mjs"), "// TST-01\n");
    execFileSync("git", ["add", "src/d.spec.mjs"], { cwd: root, env: GIT_ENV });
    assert.deepEqual(notYet({ ...repoInput(root), table: [] }), [
      untested("PRD-X2"),
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
