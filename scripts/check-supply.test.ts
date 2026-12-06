// Tests for check-supply.ts (SUP-01 to SUP-03 and SUP-05 to SUP-10). analyse() is a pure function of a map of paths to text, so the forms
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
import { analyse, check, ROWS, xmlbuilderLock } from "./check-supply.ts";
import type { Files } from "./check-supply.ts";
import { HERE } from "./gate-step.ts";
import type { Row } from "./gate-step.ts";

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const DIGEST =
  "sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579";
const PINNED = `actions/checkout@${SHA}`;
const WF = ".github/workflows";
const SETUP = `pnpm/action-setup@${SHA}`;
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
  // the consumer project: its own manifest (SUP-10: an exact pnpm 12, no script) and its own settings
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
  // the package manifest, read for its script names (`pnpm gate`) and packageManager (SUP-06: a pnpm 12)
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
  ]);
});
// ---- SUP-05: the spec rows and results, typed from spec/release.md; a command row is planted twice, the second time
// inside a multi-line run, a row that plants a manifest, an action or another step once
const SUP05: [label: string, found: boolean][] = [
  ["pnpm install --frozen-lockfile", false],
  ["pnpm install", true],
  ["pnpm install --no-frozen-lockfile", true],
  ["pnpm install --lockfile-only", true],
  ["pnpm install --frozen-lockfile=false", true],
  ["pnpm install --frozen-lockfile $FLAGS", true],
  ["pnpm -C site install", true],
  ["pnpm/action-setup with run_install: true", true],
  ["pnpm i", true],
  ["pnpm add left-pad", true],
  [
    "pnpm add left-pad@1.3.0 (a dependency install, even at an exact version)",
    true,
  ],
  ["pnpm/action-setup with version: 10", true],
  [
    "pnpm/action-setup with no version (it reads the exact packageManager of package.json)",
    false,
  ],
  [
    "curl -fsSL -o x.tgz <url> then sha256sum -c (a checksum-pinned download)",
    false,
  ],
  ["npm install", true],
  ["npm ci", true],
  ["yarn install", true],
  [
    "npm install --global npm@11.6.2 (a tool at a pinned version, not a dependency)",
    false,
  ],
  ["npm install --global npm@latest", true],
  ["npm install --global npm@^11", true],
  ["pnpm dlx publint@0.3.12", false],
  ["npx publint@0.3.12", false],
  ["npx -p publint@0.3.12 publint", false],
  ["pnpm dlx publint", true],
  ["npx publint", true],
  ["npx -p publint publint@0.3.12", true],
  ["npm exec publint", true],
  ["corepack prepare pnpm@11.6.2 --activate", false],
  ["corepack prepare pnpm@latest --activate", true],
  ["echo ready && sudo npm ci", true],
  ["pnpm update", true],
  ["pnpm $CMD", true],
  ["pnpm install --frozen-lockfile --config.lockfile=false", true],
  ["pnpm install --frozen-lockfile left-pad", true],
  ["pnpm install --frozen-lockfile --dangerously-allow-all-builds", true],
  ["pnpm install --frozen-lockfile --allow-build=esbuild", true],
  ["pnpm install --frozen-lockfile --offline", false],
  ["npm --prefix test install", true],
  ["pnpm --dir test install", true],
  ["pnpm --filter app gate", true],
  ["pnpm --filter-prod app gate", true],
  ["pnpm test --filter=app", true],
  ["pnpm install --frozen-lockfile -Csub", true],
  ["npm run build --workspaces", true],
  ["npm test -ws", true],
  ["npm audit fix", true],
  ["npx pnpm@11.6.2 add left-pad", true],
  ["corepack enable pnpm", false],
  ["go install example.com/tool@latest", true],
  ["yarnpkg add left-pad", true],
  ["pnpm install # --frozen-lockfile", true],
  ["echo setup # note \\ then pnpm add left-pad on the next line", true],
  ['echo "a then # " && pnpm add left-pad on the next line', true],
  ["echo \\ #; pnpm add left-pad", true],
  ["npm_config_lockfile=false pnpm install --frozen-lockfile", true],
  ['a step with env: {npm_config_lockfile: "false"}', true],
  ['a job container with env: {npm_config_lockfile: "false"}', true],
  ["a job container with options: -e npm_config_lockfile=false", true],
  ["export npm_config_lockfile", true],
  ["export pnpm\\_config_dangerously_allow_all_builds=true", true],
  ["a step with env: {XDG_CONFIG_HOME: ci}", true],
  ['echo "lockfile: false" >> pnpm-workspace.yaml', true],
  ['echo "$SETTING" >> "$GITHUB_ENV"', true],
  ["pnpm ${{ inputs.cmd }}", true],
  ["pnpm update where the package manifest has a script update", true],
  ["a package manifest script lint: npx publint", true],
  ["a step with shell: python {0}", true],
  [
    "a step with working-directory: windows running pnpm install --frozen-lockfile",
    false,
  ],
  ["a step with working-directory: tools", true],
  ["a job with defaults.run.working-directory: tools", true],
  ["a workflow with defaults.run.working-directory: tools", true],
  ["Pnpm/Action-Setup with run_install: true", true],
  ["pnpm/action-setup with RUN_INSTALL: true", true],
  ["pnpm/action-setup with no version and packageManager pnpm@11", true],
  ["pnpm i in a composite action", true],
  ["npm publish", false],
  ["pnpm gate", false],
  ["pnpm run build", false],
  ["pnpm exec playwright test", false],
  ["corepack enable", false],
  [
    'test "$(pnpm licenses list --json | jq \'has("Unknown")\')" = false',
    false,
  ],
];
const once =
  /action-setup|manifest|shell:|composite|env:|options:|working-directory/i;
test("SUP-05: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-05"),
    SUP05.flatMap(([label, found]) =>
      once.test(label)
        ? [["SUP-05", label, found]]
        : [
            ["SUP-05", label, found],
            ["SUP-05", `${label} (in a multi-line run)`, found],
          ],
    ),
  );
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
  ["a script gate in site/package.json, a package of the workspace", true],
  [
    "a script gate in a tracked tools/package.json, which cd tools && pnpm gate would run",
    true,
  ],
  ["the same tools/package.json starting with a byte-order mark", true],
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
  ["a script build in windows/package.json", true],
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
test("SUP-10: the consumer's manifest names an exact pnpm 12 and holds no script, not even one that is no install hook", () => {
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
    [`SUP-10 ${CONSUMER_MANIFEST}`],
  );
});
test("SUP-10: a package of the consumer's own workspace is read for scripts, relative to the consumer's folder", () => {
  const files = (o: object) =>
    withFile(CONSUMER_SETTINGS, `${CLEAN_SETTINGS}packages: [app]\n`).set(
      "consumer/app/package.json",
      manifest(o),
    );
  for (const o of [{}, { scripts: {} }])
    assert.deepEqual(where(files(o), "SUP-10"), [], JSON.stringify(o));
  for (const scripts of [{ build: "x" }, { postinstall: "x" }])
    assert.deepEqual(
      where(files({ scripts }), "SUP-10"),
      ["SUP-10 consumer/app/package.json"],
      JSON.stringify(scripts),
    );
});

// ---- SUP-07 and SUP-09: the spec rows' labels and results (the first cell, backticks removed), then the rules the rows leave out
const SUP07: [label: string, found: boolean][] = [
  [
    "npm for directory / and github-actions, each with a cooldown of at least 1 day and a groups entry for version updates",
    false,
  ],
  ['the npm entry with directories: ["/"]', false],
  [
    "a groups entry with no applies-to (it then applies to version updates)",
    false,
  ],
  ["the npm entry missing", true],
  ["the npm entry for another directory only", true],
  ["the github-actions entry without cooldown", true],
  ["the npm entry without a group for version updates", true],
  ["the github-actions entry without a group for version updates", true],
  ["a group with applies-to: security-updates only", true],
  ["a cooldown of default-days: 0", true],
  ["an npm cooldown of semver-patch-days: 3 and no other field", false],
  ["an npm cooldown of default-days: 0 and semver-patch-days: 3", true],
  ["the github-actions cooldown with semver-major-days: 30", true],
  ["the npm entry with open-pull-requests-limit: 0", true],
  ["the npm entry with target-branch: next", true],
  ['the npm entry with an ignore entry dependency-name: "*"', true],
  ['the npm entry with directories: ["/*"] only', true],
  ["the npm entry with an ignore entry dependency-name: vite", true],
  ['an npm cooldown of default-days: 7 and exclude: ["*"]', true],
  ["a further npm entry for /site without cooldown", true],
];
test("SUP-07: the row table holds the statement's rows and results", () => {
  assert.deepEqual(
    table("SUP-07"),
    SUP07.map(([label, found]) => ["SUP-07", label, found]),
  );
});
const SUP09: [label: string, found: boolean][] = [
  [
    "an npm entry for directory /consumer with a cooldown of at least 1 day and a groups entry for version updates",
    false,
  ],
  [
    'the npm entry with directories: ["/", "/consumer"], cooldown and group as above',
    false,
  ],
  ["no npm entry covering /consumer", true],
  ["the /consumer entry without cooldown", true],
  ["the /consumer entry without a group for version updates", true],
  ["the /consumer entry with an ignore entry dependency-name: svelte", false],
  ["an npm entry for directory /windows, cooldown and group as above", false],
  ["no npm entry covering /windows", true],
  ["the /windows entry with an ignore entry dependency-name: svelte", true],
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
test("SUP-07: the file holds only version and updates; any other top-level key is a finding", () => {
  assert.deepEqual(
    where(
      withFile(DEPENDABOT, dependabot(undefined, { registries: {} })),
      "SUP-07",
    ),
    [`SUP-07 ${DEPENDABOT}`],
  );
});
test("SUP-07: every covering entry is judged, whichever way its folder is written, and a clean one beside it does not excuse it", () => {
  const bare = npm("/", { cooldown: undefined });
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
      withDependabot([...clean, npm("/consumer/", { cooldown: undefined })]),
      "SUP-09",
    ),
    [`SUP-09 ${DEPENDABOT}`],
  );
});
test("SUP-07: a cooldown day field must be a whole number of at least 1, and every field present is judged", () => {
  const root = (cooldown: unknown) =>
    withDependabot([npm("/", { cooldown }), gha("/"), npm("/consumer")]);
  for (const ok of [
    { "default-days": 1 },
    { "semver-major-days": 5, "semver-minor-days": 3, "semver-patch-days": 1 },
  ])
    assert.deepEqual(findings(root(ok), "SUP-07"), [], JSON.stringify(ok));
  for (const bad of [
    { "default-days": 0 },
    { "default-days": -1 },
    { "default-days": 1.5 },
    { "default-days": "7" },
    { "default-days": null },
    { "default-days": 7, "semver-major-days": 0 },
    {},
    [],
    "7",
  ])
    assert.equal(findings(root(bad), "SUP-07").length, 1, JSON.stringify(bad));
});
test("SUP-07: GitHub Actions reads default-days only; a cooldown without it, or with another field beside it, is a finding", () => {
  const actions = (cooldown: object) =>
    withDependabot([npm("/"), gha("/", { cooldown }), npm("/consumer")]);
  assert.deepEqual(findings(actions({ "default-days": 3 }), "SUP-07"), []);
  for (const bad of [
    { "semver-minor-days": 3 },
    { "default-days": 3, "semver-patch-days": 3 },
  ])
    // at least one: a cooldown without default-days may be reported for both of its faults
    assert.ok(
      findings(actions(bad), "SUP-07").length >= 1,
      JSON.stringify(bad),
    );
});
test("SUP-07: the only ignore is svelte in the npm entry for /consumer alone; open-pull-requests-limit is at least 1", () => {
  const ignore = (name: string) => ({ ignore: [{ "dependency-name": name }] });
  const consumerWith = (o: object) =>
    withDependabot([npm("/"), gha("/"), npm("/consumer", o)]);
  assert.deepEqual(analyse(consumerWith(ignore("svelte"))).findings, []);
  const npmWith = (o: object) =>
    withDependabot([npm("/", o), gha("/"), npm("/consumer")]);
  assert.deepEqual(
    findings(npmWith({ "open-pull-requests-limit": 1 }), "SUP-07"),
    [],
  );
  for (const bad of [
    ignore("svelte"),
    ignore(""),
    { "open-pull-requests-limit": -1 },
    { "open-pull-requests-limit": "5" },
  ])
    assert.equal(
      findings(npmWith(bad), "SUP-07").length,
      1,
      JSON.stringify(bad),
    );
  for (const bad of [
    ignore("vite"),
    { ignore: [{ "dependency-name": "svelte", versions: ["6.x"] }] },
    { ignore: [{ "update-types": ["version-update:semver-major"] }] },
    { ignore: "svelte" },
  ])
    assert.deepEqual(
      where(consumerWith(bad), "SUP-09"),
      [`SUP-09 ${DEPENDABOT}`],
      JSON.stringify(bad),
    );
  // the folder must be /consumer alone: an entry also covering / may not ignore svelte
  assert.equal(
    findings(
      withDependabot([
        npm("/", {
          directory: undefined,
          directories: ["/", "/consumer"],
          ...ignore("svelte"),
        }),
        gha("/"),
      ]),
    ).length,
    2,
  );
});
test("SUP-07: every key outside the allow-list is a finding, and each allowed key passes", () => {
  for (const key of [
    "allow",
    "versioning-strategy",
    "registries",
    "labels",
    "rebase-strategy",
    "insecure-external-code-execution",
  ])
    assert.deepEqual(
      where(
        withDependabot([npm("/", { [key]: "x" }), gha("/"), npm("/consumer")]),
        "SUP-07",
      ),
      [`SUP-07 ${DEPENDABOT}`],
      key,
    );
  const all = npm("/consumer", {
    "commit-message": { prefix: "build" },
    ignore: [{ "dependency-name": "svelte" }],
    "open-pull-requests-limit": 5,
  });
  assert.deepEqual(
    analyse(withDependabot([npm("/"), gha("/"), all])).findings,
    [],
  );
});
test("SUP-07: every entry is judged, not only those covering a required folder; one covering two folders is judged under both ids", () => {
  const clean = [npm("/"), gha("/"), npm("/consumer")];
  for (const extra of [
    npm("/site", { cooldown: undefined }),
    gha("/site", { "target-branch": "x" }),
    entry("docker", "/"),
    entry("NPM", "/consumer"),
    { directory: "/" },
  ])
    assert.deepEqual(
      where(withDependabot([...clean, extra]), "SUP-07"),
      [`SUP-07 ${DEPENDABOT}`],
      JSON.stringify(extra),
    );
  assert.deepEqual(
    where(withDependabot([...clean, npm("/site")]), "SUP-07"),
    [],
  );
  const both = npm("/", {
    directory: undefined,
    directories: ["/", "/consumer"],
    cooldown: undefined,
  });
  assert.deepEqual(
    findings(withDependabot([both, gha("/")])).map((f) => f.id),
    ["SUP-07", "SUP-09"],
  );
});
test("SUP-07: an entry needs one directory or a non-empty list of directories, not both", () => {
  const clean = [npm("/"), gha("/"), npm("/consumer")];
  const site = (bend: object) =>
    where(withDependabot([...clean, npm("/site", bend)]), "SUP-07");
  assert.deepEqual(site({}), []);
  for (const bend of [
    { directory: ["/site"] },
    { directory: 5 },
    { directory: "" },
    { directory: undefined, directories: "/site" },
    { directory: undefined, directories: [] },
    { directory: undefined, directories: [1, "/site"] },
    { directories: ["/site"] },
  ])
    assert.deepEqual(
      site(bend),
      [`SUP-07 ${DEPENDABOT}`],
      JSON.stringify(bend),
    );
});
test("SUP-07: a tracked .github/dependabot.yaml beside the .yml is a finding on it", () => {
  assert.deepEqual(
    where(withFile(".github/dependabot.yaml", dependabot()), "SUP-07"),
    ["SUP-07 .github/dependabot.yaml"],
  );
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
        npm("/consumer", { cooldown: { "default-days": 0 } }),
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
test("SUP-09 applies to /windows when windows/package.json or windows/pnpm-workspace.yaml is tracked, each folder on its own", () => {
  assert.deepEqual(findings(BASE, "SUP-09"), []);
  for (const file of [WINDOWS_MANIFEST, WINDOWS_SETTINGS]) {
    const tracked = withFile(
      file,
      file === WINDOWS_MANIFEST
        ? JSON.stringify({ packageManager: "pnpm@12.19.0" })
        : CLEAN_SETTINGS,
    );
    assert.deepEqual(
      findings(tracked, "SUP-09").map((f) => f.message),
      ["no npm entry covers /windows"],
      file,
    );
    // a /windows entry does not stand in for /consumer
    tracked.set(DEPENDABOT, dependabot([npm("/"), gha("/"), npm("/windows")]));
    assert.deepEqual(
      findings(tracked, "SUP-09").map((f) => f.message),
      ["no npm entry covers /consumer"],
      file,
    );
  }
});
test("SUP-09: the /windows entry is judged as the /consumer entry: no cooldown day or no group is a finding", () => {
  const windows = withFile(
    WINDOWS_MANIFEST,
    JSON.stringify({ packageManager: "pnpm@12.19.0" }),
  );
  const own = [npm("/"), gha("/"), npm("/consumer")];
  for (const bend of [
    { cooldown: { "default-days": 0 } },
    { groups: undefined },
  ]) {
    windows.set(DEPENDABOT, dependabot([...own, npm("/windows", bend)]));
    assert.deepEqual(
      findings(windows, "SUP-09").map((f) => f.message.split(":")[0]),
      ["npm /windows"],
      JSON.stringify(bend),
    );
  }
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
test("SUP-05: a working-directory is the root or a project folder in any common spelling, and nothing else", () => {
  const at = (dir: unknown) =>
    findings(
      withFile(
        `${WF}/x.yml`,
        doc({ a: job({}, [{ run: "true", "working-directory": dir }]) }),
      ),
      "SUP-05",
    ).length;
  for (const dir of ["", ".", "./", "consumer", "./windows/", "windows/"])
    assert.equal(at(dir), 0, JSON.stringify(dir));
  for (const dir of [
    "..",
    "tools",
    "./tools/",
    "consumer/plain",
    "/windows",
    "windows/.",
    "${{ x }}",
    1,
    null,
  ])
    assert.equal(at(dir), 1, JSON.stringify(dir));
});
const FROZEN = "pnpm install --frozen-lockfile";
test("SUP-05: a frozen install passes with each listed option, and with several", () => {
  for (const opt of [
    "--offline",
    "--prefer-offline",
    "--ignore-scripts",
    "-s",
    "--silent",
    "--offline --ignore-scripts -s",
  ])
    assert.deepEqual(findings(runCi(`${FROZEN} ${opt}`), "SUP-05"), [], opt);
  assert.deepEqual(
    findings(runCi("pnpm -s install --frozen-lockfile"), "SUP-05"),
    [],
  );
});
test("SUP-05: any option outside the list makes a frozen install a finding, before or after the subcommand", () => {
  for (const run of [
    `${FROZEN} --force`,
    `${FROZEN} --prod`,
    `${FROZEN} --registry=http://x`,
    `${FROZEN} --store-dir=x`,
    `${FROZEN} --ignore-workspace`,
    `${FROZEN} --no-frozen-lockfile`,
    "pnpm --force install --frozen-lockfile",
  ])
    assert.equal(findings(runCi(run), "SUP-05").length, 1, run);
});

const on = (pull_request: unknown) => ({ pull_request });
const ALL_TYPES = ["opened", "synchronize", "reopened"];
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
    "one workflow on pull_request, with no filter, whose job dependency-review runs a step using actions/dependency-review-action",
    [BASE],
    false,
  ],
  ["the same with the job id review", [dr({ id: "review" })], true],
  [
    "that workflow with a paths filter on its pull_request trigger",
    [dr({ on: on({ paths: ["src/**"] }) })],
    true,
  ],
  [
    "that workflow with a branches filter on its pull_request trigger",
    [dr({ on: on({ branches: ["main"] }) })],
    true,
  ],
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
    "a paths-ignore or branches-ignore filter",
    [
      dr({ on: on({ "paths-ignore": ["docs/**"] }) }),
      dr({ on: on({ "branches-ignore": ["wip/**"] }) }),
    ],
    true,
  ],
  [
    "a types: list on pull_request that omits any one of opened, synchronize, reopened (for example [opened, synchronize])",
    ALL_TYPES.map((t) =>
      dr({ on: on({ types: ALL_TYPES.filter((x) => x !== t) }) }),
    ),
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
    'that job with env: {INPUT_WARN-ONLY: "true"}',
    [
      dr({ job: { env: { "INPUT_WARN-ONLY": "true" } } }),
      dr({ step: { env: { "INPUT_WARN-ONLY": "true" } } }),
    ],
    true,
  ],
  [
    "that job with name: review, and another job with name: dependency-review",
    [
      dr({ job: { name: "review" } }).set(
        `${WF}/ci.yml`,
        doc({ static: { ...job(), name: "dependency-review" } }),
      ),
    ],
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
test("SUP-08: a pull_request types list holding all three events (and more) passes, as do the string and list triggers", () => {
  for (const o of [
    on({ types: [...ALL_TYPES, "labeled"] }),
    ["pull_request"],
    "pull_request",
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
test("SUP-08: a look-alike action, an input expression, a push-only string trigger and a workflow input env are findings", () => {
  for (const files of [
    dr({ step: { uses: `evil/dependency-review-action@${SHA}` } }),
    dr({ step: { with: { "allow-ghsas": "${{ vars.GHSAS }}" } } }),
    dr({ on: "push" }),
    dr({ job: { name: "review" } }),
    dr({ step: { with: { "fail-on-scopes": "runtime" } } }),
    // a full review under another id, or a job whose name may report as the check
    withFile(
      `${WF}/b.yml`,
      drWorkflow({ id: "x", job: { name: "dependency-review" } }),
    ),
    ...["${{ 'dependency-review' }}", "Dependency-Review "].map((name) =>
      withFile(`${WF}/b.yml`, doc({ x: { ...job(), name } })),
    ),
    withFile(
      DRP,
      JSON.stringify({
        ...JSON.parse(drWorkflow()),
        env: { "INPUT_WARN-ONLY": "true" },
      }),
    ),
  ])
    assert.notDeepEqual(findings(files, "SUP-08"), []);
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
    .set(
      "docs/example.yml",
      "uses: actions/checkout@v4\npermissions: write-all",
    )
    .set(`${WF}/README.md`, "uses: actions/checkout@v4");
  const r = analyse(files);
  assert.deepEqual(r.unreadable, []);
  assert.deepEqual(r.findings, []);
  // BASE's nine files and the two extra workflow-side files; the Dependabot file is read now, so it is no longer a decoy
  assert.equal(r.read, 11);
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

// ---- SUP-05 beyond the rows: forms the Conventions define, each judged in ci.yml and in a composite action
const runCi = (run: string): Files =>
  ciWith({ ...CI, canary: job({}, [{ uses: PINNED }, { run }]) });
const ACTION = ".github/actions/x/action.yml";
const runAction = (run: string): Files =>
  withFile(ACTION, action([{ run, shell: "bash" }]));
const SUP05_FINDS = [
  "pnpm \\\n  install",
  "pnpm install --frozen-lockfile \\\n  --no-frozen-lockfile",
  "pnpm install --frozen-lockfile \\\r\n  --no-frozen-lockfile",
  "VAR=1 pnpm i",
  'echo "$(npm ci)"',
  "./node_modules/.bin/pnpm i",
  "pnpm fetch",
  "yarn",
  "pnpm run build || pnpm install",
  "pnpm add -g left-pad",
  "pnpm add -g a@1.0.0 b",
  "pnpm add --global a@1.0.0 b@latest",
  "yarn add -g a@1.0.0",
  "npx $T@1.0.0",
  "pnpm dlx $X@1.0.0",
  "npm install -g npm@$V",
  "npx -p a@1.0.0 -p b b",
  "npx --yes publint",
  "npx -p",
  "pnpm store prune",
  "pnpm config set x y",
  "npm gate",
  "corepack use pnpm@latest",
  "pnpm install --fix-lockfile --frozen-lockfile",
  "pnpm install --frozen-lockfile=true",
  "pnpm install --frozen-lockfile --no-lockfile",
  "npx -y pnpm@10.0.0 add left-pad",
  "pnpm dlx pnpm@10.0.0 install",
  "pnpm audit --fix",
  "pnpm -C site run build",
  "pnpm --dir=site install --frozen-lockfile",
  "pnpm -r gate",
  "npm --prefix=site run x",
  "echo lockfile=false >> .npmrc && pnpm install --frozen-lockfile",
  // a # after a quote is kept, so the line is read: fail closed
  'echo "x" # pnpm',
  // ... also when the quote is on an earlier line
  "echo 'a\n# ' ; pnpm add left-pad",
  'echo "x"\n# pnpm add left-pad',
  "declare -x NPM_CONFIG_LOCKFILE",
  "cp hooks.cjs .pnpmfile.cjs && pnpm install --frozen-lockfile",
  "yq -i '.x = 1' pnpm-workspace.yml",
  "pnpm install --frozen-lockfile --ignore-workspace",
  "pnpm --filter=app gate",
  "npm run x --workspace=a",
  // each workspace option after a subcommand that fetches nothing
  "pnpm test -w",
  "pnpm test -r",
  "pnpm test --recursive",
  "pnpm test --dir=x",
  "npm test --prefix=x",
  "pnpm test --cwd=x",
  "pnpm test -rw",
  "export pnpm_config_lockfile=false",
  // a quote open over two lines before the #
  'echo "a\nb\n# " ; pnpm add left-pad',
  // a continued line joins the # to a word
  "echo a\\\n#b && pnpm add left-pad",
  "install -D x.yaml ~/.config/pnpm/config.yaml",
  "export XDG_CONFIG_HOME=$PWD/cfg",
];
const SUP05_PASSES = [
  "pnpm install \\\n  --frozen-lockfile",
  "pnpm install --frozen-lockfile; echo $HOME",
  'pnpm install --frozen-lockfile | tee "$LOG"',
  "pnpm install --frozen-lockfile & wait",
  "pnpm install --frozen-lockfile && pnpm run build",
  "npm i -g npm@1.2.3",
  "pnpm add -g a@1.0.0",
  "pnpm -g add a@1.0.0",
  "npx --package=a@1.0.0 a",
  "npx --package a@1.0.0 a",
  "npx -y publint@0.3.12",
  "pnpm dlx -p a@1.0.0 a",
  "npx -p a@1.0.0 a b",
  "pnpm run build --mode $MODE",
  'pnpm exec playwright test "$FILE"',
  "pnpm test",
  "pnpm pack",
  "pnpm why x",
  "pnpm list",
  "pnpm ls",
  "pnpm audit",
  "pnpm view x",
  "pnpm help",
  "pnpm store path",
  "pnpm config get x",
  "yarn gate",
  "corepack disable",
  "# pnpm install, a comment",
  '# pnpm install, a comment before a quote\necho "x"',
  // a quote inside a comment opens nothing
  "# it's a comment\npnpm test # then pnpm add x",
];
for (const run of SUP05_FINDS)
  for (const [where, files] of [
    ["ci.yml", runCi(run)],
    ["an action", runAction(run)],
  ] as const)
    test(`SUP-05 probe: ${JSON.stringify(run)} is a finding in ${where}`, () => {
      assert.notDeepEqual(findings(files, "SUP-05"), []);
    });
for (const run of SUP05_PASSES)
  test(`SUP-05 probe: ${JSON.stringify(run)} passes`, () => {
    assert.deepEqual(findings(runCi(run), "SUP-05"), []);
    assert.deepEqual(findings(runAction(run), "SUP-05"), []);
  });
const setupCi = (w: object): Files =>
  ciWith({ ...CI, canary: job({}, [{ uses: SETUP, with: w }]) });
test('SUP-05: pnpm/action-setup passes with run_install false or "false" and an exact version, not with a loose one', () => {
  for (const w of [
    { run_install: false },
    { run_install: "false" },
    { version: "11.6.2" },
  ])
    assert.deepEqual(findings(setupCi(w), "SUP-05"), [], JSON.stringify(w));
  for (const w of [
    { version: "11" },
    { version: "^11" },
    { Version: "11" },
    { Version: "11", version: "11.6.2" },
  ])
    assert.notDeepEqual(findings(setupCi(w), "SUP-05"), [], JSON.stringify(w));
  assert.notDeepEqual(
    findings(
      ciWith({ ...CI, canary: job({}, [{ uses: SETUP, with: "x" }]) }),
      "SUP-05",
    ),
    [],
  );
});
test("SUP-05: an env that cannot be read or names GITHUB_ENV, and container options that may set the package manager, are findings", () => {
  const img = `node@${DIGEST}`;
  for (const extra of [
    { steps: [{ run: "true", env: "${{ fromJSON(vars.E) }}" }] },
    { steps: [{ run: "true", env: { F: "${{ github.env }}" } }] },
    { steps: [{ run: "true", env: { F: "${{ github['env'] }}" } }] },
    { steps: [{ run: "true", env: { F: "${{ GITHUB.ENV }}" } }] },
    { steps: [{ run: "true", env: { pnpm_config_lockfile: "false" } }] },
    { container: { image: img, env: "${{ fromJSON(vars.E) }}" } },
    { container: { image: img, options: ["-e", "npm_config_lockfile=false"] } },
    { container: { image: img, options: "--env-file ci.env" } },
    { container: { image: img, options: "-e XDG_CONFIG_HOME=/w/cfg" } },
    { container: { image: img, options: '-e "npm_con""fig_lockfile=false"' } },
  ])
    assert.notDeepEqual(
      findings(ciWith({ ...CI, canary: { ...job(), ...extra } }), "SUP-05"),
      [],
      JSON.stringify(extra),
    );
});
test("SUP-05: a run value that is not text is a finding", () => {
  assert.notDeepEqual(
    findings(ciWith({ ...CI, canary: job({}, [{ run: 5 }]) }), "SUP-05"),
    [],
  );
});
test("SUP-05: without a package manifest, pnpm gate and pnpm/action-setup with no version are findings", () => {
  const bare = (f: Files) => {
    const m = new Map(f);
    m.delete("package.json");
    return m;
  };
  assert.notDeepEqual(findings(bare(runCi("pnpm gate")), "SUP-05"), []);
  assert.notDeepEqual(findings(bare(setupCi({})), "SUP-05"), []);
  assert.deepEqual(findings(setupCi({}), "SUP-05"), []);
  assert.notDeepEqual(
    findings(runCi("pnpm gate").set("package.json", "{"), "SUP-05"),
    [],
  );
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
test("check: an unfrozen install is a finding naming SUP-05 and the file", () => {
  const r = check(fixture(runCi("pnpm install")));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /SUP-05 \.github\/workflows\/ci\.yml/);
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
      row: "a row that plants a tag pin but says it is clean",
      plant: () => BAD,
      found: false,
    },
  ]);
  assert.equal(r.code, 3);
  assert.match(r.details.join("\n"), /SUP-01 .*plants a tag pin/);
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
test("SUP-01 to SUP-03 and SUP-05 to SUP-10: the repository's own workflows and actions pass", () => {
  const r = check(join(HERE, ".."));
  assert.equal(r.code, 0, [r.summary, ...r.details].join("\n"));
});
