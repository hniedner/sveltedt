// REF-04 of spec/package.md: the real repository passes; every other row of its table runs on a planted git
// repository (tracked files added with `git add`, an untracked file left out), and the break that turns it red runs
// on a copy of the real repository's tracked files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import { check } from "./check-links.ts";

const ROOT = join(HERE, "..");
const tmp = mkdtempSync(join(tmpdir(), "links-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

let planted = 0;
/** A git repository holding `tracked` (added) and `untracked` (left out of the index), by path. */
function plant(
  tracked: Record<string, string>,
  untracked: Record<string, string> = {},
): string {
  const dir = join(tmp, `repo${String(++planted)}`);
  const put = (files: Record<string, string>): void => {
    for (const [f, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), text);
    }
  };
  mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  put(tracked);
  execFileSync("git", ["add", "-A"], { cwd: dir });
  put(untracked);
  return dir;
}
/** The two tracked files of the table's planted repository: `a.md` holds `a`, `b.md` holds `b` (no link). */
const two = (a: string, b = "# B\n"): string => plant({ "a.md": a, "b.md": b });
const shown = (r: Result): string => `${r.summary}\n${r.details.join("\n")}`;
function assertPass(r: Result): void {
  assert.equal(r.code, PASS, shown(r));
}
/** A finding with a line `file:line: target` (the line and the target are what the reader looks for). */
function assertFinding(r: Result, at: string): void {
  assert.equal(r.code, FINDING, shown(r));
  assert.ok(
    r.details.some((d) => d.includes(at)),
    `no finding line includes "${at}":\n${shown(r)}`,
  );
}

test("REF-04: the real repository passes, and the summary names the count of links checked", () => {
  const r = check(ROOT);
  assertPass(r);
  assert.match(r.summary, /\b[1-9]\d*\b/);
});

test("REF-04: a link to a tracked file passes, and the summary names the 1 link checked", () => {
  const r = check(two("[x](b.md)\n"));
  assertPass(r);
  assert.match(r.summary, /\b1\b/);
});

test("REF-04: a link to a file that does not exist is a finding `a.md:<line>: <target>`", () => {
  assertFinding(check(two("# A\n\n[x](missing.md)\n")), "a.md:3: missing.md");
});

test("REF-04: a link to a file that is present but not tracked is a finding naming it", () => {
  const dir = plant(
    { "a.md": "[x](c.md)\n", "b.md": "# B\n" },
    { "c.md": "# C\n" },
  );
  assertFinding(check(dir), "a.md:1: c.md");
});

test("REF-04: a link to a directory passes when it holds a tracked file, and is a finding when it holds only an untracked one", () => {
  const dir = plant({ "a.md": "[x](sub/)\n", "sub/f.txt": "f\n" });
  assertPass(check(dir));
  const only = plant({ "a.md": "[x](sub/)\n" }, { "sub/f.txt": "f\n" });
  assertFinding(check(only), "a.md:1: sub/");
});

test("REF-04: a link resolves from the folder of the file that holds it", () => {
  const files = { "b.md": "# B\n", "docs/c.md": "[x](../b.md)\n" };
  assertPass(check(plant(files)));
  assertFinding(
    check(plant({ ...files, "docs/c.md": "\n[x](b.md)\n" })),
    "docs/c.md:2: b.md",
  );
});

test("REF-04: a link in angle brackets names the file inside them", () => {
  const dir = plant({ "a.md": "[x](<b c.md>)\n", "b c.md": "# B\n" });
  assertPass(check(dir));
});

test("REF-04: a fragment is a heading anchor of the file named, by GitHub's rule", () => {
  const b = "# B\n\n## Two words\n\n## Q&A: what's new? (v2)\n";
  assertPass(check(two("[x](b.md#two-words)\n[y](b.md#qa-whats-new-v2)\n", b)));
  assertFinding(check(two("[x](b.md#gone)\n", b)), "a.md:1: b.md#gone");
  assertFinding(
    check(two("[x](b.md#Two-words-x)\n", b)),
    "a.md:1: b.md#Two-words-x",
  );
});

test("REF-04: the second and later repeats of a heading's anchor in a file are suffixed -1, -2", () => {
  const twice = "## X\n\n## X\n\n";
  assertPass(check(two(`${twice}[x](#x)\n[y](#x-1)\n`)));
  assertFinding(check(two(`${twice}[x](#x-2)\n`)), "a.md:5: #x-2");
});

test("REF-04: a heading inside a code fence is no anchor", () => {
  const dir = two("```\n## Fake\n```\n\n[x](#fake)\n");
  assertFinding(check(dir), "a.md:5: #fake");
});

test("REF-04: the id or the name of an <a> element is an anchor, the id of another element is not", () => {
  assertPass(check(two('<a id="y"></a>\n\n[x](#y)\n')));
  assertPass(check(two('<a name="y"></a>\n\n[x](#y)\n')));
  assertFinding(check(two('<div id="y"></div>\n\n[x](#y)\n')), "a.md:3: #y");
});

test("REF-04: a fragment into a file that is not Markdown is not checked", () => {
  const dir = plant({ "a.md": "[x](data.txt#anything)\n", "data.txt": "d\n" });
  assertPass(check(dir));
});

test("REF-04: a reference definition whose target is missing is a finding, used by `[x][x]` or not", () => {
  const used = check(two("[x][x]\n\n[x]: missing.md\n"));
  assert.equal(used.code, FINDING, shown(used));
  assert.ok(
    used.details.some((d) => /^a\.md:\d+: missing\.md/.test(d)),
    shown(used),
  );
  assertFinding(check(two("# A\n\n[x]: missing.md\n")), "missing.md");
});

test("REF-04: a link under https://github.com/hniedner/sveltedt/blob/main/ names a tracked file, or is a finding", () => {
  const base = "https://github.com/hniedner/sveltedt/blob/main";
  assertPass(check(two(`[x](${base}/b.md)\n`)));
  assertFinding(
    check(two(`[x](${base}/missing.md)\n`)),
    `a.md:1: ${base}/missing.md`,
  );
});

test("REF-04: a link in a code fence, or in a code span that wraps to the next line, is none; a real link beside them is checked", () => {
  const dir = two(
    "```\n[x](missing.md)\n```\n\nSee `a code span that\n[x](missing.md) wraps` here.\n\n[y](b.md)\n",
  );
  const r = check(dir);
  assertPass(r);
  assert.match(r.summary, /\b1\b/);
});

test("REF-04: a remote or mailto link passes without being checked", () => {
  assertPass(
    check(two("[x](https://example.com/)\n[y](mailto:a@example.com)\n")),
  );
});

test("REF-04: no tracked Markdown file, or tracked Markdown files holding no link, could not be checked", () => {
  assert.equal(check(plant({ "a.txt": "[x](b.md)\n" })).code, CANNOT);
  assert.equal(
    check(plant({ "a.md": "# A\n\nNo link.\n", "b.md": "# B\n" })).code,
    CANNOT,
  );
});

test("REF-04: a link of the real README.md to a renamed file is a finding naming README.md and the target", () => {
  const dir = join(tmp, "real");
  const tracked = execFileSync("git", ["-C", ROOT, "ls-files", "-z"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  for (const f of tracked) cpSync(join(ROOT, f), join(dir, f));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  assertPass(check(dir));
  const readme = readFileSync(join(dir, "README.md"), "utf8");
  const link = /\]\((?!https?:|mailto:|#)([^)#\s]+)/.exec(readme);
  assert.ok(link?.[1], "README.md holds no relative link to rename");
  writeFileSync(
    join(dir, "README.md"),
    readme.replace(link[0], `](${link[1]}-renamed`),
  );
  assertFinding(check(dir), `README.md:`);
  assertFinding(check(dir), `${link[1]}-renamed`);
});
