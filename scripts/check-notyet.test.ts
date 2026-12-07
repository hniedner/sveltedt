// DOC-02 of spec/package.md: the real repo passes, and each canary row gives its finding.
// The planted texts use fake ids only (PRD-X1.., TST-01, TST-02): a real statement id here would count as tested.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { GIT_ENV } from "./check-repo.fixture.ts";
import { HERE } from "./gate-step.ts";
import { notYet, repoInput } from "./check-notyet.ts";
import type { NotYetInput } from "./check-notyet.ts";

const ROOT = join(HERE, "..");

// @spec("DOC-02")
test("DOC-02: the real repo has every untested must on the not-yet page", () => {
  assert.deepEqual(notYet(repoInput(ROOT)), []);
});

const prd = (id: string, priority: string): string =>
  `#### ${id}\n\nText of ${id}.\n\n- **Reason:** Because.\n- **Priority:** ${priority}\n\n`;
const statement = (id: string, traces: string): string =>
  `**${id}** The thing MUST work.\n- Reason: Because.\n- Layer: static check.\n- Traces: ${traces}.\n\n`;
const page = (...ids: string[]): string =>
  `# What it does not do yet\n\n${ids.map((id) => `- ${id}: later\n`).join("")}\n## Not planned\n\ntext\n`;

const BASE: NotYetInput = {
  prd:
    ["PRD-X1", "PRD-X2", "PRD-X4"].map((id) => prd(id, "must")).join("") +
    prd("PRD-X5", "should"),
  specs: {
    "spec/t.md":
      statement("TST-01", "PRD-X1") + statement("TST-02", "PRD-X2, PRD-X5"),
  },
  tests: { "a.test.ts": "// TST-01\n" },
  stylesheet: "a { color: red; }\n",
  page: page("PRD-X2", "PRD-X4"),
};
const untested = (id: string): string =>
  `${id}: a must with no test, not on docs/not-yet.md`;

const ROWS: { row: string; change: Partial<NotYetInput>; expect: string[] }[] =
  [
    { row: "the page names PRD-X2 and PRD-X4", change: {}, expect: [] },
    {
      row: "the page names PRD-X4 only",
      change: { page: page("PRD-X4") },
      expect: [untested("PRD-X2")],
    },
    {
      row: "the page names PRD-X2 only",
      change: { page: page("PRD-X2") },
      expect: [untested("PRD-X4")],
    },
    {
      row: "an empty page",
      change: { page: "" },
      expect: [untested("PRD-X2"), untested("PRD-X4")],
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
      row: "a Traces line naming PRD-X4 under a heading after TST-01, the page naming PRD-X2 only",
      change: {
        specs: {
          "spec/t.md": `${statement("TST-02", "PRD-X2, PRD-X5")}${statement("TST-01", "PRD-X1")}## Trace\n\n- Traces: PRD-X4.\n`,
        },
        page: page("PRD-X2"),
      },
      expect: [untested("PRD-X4")],
    },
    {
      row: "PRD-X4 named in a heading of the page",
      change: {
        page: page("PRD-X2").replace(
          "\n## Not planned",
          "## Also PRD-X4\n\n## Not planned",
        ),
      },
      expect: [],
    },
    {
      row: "PRD-X4 named in the body after the page's last heading",
      change: { page: page("PRD-X2").replace("text\n", "- PRD-X4: later\n") },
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
  ];

for (const { row, change, expect } of ROWS) {
  test(`DOC-02: ${row}`, () => {
    assert.deepEqual(notYet({ ...BASE, ...change }), expect);
  });
}

test("DOC-02: the repo input reads the not-yet page, not README.md, and tracked spec/*.md and test files, not canaries, DOC-02's own test or untracked files", () => {
  const root = mkdtempSync(join(tmpdir(), "notyet-"));
  try {
    const files: Record<string, string> = {
      "docs/PRD.md": prd("PRD-X1", "must") + prd("PRD-X2", "must"),
      "spec/t.md": statement("TST-01", "PRD-X1"),
      "spec/sub/t.md": statement("TST-02", "PRD-X2"),
      "README.md": page("PRD-X1", "PRD-X2"),
      "docs/not-yet.md": page(),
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
    assert.deepEqual(notYet(repoInput(root)), [
      untested("PRD-X1"),
      untested("PRD-X2"),
    ]);
    writeFileSync(join(root, "src/d.spec.mjs"), "// TST-01\n");
    execFileSync("git", ["add", "src/d.spec.mjs"], { cwd: root, env: GIT_ENV });
    assert.deepEqual(notYet(repoInput(root)), [untested("PRD-X2")]);
    rmSync(join(root, "docs/not-yet.md"));
    assert.throws(() => repoInput(root), { code: "ENOENT" });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
