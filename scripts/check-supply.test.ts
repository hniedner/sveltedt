// Tests for check-supply.ts (SUP-01 to SUP-03). analyse() is a pure function of a map of paths to text, so the forms
// are called directly; the step's exit codes are run through check() on fixture git repositories. The messages are not
// asserted (wording is the script's); the id, the file and the exit code are.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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
const job = (permissions?: unknown, steps: object[] = [{ uses: PINNED }]) => ({
  "runs-on": "ubuntu-latest",
  ...(permissions ? { permissions } : {}),
  steps,
});
/** Every file read is clean, and every job-level write scope sits where the SUP-03 table allows it. */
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
]);
const withFile = (path: string, text: string): Files =>
  new Map(BASE).set(path, text);
const ciWith = (jobs: object, permissions?: unknown): Files =>
  withFile(`${WF}/ci.yml`, doc(jobs, permissions));
/** A composite action's file text. */
const action = (steps: object[]): string =>
  JSON.stringify({ name: "x", runs: { using: "composite", steps } });
/** ci.yml's jobs as in BASE, for a probe of the top-level permissions. */
const CI = { static: job({ contents: "read" }) };
const findings = (files: Files, id?: string) =>
  analyse(files).findings.filter((f) => id === undefined || f.id === id);

test("the clean base reads its four workflows and has no finding", () => {
  const r = analyse(BASE);
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.unreadable, []);
  assert.equal(r.read, 4);
});

// ---- the canary tables: the statements' rows and results, typed by hand from spec/release.md
const table = (id: string) =>
  ROWS.filter((r) => r.id === id).map((r) => [r.id, r.row, r.found]);
test("SUP-01: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-01"), [
    ["SUP-01", PINNED, false],
    ["SUP-01", "./.github/actions/setup", false],
    ["SUP-01", "./tools/x", true],
    ["SUP-01", "./.github/workflows/d", true],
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
    ["SUP-01", "./.github/actions/none", true],
    ["SUP-01", "a composite action's step uses actions/checkout@v4", true],
    ["SUP-01", "an action's runs.image docker://node:22", true],
    ["SUP-01", "an action's runs.image Dockerfile", true],
    ["SUP-01", `an action's runs.image docker://node@${DIGEST}`, false],
  ]);
});
test("SUP-02: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-02"), [
    ["SUP-02", "contents: read", false],
    ["SUP-02", "{}", false],
    ["SUP-02", "read-all", false],
    ["SUP-02", "missing", true],
    ["SUP-02", "write-all", true],
    ["SUP-02", "contents: write", true],
    ["SUP-02", "id-token: write", true],
  ]);
});
test("SUP-03: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-03"), [
    ["SUP-03", "the scorecard job as on main", false],
    ["SUP-03", "issues: write in the survivors job", false],
    ["SUP-03", "contents: write in ci.yml static", true],
    ["SUP-03", "id-token: write in the tag job", true],
    ["SUP-03", "pages: write in the publish job", true],
    ["SUP-03", "issues: write in the mutation job", true],
    ["SUP-03", "packages: write in ci.yml static", true],
    ["SUP-03", "pull-requests: write in ci.yml static", true],
    ["SUP-03", "issues: write in ci.yml static", true],
    ["SUP-03", "actions: write in ci.yml static", true],
    ["SUP-03", "attestations: write in ci.yml static", true],
    ["SUP-03", "write-all in ci.yml static", true],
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
  "an unpinned step of a .yaml workflow",
  withFile(
    `${WF}/extra.yaml`,
    doc({ a: job({}, [{ uses: "actions/checkout@v4" }]) }),
  ),
  `${WF}/extra.yaml`,
);
test("a pinned container and a pinned service pass", () => {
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
    .set(".github/actions/y/action.yaml", "runs: { using: node24, main: x.js }")
    .set(".github/dependabot.yml", "updates: [")
    .set(
      "docs/example.yml",
      "uses: actions/checkout@v4\npermissions: write-all",
    )
    .set(`${WF}/README.md`, "uses: actions/checkout@v4");
  const r = analyse(files);
  assert.deepEqual(r.unreadable, []);
  assert.deepEqual(r.findings, []);
  assert.equal(r.read, 6);
});
probe(
  "SUP-01",
  "an unpinned step of a composite action",
  withFile(
    ".github/actions/x/action.yml",
    action([{ uses: "actions/checkout@v4" }]),
  ),
  ".github/actions/x/action.yml",
);
probe(
  "SUP-01",
  "an unpinned step of an action.yaml",
  withFile(
    ".github/actions/y/action.yaml",
    action([{ uses: "actions/checkout@v4" }]),
  ),
  ".github/actions/y/action.yaml",
);
probe(
  "SUP-01",
  "a composite action's step using a local path that names no action",
  withFile(
    ".github/actions/x/action.yml",
    action([{ uses: "./.github/actions/none" }]),
  ),
  ".github/actions/x/action.yml",
);
probe(
  "SUP-01",
  "a step's local action under .github/actions whose folder holds no action file",
  new Map(BASE)
    .set(".github/actions/x/other.yml", action([]))
    .set(
      `${WF}/ci.yml`,
      doc({ static: job({}, [{ uses: "./.github/actions/x" }]) }),
    ),
);
test("SUP-01: a step's local action passes with a trailing slash and with action.yaml", () => {
  const files = new Map(BASE)
    .set(".github/actions/x/action.yaml", action([{ uses: PINNED }]))
    .set(
      `${WF}/ci.yml`,
      doc({
        static: job({}, [
          { uses: "./.github/actions/x" },
          { uses: "./.github/actions/x/" },
        ]),
      }),
    );
  assert.deepEqual(analyse(files).findings, []);
});

// ---- SUP-02 and SUP-03 beyond the rows
probe(
  "SUP-02",
  "a permissions string that is not read-all",
  ciWith(CI, "read"),
);
probe("SUP-02", "an empty top-level permissions key (null)", ciWith(CI, null));
probe(
  "SUP-02",
  "top-level permissions that are a list",
  ciWith(CI, ["contents: read"]),
);
probe(
  "SUP-02",
  "a top-level scope no table names",
  ciWith(CI, { packages: "write" }),
);
probe(
  "SUP-02",
  "a top-level value other than read or none",
  ciWith(CI, { contents: "admin" }),
);
probe(
  "SUP-03",
  "a scope the table does not name (statuses)",
  ciWith({ static: job({ statuses: "write" }) }),
);
probe(
  "SUP-03",
  "contents: write in a job called tag of ci.yml (the pair is file and job)",
  ciWith({ tag: job({ contents: "write" }) }),
);
probe(
  "SUP-03",
  "contents: write in the tag job of release.yaml (the file name is exact)",
  withFile(`${WF}/release.yaml`, doc({ tag: job({ contents: "write" }) })),
  `${WF}/release.yaml`,
);
probe(
  "SUP-03",
  "a job permissions string other than read-all",
  ciWith({ static: job("read") }),
);
probe(
  "SUP-03",
  "a job permissions that are a list",
  ciWith({ static: job(["contents"]) }),
);
probe(
  "SUP-03",
  "a job-level value other than read, write or none",
  ciWith({ static: job({ contents: "admin" }) }),
);
probe(
  "SUP-03",
  "a scope named like an inherited property (constructor)",
  ciWith({ static: job({ constructor: "write" }) }),
);
for (const v of [null, false, 0, ""])
  probe(
    "SUP-03",
    `a job's permissions ${JSON.stringify(v)}`,
    ciWith({ static: { ...job(), permissions: v } }),
  );
probe(
  "SUP-03",
  "a write scope in a job that calls a reusable workflow",
  new Map(BASE).set(`${WF}/x.yml`, doc({ a: job() })).set(
    `${WF}/ci.yml`,
    doc({
      call: {
        uses: "./.github/workflows/x.yml",
        permissions: { packages: "write" },
      },
    }),
  ),
);
test("SUP-03: every scope of the table is a finding in every job of the base except where the table allows it", () => {
  const allowed: Record<string, string[]> = {
    contents: ["release.yml tag"],
    "id-token": [
      "release.yml publish",
      "release.yml deploy",
      "scorecard.yml analysis",
    ],
    pages: ["release.yml deploy"],
    "security-events": ["scorecard.yml analysis"],
    issues: ["mutation.yml survivors"],
  };
  for (const [path, text] of BASE) {
    const file = path.slice(path.lastIndexOf("/") + 1);
    const jobs = (JSON.parse(text) as { jobs: Record<string, object> }).jobs;
    for (const id of Object.keys(jobs))
      for (const [scope, where] of Object.entries(allowed)) {
        const planted = new Map(BASE).set(
          path,
          JSON.stringify({
            ...(JSON.parse(text) as object),
            jobs: { ...jobs, [id]: job({ [scope]: "write" }) },
          }),
        );
        assert.equal(
          findings(planted, "SUP-03").length > 0,
          !where.includes(`${file} ${id}`),
          `${scope}: write in ${file} ${id}`,
        );
      }
  }
});
test("SUP-01: a nested action is read: its unpinned step is a finding, and a step may use it when clean", () => {
  const nested = ".github/actions/a/b/action.yml";
  const user = doc({ static: job({}, [{ uses: "./.github/actions/a/b" }]) });
  const clean = new Map(BASE)
    .set(nested, action([{ uses: PINNED }]))
    .set(`${WF}/ci.yml`, user);
  assert.deepEqual(analyse(clean).findings, []);
  const bad = new Map(clean).set(
    nested,
    action([{ uses: "actions/checkout@v4" }]),
  );
  assert.deepEqual(
    findings(bad).map((f) => f.file),
    [nested],
  );
});
test("SUP-02 and SUP-03: read-all, none and {} pass at both levels", () => {
  const files = ciWith(
    {
      static: job("read-all"),
      gate: job({ contents: "none" }),
      other: job({}),
    },
    "read-all",
  );
  assert.deepEqual(analyse(files).findings, []);
});

// ---- a file the scan cannot read is could not check, never a pass
/** The files `analyse` could not read, by path (each entry is `<file>: <why>`). */
const unreadable = (files: Files): string[] =>
  analyse(files).unreadable.map((u) => u.slice(0, u.indexOf(": ")));
const UNREADABLE: [string, string, string][] = [
  [
    "a workflow that does not parse",
    `${WF}/broken.yml`,
    "jobs: [unclosed\n  a: : b",
  ],
  [
    "a duplicate key, because GitHub and a parser may keep different ones",
    `${WF}/dup.yml`,
    "on: push\npermissions: {}\npermissions:\n  contents: write\njobs: {}\n",
  ],
  [
    "a second YAML document, whose steps would go unread",
    `${WF}/two.yml`,
    `on: push\njobs:\n  a:\n    steps: [{ uses: ${PINNED} }]\n---\njobs:\n  b:\n    steps: [{ uses: actions/checkout@v4 }]\n`,
  ],
  ["a workflow with no jobs", `${WF}/nojobs.yml`, "on: push\n"],
  [
    "a workflow with an empty jobs mapping",
    `${WF}/empty-jobs.yml`,
    "on: push\njobs: {}\n",
  ],
  ["an empty workflow file", `${WF}/empty.yml`, ""],
  ["an empty action file", ".github/actions/e/action.yml", ""],
  [
    "an alias cycle",
    `${WF}/cycle.yml`,
    "on: push\nx: &x [*x]\njobs:\n  a: { runs-on: u }\n",
  ],
  [
    "a composite action that does not parse",
    ".github/actions/z/action.yml",
    "runs: [x",
  ],
  [
    "an action with no runs mapping",
    ".github/actions/n/action.yml",
    "name: x\n",
  ],
  [
    "an action whose runs is not a mapping",
    ".github/actions/d/action.yml",
    "runs: docker\n",
  ],
  ["a workflow that is a list", `${WF}/list.yml`, "- a\n"],
  [
    "a merge key, which YAML 1.2 does not merge",
    `${WF}/merge.yml`,
    `on: push\njobs:\n  a:\n    steps:\n      - <<: { uses: actions/checkout@v4 }\n`,
  ],
  [
    "an alias bomb",
    `${WF}/bomb.yml`,
    `on: push\na: &a [x, x, x, x, x, x, x, x, x, x]\nb: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]\nc: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]\nd: [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]\njobs:\n  x: { runs-on: u }\n`,
  ],
];
for (const [name, file, text] of UNREADABLE)
  test(`unreadable: ${name} is could not check, never a pass`, () => {
    assert.deepEqual(unreadable(withFile(file, text)), [file]);
  });

// ---- shapes GitHub would reject, and real YAML syntax
probe(
  "SUP-01",
  "a step escaping .github/actions with ..",
  ciWith({ static: job({}, [{ uses: "./.github/actions/../../tools/x" }]) }),
);
probe(
  "SUP-01",
  "a job-level workflow escaping .github/workflows with ..",
  ciWith({ call: { uses: "./.github/workflows/../../x.yml" } }),
);
probe(
  "SUP-01",
  "steps that are a mapping",
  ciWith({ static: { ...job({}), steps: { uses: "actions/checkout@v4" } } }),
);
probe(
  "SUP-01",
  "steps that are null",
  ciWith({ static: { ...job({}), steps: null } }),
);
probe(
  "SUP-01",
  "a step that is text",
  ciWith({
    static: job({}, ["uses: actions/checkout@v4" as unknown as object]),
  }),
);
probe("SUP-01", "a job that is not a mapping", ciWith({ static: "x" }));
probe(
  "SUP-01",
  "a uses that is not text",
  ciWith({ static: job({}, [{ uses: 5 }]) }),
);
probe(
  "SUP-01",
  "a container image that is a list",
  ciWith({ static: { ...job({}), container: ["node:22"] } }),
);
probe(
  "SUP-01",
  "services that are not a mapping",
  ciWith({ static: { ...job({}), services: "postgres:17" } }),
);
probe(
  "SUP-01",
  "a block-style container mapping, unpinned",
  withFile(
    `${WF}/ci.yml`,
    `on: push\npermissions: {}\njobs:\n  static:\n    runs-on: ubuntu-latest\n    container:\n      image: node:22\n      options: --user 1\n    steps:\n      - uses: ${PINNED} # v7.0.1\n`,
  ),
);
test("SUP-01: a pinned uses with a version comment after it passes", () => {
  const files = withFile(
    `${WF}/ci.yml`,
    `on: push\npermissions: {}\njobs:\n  static:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${PINNED} # v7.0.1\n`,
  );
  assert.deepEqual(analyse(files).findings, []);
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
  assert.match(r.summary, /\b4\b/);
});
test("check: a repository without a workflow cannot be checked", () => {
  const r = check(fixture(new Map([["README.md", "x"]])));
  assert.equal(r.code, 3);
});
test("check: a repository with an action but no workflow cannot be checked", () => {
  const r = check(
    fixture(
      new Map([[".github/actions/x/action.yml", action([{ uses: PINNED }])]]),
    ),
  );
  assert.equal(r.code, 3);
});
test("check: a step's local action behind a symlinked folder is a finding, not an unread pass", () => {
  const root = fixture(
    ciWith({ static: job({}, [{ uses: "./.github/actions/linked" }]) }).set(
      "elsewhere/action.yml",
      action([{ uses: "actions/checkout@v4" }]),
    ),
  );
  mkdirSync(join(root, ".github/actions"), { recursive: true });
  symlinkSync("../../elsewhere", join(root, ".github/actions/linked"));
  execFileSync("git", ["add", "-A"], { cwd: root });
  const r = check(root);
  assert.equal(r.code, 1, r.details.join("\n"));
  assert.match(r.details.join("\n"), /SUP-01 \.github\/workflows\/ci\.yml/);
});
test("check: a tracked workflow missing from the working tree cannot be checked and is named", () => {
  const root = fixture(withFile(`${WF}/gone.yml`, doc({ a: job() })));
  rmSync(join(root, `${WF}/gone.yml`));
  const r = check(root);
  assert.equal(r.code, 3);
  assert.match(r.details.join("\n"), /gone\.yml/);
});
test("check: a row that must pass but whose planting cannot be read is could not check", () => {
  const unread: Row<Files> = {
    id: "SUP-01",
    row: "an unparsable planting",
    plant: (f) =>
      new Map(f).set(".github/actions/canary/action.yml", "runs: ["),
    found: false,
  };
  const r = check(fixture(BASE), [unread]);
  assert.equal(r.code, 3);
  assert.match(r.details.join("\n"), /unparsable planting/);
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
test("SUP-01 to SUP-03: the repository's own workflows and actions pass", () => {
  const r = check(join(HERE, ".."));
  assert.equal(r.code, 0, [r.summary, ...r.details].join("\n"));
});
