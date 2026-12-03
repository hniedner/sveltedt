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

/** The real files the script reads: every workflow and .node-version. */
const real = (): Files =>
  new Map(
    [
      ...readdirSync(join(ROOT, WF))
        .filter((f) => f.endsWith(".yml"))
        .map((f) => `${WF}/${f}`),
      NODE,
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
const without = (file: string, ...gone: string[]): Edit[] =>
  gone.map((g) => [file, g, ""] as Edit);

const DISPATCH = '          gh workflow run release.yml --ref "$tag"\n';
const CREATE_GUARD = '          if [ -z "$draft" ]; then\n';
const PUBLISH_STEPS = `    steps:
      - uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2
        with:
          name: tarball
          path: tarball
      - uses: actions/setup-node`;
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
    "the kind input gets a default",
    "REL-01",
    TAG,
    [
      [
        TAG,
        "required: true\n        type: choice",
        "required: true\n        default: release\n        type: choice",
      ],
    ],
  ],
  [
    "the first kind option becomes release",
    "REL-01",
    TAG,
    [[TAG, "[choose one, rehearsal, release]", "[release, rehearsal]"]],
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
    "the release caller loses its if",
    "REL-01",
    CI,
    [
      [
        CI,
        "    if: github.event_name == 'push' && github.ref == 'refs/heads/main'\n    permissions:\n      contents: write",
        "    permissions:\n      contents: write",
      ],
    ],
  ],
  [
    "the tag job no longer checks that main has not moved",
    "REL-01",
    TAG,
    without(
      TAG,
      '          [ "$head" = "$SHA" ] || stop "main has moved on to $head: start the release there."\n',
    ),
  ],
  [
    "the tag job loses the bootstrap guard",
    "REL-01",
    TAG,
    without(
      TAG,
      '          [ -n "$published" ] || [ "$EVENT" = workflow_dispatch ] ||\n            stop "No release is published yet: the first one is started by hand."\n',
    ),
  ],
  // REL-03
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
    "the release run is started before the draft is created",
    "REL-03",
    TAG,
    [
      [TAG, DISPATCH, ""],
      [TAG, CREATE_GUARD, DISPATCH + CREATE_GUARD],
    ],
  ],
  [
    "the release is created without --draft",
    "REL-03",
    TAG,
    [[TAG, 'create "$tag" --draft --verify-tag', 'create "$tag" --verify-tag']],
  ],
  // REL-04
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
    "the build job loses the is-ancestor check",
    "REL-04",
    RELEASE,
    [
      [
        RELEASE,
        'run: git merge-base --is-ancestor "$GITHUB_SHA" origin/main',
        'run: "true"',
      ],
    ],
  ],
  [
    "the build job loses the tag-form check",
    "REL-04",
    RELEASE,
    [
      [
        RELEASE,
        '          [[ "$REF" =~ ^refs/tags/v[0-9]+\\.[0-9]+\\.[0-9]+(-[a-z]+\\.[0-9]+)?$ ]] ||\n            { echo "A release runs on a tag v<version>, not on $REF."; exit 1; }\n',
        "          true\n",
      ],
    ],
  ],
  // REL-05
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
    "a pnpm publish in ci.yml",
    "REL-05",
    CI,
    [
      [
        CI,
        "\n  release:",
        "\n  extra:\n    runs-on: ubuntu-latest\n    steps:\n      - run: pnpm publish ./x.tgz\n\n  release:",
      ],
    ],
  ],
  [
    "the publish command without ./",
    "REL-05",
    RELEASE,
    [
      [
        RELEASE,
        'npm publish "./tarball/$TARBALL"',
        'npm publish "tarball/$TARBALL"',
      ],
    ],
  ],
  [
    "the publish job runs in another environment",
    "REL-05",
    RELEASE,
    [[RELEASE, "      name: npm\n", "      name: staging\n"]],
  ],
  [
    "the publish job runs on a self-hosted runner",
    "REL-05",
    RELEASE,
    [
      [
        RELEASE,
        "needs: build\n    runs-on: ubuntu-latest",
        "needs: build\n    runs-on: self-hosted",
      ],
    ],
  ],
  [
    "the publish job checks out the repository",
    "REL-05",
    RELEASE,
    [
      [
        RELEASE,
        PUBLISH_STEPS,
        PUBLISH_STEPS.replace(
          "    steps:\n",
          "    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n",
        ),
      ],
    ],
  ],
  [
    "a prerelease loses its --tag",
    "REL-05",
    RELEASE,
    [[RELEASE, 'flags+=(--tag "${id%%.*}")', "true"]],
  ],
  [
    "the Node version is below 22.14.0",
    "REL-05",
    NODE,
    [[NODE, "26.13.1", "20.11.0"]],
  ],
  // REL-06
  [
    "NODE_AUTH_TOKEN in a workflow",
    "REL-06",
    TAG,
    [[TAG, FIRST_ENV, `          NODE_AUTH_TOKEN: x\n${FIRST_ENV}`]],
  ],
  [
    "NPM_TOKEN in a workflow",
    "REL-06",
    TAG,
    [[TAG, FIRST_ENV, `          NPM_TOKEN: x\n${FIRST_ENV}`]],
  ],
  [
    "_authToken in a workflow",
    "REL-06",
    TAG,
    [[TAG, FIRST_ENV, `          _authToken: x\n${FIRST_ENV}`]],
  ],
  [
    "registry-url on setup-node",
    "REL-06",
    RELEASE,
    [
      [
        RELEASE,
        "          node-version: ${{ needs.build.outputs.node }}\n",
        "          node-version: ${{ needs.build.outputs.node }}\n          registry-url: https://registry.npmjs.org\n",
      ],
    ],
  ],
  // REL-07
  [
    "finish no longer needs publish",
    "REL-07",
    RELEASE,
    [[RELEASE, "needs: [build, publish]", "needs: [build]"]],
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
  [
    "finish runs even when publish failed",
    "REL-07",
    RELEASE,
    [
      [
        RELEASE,
        "needs: [build, publish]\n",
        "needs: [build, publish]\n    if: always()\n",
      ],
    ],
  ],
];

test("the repository's own workflows pass, and the summary says how many files were read and that the canary rows gave their result", () => {
  const r = run(ROOT);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out.trim().split("\n").at(-1)!,
    /^PASS check-release: \d+ file\(s\) read.*canary row/,
  );
});

for (const [name, id, file, edits] of VIOLATIONS)
  test(`${id}: ${name} is a finding naming the file`, () => {
    const r = run(fixture(planted(...edits)));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(`${id} ${file.replaceAll(".", "\\.")}`));
    assert.match(r.out.trim().split("\n").at(-1)!, /^FINDING check-release\b/);
  });

// ---- a file the check needs cannot be read: could not check, which blocks like a finding
for (const needed of [CI, TAG, RELEASE, NODE])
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
test("every statement has canary rows, and a row that misses its stated result is could not check", async () => {
  const { check, ROWS } = (await import("./check-release.ts")) as {
    check: (root: string, rows?: Row<Files>[]) => { code: number };
    ROWS: Row<Files>[];
  };
  for (const id of ["REL-01", "REL-03", "REL-04", "REL-05", "REL-06", "REL-07"])
    assert.ok(
      ROWS.some((r) => r.id === id),
      `${id} has no canary row`,
    );
  const root = fixture(real());
  assert.equal(check(root).code, 0);
  const misses: Row<Files> = {
    id: "REL-01",
    row: "plants nothing, says found",
    plant: (f) => f,
    found: true,
  };
  assert.equal(check(root, [misses]).code, 3);
});
