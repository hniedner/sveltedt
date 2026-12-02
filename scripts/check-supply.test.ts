// Tests for check-supply.ts (SUP-01). analyse() is a pure function of a map of paths to text, so the forms
// are called directly; the step's exit codes are run through check() on fixture git repositories. The messages are not
// asserted (wording is the script's); the id, the file and the exit code are.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { analyse, check, ROWS } from "./check-supply.ts";
import type { Files } from "./check-supply.ts";
import { HERE } from "./gate-step.ts";
import type { Row } from "./gate-step.ts";

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const DIGEST =
  "sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";
const PINNED = `actions/checkout@${SHA}`;
const WF = ".github/workflows";

/** A workflow file as text; JSON is YAML, so the nesting needs no indentation. */
const doc = (jobs: object, permissions: unknown = {}): string =>
  JSON.stringify({ name: "x", on: ["push"], permissions, jobs });
const job = (permissions?: object, steps: object[] = [{ uses: PINNED }]) => ({
  "runs-on": "ubuntu-latest",
  ...(permissions ? { permissions } : {}),
  steps,
});
/** Every file read is clean. */
const BASE: Files = new Map([
  [
    `${WF}/ci.yml`,
    doc({
      static: job({ contents: "read" }),
      gate: job({}, [{ run: "true" }]),
    }),
  ],
  [
    `${WF}/mutation.yml`,
    doc({
      mutation: job({ contents: "read" }),
      survivors: { ...job({ issues: "write" }), needs: "mutation" },
    }),
  ],
  [
    `${WF}/scorecard.yml`,
    doc({
      analysis: job({
        contents: "read",
        "security-events": "write",
        "id-token": "write",
      }),
    }),
  ],
  [
    `${WF}/release.yml`,
    doc({
      tag: job({ contents: "write" }),
      publish: job({ "id-token": "write" }),
      deploy: job({ "id-token": "write", pages: "write" }),
    }),
  ],
  [
    ".github/actions/setup/action.yml",
    JSON.stringify({
      name: "setup",
      runs: { using: "composite", steps: [{ uses: PINNED }] },
    }),
  ],
]);
const withFile = (path: string, text: string): Files =>
  new Map(BASE).set(path, text);
const ciWith = (jobs: object, permissions?: unknown): Files =>
  withFile(`${WF}/ci.yml`, doc(jobs, permissions));
const findings = (files: Files, id?: string) =>
  analyse(files).findings.filter((f) => id === undefined || f.id === id);

test("the clean base reads its five files and has no finding", () => {
  const r = analyse(BASE);
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.unreadable, []);
  assert.equal(r.read, 5);
});

// ---- the canary tables: the statements' rows and results, typed by hand from spec/release.md
const table = (id: string) =>
  ROWS.filter((r) => r.id === id).map((r) => [r.id, r.row, r.found]);
test("SUP-01: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-01"), [
    ["SUP-01", PINNED, false],
    ["SUP-01", "./.github/actions/setup", false],
    ["SUP-01", "./tools/x", true],
    ["SUP-01", "actions/checkout@v4", true],
    ["SUP-01", "actions/checkout@main", true],
    ["SUP-01", "actions/checkout@3d3c42e", true],
    ["SUP-01", "docker://node:22", true],
    ["SUP-01", `docker://node@${DIGEST}`, false],
    ["SUP-01", "hniedner/workflows/.github/workflows/x.yml@v1", true],
    ["SUP-01", "./.github/workflows/x.yml", false],
    ["SUP-01", "container: node:22", true],
    ["SUP-01", "services: image: postgres:17", true],
    ["SUP-01", `container: node@${DIGEST}`, false],
    ["SUP-01", `node:22@${DIGEST}`, false],
  ]);
});
for (const r of ROWS)
  test(`${r.id} row: ${r.row} is ${r.found ? "a finding" : "not a finding"}`, () => {
    const got = analyse(r.plant(BASE));
    assert.equal(got.unreadable.length, 0, "the planted row must parse");
    assert.equal(
      got.findings.some((f) => f.id === r.id),
      r.found,
    );
  });

// ---- fail-open probes: forms beyond the rows that a scan could read as passing
const probe = (
  id: string,
  name: string,
  files: Files,
  file = `${WF}/ci.yml`,
): void => {
  void test(`${id} probe: ${name} is a finding in ${file}`, () => {
    const hit = findings(files, id).filter((f) => f.file === file);
    assert.ok(hit.length > 0, JSON.stringify(analyse(files)));
  });
};
probe(
  "SUP-01",
  "an expression in a step's uses",
  ciWith({
    static: job({}, [{ uses: "actions/checkout@${{ inputs.ref }}" }]),
  }),
);
probe(
  "SUP-01",
  "an expression in a container image",
  ciWith({
    static: { ...job({}), container: "${{ vars.image }}" },
  }),
);
probe(
  "SUP-01",
  "an expression in a service image",
  ciWith({
    static: {
      ...job({}),
      services: { db: { image: "${{ vars.db }}@" + DIGEST } },
    },
  }),
);
probe(
  "SUP-01",
  "a container written as a mapping, unpinned",
  ciWith({
    static: {
      ...job({}),
      container: { image: "node:22", options: "--user 1" },
    },
  }),
);
probe(
  "SUP-01",
  "a container with a tag-less name",
  ciWith({
    static: { ...job({}), container: "node" },
  }),
);
probe(
  "SUP-01",
  "a second service unpinned beside a pinned one",
  ciWith({
    static: {
      ...job({}),
      services: { a: { image: `node@${DIGEST}` }, b: { image: "redis:7" } },
    },
  }),
);
probe(
  "SUP-01",
  "a reusable workflow at job level by a branch",
  ciWith({
    call: { uses: "hniedner/workflows/.github/workflows/x.yml@main" },
  }),
);
probe(
  "SUP-01",
  "a 39-character SHA",
  ciWith({
    static: job({}, [{ uses: `actions/checkout@${SHA.slice(1)}` }]),
  }),
);
probe(
  "SUP-01",
  "a 41-character SHA",
  ciWith({
    static: job({}, [{ uses: `actions/checkout@${SHA}0` }]),
  }),
);
probe(
  "SUP-01",
  "a local action outside .github/actions, as a job-level reusable workflow",
  ciWith({
    call: { uses: "./tools/x.yml" },
  }),
);
probe(
  "SUP-01",
  "an unpinned step of a composite action",
  withFile(
    ".github/actions/x/action.yml",
    JSON.stringify({
      runs: { using: "composite", steps: [{ uses: "actions/checkout@v4" }] },
    }),
  ),
  ".github/actions/x/action.yml",
);
probe(
  "SUP-01",
  "an unpinned step of a .yaml workflow",
  withFile(
    `${WF}/extra.yaml`,
    doc({ a: job({}, [{ uses: "actions/checkout@v4" }]) }),
  ),
  `${WF}/extra.yaml`,
);
probe(
  "SUP-01",
  "an unpinned step of an action.yaml",
  withFile(
    ".github/actions/y/action.yaml",
    JSON.stringify({
      runs: { using: "composite", steps: [{ uses: "actions/checkout@v4" }] },
    }),
  ),
  ".github/actions/y/action.yaml",
);
test("a pinned composite action, a pinned container and a pinned service pass", () => {
  assert.deepEqual(
    findings(
      ciWith({
        static: {
          ...job({}),
          container: `node:22@${DIGEST}`,
          services: { db: { image: `postgres@${DIGEST}` } },
        },
      }),
    ),
    [],
  );
});
test("a .yaml workflow and an action.yaml are read; other files under .github and elsewhere are not", () => {
  const files = new Map(BASE)
    .set(`${WF}/extra.yaml`, doc({ a: job({}) }))
    .set(".github/actions/y/action.yaml", "{}")
    .set(".github/dependabot.yml", "updates: [")
    .set(
      "docs/example.yml",
      "uses: actions/checkout@v4\npermissions: write-all",
    )
    .set(`${WF}/README.md`, "uses: actions/checkout@v4");
  const r = analyse(files);
  assert.deepEqual(r.unreadable, []);
  assert.deepEqual(r.findings, []);
  assert.equal(r.read, 7);
});

// ---- a file the scan cannot read is could not check, never a pass
test("a workflow that does not parse is unreadable, named, and not a pass", () => {
  const r = analyse(withFile(`${WF}/broken.yml`, "jobs: [unclosed\n  a: : b"));
  assert.deepEqual(r.unreadable, [`${WF}/broken.yml`]);
});
test("a duplicate key is unreadable, because GitHub and a parser may keep different ones", () => {
  const dup =
    "on: push\npermissions: {}\npermissions:\n  contents: write\njobs: {}\n";
  const r = analyse(withFile(`${WF}/dup.yml`, dup));
  assert.deepEqual(r.unreadable, [`${WF}/dup.yml`]);
});
test("a composite action that does not parse is unreadable", () => {
  const r = analyse(withFile(".github/actions/z/action.yml", "runs: [x"));
  assert.deepEqual(r.unreadable, [".github/actions/z/action.yml"]);
});

// ---- the step over a repository: a fixture is a git repository holding the files the step reads
const tmp = mkdtempSync(join(tmpdir(), "check-supply-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function fixture(files: Files): string {
  const root = join(tmp, `repo${n++}`);
  for (const [f, text] of files) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  return root;
}
const BAD = ciWith({ static: job({}, [{ uses: "actions/checkout@v4" }]) });
const MISSES: Row<Files> = {
  id: "SUP-01",
  row: "a row that plants nothing but says it is found",
  plant: (f) => f,
  found: true,
};

test("check: a clean repository passes with every row found, and says how many files it read", () => {
  const r = check(fixture(BASE));
  assert.equal(r.code, 0, r.details.join("\n"));
  assert.match(r.summary, /\b5\b/);
});
test("check: a repository without a workflow cannot be checked", () => {
  const r = check(fixture(new Map([["README.md", "x"]])));
  assert.equal(r.code, 3);
});
test("check: a folder that is not a git repository cannot be checked", () => {
  assert.equal(check(join(tmp, "not-a-repository")).code, 3);
});
test("check: an unreadable workflow cannot be checked and the file is named", () => {
  const r = check(fixture(withFile(`${WF}/broken.yml`, "jobs: [unclosed")));
  assert.equal(r.code, 3);
  assert.match([r.summary, ...r.details].join("\n"), /broken\.yml/);
});
test("check: a real violation is a finding naming the id and the file", () => {
  const r = check(fixture(BAD));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-01 \.github\/workflows\/ci\.yml/);
});
test("check: a row that misses its stated result is could not check, and names the row", () => {
  const r = check(fixture(BASE), [MISSES]);
  assert.equal(r.code, 3);
  assert.match([r.summary, ...r.details].join("\n"), /plants nothing/);
});
test("check: a real violation together with a missed row is a finding: the findings come first", () => {
  const r = check(fixture(BAD), [MISSES]);
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-01 \.github\/workflows\/ci\.yml/);
});
test("check: the script run from the command line exits 1 on a finding and 0 when clean", () => {
  const run = (root: string) =>
    spawnSync(
      process.execPath,
      [join(HERE, "check-supply.ts"), "--root", root],
      { encoding: "utf8" },
    );
  const bad = run(fixture(BAD));
  assert.equal(bad.status, 1, bad.stdout);
  assert.match(
    bad.stdout.trim().split("\n").at(-1)!,
    /^FINDING check-supply\b/,
  );
  const good = run(fixture(BASE));
  assert.equal(good.status, 0, good.stdout);
  assert.match(good.stdout.trim().split("\n").at(-1)!, /^PASS check-supply\b/);
});

// ---- the repository's own files
test("SUP-01: the repository's own workflows and actions pass", () => {
  const r = check(join(HERE, ".."));
  assert.equal(r.code, 0, [r.summary, ...r.details].join("\n"));
});
