// Tests for diff-coverage.ts. The reader is pure, so judge() is called directly on diffs and lcov reports in git's
// and Vitest's own formats; the step itself runs through check-repo.ts on a fixture repository with the real Vitest.
import assert from "node:assert/strict";
import { readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { browserFigure } from "./browser-coverage.ts";
import type { Figure, ScriptCoverage } from "./browser-coverage.ts";
import { both, check, judge, libraryFloor } from "./diff-coverage.ts";
import {
  canaryDir,
  commit,
  expect,
  git,
  here,
  put,
  run,
  tempDir,
} from "./check-repo.fixture.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

const NA = 4;

/** A `git diff -U0` of one file: `hunks` are [start, count] of added lines on the new side. */
const diffOf = (file: string, ...hunks: [number, number][]): string =>
  [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    ...hunks.flatMap(([s, n]) => [
      `@@ -${s - 1},0 +${s},${n} @@`,
      ...Array.from({ length: n }, (_, i) => `+line ${s + i}`),
    ]),
  ].join("\n");
/** An lcov record: `lines` maps a line number to its hit count. */
const lcovOf = (sf: string, lines: Record<number, number>): string =>
  [
    "TN:",
    `SF:${sf}`,
    ...Object.entries(lines).map(([n, h]) => `DA:${n},${h}`),
    "end_of_record",
  ].join("\n");
/** Lines 1..total with data, the first `covered` of them hit. */
const hits = (total: number, covered: number): Record<number, number> =>
  Object.fromEntries(
    Array.from({ length: total }, (_, i) => [i + 1, i < covered ? 1 : 0]),
  );
const ROOT = tempDir();
const canaryRoot = (): string => join(here, "canaries", "diff-coverage");

test("diff-coverage: an uncovered changed line is a finding naming file and line", () => {
  const r = judge(
    diffOf("src/a.ts", [1, 2]),
    lcovOf("src/a.ts", { 1: 1, 2: 0 }),
    ROOT,
  );
  assert.equal(r.code, FINDING);
  assert.deepEqual(r.details, ["src/a.ts:2"]);
});
// @spec("GATE-01")
test("diff-coverage: exactly 95 % passes and one line less is a finding", () => {
  const diff = diffOf("src/a.ts", [1, 20]);
  assert.equal(judge(diff, lcovOf("src/a.ts", hits(20, 19)), ROOT).code, PASS);
  assert.equal(
    judge(diff, lcovOf("src/a.ts", hits(20, 18)), ROOT).code,
    FINDING,
  );
});
test("diff-coverage: the pass line gives the figure and the lines without coverage data", () => {
  const r = judge(
    diffOf("src/a.ts", [1, 3]),
    lcovOf("src/a.ts", { 1: 1, 2: 3 }),
    ROOT,
  );
  assert.equal(r.code, PASS);
  assert.equal(
    r.summary,
    "2/2 changed lines covered (100.0 %), 1 changed line(s) without coverage data",
  );
});
// @spec("GATE-01")
test("diff-coverage: a changed file missing from the report cannot be checked", () => {
  const r = judge(
    diffOf("src/b.ts", [1, 1]),
    lcovOf("src/a.ts", { 1: 1 }),
    ROOT,
  );
  assert.equal(r.code, CANNOT);
  assert.deepEqual(r.details, ["src/b.ts"]);
});
test("diff-coverage: a report that lists no file cannot be checked", () => {
  const r = judge(diffOf("src/a.ts", [1, 1]), "TN:\n", ROOT);
  assert.equal(r.code, CANNOT);
  assert.match(r.summary, /lists no file/);
});
test("diff-coverage: an absolute SF path under the root matches, one under another root does not", () => {
  put(ROOT, "src/a.ts", "export const a = 1;\n");
  const diff = diffOf("src/a.ts", [1, 1]);
  assert.equal(
    judge(diff, lcovOf(join(ROOT, "src/a.ts"), { 1: 1 }), ROOT).code,
    PASS,
  );
  const other = join(tempDir(), "src/a.ts");
  assert.equal(judge(diff, lcovOf(other, { 1: 1 }), ROOT).code, CANNOT);
});
test("diff-coverage: deleted lines and a deleted file never count and need no record", () => {
  const diff = [
    "diff --git a/src/gone.ts b/src/gone.ts",
    "deleted file mode 100644",
    "--- a/src/gone.ts",
    "+++ /dev/null",
    "@@ -1,3 +0,0 @@",
    "-one",
    "-two",
    "-three",
    "diff --git a/src/a.ts b/src/a.ts",
    "--- a/src/a.ts",
    "+++ b/src/a.ts",
    "@@ -4,2 +3,0 @@",
    "-four",
    "-five",
  ].join("\n");
  assert.equal(
    judge(diff, lcovOf("src/a.ts", { 3: 0, 4: 0, 5: 0 }), ROOT).code,
    NA,
  );
});
test("diff-coverage: a renamed file counts only its changed lines", () => {
  const diff = [
    "diff --git a/src/old.ts b/src/new.ts",
    "similarity index 90%",
    "rename from src/old.ts",
    "rename to src/new.ts",
    "--- a/src/old.ts",
    "+++ b/src/new.ts",
    "@@ -5 +5 @@",
    "-const old = 1;",
    "+const now = 1;",
  ].join("\n");
  const r = judge(diff, lcovOf("src/new.ts", { ...hits(9, 0), 5: 1 }), ROOT);
  assert.equal(r.code, PASS);
  assert.match(r.summary, /^1\/1 /);
});
// @spec("GATE-01")
test("diff-coverage: files outside src/ and test files under it are not counted", () => {
  const diff = [
    diffOf("site/x.ts", [1, 1]),
    diffOf("src/a.test.ts", [1, 1]),
  ].join("\n");
  assert.equal(judge(diff, lcovOf("src/a.ts", { 1: 1 }), ROOT).code, NA);
});
test("diff-coverage: changed lines that all lack coverage data are not applicable and counted", () => {
  const r = judge(
    diffOf("src/a.svelte", [7, 2]),
    lcovOf("src/a.svelte", { 1: 1 }),
    ROOT,
  );
  assert.equal(r.code, NA);
  assert.equal(r.summary, "2 changed line(s) without coverage data");
});

test("diff-coverage: an added line that reads like a file header stays content of its hunk", () => {
  const diff = [
    "diff --git a/src/a.ts b/src/a.ts",
    "--- a/src/a.ts",
    "+++ b/src/a.ts",
    "@@ -0,0 +1 @@",
    "+++ x",
    "@@ -1,0 +3 @@",
    "+z",
  ].join("\n");
  const r = judge(diff, lcovOf("src/a.ts", { 1: 1, 3: 0 }), ROOT);
  assert.equal(r.code, FINDING);
  assert.deepEqual(r.details, ["src/a.ts:3"]);
});
test("diff-coverage: a path git quoted cannot be checked, a path with a space and git's tab is read", () => {
  const quoted = diffOf("src/a.ts", [1, 1]).replace(
    "+++ b/src/a.ts",
    '+++ "b/src/\\303\\274.ts"',
  );
  const r = judge(quoted, lcovOf("src/a.ts", { 1: 1 }), ROOT);
  assert.equal(r.code, CANNOT);
  assert.match(r.summary, /cannot read/);
  const spaced = diffOf("src/a b.ts", [1, 1]).replace(
    "+++ b/src/a b.ts",
    "+++ b/src/a b.ts\t",
  );
  assert.equal(
    judge(spaced, lcovOf("src/a b.ts", { 1: 0 }), ROOT).code,
    FINDING,
  );
});

// @spec("GATE-02")
test("diff-coverage: the src/lib floor: exactly 95 % of its lines passes, one line less is a finding naming the file", () => {
  const files = ["src/lib/a.ts", "src/lib/b.ts"];
  const lcov = (a: number) =>
    [
      lcovOf("src/lib/a.ts", hits(10, a)),
      lcovOf("src/lib/b.ts", hits(10, 10)),
    ].join("\n");
  const at = libraryFloor(lcov(9), ROOT, files);
  assert.equal(at.code, PASS);
  assert.equal(at.summary, "src/lib: 19/20 lines covered (95.0 %)");
  const below = libraryFloor(lcov(8), ROOT, files);
  assert.equal(below.code, FINDING);
  assert.deepEqual(below.details, ["src/lib/a.ts: 2 of 10 lines uncovered"]);
});
// @spec("GATE-02")
test("diff-coverage: the src/lib floor cannot check a tracked file missing from the report, or no line with data", () => {
  const lcov = lcovOf("src/lib/a.ts", hits(10, 10));
  const absent = libraryFloor(lcov, ROOT, ["src/lib/a.ts", "src/lib/b.ts"]);
  assert.equal(absent.code, CANNOT);
  assert.deepEqual(absent.details, ["src/lib/b.ts"]);
  assert.equal(
    libraryFloor(lcovOf("src/lib/a.ts", {}), ROOT, ["src/lib/a.ts"]).code,
    CANNOT,
  );
});

// @spec("GATE-02")
test("diff-coverage: the two figures merge to the worse code, keeping both summaries and details", () => {
  const r = (code: number, text: string) => ({
    code,
    summary: text,
    details: [text],
  });
  const merged = { code: FINDING, summary: "a; b", details: ["a", "b"] };
  assert.deepEqual(both(r(FINDING, "a"), r(PASS, "b")), merged);
  assert.equal(both(r(CANNOT, "a"), r(FINDING, "b")).code, CANNOT);
  assert.equal(both(r(NA, "a"), r(FINDING, "b")).code, FINDING);
});

// The browser figure (#717): Chromium's V8 coverage mapped onto src/. A line with Vitest data is covered when Vitest or
// the browser hit it; a line only the browser has is ignored; a browser 0 never uncovers a Vitest hit.
const browserOf = (file: string, lines: Record<number, number>): Figure =>
  new Map([[file, new Map(Object.entries(lines).map(([n, h]) => [+n, h]))]]);
// @spec("GATE-01")
test("diff-coverage: a changed line only the browser hit is covered, and listed after the missed lines", () => {
  const diff = diffOf("src/a.ts", [1, 3]);
  const lcov = lcovOf("src/a.ts", { 1: 1, 2: 0, 3: 0 });
  const r = judge(diff, lcov, ROOT, browserOf("src/a.ts", { 2: 4 }));
  assert.equal(r.code, FINDING);
  assert.deepEqual(r.details, ["src/a.ts:3", "browser: src/a.ts:2"]);
  assert.equal(
    r.summary,
    "2/3 changed lines covered (66.7 %), 0 changed line(s) without coverage data, 1 by the browser alone; the floor is 95 %",
  );
});
// @spec("GATE-01")
test("diff-coverage: the pass line counts the lines the browser alone covered", () => {
  const r = judge(
    diffOf("src/a.ts", [1, 2]),
    lcovOf("src/a.ts", { 1: 1, 2: 0 }),
    ROOT,
    browserOf("src/a.ts", { 2: 1 }),
  );
  assert.equal(r.code, PASS);
  assert.equal(
    r.summary,
    "2/2 changed lines covered (100.0 %), 0 changed line(s) without coverage data, 1 by the browser alone",
  );
  assert.deepEqual(r.details, ["browser: src/a.ts:2"]);
});
// @spec("GATE-01")
test("diff-coverage: a line only the browser has data for is ignored, the figure and its denominator unchanged", () => {
  const diff = diffOf("src/a.ts", [1, 2]);
  const lcov = lcovOf("src/a.ts", { 1: 1 });
  const without = judge(diff, lcov, ROOT);
  const r = judge(diff, lcov, ROOT, browserOf("src/a.ts", { 1: 1, 2: 5 }));
  assert.equal(r.code, PASS);
  assert.equal(r.summary, without.summary);
  assert.deepEqual(r.details, without.details);
});
// @spec("GATE-01")
test("diff-coverage: a browser 0 does not uncover a line Vitest hit, and no browser figure for the file changes nothing", () => {
  const diff = diffOf("src/a.ts", [1, 2]);
  const lcov = lcovOf("src/a.ts", { 1: 3, 2: 0 });
  const zero = judge(diff, lcov, ROOT, browserOf("src/a.ts", { 1: 0, 2: 0 }));
  assert.equal(zero.code, FINDING);
  assert.deepEqual(zero.details, ["src/a.ts:2"]);
  const other = judge(diff, lcov, ROOT, browserOf("src/b.ts", { 1: 1, 2: 1 }));
  assert.deepEqual(other.details, ["src/a.ts:2"]);
});
// @spec("GATE-02")
test("diff-coverage: the src/lib floor reads the merged figure", () => {
  const files = ["src/lib/a.ts"];
  const lcov = lcovOf("src/lib/a.ts", hits(10, 8));
  const merged = libraryFloor(
    lcov,
    ROOT,
    files,
    browserOf("src/lib/a.ts", { 9: 1, 10: 1, 11: 1 }),
  );
  assert.equal(merged.code, PASS);
  assert.equal(merged.summary, "src/lib: 10/10 lines covered (100.0 %)");
  const zero = libraryFloor(
    lcov,
    ROOT,
    files,
    browserOf("src/lib/a.ts", { 1: 0, 9: 1 }),
  );
  assert.equal(zero.code, FINDING);
  assert.deepEqual(zero.details, ["src/lib/a.ts: 1 of 10 lines uncovered"]);
});
// @spec("GATE-01")
test("diff-coverage: on the planted canary the browser figure takes line 9 and the development server's line 8, and leaves lines 5 and the development server's 9 uncovered", async () => {
  const planted = canaryRoot();
  const diff = readFileSync(join(planted, "change.diff"), "utf8");
  const lcov = readFileSync(join(planted, "lcov.info"), "utf8");
  const without = judge(diff, lcov, planted);
  assert.deepEqual(without.details, [
    "src/lib/canary.ts:5",
    "src/lib/canary.ts:9",
    "src/lib/dev-canary.ts:8",
    "src/lib/dev-canary.ts:9",
  ]);
  assert.equal(
    libraryFloor(lcov, planted, ["src/lib/canary.ts"]).details[0],
    "src/lib/canary.ts: 2 of 5 lines uncovered",
  );
  const entries = ["v8.json", "dev.json"].flatMap(
    (f) =>
      JSON.parse(readFileSync(join(planted, f), "utf8")) as ScriptCoverage[],
  );
  const figure = await browserFigure(
    planted,
    join(planted, "site", "dist"),
    entries,
  );
  const r = judge(diff, lcov, planted, figure);
  assert.equal(r.code, FINDING);
  assert.deepEqual(r.details, [
    "src/lib/canary.ts:5",
    "src/lib/dev-canary.ts:9",
    "browser: src/lib/canary.ts:9",
    "browser: src/lib/dev-canary.ts:8",
  ]);
  const floor = libraryFloor(lcov, planted, ["src/lib/canary.ts"], figure);
  assert.deepEqual(floor.details, [
    "src/lib/canary.ts: 1 of 5 lines uncovered",
  ]);
});

// The step on a fixture repository: origin/main is the first commit (with `base` on top of the defaults), the change
// is staged on top.
const MODULE =
  "export function f(a: number): number {\n  if (a > 1) {\n    return 2;\n  }\n  return 1;\n}\n";
const TEST =
  'import { expect, test } from "vitest";\nimport { f } from "./a.ts";\ntest("f", () => {\n  expect(f(0)).toBe(1);\n});\n';
function fixture(
  files: Record<string, string>,
  base: Record<string, string> = {},
): string {
  const root = tempDir();
  put(
    root,
    "vitest.config.ts",
    'export default { test: { include: ["src/**/*.test.ts"] } };\n',
  );
  put(root, ".gitignore", "/node_modules\n/reports/\n");
  put(root, "src/a.test.ts", TEST);
  put(
    root,
    "src/a.ts",
    "export const f = (a: number): number => (a ? 1 : 1);\n",
  );
  for (const [path, text] of Object.entries(base)) put(root, path, text);
  symlinkSync(join(here, "..", "node_modules"), join(root, "node_modules"));
  git(root, "init", "-q");
  commit(root, "chore: the fixture's first commit");
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  for (const [path, text] of Object.entries(files)) put(root, path, text);
  git(root, "add", "-A");
  return root;
}

// @spec("GATE-01")
test("diff-coverage step: a changed line the tests do not reach is a finding", () => {
  const out = expect("diff-coverage", fixture({ "src/a.ts": MODULE }), FINDING);
  assert.match(out, /src\/a\.ts:3$/m);
});
test("diff-coverage step: only the changed lines of committed work count, not their unchanged neighbours", () => {
  // Line 3 (`return 2;`) is uncovered and unchanged; the branch changes line 5 in one commit, then a file outside src/
  const root = fixture({}, { "src/a.ts": MODULE });
  put(root, "src/a.ts", MODULE.replace("return 1;", "return 0 + 1;"));
  commit(root, "feat: one line");
  put(root, "README.md", "# Fixture\n");
  commit(root, "docs: a readme");
  const out = expect("diff-coverage", root, PASS);
  assert.match(out, /^PASS diff-coverage: 1\/1 changed lines covered/m);
});
const SVELTE_CONFIG = `import { svelte } from "@sveltejs/vite-plugin-svelte";
export default {
  plugins: [svelte()],
  resolve: { conditions: ["browser"] },
  test: { environment: "jsdom", include: ["src/**/*.test.ts"] },
};
`;
const COUNT = `<script lang="ts">
  const { n }: { n: number } = $props();
  const label = n > 1 ? "many" : "one";
</script>

<p>{label}</p>
{#if n > 5}
  <b>{n}</b>
{/if}
`;
const COUNT_TEST = `import { mount } from "svelte";
import { expect, test } from "vitest";
import Count from "./Count.svelte";
test("count", () => {
  const target = document.createElement("div");
  mount(Count, { target, props: { n: 1 } });
  expect(target.textContent).toContain("one");
});
`;
test("diff-coverage step: a component's script and markup lines are read from the real report", () => {
  const root = fixture({
    "vitest.config.ts": SVELTE_CONFIG,
    "src/Count.svelte": COUNT,
    "src/count.test.ts": COUNT_TEST,
  });
  const out = expect("diff-coverage", root, FINDING);
  assert.match(out, /^ {2}src\/Count\.svelte:8$/m);
  assert.doesNotMatch(out, /Count\.svelte:(?:2|3|6)$/m);
});
test("diff-coverage step: a contributor's diff prefix setting does not hide a changed file", () => {
  const root = fixture({ "src/a.ts": MODULE });
  git(root, "config", "diff.mnemonicPrefix", "true");
  const out = expect("diff-coverage", root, FINDING);
  assert.match(out, /src\/a\.ts:3$/m);
});
test("diff-coverage step: a new file no test imports is in the report at 0 % and is a finding", () => {
  const out = expect(
    "diff-coverage",
    fixture({ "src/b.ts": "export const b = 1;\n" }),
    FINDING,
  );
  assert.match(out, /src\/b\.ts:1$/m);
});
test("diff-coverage step: covered changed lines pass with the figure", () => {
  const covered = TEST.replace(
    "expect(f(0)).toBe(1);",
    "expect(f(0)).toBe(1);\n  expect(f(2)).toBe(2);",
  );
  const out = expect(
    "diff-coverage",
    fixture({ "src/a.ts": MODULE, "src/a.test.ts": covered }),
    PASS,
  );
  assert.match(
    out,
    /^PASS diff-coverage: 3\/3 changed lines covered \(100\.0 %\), 3 changed line\(s\) without coverage data$/m,
  );
  // No browser spec is tracked: the step says it counted Vitest's figure alone
  assert.match(out, /^ {2}no tracked browser spec: Vitest's figure alone$/m);
});
const LIB = "export const b = (n: number): number => n + 1;\n";
const LIB_TEST =
  'import { expect, test } from "vitest";\nimport { b } from "./b.ts";\ntest("b", () => {\n  expect(b(1)).toBe(2);\n});\n';
// @spec("GATE-02")
test("diff-coverage step: with no changed line under src/, the src/lib floor is still checked", () => {
  const root = fixture(
    { "README.md": "# Fixture\n" },
    { "src/lib/b.ts": LIB, "src/lib/b.test.ts": LIB_TEST },
  );
  const out = expect("diff-coverage", root, PASS);
  assert.match(
    out,
    /^PASS diff-coverage: changed lines not applicable \(no changed line under src\/\); src\/lib: 1\/1 lines covered \(100\.0 %\)$/m,
  );
});
// @spec("GATE-02")
test("diff-coverage step: src/lib below the floor is a finding though none of its lines changed", () => {
  const root = fixture(
    { "README.md": "# Fixture\n" },
    {
      "src/lib/b.ts": `${LIB}export function c(): number {\n  return 3;\n}\n`,
      "src/lib/b.test.ts": LIB_TEST,
    },
  );
  const out = expect("diff-coverage", root, FINDING);
  assert.match(out, /^ {2}src\/lib\/b\.ts: 1 of 2 lines uncovered$/m);
  assert.match(out, /the floor is 95 %$/m);
});
// @spec("GATE-01")
test("diff-coverage step: a reader that misses the canary's uncovered line, in either figure, cannot check", () => {
  // Both figures blind; only the changed lines' (line 2 is unchanged); only the floor's (39 of 40 lines covered)
  const rows: Record<number, number>[] = [
    { 1: 1 },
    { 1: 1, 2: 0 },
    { ...hits(40, 40), 1: 0 },
  ];
  for (const lines of rows) {
    const blind = canaryDir("diff-coverage", {
      "change.diff": diffOf("src/lib/canary.ts", [1, 1]),
      "lcov.info": lcovOf("src/lib/canary.ts", lines),
    });
    const root = fixture({ "src/a.ts": MODULE });
    const out = expect("diff-coverage", root, CANNOT, { canaries: blind });
    assert.match(out, /canary's uncovered line/);
  }
});
// @spec("GATE-01")
test("diff-coverage step: the real canary without its planted V8 coverage cannot check", () => {
  const files = Object.fromEntries(
    [
      "change.diff",
      "lcov.info",
      "src/lib/canary.ts",
      "site/dist/assets/canary.js",
      "site/dist/assets/canary.js.map",
    ].map((f) => [f, readFileSync(join(canaryRoot(), f), "utf8")]),
  );
  const out = expect("diff-coverage", fixture({ "src/a.ts": MODULE }), CANNOT, {
    canaries: canaryDir("diff-coverage", files),
  });
  assert.match(out, /canary's uncovered line through the browser figure/);
});
test("diff-coverage step: the real canary without its development server's dump cannot check", () => {
  const files = Object.fromEntries(
    [
      "change.diff",
      "lcov.info",
      "v8.json",
      "src/lib/canary.ts",
      "src/lib/dev-canary.ts",
      "site/dist/assets/canary.js",
      "site/dist/assets/canary.js.map",
    ].map((f) => [f, readFileSync(join(canaryRoot(), f), "utf8")]),
  );
  const out = expect("diff-coverage", fixture({ "src/a.ts": MODULE }), CANNOT, {
    canaries: canaryDir("diff-coverage", files),
  });
  assert.match(out, /canary's uncovered line through the browser figure/);
});
// @spec("GATE-01")
test("diff-coverage step: the browser run's result stops the step, its figure reaches both figures", async () => {
  const root = fixture(
    { "src/a.ts": MODULE },
    { "src/lib/b.ts": LIB, "src/lib/b.test.ts": LIB_TEST },
  );
  const list = new Set(git(root, "ls-files").split("\n").filter(Boolean));
  // In process, as check-repo calls it: the local truth table, whatever job runs this test
  const ci = process.env.GITHUB_ACTIONS;
  delete process.env.GITHUB_ACTIONS;
  try {
    const stopped = {
      code: CANNOT,
      summary: "the browser run stopped",
      details: [],
    };
    assert.deepEqual(
      await check(root, list, () => Promise.resolve(stopped)),
      stopped,
    );
    // MODULE's line 3 is the one TEST misses: the browser figure covers it
    const figure: Figure = new Map([["src/a.ts", new Map([[3, 1]])]]);
    const r = await check(root, list, () => Promise.resolve(figure));
    assert.equal(r.code, PASS, r.summary);
    assert.match(
      r.summary,
      /1 by the browser alone; src\/lib: 1\/1 lines covered/,
    );
    assert.ok(!r.details.some((d) => d.includes("Vitest's figure alone")));
  } finally {
    if (ci !== undefined) process.env.GITHUB_ACTIONS = ci;
  }
});
// @spec("GATE-02")
test("diff-coverage step: with nothing under src/lib and no changed line under src/, the step is not applicable", () => {
  const r = run(["diff-coverage", "--root", fixture({ "README.md": "# x\n" })]);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE diff-coverage: no changed line under src\/$/m,
  );
});
test("diff-coverage step: a test run that writes no lcov report cannot check", () => {
  const out = expect("diff-coverage", fixture({ "src/a.ts": MODULE }), CANNOT, {
    extraEnv: { VITEST_BIN: join(tempDir(), "no-vitest") },
  });
  assert.match(out, /wrote no reports\/test\/coverage\/lcov\.info/);
  assert.match(out, /cannot run .*no-vitest: ENOENT/);
});
test("diff-coverage step: a push to main is left to its pull request, the src/lib floor too", () => {
  const uncovered = `${LIB}export function c(): number {\n  return 3;\n}\n`;
  const root = fixture({ "src/a.ts": MODULE }, { "src/lib/b.ts": uncovered });
  const r = run(["diff-coverage", "--root", root], {
    extraEnv: {
      GITHUB_ACTIONS: "true",
      GATE_EVENT: "push",
      GATE_BASE: git(root, "rev-parse", "HEAD").trim(),
    },
  });
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /^NOT APPLICABLE diff-coverage: a push is checked on its pull request$/m,
  );
});
