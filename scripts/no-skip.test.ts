// #475: the gate's own node:test cases (the document checks among them) cannot pass by being skipped. Node exits 0 on a
// skipped or todo test, and the Vitest lint rules do not read node:test, so `pnpm run static` runs node --test with the
// no-skip reporter. Each row runs the static script's own node --test options on a planted file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";

const ROOT = join(HERE, "..");
const mine = mkdtempSync(join(tmpdir(), "no-skip-test-"));
after(() => rmSync(mine, { recursive: true, force: true }));

/** The options `pnpm run static` passes to node --test, read from package.json so the row tests the real wiring. */
function staticOptions(): string[] {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
    scripts: { static: string };
  };
  const run = /node --test (.*?)scripts\/\*\.test\.ts/.exec(pkg.scripts.static);
  assert.ok(run, "the static script runs node --test over scripts/*.test.ts");
  return run[1].split(" ").filter(Boolean);
}

/** Runs the planted test file as the static script runs the gate's tests. */
function runPlanted(body: string) {
  const file = join(mkdtempSync(join(mine, "t-")), "planted.test.ts");
  writeFileSync(file, `import { describe, test } from "node:test";\n${body}`);
  // Without the parent's NODE_TEST_CONTEXT: with it, the child node --test skips its files and exits 0 (measured)
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  // In the planted folder, with the reporters' paths made absolute, so the run never writes the real report (#508)
  const options = staticOptions().map((o) => o.replace("=./", `=${ROOT}/`));
  const r = spawnSync(process.execPath, ["--test", ...options, file], {
    cwd: dirname(file),
    encoding: "utf8",
    env,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

for (const [form, body] of [
  ["a skip option", 'test("a", { skip: true }, () => {});'],
  ["a skip option with a reason", 'test("a", { skip: "later" }, () => {});'],
  ["t.skip() inside the test", 'test("a", (t) => { t.skip(); });'],
  [
    "an expectFailure option",
    'test("a", { expectFailure: true }, () => { throw new Error("x"); });',
  ],
  ["test.todo", 'test.todo("a");'],
  ["describe.skip", 'describe.skip("s", () => { test("a", () => {}); });'],
] as const) {
  test(`planted: ${form} fails the gate's node --test run, naming its file and line`, () => {
    const r = runPlanted(`test("kept", () => {});\n${body}\n`); // the planted row is line 3
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FINDING no-skip: .*planted\.test\.ts:3 /, r.out);
  });
}

test("a run whose tests all ran passes, and a skip option set to false is not a skip", () => {
  const r = runPlanted(
    'test("a", () => {});\ntest("b", { skip: false }, () => {});\n',
  );
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /FINDING/, r.out);
});
