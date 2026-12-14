// Tests for check-repo.ts. Each case builds a small git repository in a temporary folder, plants one break
// and asserts the exit code and the word its last line starts with; a usage case asserts exit 2.

import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import {
  CI_STEPS,
  SVELTE_ESM_ENV,
  commit,
  expect,
  git,
  here,
  knownSteps,
  pkg,
  put,
  realFile,
  remove,
  repo,
  run,
  tempDir,
  PASSING_VITEST,
  asyncVitest,
  recordingVitest,
  vitestTest,
  withAsync,
} from "./check-repo.fixture.ts";
import { PROVES } from "./trace.ts";

test("dependencies: passes on exact development versions, esm-env and the svelte peer shipped", () => {
  expect("dependencies", repo(), 0);
});
test("dependencies: svelte as the only peer passes", () => {
  expect(
    "dependencies",
    repo(pkg((p) => (p.peerDependencies = { svelte: "^5.57.1" }))),
    0,
  );
});
test("dependencies: a version range in devDependencies is a finding", () => {
  assert.match(
    expect(
      "dependencies",
      repo(pkg((p) => (p.devDependencies.prettier = "^3.9.10"))),
      1,
    ),
    /prettier/,
  );
});
test("dependencies: a runtime dependency other than esm-env is a finding (SUP-04)", () => {
  assert.match(
    expect(
      "dependencies",
      repo(
        pkg(
          (p) =>
            (p.dependencies = { "esm-env": SVELTE_ESM_ENV, clsx: "^2.0.0" }),
        ),
      ),
      1,
    ),
    /clsx/,
  );
});
test("dependencies: no dependencies is a finding (SUP-04)", () => {
  assert.match(
    expect("dependencies", repo(pkg((p) => delete p.dependencies)), 1),
    /esm-env/,
  );
});
test("dependencies: dependencies without esm-env is a finding that says esm-env is missing (SUP-04)", () => {
  assert.match(
    expect("dependencies", repo(pkg((p) => (p.dependencies = {}))), 1),
    /esm-env is missing/,
  );
});
test("dependencies: an esm-env range other than Svelte's is a finding (SUP-04)", () => {
  assert.match(
    expect(
      "dependencies",
      repo(pkg((p) => (p.dependencies = { "esm-env": "^1.3.0" }))),
      1,
    ),
    /esm-env.*\^1\.3\.0/,
  );
});
test("dependencies: an optional dependency beside esm-env is a finding (SUP-04)", () => {
  expect(
    "dependencies",
    repo(
      pkg((p) => Object.assign(p, { optionalDependencies: { x: "1.0.0" } })),
    ),
    1,
  );
});
test("dependencies: no svelte peer is a finding (SUP-04)", () => {
  assert.match(
    expect("dependencies", repo(pkg((p) => delete p.peerDependencies)), 1),
    /svelte/,
  );
});
const withSvelteManifest = (manifest: string | null) => (root: string) => {
  rmSync(join(root, "node_modules"));
  if (manifest !== null)
    put(root, "node_modules/svelte/package.json", manifest);
};
test("dependencies: Svelte's manifest declaring no esm-env is could not check (SUP-04)", () => {
  expect(
    "dependencies",
    repo(withSvelteManifest('{ "name": "svelte", "dependencies": {} }')),
    3,
  );
});
test("dependencies: no Svelte manifest is could not check (SUP-04)", () => {
  expect("dependencies", repo(withSvelteManifest(null)), 3);
});
test("dependencies: esm-env with the range a planted Svelte manifest declares passes (SUP-04)", () => {
  expect(
    "dependencies",
    repo((root) => {
      withSvelteManifest(
        '{ "name": "svelte", "dependencies": { "esm-env": "^1.9.0" } }',
      )(root);
      pkg((p) => (p.dependencies = { "esm-env": "^1.9.0" }))(root);
    }),
    0,
  );
});
test("dependencies: a peer other than svelte is a finding", () => {
  expect(
    "dependencies",
    repo(
      pkg(
        (p) => (p.peerDependencies = { svelte: "^5.57.1", react: "^19.0.0" }),
      ),
    ),
    1,
  );
});
test("dependencies: optional and bundled dependencies would ship", () => {
  const shipped = pkg((p) =>
    Object.assign(p, {
      optionalDependencies: { a: "1.0.0" },
      bundledDependencies: ["b"],
    }),
  );
  const out = expect("dependencies", repo(shipped), 1);
  assert.match(out, /optionalDependencies: a/);
  assert.match(out, /bundledDependencies: b/);
});
test("dependencies: a package.json that is not JSON cannot be checked", () => {
  expect(
    "dependencies",
    repo((root) => put(root, "package.json", "{ nope")),
    3,
  );
});

test("consumer: with no tracked consumer/package.json the step is not applicable", () => {
  const r = run(["consumer", "--root", repo()]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE consumer: no consumer\/package\.json is tracked$/m,
  );
});
test("consumer: a tracked consumer project runs check-consumer.ts, which needs no LICENSE and cannot build here", () => {
  // check-package.ts reads LICENSE first and would crash (exit 2) in this repository, so the exit 3 names the script
  const out = expect(
    "consumer",
    repo((root) => {
      put(root, "consumer/package.json", "{}\n");
      put(root, "consumer/pnpm-lock.yaml", "\n");
      remove("LICENSE")(root);
    }),
    3,
  );
  assert.match(out, /svelte-package exited/);
});
test("package: with nothing tracked under src/lib the step is not applicable", () => {
  const r = run(["package", "--root", repo()]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE package: nothing is tracked under src\/lib$/m,
  );
});
test("stylesheet: with nothing tracked under src/lib the step is not applicable", () => {
  const r = run(["stylesheet", "--root", repo()]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE stylesheet: nothing is tracked under src\/lib$/m,
  );
});
test("classes: with nothing tracked under src/lib the step is not applicable", () => {
  const r = run(["classes", "--root", repo()]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE classes: nothing is tracked under src\/lib$/m,
  );
});
test("classes: a class without the sdt prefix is a finding that names the statement", () => {
  const out = expect(
    "classes",
    repo((root) =>
      put(
        root,
        "src/lib/A.svelte",
        '<script lang="ts"></script>\n<td class="app-x"></td>\n',
      ),
    ),
    1,
  );
  assert.match(out, /THEME-08 src\/lib\/A\.svelte:2:/);
});
test("stylesheet: a stylesheet with a raw colour is a finding that names the statement", () => {
  const out = expect(
    "stylesheet",
    repo((root) => {
      put(
        root,
        "src/lib/styles.css",
        '/* @spec("TST-01") */\n.sdt-x { color: #333 }\n',
      );
      put(
        root,
        "spec/a.md",
        "# S\n\n**TST-01** A real-browser statement.\n- Reason: r.\n- Layer: real browser.\n- Traces: PRD-A1.\n",
      );
      put(
        root,
        "docs/styling.md",
        "## Tokens\n\n| Token | Paints | Fallback |\n|---|---|---|\n| `--sdt-a` | x | `Canvas` |\n",
      );
      put(
        root,
        "site/src/example-tokens.css",
        '[data-theme="light"] { --sdt-a: #fff }\n[data-theme="dark"] { --sdt-a: #000 }\n',
      );
    }),
    1,
  );
  assert.match(out, /THEME-01 src\/lib\/styles\.css: color: #333/);
});
test("all: passes when every step passes, and counts a step that was not applicable apart", () => {
  // The fixture has no site, no component, no test file, no spec, no browser test and no change after origin/main
  const out = expect("all", repo(), 0);
  assert.match(
    out,
    /^PASS check-repo: 2 step\(s\) passed, 11 not applicable: site, inline, stylesheet, classes, package, size, consumer, test, trace, diff-coverage, browser$/m,
  );
});
test("all: the supply step runs right after dependencies", () => {
  const out = expect("all", repo(), 0);
  const ran = [...out.matchAll(/^(?:PASS|NOT APPLICABLE) ([\w-]+):/gm)].map(
    (m) => m[1],
  );
  assert.deepEqual(ran.slice(0, 3), ["dependencies", "supply", "site"]);
});
test("supply: a workflow with an unpinned container image is a finding of the step (SUP-01)", () => {
  const out = expect(
    "supply",
    repo((root) =>
      put(
        root,
        ".github/workflows/ci.yml",
        "on: [push]\npermissions: {}\njobs:\n  a:\n    runs-on: ubuntu-latest\n    container: node:22\n    steps:\n      - run: true\n",
      ),
    ),
    1,
  );
  assert.match(out, /SUP-01 \.github\/workflows\/ci\.yml/);
});
test("supply: a release workflow that breaks a release statement is a finding of the step (REL-06)", () => {
  const out = expect(
    "supply",
    repo((root) =>
      put(
        root,
        ".github/workflows/release.yml",
        realFile(".github/workflows/release.yml").replace(
          "GH_TOKEN: ${{ github.token }}",
          "GH_TOKEN: ${{ secrets.NPM_TOKEN }}",
        ),
      ),
    ),
    1,
  );
  assert.match(out, /REL-06 \.github\/workflows\/release\.yml/);
});
test("supply: with no workflow tracked the step cannot check", () => {
  expect(
    "supply",
    repo((root) =>
      ["ci", "tag", "release", "windows"].forEach((w) =>
        remove(`.github/workflows/${w}.yml`)(root),
      ),
    ),
    3,
  );
});
// @spec("GATE-10")
test("all: every step of all except browser and diff-coverage is in the command of ci.yml's static job, in order", () => {
  const steps = knownSteps();
  const ci = readFileSync(join(here, "..", ".github/workflows/ci.yml"), "utf8");
  const listed = /run: node scripts\/check-repo\.ts (dependencies [^\n]*)$/m
    .exec(ci)![1]
    .split(" ");
  assert.deepEqual(
    listed,
    steps.filter((s) => !["browser", "diff-coverage", ...CI_STEPS].includes(s)),
  );
  assert.ok(steps.includes("supply"), "supply is a step of all");
  assert.ok(steps.includes("diff-coverage"), "diff-coverage is a step of all");
});
test("all: runs none of the steps CI runs in jobs of their own", () => {
  const out = expect("all", repo(), 0);
  assert.doesNotMatch(
    out,
    /^[A-Z ]+ (chromium|firefox|webkit|branded|budget):/m,
  );
});
interface CiJob {
  needs?: string[];
  strategy?: { matrix?: Record<string, string[]> };
  steps?: {
    run?: string;
    env?: Record<string, string>;
    with?: Record<string, unknown>;
  }[];
}
const ciJobs = (): Record<string, CiJob> =>
  (
    parse(
      readFileSync(join(here, "..", ".github/workflows/ci.yml"), "utf8"),
    ) as { jobs: Record<string, CiJob> }
  ).jobs;
/** A job's check-repo commands, one per value of a matrix variable its step reads as "${NAME}" through `env:`. */
const gateCommand = (job: CiJob): string[] =>
  (job.steps ?? []).flatMap((s) => {
    const run = s.run?.trim() ?? "";
    if (!/^node scripts\/check-repo\.ts .*$/m.test(run)) return [];
    const [name, value] =
      Object.entries(s.env ?? {}).find(([, v]) =>
        /^\$\{\{ matrix\.\w+ \}\}$/.test(v),
      ) ?? [];
    if (!name) return [run];
    const values = job.strategy?.matrix?.[/matrix\.(\w+)/.exec(value!)![1]];
    return (values ?? []).map((v) => run.replace(`"\${${name}}"`, v));
  });
// @spec("GATE-10")
test("ci.yml: each step CI runs on its own has a job, and the gate job needs every job that runs the runner", () => {
  const jobs = ciJobs();
  for (const command of CI_STEPS.map(
    (step) => `node scripts/check-repo.ts site ${step}`,
  )) {
    assert.ok(
      Object.values(jobs).some((j) => gateCommand(j).includes(command)),
      `no job runs ${command}`,
    );
  }
  const runners = Object.keys(jobs).filter(
    (name) => gateCommand(jobs[name]).length > 0,
  );
  assert.ok(runners.length >= 4, `runner jobs: ${runners.join(", ")}`);
  assert.deepEqual([...(jobs.gate.needs ?? [])].sort(), runners.sort());
});
// @spec("GATE-10")
test("ci.yml: the coverage job runs diff-coverage on its own, and the gate job needs it", () => {
  const jobs = ciJobs();
  assert.deepEqual(gateCommand(jobs.coverage ?? {}), [
    "node scripts/check-repo.ts site diff-coverage",
  ]);
  assert.ok(
    jobs.gate.needs?.includes("coverage"),
    "gate does not need coverage",
  );
});
// @spec("GATE-10")
test("ci.yml: the browser job runs each engine on Linux, each uploading its results under a name of its own", () => {
  const { browser } = ciJobs();
  assert.deepEqual(
    gateCommand(browser),
    ["chromium", "firefox", "webkit"].map(
      (e) => `node scripts/check-repo.ts site ${e}`,
    ),
  );
  const names = (browser.steps ?? []).flatMap((s) =>
    typeof s.with?.name === "string" && s.with.path === "test-results/"
      ? [s.with.name]
      : [],
  );
  assert.deepEqual(names, [
    "browser-results-${{ matrix.engine }}-${{ github.run_attempt }}",
  ]);
});
// A re-run is a new attempt of the same workflow run: an upload kept for a person to read (results, traces, reports)
// carries the attempt in its name, so the re-run's upload neither fails on the name nor replaces the failed attempt's
// evidence (#954). No job downloads these by name; the uploads another job downloads (windows.yml's site-dist,
// release.yml's tarball, mutation.yml's shard reports) keep theirs.
test("ci.yml and windows.yml: every upload keeps each attempt's results under a name of its own", () => {
  const uploads = ["ci.yml", "windows.yml"].flatMap((file) =>
    Object.values(
      (
        parse(
          readFileSync(join(here, "..", ".github/workflows", file), "utf8"),
        ) as { jobs: Record<string, CiJob & { steps?: { uses?: string }[] }> }
      ).jobs,
    ).flatMap((job) =>
      (job.steps ?? []).filter((s) =>
        s.uses?.startsWith("actions/upload-artifact@"),
      ),
    ),
  );
  const kept = uploads.filter((s) => s.with?.name !== "site-dist");
  assert.equal(kept.length, 8, "could not check: not the eight uploads");
  for (const { with: w } of kept) {
    assert.match(String(w?.name), /-\$\{\{ github\.run_attempt \}\}$/);
    assert.equal(w?.overwrite, undefined, `${String(w?.name)} overwrites`);
  }
});
// Two statements the fixture's passing steps prove (SUP-04: dependencies, REL-01: supply), one the package step proves
// (PKG-01: the step is not applicable here, nothing being under src/lib) and one no step proves
const GATE_SPEC = ["SUP-04", "REL-01", "PKG-01", "TST-01"]
  .map((id) => `**${id}** It MUST hold.\n\n- Reason: r.\n- Layer: l.\n`)
  .join("\n");
const gateRepo = (change: (root: string) => void = () => {}) =>
  repo((root) => {
    put(root, "spec/a.md", GATE_SPEC);
    change(root);
  });
test("trace: a statement no marker names is tested by a gate step when its step passed earlier in the same run", () => {
  const out = expect("dependencies supply package trace", gateRepo(), 0);
  assert.match(out, /^PASS dependencies:/m);
  assert.match(out, /^PASS supply:/m);
  assert.match(out, /^NOT APPLICABLE package:/m);
  assert.match(out, /^ {2}not yet tested \(2\):\n {4}PKG-01\n {4}TST-01$/m);
  assert.match(
    out,
    /^PASS trace: .*; 0 of 4 statements tested by a marked test, 2 by a gate step \(dependencies, supply\)$/m,
  );
});
test("trace: run alone or before the steps, it counts no gate step and lists the statements they prove", () => {
  for (const steps of ["trace", "trace dependencies supply"]) {
    const out = expect(steps, gateRepo(), 0);
    assert.match(out, /^ {2}not yet tested \(4\):/m);
    assert.match(out, /^PASS trace: .*; 0 of 4 statements tested$/m);
  }
});
test("trace: a statement a marked test and a gate step both prove counts once, as marked", () => {
  const marked = vitestTest(`// @spec("SUP-04")\n${PASSING_VITEST}`);
  const out = expect("dependencies supply trace", gateRepo(marked), 0);
  assert.match(
    out,
    /^PASS trace: .*; 1 of 4 statements tested by a marked test, 1 by a gate step \(supply\)$/m,
  );
});
test("all: every step that proves statements runs before trace", () => {
  const out = expect("all", repo(), 0);
  const ran = [...out.matchAll(/^(?:PASS|NOT APPLICABLE) ([\w-]+):/gm)].map(
    (m) => m[1],
  );
  const late = Object.keys(PROVES).filter(
    (step) =>
      !(ran.indexOf(step) >= 0 && ran.indexOf(step) < ran.indexOf("trace")),
  );
  assert.deepEqual(late, []);
});
test("all: test, trace and diff-coverage share one vitest run", () => {
  // A wrapper around the real vitest that counts its runs
  const calls = join(tempDir(), "calls");
  const wrapper = join(tempDir(), "vitest");
  const real = join(here, "..", "node_modules", ".bin", "vitest");
  writeFileSync(
    wrapper,
    `#!/bin/sh\necho run >> "${calls}"\nexec "${real}" "$@"\n`,
  );
  chmodSync(wrapper, 0o755);
  const marked = (root: string): void => {
    vitestTest(
      '// @spec("TST-01")\ntest("adds", () => {\n  expect(1 + 1).toBe(2);\n});\n',
    )(root);
    put(
      root,
      "spec/a.md",
      "# Spec\n\n**TST-01** A sum MUST add.\n\n- Reason: a sum is useful.\n- Layer: unit.\n- Traces: PRD-A1.\n",
    );
    commit(root, "chore: the spec");
    git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    // The branch changes one module the test covers
    put(
      root,
      "src/sum.ts",
      "export const sum = (a: number): number => a + 1;\n",
    );
    put(
      root,
      "src/sum.test.ts",
      'import { expect, test } from "vitest";\nimport { sum } from "./sum.ts";\ntest("sums", () => {\n  expect(sum(1)).toBe(2);\n});\n',
    );
  };
  const out = expect("all", repo(marked), 0, {
    extraEnv: { VITEST_BIN: wrapper },
  });
  assert.match(out, /^PASS trace: .*1 marker\(s\)/m);
  assert.match(out, /^PASS diff-coverage: 1\/1 changed lines covered/m);
  assert.equal(readFileSync(calls, "utf8").trim().split("\n").length, 1);
});
test("a step whose tools leave an entry in the temp folder makes the run a litter finding, and the entry is gone (#370)", () => {
  // A vitest that leaves a file in its TMPDIR, then runs the real one: the step itself passes
  const own = tempDir();
  const wrapper = join(tempDir(), "vitest");
  const real = join(here, "..", "node_modules", ".bin", "vitest");
  writeFileSync(
    wrapper,
    `#!/bin/sh\ntouch "$TMPDIR/left-1"\nexec "${real}" "$@"\n`,
  );
  chmodSync(wrapper, 0o755);
  const r = run(["test", "--root", repo(vitestTest(PASSING_VITEST))], {
    extraEnv: { VITEST_BIN: wrapper, TMPDIR: own },
  });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^PASS test: /m);
  assert.match(r.out, /^ {2}left-1$/m);
  assert.match(
    r.out.trim().split("\n").at(-1)!,
    /^FINDING litter: 1 temp entr\(ies\) left by check-repo$/,
  );
  assert.deepEqual(readdirSync(own), []);
});
test("a step that fails and litters keeps its own code, and the entry is still named and gone (#370)", () => {
  const own = tempDir();
  const wrapper = join(tempDir(), "vitest");
  writeFileSync(wrapper, `#!/bin/sh\ntouch "$TMPDIR/left-2"\nexit 1\n`);
  chmodSync(wrapper, 0o755);
  const r = run(["test", "--root", repo(vitestTest(PASSING_VITEST))], {
    extraEnv: { VITEST_BIN: wrapper, TMPDIR: own },
  });
  assert.equal(r.code, 3, r.out); // a vitest that wrote no report cannot be checked
  assert.match(r.out, /^COULD NOT CHECK test: /m);
  assert.match(r.out, /^ {2}left-2$/m);
  assert.match(r.out, /^ {2}litter: 1 temp entr\(ies\) left by check-repo$/m);
  assert.match(r.out.trim().split("\n").at(-1)!, /^COULD NOT CHECK test: /); // the run's verdict stays last
  assert.deepEqual(readdirSync(own), []);
});
test("all: returns the failing step's finding and names the step", () => {
  const out = expect(
    "all",
    repo(pkg((p) => (p.dependencies = { other: "1.0.0" }))),
    1,
  );
  assert.match(out, /^FINDING dependencies\b/m);
  assert.match(out, /stopped at dependencies/);
});
test("several steps stop at the first that does not pass, and the later ones do not run", () => {
  const bad = pkg((p) => (p.dependencies = { other: "1.0.0" }));
  const out = expect("stylesheet dependencies site", repo(bad), 1);
  assert.match(out, /^NOT APPLICABLE stylesheet:/m);
  assert.match(out, /stopped at dependencies/);
  assert.doesNotMatch(out, / site:/);
});
test("all: a step that could not check stops the run as could not check", () => {
  const out = expect("all", repo(withSvelteManifest(null)), 3);
  assert.match(out, /stopped at dependencies/);
});
test("a folder that is not a git repository, or tracks nothing, cannot be checked", () => {
  const empty = tempDir();
  git(empty, "init", "-q");
  for (const root of [tempDir(), empty]) {
    const r = run(["dependencies", "--root", root]);
    assert.equal(r.code, 3, r.out);
    assert.match(
      r.out,
      /^COULD NOT CHECK dependencies: .*git ls-files failed or lists nothing$/m,
    );
  }
});
test("a tracked file deleted without git rm is left out, not read", () => {
  const root = repo(
    vitestTest('test("adds", () => {\n  expect(1 + 1).toBe(2);\n});\n'),
  );
  commit(root, "test: a test");
  rmSync(join(root, "src", "a.test.ts")); // still listed by git ls-files
  const r = run(["test", "--root", root]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE test: no test file and no code under src\/ or site\/$/m,
  );
});
test("several steps run in the order given", () => {
  const out = expect("stylesheet dependencies", repo(), 0);
  assert.ok(out.indexOf(" stylesheet:") < out.indexOf(" dependencies:"), out);
});
test("a --root without a folder is a usage error", () => {
  const r = run(["dependencies", "--root"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /--root needs a folder/);
});
test("an unknown step is a usage error that names it", () => {
  const r = run(["dependencies", "nothing", "--root", repo()]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^USAGE nothing: use all, or one or more of /m);
  assert.equal(run([]).code, 2);
});
test("dependencies: bundleDependencies, npm's own spelling, would ship", () => {
  const bundled = pkg((p) => Object.assign(p, { bundleDependencies: ["c"] }));
  assert.match(
    expect("dependencies", repo(bundled), 1),
    /bundleDependencies: c/,
  );
  const all = pkg((p) => Object.assign(p, { bundleDependencies: true }));
  assert.match(expect("dependencies", repo(all), 1), /bundleDependencies: all/);
});

const ADDS = 'test("adds", () => {\n  expect(1 + 1).toBe(2);\n});\n';
const FAILS = 'test("fails", () => {\n  expect(1 + 1).toBe(3);\n});\n';
const ASYNC_X = "test/async/x.test.ts";
// The flags by their text: only --expect.requireAssertions has a row of its own below
test("test: the async run gets the default run's forced flags", () => {
  const { bin, calls } = recordingVitest();
  expect("test", repo(withAsync({ [ASYNC_X]: ADDS })), 0, {
    extraEnv: { VITEST_BIN: bin },
  });
  const runs = readFileSync(calls, "utf8").trim().split("\n");
  assert.equal(runs.length, 2, runs.join("\n"));
  const second = runs.find((r) => r.includes("vitest.async.config.ts"))!;
  assert.ok(second, runs.join("\n"));
  for (const flag of [
    "--dangerouslyIgnoreUnhandledErrors=false",
    "--expect.requireAssertions",
    "--typecheck.enabled=false",
    "--update=none",
    "--includeTaskLocation",
  ])
    assert.ok(second.includes(flag), `${flag} missing: ${second}`);
});
test("test: a failing async test is a finding though the default run passes", () => {
  const out = expect("test", repo(withAsync({ [ASYNC_X]: FAILS })), 1);
  assert.match(out, /1 test\(s\) failed/);
  assert.match(out, /x\.test\.ts/);
});
test("test: a test without an assertion fails the async run", () => {
  const out = expect(
    "test",
    repo(withAsync({ [ASYNC_X]: 'test("idle", () => {});\n' })),
    1,
  );
  assert.match(out, /idle/);
});
test("test: a tracked test/async file that no run runs is could not check, and only it is named", () => {
  const out = expect(
    "test",
    repo(
      withAsync(
        { "test/async/a.test.ts": ADDS, "test/async/b.test.ts": ADDS },
        ["test/async/a.test.ts"],
      ),
    ),
    3,
  );
  assert.match(out, /tracked test files did not run/);
  assert.match(out, /test\/async\/b\.test\.ts/);
  assert.doesNotMatch(out, /test\/async\/a\.test\.ts/);
});
// The refused words are one list for both configs (check-repo-site.test.ts holds the default one's rows); one word shows
// that the async config is read and named
test("test: a vitest.async.config.ts naming coverage cannot be checked, and the step names that config", () => {
  const named = (root: string): void => {
    withAsync({ [ASYNC_X]: ADDS })(root);
    put(
      root,
      "vitest.async.config.ts",
      `// coverage\nexport default { test: { include: ["test/async/**/*.test.ts"] } };\n`,
    );
  };
  const out = expect("test", repo(named), 3);
  assert.match(out, /vitest\.async\.config\.ts sets coverage options/);
});
test("test: the async run reports in reports/test-async, and the default run's lcov report stays", () => {
  const root = repo((r) => {
    withAsync({ [ASYNC_X]: ADDS })(r);
    put(r, "src/sum.ts", "export const sum = (a: number): number => a + 1;\n");
    put(
      r,
      "src/a.test.ts",
      'import { expect, test } from "vitest";\nimport { sum } from "./sum.ts";\ntest("sums", () => {\n  expect(sum(1)).toBe(2);\n});\n',
    );
  });
  expect("test", root, 0);
  assert.ok(existsSync(join(root, "reports/test-async/vitest.json")));
  assert.match(
    readFileSync(join(root, "reports/test/coverage/lcov.info"), "utf8"),
    // The default run's hits: an async run that wrote coverage there too would list sum.ts with none
    /SF:src\/sum\.ts\nFN[^]*?DA:1,1\n/,
  );
});
test("test: an unhandled rejection in the async run alone is a finding that names its config", () => {
  const late =
    'test("p", () => {\n  void Promise.reject(new Error("late failure"));\n  expect(1).toBe(1);\n});\n';
  const out = expect("test", repo(withAsync({ [ASYNC_X]: late })), 1);
  assert.match(
    out,
    /vitest exited 1 though no test failed \(vitest\.async\.config\.ts\)/,
  );
});
test("test: an async run that writes no report cannot be checked, and an earlier report is not read", () => {
  // A vitest that runs the default config and leaves the async one without a report
  const bin = join(tempDir(), "vitest");
  const real = join(here, "..", "node_modules", ".bin", "vitest");
  writeFileSync(
    bin,
    `#!/bin/sh\ncase "$*" in *vitest.async.config.ts*) exit 1;; esac\nexec "${real}" "$@"\n`,
  );
  chmodSync(bin, 0o755);
  const root = repo(withAsync({ [ASYNC_X]: ADDS }));
  put(
    root,
    "reports/test-async/vitest.json",
    JSON.stringify({
      numTotalTests: 1,
      numFailedTests: 0,
      numPendingTests: 0,
      numTodoTests: 0,
      testResults: [],
    }),
  );
  const out = expect("test", root, 3, { extraEnv: { VITEST_BIN: bin } });
  assert.match(out, /vitest wrote no report \(vitest\.async\.config\.ts\)/);
});
test("test: a test skipped in the async run is a finding that names it", () => {
  const partly = `${ADDS}test.skip("the async check", () => {\n  expect(1).toBe(2);\n});\n`;
  const out = expect("test", repo(withAsync({ [ASYNC_X]: partly })), 1);
  assert.match(out, /1 test\(s\) skipped/);
  assert.match(out, /^ {4}the async check$/m);
});
test("test: a vitest.async.config.ts that is not tracked does not run, and a tracked test/async file then did not run", () => {
  const untracked = (root: string): void => {
    withAsync({ [ASYNC_X]: ADDS })(root);
    put(root, ".git/info/exclude", "vitest.async.config.ts\n");
  };
  const { bin, calls } = recordingVitest();
  const out = expect("test", repo(untracked), 3, {
    extraEnv: { VITEST_BIN: bin },
  });
  assert.match(out, /tracked test files did not run/);
  assert.equal(readFileSync(calls, "utf8").trim().split("\n").length, 1);
});
test("all: with vitest.async.config.ts, test, trace and diff-coverage make two vitest runs in all, one per config", () => {
  const { bin, calls } = recordingVitest();
  const both = (root: string): void => {
    vitestTest(PASSING_VITEST)(root);
    asyncVitest({ [ASYNC_X]: ADDS })(root);
    commit(root, "chore: the tests");
    git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  };
  expect("all", repo(both), 0, { extraEnv: { VITEST_BIN: bin } });
  const runs = readFileSync(calls, "utf8").trim().split("\n");
  assert.equal(runs.length, 2, runs.join("\n"));
  assert.equal(
    runs.filter((r) => r.includes("vitest.async.config.ts")).length,
    1,
  );
});
