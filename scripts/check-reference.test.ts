// REF-01 and REF-02 of spec/package.md. REF-01 runs the check on the real repository and on copies of it, each holding
// what the package build reads plus docs/api (check-reference.ts packs and documents the copy, never the repository);
// REF-02 reads the real docs/api/sveltedt.md.
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { PACK_INPUTS } from "./check-package.ts";
import { childEnv, HERE } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS, USAGE } from "./pinned.ts";
import { check, PAGES, write } from "./check-reference.ts";

const ROOT = join(HERE, "..");
const WRITE_COMMAND = "node scripts/check-reference.ts --write";

// The real path: node names the entry script by it, and a script's main runs only when the names match (scriptMain)
const tmp = realpathSync(mkdtempSync(join(tmpdir(), "reference-")));
after(() => rmSync(tmp, { recursive: true, force: true }));

let copies = 0;
/** A copy of the repository holding what the package build reads and docs/api, sharing the repository's node_modules. */
function copyOfRepo(modules = true): string {
  const dir = join(tmp, `copy${String(++copies)}`);
  for (const f of [...PACK_INPUTS, "docs/api", "scripts"])
    if (existsSync(join(ROOT, f)))
      cpSync(join(ROOT, f), join(dir, f), { recursive: true });
  if (modules)
    symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  return dir;
}
const page = (dir: string, p: string): string =>
  readFileSync(join(dir, "docs/api", p), "utf8");
const BROKEN = [
  "src/lib/DataTable.svelte",
  "{@link DataTableProps}",
  "{@link NoSuchProps}",
] as const;
/** Replace `from` by `to` in a file of the copy; the replacement must happen, or the row would test nothing. */
function change(dir: string, file: string, from: string, to: string): void {
  const text = readFileSync(join(dir, file), "utf8");
  assert.ok(text.includes(from), `${file} has no "${from}" to change`);
  writeFileSync(join(dir, file), text.replace(from, to));
}
/** The lines of the finding that name a file of the reference. */
const named = (r: Result): string[] =>
  r.details.filter((d) => d.includes("docs/api/"));
/** The result is a finding that names the command rewriting the reference. */
function assertFinding(r: Result): void {
  assert.equal(r.code, FINDING, `${r.summary}\n${r.details.join("\n")}`);
  assert.ok(
    [r.summary, ...r.details].some((l) => l.includes(WRITE_COMMAND)),
    `no line names ${WRITE_COMMAND}: ${r.summary}`,
  );
}

test("REF-01: the repository's docs/api equals what TypeDoc writes from the packed declarations, and the pass names the files compared", () => {
  const r = check(ROOT);
  assert.equal(r.code, PASS, `${r.summary}\n${r.details.join("\n")}`);
  assert.deepEqual(
    r.details,
    PAGES.map((p) => `docs/api/${p}`),
  );
});

test("REF-01: a prop renamed in src/lib/types.ts is a finding naming docs/api/sveltedt.md", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/types.ts",
    "regionLabel: string;",
    "regionName: string;",
  );
  const r = check(dir);
  assertFinding(r);
  assert.ok(
    named(r).some((d) => d.includes("docs/api/sveltedt.md")),
    r.details.join("\n"),
  );
});

test("REF-01: a field renamed in src/lib/connection/types.ts only is a finding naming docs/api/connection.md and no other file", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/connection/types.ts",
    "readonly orderable?: boolean;",
    "readonly sortable?: boolean;",
  );
  const r = check(dir);
  assertFinding(r);
  assert.ok(named(r).length > 0, "no finding names a file");
  assert.deepEqual(
    named(r).filter((d) => !d.includes("docs/api/connection.md")),
    [],
  );
});

test("REF-01: a file TypeDoc does not write, added to docs/api, is a finding naming it", () => {
  const dir = copyOfRepo();
  writeFileSync(join(dir, "docs/api/extra.md"), "# Extra\n");
  const r = check(dir);
  assertFinding(r);
  assert.ok(
    named(r).some((d) => d.includes("docs/api/extra.md")),
    r.details.join("\n"),
  );
});

test("REF-01: docs/api/connection.md deleted is a finding naming it", () => {
  const dir = copyOfRepo();
  rmSync(join(dir, "docs/api/connection.md"));
  const r = check(dir);
  assertFinding(r);
  assert.ok(
    named(r).some((d) => d.includes("docs/api/connection.md")),
    r.details.join("\n"),
  );
});

test("REF-01: docs/api absent is a finding naming each file TypeDoc writes", () => {
  const dir = copyOfRepo();
  rmSync(join(dir, "docs/api"), { recursive: true, force: true });
  const r = check(dir);
  assertFinding(r);
  for (const p of PAGES)
    assert.ok(
      named(r).some((d) => d.includes(`docs/api/${p}`)),
      `no finding names docs/api/${p}: ${r.details.join("\n")}`,
    );
});

test("REF-01: a {@link} that resolves to nothing is a finding with TypeDoc's message, and --write leaves docs/api as it was", () => {
  const dir = copyOfRepo();
  change(dir, ...BROKEN);
  const r = check(dir);
  assertFinding(r);
  assert.ok(
    r.details.some((d) => d.includes("NoSuchProps")),
    r.details.join("\n"),
  );
  const before = PAGES.map((p) => page(dir, p));
  const w = write(dir);
  assert.equal(w.code, FINDING, `${w.summary}\n${w.details.join("\n")}`);
  assert.deepEqual(
    PAGES.map((p) => page(dir, p)),
    before,
  );
});

test("REF-01: without node_modules (TypeDoc not installed) the check could not check, never passes", () => {
  const r = check(copyOfRepo(false));
  assert.equal(r.code, CANNOT, `${r.summary}\n${r.details.join("\n")}`);
});

test("REF-01: after the changes of the rows above, the rewrite makes the check pass and leaves no stale file", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/types.ts",
    "regionLabel: string;",
    "regionName: string;",
  );
  writeFileSync(join(dir, "docs/api/extra.md"), "# Extra\n");
  rmSync(join(dir, "docs/api/connection.md"));
  assert.equal(check(dir).code, FINDING, "the changes are not a finding first");
  const w = write(dir);
  assert.equal(w.code, PASS, `${w.summary}\n${w.details.join("\n")}`);
  assert.ok(page(dir, "sveltedt.md").includes("regionName"));
  assert.ok(!existsSync(join(dir, "docs/api/extra.md")), "extra.md is left");
  assert.ok(existsSync(join(dir, "docs/api/connection.md")));
  const r = check(dir);
  assert.equal(r.code, PASS, `${r.summary}\n${r.details.join("\n")}`);
});

test("REF-01: the command line exits 1 on drift, rewrites only the --root it is given with --write, then exits 0", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/types.ts",
    "regionLabel: string;",
    "regionName: string;",
  );
  const own = page(ROOT, "sveltedt.md");
  const cli = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(dir, "scripts/check-reference.ts"), ...args],
      { cwd: tmp, encoding: "utf8", env: childEnv() },
    );
  assert.equal(cli("--root", dir).status, FINDING);
  const w = cli("--root", dir, "--write");
  assert.equal(w.status, PASS, w.stdout + w.stderr);
  assert.ok(page(dir, "sveltedt.md").includes("regionName"));
  assert.equal(page(ROOT, "sveltedt.md"), own);
  assert.equal(cli("--write", "--root", dir).status, PASS);
  assert.equal(cli("--root", dir).status, PASS);
  const u = cli("--bogus");
  assert.equal(u.status, USAGE);
  assert.match(u.stdout, /\[--write\]/);
});

/** The text of each entry headed `### <name>` in a page; a type alias and a const share the name, so there may be two. */
function entries(text: string, name: string): string[] {
  const found: string[][] = [];
  let current: string[] | undefined;
  for (const line of text.split("\n")) {
    if (/^#{1,3} /.test(line)) {
      current = line === `### ${name}` ? [] : undefined;
      if (current) found.push(current);
    }
    current?.push(line);
  }
  return found.map((e) => e.join("\n"));
}

// The components the root export names, read from its source
const COMPONENTS = [
  ...readFileSync(join(ROOT, "src/lib/index.ts"), "utf8").matchAll(
    /export \{ default as (\w+) \} from "\.\/\w+\.svelte";/g,
  ),
].map((m) => m[1] ?? "");

test("REF-02: the root export names the components DataTable and Pagination", () => {
  assert.deepEqual(COMPONENTS, ["DataTable", "Pagination"]);
});
for (const component of COMPONENTS) {
  const link = `[${component}Props](#${component.toLowerCase()}props)`;
  test(`REF-02: every entry of ${component} in docs/api/sveltedt.md holds ${link}`, () => {
    const found = entries(page(ROOT, "sveltedt.md"), component);
    assert.ok(
      found.length > 0,
      `docs/api/sveltedt.md has no "### ${component}" entry`,
    );
    for (const entry of found)
      assert.ok(
        entry.includes(link),
        `an entry of ${component} lacks ${link}:\n${entry}`,
      );
  });
}
