// The fixtures the check-repo test files share.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";
import { GATE_VARS } from "./gate-step.ts";

export const here = dirname(fileURLToPath(import.meta.url));
export const CLI = join(here, "check-repo.ts");
export const LICENSE = readFileSync(join(here, "..", "LICENSE"));
export const made: string[] = [];
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "check-repo-"));
  made.push(d);
  return d;
}

export function put(root: string, path: string, text: string | Buffer): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

export interface Pkg {
  name: string;
  type?: string;
  license: string;
  packageManager?: string;
  devDependencies: Record<string, string>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}
/** The real pins, so a Dependabot bump moves the fixture with them. */
export const PINS = (
  JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8")) as Pkg
).devDependencies;
/** The range the installed Svelte declares for `esm-env` (SUP-04): read, so a Svelte bump moves it with the lockfile. */
export const SVELTE_ESM_ENV = (
  JSON.parse(
    readFileSync(join(here, "..", "node_modules/svelte/package.json"), "utf8"),
  ) as { dependencies: Record<string, string> }
).dependencies["esm-env"];
export const PACKAGE: Pkg = {
  name: "@coding_doc/sveltedt",
  type: "module", // as the repository's
  license: "MIT",
  packageManager: "pnpm@12.19.0", // SUP-06: an exact pnpm 12
  dependencies: { "esm-env": SVELTE_ESM_ENV },
  peerDependencies: { svelte: "^5.57.1" },
  devDependencies: { typescript: PINS.typescript, vitest: PINS.vitest },
};

/** A file of the repository itself, so the release workflows of the fixture follow the real ones. */
export const realFile = (path: string): string =>
  readFileSync(join(here, "..", path), "utf8");
const REAL_CI = realFile(".github/workflows/ci.yml");
/** ci.yml's `release` job, the last job of the real file: the caller of tag.yml (REL-01). */
const RELEASE_JOB = REAL_CI.slice(REAL_CI.indexOf("\n  release:\n") + 1);

const CLEAN_WORKFLOW = `name: CI
on: [push, pull_request]
permissions: {}
jobs:
  static:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
      - run: node scripts/release-version.ts --since "$GATE_BASE"
        env:
          GATE_BASE: \${{ github.event.pull_request.base.sha || github.event.before }}
  dependency-review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/dependency-review-action@bbc44d14a204704ccc493733616cd1e93a0321ec
  gate:
    runs-on: ubuntu-latest
    steps:
      - run: "true"
${RELEASE_JOB}`;

/** Dependabot's configuration as JSON, which is YAML: the root's npm and the actions, no consumer folder (SUP-09 does not apply). */
const DEPENDABOT = JSON.stringify({
  version: 2,
  updates: ["npm", "github-actions"].map((ecosystem) => ({
    "package-ecosystem": ecosystem,
    directory: "/",
    schedule: { interval: "weekly" },
    cooldown: { "default-days": 7 },
    groups: { all: { "applies-to": "version-updates", patterns: ["*"] } },
  })),
});

/** A repository whose every step passes or is not applicable; `change` plants the break before the files are staged. */
export function repo(change: (root: string) => void = () => {}): string {
  const root = tempDir();
  const files = {
    "README.md": "# Fixture\n",
    // The PRD the trace reads (G6): the id the fixture specs trace, a should, so no must is listed
    "docs/PRD.md":
      "# PRD\n\n#### PRD-A1\n\nA requirement.\n\n- **Priority:** should\n",
    LICENSE,
    NOTICE: "Fixture\nadapted from vincjo/datatables\n",
    ".gitignore": "/tmp/\n/node_modules\n/reports/\n/coverage/\n",
    "package.json": `${JSON.stringify(PACKAGE, null, 2)}\n`,
    // One clean workflow, so the supply step has a file to read, with the dependency review (SUP-08)
    ".github/workflows/ci.yml": CLEAN_WORKFLOW,
    // Dependabot: npm for the root and GitHub Actions, each with a group for version updates (SUP-07)
    ".github/dependabot.yml": DEPENDABOT,
    // The release workflows, the Windows workflow whose push run REL-13 waits for, and the Node version, as the
    // repository's (REL-01 to REL-07, REL-12 and REL-13; REL-09's step is in ci.yml)
    ".github/workflows/tag.yml": realFile(".github/workflows/tag.yml"),
    ".github/workflows/release.yml": realFile(".github/workflows/release.yml"),
    ".github/workflows/windows.yml": realFile(".github/workflows/windows.yml"),
    ".node-version": realFile(".node-version"),
    // The package manager's settings: no install script runs (SUP-06)
    "pnpm-workspace.yaml": "allowBuilds: {}\nstrictDepBuilds: true\n",
  };
  for (const [path, text] of Object.entries(files)) put(root, path, text);
  // Like a real checkout after `pnpm install` (ignored, never tracked).
  symlinkSync(join(here, "..", "node_modules"), join(root, "node_modules"));
  execFileSync("git", ["init", "-q", root], { env: GIT_ENV });
  commit(root, "chore: the fixture's first commit");
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  change(root);
  git(root, "add", "-A");
  return root;
}

/** This process's environment without git's variables: a run inside a git hook must not reach the real repo. */
export const GIT_ENV: NodeJS.ProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
);
export const git = (root: string, ...args: string[]): string =>
  execFileSync("git", ["-C", root, ...args], {
    env: GIT_ENV,
    encoding: "utf8",
  });

/** Commits everything under `root` with a synthetic identity; the fixture runs no hook. */
export function commit(root: string, message: string): void {
  git(root, "add", "-A");
  git(
    root,
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.org",
    "-c",
    "core.hooksPath=/dev/null",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    message,
  );
}

export interface RunOptions {
  canaries?: string;
  extraEnv?: Record<string, string>;
}
/** check-repo.ts with `args`, in an environment without git's and the gate's variables (unless `extraEnv` sets one). */
export function run(
  args: string[],
  { canaries = undefined, extraEnv = {} }: RunOptions = {},
): { code: number | null; out: string } {
  const env: NodeJS.ProcessEnv = { ...GIT_ENV, ...extraEnv };
  for (const k of GATE_VARS) if (!(k in extraEnv)) delete env[k];
  if (canaries) env.CANARY_DIR = canaries;
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    env,
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

/**
 * Runs `steps` (one step, `all`, or several separated by spaces) over `root`, asserts the exit `code` and that the
 * last line starts with its word and the step's name (`check-repo` for several), and returns the output.
 */
export function expect(
  steps: string,
  root: string,
  code: number,
  opts?: RunOptions,
): string {
  const names = steps.split(" ");
  const r = run([...names, "--root", root], opts);
  const word = ["PASS", "FINDING", "", "COULD NOT CHECK"][code];
  const name = names.length === 1 && steps !== "all" ? steps : "check-repo";
  assert.equal(r.code, code, r.out);
  assert.match(
    r.out.trim().split("\n").at(-1)!, // split always yields at least one line
    new RegExp(`^${word} ${name}\\b`),
    r.out,
  );
  return r.out;
}

/** The steps CI runs each in a job of its own, which `all` leaves out. */
export const CI_STEPS = ["chromium", "firefox", "webkit", "branded", "budget"];
/** Every step check-repo.ts knows, in its order, read from its usage line. */
export const knownSteps = (): string[] =>
  /one or more of (.+)$/m.exec(run(["no-such-step"]).out)![1].split(", ");

export const remove = (path: string) => (root: string) =>
  rmSync(join(root, path));

export const pkg = (change: (p: Pkg) => unknown) => (root: string) => {
  const p = structuredClone(PACKAGE);
  change(p);
  put(root, "package.json", `${JSON.stringify(p, null, 2)}\n`);
};
/** A canary folder holding `files` (name -> text) for `step`, laid out as the steps read it: <dir>/<step>/<file>. */
export function canaryDir(step: string, files: Record<string, string>): string {
  const dir = tempDir();
  for (const [name, t] of Object.entries(files)) put(dir, join(step, name), t);
  return dir;
}
/** A tracked Svelte component under src/, which the fixture's tsconfig.json includes. */
export const component =
  (body: string, path = "src/Count.svelte") =>
  (root: string): void =>
    put(root, path, body);
/** A tracked Vitest config and test file; the config runs src/ tests only, like a config that forgot site/. */
export const vitestTest =
  (body: string, path = "src/a.test.ts") =>
  (root: string): void => {
    put(
      root,
      "vitest.config.ts",
      'export default { test: { include: ["src/**/*.test.ts"] } };\n',
    );
    put(root, path, `import { expect, test } from "vitest";\n${body}`);
  };
export const PASSING_VITEST =
  'test("adds", () => {\n  expect(1 + 1).toBe(2);\n});\n';
/**
 * A tracked `vitest.async.config.ts`, a plain Vitest config (the gate cares about the file name and its runs, not
 * Svelte), that runs `include`, and the test files `files` (path -> body after the vitest import).
 */
export const asyncVitest =
  (files: Record<string, string>, include = ["test/async/**/*.test.ts"]) =>
  (root: string): void => {
    put(
      root,
      "vitest.async.config.ts",
      `export default { test: { include: ${JSON.stringify(include)} } };\n`,
    );
    for (const [path, body] of Object.entries(files))
      put(root, path, `import { expect, test } from "vitest";\n${body}`);
  };
/** Both configs of a repo: the passing default run and the async config with `files`. */
export const withAsync =
  (files: Record<string, string>, include?: string[]) =>
  (root: string): void => {
    vitestTest(PASSING_VITEST)(root);
    asyncVitest(files, include)(root);
  };
/** A `vitest` that appends each run's arguments (one line) to `calls`, then runs the real one: `VITEST_BIN`. */
export function recordingVitest(): { bin: string; calls: string } {
  const calls = join(tempDir(), "calls");
  const bin = join(tempDir(), "vitest");
  const real = join(here, "..", "node_modules", ".bin", "vitest");
  writeFileSync(
    bin,
    `#!/bin/sh\necho "$*" >> "${calls}"\nexec "${real}" "$@"\n`,
  );
  chmodSync(bin, 0o755);
  return { bin, calls };
}
