// Tests for check-release.ts (REL-01, REL-03, REL-05 to REL-07, REL-12, REL-13 and REL-09's step of spec/release.md). Every violation
// is planted in a copy of the repository's real workflow files (one change, staged in a scratch git repository) and
// found through the script's command line, the way the gate runs it; a rewording that keeps the checked words passes.
// Messages are not asserted (wording is the script's); the id, the file and the exit code are.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import type { Row } from "./gate-step.ts";

type Files = Map<string, string>;
const WF = ".github/workflows";
const CI = `${WF}/ci.yml`;
const TAG = `${WF}/tag.yml`;
const RELEASE = `${WF}/release.yml`;
const WINDOWS = `${WF}/windows.yml`;
const NODE = ".node-version";
const ROOT = join(HERE, "..");
const CLI = join(HERE, "check-release.ts");
const GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
);

/** The real files the script reads: every workflow, .node-version and the package manifest. */
const real = (): Files =>
  new Map(
    [
      ...readdirSync(join(ROOT, WF))
        .filter((f) => f.endsWith(".yml"))
        .map((f) => `${WF}/${f}`),
      NODE,
      "package.json",
    ].map((f) => [f, readFileSync(join(ROOT, f), "utf8")]),
  );

const tmp = mkdtempSync(join(tmpdir(), "check-release-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function fixture(files: Files): string {
  const root = join(tmp, `repo${n++}`);
  for (const [f, text] of files) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root, env: GIT_ENV });
  execFileSync("git", ["add", "-A"], { cwd: root, env: GIT_ENV });
  return root;
}
function run(root: string): { code: number | null; out: string } {
  const r = spawnSync(process.execPath, [CLI, "--root", root], {
    encoding: "utf8",
    env: GIT_ENV,
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

/** One replacement in one file; the text to replace must be there, or the plant would test nothing. */
type Edit = [file: string, from: string, to: string];
function planted(...edits: Edit[]): Files {
  const files = real();
  for (const [file, from, to] of edits) {
    const text = files.get(file)!;
    assert.ok(text.includes(from), `${file} no longer holds: ${from}`);
    files.set(
      file,
      text.replace(from, () => to),
    );
  }
  return files;
}
// REL-09: the `static` job's step that runs the release-summary check on the pull request's own range
const SUMMARY_STEP = `      - name: Check the release summary of the range
        run: node scripts/release-version.ts --since "$GATE_BASE"
        env:
          GATE_BASE: \${{ github.event.pull_request.base.sha || github.event.before }}
`;
const AFTER_CHECKOUT = "          persist-credentials: false\n";
/** The real files with the REL-09 step in `static` exactly as the statement has it: present once, whatever ci.yml holds. */
function withSummaryStep(...edits: [from: string, to: string][]): Files {
  const files = real();
  let ci = files.get(CI)!;
  const own = ci.match(
    / {6}- name: Check the release summary[^\n]*\n(?: {8}.*\n)+/,
  );
  if (own) ci = ci.replace(own[0], "");
  assert.ok(
    ci.includes(AFTER_CHECKOUT),
    "ci.yml's static job has no checkout to insert after",
  );
  ci = ci.replace(AFTER_CHECKOUT, () => AFTER_CHECKOUT + SUMMARY_STEP);
  for (const [from, to] of edits) {
    assert.ok(SUMMARY_STEP.includes(from), `the step no longer holds: ${from}`);
    ci = ci.replace(
      SUMMARY_STEP,
      SUMMARY_STEP.replace(from, () => to),
    );
  }
  return files.set(CI, ci);
}

const FIRST_ENV = "          GH_TOKEN: ${{ github.token }}\n";

/** Each violation: the statement, the file the finding names, and the one change that plants it. */
const VIOLATIONS: [name: string, id: string, file: string, edits: Edit[]][] = [
  [
    "another job calls tag.yml",
    "REL-01",
    RELEASE,
    [
      [
        RELEASE,
        "\n  finish:",
        "\n  again:\n    uses: ./.github/workflows/tag.yml\n\n  finish:",
      ],
    ],
  ],
  [
    "an npm publish in a job named publish of ci.yml (only release.yml's publish job is exempt)",
    "REL-05",
    CI,
    [
      [
        CI,
        "\n  release:",
        "\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish ./x.tgz\n\n  release:",
      ],
    ],
  ],
  [
    "a package-manager word with a registry word in a comment line of a run",
    "REL-05",
    CI,
    [
      [
        CI,
        "\n  release:",
        "\n  extra:\n    runs-on: ubuntu-latest\n    steps:\n      - run: |\n          # npm publish ./x.tgz\n          true\n\n  release:",
      ],
    ],
  ],
  [
    "a publish split over a \\ continuation",
    "REL-05",
    CI,
    [
      [
        CI,
        "\n  release:",
        "\n  extra:\n    runs-on: ubuntu-latest\n    steps:\n      - run: |\n          npm \\\n            publish ./x.tgz\n\n  release:",
      ],
    ],
  ],
  [
    "the Node version is below 22.14.0",
    "REL-05",
    NODE,
    [[NODE, "26.13.1", "20.11.0"]],
  ],
  [
    "NPM_TOKEN in a workflow",
    "REL-06",
    TAG,
    [[TAG, FIRST_ENV, `          NPM_TOKEN: x\n${FIRST_ENV}`]],
  ],
  [
    "a comment of the publish step reworded (the step is compared line for line, comments included)",
    "REL-05",
    RELEASE,
    [
      [
        RELEASE,
        "# Trusted publishing needs npm 11.5.1 or later",
        "# Trusted publishing (OIDC) needs npm 11.5.1 or later",
      ],
    ],
  ],
  [
    "the tarball's upload left only in a comment (a command word in a comment does not count)",
    "REL-07",
    RELEASE,
    [[RELEASE, 'gh release upload "$TAG"', '# gh release upload "$TAG"']],
  ],
  [
    "the gallery's upload kept for the action's default day",
    "REL-12",
    RELEASE,
    [[RELEASE, "          retention-days: 30\n", ""]],
  ],
  [
    "a run step before the deploy step",
    "REL-12",
    RELEASE,
    [
      [
        RELEASE,
        "      - id: deployment\n",
        "      - run: true\n      - id: deployment\n",
      ],
    ],
  ],
  // REL-13, once per file through the command line; each clause's rows are the script's canaries
  [
    "the publish job without the readers job in its needs",
    "REL-13",
    RELEASE,
    [[RELEASE, "needs: [build, readers]", "needs: [build]"]],
  ],
  [
    "a paths filter on the Windows workflow's push",
    "REL-13",
    WINDOWS,
    [
      [
        WINDOWS,
        "  push:\n    branches: [main]\n",
        "  push:\n    branches: [main]\n    paths: [src/**]\n",
      ],
    ],
  ],
];

test("the repository's own release path passes", () => {
  const r = run(ROOT);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out.trim().split("\n").at(-1)!, /^PASS check-release\b/);
});

for (const [name, id, file, edits] of VIOLATIONS)
  test(`${id}: ${name} is a finding naming the file`, () => {
    const r = run(fixture(planted(...edits)));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(`${id} ${file.replaceAll(".", "\\.")}`));
    assert.match(r.out.trim().split("\n").at(-1)!, /^FINDING check-release\b/);
  });

// ---- rewording: not a finding, as long as the checked words keep their order
const PASSES: [name: string, edits: Edit[]][] = [
  [
    "the tag step's refs call reworded with its words in order",
    [[TAG, 'gh api -X POST "repos', 'gh api --method POST "repos']],
  ],
  [
    "a decide-step guard reworded",
    [[TAG, '[ "$active" = 0 ] ||', '[ "$active" -eq 0 ] ||']],
  ],
  [
    "finish's edit line reworded",
    [[RELEASE, "--draft=false --latest", "--latest=true --draft=false"]],
  ],
  [
    "the readers step's browsers in the other order",
    [
      [
        RELEASE,
        "for browser in chrome msedge; do",
        "for browser in msedge chrome; do",
      ],
    ],
  ],
];
for (const [name, edits] of PASSES)
  test(`${name} passes`, () => {
    const r = run(fixture(planted(...edits)));
    assert.equal(r.code, 0, r.out);
  });

// ---- REL-09: the static job runs the summary check on its range
const REL09: [name: string, files: () => Files][] = [
  [
    "the step is missing from the static job",
    () => {
      const files = withSummaryStep();
      return files.set(CI, files.get(CI)!.replace(SUMMARY_STEP, ""));
    },
  ],
  [
    "the step has an if:",
    () =>
      withSummaryStep([
        "        run:",
        "        if: github.event_name == 'pull_request'\n        run:",
      ]),
  ],
  [
    "the step has an extra env key",
    () =>
      withSummaryStep([
        "          GATE_BASE:",
        "          OTHER: x\n          GATE_BASE:",
      ]),
  ],
  [
    "the step runs a changed command",
    () => withSummaryStep(['--since "$GATE_BASE"', '--since "HEAD~1"']),
  ],

  [
    "GATE_BASE is another value",
    () =>
      withSummaryStep([
        "github.event.pull_request.base.sha || github.event.before",
        "github.event.before",
      ]),
  ],
  [
    "the step has no GATE_BASE env",
    () =>
      withSummaryStep([
        "        env:\n          GATE_BASE: ${{ github.event.pull_request.base.sha || github.event.before }}\n",
        "",
      ]),
  ],
  [
    "the step moved to the browser job",
    () => {
      const files = withSummaryStep();
      const ci = files.get(CI)!.replace(SUMMARY_STEP, "");
      const at = ci.indexOf("\n  browser:");
      const steps = ci.indexOf("    steps:\n", at) + "    steps:\n".length;
      return files.set(CI, ci.slice(0, steps) + SUMMARY_STEP + ci.slice(steps));
    },
  ],
];
test("REL-09: the step exactly as the statement has it passes", () => {
  const r = run(fixture(withSummaryStep()));
  assert.equal(r.code, 0, r.out);
});
for (const [name, files] of REL09)
  test(`REL-09: ${name} is a finding naming ci.yml`, () => {
    const r = run(fixture(files()));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /REL-09 \.github\/workflows\/ci\.yml/);
    assert.match(r.out.trim().split("\n").at(-1)!, /^FINDING check-release\b/);
  });

// ---- a file the check needs cannot be read: could not check, which blocks like a finding
for (const needed of [TAG, NODE])
  test(`a repository without ${needed} cannot be checked`, () => {
    const files = real();
    files.delete(needed);
    const r = run(fixture(files));
    assert.equal(r.code, 3, r.out);
    assert.match(
      r.out.trim().split("\n").at(-1)!,
      /^COULD NOT CHECK check-release\b/,
    );
  });
test("a release.yml that is not YAML cannot be checked", () => {
  const r = run(fixture(new Map(real()).set(RELEASE, "jobs: [unclosed")));
  assert.equal(r.code, 3, r.out);
});
test("a tag.yml of two YAML documents cannot be checked", () => {
  const r = run(
    fixture(new Map(real()).set(TAG, `${real().get(TAG)}---\na: 1\n`)),
  );
  assert.equal(r.code, 3, r.out);
});

// ---- the canary rows
test("a rule no canary row proves, or a row that misses its stated result, is could not check", async () => {
  const { check, ROWS } = (await import("./check-release.ts")) as {
    check: (root: string, rows?: Row<Files>[]) => { code: number };
    ROWS: Row<Files>[];
  };
  const root = fixture(real());
  assert.equal(check(root).code, 0);
  // no rows: every rule is unproven
  assert.equal(check(root, []).code, 3);
  const misses: Row<Files> = {
    id: "REL-01",
    row: "plants nothing, says found",
    plant: (f) => f,
    found: true,
  };
  assert.equal(check(root, [...ROWS, misses]).code, 3);
});
