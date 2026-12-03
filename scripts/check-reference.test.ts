// REF-01 and REF-02 of spec/package.md. REF-01 runs the check on the real repository and on copies of it, each holding
// what the package build reads plus docs/api (check-reference.ts packs and documents the copy, never the repository);
// REF-02 reads the real docs/api/sveltedt.md.
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { HERE } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import { check, write } from "./check-reference.ts";

const ROOT = join(HERE, "..");
const WRITE_COMMAND = "node scripts/check-reference.ts --write";
const INPUTS = [
  "package.json",
  "LICENSE",
  "NOTICE",
  "README.md",
  "svelte.config.js",
  "tsconfig.json",
  "src/lib",
];

const tmp = mkdtempSync(join(tmpdir(), "reference-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

let copies = 0;
/** A copy of the repository holding what the package build reads and docs/api, sharing the repository's node_modules. */
function copyOfRepo(): string {
  const dir = join(tmp, `copy${String(++copies)}`);
  for (const f of [...INPUTS, "docs/api"])
    if (existsSync(join(ROOT, f)))
      cpSync(join(ROOT, f), join(dir, f), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  return dir;
}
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
  assert.match(r.summary, /\b[1-9]\d* files?\b/);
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

test("REF-01: docs/api absent is could not check, not a finding or a pass", () => {
  const dir = copyOfRepo();
  rmSync(join(dir, "docs/api"), { recursive: true, force: true });
  const r = check(dir);
  assert.equal(r.code, CANNOT, `${r.summary}\n${r.details.join("\n")}`);
});

test("REF-01: after a change and the rewrite, the check passes and the reference holds the change", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/types.ts",
    "regionLabel: string;",
    "regionName: string;",
  );
  assert.equal(check(dir).code, FINDING, "the change is not a finding first");
  const w = write(dir);
  assert.equal(w.code, PASS, `${w.summary}\n${w.details.join("\n")}`);
  assert.ok(
    readFileSync(join(dir, "docs/api/sveltedt.md"), "utf8").includes(
      "regionName",
    ),
  );
  const r = check(dir);
  assert.equal(r.code, PASS, `${r.summary}\n${r.details.join("\n")}`);
});

/** The text of every entry headed `### <name>` in docs/api/sveltedt.md (a type alias and a const may share the name). */
function entries(index: string, name: string): string {
  const lines = index.split("\n");
  const out: string[] = [];
  let inside = false;
  for (const line of lines) {
    if (/^#{1,3} /.test(line)) inside = line === `### ${name}`;
    if (inside) out.push(line);
  }
  return out.join("\n");
}

const LINKS: [string, string][] = [
  ["DataTable", "[DataTableProps](#datatableprops)"],
  ["Pagination", "[PaginationProps](#paginationprops)"],
];
for (const [component, link] of LINKS)
  test(`REF-02: the entry of ${component} in docs/api/sveltedt.md holds ${link}`, () => {
    const index = readFileSync(join(ROOT, "docs/api/sveltedt.md"), "utf8");
    const entry = entries(index, component);
    assert.ok(
      entry !== "",
      `docs/api/sveltedt.md has no "### ${component}" entry`,
    );
    assert.ok(entry.includes(link), `the entry of ${component} lacks ${link}`);
  });
