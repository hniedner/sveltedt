import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CANNOT, FINDING, PASS, USAGE } from "./pinned.ts";

export const NA = 4; // nothing of the step's kind here: exits 0, never prints PASS

export interface Result {
  code: number;
  summary: string;
  details: string[];
}
export const result = (
  code: number,
  summary: string,
  details: string[] = [],
): Result => ({
  code,
  summary,
  details,
});
export const isResult = (x: object): x is Result => "code" in x;

/** The files git tracks under `root`, by their path in it, or the result that stops a step that reads them. */
export function trackedFiles(root: string): string[] | Result {
  const ls = spawnSync("git", ["-C", root, "ls-files", "-z"], {
    encoding: "utf8",
  });
  return ls.status === 0
    ? ls.stdout.split("\0").filter(Boolean)
    : result(CANNOT, `${root}: git ls-files failed`);
}

export const errorCode = (
  e: NodeJS.ErrnoException | undefined,
): string | undefined => e?.code;

/**
 * The variables that change a step's context (`inCI()`, `canaries()`, the range, the browser step's specs:
 * SDT_SITE_ONLY in playwright.config.ts, and the documentation pages' root: SDT_SITE_DOCS in site/gallery/docs.ts, which the release preview sets). `childEnv()` strips
 * them, so a child started with `env: childEnv()` never sees them; a spawn that passes no `env` inherits them.
 * SDT_PW_WORKERS is deliberately not among them: the browser steps' Playwright must see CI's worker count (#861).
 */
export const GATE_VARS: readonly string[] = [
  "CANARY_DIR",
  "GATE_BASE",
  "GITHUB_ACTIONS",
  "SDT_SITE_DOCS",
  "SDT_SITE_ONLY",
];

/**
 * This process's environment without git's variables (a child started inside a git hook must not reach the repo)
 * and without GATE_VARS (a child's verdict must not depend on the gate's own context).
 */
export function childEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
  );
  for (const k of GATE_VARS) delete env[k];
  delete env.NODE_TEST_CONTEXT; // set when this runs inside a test run; it would change the child's reporter
  return env;
}

export const HERE = dirname(fileURLToPath(import.meta.url));
// Test seams held here, unset in normal use: CANARY_DIR (planted folders) and VITEST_BIN (a fake vitest). An empty
// value counts as unset in each. The other seams (PNPM_BIN via binaryOf in pinned.ts, VITE_BIN, PLAYWRIGHT_BIN) are
// read where they are used.
export const canaries = (step: string): string =>
  join(process.env.CANARY_DIR || join(HERE, "canaries"), step);

export const vitestBin = (): string =>
  process.env.VITEST_BIN || join(HERE, "..", "node_modules", ".bin", "vitest");
export const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, "g");
/** Up to 8 lines a child printed, error lines first, without stack frames or code frames: the reason to show. */
export function tail(text: string): string[] {
  const lines = text
    // Colour codes are cut, not turned off: the config loader prints them even when NO_COLOR is set (measured)
    .replace(COLOUR, "")
    .split("\n")
    .filter(
      (l) =>
        l.trim() &&
        !/^\s+(?:at |❯ |\d+\||\|)/.test(l) &&
        !l.includes("JSON report written"),
    );
  // An error's line first, and Vitest's coverage threshold line (GATE-02), which it prints as "ERROR: Coverage for ..."
  const first = lines.filter((l) =>
    /\w*(?:Error|Exception)\b.*:|originated in|does not meet .*threshold/.test(
      l,
    ),
  );
  return [...first, ...lines.filter((l) => !first.includes(l))].slice(0, 8);
}

export interface VitestReport {
  numTotalTests: number;
  numFailedTests: number;
  numPendingTests: number;
  numTodoTests: number;
  testResults: {
    name: string;
    status: string;
    message?: string;
    assertionResults: {
      fullName: string;
      status: string;
      location?: { line: number; column: number }; // the test's own line, present with --includeTaskLocation
    }[];
  }[];
}

export const BROWSER_DIR = "site/browser/";
/** A spec the browser step runs and judges. */
export const isBrowserSpec = (f: string): boolean =>
  f.startsWith(BROWSER_DIR) && f.endsWith(".spec.ts");

export interface VitestRun {
  report: VitestReport | null;
  status: number | null;
  out: string;
  error?: string;
}

/** `reports/<step>/`, removed and created again: a file an earlier run left there is never read as this run's. */
export function freshReports(root: string, step: string): string {
  const dir = join(root, "reports", step);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  return dir;
}
/** A report's file in `dir`: the name with each `/` replaced by `__`, so a path is one file name. */
export const reportFile = (dir: string, name: string): string =>
  join(dir, name.replaceAll("/", "__"));

/**
 * One Vitest run in `cwd` (with `args`): its JSON report (null when it wrote none), exit status, output and any spawn
 * error. The report goes to `keep` (a reports folder) when given, else to a folder removed after the run.
 */
export function vitest(
  cwd: string,
  args: string[],
  keep?: string,
  bin = vitestBin(),
): VitestRun {
  const dir = keep ?? mkdtempSync(join(tmpdir(), "vitest-"));
  try {
    const file = reportFile(dir, "vitest.json");
    const r = spawnSync(
      bin,
      // dot prints what the JSON report leaves out: errors thrown outside a test
      [
        "run",
        ...args,
        "--reporter=dot",
        "--reporter=json",
        `--outputFile.json=${file}`,
      ],
      {
        cwd,
        encoding: "utf8",
        env: childEnv(),
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    const report = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as VitestReport)
      : null;
    return {
      report,
      status: r.status,
      out: `${r.stdout}${r.stderr}`,
      error: r.error && `cannot run ${bin}: ${errorCode(r.error)}`,
    };
  } finally {
    if (!keep) rmSync(dir, { recursive: true, force: true });
  }
}

export function inCI(): boolean {
  return process.env.GITHUB_ACTIONS === "true";
}

/** The second Vitest config, compiled with Svelte's `experimental.async` (#691); the gate runs it where it is tracked. */
export const ASYNC_CONFIG = "vitest.async.config.ts";

let shared:
  { root: string; runs: Map<boolean, Result | VitestRun> } | undefined;

/**
 * A Vitest run of the gate process, one per root and config (the last root is kept); a second call gets the same
 * answer. Flags win over the config (measured): unhandled errors fail the run, a test without an assertion
 * fails, the tests run rather than only being type-checked, a snapshot with nothing stored fails instead of being
 * written (outside CI vitest writes it and passes), and every test carries its own line. The default run
 * (`vitest.config.ts`) also measures coverage as the config says, under its line threshold; the async run (`async`,
 * ASYNC_CONFIG) gets the same flags, no coverage, and its own reports folder, `reports/test-async/`. The config must
 * be tracked (the callers check). No flag overrides onUnhandledError, and two flags do not reach a project
 * (measured): a config that names either cannot be checked. Read as text: a name in a module the config imports or
 * built at run time is not seen (CONTRIBUTING.md).
 */
export function testRun(root: string, async = false): Result | VitestRun {
  if (shared?.root !== root) shared = { root, runs: new Map() };
  const known = shared.runs.get(async);
  if (known) return known;
  const name = async ? ASYNC_CONFIG : "vitest.config.ts";
  // This run's reports only, whichever branch follows: an earlier run's report is never left to be read
  const reports = freshReports(root, async ? "test-async" : "test");
  const config = join(root, name);
  const unchecked = [
    ["onUnhandledError", "lets an unhandled error pass"],
    [
      "projects",
      `names "projects" (read as text), which two of the step's flags do not reach`,
    ],
  ].filter(([word]) => readFileSync(config, "utf8").includes(word));
  const run = unchecked.length
    ? result(
        CANNOT,
        `${name} ${unchecked.map(([, why]) => why).join("; ")}`,
        unchecked.map(([word]) => word),
      )
    : vitest(
        root,
        [
          "--config",
          config,
          "--dangerouslyIgnoreUnhandledErrors=false",
          "--expect.requireAssertions",
          "--typecheck.enabled=false",
          "--update=none",
          "--includeTaskLocation",
          // vitest.config.ts's coverage and its 95 % line threshold (PRD-G1); the async run measures none
          ...(async ? [] : ["--coverage.enabled"]),
        ],
        reports,
      );
  shared.runs.set(async, run);
  return run;
}

const WORD: Record<number, string> = {
  [PASS]: "PASS",
  [FINDING]: "FINDING",
  [USAGE]: "USAGE",
  [CANNOT]: "COULD NOT CHECK",
};
/**
 * The program of a `check-*.ts` script: `node scripts/<name>.ts [--root <dir>]`, run only when the script itself is the
 * entry point (not when a test imports its checks). `flags` are switches the script reads itself from `process.argv`;
 * they are allowed anywhere except as the value of `--root`. Prints the details and one last line `<WORD> <name>: <summary>`;
 * the exit code is the result's, or 2 for a wrong argument or a crash.
 */
export async function scriptMain(
  name: string,
  scriptUrl: string,
  check: (root: string) => Result | Promise<Result>,
  flags: readonly string[] = [],
): Promise<void> {
  if (process.argv[1] !== fileURLToPath(scriptUrl)) return;
  const argv = process.argv.slice(2).filter((a) => !flags.includes(a));
  const at = argv.indexOf("--root");
  if (argv.length !== (at >= 0 ? 2 : 0) || (at >= 0 && !argv[at + 1])) {
    const usage = [...flags.map((f) => `[${f}]`), "[--root <dir>]"].join(" ");
    console.log(`USAGE ${name}: node scripts/${name}.ts ${usage}`);
    process.exitCode = USAGE;
    return;
  }
  try {
    const r = await check(
      at >= 0
        ? resolve(argv[at + 1])
        : join(dirname(fileURLToPath(scriptUrl)), ".."),
    );
    for (const d of r.details) console.log(`  ${d}`);
    console.log(`${WORD[r.code]} ${name}: ${r.summary}`);
    process.exitCode = r.code;
  } catch (e) {
    console.log(
      `USAGE ${name}: crashed: ${(e as Error | undefined)?.stack ?? String(e)}`,
    );
    process.exitCode = USAGE;
  }
}

/** One row of a statement's example table: a change planted in a copy of what is read, and whether it must be found. */
export interface Row<T> {
  id: string;
  row: string;
  plant: (base: T) => T;
  found: boolean;
}
/**
 * The rows whose stated result the statements did not give, each as a line; none is a working check. A row is judged by
 * the findings its planting adds to those the base already has, so a finding in the real thing is a finding, not a
 * failed canary.
 */
export function missedRows<T>(
  base: T,
  rows: Row<T>[],
  analyse: (t: T) => { id: string; message: string }[],
): string[] {
  const text = (f: { id: string; message: string }): string =>
    `${f.id} ${f.message}`;
  const before = new Set(analyse(base).map(text));
  const missed: string[] = [];
  for (const k of rows) {
    const added = analyse(k.plant(base)).filter(
      (f) => f.id === k.id && !before.has(text(f)),
    );
    if (added.length > 0 !== k.found)
      missed.push(`${k.id} row "${k.row}": ${k.found ? "not found" : "found"}`);
  }
  return missed;
}
