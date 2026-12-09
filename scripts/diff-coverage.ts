// The diff-coverage step (G4): at least 95 % of the changed lines under src/ that carry coverage data are covered
// by the shared test run or the browser figure, and so are at least 95 % of the lines with data of all of src/lib
// (GATE-01 and GATE-02 of spec/gate.md). Changed lines come from `git diff -U0 -M <base>` to the working tree (the new
// side of each hunk), coverage from the lcov report the run writes, which sets the lines with data, and from the
// browser figure (browser-coverage.ts); a changed or tracked src/lib file the report does not list, or a report that
// lists no file, is could not check.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import {
  browserFigure,
  type Figure,
  type ScriptCoverage,
} from "./browser-coverage.ts";
import {
  baseCommit,
  canaries,
  childEnv,
  COVERAGE_DIR,
  isCovered,
  isResult,
  NA,
  result,
  tail,
  testRun,
} from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

const FLOOR = 95;
const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/**
 * The changed lines per file on the new side of a `git diff -U0` with the prefixes a/ and b/ (a deleted file has
 * none). A file header whose path the reader cannot take (no b/ prefix: git quoted it) is kept as `"` + the raw path.
 * Inside a hunk a line is content, so an added line that starts with `++ ` is never read as a header.
 */
export function changedLines(diff: string): Map<string, number[]> {
  const files = new Map<string, number[]>();
  let lines: number[] | null = null;
  let content = 0; // lines of the current hunk still to come, old and new side
  for (const line of diff.split("\n")) {
    if (content > 0) {
      content--;
      continue;
    }
    if (line.startsWith("+++ ")) {
      const path = line.slice(4).replace(/\t$/, ""); // git ends a path holding a space with a tab
      lines = path === "/dev/null" ? null : [];
      if (lines)
        files.set(path.startsWith("b/") ? path.slice(2) : `"${path}`, lines);
      continue;
    }
    const h = HUNK.exec(line);
    if (h) {
      const count = (n: string | undefined): number =>
        n === undefined ? 1 : Number(n);
      const start = Number(h[2]);
      for (let n = start; n < start + count(h[3]); n++) lines?.push(n);
      content = count(h[1]) + count(h[3]);
    }
  }
  return files;
}

/** Per source file of an lcov report (its path relative to `root`), the hit count of each line with data. */
export function readLcov(
  text: string,
  root: string,
): Map<string, Map<number, number>> {
  const real = realpathSync(root);
  const files = new Map<string, Map<number, number>>();
  let lines: Map<number, number> | undefined;
  for (const line of text.split("\n")) {
    if (line.startsWith("SF:")) {
      const sf = line.slice(3).trim();
      const path = isAbsolute(sf) ? relative(real, realOr(sf)) : sf;
      lines = files.get(path) ?? new Map<number, number>();
      files.set(path, lines);
    } else if (line.startsWith("DA:") && lines) {
      const [n, hits] = line.slice(3).split(",").map(Number);
      lines.set(n, Math.max(lines.get(n) ?? 0, hits));
    }
  }
  return files;
}
const realOr = (path: string): string =>
  existsSync(path) ? realpathSync(path) : path;

/**
 * The lcov report with the browser figure merged in: the report's lines with data only, a line with no hit taking the
 * figure's hits for it. `alone` names each such line the figure alone covered, as `file:line`.
 */
function merged(
  lcov: string,
  root: string,
  browser: Figure | undefined,
): { report: Map<string, Map<number, number>>; alone: Set<string> } {
  const report = readLcov(lcov, root);
  const alone = new Set<string>();
  for (const [file, lines] of report)
    for (const [n, hits] of lines) {
      const seen = browser?.get(file)?.get(n) ?? 0;
      if (!hits && seen) {
        lines.set(n, seen);
        alone.add(`${file}:${n}`);
      }
    }
  return { report, alone };
}

/** The changed lines under src/ per file, sorted, and the changed paths the reader cannot read. */
function sourceChanges(diff: string): {
  changed: [string, number[]][];
  unreadable: string[];
} {
  const all = [...changedLines(diff)].filter(([, lines]) => lines.length);
  return {
    changed: all
      .filter(([file]) => isCovered(file))
      .sort(([a], [b]) => a.localeCompare(b)),
    unreadable: all.filter(([f]) => f.startsWith('"')).map(([f]) => f.slice(1)),
  };
}

/** The figure for one diff and one lcov report, with the browser figure when there is one, read against `root`. */
export function judge(
  diff: string,
  lcov: string,
  root: string,
  browser?: Figure,
): Result {
  const { changed, unreadable } = sourceChanges(diff);
  if (unreadable.length)
    return result(CANNOT, "a changed path the reader cannot read", unreadable);
  if (!changed.length) return result(NA, "no changed line under src/");
  const { report, alone } = merged(lcov, root, browser);
  if (!report.size) return result(CANNOT, "the coverage report lists no file");
  const absent = changed.filter(([file]) => !report.has(file)).map(([f]) => f);
  if (absent.length)
    return result(
      CANNOT,
      `${absent.length} changed file(s) missing from the coverage report`,
      absent,
    );
  let counted = 0;
  let noData = 0;
  const missed: string[] = [];
  const browserAlone: string[] = [];
  for (const [file, lines] of changed) {
    const data = report.get(file)!; // every changed file is in the report (checked above)
    for (const n of lines) {
      const hits = data.get(n);
      if (hits === undefined) noData++;
      else {
        counted++;
        if (!hits) missed.push(`${file}:${n}`);
        else if (alone.has(`${file}:${n}`))
          browserAlone.push(`browser: ${file}:${n}`);
      }
    }
  }
  const without = `${noData} changed line(s) without coverage data`;
  if (!counted) return result(NA, without);
  const covered = counted - missed.length;
  const byBrowser = browserAlone.length
    ? `, ${browserAlone.length} by the browser alone`
    : "";
  const figure = `${covered}/${counted} changed lines covered (${((100 * covered) / counted).toFixed(1)} %), ${without}${byBrowser}`;
  return covered * 100 >= counted * FLOOR
    ? result(PASS, figure, browserAlone)
    : result(FINDING, `${figure}; the floor is ${FLOOR} %`, [
        ...missed,
        ...browserAlone,
      ]);
}

/**
 * PRD-G1's release-wide floor, checked on every run: of the lines with data of the tracked source files under src/lib
 * (`sources`), at least FLOOR % are covered, by the test run or the browser figure. Each file with an uncovered line
 * is named with its count.
 */
export function libraryFloor(
  lcov: string,
  root: string,
  sources: string[],
  browser?: Figure,
): Result {
  const { report } = merged(lcov, root, browser);
  const absent = sources.filter((f) => !report.has(f));
  if (absent.length)
    return result(
      CANNOT,
      `${absent.length} file(s) under src/lib missing from the coverage report`,
      absent,
    );
  let counted = 0;
  let covered = 0;
  const missed: string[] = [];
  for (const file of sources) {
    const data = [...report.get(file)!.values()]; // every source is in the report (checked above)
    const hit = data.filter(Boolean).length;
    counted += data.length;
    covered += hit;
    if (hit < data.length)
      missed.push(
        `${file}: ${data.length - hit} of ${data.length} lines uncovered`,
      );
  }
  if (!counted)
    return result(CANNOT, "no line under src/lib has coverage data");
  const figure = `src/lib: ${covered}/${counted} lines covered (${((100 * covered) / counted).toFixed(1)} %)`;
  return covered * 100 >= counted * FLOOR
    ? result(PASS, figure)
    : result(FINDING, `${figure}; the floor is ${FLOOR} %`, missed);
}

/** The changed-lines result and the src/lib floor's, as one: the worse code, both figures. */
export function both(lines: Result, whole: Result): Result {
  const codes = [lines.code, whole.code];
  const code = codes.includes(CANNOT)
    ? CANNOT
    : codes.includes(FINDING)
      ? FINDING
      : PASS;
  const part =
    lines.code === NA
      ? `changed lines not applicable (${lines.summary})`
      : lines.summary;
  return result(code, `${part}; ${whole.summary}`, [
    ...lines.details,
    ...whole.details,
  ]);
}

/**
 * `git diff -U0` of src/ from `base` to the working tree, as text. The prefixes and the path quoting are set here, so a
 * contributor's git config (for example `diff.mnemonicPrefix`) cannot hide a file. Shared by the steps that judge
 * the changed lines.
 */
function sourceDiff(root: string, base: string): Result | string {
  const diff = spawnSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "core.quotePath=false",
      "diff",
      "-U0",
      "-M",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      "--no-color",
      "--no-ext-diff",
      base,
      "--",
      "src",
    ],
    { encoding: "utf8", env: childEnv(), maxBuffer: 64 * 1024 * 1024 },
  );
  if (diff.status !== 0)
    return result(CANNOT, `git diff against ${base} failed`, [
      diff.stderr.trim(),
    ]);
  return diff.stdout;
}

/**
 * The browser figure of the repository's browser specs (check-repo.ts runs them on its own copy of the site): null when
 * no browser spec is tracked, else the figure or the result that stopped the run.
 */
export type BrowserRun = (
  root: string,
  list: Set<string>,
) => Promise<Result | Figure | null>;

// The planted canary's lines both figures missed, then those the test run missed and the browser figure must cover:
// the site's (canary.ts) and the development server's (dev-canary.ts)
const CANARY_MISSED = [
  "src/lib/canary.ts:5",
  "src/lib/dev-canary.ts:9",
  "browser: src/lib/canary.ts:9",
  "browser: src/lib/dev-canary.ts:8",
];

/**
 * The step. The reader must first find the planted uncovered line of its canary, in both of its figures, with the
 * planted browser figure converted by the real converter covering the canary's other line; then the diff to the base is
 * read, and the shared test run's lcov report, with the browser figure of `browser`, is judged when the diff changes a
 * line under src/ or src/lib holds a tracked source file. A push is checked on its pull request. A new file counts once
 * it is tracked: the diff to the working tree does not list an untracked file (CI's checkout has none).
 */
export async function check(
  root: string,
  list: Set<string>,
  browser: BrowserRun,
): Promise<Result> {
  const planted = canaries("diff-coverage");
  const plantedLcov = readFileSync(join(planted, "lcov.info"), "utf8");
  // A canary without its planted V8 coverage (the site's v8.json, the development server's dev.json) gives a figure
  // that misses its lines
  const dumps = ["v8.json", "dev.json"].map((f) => join(planted, f));
  const plantedFigure = await browserFigure(
    planted,
    join(planted, "site", "dist"),
    dumps.flatMap((f) =>
      existsSync(f)
        ? (JSON.parse(readFileSync(f, "utf8")) as ScriptCoverage[])
        : [],
    ),
  );
  const canary = [
    judge(
      readFileSync(join(planted, "change.diff"), "utf8"),
      plantedLcov,
      planted,
      plantedFigure,
    ),
    libraryFloor(plantedLcov, planted, ["src/lib/canary.ts"], plantedFigure),
  ];
  if (
    canary.some((r) => r.code !== FINDING) ||
    canary[0].details.join() !== CANARY_MISSED.join()
  )
    return result(
      CANNOT,
      "the reader did not find the canary's uncovered line through the browser figure",
      canary.map((r) => r.summary),
    );
  const base = baseCommit(root);
  if (isResult(base)) return base;
  if (base.kind === "push" || !base.base)
    return result(NA, "a push is checked on its pull request");
  const diff = sourceDiff(root, base.base);
  if (typeof diff !== "string") return diff;
  const { changed, unreadable } = sourceChanges(diff);
  const sources = [...list]
    .filter((f) => f.startsWith("src/lib/") && isCovered(f))
    .sort();
  if (unreadable.length || (!changed.length && !sources.length))
    return judge(diff, "", root);
  const run = testRun(root);
  if (isResult(run)) return run;
  const lcov = join(root, COVERAGE_DIR, "lcov.info");
  if (!existsSync(lcov))
    return result(
      CANNOT,
      `the test run wrote no ${COVERAGE_DIR}/lcov.info`,
      run.error ? [run.error] : tail(run.out),
    );
  const text = readFileSync(lcov, "utf8");
  const figure = await browser(root, list);
  if (figure && !(figure instanceof Map)) return figure;
  const lines = judge(diff, text, root, figure ?? undefined);
  const r = sources.length
    ? both(lines, libraryFloor(text, root, sources, figure ?? undefined))
    : lines;
  return figure
    ? r
    : result(r.code, r.summary, [
        "no tracked browser spec: Vitest's figure alone",
        ...r.details,
      ]);
}
