// Tests for no-litter.ts (#370): a run leaves nothing in the temp folder. Every row gives the code under test a TMPDIR
// this file owns and checks that folder afterwards, so a red row cannot litter the developer's temp folder either.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import { privateTemp } from "./no-litter.ts";

const CLI = join(HERE, "no-litter.ts");
const mine = mkdtempSync(join(tmpdir(), "no-litter-test-"));
after(() => rmSync(mine, { recursive: true, force: true }));

/** Runs `node no-litter.ts sh -c <script>` with TMPDIR = a fresh folder; returns exit, output and what it left. */
function wrap(script: string, args = ["sh", "-c", script]) {
  const own = mkdtempSync(join(mine, "t-"));
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    env: { ...process.env, TMPDIR: own },
  });
  return {
    code: r.status,
    out: `${r.stdout}${r.stderr}`,
    left: readdirSync(own),
  };
}

test("a command that leaves an entry in its temp folder is a finding that names it, and the entry is gone", () => {
  const r = wrap('touch "$TMPDIR/x-1"; mkdir "$TMPDIR/y-2"');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FINDING litter: 2 temp entr\(ies\) left by sh$/m);
  assert.match(r.out, /^ {2}x-1$/m);
  assert.match(r.out, /^ {2}y-2$/m);
  assert.deepEqual(r.left, []);
});
test("a clean command passes with its own exit code, and prints no litter line", () => {
  const ok = wrap("exit 0");
  assert.equal(ok.code, 0, ok.out);
  assert.doesNotMatch(ok.out, /litter/);
  assert.deepEqual(ok.left, []);
  const failed = wrap("exit 3");
  assert.equal(failed.code, 3, failed.out);
  assert.doesNotMatch(failed.out, /litter/);
});
test("a command that fails and litters keeps its exit code and still names the entry", () => {
  const r = wrap('touch "$TMPDIR/x-1"; exit 3');
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /^FINDING litter: 1 temp entr\(ies\) left by sh$/m);
  assert.deepEqual(r.left, []);
});
test("the shared caches of Node and Playwright are not litter", () => {
  const uid = process.geteuid?.() ?? "";
  const r = wrap(
    `mkdir "$TMPDIR/node-compile-cache" "$TMPDIR/playwright-transform-cache-${uid}"`,
  );
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.left, []);
});
test("a command killed by a signal or that cannot start never passes", () => {
  const killed = wrap("kill -TERM $$");
  assert.equal(killed.code, 1, killed.out);
  assert.match(killed.out, /SIGTERM/);
  const missing = wrap("", ["no-such-command-370"]);
  assert.equal(missing.code, 1, missing.out);
  assert.match(missing.out, /ENOENT/);
  assert.deepEqual(missing.left, []);
});
test("without arguments the script prints its usage", () => {
  const r = wrap("", []);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^USAGE no-litter: /m);
});
test("privateTemp: redirects TMPDIR, judges and removes the folder, and puts an unset TMPDIR back unset", () => {
  const before = process.env.TMPDIR;
  try {
    delete process.env.TMPDIR;
    for (const leave of [false, true]) {
      const done = privateTemp();
      const dir = tmpdir();
      assert.equal(process.env.TMPDIR, dir);
      if (leave) mkdirSync(join(tmpdir(), "x-1"));
      const r = done();
      assert.equal("TMPDIR" in process.env, false);
      assert.equal(existsSync(dir), false);
      assert.equal(r.code, leave ? 1 : 0, r.summary);
      assert.deepEqual(r.details, leave ? ["x-1"] : []);
    }
  } finally {
    if (before === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = before;
  }
});
