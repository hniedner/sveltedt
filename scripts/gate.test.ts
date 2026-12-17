// GATE-06, GATE-09, GATE-10 and GATE-12 of spec/gate.md: what the mutation run, the gate command, CI and the
// contributor guide hold, read from the repository's own files. The rest of GATE-10 (the static job's check-repo
// command, the browser jobs and the gate job's needs) is in check-repo.test.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { here, knownSteps, repo, run } from "./check-repo.fixture.ts";

const ROOT = join(here, "..");
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const known = knownSteps();
// The steps `all` runs, in order, as a run over the fixture repository prints them
const all = [
  ...run(["all", "--root", repo()]).out.matchAll(
    /^(?:PASS|NOT APPLICABLE) ([\w-]+):/gm,
  ),
]
  .map((m) => m[1])
  .filter((s) => s !== "check-repo");
const ALL =
  "dependencies supply site size consumer test trace diff-coverage browser".split(
    " ",
  );
const { scripts } = JSON.parse(read("package.json")) as {
  scripts: Record<string, string>;
};
interface Workflow {
  on: Record<string, unknown>;
  jobs: Record<string, { steps?: { run?: string }[] }>;
}
const runs = (wf: Workflow, job: string): string[] =>
  (wf.jobs[job]?.steps ?? []).map((s) => s.run ?? "");

// @spec("GATE-06")
test("GATE-06: the mutation run mutates the whole library weekly and by hand, on no pull request, and files its survivors", async () => {
  const config = pathToFileURL(join(ROOT, "stryker.config.mjs")).href;
  const { default: stryker } = (await import(config)) as {
    default: { mutate: string[] };
  };
  assert.deepEqual(stryker.mutate, [
    "src/lib/**/*.ts",
    "src/lib/**/*.svelte",
    "!src/lib/**/*.test.ts",
  ]);
  const wf = parse(read(".github/workflows/mutation.yml")) as Workflow;
  assert.deepEqual(Object.keys(wf.on).sort(), [
    "schedule",
    "workflow_dispatch",
  ]);
  const [weekly] = wf.on.schedule as { cron: string }[];
  assert.match(weekly.cron, /^\S+ \S+ \* \* \d$/);
  const filing = runs(wf, "survivors").join("\n");
  assert.match(
    filing,
    /select\(\.status == "Survived" or \.status == "NoCoverage"\)/,
  );
  assert.match(filing, /^title="Mutation survivors"$/m);
  for (const gate of [
    scripts.gate,
    scripts.static,
    read(".github/workflows/ci.yml"),
  ])
    assert.doesNotMatch(gate, /stryker/i);
});

// @spec("GATE-09")
test("GATE-09: pnpm gate runs the release check, static and then all; static runs each tool, and all holds the steps PRD-G3 names", () => {
  // The range CI's pull-request run checks: the commits since HEAD's merge base with origin/main
  const release =
    "node scripts/release-version.ts --since $(git merge-base origin/main HEAD)";
  assert.equal(
    scripts.gate,
    `${release} && pnpm run static && node scripts/check-repo.ts all`,
  );
  for (const tool of [
    "prettier --check .",
    "eslint .",
    "pnpm run suppressions",
    "tsc -p scripts",
    "svelte-check",
    "jscpd .",
    "node --test",
  ])
    assert.ok(scripts.static.includes(tool), `static lacks ${tool}`);
  assert.match(scripts.static, / scripts\/\*\.test\.ts$/);
  assert.deepEqual(all, ALL);
  for (const engine of ["chromium", "firefox", "webkit"])
    assert.ok(known.includes(engine), `no step runs ${engine}`);
  // The gate before a push: every step of all but browser, whose Chromium run diff-coverage holds, then the package
  // and API reference checks CI's static job runs
  assert.equal(
    scripts["gate:push"],
    `${release} && pnpm run static && node scripts/check-repo.ts ${ALL.filter((s) => s !== "browser").join(" ")}` +
      ' && sh scripts/pack.sh "$(mktemp -d)" && pnpm run api && test -z "$(git status --porcelain docs/api)"',
  );
});

// @spec("GATE-10")
test("GATE-10: CI runs on every pull request and push to main; its static job scans secrets, checks headers and runs static", () => {
  const ci = parse(read(".github/workflows/ci.yml")) as Workflow;
  assert.equal(ci.on.pull_request, null); // no filter: every pull request
  assert.deepEqual(ci.on.push, { branches: ["main"] });
  const commands = runs(ci, "static");
  for (const command of [
    /^\s*gitleaks git /m,
    /^\s*gitleaks stdin /m,
    /^pnpm exec commitlint --from /m,
    /^pnpm run static$/m,
  ])
    assert.ok(
      commands.some((c) => command.test(c)),
      `the static job lacks ${command}`,
    );
});

/** The steps of `all` the guide names in no list item `**<step>:**` of their own. */
const unnamed = (guide: string): string[] =>
  all.filter(
    (s) => !new RegExp(`^[ \\t]*- \\*\\*${s}:\\*\\*`, "m").test(guide),
  );
// @spec("GATE-12")
test("GATE-12: CONTRIBUTING.md names every step of all in a list item of its own, and a step left out is named", () => {
  const guide = read("CONTRIBUTING.md");
  assert.deepEqual(unnamed(guide), []);
  assert.deepEqual(
    unnamed(guide.replace(/^([ \t]*)- \*\*trace:\*\*/m, "$1- trace:")),
    ["trace"],
  );
});
