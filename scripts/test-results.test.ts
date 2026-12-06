// #508: the node:test reporter that leaves the gate's own test results for the trace. Each row runs the reporter as
// `pnpm run static` does (a child `node --test`), in a temp folder with absolute paths, so no row writes the real
// report. The report is reports/static/node-test.json under the child's cwd: { fingerprint, tests }.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { childEnv, HERE, trackedFiles } from "./gate-step.ts";
import * as gate from "./gate-step.ts"; // `fingerprint` as a member: its absence fails the rows, not the load

const REPORTER = join(HERE, "test-results.ts");
const mine = mkdtempSync(join(tmpdir(), "test-results-test-"));
after(() => rmSync(mine, { recursive: true, force: true }));

const PLANTED = [
  'import { test } from "node:test";',
  'test("passes", () => {});', // line 2
  'test("fails", () => { throw new Error("planted"); });',
  'test("skipped", { skip: true }, () => {});',
  'test.todo("todo");',
  'test("expected", { expectFailure: true }, () => { throw new Error("planted"); });',
  "",
].join("\n");

/** A fresh folder holding `planted.test.ts`, and the report file's path in it. */
function folder(body: string): { cwd: string; test: string; report: string } {
  const cwd = realpathSync(mkdtempSync(join(mine, "r-")));
  writeFileSync(join(cwd, "planted.test.ts"), body);
  return {
    cwd,
    test: join(cwd, "planted.test.ts"),
    report: join(cwd, "reports/static/node-test.json"),
  };
}
/**
 * Runs the reporter over the planted file; childEnv() drops NODE_TEST_CONTEXT, with which the child skips its files.
 */
function run(f: { cwd: string; test: string }) {
  return spawnSync(
    process.execPath,
    [
      "--test",
      `--test-reporter=${REPORTER}`,
      "--test-reporter-destination=stdout",
      f.test,
    ],
    { cwd: f.cwd, encoding: "utf8", env: childEnv() },
  );
}
const read = (file: string) =>
  JSON.parse(readFileSync(file, "utf8")) as {
    fingerprint: string | null;
    tests: { file: string; line: number; name: string; status: string }[];
  };

test("the reporter writes each test's real file, line and status: passed, failed, skipped (skip and todo) and expected-failure", () => {
  const f = folder(PLANTED);
  run(f);
  const tests = read(f.report).tests.map(({ file, line, name, status }) => ({
    file,
    line,
    name,
    status,
  }));
  assert.deepEqual(
    tests.sort((a, b) => a.line - b.line),
    [
      ["passes", 2, "passed"],
      ["fails", 3, "failed"],
      ["skipped", 4, "skipped"],
      ["todo", 5, "skipped"],
      ["expected", 6, "expected-failure"],
    ].map(([name, line, status]) => ({ file: f.test, line, name, status })),
  );
});
test("the reporter creates reports/static when it is missing, and a report written outside a git work tree has no fingerprint", () => {
  const f = folder(PLANTED);
  assert.ok(!existsSync(join(f.cwd, "reports")));
  run(f);
  assert.equal(read(f.report).fingerprint, null);
});
test("inside a git work tree the report's fingerprint is the tracked files' fingerprint", () => {
  const f = folder(PLANTED);
  execFileSync("git", ["init", "-q", f.cwd], { env: childEnv() });
  execFileSync("git", ["-C", f.cwd, "add", "planted.test.ts"], {
    env: childEnv(),
  });
  run(f);
  const files = trackedFiles(f.cwd);
  assert.ok(Array.isArray(files));
  assert.equal(read(f.report).fingerprint, gate.fingerprint(f.cwd, files));
});
test("the fingerprint is the tracked files' when the run starts, before a test edits one", () => {
  // The planted test runs in the child's cwd, the planted folder
  const f = folder(
    'import { appendFileSync } from "node:fs";\nimport { test } from "node:test";\ntest("edits", () => { appendFileSync("other.txt", "x"); });\n',
  );
  const other = join(f.cwd, "other.txt");
  writeFileSync(other, "one");
  execFileSync("git", ["init", "-q", f.cwd], { env: childEnv() });
  execFileSync("git", ["-C", f.cwd, "add", "-A"], { env: childEnv() });
  const files = trackedFiles(f.cwd);
  assert.ok(Array.isArray(files));
  const before = gate.fingerprint(f.cwd, files);
  run(f);
  assert.equal(read(f.report).fingerprint, before);
  assert.notEqual(gate.fingerprint(f.cwd, files), before);
});
test("an earlier report is removed when the run starts, so a run that is killed leaves none", () => {
  // The planted test kills the runner (its parent) before the reporter can write
  const f = folder(
    'import { test } from "node:test";\ntest("kill", () => { process.kill(process.ppid, "SIGKILL"); });\n',
  );
  mkdirSync(join(f.cwd, "reports/static"), { recursive: true });
  writeFileSync(f.report, JSON.stringify({ fingerprint: null, tests: [] }));
  run(f);
  assert.ok(!existsSync(f.report));
});

test("the fingerprint covers each tracked path and its bytes: the same files give the same value, an edit or a rename another", () => {
  const dir = realpathSync(mkdtempSync(join(mine, "fp-")));
  writeFileSync(join(dir, "a.txt"), "one");
  writeFileSync(join(dir, "b.txt"), "two");
  const same = gate.fingerprint(dir, ["a.txt", "b.txt"]);
  assert.equal(gate.fingerprint(dir, ["b.txt", "a.txt"]), same);
  writeFileSync(join(dir, "a.txt"), "ONE");
  const edited = gate.fingerprint(dir, ["a.txt", "b.txt"]);
  renameSync(join(dir, "a.txt"), join(dir, "c.txt"));
  writeFileSync(join(dir, "c.txt"), "one");
  assert.deepEqual(
    new Set([same, edited, gate.fingerprint(dir, ["c.txt", "b.txt"])]).size,
    3,
  );
});
test("the fingerprint names each path: a rename that keeps the files' order changes it", () => {
  const dir = realpathSync(mkdtempSync(join(mine, "fp-")));
  writeFileSync(join(dir, "a.txt"), "one");
  writeFileSync(join(dir, "b.txt"), "two");
  const before = gate.fingerprint(dir, ["a.txt", "b.txt"]);
  renameSync(join(dir, "a.txt"), join(dir, "a0.txt"));
  assert.notEqual(gate.fingerprint(dir, ["a0.txt", "b.txt"]), before);
});
test("the fingerprint leaves out a listed file the working tree no longer holds, so a deletion changes it", () => {
  const dir = realpathSync(mkdtempSync(join(mine, "fp-")));
  writeFileSync(join(dir, "a.txt"), "one");
  writeFileSync(join(dir, "b.txt"), "two");
  const both = gate.fingerprint(dir, ["a.txt", "b.txt"]);
  rmSync(join(dir, "a.txt"));
  const after = gate.fingerprint(dir, ["a.txt", "b.txt"]);
  assert.equal(after, gate.fingerprint(dir, ["b.txt"]));
  assert.notEqual(after, both);
});
