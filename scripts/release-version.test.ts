// REL-02 of spec/release.md: the next version and its notes, from the shipped commits since the newest published
// stable release. Each row builds a scratch repository and runs the script as the tag job does.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { commit, git } from "./check-repo.fixture.ts";
import { childEnv, HERE } from "./gate-step.ts";

const SCRIPT = join(HERE, "release-version.ts");

/**
 * A scratch history from steps joined by "; ": `tag <name>` tags the last commit; any other step is a commit with that
 * message (`\n` written as the two characters) that changes `src/lib/a.ts`, or the file after ` @ `
 * (`package.json#<field>`: a manifest of that one field).
 */
function repo(history: string): string {
  const root = mkdtempSync(join(tmpdir(), "release-version-"));
  git(root, "init", "-q", "-b", "main");
  history.split("; ").forEach((step, i) => {
    if (step.startsWith("tag ")) return void git(root, "tag", step.slice(4));
    const [msg, at = "src/lib/a.ts"] = step.split(" @ ");
    // `package.json#<field>`: a manifest holding only that field, set to the step's number
    const [path, field] = at.split("#");
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(
      join(root, path),
      field ? JSON.stringify({ [field]: i }) : `${i}\n`,
    );
    commit(root, msg.replaceAll("\\n", "\n"));
  });
  return root;
}

/** The script's exit status, output and notes file (null when it wrote none) on `history`. */
function run(history: string, ...args: string[]) {
  const root = repo(history);
  const notesFile = `${root}.md`;
  try {
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, ...args],
      { cwd: root, env: childEnv(), encoding: "utf8" },
    );
    const notes = existsSync(notesFile)
      ? readFileSync(notesFile, "utf8")
      : null;
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, notes };
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
}

// The spec's table and more: name | history | published tags | prerelease identifier | next version ("" = none)
const ROWS = `
nothing published: the first release is 0.1.0 | chore: start; feat: a table; fix: a sort | | | 0.1.0
nothing published and nothing to release | chore: start; docs: a guide | | |
a fix bumps the patch | feat: a; tag v0.1.0; fix: b | v0.1.0 | | 0.1.1
a perf commit bumps the patch | feat: a; tag v0.1.0; perf(sort): b | v0.1.0 | | 0.1.1
a feat bumps the minor | feat: a; tag v0.1.0; fix: b; feat(filter): c | v0.1.0 | | 0.2.0
a breaking ! bumps the minor before 1.0 | feat: a; tag v0.1.0; fix!: b | v0.1.0 | | 0.2.0
a BREAKING CHANGE footer bumps the minor before 1.0 | feat: a; tag v0.1.0; fix: b\\n\\nBREAKING CHANGE: gone | v0.1.0 | | 0.2.0
from 1.0 a breaking change bumps the major | feat: a; tag v1.0.0; feat(api)!: b | v1.0.0 | | 2.0.0
from 1.0 a feat bumps the minor | feat: a; tag v1.0.0; feat: b | v1.0.0 | | 1.1.0
other types, a revert and a fixup release nothing | feat: a; tag v0.1.0; docs: x; test: x; chore: x; ci: x; style: x; build: x; refactor: x; Revert "feat: y"; fixup! fix: z | v0.1.0 | |
a feat or fix that changes no shipped file releases nothing | feat: a; tag v0.1.0; feat(gate): x @ scripts/x.ts; fix(docs): x @ spec/x.md; fix(site): x @ site/x.ts | v0.1.0 | |
a change of README.md is shipped | feat: a; tag v0.1.0; fix: the readme @ README.md | v0.1.0 | | 0.1.1
a package.json change of scripts or devDependencies only is not shipped | feat: a; tag v0.1.0; feat(gate): x @ package.json#scripts; fix(deps): y @ package.json#devDependencies | v0.1.0 | |
a package.json change of a packed field is shipped | feat: a; tag v0.1.0; fix: the peer range @ package.json#peerDependencies | v0.1.0 | | 0.1.1
the newest published stable release by version is the base | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.2.0 v0.1.0 | | 0.2.1
a published prerelease is never the base | feat: a; tag v0.1.0; feat: b; tag v0.2.0-rehearsal.0; fix: c | v0.1.0 v0.2.0-rehearsal.0 | | 0.2.0
a declined release is not the base, and its version is not reused | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.1.0 | | 0.2.1
a tag at HEAD that is not published is resumed | feat: a; tag v0.1.0; feat: b; tag v0.2.0 | v0.1.0 | | 0.2.0
a prerelease takes number 0 first | chore: start; feat: a | | rehearsal | 0.1.0-rehearsal.0
a prerelease takes the next free number | chore: start; feat: a; tag v0.1.0-rehearsal.0; fix: b | | rehearsal | 0.1.0-rehearsal.1
a prerelease tag at HEAD is resumed | chore: start; feat: a; tag v0.1.0-rehearsal.0 | | rehearsal | 0.1.0-rehearsal.0
another identifier counts its own numbers | feat: a; tag v0.1.0-rehearsal.0; fix: b | | rc | 0.1.0-rc.0
the base is the newest by version, not by text | feat: a; tag v0.1.0; feat: b; tag v0.9.0; feat: c; tag v0.10.0; fix: d | v0.1.0 v0.10.0 v0.9.0 | | 0.10.1
two declined releases move the version on twice | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c; tag v0.2.1; fix: d | v0.1.0 | | 0.2.2
a prerelease follows the bump from the base | feat: a; tag v0.1.0; feat: b | v0.1.0 | rehearsal | 0.2.0-rehearsal.0
a prerelease of a fix | feat: a; tag v0.1.0; fix: b | v0.1.0 | rehearsal | 0.1.1-rehearsal.0
a prerelease skips a declined release's version | feat: a; tag v0.1.0; feat: b; tag v0.2.0; fix: c | v0.1.0 | rehearsal | 0.2.1-rehearsal.0
a prerelease skips every taken number | chore: start; feat: a; tag v0.1.0-rehearsal.0; fix: b; tag v0.1.0-rehearsal.1; fix: c | | rehearsal | 0.1.0-rehearsal.2
a breaking change of another type releases | feat: a; tag v0.1.0; refactor(table)!: x | v0.1.0 | | 0.2.0
a BREAKING CHANGE footer on another type releases | feat: a; tag v0.1.0; chore: z\\n\\nBREAKING CHANGE: q | v0.1.0 | | 0.2.0
a BREAKING-CHANGE footer counts | feat: a; tag v0.1.0; fix: b\\n\\nBREAKING-CHANGE: gone | v0.1.0 | | 0.2.0
BREAKING CHANGE inside a line is no footer | feat: a; tag v0.1.0; fix: b\\n\\nno BREAKING CHANGE: here | v0.1.0 | | 0.1.1
`
  .trim()
  .split("\n")
  .map((line) => line.split("|").map((cell) => cell.trim()));

for (const [name, history, published, prerelease, version] of ROWS)
  test(`REL-02: ${name}`, () => {
    const args = [
      ...(published ? ["--published", published] : []),
      ...(prerelease ? ["--prerelease", prerelease] : []),
    ];
    const r = run(history, ...args);
    assert.equal(r.stderr, "");
    assert.equal(r.status, 0);
    assert.equal(r.stdout, version ? `version=${version}\n` : "");
    assert.equal(
      r.notes !== null,
      Boolean(version),
      "notes exactly when there is a release",
    );
  });

test("REL-02: the notes group the released headers and leave the rest out", () => {
  const { notes } = run(
    "feat: a; tag v0.1.0; feat(filter): a range filter; docs: a guide; fix!: the page size resets; perf: faster sort",
    "--published",
    "v0.1.0",
  );
  const sha = "\\([0-9a-f]{7}\\)";
  assert.match(
    notes ?? "",
    new RegExp(
      `^## Added\\n- a range filter \\(filter\\) ${sha}\\n\\n## Fixed\\n`,
      "m",
    ),
  );
  assert.match(
    notes ?? "",
    new RegExp(
      `^## Fixed\\n- \\*\\*breaking:\\*\\* the page size resets ${sha}$`,
      "m",
    ),
  );
  assert.match(
    notes ?? "",
    new RegExp(`^## Performance\\n- faster sort ${sha}$`, "m"),
  );
  assert.doesNotMatch(notes ?? "", /a guide/);
});

test("REL-02: the notes hold only the groups that have lines, Added, Changed, Fixed, Performance in order", () => {
  const { notes } = run(
    "feat: a; tag v0.1.0; perf: p; fix: f; refactor!: r; feat: n",
    "--published",
    "v0.1.0",
  );
  const heads = (notes ?? "").match(/^## .+$/gm);
  assert.deepEqual(heads, [
    "## Added",
    "## Changed",
    "## Fixed",
    "## Performance",
  ]);
  const fixOnly = run(
    "feat: a; tag v0.1.0; fix: f",
    "--published",
    "v0.1.0",
  ).notes;
  assert.match(fixOnly ?? "", /^## Fixed\n- f \([0-9a-f]{7}\)\n$/);
});

test("REL-02: the base's notes hold only the commits since the newest published release", () => {
  const { notes } = run(
    "feat: a; tag v0.1.0; feat: b; tag v0.9.0; feat: c; tag v0.10.0; fix: d",
    "--published",
    "v0.1.0 v0.10.0 v0.9.0",
  );
  assert.match(notes ?? "", /^- d /m);
  assert.doesNotMatch(notes ?? "", /^- [abc] /m);
});

for (const [name, history, published] of [
  [
    "a published release with no tag",
    "feat: a; tag v0.1.0; fix: b",
    "v0.1.0 v0.3.0",
  ],
  [
    "a published release off HEAD's history",
    "feat: a; tag v0.1.0; fix: b; tag v0.2.0",
    "v0.2.0",
  ],
] as const)
  test(`REL-02: ${name} cannot be checked (exit 3), never an older base`, () => {
    const root = repo(history);
    const notesFile = `${root}.md`;
    try {
      if (name.includes("off")) git(root, "reset", "-q", "--hard", "HEAD~1");
      const r = spawnSync(
        process.execPath,
        [SCRIPT, "--notes", notesFile, "--published", published],
        {
          cwd: root,
          env: childEnv(),
          encoding: "utf8",
        },
      );
      assert.deepEqual(
        [r.status, r.stdout, existsSync(notesFile)],
        [3, "", false],
      );
      assert.match(
        r.stderr,
        /^could not check: published v0\.[23]\.0 not a tag on HEAD's history/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

test("REL-02: the notes of the next release hold a declined release's changes", () => {
  const { notes } = run(
    "feat: a; tag v0.1.0; feat: b range; tag v0.2.0; fix: c page",
    "--published",
    "v0.1.0",
  );
  assert.match(notes ?? "", /^- b range /m);
  assert.match(notes ?? "", /^- c page /m);
});

for (const [name, args] of [
  ["an identifier with capitals", ["--prerelease", "Rehearsal"]],
  ["an identifier with a dot", ["--prerelease", "rc.1"]],
  ["an empty identifier", ["--prerelease", ""]],
  ["an unknown option", ["--major"]],
] as const)
  test(`REL-02: ${name} is a usage error (exit 2) and no release`, () => {
    const r = run("feat: a", ...args);
    assert.deepEqual([r.status, r.stdout, r.notes], [2, "", null]);
  });

test("REL-02: without --notes, or with an empty one, it is a usage error (exit 2)", () => {
  const root = repo("feat: a");
  try {
    for (const args of [[], ["--notes", ""]]) {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: root,
        env: childEnv(),
        encoding: "utf8",
      });
      assert.deepEqual([r.status, r.stdout], [2, ""]);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("REL-02: a repository with no commit, or a shallow clone, cannot be checked (exit 3)", () => {
  const empty = mkdtempSync(join(tmpdir(), "release-version-empty-"));
  const full = repo("feat: a; fix: b");
  const shallow = `${full}-shallow`;
  try {
    git(empty, "init", "-q");
    git(full, "clone", "-q", "--depth", "1", `file://${full}`, shallow);
    for (const cwd of [empty, shallow]) {
      const r = spawnSync(
        process.execPath,
        [SCRIPT, "--notes", join(cwd, "n.md")],
        {
          cwd,
          env: childEnv(),
          encoding: "utf8",
        },
      );
      assert.deepEqual([r.status, r.stdout], [3, ""]);
      assert.match(r.stderr, /^could not check: /);
    }
  } finally {
    for (const d of [empty, full, shallow])
      rmSync(d, { recursive: true, force: true });
  }
});

test("REL-02: outside a git repository it cannot check (exit 3)", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-version-nogit-"));
  try {
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", join(dir, "n.md")],
      {
        cwd: dir,
        env: { ...childEnv(), GIT_CEILING_DIRECTORIES: tmpdir() },
        encoding: "utf8",
      },
    );
    assert.deepEqual([r.status, r.stdout], [3, ""]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("REL-02: the commits of a merged pull request count, its merge commit does not", () => {
  const root = repo("feat: a; tag v0.1.0");
  const notesFile = `${root}.md`;
  try {
    git(root, "checkout", "-q", "-b", "topic");
    writeFileSync(join(root, "src/lib/b.ts"), "b\n");
    commit(root, "feat(filter): a range filter");
    git(root, "checkout", "-q", "main");
    const id = [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.org",
    ];
    git(
      root,
      ...id,
      "merge",
      "-q",
      "--no-ff",
      "-m",
      "fix: Merge pull request #1 from someone/topic",
      "topic",
    );
    const r = spawnSync(
      process.execPath,
      [SCRIPT, "--notes", notesFile, "--published", "v0.1.0"],
      {
        cwd: root,
        env: childEnv(),
        encoding: "utf8",
      },
    );
    assert.equal(r.stdout, "version=0.2.0\n");
    assert.doesNotMatch(readFileSync(notesFile, "utf8"), /Merge pull request/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(notesFile, { force: true });
  }
});
