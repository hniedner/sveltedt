// Tests for check-release.ts (REL-01 and REL-03 to REL-07 of spec/release.md). Every violation is planted in a copy of
// the repository's real workflow files (one change, staged in a scratch git repository) and found through the
// script's command line, the way the gate runs it. Messages are not asserted (wording is the script's); the id, the
// file and the exit code are.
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
const FIRST_ENV = "          GH_TOKEN: ${{ github.token }}\n";

/** Each violation: the statement, the file the finding names, and the one change that plants it. */
const VIOLATIONS: [name: string, id: string, file: string, edits: Edit[]][] = [
  // REL-01
  [
    "tag.yml gains a push trigger",
    "REL-01",
    TAG,
    [[TAG, "on:\n  workflow_call:", "on:\n  push:\n  workflow_call:"]],
  ],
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
    "the release caller loses needs gate",
    "REL-01",
    CI,
    [[CI, "  release:\n    needs: [gate]\n", "  release:\n"]],
  ],
  [
    "a git push in a run",
    "REL-03",
    TAG,
    [
      [
        TAG,
        'echo "Tagged $tag',
        'git push origin HEAD:main\n          echo "Tagged $tag',
      ],
    ],
  ],
  [
    "release.yml gains a push trigger",
    "REL-04",
    RELEASE,
    [
      [
        RELEASE,
        "on:\n  workflow_dispatch:",
        "on:\n  push:\n  workflow_dispatch:",
      ],
    ],
  ],
  [
    "a second npm publish in ci.yml",
    "REL-05",
    CI,
    [
      [
        CI,
        "\n  release:",
        "\n  extra:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish ./x.tgz\n\n  release:",
      ],
    ],
  ],
  [
    "the Node version is below 22.14.0",
    "REL-05",
    NODE,
    [[NODE, "26.13.1", "20.11.0"]],
  ],
  // REL-06
  [
    "NPM_TOKEN in a workflow",
    "REL-06",
    TAG,
    [[TAG, FIRST_ENV, `          NPM_TOKEN: x\n${FIRST_ENV}`]],
  ],
  [
    "the draft is published outside finish",
    "REL-07",
    TAG,
    [
      [
        TAG,
        'echo "Tagged $tag',
        'gh release edit "$tag" --draft=false\n          echo "Tagged $tag',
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
