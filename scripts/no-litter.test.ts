// Tests for no-litter.ts (#370): a run leaves nothing in the temp folder. Every row gives the code under test a TMPDIR
// this file owns and checks that folder afterwards, so a red row cannot litter the developer's temp folder either.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import { privateTemp } from "./no-litter.ts";

const CLI = join(HERE, "no-litter.ts");
const mine = mkdtempSync(join(tmpdir(), "no-litter-test-"));
after(() => rmSync(mine, { recursive: true, force: true }));

/** Runs `node no-litter.ts sh -c <script>` with TMPDIR = a fresh folder; returns exit, output and what it left. */
function wrap(script: string, args = ["sh", "-c", script], cli = CLI) {
  const own = mkdtempSync(join(mine, "t-"));
  const r = spawnSync(process.execPath, [cli, ...args], {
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
test("the files the branded browsers write on Linux are not litter; a name like them is", () => {
  const r = wrap('touch "$TMPDIR/cv_debug.log" "$TMPDIR/.ses"');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.left, []);
  const other = wrap('touch "$TMPDIR/cv_debug.log.1" "$TMPDIR/.session"');
  assert.match(other.out, /^FINDING litter: 2 temp entr\(ies\) left by sh$/m);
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
test("a signal to the wrapper itself (Ctrl-C, a cancel) still judges and removes its folder", async () => {
  const own = mkdtempSync(join(mine, "t-"));
  const child = spawn(
    process.execPath,
    [CLI, "sh", "-c", 'touch "$TMPDIR/x-1"; sleep 2'],
    { env: { ...process.env, TMPDIR: own } },
  );
  let out = "";
  child.stdout.on("data", (b: Buffer) => (out += String(b)));
  // Signalled once the command runs (its entry exists), so the wrapper is past its start and holds its handlers
  const poll = setInterval(() => {
    if (readdirSync(own).some((n) => existsSync(join(own, n, "x-1")))) {
      clearInterval(poll);
      child.kill("SIGTERM");
    }
  }, 20);
  const code = await new Promise((done) => child.on("exit", done));
  assert.equal(code, 1, out);
  assert.match(out, /^ {2}x-1$/m);
  assert.deepEqual(readdirSync(own), []);
});
test("the wrapper runs and judges when the checkout is reached through a symlink", () => {
  const link = join(mine, "linked");
  symlinkSync(HERE, link);
  const r = wrap(
    'touch "$TMPDIR/x-1"; exit 5',
    undefined,
    join(link, "no-litter.ts"),
  );
  assert.equal(r.code, 5, r.out);
  assert.match(r.out, /^ {2}x-1$/m);
});
test("without arguments the script prints its usage", () => {
  const r = wrap("", []);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^USAGE no-litter: /m);
});
/** Runs `body` between privateTemp() and its judge with TMPDIR first set to `start` (undefined: unset), the judge in a
 * finally so a failed assertion cannot leave the folder; returns the folder, the result and TMPDIR afterwards. */
function judged(start: string | undefined, body: (dir: string) => void) {
  const before = process.env.TMPDIR;
  if (start === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = start;
  const done = privateTemp();
  const dir = tmpdir();
  let r;
  try {
    body(dir);
  } finally {
    r = done();
  }
  const after = process.env.TMPDIR;
  if (before === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = before;
  return { dir, r, after };
}
test("privateTemp: redirects a set TMPDIR to a new folder inside it, judges and removes the folder, and puts it back", () => {
  for (const leave of [false, true]) {
    const { dir, r, after } = judged(mine, (d) => {
      assert.equal(process.env.TMPDIR, d);
      if (leave) mkdirSync(join(d, "x-1"));
    });
    assert.equal(dirname(dir), mine);
    assert.equal(after, mine);
    assert.equal(existsSync(dir), false);
    assert.equal(r.code, leave ? 1 : 0, r.summary);
    assert.deepEqual(r.details, leave ? ["x-1"] : []);
  }
});
test("privateTemp: an unset TMPDIR is unset again afterwards (CI sets none), twice in a row", () => {
  for (let i = 0; i < 2; i++) {
    const { dir, r, after } = judged(undefined, () => undefined);
    assert.equal(after, undefined);
    assert.equal(existsSync(dir), false);
    assert.equal(r.code, 0, r.summary);
  }
});
test("privateTemp: a folder that cannot be read when judged is a finding, and TMPDIR is still put back", () => {
  const { r, after } = judged(mine, (d) =>
    rmSync(d, { recursive: true, force: true }),
  );
  assert.equal(r.code, 1);
  assert.match(r.summary, /could not be judged or removed/);
  assert.deepEqual(r.details, []);
  assert.equal(after, mine);
});
test("privateTemp: a folder that cannot be removed is a finding that still names what was left", () => {
  // Not as root, which removes a read-only folder (CI's static job runs as the runner user)
  let locked = "";
  const { r, after } = judged(mine, (d) => {
    locked = join(d, "x-1");
    mkdirSync(join(locked, "y"), { recursive: true });
    chmodSync(locked, 0o500); // y cannot be unlinked from it
  });
  chmodSync(locked, 0o700);
  rmSync(dirname(locked), { recursive: true, force: true });
  assert.equal(r.code, 1);
  assert.match(r.summary, /could not be judged or removed/);
  assert.deepEqual(r.details, ["x-1"]);
  assert.equal(after, mine);
});
