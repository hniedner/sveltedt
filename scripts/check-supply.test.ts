// Tests for check-supply.ts (SUP-01, SUP-03 and SUP-06 to SUP-10). analyse() is a pure function of a map of paths to text, so the forms
// are called directly; the step's exit codes are run through check() on fixture git repositories. The messages are not
// asserted (wording is the script's); the id, the file and the exit code are.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { analyse, check, ROWS, xmlbuilderLock } from "./check-supply.ts";
import type { Files } from "./check-supply.ts";
import { HERE } from "./gate-step.ts";
import type { Row } from "./gate-step.ts";

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const DIGEST =
  "sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";
const PINNED = `actions/checkout@${SHA}`;
const WF = ".github/workflows";
const DRP = `${WF}/dependency-review.yml`;
const DR = `actions/dependency-review-action@${SHA}`;

/** The SUP-08 workflow: one job `dependency-review` on every pull request; each argument bends one thing. */
function drWorkflow(
  o: { on?: unknown; id?: string; job?: object; step?: object } = {},
): string {
  return JSON.stringify({
    name: "dependency review",
    on: o.on ?? { pull_request: null },
    permissions: {},
    jobs: {
      [o.id ?? "dependency-review"]: {
        "runs-on": "ubuntu-latest",
        permissions: { contents: "read" },
        ...o.job,
        steps: [{ uses: PINNED }, { uses: DR, ...o.step }],
      },
    },
  });
}

/** A workflow file as text; JSON is YAML, so the nesting needs no indentation. */
const doc = (jobs: object, permissions: unknown = {}): string =>
  JSON.stringify({ name: "x", on: ["push"], permissions, jobs });
const job = (permissions?: unknown, steps: object[] = [{ uses: PINNED }]) => ({
  "runs-on": "ubuntu-latest",
  ...(permissions ? { permissions } : {}),
  steps,
});
/** Every file read is clean, and every job-level write scope sits where the SUP-03 table allows it. */
const SETTINGS = "pnpm-workspace.yaml";
const CLEAN_SETTINGS = "allowBuilds: {}\nstrictDepBuilds: true\n";
const CONSUMER_SETTINGS = "consumer/pnpm-workspace.yaml";
const CONSUMER_MANIFEST = "consumer/package.json";
const DEPENDABOT = ".github/dependabot.yml";
/** A Dependabot `updates` entry (SUP-07, SUP-09): clean, with a cooldown and a group for version updates; `o` bends it. */
const entry = (ecosystem: string, directory: string, o: object = {}) => ({
  "package-ecosystem": ecosystem,
  directory,
  schedule: { interval: "weekly" },
  cooldown: { "default-days": 7 },
  groups: { all: { "applies-to": "version-updates", patterns: ["*"] } },
  ...o,
});
const npm = (directory: string, o: object = {}) => entry("npm", directory, o);
const gha = (directory: string, o: object = {}) =>
  entry("github-actions", directory, o);
/** A `.github/dependabot.yml` as text: the root's npm and the actions, and the consumer's npm. */
const dependabot = (
  updates: object[] = [npm("/"), gha("/"), npm("/consumer")],
  top: object = {},
): string => JSON.stringify({ version: 2, updates, ...top });
const BASE: Files = new Map([
  [SETTINGS, CLEAN_SETTINGS],
  [DEPENDABOT, dependabot()],
  // the consumer project: its own manifest (SUP-10: an exact pnpm 12, no install hook) and its own settings
  [CONSUMER_MANIFEST, JSON.stringify({ packageManager: "pnpm@12.19.0" })],
  [CONSUMER_SETTINGS, CLEAN_SETTINGS],
  [
    `${WF}/ci.yml`,
    doc({
      static: job({ contents: "read" }),
      gate: job({}, [{ run: "true" }]),
      release: {
        uses: "./.github/workflows/tag.yml",
        permissions: { contents: "write", actions: "write", checks: "read" },
      },
    }),
  ],
  [
    `${WF}/tag.yml`,
    doc({ tag: job({ contents: "write", actions: "write", checks: "read" }) }),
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
      build: job({ contents: "read" }),
      publish: job({ "id-token": "write" }),
      finish: job({ contents: "write" }),
      deploy: job({ "id-token": "write", pages: "write" }),
    }),
  ],
  [DRP, drWorkflow()],
  // the package manifest, read for its install hooks and packageManager (SUP-06: a pnpm 12)
  [
    "package.json",
    JSON.stringify({
      scripts: { gate: "true" },
      packageManager: "pnpm@12.19.0",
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

test("the clean base reads its six workflows, the Dependabot file and both settings files, and has no finding", () => {
  const r = analyse(BASE);
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.unreadable, []);
  assert.equal(r.read, 9);
});

// ---- the canary tables: the statements' rows and results, typed by hand from spec/release.md
const table = (id: string) =>
  ROWS.filter((r) => r.id === id).map((r) => [r.id, r.row, r.found]);
test("SUP-01: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-01"), [
    ["SUP-01", "docker://node:22", true],
    ["SUP-01", `docker://node@${DIGEST}`, false],
    ["SUP-01", "container: node:22", true],
    ["SUP-01", "services: image: postgres:17", true],
    ["SUP-01", `container: node@${DIGEST}`, false],
    ["SUP-01", `node:22@${DIGEST}`, false],
    ["SUP-01", "an action's runs.image docker://node:22", true],
    ["SUP-01", "an action's runs.image Dockerfile", true],
    ["SUP-01", `an action's runs.image docker://node@${DIGEST}`, false],
  ]);
});
test("SUP-01 is images only: an action or reusable workflow by tag, branch or short SHA, a local path and an expression uses are zizmor's, not findings here", () => {
  const unpinned = [
    "actions/checkout@v4",
    "actions/checkout@main",
    "actions/checkout@3d3c42e",
    "actions/checkout@${{ inputs.ref }}",
    "./tools/x",
    "./.github/actions/none",
    "./.github/workflows/d",
  ];
  for (const uses of unpinned)
    assert.deepEqual(
      findings(ciWith({ static: job({}, [{ uses }]) }), "SUP-01"),
      [],
      uses,
    );
  assert.deepEqual(
    findings(
      ciWith({
        call: { uses: "hniedner/workflows/.github/workflows/x.yml@v1" },
      }),
      "SUP-01",
    ),
    [],
  );
  assert.deepEqual(
    findings(
      withFile(
        ".github/actions/x/action.yml",
        action([{ uses: "actions/checkout@v4" }]),
      ),
      "SUP-01",
    ),
    [],
  );
});
test("SUP-03: the row table holds the statement's rows and results", () => {
  assert.deepEqual(table("SUP-03"), [
    ["SUP-03", "the scorecard job as on main", false],
    ["SUP-03", "issues: write in the survivors job", false],
    [
      "SUP-03",
      "the tag job with contents: write, actions: write and checks: read",
      false,
    ],
    [
      "SUP-03",
      "the release caller with contents: write, actions: write and checks: read",
      false,
    ],
    ["SUP-03", "contents: write in ci.yml static", true],
    ["SUP-03", "id-token: write in the tag job", true],
    ["SUP-03", "contents: write in the publish job", true],
    ["SUP-03", "contents: write in a release.yml job named tag", true],
    ["SUP-03", "pages: write in the publish job", true],
    ["SUP-03", "issues: write in the mutation job", true],
    ["SUP-03", "packages: write in ci.yml static", true],
    ["SUP-03", "pull-requests: write in ci.yml static", true],
    ["SUP-03", "issues: write in ci.yml static", true],
    ["SUP-03", "actions: write in ci.yml static", true],
    ["SUP-03", "attestations: write in ci.yml static", true],
    ["SUP-03", "write-all in ci.yml static", true],
    [
      "SUP-03",
      "a top-level contents: write over ci.yml static without permissions of its own",
      true,
    ],
    [
      "SUP-03",
      "a top-level id-token: write over the publish job without permissions of its own",
      false,
    ],
  ]);
});
const SUP06: [label: string, found: boolean][] = [
  [
    "no package allowed, and an unlisted package with a script fails the install",
    false,
  ],
  ["esbuild allowed, with the reason its script must run beside it", false],
  [
    "esbuild allowed as the first entry, with its reason on the line above",
    false,
  ],
  ["esbuild allowed with no reason", true],
  ["esbuild allowed, with a blank line between it and the reason above", true],
  ["every package allowed", true],
  ["dangerouslyAllowAllBuilds: false", false],
  [
    "an unlisted package with a script only warned about, the install going on",
    true,
  ],
  ["strictDepBuilds not written", true],
  ["esbuild refused (set to false) with no reason", false],
  ["esbuild left undecided (any value other than true or false)", true],
  ["a name holding * allowed, with a reason", true],
  ["the allow-list written as a flow mapping, {esbuild: true}", true],
  ["a permissions setting", true],
  ["an include setting", true],
  ["a configDependencies setting", true],
  ["a pnpmfile setting", true],
  ["the line above the entry is that entry commented out", true],
  ["a tracked .npmrc in any folder", true],
  ["a tracked .pnpmfile.cjs at the root", true],
  ["packageManager pnpm@9.15.9", true],
  ["a postinstall script in the root manifest", true],
  ["a prepare script in a workspace package's manifest", true],
  ["a packages entry with a glob, packages/*", true],
  [
    "devEngines.packageManager pnpm 9.15.9 beside an exact pnpm 12 packageManager",
    true,
  ],
  ["a tracked pnpm-workspace.yaml in another folder", true],
  ["a tracked package.yaml", true],
  [
    "a postinstall script in a tracked tools/package.json, no project of a workspace, which an install in tools/ runs",
    true,
  ],
  [
    "a workspace package's manifest starting with a byte-order mark, which pnpm reads and the scan cannot",
    true,
  ],
  [
    "a patchedDependencies entry in the root's settings, the dependency pinned and the patch tracked",
    true,
  ],
  ["a job env pnpm_config_dangerously_allow_all_builds", true],
  ["a step env PNPM_CONFIG_HOME in an action", true],
  ["pnpm/action-setup with package_json_file", true],
  ["pnpm/action-setup with an exact version", false],
  ["a job env CI and MY_npm_config_x (no setting)", false],
  ["a workflow env NPM_CONFIG_LOCKFILE", true],
  ["a job container env XDG_CONFIG_HOME", true],
  [
    "a job container's options passing pnpm_config_dangerously_allow_all_builds",
    true,
  ],
  ["a job container's options with --env-file", true],
  ["a job container's options that are a list, not text", true],
  ["a job container's options passing XDG_CONFIG_HOME", true],
  ["a job container's options with the setting split by quotes", true],
  ["a job container's options that are an expression", true],
  ["a job container's options --user 1001", false],
  ["a step env that is an expression, not a mapping", true],
  ["pnpm/action-setup with no inputs", false],
  ["pnpm/action-setup whose inputs are text", true],
  ["pnpm/action-setup with version and Version", true],
  ["Pnpm/Action-Setup with PACKAGE_JSON_FILE", true],
  ["pnpm/action-setup-x with package_json_file (another action)", false],
  ["pnpm/action-setup with package_json_file in an action", true],
];
test("SUP-06: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-06"),
    SUP06.map(([label, found]) => ["SUP-06", label, found]),
  );
});
/** The findings of BASE with its settings file replaced by `text`. */
const settings = (text: string) =>
  findings(withFile(SETTINGS, text), "SUP-06").length;
const ALLOWED = (entries: string) =>
  `strictDepBuilds: true\nallowBuilds:\n${entries}`;
test("SUP-06: an allowed entry's reason is read beside its value or directly above it, never elsewhere", () => {
  // passes
  for (const ok of [
    "  esbuild: true # ships its binary by a postinstall\n",
    "  # ships its binary by a postinstall\n  esbuild: true\n",
    "  sharp: false\n  # ships its binary\n  esbuild: true\n",
    '  "esbuild#x": true # a quoted key holding #\n',
    "  esbuild@0.25.0: true # an exact version\n",
    "  esbuild: false\n  other: false\n",
  ])
    assert.equal(settings(ALLOWED(ok)), 0, ok);
  // findings
  for (const bad of [
    "  esbuild: true\n",
    "  esbuild: true #\n",
    "  esbuild: true # reason\n  sharp: true\n",
    "  # reason\n\n  esbuild: true\n",
    "  #\n  esbuild: true\n",
    '  "esbuild # not a comment": true\n',
    "  esbuild: yes # YAML 1.2 reads yes as text\n",
    '  esbuild: "true" # text, not a boolean\n',
    "  esbuild: set this to true or false\n",
    "  esbuild:\n",
    "  # esbuild: true\n  esbuild: true\n",
    "  #!\n  esbuild: true\n",
    "  esbuild: true # 42\n",
    '  "@scope/*": true # every package of the scope\n',
    '  "es*": true # a pattern\n',
    "  ? [a]\n  : true # a key that is not a name\n",
  ])
    assert.equal(settings(ALLOWED(bad)), 1, bad);
});
test("SUP-06: the allow-list and the strict setting must have their safe form", () => {
  for (const bad of [
    "strictDepBuilds: true\nallowBuilds: []\n",
    "strictDepBuilds: true\nallowBuilds:\n",
    "strictDepBuilds: true\nallowBuilds: {esbuild: false}\n",
    "strictDepBuilds: false\nallowBuilds: {}\n",
    'strictDepBuilds: "true"\nallowBuilds: {}\n',
    "strictDepBuilds: true\nallowBuilds: {}\ndangerouslyAllowAllBuilds: true\n",
    'strictDepBuilds: true\nallowBuilds: {}\ndangerouslyAllowAllBuilds: "false"\n',
    "strictDepBuilds: true\nallowBuilds: {}\nonlyBuiltDependencies: [esbuild]\n",
    "strictDepBuilds: true\nallowBuilds: {}\ndangerously-allow-all-builds: true\n",
  ])
    assert.ok(settings(bad) >= 1, bad);
  // every allowed key, with a workspace package that has a manifest and no script
  const all =
    "pmOnFail: ignore\npackages: [site]\nallowBuilds: {}\nstrictDepBuilds: true\n" +
    "dangerouslyAllowAllBuilds: false\nminimumReleaseAge: 4320\n" +
    "minimumReleaseAgeExclude: [x]\noverrides: {a: 1.0.0}\n";
  const site = withFile(SETTINGS, all).set(
    "site/package.json",
    JSON.stringify({ name: "site" }),
  );
  assert.deepEqual(findings(site, "SUP-06"), []);
  assert.equal(settings("strictDepBuilds: true\n"), 0, "allowBuilds missing");
});
test("SUP-06: a settings file that is not one mapping cannot be checked", () => {
  for (const bad of ["- a\n", "allowBuilds: [\n", "a: 1\na: 2\n"])
    assert.deepEqual(
      analyse(withFile(SETTINGS, bad)).unreadable.map((u) => u.split(":")[0]),
      [SETTINGS],
      bad,
    );
  assert.deepEqual(
    analyse(new Map([...BASE].filter(([p]) => p !== SETTINGS))).unreadable.map(
      (u) => u.split(":")[0],
    ),
    [SETTINGS],
  );
});
test("SUP-06: a .npmrc and the packageManager are judged even when the settings file cannot be read", () => {
  const files = withFile(SETTINGS, "%YAML 1.1\n---\na: 1\n")
    .set(".npmrc", "")
    .set("package.json", "{}");
  assert.deepEqual(
    findings(files, "SUP-06").map((f) => f.file),
    [".npmrc", "package.json"],
  );
});
test("SUP-06: a workspace settings file outside the root and consumer/, or a manifest in another format, is a finding", () => {
  for (const f of [
    "site/pnpm-workspace.yaml",
    "pnpm-workspace.yml",
    "package.yaml",
    "package.yml",
    "consumer/package.yaml",
    "site/package.json5",
  ])
    assert.deepEqual(where(withFile(f, ""), "SUP-06"), [`SUP-06 ${f}`], f);
});
test("SUP-06: a .npmrc or pnpmfile in any folder is a finding", () => {
  for (const f of [
    ".npmrc",
    ".pnpmfile.cjs",
    ".pnpmfile.mjs",
    "docs/.npmrc",
    "site/.pnpmfile.mjs",
  ])
    assert.equal(findings(withFile(f, ""), "SUP-06").length, 1, f);
  assert.equal(findings(withFile("docs/x.npmrc", ""), "SUP-06").length, 0);
});
const manifest = (o: object) => JSON.stringify(o);
const onRoot = (o: object) =>
  findings(withFile("package.json", manifest(o)), "SUP-06");
test("SUP-06: the root manifest must name an exact pnpm 12", () => {
  for (const pm of ["pnpm@12.0.0", "pnpm@12.19.0+sha512.0a1b"])
    assert.deepEqual(onRoot({ packageManager: pm }), [], pm);
  for (const pm of [
    undefined,
    12,
    "pnpm@9.15.9",
    "pnpm@13.0.0",
    "pnpm@12",
    "pnpm@^12.0.0",
    "npm@12.0.0",
  ])
    assert.equal(onRoot({ packageManager: pm }).length, 1, String(pm));
  assert.equal(
    findings(withFile("package.json", "{"), "SUP-06").length >= 1,
    true,
  );
});
test("SUP-06: every install hook of a project is a finding; other scripts are not", () => {
  for (const hook of [
    "pnpm:devPreinstall",
    "preinstall",
    "install",
    "postinstall",
    "preprepare",
    "prepare",
    "postprepare",
  ])
    assert.equal(
      onRoot({
        packageManager: "pnpm@12.19.0",
        scripts: { [hook]: "node x.js" },
      }).length,
      1,
      hook,
    );
  assert.equal(
    onRoot({ packageManager: "pnpm@12.19.0", scripts: ["postinstall"] }).length,
    1,
    "scripts not a mapping",
  );
  assert.deepEqual(
    onRoot({
      packageManager: "pnpm@12.19.0",
      scripts: { build: "x", install2: "y" },
    }),
    [],
  );
});
test("SUP-06: a packages entry must be a literal folder holding a tracked manifest, whose hooks are read", () => {
  const ws = (packages: string, extra: [string, string][] = []) =>
    findings(
      new Map([
        ...withFile(SETTINGS, `${CLEAN_SETTINGS}packages: ${packages}\n`),
        ...extra,
      ]),
      "SUP-06",
    );
  const member: [string, string] = ["app/package.json", manifest({})];
  assert.deepEqual(ws("[app]", [member]), []);
  for (const bad of [
    "[app]",
    "['app/*']",
    "['**']",
    "['../app']",
    "['./app']",
    "['!app']",
    "[1]",
    "app",
  ])
    assert.equal(ws(bad, bad === "[app]" ? [] : [member]).length, 1, bad);
  assert.equal(
    ws("[app]", [
      ["app/package.json", manifest({ scripts: { postinstall: "x" } })],
    ]).length,
    1,
  );
  assert.equal(ws("[app]", [["app/package.json", "not json"]]).length, 1);
});
// ---- SUP-10: the spec rows' labels and results (the first cell, backticks removed), then the rules the rows leave out
// the SUP-10 row "the file missing" is could not check, tested below through analyse and check, not a canary row
const SUP10: [label: string, found: boolean][] = [
  [
    "esbuild refused (set to false), and an unlisted package with a script fails the install",
    false,
  ],
  ["esbuild allowed with no reason", true],
  ["every package allowed", true],
  [
    "an unlisted package with a script only warned about, the install going on",
    true,
  ],
  ["a postinstall script in consumer/package.json", true],
  ["the consumer's packageManager pnpm@9.15.9", true],
  ["a packages entry with a glob in the consumer's settings", true],
  [
    "windows/pnpm-workspace.yaml allowing no package, an unlisted package with a script failing the install, and an optional dependency removed by an override",
    false,
  ],
  ["every package allowed in windows/pnpm-workspace.yaml", true],
  ["a postinstall script in windows/package.json", true],
  ["a script build in windows/package.json (not an install hook)", false],
  [
    "windows/ patching its pinned @guidepup/guidepup from a tracked windows/patches/ file",
    false,
  ],
  ["the same patch entry in consumer/pnpm-workspace.yaml", true],
  ["a patch entry for a version windows/package.json does not pin", true],
  ["a patch entry keyed by the version range windows/package.json pins", true],
  ["a patch entry keyed by the package name alone", true],
  ["a patch entry whose file is not a tracked windows/patches/ file", true],
  ["a patch entry whose file is windows/package.json", true],
  ["a patch entry for a package allowBuilds allows", true],
  ["a patch entry for a package allowBuilds allows by version", true],
];
test("SUP-10: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-10"),
    SUP10.map(([label, found]) => ["SUP-10", label, found]),
  );
});

/** The ids and files of the findings of `id`, to assert where the finding lands as well as that it exists. */
const where = (files: Files, id: string) =>
  findings(files, id).map((f) => `${f.id} ${f.file}`);
const unreadableFiles = (files: Files) =>
  analyse(files).unreadable.map((u) => u.split(":")[0]);

test("SUP-10 applies when consumer/package.json or consumer/pnpm-workspace.yaml is tracked: without both nothing is found or flagged", () => {
  const noConsumer = new Map(
    [...BASE].filter(([p]) => !p.startsWith("consumer/")),
  );
  assert.deepEqual(findings(noConsumer, "SUP-10"), []);
  assert.deepEqual(analyse(noConsumer).unreadable, []);
  const withManifest = new Map(noConsumer).set(
    CONSUMER_MANIFEST,
    BASE.get(CONSUMER_MANIFEST)!,
  );
  assert.deepEqual(unreadableFiles(withManifest), [CONSUMER_SETTINGS]);
  // the settings without the manifest: the manifest is a finding, never a silent skip
  const withSettings = new Map(noConsumer).set(
    CONSUMER_SETTINGS,
    CLEAN_SETTINGS,
  );
  assert.deepEqual(where(withSettings, "SUP-10"), [
    `SUP-10 ${CONSUMER_MANIFEST}`,
  ]);
});
test("SUP-10: a consumer packages entry without a tracked manifest is a finding on the consumer's settings", () => {
  assert.deepEqual(
    where(
      withFile(CONSUMER_SETTINGS, `${CLEAN_SETTINGS}packages: [app]\n`),
      "SUP-10",
    ),
    [`SUP-10 ${CONSUMER_SETTINGS}`],
  );
});
test("SUP-06 and SUP-10: a devEngines.packageManager in a project's manifest is a finding, whatever its form", () => {
  const pm = { packageManager: "pnpm@12.19.0" };
  for (const devEngines of [
    { packageManager: { name: "pnpm", version: "9.15.9" } },
    { packageManager: { name: "pnpm", version: "12.19.0" } },
    { packageManager: [{ name: "pnpm", version: "9.15.9" }] },
    "pnpm",
  ]) {
    assert.equal(
      onRoot({ ...pm, devEngines }).length,
      1,
      JSON.stringify(devEngines),
    );
    assert.deepEqual(
      where(
        withFile(CONSUMER_MANIFEST, manifest({ ...pm, devEngines })),
        "SUP-10",
      ),
      [`SUP-10 ${CONSUMER_MANIFEST}`],
      JSON.stringify(devEngines),
    );
  }
  assert.deepEqual(
    onRoot({ ...pm, devEngines: { runtime: { name: "node" } } }),
    [],
  );
});

test("SUP-10: a consumer settings file that is missing, not one mapping or holding a YAML directive cannot be checked", () => {
  assert.deepEqual(
    unreadableFiles(
      new Map([...BASE].filter(([p]) => p !== CONSUMER_SETTINGS)),
    ),
    [CONSUMER_SETTINGS],
    "missing",
  );
  for (const text of ["%YAML 1.1\n---\nallowBuilds: {}\n", "[a, b]\n"])
    assert.deepEqual(
      unreadableFiles(withFile(CONSUMER_SETTINGS, text)),
      [CONSUMER_SETTINGS],
      text,
    );
});
test("SUP-10: the consumer's settings are judged as SUP-06 judges the root's, under the id SUP-10 and the consumer's file", () => {
  const consumer = (text: string) =>
    where(withFile(CONSUMER_SETTINGS, text), "SUP-10");
  assert.deepEqual(consumer(CLEAN_SETTINGS), []);
  for (const bad of [
    "allowBuilds: {}\n", // strictDepBuilds not written
    "strictDepBuilds: true\nallowBuilds:\n  esbuild: true\n", // no reason
    "strictDepBuilds: true\ndangerouslyAllowAllBuilds: true\n",
    "strictDepBuilds: true\nallowBuilds: {}\nhoistPattern: ['*']\n", // a key not read
    "strictDepBuilds: true\nallowBuilds: {}\npackages: ['app/*']\n", // a glob
  ])
    assert.deepEqual(consumer(bad), [`SUP-10 ${CONSUMER_SETTINGS}`], bad);
  // an allowed entry with its reason beside it passes
  assert.deepEqual(
    consumer(
      "strictDepBuilds: true\nallowBuilds:\n  esbuild: true # its script must run beside it\n",
    ),
    [],
  );
});
test("SUP-10: the rules do not cross: the root's settings are SUP-06 only, the consumer's are SUP-10 only", () => {
  const badRoot = withFile(SETTINGS, "allowBuilds: {}\n");
  assert.equal(findings(badRoot, "SUP-06").length, 1);
  assert.deepEqual(findings(badRoot, "SUP-10"), []);
  const badConsumer = withFile(CONSUMER_SETTINGS, "allowBuilds: {}\n");
  assert.equal(findings(badConsumer, "SUP-10").length, 1);
  assert.deepEqual(findings(badConsumer, "SUP-06"), []);
});
test("SUP-10: the consumer's manifest names an exact pnpm 12 and holds no install hook; other scripts pass", () => {
  const onConsumer = (o: object) =>
    where(withFile(CONSUMER_MANIFEST, manifest(o)), "SUP-10");
  assert.deepEqual(onConsumer({ packageManager: "pnpm@12.0.0" }), []);
  for (const pm of [undefined, "pnpm@9.15.9", "pnpm@12", "npm@12.0.0"])
    assert.deepEqual(
      onConsumer({ packageManager: pm }),
      [`SUP-10 ${CONSUMER_MANIFEST}`],
      String(pm),
    );
  for (const hook of ["prepare", "preinstall", "install", "postinstall"])
    assert.deepEqual(
      onConsumer({
        packageManager: "pnpm@12.19.0",
        scripts: { [hook]: "node x.js" },
      }),
      [`SUP-10 ${CONSUMER_MANIFEST}`],
      hook,
    );
  assert.deepEqual(
    onConsumer({ packageManager: "pnpm@12.19.0", scripts: { build: "x" } }),
    [],
  );
});
test("SUP-10: a package of the consumer's own workspace is read for install hooks, relative to the consumer's folder", () => {
  const files = (o: object) =>
    withFile(CONSUMER_SETTINGS, `${CLEAN_SETTINGS}packages: [app]\n`).set(
      "consumer/app/package.json",
      manifest(o),
    );
  for (const o of [{}, { scripts: {} }, { scripts: { build: "x" } }])
    assert.deepEqual(where(files(o), "SUP-10"), [], JSON.stringify(o));
  assert.deepEqual(where(files({ scripts: { postinstall: "x" } }), "SUP-10"), [
    "SUP-10 consumer/app/package.json",
  ]);
});

// Every kind of tracked manifest, with the id its findings carry and the files that make it that kind
const KINDS: [file: string, id: string, extra: [string, string][]][] = [
  ["package.json", "SUP-06", []],
  [CONSUMER_MANIFEST, "SUP-10", []],
  ["windows/package.json", "SUP-10", [["windows/" + SETTINGS, CLEAN_SETTINGS]]],
  [
    "app/package.json",
    "SUP-06",
    [[SETTINGS, `${CLEAN_SETTINGS}packages: [app]\n`]],
  ],
  [
    "consumer/app/package.json",
    "SUP-10",
    [[CONSUMER_SETTINGS, `${CLEAN_SETTINGS}packages: [app]\n`]],
  ],
  ["tools/package.json", "SUP-06", []],
];
test("SUP-06 and SUP-10: in every tracked manifest, a project's or not, an install hook or an unreadable file is a finding; another script passes", () => {
  const pm = { packageManager: "pnpm@12.19.0" };
  for (const [file, id, extra] of KINDS) {
    const files = (text: string) => new Map([...BASE, ...extra, [file, text]]);
    assert.deepEqual(
      where(files(manifest({ ...pm, scripts: { postinstall: "x" } })), id),
      [`${id} ${file}`],
      `${file} postinstall`,
    );
    assert.deepEqual(
      where(files(manifest({ ...pm, scripts: { build: "x" } })), id),
      [],
      `${file} build`,
    );
    assert.deepEqual(
      where(files("\uFEFF" + manifest(pm)), id),
      [`${id} ${file}`],
      `${file} byte-order mark`,
    );
  }
});

// ---- SUP-07 and SUP-09: the spec rows' labels and results (the first cell, backticks removed), then the rules the rows leave out
const SUP07: [label: string, found: boolean][] = [
  [
    "npm for directory / and github-actions, each with a groups entry for version updates",
    false,
  ],
  ['the npm entry with directories: ["/"]', false],
  [
    "a groups entry with no applies-to (it then applies to version updates)",
    false,
  ],
  ["the npm entry missing", true],
  ["the npm entry for another directory only", true],
  ['the npm entry with directories: ["/*"] only', true],
  ["the npm entry without a group for version updates", true],
  ["the github-actions entry without a group for version updates", true],
  ["a group with applies-to: security-updates only", true],
];
test("SUP-07: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-07"),
    SUP07.map(([label, found]) => ["SUP-07", label, found]),
  );
});
const SUP09: [label: string, found: boolean][] = [
  [
    "an npm entry for directory /consumer with a groups entry for version updates",
    false,
  ],
  ['the npm entry with directories: ["/", "/consumer"], group as above', false],
  ["no npm entry covering /consumer", true],
  ["the /consumer entry without a group for version updates", true],
  ["an npm entry for directory /windows, group as above", false],
  ["no npm entry covering /windows", true],
];
test("SUP-09: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-09"),
    SUP09.map(([label, found]) => ["SUP-09", label, found]),
  );
});
const withDependabot = (updates: object[], top: object = {}): Files =>
  withFile(DEPENDABOT, dependabot(updates, top));
const UNREADABLE_DEPENDABOT = [DEPENDABOT];

test("SUP-07: a Dependabot file that is missing, unparsable, not version 2 or without an updates list cannot be checked", () => {
  assert.deepEqual(
    unreadableFiles(new Map([...BASE].filter(([p]) => p !== DEPENDABOT))),
    UNREADABLE_DEPENDABOT,
    "missing",
  );
  for (const [why, text] of [
    ["unparsable", "updates: ["],
    ["version 1", JSON.stringify({ version: 1, updates: [npm("/")] })],
    ["no version", JSON.stringify({ updates: [npm("/")] })],
    ["no updates", JSON.stringify({ version: 2 })],
    ["updates not a list", JSON.stringify({ version: 2, updates: npm("/") })],
  ] as const)
    assert.deepEqual(
      unreadableFiles(withFile(DEPENDABOT, text)),
      UNREADABLE_DEPENDABOT,
      why,
    );
  assert.deepEqual(unreadableFiles(BASE), []);
});
test("SUP-07: every covering entry needs a group, whichever way its folder is written, and a clean one beside it does not excuse it", () => {
  const bare = npm("/", { groups: undefined });
  const clean = [npm("/"), gha("/"), npm("/consumer")];
  assert.deepEqual(where(withDependabot([...clean, bare], {}), "SUP-07"), [
    `SUP-07 ${DEPENDABOT}`,
  ]);
  assert.deepEqual(
    where(
      withDependabot([
        ...clean,
        { ...bare, directory: undefined, directories: ["/consumer", "/"] },
      ]),
      "SUP-07",
    ),
    [`SUP-07 ${DEPENDABOT}`],
  );
  // a folder is written with one trailing slash ignored: "/consumer/" covers /consumer and is judged
  assert.deepEqual(
    where(
      withDependabot([...clean, npm("/consumer/", { groups: undefined })]),
      "SUP-09",
    ),
    [`SUP-09 ${DEPENDABOT}`],
  );
});
test("SUP-07 and SUP-09: an entry covering both / and /consumer without a group is a finding under both ids", () => {
  const both = npm("/", {
    directory: undefined,
    directories: ["/", "/consumer"],
    groups: undefined,
  });
  assert.deepEqual(
    findings(withDependabot([both, gha("/")])).map((f) => f.id),
    ["SUP-07", "SUP-09"],
  );
});
test("SUP-07: only an entry covering a required folder is judged: an entry for another folder or another ecosystem is not", () => {
  const files = withDependabot([
    npm("/"),
    gha("/"),
    npm("/consumer"),
    npm("/site", { groups: undefined }),
    entry("docker", "/", { groups: undefined }),
  ]);
  assert.deepEqual(analyse(files).findings, []);
  assert.deepEqual(analyse(files).unreadable, []);
});
test("SUP-07: an updates item that is not a mapping, or a file that is not safe YAML, cannot be checked", () => {
  const entries = JSON.stringify([npm("/"), gha("/"), npm("/consumer")]);
  for (const text of [
    `{"version": 2, "updates": [null, ${entries.slice(1)}}`,
    `{"version": 2, "updates": ["npm", ${entries.slice(1)}}`,
    `version: 2\nversion: 2\nupdates: ${entries}\n`,
    `x: &x {version: 2}\n<<: *x\nupdates: ${entries}\n`,
    `${dependabot()}\n---\n${dependabot()}\n`,
    `%YAML 1.1\n---\n${dependabot()}\n`,
  ])
    assert.deepEqual(
      unreadableFiles(withFile(DEPENDABOT, text)),
      [DEPENDABOT],
      text,
    );
});

test("SUP-09: the /consumer entry is judged on its own: a clean root entry does not stand in for it", () => {
  assert.deepEqual(where(withDependabot([npm("/"), gha("/")]), "SUP-09"), [
    `SUP-09 ${DEPENDABOT}`,
  ]);
  assert.deepEqual(
    where(
      withDependabot([
        npm("/"),
        gha("/"),
        npm("/consumer", { groups: undefined }),
      ]),
      "SUP-09",
    ),
    [`SUP-09 ${DEPENDABOT}`],
  );
});
test("SUP-09 applies when consumer/package.json or consumer/pnpm-workspace.yaml is tracked: without both it finds nothing", () => {
  const noConsumer = new Map(
    [...BASE].filter(([p]) => !p.startsWith("consumer/")),
  ).set(DEPENDABOT, dependabot([npm("/"), gha("/")]));
  assert.deepEqual(findings(noConsumer, "SUP-09"), []);
  assert.deepEqual(analyse(noConsumer).unreadable, []);
  // either consumer file back makes the /consumer entry required
  for (const file of [CONSUMER_MANIFEST, CONSUMER_SETTINGS])
    assert.deepEqual(
      where(new Map(noConsumer).set(file, BASE.get(file)!), "SUP-09"),
      [`SUP-09 ${DEPENDABOT}`],
      file,
    );
});

const WINDOWS_MANIFEST = "windows/package.json";
const WINDOWS_SETTINGS = "windows/pnpm-workspace.yaml";
/** The folder each SUP-09 finding names (the id and the file are the same for both folders; the wording is not
 * read). */
const sup09Folders = (files: Files) =>
  findings(files, "SUP-09").map(
    (f) => /\/(?:consumer|windows)\b/.exec(f.message)?.[0],
  );
test("SUP-09 applies to /windows when windows/package.json or windows/pnpm-workspace.yaml is tracked, each folder on its own", () => {
  assert.deepEqual(findings(BASE, "SUP-09"), []);
  for (const file of [WINDOWS_MANIFEST, WINDOWS_SETTINGS]) {
    const tracked = withFile(
      file,
      file === WINDOWS_MANIFEST
        ? JSON.stringify({ packageManager: "pnpm@12.19.0" })
        : CLEAN_SETTINGS,
    );
    assert.deepEqual(sup09Folders(tracked), ["/windows"], file);
    // a /windows entry does not stand in for /consumer
    tracked.set(DEPENDABOT, dependabot([npm("/"), gha("/"), npm("/windows")]));
    assert.deepEqual(sup09Folders(tracked), ["/consumer"], file);
  }
});
test("SUP-09: the /windows entry is judged as the /consumer entry: no group is a finding", () => {
  const windows = withFile(
    WINDOWS_MANIFEST,
    JSON.stringify({ packageManager: "pnpm@12.19.0" }),
  );
  const own = [npm("/"), gha("/"), npm("/consumer")];
  windows.set(
    DEPENDABOT,
    dependabot([...own, npm("/windows", { groups: undefined })]),
  );
  assert.deepEqual(sup09Folders(windows), ["/windows"]);
  windows.set(DEPENDABOT, dependabot([...own, npm("/windows")]));
  assert.deepEqual(findings(windows, "SUP-09"), []);
});
test("SUP-10 judges windows/ as it judges consumer/: under SUP-10, on the windows/ file, only when tracked", () => {
  assert.deepEqual(where(BASE, "SUP-10"), []);
  const windows = new Map(BASE)
    .set(WINDOWS_MANIFEST, JSON.stringify({ packageManager: "pnpm@12.19.0" }))
    .set(WINDOWS_SETTINGS, `${CLEAN_SETTINGS}dangerouslyAllowAllBuilds: true\n`)
    .set(
      DEPENDABOT,
      dependabot([npm("/"), gha("/"), npm("/consumer"), npm("/windows")]),
    );
  assert.deepEqual(where(windows, "SUP-10"), [`SUP-10 ${WINDOWS_SETTINGS}`]);
  assert.deepEqual(findings(windows, "SUP-06"), []);
  windows.delete(WINDOWS_SETTINGS);
  assert.deepEqual(unreadableFiles(windows), [WINDOWS_SETTINGS]);
});

test("unreadable: a YAML directive makes a file could not check (a %YAML 1.1 reads yes as true)", () => {
  for (const [file, text] of [
    [SETTINGS, "%YAML 1.1\n---\nstrictDepBuilds: yes\nallowBuilds: {}\n"],
    [SETTINGS, "%TAG !x! tag:x,2000:\n---\nstrictDepBuilds: true\n"],
    [SETTINGS, "%TAG !! tag:x,2000:\n---\nstrictDepBuilds: true\n"],
    [`${WF}/ci.yml`, `%YAML 1.2\n---\n${doc(CI)}`],
  ])
    assert.deepEqual(
      analyse(withFile(file, text)).unreadable.map((u) => u.split(":")[0]),
      [file],
      text,
    );
  assert.deepEqual(
    analyse(withFile(SETTINGS, `---\n${CLEAN_SETTINGS}`)).unreadable,
    [],
  );
});
const on = (pull_request: unknown) => ({ pull_request });
const dr = (o: Parameters<typeof drWorkflow>[0]): Files =>
  withFile(DRP, drWorkflow(o));
/** The review step exempting `purl`, beside a Windows lockfile resolving these xmlbuilder `versions`. */
const exempt = (purl: string, ...versions: string[]): Files =>
  new Map(dr({ step: { with: { "allow-dependencies-licenses": purl } } })).set(
    "windows/pnpm-lock.yaml",
    xmlbuilderLock(...versions),
  );
/** One row of SUP-08: its label (the Workflows cell without backticks), the variants it covers and the stated result. */
const SUP08: [label: string, variants: Files[], found: boolean][] = [
  [
    "one workflow on pull_request whose job dependency-review runs a step using actions/dependency-review-action",
    [BASE],
    false,
  ],
  ["the same with the job id review", [dr({ id: "review" })], true],
  [
    "that job with an if: condition",
    [dr({ job: { if: "github.actor != 'x'" } })],
    true,
  ],
  [
    "the review step with an if: condition",
    [dr({ step: { if: "github.actor != 'x'" } })],
    true,
  ],
  [
    "the step or its job with continue-on-error: true",
    [
      dr({ step: { "continue-on-error": true } }),
      dr({ job: { "continue-on-error": true } }),
    ],
    true,
  ],
  [
    "the step with warn-only: true",
    [dr({ step: { with: { "warn-only": true } } })],
    true,
  ],
  [
    "the step with fail-on-severity: low, fail-on-scopes: runtime, development, allow-licenses and allow-ghsas",
    [
      dr({
        step: {
          with: {
            "fail-on-severity": "low",
            "fail-on-scopes": "runtime, development",
            "allow-licenses": "MIT",
            "allow-ghsas": "GHSA-fc5q-39xc-vjpf",
          },
        },
      }),
    ],
    false,
  ],
  [
    "the step with allow-dependencies-licenses: pkg:npm/xmlbuilder@11.0.1, and windows/pnpm-lock.yaml resolving xmlbuilder 11.0.1 only",
    [
      exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1"),
      // two entries, comma-separated as the action splits them, may name two versions
      exempt(
        "pkg:npm/xmlbuilder@11.0.1, pkg:npm/xmlbuilder@15.1.1",
        "11.0.1",
        "15.1.1",
      ),
    ],
    false,
  ],
  [
    "the same, with that lockfile also resolving xmlbuilder 15.1.1",
    [
      exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1", "15.1.1"),
      // a name in another case is the same package to the action
      new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(
        "consumer/pnpm-lock.yaml",
        "packages:\n\n  XMLBuilder@15.1.1:\n    resolution: {integrity: sha512-x}\n",
      ),
      // a pnpm lockfile in any folder, and a double-quoted key, are read the same
      new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(
        "tools/pnpm-lock.yaml",
        xmlbuilderLock("16.0.0"),
      ),
      new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(
        "consumer/pnpm-lock.yaml",
        'packages:\n\n  "xmlbuilder@16.0.0":\n    resolution: {integrity: sha512-x}\n',
      ),
      // another package manager's lockfile is not read, so its presence is a finding
      ...[
        "package-lock.json",
        "site/yarn.lock",
        "npm-shrinkwrap.json",
        "bun.lock",
      ].map((f) =>
        new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(f, "{}"),
      ),
      // a version in the root's or the consumer's lockfile is judged the same
      new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(
        "pnpm-lock.yaml",
        xmlbuilderLock("15.1.1"),
      ),
    ],
    true,
  ],
  [
    "the same, with a tracked package-lock.json",
    [
      new Map(exempt("pkg:npm/xmlbuilder@11.0.1", "11.0.1")).set(
        "package-lock.json",
        "{}",
      ),
    ],
    true,
  ],
  [
    "the step with allow-dependencies-licenses: pkg:npm/xmlbuilder, no version",
    [
      exempt("pkg:npm/xmlbuilder", "11.0.1"),
      exempt("pkg:npm/xmlbuilder@^11.0.1", "11.0.1"),
      exempt("pkg:npm/xmlbuilder@11.0.1, pkg:npm/sax", "11.0.1"),
    ],
    true,
  ],
  [
    "the step with fail-on-severity: critical",
    [dr({ step: { with: { "fail-on-severity": "critical" } } })],
    true,
  ],
  [
    "the step with base-ref and head-ref",
    [dr({ step: { with: { "base-ref": "main", "head-ref": "main" } } })],
    true,
  ],
  [
    "a second job dependency-review, in another workflow, with an if: condition",
    [withFile(`${WF}/b.yml`, drWorkflow({ job: { if: "false" } }))],
    true,
  ],
  [
    "the step with a config-file",
    [dr({ step: { with: { "config-file": "./.github/dr.yml" } } })],
    true,
  ],
  [
    "the step with vulnerability-check: false",
    [dr({ step: { with: { "vulnerability-check": false } } })],
    true,
  ],
  [
    "the step with license-check: false",
    [dr({ step: { with: { "license-check": false } } })],
    true,
  ],
  ["that job with needs:", [dr({ job: { needs: "other" } })], true],
  [
    "the step only in a workflow on pull_request_target",
    [dr({ on: { pull_request_target: null } })],
    true,
  ],
  [
    "no workflow using actions/dependency-review-action",
    [new Map([...BASE].filter(([p]) => p !== DRP))],
    true,
  ],
  ["the step only in a workflow on push", [dr({ on: { push: null } })], true],
];
test("SUP-08: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-08"),
    SUP08.map(([label, , found]) => ["SUP-08", label, found]),
  );
});
// the canary rows run each row once; the direct runs add the base case and each row's other variants
for (const [label, variants, found] of SUP08.filter(
  ([, v, found]) => !found || v.length > 1,
))
  for (const [i, files] of variants.entries())
    test(`SUP-08 direct: ${label}${variants.length > 1 ? ` [variant ${i + 1}]` : ""} is ${found ? "a finding" : "not a finding"}`, () => {
      assert.deepEqual(analyse(files).unreadable, []);
      const hit = findings(files, "SUP-08");
      assert.equal(hit.length > 0, found, JSON.stringify(hit));
    });
test("SUP-08: pull_request in the on of a workflow, in any form and with any filter or types, counts as every pull request (a filter is held by review)", () => {
  for (const o of [
    "pull_request",
    ["pull_request"],
    on(null),
    on({ paths: ["src/**"] }),
    on({ branches: ["main"] }),
    on({ "paths-ignore": ["docs/**"] }),
    on({ "branches-ignore": ["wip/**"] }),
    on({ types: ["opened"] }),
  ])
    assert.deepEqual(findings(dr({ on: o }), "SUP-08"), [], JSON.stringify(o));
});

test("SUP-08: the review step's inputs are read without regard to case, as the runner reads them", () => {
  for (const w of [
    { "Warn-Only": true },
    { "CONFIG-FILE": "./x.yml" },
    { "License-Check": false },
    // the later key would win: only the case-clash rule finds this
    { "Warn-Only": true, "warn-only": false },
  ])
    assert.notDeepEqual(
      findings(dr({ step: { with: w } }), "SUP-08"),
      [],
      JSON.stringify(w),
    );
});

test("SUP-08: explicit safe values pass: warn-only false, the checks true, continue-on-error false", () => {
  const files = dr({
    job: { "continue-on-error": false },
    step: {
      "continue-on-error": false,
      with: {
        "warn-only": "false",
        "vulnerability-check": true,
        "license-check": "true",
      },
    },
  });
  assert.deepEqual(findings(files, "SUP-08"), []);
});
test("SUP-08: a look-alike action, an input expression, a push-only string trigger and a narrowed scope list are findings", () => {
  for (const files of [
    dr({ step: { uses: `evil/dependency-review-action@${SHA}` } }),
    dr({ step: { with: { "allow-ghsas": "${{ vars.GHSAS }}" } } }),
    dr({ on: "push" }),
    dr({ step: { with: { "fail-on-scopes": "runtime" } } }),
  ])
    assert.notDeepEqual(findings(files, "SUP-08"), []);
});
test("SUP-08: only the job id dependency-review is judged, and an INPUT_ name in an env is not read (both held by review)", () => {
  for (const files of [
    dr({ job: { name: "review" } }),
    dr({ job: { env: { "INPUT_WARN-ONLY": "true" } } }),
    dr({ step: { env: { "INPUT_WARN-ONLY": "true" } } }),
    withFile(
      DRP,
      JSON.stringify({
        ...JSON.parse(drWorkflow()),
        env: { "INPUT_WARN-ONLY": "true" },
      }),
    ),
    // another id is not judged, whatever its name and its condition
    withFile(
      `${WF}/b.yml`,
      drWorkflow({ id: "x", job: { name: "dependency-review", if: "false" } }),
    ),
    withFile(
      `${WF}/b.yml`,
      doc({ x: { ...job(), name: "Dependency-Review " } }),
    ),
  ])
    assert.deepEqual(findings(files, "SUP-08"), []);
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
  "an unpinned container of a .yaml workflow",
  withFile(
    `${WF}/extra.yaml`,
    doc({ a: { ...job({}), container: "node:22" } }),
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
    .set("docs/example.yml", "jobs:\n  a:\n    container: node:22")
    .set(`${WF}/README.md`, "container: node:22");
  const r = analyse(files);
  assert.deepEqual(r.unreadable, []);
  assert.deepEqual(r.findings, []);
  // BASE's nine files and the two extra workflow-side files
  assert.equal(r.read, 11);
});
probe(
  "SUP-01",
  "an unpinned image step of a composite action",
  withFile(
    ".github/actions/x/action.yml",
    action([{ uses: "docker://node:22" }]),
  ),
  ".github/actions/x/action.yml",
);
probe(
  "SUP-01",
  "an unpinned image step of an action.yaml",
  withFile(
    ".github/actions/y/action.yaml",
    action([{ uses: "docker://node:22" }]),
  ),
  ".github/actions/y/action.yaml",
);

// ---- SUP-03 beyond the rows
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
    contents: ["tag.yml tag", "ci.yml release", "release.yml finish"],
    actions: ["tag.yml tag", "ci.yml release"],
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
    if (!path.startsWith(WF)) continue;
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
test("SUP-01: a nested action is read: its unpinned image is a finding, and its pinned image passes", () => {
  const nested = ".github/actions/a/b/action.yml";
  const clean = new Map(BASE).set(
    nested,
    action([{ uses: `docker://node@${DIGEST}` }]),
  );
  assert.deepEqual(analyse(clean).findings, []);
  const bad = new Map(clean).set(
    nested,
    action([{ uses: "docker://node:22" }]),
  );
  assert.deepEqual(
    findings(bad).map((f) => f.file),
    [nested],
  );
});
test("SUP-03: a job without permissions of its own holds the top-level grant, also as a workflow's one job", () => {
  const where = (files: Files) =>
    findings(files, "SUP-03").map((f) => `${f.id} ${f.file}`);
  for (const top of [
    "write-all",
    { contents: "write" },
    { "id-token": "write" },
  ])
    assert.deepEqual(
      where(ciWith({ static: job() }, top)),
      [`SUP-03 ${WF}/ci.yml`],
      JSON.stringify(top),
    );
  // the job's own permissions, even {}, replace the top-level grant
  assert.deepEqual(
    where(ciWith({ static: job({}) }, { contents: "write" })),
    [],
  );
});
test("SUP-03: read-all, none and {} pass at the job level", () => {
  const files = ciWith({
    static: job("read-all"),
    gate: job({ contents: "none" }),
    other: job({}),
  });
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
  "steps that are a mapping",
  ciWith({ static: { ...job({}), steps: { uses: "docker://node:22" } } }),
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
    static: job({}, ["uses: docker://node:22" as unknown as object]),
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
test("SUP-01: a pinned image with a comment after it passes", () => {
  const files = withFile(
    `${WF}/ci.yml`,
    `on: push\npermissions: {}\njobs:\n  static:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: docker://node@${DIGEST} # node 22\n`,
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
const BAD = ciWith({ static: { ...job({}), container: "node:22" } });
const MISSES: Row<Files> = {
  id: "SUP-01",
  row: "a row that plants nothing but says it is found",
  plant: (f) => f,
  found: true,
};

test("check: a clean repository passes with every row found, and says how many files it read", () => {
  const r = check(fixture(BASE));
  assert.equal(r.code, 0, r.details.join("\n"));
  assert.match(r.summary, /^9 file\(s\) read, 6 of them workflows/);
});
test("check: a repository without the package manager's settings cannot be checked, and the file is named", () => {
  const r = check(fixture(new Map([...BASE].filter(([p]) => p !== SETTINGS))));
  assert.equal(r.code, 3);
  assert.match([r.summary, ...r.details].join("\n"), /pnpm-workspace\.yaml/);
});
test("check: a settings finding names SUP-06 and the settings file", () => {
  const r = check(fixture(withFile(SETTINGS, "allowBuilds: {}\n")));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-06 pnpm-workspace\.yaml/);
});
test("check: a repository without the Dependabot file cannot be checked, and the file is named", () => {
  const r = check(
    fixture(new Map([...BASE].filter(([p]) => p !== DEPENDABOT))),
  );
  assert.equal(r.code, 3);
  assert.match([r.summary, ...r.details].join("\n"), /dependabot\.yml/);
});
test("check: SUP-09's rows plant their own consumer project, so a repository without one passes with every row found", () => {
  const r = check(
    fixture(new Map([...BASE].filter(([p]) => !p.startsWith("consumer/")))),
  );
  assert.equal(r.code, 0, r.details.join("\n"));
});
test("check: a Dependabot finding names SUP-07 and the file; a missing /consumer entry names SUP-09", () => {
  const root = check(fixture(withDependabot([npm("/")])));
  assert.equal(root.code, 1);
  assert.match(root.details.join("\n"), /SUP-07 \.github\/dependabot\.yml/);
  const consumer = check(fixture(withDependabot([npm("/"), gha("/")])));
  assert.equal(consumer.code, 1);
  assert.match(consumer.details.join("\n"), /SUP-09 \.github\/dependabot\.yml/);
});
test("check: a tracked .npmrc is read and is a finding naming SUP-06", () => {
  const r = check(fixture(withFile(".npmrc", "ignore-scripts=false\n")));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-06 \.npmrc/);
});
test("check: a consumer settings finding names SUP-10 and its file; a missing consumer settings file cannot be checked", () => {
  const bad = check(fixture(withFile(CONSUMER_SETTINGS, "allowBuilds: {}\n")));
  assert.equal(bad.code, 1);
  assert.match(bad.details.join("\n"), /SUP-10 consumer\/pnpm-workspace\.yaml/);
  const gone = check(
    fixture(new Map([...BASE].filter(([p]) => p !== CONSUMER_SETTINGS))),
  );
  assert.equal(gone.code, 3);
  assert.match(
    [gone.summary, ...gone.details].join("\n"),
    /consumer\/pnpm-workspace\.yaml/,
  );
});
test("check: a tracked windows/patches/ file is read, so the patch entry naming it gives no finding", () => {
  const r = check(
    fixture(
      new Map([
        ...BASE,
        [
          WINDOWS_MANIFEST,
          JSON.stringify({
            packageManager: "pnpm@12.19.0",
            devDependencies: { "@guidepup/guidepup": "0.40.0" },
          }),
        ],
        [
          WINDOWS_SETTINGS,
          `${CLEAN_SETTINGS}patchedDependencies:\n  "@guidepup/guidepup@0.40.0": patches/g.patch\n`,
        ],
        ["windows/patches/g.patch", "diff --git a/x.js b/x.js\n"],
      ]),
    ),
  );
  assert.doesNotMatch(r.details.join("\n"), /patchedDependencies/);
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
test("check: a repository without the dependency review is a finding naming SUP-08", () => {
  const r = check(fixture(new Map([...BASE].filter(([p]) => p !== DRP))));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-08/);
});
test("check: a row that misses its stated result is could not check, and names the row", () => {
  const r = check(fixture(BASE), [MISSES]);
  assert.equal(r.code, 3);
  assert.match([r.summary, ...r.details].join("\n"), /plants nothing/);
});
test("check: a row that says not found and finds is could not check too, and names the row", () => {
  const r = check(fixture(BASE), [
    {
      id: "SUP-01",
      row: "a row that plants an unpinned image but says it is clean",
      plant: () => BAD,
      found: false,
    },
  ]);
  assert.equal(r.code, 3);
  assert.match(r.details.join("\n"), /SUP-01 .*plants an unpinned image/);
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
test("SUP-01, SUP-03 and SUP-06 to SUP-10: the repository's own workflows and actions pass", () => {
  const r = check(join(HERE, ".."));
  assert.equal(r.code, 0, [r.summary, ...r.details].join("\n"));
});
