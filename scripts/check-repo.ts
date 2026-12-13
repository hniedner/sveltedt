// check-repo: the gate's steps that need the product built or run, and `all`, which runs them in order.
//   node scripts/check-repo.ts <step>... [--root <dir>]   the named steps in order, or `all` (the second half of `pnpm gate`)
// `all` leaves out chromium, firefox, webkit, branded and budget, which CI runs in jobs of their own.
// The first half of `pnpm gate` is `pnpm run static` (Prettier, ESLint, tsc, svelte-check, jscpd, the gate's own tests),
// plain tool calls in package.json. Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash,
// 3 could not check. The files the steps read come from `git ls-files`.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";
import { CANNOT, FINDING, PASS, USAGE } from "./pinned.ts";
import {
  ASYNC_CONFIG,
  canaries,
  childEnv,
  errorCode,
  BROWSER_DIR,
  HERE,
  isBrowserSpec,
  isResult,
  NA,
  result,
  tail,
  testRun,
} from "./gate-step.ts";
import type { Result, VitestReport } from "./gate-step.ts";
import {
  coverageEnv,
  coverageSpecs,
  figureFrom,
  notMinified,
  sourceModeNote,
} from "./browser-coverage.ts";
import type { Figure } from "./browser-coverage.ts";
import { check as diffCoverage } from "./diff-coverage.ts";
import { privateTemp, reportLitter } from "./no-litter.ts";
import {
  check as trace,
  gateProven,
  judgeResults,
  readMarkers,
} from "./trace.ts";
import type { Ran } from "./trace.ts";

const WORD: Record<number, string> = {
  [PASS]: "PASS",
  [FINDING]: "FINDING",
  [USAGE]: "USAGE",
  [CANNOT]: "COULD NOT CHECK",
  [NA]: "NOT APPLICABLE",
};

/** The fields of package.json that the steps read. */
interface PackageJson {
  devDependencies?: Record<string, string>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  bundledDependencies?: string[] | boolean;
  bundleDependencies?: string[] | boolean;
}

/** The tracked files, less those deleted from the working tree without `git rm` (nothing left to read). */
function tracked(root: string): Set<string> | null {
  const ls = (...flags: string[]) =>
    spawnSync("git", ["-C", root, "ls-files", "-z", ...flags], {
      encoding: "utf8",
      env: childEnv(),
    });
  const all = ls(),
    deleted = ls("--deleted");
  if (all.status !== 0 || deleted.status !== 0) return null;
  const gone = new Set(deleted.stdout.split("\0"));
  const files = all.stdout.split("\0").filter((f) => f && !gone.has(f));
  return files.length ? new Set(files) : null;
}

function readJson(root: string, f: string): PackageJson | null {
  try {
    return JSON.parse(readFileSync(join(root, f), "utf8")) as PackageJson;
  } catch {
    return null;
  }
}

const EXACT = /^\d+\.\d+\.\d+$/;

/** One problem for each development dependency whose version is not exact. */
const devRangeProblems = (pkg: PackageJson): string[] =>
  Object.entries(pkg.devDependencies ?? {})
    .filter(([, v]) => !EXACT.test(v))
    .map(([n, v]) => `devDependencies: ${n} is "${v}", not an exact version`);

/** Exact development dependencies; what ships is `esm-env` and a svelte peer (PRD-S5, SUP-04). */
function packageProblems(pkg: PackageJson, esmEnv: string): string[] {
  const ranges = devRangeProblems(pkg);
  // SUP-04: `esm-env`, with the range the installed Svelte declares, and nothing else
  const given = pkg.dependencies ?? {};
  const deps = [
    ...(given["esm-env"] === undefined
      ? [`dependencies: esm-env is missing; Svelte declares "${esmEnv}"`]
      : given["esm-env"] === esmEnv
        ? []
        : [
            `dependencies: esm-env is "${given["esm-env"]}", Svelte declares "${esmEnv}"`,
          ]),
    ...Object.keys(given)
      .filter((n) => n !== "esm-env")
      .map((n) => `dependencies: ${n} would ship; only esm-env may`),
  ];
  const runtime = [
    ...Object.keys(pkg.optionalDependencies ?? {}).map(
      (n) => `optionalDependencies: ${n}`,
    ),
    ...(["bundleDependencies", "bundledDependencies"] as const).flatMap((k) =>
      pkg[k] === true ? [`${k}: all`] : (pkg[k] || []).map((n) => `${k}: ${n}`),
    ),
  ].map((d) => `${d} would ship; only esm-env and the svelte peer may`);
  const peers = [
    ...("svelte" in (pkg.peerDependencies ?? {})
      ? []
      : ["peerDependencies: svelte is missing"]),
    ...Object.keys(pkg.peerDependencies ?? {})
      .filter((n) => n !== "svelte")
      .map((n) => `peerDependencies: ${n} would ship; only svelte may`),
  ];
  return [...ranges, ...deps, ...runtime, ...peers];
}

// What ships is `esm-env` and a svelte peer (PRD-S5, SUP-04), and development dependencies are exact.
function dependencies(root: string): Result {
  const pkg = readJson(root, "package.json");
  if (!pkg) return result(CANNOT, "package.json is missing or not JSON");
  // The range Svelte's own manifest declares for esm-env, from the copy the frozen install puts in place (SUP-04)
  const esmEnv = readJson(root, "node_modules/svelte/package.json")
    ?.dependencies?.["esm-env"];
  if (esmEnv === undefined)
    return result(
      CANNOT,
      "node_modules/svelte/package.json is missing or declares no esm-env: install first",
    );
  const details = packageProblems(pkg, esmEnv);
  return details.length
    ? result(FINDING, `${details.length} problem(s)`, details)
    : result(
        PASS,
        `${Object.keys(pkg.devDependencies ?? {}).length} exact dev dependencies; esm-env and the svelte peer ship`,
      );
}

const viteBin = (): string =>
  process.env.VITE_BIN || join(HERE, "..", "node_modules", ".bin", "vite");
const SITE_CONFIG = "site/vite.config.ts";

/**
 * The site's build with Vite's extra `flags` into `dist`, the folder the config or the flags name: the result that
 * stops the caller, or its page count.
 */
function buildSite(
  root: string,
  dist: string,
  flags: string[],
): Result | number {
  // A folder left from an earlier build must not pass for this one
  rmSync(dist, { recursive: true, force: true });
  const r = spawnSync(viteBin(), ["build", "--config", SITE_CONFIG, ...flags], {
    cwd: root,
    encoding: "utf8",
    env: childEnv(),
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error)
    return result(CANNOT, `cannot run ${viteBin()}: ${errorCode(r.error)}`);
  if (r.status !== 0)
    return result(
      FINDING,
      `vite build exited ${r.status}`,
      tail(`${r.stdout}${r.stderr}`),
    );
  // Pages, not files: Vite copies site/public into the folder even when it builds no page
  const pages = existsSync(dist)
    ? readdirSync(dist, { recursive: true, withFileTypes: true }).filter(
        (e) => e.isFile() && e.name.endsWith(".html"),
      ).length
    : 0;
  return (
    pages ||
    result(CANNOT, `the build left no HTML page in ${relative(root, dist)}`)
  );
}

// The site's build, before the test step: the HTTP and browser tests read the real build folder site/dist. A build
// that fails is a finding; a build that leaves no HTML page in site/dist cannot be checked (nothing to test). The
// build every other step and job measures (the time budgets' records among them) is the one an adopter ships:
// minified and without source maps; only diff-coverage's own copy is not (G4), so a build that is not is a finding.
function site(root: string, list: Set<string>): Result {
  if (!list.has(SITE_CONFIG))
    return result(NA, `no tracked ${SITE_CONFIG}: no site to build`);
  const dist = join(root, "site", "dist");
  const pages = buildSite(root, dist, []);
  if (typeof pages !== "number") return pages;
  const loose = notMinified(dist);
  return loose.length
    ? result(
        FINDING,
        `${loose.length} file(s) of site/dist not minified or a source map`,
        loose,
      )
    : result(PASS, `vite build wrote ${pages} page(s) to site/dist`);
}

// POL-03: no inline script and no inline style in the site's build, read by parse5, the WHATWG parser jsdom uses
// (docs/decisions/001-quality-tooling.md), never by a regular expression, as a browser with scripting on reads it.
// Stated limits: a `script` of any type with any text counts, blank or beside a `src` too; every attribute whose
// name starts with `on` counts as an event handler; a `javascript:` or `vbscript:` URL is looked for only in URL_ATTRS
// (WHATWG URL parsing, as a browser reads it); a `data:` URL only where a script or an embedded document is loaded from
// it (DATA_LOADS), never in an `img`, a `link`, a `source` or an `a`: Vite writes small assets as data: URLs, and they
// run no script. Not read: a `template`'s content, `noscript` (text to a browser with scripting on), `iframe`
// `srcdoc` and a `meta` refresh. A `style` attribute is POL-04's, found in the browser.
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "data"]);
const DATA_LOADS: Record<string, string> = {
  script: "src",
  iframe: "src",
  embed: "src",
  object: "data",
};
function inlineIn(node: DefaultTreeAdapterTypes.Node, found: string[]): void {
  if ("tagName" in node) {
    if (node.tagName === "style") found.push("a style element");
    // Any text node counts, as POL-03 words it: the scan fails closed on text a browser might not run
    if (node.tagName === "script" && node.childNodes.length)
      found.push("a script element with text");
    for (const { name, value } of node.attrs) {
      if (name.startsWith("on")) found.push(`the event handler ${name}`);
      const scheme = URL_ATTRS.has(name) ? URL.parse(value)?.protocol : null;
      if (scheme === "javascript:" || scheme === "vbscript:")
        found.push(`a ${scheme} URL in ${name}`);
      if (scheme === "data:" && DATA_LOADS[node.tagName] === name)
        found.push(`a data: URL in ${node.tagName} ${name}`);
    }
  }
  if ("childNodes" in node) for (const c of node.childNodes) inlineIn(c, found);
}

/**
 * Every `.html` file under `folder`, clean ones included, with what inline script or style it holds; [] when the
 * folder is missing. `inline` reads both: an empty list cannot be checked.
 */
function inlineScan(folder: string): { file: string; found: string[] }[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".html"))
    .map((e) => {
      const path = join(e.parentPath, e.name);
      const found: string[] = [];
      const html = readFileSync(path, "utf8");
      inlineIn(parse(html), found);
      return { file: relative(folder, path), found };
    });
}

// The planted pages (scripts/canaries/inline/), one per kind POL-03 lists, each with the finding it must raise
const INLINE_CANARIES: Record<string, string> = {
  "script.html": "a script element with text",
  "module.html": "a script element with text",
  "importmap.html": "a script element with text",
  "style.html": "a style element",
  "handler.html": "the event handler onload",
  "javascript-url.html": "a javascript: URL in href",
  "vbscript-url.html": "a vbscript: URL in href",
  "data-url.html": "a data: URL in script src",
};

// After the site step, which builds site/dist afresh. Each planted canary must raise its own finding first.
function inline(root: string, list: Set<string>): Result {
  if (!list.has(SITE_CONFIG))
    return result(NA, `no tracked ${SITE_CONFIG}: no site build to scan`);
  const planted = new Map(
    inlineScan(canaries("inline")).map((p) => [p.file, p.found]),
  );
  const missed = Object.entries(INLINE_CANARIES)
    .filter(([file, kind]) => !planted.get(file)?.includes(kind))
    .map(([file, kind]) => `${file}: ${kind}`);
  if (missed.length)
    return result(CANNOT, "the scan missed a planted canary", missed);
  const pages = inlineScan(join(root, "site", "dist"));
  if (!pages.length) return result(CANNOT, "no HTML file in site/dist to scan");
  const bad = pages.flatMap((p) => p.found.map((f) => `${p.file}: ${f}`));
  return bad.length
    ? result(FINDING, `inline script or style in ${bad.length} place(s)`, bad)
    : result(PASS, `read ${pages.length} HTML file(s) in site/dist`);
}

/** A scan script of scripts/ run over the repository: its result is read from its exit code and last line (G1). */
function scan(root: string, script: string): Result {
  const r = spawnSync(process.execPath, [join(HERE, script), "--root", root], {
    encoding: "utf8",
    env: childEnv(),
  });
  const lines = (r.stdout ?? "").trim().split("\n");
  const code = [PASS, FINDING, CANNOT].includes(r.status ?? -1)
    ? (r.status as number)
    : USAGE;
  return result(
    code,
    (lines.at(-1) ?? "").replace(/^.*? check-[a-z-]+: /, ""),
    lines.slice(0, -1).map((l) => l.trim()),
  );
}

// check-supply.ts over the workflows, actions and package-manager files (no workflow tracked is could not check); then
// check-release.ts over the release path. The statements it proves: PROVES in trace.ts.
function supply(root: string): Result {
  const s = scan(root, "check-supply.ts");
  if (s.code !== PASS) return s;
  const r = scan(root, "check-release.ts");
  return r.code === PASS
    ? result(PASS, `${s.summary}; release path: ${r.summary}`)
    : r;
}

// check-package.ts builds the package, packs it and reads the tarball (the statements it proves: PROVES in
// trace.ts). With nothing tracked under src/lib there is nothing to build: not applicable.
function pack(root: string, list: Set<string>): Result {
  if (![...list].some((f) => f.startsWith("src/lib/")))
    return result(NA, "nothing is tracked under src/lib");
  return scan(root, "check-package.ts");
}

// check-size.ts builds probes of the packed package with the repository's Vite and holds them to the size budgets
// (the statements it proves: PROVES in trace.ts). With nothing tracked under src/lib there is no package: not
// applicable.
function size(root: string, list: Set<string>): Result {
  if (![...list].some((f) => f.startsWith("src/lib/")))
    return result(NA, "nothing is tracked under src/lib");
  return scan(root, "check-size.ts");
}

// check-consumer.ts installs the packed package into a copy of consumer/ (the Tailwind 4 app, the plain app and the
// Bootstrap app) and tests it (the statements it proves: PROVES in trace.ts).
// With no tracked consumer project there is nothing to install into: not applicable.
function consumer(root: string, list: Set<string>): Result {
  if (!list.has("consumer/package.json"))
    return result(NA, "no consumer/package.json is tracked");
  return scan(root, "check-consumer.ts");
}

// check-stylesheet.ts over the stylesheet, the guide and the example token set (the statements it proves: PROVES in
// trace.ts).
// With nothing tracked under src/lib there is no stylesheet to read yet: not applicable.
function stylesheet(root: string, list: Set<string>): Result {
  if (![...list].some((f) => f.startsWith("src/lib/")))
    return result(NA, "nothing is tracked under src/lib");
  return scan(root, "check-stylesheet.ts");
}

// check-classes.ts over the components' class attributes and src/lib/classes.ts. With nothing tracked under src/lib
// there is no component yet: not applicable.
function classes(root: string, list: Set<string>): Result {
  if (![...list].some((f) => f.startsWith("src/lib/")))
    return result(NA, "nothing is tracked under src/lib");
  return scan(root, "check-classes.ts");
}

// Vitest with the tracked vitest.config.ts, and vitest.async.config.ts where it is tracked: every tracked test file
// outside scripts/ (node:test files, run by `pnpm run static`) and site/browser/ must have run with at least one
// passing test, no test may fail or be skipped, and each vitest run must exit 0 (an unhandled error is not in the JSON
// report).
function test(root: string, list: Set<string>): Result {
  const mine = [...list]
    // scripts/ holds node:test files; site/browser/ the browser step's Playwright specs (*.spec.ts only)
    .filter(
      (f) =>
        /\.(?:test|spec)\.ts$/.test(f) &&
        !f.startsWith("scripts/") &&
        !f.startsWith(BROWSER_DIR),
    )
    .sort();
  if (!mine.length)
    // code a test should cover: TypeScript and components under src/ and site/
    return [...list].some((f) => /^(?:src|site)\/.+\.(?:ts|svelte)$/.test(f))
      ? result(
          CANNOT,
          "no test file is tracked for the code under src/ or site/",
        )
      : result(NA, "no test file and no code under src/ or site/");
  if (!list.has("vitest.config.ts"))
    return result(CANNOT, "vitest.config.ts is not tracked");
  // The default run is shared with `trace`; see testRun for the flags it forces and the configs it cannot check. Where
  // vitest.async.config.ts is tracked its run joins: the two reports are judged as one, so a file counts as run when
  // either runs it, and a failure, a skip or a non-zero exit of either is the step's
  const reports: VitestReport[] = [];
  let status = 0;
  let out = "";
  let exited = "";
  for (const async of list.has(ASYNC_CONFIG) ? [false, true] : [false]) {
    const shared = testRun(root, async);
    if (isResult(shared)) return shared;
    const { report, error } = shared;
    if (error) return result(CANNOT, error);
    if (!report)
      return result(
        CANNOT,
        `vitest wrote no report (${async ? ASYNC_CONFIG : "vitest.config.ts"})`,
        tail(shared.out),
      );
    reports.push(report);
    if (status === 0 && shared.status !== 0) {
      status = shared.status ?? 1;
      out = shared.out;
      exited = async ? ASYNC_CONFIG : "vitest.config.ts";
    }
  }
  const sum = (
    key:
      "numTotalTests" | "numFailedTests" | "numPendingTests" | "numTodoTests",
  ): number => reports.reduce((n, r) => n + r[key], 0);
  const run: VitestReport = {
    numTotalTests: sum("numTotalTests"),
    numFailedTests: sum("numFailedTests"),
    numPendingTests: sum("numPendingTests"),
    numTodoTests: sum("numTodoTests"),
    testResults: reports.flatMap((r) => r.testResults),
  };
  // Vitest names each file by its real path; the root may reach it through a link (macOS: /var -> /private/var).
  const real = realpathSync(root);
  const byFile = new Map(
    run.testResults.map((r) => [relative(real, r.name), r]),
  );
  const missed = mine.filter((f) => !byFile.has(f));
  if (missed.length)
    return result(CANNOT, "tracked test files did not run", missed);
  const failedFiles = run.testResults.filter((r) => r.status !== "passed");
  if (failedFiles.length || run.numFailedTests > 0)
    return result(
      FINDING,
      `${failedFiles.length} file(s) failed, ${run.numFailedTests} test(s) failed`,
      failedFiles.flatMap((r) => [
        `${relative(real, r.name)}: ${r.message || r.status}`,
        ...r.assertionResults
          .filter((a) => a.status === "failed")
          .map((a) => `  ${a.fullName}`),
      ]),
    );
  if (status !== 0)
    return result(
      FINDING,
      `vitest exited ${status} though no test failed (${exited})`,
      tail(out),
    );
  const idle = mine.filter(
    (f) => !byFile.get(f)?.assertionResults.some((a) => a.status === "passed"),
  );
  if (idle.length)
    return result(
      CANNOT,
      "no test passed in tracked test files (all skipped?)",
      idle,
    );
  // A test skipped at run time (skipIf, runIf, ctx.skip()) or left as test.todo did not check its statement; each
  // is named with its file, an untracked file too
  const skipped = run.numPendingTests + run.numTodoTests;
  if (skipped)
    return result(
      FINDING,
      `${skipped} test(s) skipped`,
      run.testResults.flatMap((r) =>
        r.assertionResults
          .filter((a) => a.status !== "passed")
          .map((a) => `${relative(real, r.name)}:\n    ${a.fullName}`),
      ),
    );
  return result(
    PASS,
    `${run.numTotalTests} test(s) in ${byFile.size} file(s) passed`,
  );
}

// The two Playwright configurations and the folders of their specs: the browser steps run every spec under
// site/browser/ but budget/, and the `budget` step the specs under site/browser/budget/ (PRD-P2's time budgets, in
// Chromium only)
interface PwConfig {
  file: string;
  dir: string;
}
const BUDGET_DIR = `${BROWSER_DIR}budget/`;
const PW_MAIN: PwConfig = { file: "playwright.config.ts", dir: BROWSER_DIR };
const PW_BUDGET: PwConfig = {
  file: "playwright.budget.config.ts",
  dir: BUDGET_DIR,
};
const playwrightBin = (): string =>
  process.env.PLAYWRIGHT_BIN ||
  join(HERE, "..", "node_modules", ".bin", "playwright");
// Substrings of Playwright's own messages at the pinned version (measured on 1.65.1, 2026-11-19); any other error
// cannot be checked
const PORT_TAKEN = "is already used, make sure that nothing is running";
const NO_BROWSER = "Executable doesn't exist at";
// A branded channel (Chrome) not installed where Playwright looks for it
const NO_CHANNEL = "Chromium distribution";
// Every tracked spec must run in each project of its step: the three engines the method names (browser), or one of
// them (chromium, firefox, webkit: CI runs each in a job of its own, webkit also on its macOS runner), and the shipped
// Chrome of CI's Linux runner (branded, PRD-E1); the time budgets' specs in their one project (budget, PRD-P2)
const ENGINES = ["chromium", "firefox", "webkit"];
interface PwTest {
  projectName: string;
  status: string;
  annotations?: { type: string }[];
  results: {
    error?: { message?: string };
    attachments?: { path?: string }[];
  }[];
}
interface PwSuite {
  file: string;
  specs?: { title: string; line: number; tests: PwTest[] }[];
  suites?: PwSuite[];
}
interface PwReport {
  stats: {
    expected?: number;
    unexpected?: number;
    flaky?: number;
    skipped?: number;
  };
  errors: { message?: string }[];
  suites: PwSuite[];
}
interface PwRun {
  report: PwReport | null;
  status: number | null;
  out: string;
}

/**
 * One Playwright run of `projects` in `cwd` with `env` added to the child's: its JSON report (null when it wrote none
 * or none readable), exit status and output.
 */
function playwright(
  cwd: string,
  projects: string[],
  config: string,
  env: Record<string, string> = {},
): PwRun {
  const dir = mkdtempSync(join(tmpdir(), "playwright-"));
  try {
    const file = join(dir, "report.json");
    const r = spawnSync(
      playwrightBin(),
      [
        "test",
        "--config",
        config,
        "--reporter=json",
        ...projects.flatMap((p) => ["--project", p]),
      ],
      {
        cwd,
        encoding: "utf8",
        env: { ...childEnv(), ...env, PLAYWRIGHT_JSON_OUTPUT_FILE: file },
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    let report: PwReport | null = null;
    try {
      report = JSON.parse(readFileSync(file, "utf8")) as PwReport;
    } catch {
      // No file, or a cut one: the run is judged as having written no report
    }
    return { report, status: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** One test of a report: its file, its title, the test, and the line of its `test(` call. */
type PwRow = [string, string, PwTest, number];
/** Every test of a report as a row, describe blocks flattened. */
const pwTests = (suites: PwSuite[]): PwRow[] =>
  suites.flatMap((s) => [
    ...(s.specs ?? []).flatMap((spec) =>
      spec.tests.map((t): PwRow => [s.file, spec.title, t, spec.line]),
    ),
    ...pwTests(s.suites ?? []),
  ]);

/** Why a run could not check anything: a taken port, a missing browser, any error outside the tests, no report. */
function pwCannot(run: PwRun): Result | null {
  if (!run.report)
    return result(CANNOT, "playwright wrote no readable report", tail(run.out));
  const errors = run.report.errors.map((e) => e.message ?? "");
  if (errors.some((m) => m.includes(PORT_TAKEN)))
    return result(
      CANNOT,
      "127.0.0.1:4173 is held by another process (stop pnpm site:serve)",
    );
  if (errors.length)
    return result(CANNOT, "playwright could not run", tail(errors.join("\n")));
  const missing = pwTests(run.report.suites).filter(([, , t]) =>
    t.results.some(
      (r) =>
        r.error?.message?.includes(NO_BROWSER) ||
        r.error?.message?.includes(NO_CHANNEL),
    ),
  );
  if (missing.length) {
    const names = [...new Set(missing.map(([, , t]) => t.projectName))];
    return result(
      CANNOT,
      `a browser is not installed: run pnpm exec playwright install ${names.join(" ")}`,
      names,
    );
  }
  return null;
}

/**
 * A test that did not pass, or passed only as an expected failure (test.fail): one line, the first three lines of
 * its reason as tail() keeps them (error lines first, no stack frames), joined by " / ".
 */
const pwBad = ([file, title, t]: PwRow): string[] => {
  const head = `${file} > ${title} [${t.projectName}]`;
  if (t.annotations?.some((a) => a.type === "fail"))
    return [`${head}: marked test.fail`];
  if (t.status === "expected") return [];
  if (t.status === "skipped") return [`${head}: skipped`];
  const last = t.results.at(-1);
  const why = tail(last?.error?.message ?? t.status)
    .slice(0, 3)
    .join(" / ");
  // The folder that keeps a failed test's trace and error context (retain-on-failure): its full reason and its page
  const kept = last?.attachments?.find((a) => a.path)?.path;
  return [
    kept ? `${head}: ${why} (kept in ${dirname(kept)}/)` : `${head}: ${why}`,
  ];
};

/**
 * diff-coverage's browser figure (G4): the site built afresh, unminified with source maps, into a folder of its own
 * (site/dist stays the minified build the other steps measure), served by site/server.ts from there, and the
 * browser specs but budget/'s run against it in the chromium project, whose fixture writes each test's V8 coverage;
 * the consumer's development server compiles src/lib (source mode, consumer-serve.ts). Every test must pass. Null when
 * no browser spec is tracked.
 */
async function browserCoverage(
  root: string,
  list: Set<string>,
): Promise<Result | Figure | null> {
  const specs = coverageSpecs(list);
  if (!specs.length) return null;
  const dir = mkdtempSync(join(tmpdir(), "sdt-coverage-"));
  try {
    const dist = join(dir, "dist");
    const v8 = join(dir, "v8");
    const built = buildSite(root, dist, [
      "--outDir",
      dist,
      "--emptyOutDir",
      "--sourcemap",
      "--minify",
      "false",
    ]);
    if (typeof built !== "number") return built;
    const env = coverageEnv(specs, dist, v8);
    const source = env.SDT_CONSUMER_SOURCE === "1";
    const run = pwJudge(
      playwright(root, ["chromium"], PW_MAIN.file, env),
      specs,
      root,
      ["chromium"],
      PW_MAIN.dir,
    );
    if (run.code === PASS) return await figureFrom(root, dist, v8, source);
    return source ? sourceModeNote(run) : run;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The browser specs of `config` run in `projects`, each tracked spec required in each of them. */
const browserIn =
  (projects: string[], config: PwConfig = PW_MAIN) =>
  (root: string, list: Set<string>): Result => {
    const specs = [...list].filter(
      (f) =>
        isBrowserSpec(f) &&
        f.startsWith(config.dir) &&
        (config === PW_BUDGET || !f.startsWith(BUDGET_DIR)),
    );
    if (!specs.length)
      return result(
        NA,
        `no tracked spec under ${config.dir}: no browser test to run`,
      );
    if (!list.has(config.file))
      return result(CANNOT, `${config.file} is not tracked`, specs);
    return pwJudge(
      playwright(root, projects, config.file),
      specs,
      root,
      projects,
      config.dir,
    );
  };

/**
 * The markers of `files` (read in `dir`, a report file being `prefix` + its name) judged with trace's own reading: a
 * marker counts when tests ran under it and each passed as pwBad judges. The markers' own problems (no such statement,
 * a marker out of place) are trace's to report, so readMarkers' problems are not read here.
 */
function pwMarkers(
  dir: string,
  files: string[],
  rows: PwRow[],
  prefix: string,
  projects: string[],
) {
  const ran = new Map<string, Ran[]>();
  for (const row of rows) {
    const [file, title, t, line] = row;
    const status = pwBad(row).length ? "not passed" : "passed";
    const name = `${title} [${t.projectName}]`;
    const key = `${prefix}${file}`;
    ran.set(key, [...(ran.get(key) ?? []), { line, name, status }]);
  }
  const markers = files.flatMap(
    (f) => readMarkers(f, readFileSync(join(dir, f), "utf8")).markers,
  );
  const judged = judgeResults(markers, ran);
  // A marker counts only when its tests ran in each project of the step, as every spec must
  const thin = judged.ok.flatMap((m) => {
    const engines = new Set(
      rows
        .filter(
          ([f, , , line]) =>
            `${prefix}${f}` === m.file && line >= m.from && line <= m.to,
        )
        .map(([, , t]) => t.projectName),
    );
    const not = projects.filter((e) => !engines.has(e));
    return not.length
      ? [`${m.file}:${m.line}: ${m.id}: not in ${not.join(", ")}`]
      : [];
  });
  return {
    ...judged,
    cannot: [...judged.cannot, ...thin],
    total: markers.length,
  };
}

/**
 * The real run's result: every tracked spec in each engine, the report's totals, then each test, then the exit, then
 * the specs' markers.
 */
function pwJudge(
  run: PwRun,
  specs: string[],
  root: string,
  projects: string[],
  dir: string,
): Result {
  const stopped = pwCannot(run);
  if (stopped) return stopped;
  // pwCannot answers for a run without a report
  const report = run.report as PwReport;
  const tests = pwTests(report.suites);
  const missed = specs.flatMap((f) => {
    const ran = new Set(
      tests
        .filter(([file]) => `${dir}${file}` === f)
        .map(([, , t]) => t.projectName),
    );
    const not = projects.filter((e) => !ran.has(e));
    return not.length ? [`${f}: not in ${not.join(", ")}`] : [];
  });
  if (missed.length)
    return result(
      CANNOT,
      "tracked browser specs did not run in every engine",
      missed,
    );
  // The report's own totals must count the tests read, or the reading missed some
  const { expected = 0, unexpected = 0, flaky = 0, skipped = 0 } = report.stats;
  if (expected + unexpected + flaky + skipped !== tests.length)
    return result(
      CANNOT,
      `the report counts ${expected + unexpected + flaky + skipped} test(s), ${tests.length} were read`,
    );
  const bad = tests.flatMap(pwBad);
  if (bad.length)
    return result(
      FINDING,
      `${bad.length} browser test(s) failed, skipped or marked to fail`,
      bad,
    );
  if (run.status !== 0)
    return result(
      CANNOT,
      `playwright exited ${run.status} with every test passed`,
      tail(run.out),
    );
  const marked = pwMarkers(root, specs, tests, dir, projects);
  if (marked.findings.length)
    return result(
      FINDING,
      `${marked.findings.length} browser marker(s) without a passing test`,
      marked.findings,
    );
  if (marked.cannot.length)
    return result(
      CANNOT,
      `${marked.cannot.length} browser marker(s) not checked`,
      marked.cannot,
    );
  return result(
    PASS,
    `${tests.length} test(s) in ${specs.length} file(s) passed; ${marked.total} marker(s) with passing tests in every engine (ids: trace)`,
  );
}

// `all` runs every step in this order and stops at the first that does not pass: the site is built before the steps
// that read it, and the test run comes before trace and diff-coverage, which read its reports.
const CHECKS: Record<
  string,
  (
    root: string,
    list: Set<string>,
    gate: ReadonlyMap<string, string[]>,
  ) => Result | Promise<Result>
> = {
  dependencies,
  supply,
  site,
  inline,
  stylesheet,
  classes,
  package: pack,
  size,
  consumer,
  test,
  trace,
  "diff-coverage": (root, list) => diffCoverage(root, list, browserCoverage),
  browser: browserIn(ENGINES),
  ...Object.fromEntries(ENGINES.map((e) => [e, browserIn([e])])),
  branded: browserIn(["chrome"]),
  budget: browserIn(["budget"], PW_BUDGET),
};
// Steps only CI runs, each in its own job: `browser` runs the three engines on a maintainer's machine, which need not
// have Chrome; `budget` holds the time budgets, which hold only on CI's runner class, so it has no local twin
const CI_ONLY = new Set([...ENGINES, "branded", "budget"]);

let verdict = ""; // the last verdict line printed, printed again after a failed run's litter
function report(name: string, r: Result): number {
  for (const d of r.details) console.log(`  ${d}`);
  verdict = `${WORD[r.code]} ${name}: ${r.summary}`;
  console.log(verdict);
  return r.code === NA ? PASS : r.code;
}

async function main(argv: string[]): Promise<number> {
  const at = argv.indexOf("--root");
  const given = at < 0 ? undefined : argv[at + 1];
  if (at >= 0 && !given)
    return report("check-repo", result(USAGE, "--root needs a folder"));
  const names = argv.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
  const steps =
    names.length === 1 && names[0] === "all"
      ? Object.keys(CHECKS).filter((n) => !CI_ONLY.has(n))
      : names;
  const unknown = steps.filter((n) => !CHECKS[n]);
  if (!steps.length || unknown.length)
    return report(
      unknown.join(", ") || "check-repo",
      result(
        USAGE,
        `use all, or one or more of ${Object.keys(CHECKS).join(", ")}`,
      ),
    );
  const root = given ?? join(dirname(fileURLToPath(import.meta.url)), "..");
  const list = tracked(normalize(root));
  if (!list)
    return report(
      steps.join(" "),
      result(CANNOT, `${root}: git ls-files failed or lists nothing`),
    );
  const notApplicable: string[] = [];
  const proved = new Set<string>(); // the steps that passed so far in this run, not applicable ones left out
  for (const step of steps) {
    const r = await CHECKS[step](root, list, gateProven(proved));
    const code = report(step, r);
    if (code !== PASS)
      return steps.length > 1
        ? report("check-repo", result(code, `stopped at ${step}`))
        : code;
    if (r.code === NA) notApplicable.push(step);
    else proved.add(step);
  }
  if (steps.length === 1) return PASS;
  const passed = `${steps.length - notApplicable.length} step(s) passed`;
  return report(
    "check-repo",
    result(
      PASS,
      notApplicable.length
        ? `${passed}, ${notApplicable.length} not applicable: ${notApplicable.join(", ")}`
        : passed,
    ),
  );
}

// Every step runs in a temp folder of its own, judged after the last (#370): a step that passed but left an entry
// there makes the run a finding; a run that already failed keeps its code and its verdict as the last line, the
// entries named above it (a Ctrl-C of the run itself skips the judge and leaves its sdt- folder)
const litter = privateTemp("check-repo");
try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  verdict = `USAGE check-repo: crashed: ${(e as Error | undefined)?.stack ?? String(e)}`;
  console.log(verdict);
  process.exitCode = USAGE;
} finally {
  const r = litter();
  if (process.exitCode === PASS) process.exitCode = reportLitter(r);
  else if (r.code !== PASS) {
    for (const d of r.details) console.log(`  ${d}`);
    console.log(`  litter: ${r.summary}`);
    console.log(verdict); // the run's own verdict stays the last line
  }
}
