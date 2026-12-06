// REF-01, REF-02 and REF-03 of spec/package.md. REF-01 runs the check on the real repository and on copies of it, each holding
// what the package build reads plus docs/api (check-reference.ts packs and documents the copy, never the repository);
// its rows that change docs/api alone compare a copy with the real pages. REF-02 and the rendering rows of REF-03 read
// the real docs/api; REF-03's finding row runs on a copy.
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
import { check, compare, PAGES, write } from "./check-reference.ts";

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

// @spec("REF-01")
test("REF-01: the repository's docs/api equals what TypeDoc writes from the packed declarations, and the pass names the files compared", () => {
  const r = check(ROOT);
  assert.equal(r.code, PASS, `${r.summary}\n${r.details.join("\n")}`);
  assert.deepEqual(
    r.details,
    PAGES.map((p) => `docs/api/${p}`),
  );
});

// The first row passes only when the real docs/api holds exactly the pages TypeDoc writes; the rows that change docs/api
// alone compare a copy of it with those pages, so they need no pack and no TypeDoc run of their own. Read when a row
// runs, so a page missing from the real docs/api fails the first row by name, not the loading of this file
const written = (): ReadonlyMap<string, string> =>
  new Map(PAGES.map((p) => [p, page(ROOT, p)]));
/** A folder holding a copy of the real docs/api only, which is all compare reads. */
function copyOfReference(): string {
  const dir = join(tmp, `copy${String(++copies)}`);
  cpSync(join(ROOT, "docs/api"), join(dir, "docs/api"), { recursive: true });
  return dir;
}

test("REF-01: a file TypeDoc does not write, added to docs/api, is a finding naming it and no other file", () => {
  const dir = copyOfReference();
  writeFileSync(join(dir, "docs/api/extra.md"), "# Extra\n");
  const r = compare(written(), dir);
  assertFinding(r);
  assert.deepEqual(named(r), [
    "docs/api/extra.md: extra; typedoc does not write it",
  ]);
});

test("REF-01: one byte added to docs/api/connection.md is a finding naming it and no other file", () => {
  const dir = copyOfReference();
  writeFileSync(
    join(dir, "docs/api/connection.md"),
    `${page(dir, "connection.md")} `,
  );
  const r = compare(written(), dir);
  assertFinding(r);
  assert.deepEqual(named(r), [
    "docs/api/connection.md: differs from what typedoc writes",
  ]);
});

test("REF-01: docs/api/connection.md deleted is a finding naming it and no other file", () => {
  const dir = copyOfReference();
  rmSync(join(dir, "docs/api/connection.md"));
  const r = compare(written(), dir);
  assertFinding(r);
  assert.deepEqual(named(r), [
    "docs/api/connection.md: missing; typedoc writes it",
  ]);
});

test("REF-01: docs/api absent is a finding naming each file TypeDoc writes", () => {
  const dir = copyOfReference();
  rmSync(join(dir, "docs/api"), { recursive: true, force: true });
  const r = compare(written(), dir);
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

test("REF-01: on the command line, a prop renamed with docs/api/ changed exits 1; --write rewrites only the --root it is given and leaves no stale file; then the check exits 0", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/types.ts",
    "regionLabel: string;",
    "regionName: string;",
  );
  writeFileSync(join(dir, "docs/api/extra.md"), "# Extra\n");
  rmSync(join(dir, "docs/api/connection.md"));
  // The script runs from a second copy: one that ignored --root would check that copy, which passes, and rewrite it
  const runner = copyOfRepo();
  const own = PAGES.map((p) => page(runner, p));
  const cli = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(runner, "scripts/check-reference.ts"), ...args],
      { cwd: tmp, encoding: "utf8", env: childEnv() },
    );
  const c = cli("--root", dir);
  assert.equal(c.status, FINDING, c.stdout + c.stderr);
  assert.match(c.stdout + c.stderr, /docs\/api\/sveltedt\.md/);
  const w = cli("--write", "--root", dir);
  assert.equal(w.status, PASS, w.stdout + w.stderr);
  assert.ok(page(dir, "sveltedt.md").includes("regionName"));
  assert.ok(!existsSync(join(dir, "docs/api/extra.md")), "extra.md is left");
  assert.ok(existsSync(join(dir, "docs/api/connection.md")));
  assert.deepEqual(
    PAGES.map((p) => page(runner, p)),
    own,
  );
  const p = cli("--root", dir);
  assert.equal(p.status, PASS, p.stdout + p.stderr);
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
// @spec("REF-02")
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

// ---- REF-03: every export and every member TypeDoc's validation.notDocumented reads carries a description

/** The index of the first line from `from` whose text, trimmed, is `member`; the row would test nothing without one. */
function lineOf(
  lines: readonly string[],
  file: string,
  member: string,
  from: number,
): number {
  const at = lines.findIndex((l, i) => i >= from && l.trim() === member);
  assert.ok(at >= 0, `${file} has no line "${member}" after line ${from}`);
  return at;
}
/** The first index of a line holding `anchor` (0 for none given). */
function startOf(
  lines: readonly string[],
  file: string,
  anchor: string | undefined,
): number {
  if (anchor === undefined) return 0;
  const at = lines.findIndex((l) => l.includes(anchor));
  assert.ok(at >= 0, `${file} has no line holding "${anchor}"`);
  return at;
}
/**
 * Replace the `/** ... *\/` block directly above the first line `member` (trimmed) that follows the first line holding
 * `anchor` by `instead` (nothing: the description is removed). A member with no such block above it fails here, so a
 * row can never test an undescribed member that was undescribed to begin with.
 */
function undescribe(
  dir: string,
  file: string,
  member: string,
  anchor?: string,
  instead: readonly string[] = [],
): void {
  const lines = readFileSync(join(dir, file), "utf8").split("\n");
  const at = lineOf(lines, file, member, startOf(lines, file, anchor));
  const end = at - 1;
  assert.ok(
    (lines[end] ?? "").trim().endsWith("*/"),
    `${file}: no /** */ description directly above "${member}"`,
  );
  let begin = end;
  while (begin >= 0 && !(lines[begin] ?? "").includes("/**")) begin--;
  assert.ok(begin >= 0, `${file}: the comment above "${member}" opens no /**`);
  const indent = /^\s*/.exec(lines[at] ?? "")?.[0] ?? "";
  lines.splice(begin, at - begin, ...instead.map((l) => indent + l));
  writeFileSync(join(dir, file), lines.join("\n"));
}
const TYPES = "src/lib/types.ts";
const CONNECTION_TYPES = "src/lib/connection/types.ts";
const PROPS = "export interface DataTableProps<Row>";
const MESSAGES = "export interface DataTableMessages";
const COLUMN_ENTRY = "export interface ConnectionColumn";
/** The lines of the finding that TypeDoc's notDocumented validation wrote. */
const undescribed = (r: Result): string[] =>
  r.details.filter((d) => d.includes("does not have any documentation"));
/** Some undescribed-member line of the finding names `name`. */
function assertNames(r: Result, name: string): void {
  assert.ok(
    undescribed(r).some((d) => d.includes(name)),
    `no line about an undescribed member names ${name}:\n${r.details.join("\n")}`,
  );
}

// @spec("REF-03")
test("REF-03: ten members undescribed, one of them by a // comment, one a snippet argument's member and one an export, is a finding naming all ten and the count", () => {
  const dir = copyOfRepo();
  // [file, the line after which the member is looked for, the member's line, the name the finding gives it, the
  // lines written instead of its description]
  const members: readonly (readonly [
    string,
    string | undefined,
    string,
    string,
    (readonly string[])?,
  ])[] = [
    // Not `rows`: DataTableQueryProps picks it, so its description would be missing twice
    [
      TYPES,
      PROPS,
      "getRowId: (context: { readonly row: Row }) => string | number;",
      "DataTableProps.getRowId",
    ],
    [
      TYPES,
      PROPS,
      "columns: readonly DataTableColumn<Row>[];",
      "DataTableProps.columns",
    ],
    [TYPES, PROPS, "caption: string;", "DataTableProps.caption"],
    [TYPES, PROPS, "status?: DataTableStatus;", "DataTableProps.status"],
    [
      TYPES,
      PROPS,
      "onsort?: (next: DataTableSortEntry[]) => void;",
      "DataTableProps.onsort",
      ["// Called with the whole next order on a sort press"],
    ],
    [TYPES, MESSAGES, "readonly loading: string;", "DataTableMessages.loading"],
    // The `row` of the `cell` snippet's argument (not the `row` of `value`'s context), in the first arm
    [
      TYPES,
      "readonly cell?: Snippet<",
      "readonly row: Row;",
      "DataTableColumn.__type.cell.__type.row",
    ],
    [
      CONNECTION_TYPES,
      COLUMN_ENTRY,
      "readonly data: string;",
      "ConnectionColumn.data",
    ],
    [
      CONNECTION_TYPES,
      COLUMN_ENTRY,
      "readonly name?: string;",
      "ConnectionColumn.name",
    ],
    [
      "src/lib/connection/connection.svelte.ts",
      undefined,
      "export function createConnection<Row = unknown>(",
      "createConnection",
    ],
  ];
  assert.equal(members.length, 10);
  for (const [file, anchor, line, , instead] of members)
    undescribe(dir, file, line, anchor, instead);
  const r = check(dir);
  assertFinding(r);
  for (const [, , , name] of members) assertNames(r, name);
  assert.equal(undescribed(r).length, 10, r.details.join("\n"));
  assert.ok(
    r.details.some((l) => /Found 0 errors and 10 warnings$/.test(l)),
    `no line names the count 10: ${r.summary}\n${r.details.join("\n")}`,
  );
});

/** The prose of an entry: its lines outside code blocks, headings and the quoted (`>`) type expressions. */
function prose(entry: string): string {
  let fenced = false;
  return entry
    .split("\n")
    .filter((l) => {
      if (l.startsWith("```")) fenced = !fenced;
      return !fenced && !l.startsWith("```") && !/^(#|>)/.test(l);
    })
    .join("\n");
}
test("REF-03: the real docs/api/sveltedt.md entry of DataTableColumn describes value and cell in prose", () => {
  const found = entries(page(ROOT, "sveltedt.md"), "DataTableColumn");
  assert.equal(found.length, 1, "no single ### DataTableColumn entry");
  const text = prose(found[0] ?? "");
  // One list item per member, its name then a description: a mention in a sentence is not a description
  for (const name of ["value", "cell"])
    assert.match(
      text,
      new RegExp(`^- \`${name}[^\`]*\`: \\S`, "m"),
      `the prose of the entry has no list item describing \`${name}\`:\n${text}`,
    );
  assert.match(
    text,
    /^- `cell`: .*`row`.*`column`/m,
    "the cell item does not describe its argument's row and column",
  );
});
test("REF-03: the real docs/api/connection.md entry of ConnectionRequest describes each field of a columns entry", () => {
  const found = entries(page(ROOT, "connection.md"), "ConnectionRequest");
  assert.equal(found.length, 1, "no single ### ConnectionRequest entry");
  // The text of the `columns` member: from its heading to the next member's
  const member = /^##### columns\n([\s\S]*?)(?=^##### |$(?![\s\S]))/m.exec(
    found[0] ?? "",
  );
  const text = prose(member?.[1] ?? "");
  for (const name of ["data", "name", "searchable", "orderable", "search"])
    assert.match(
      text,
      new RegExp(`\`${name}\``),
      `the columns member's description does not name \`${name}\`:\n${text}`,
    );
});
