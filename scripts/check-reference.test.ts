// REF-01, REF-02 and REF-03 of spec/package.md. REF-01 runs the check on the real repository and on copies of it, each holding
// what the package build reads plus docs/api (check-reference.ts packs and documents the copy, never the repository);
// its rows that change docs/api alone compare a copy of docs/api only with the real pages. REF-02 and the rendering rows of REF-03 read
// the real docs/api; REF-03's finding row runs on a copy.
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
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
import {
  canaryFound,
  check,
  compare,
  cssPage,
  REPORT,
  reportPages,
  wordsPage,
  write,
} from "./check-reference.ts";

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
test("REF-01: the repository's docs/api equals what TypeDoc writes from the packed declarations plus the words and CSS pages, and the pass names the files compared", () => {
  const r = check(ROOT);
  assert.equal(r.code, PASS, `${r.summary}\n${r.details.join("\n")}`);
  assert.deepEqual(
    r.details,
    [...REPORT].sort().map((p) => `docs/api/${p}`),
  );
});

// The first row passes only when the real docs/api holds exactly the pages the check writes (TypeDoc's and REF-05's, REF-06's); the rows that change docs/api
// alone compare a copy of it with those pages, so they need no pack and no TypeDoc run of their own. Read when a row
// runs, so a page missing from the real docs/api fails the first row by name, not the loading of this file
const written = (): ReadonlyMap<string, string> =>
  new Map(REPORT.map((p) => [p, page(ROOT, p)]));
/** A folder holding a copy of the real docs/api only, which is all compare reads. */
function copyOfReference(): string {
  const dir = join(tmp, `copy${String(++copies)}`);
  cpSync(join(ROOT, "docs/api"), join(dir, "docs/api"), { recursive: true });
  return dir;
}

test("REF-01: a file the check does not write, added to docs/api, is a finding naming it and no other file", () => {
  const dir = copyOfReference();
  writeFileSync(join(dir, "docs/api/extra.md"), "# Extra\n");
  const r = compare(written(), dir);
  assertFinding(r);
  assert.deepEqual(named(r), [
    "docs/api/extra.md: extra; the check does not write it",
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
    "docs/api/connection.md: differs from what the check writes",
  ]);
});

test("REF-01: docs/api/connection.md deleted is a finding naming it and no other file", () => {
  const dir = copyOfReference();
  rmSync(join(dir, "docs/api/connection.md"));
  const r = compare(written(), dir);
  assertFinding(r);
  assert.deepEqual(named(r), [
    "docs/api/connection.md: missing; the check writes it",
  ]);
});

test("REF-01: docs/api absent is a finding naming each file the check writes", () => {
  const dir = copyOfReference();
  rmSync(join(dir, "docs/api"), { recursive: true, force: true });
  const r = compare(written(), dir);
  assertFinding(r);
  for (const p of REPORT)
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
  const before = REPORT.map((p) => page(dir, p));
  const w = write(dir);
  assert.equal(w.code, FINDING, `${w.summary}\n${w.details.join("\n")}`);
  assert.deepEqual(
    REPORT.map((p) => page(dir, p)),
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
  // The script runs from a second, unchanged copy: one that ignored --root would check that copy and pass, and its
  // --write would leave the renamed prop out of `dir`
  const runner = copyOfRepo();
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

test("REF-02: the root export names the components DataTable, Pagination and PageSize", () => {
  assert.deepEqual(COMPONENTS, ["DataTable", "Pagination", "PageSize"]);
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

// ---- REF-05: docs/api/words.md, from the packed messages.js's text and its module

/** The pages of a call that must have produced one. */
function pageOf(r: string | Result): string {
  assert.equal(typeof r, "string", `not a page: ${JSON.stringify(r)}`);
  return r as string;
}
/** The body of the `## <heading>` section of a generated page. */
function section(text: string, heading: string): string {
  const m = new RegExp(
    `^## ${heading}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`,
    "m",
  ).exec(text);
  assert.ok(m, `no "## ${heading}" section in:\n${text}`);
  return m[1] ?? "";
}
/** The `key:` of each line that starts one (a word's own lines never start with a bare word and a colon here). */
const keysOf = (body: string): string[] =>
  [...body.matchAll(/^(\w+): /gm)].map((m) => m[1] ?? "");

const count = (n: number): string => `${n} ${n === 1 ? "row" : "rows"}`;
const SOURCE = [
  'import { x } from "./x.js";',
  'const number = new Intl.NumberFormat("en-US");',
  "const unit = (n) => `${number.format(n)} rows`;",
  "export const defaultMessages = {};",
  "export function merge() {}",
  "export { unit as shown };",
].join("\n");
const wordsOf = (
  messages: Record<string, unknown>,
): Record<string, unknown> => ({
  defaultMessages: messages,
  defaultPagerMessages: { next: "Next" },
  defaultPageSizeMessages: { label: "Rows per page" },
});
const DEFAULTS = {
  search: "Search",
  quote: 'say "hi"',
  count,
  cancel: "Cancel",
};

// @spec("REF-05")
test("REF-05: the page shows each map's keys in alphabetical order, a text as a JSON string and a function as its source, and the not-exported declarations", () => {
  const text = pageOf(wordsPage(SOURCE, wordsOf(DEFAULTS)));
  assert.match(text, /^# Default words$/m);
  const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings, ["Shared", "DataTable", "Pagination", "PageSize"]);
  const table = section(text, "DataTable");
  assert.deepEqual(keysOf(table), ["cancel", "count", "quote", "search"]);
  assert.ok(table.includes('cancel: "Cancel"'), table);
  assert.ok(table.includes('quote: "say \\"hi\\""'), table);
  assert.ok(table.includes(`count: ${String(count)}`), table);
  assert.ok(section(text, "Pagination").includes('next: "Next"'));
  assert.ok(section(text, "PageSize").includes('label: "Rows per page"'));
  const shared = section(text, "Shared");
  assert.ok(
    shared.includes('const number = new Intl.NumberFormat("en-US");'),
    shared,
  );
  assert.ok(shared.includes("const unit = (n) =>"), shared);
  for (const exported of ["import", "defaultMessages", "merge", "shown"])
    assert.ok(!shared.includes(exported), `${exported} in:\n${shared}`);
});

// @spec("REF-05")
test("REF-05: the locale of a shared declaration changed gives another page, a key moved inside its map the same page", () => {
  const base = pageOf(wordsPage(SOURCE, wordsOf(DEFAULTS)));
  const swapped = {
    cancel: "Cancel",
    count,
    quote: 'say "hi"',
    search: "Search",
  };
  assert.equal(pageOf(wordsPage(SOURCE, wordsOf(swapped))), base);
  const german = pageOf(
    wordsPage(SOURCE.replace("en-US", "de-DE"), wordsOf(DEFAULTS)),
  );
  assert.ok(section(german, "Shared").includes('NumberFormat("de-DE")'));
  assert.equal(german.replace("de-DE", "en-US"), base);
});

// ---- REF-06: docs/api/css.md, from the packed stylesheet and markup

const STYLES = [
  ".sdt-table { border: 1px solid var(--sdt-border, red); }",
  ".sdt-cell { color: var(--sdt-text, inherit); padding: var(--sdt-border, 0); }",
  ".sdt-a { color: var(--sdt-accent, blue); }",
].join("\n");
const MARKUP = {
  "DataTable.svelte":
    '<script lang="ts"></script>\n<table class="sdt sdt-table"><thead><tr><th class={["sdt-th", end && "sdt-end"]}></th></tr></thead><tbody><tr class="sdt-row"><td class="sdt-cell"></td><th class="sdt-cell" scope="row"></th></tr></tbody></table>',
  "parts/Pager.svelte":
    '<script lang="ts"></script>\n<nav class="sdt-pager"></nav>',
};
/** The elements cell of each row of the public classes table, by class. */
function classRows(text: string): [string, string][] {
  const body = section(text, "Public classes");
  return body
    .split("\n")
    .filter(
      (l) =>
        l.startsWith("|") && !/^\|[\s-|]+\|$/.test(l) && !/^\| Class /.test(l),
    )
    .map((l): [string, string] => {
      const [cls, elements] = l
        .split("|")
        .slice(1, 3)
        .map((c) => c.trim());
      return [(cls ?? "").replaceAll("`", ""), elements ?? ""];
    });
}

// @spec("REF-06")
test("REF-06: the page lists the tokens read once each in alphabetical order", () => {
  const body = section(pageOf(cssPage(STYLES, MARKUP)), "Tokens");
  assert.deepEqual(
    [...body.matchAll(/^- `(--sdt-[\w-]+)`$/gm)].map((m) => m[1]),
    ["--sdt-accent", "--sdt-border", "--sdt-text"],
  );
});

// @spec("REF-06")
test("REF-06: each public class is a row in PRD-K3's order with its elements sorted, none for one no element writes, and an internal class is absent", () => {
  const text = pageOf(cssPage(STYLES, MARKUP));
  assert.deepEqual(classRows(text), [
    ["sdt", "`table`"],
    ["sdt-table", "`table`"],
    ["sdt-head-row", "none"],
    ["sdt-th", "`th`"],
    ["sdt-row", "`tr`"],
    ["sdt-cell", "`td`, `th`"],
    ["sdt-pager", "`nav`"],
  ]);
  assert.ok(!text.includes("sdt-end"), "an internal class is on the page");
});

// @spec("REF-06")
test("REF-06: an internal class renamed gives the same page, a public class moved to another element another", () => {
  const base = pageOf(cssPage(STYLES, MARKUP));
  const renamed = Object.fromEntries(
    Object.entries(MARKUP).map(([f, t]) => [
      f,
      t.replaceAll("sdt-end", "sdt-last"),
    ]),
  );
  assert.equal(pageOf(cssPage(STYLES, renamed)), base);
  const moved = {
    ...MARKUP,
    "parts/Pager.svelte": MARKUP["parts/Pager.svelte"].replaceAll("nav", "div"),
  };
  assert.deepEqual(
    classRows(pageOf(cssPage(STYLES, moved))).find(([c]) => c === "sdt-pager"),
    ["sdt-pager", "`div`"],
  );
});

// @spec("REF-06")
test("REF-06: the canary finds the public classes renamed in markup that writes them, sdt-th renamed for real included, and not in markup that writes none", () => {
  const found = (markup: Record<string, string>): boolean =>
    canaryFound(STYLES, markup, pageOf(cssPage(STYLES, markup)));
  assert.equal(found(MARKUP), true);
  const renamedTh = Object.fromEntries(
    Object.entries(MARKUP).map(([f, t]) => [
      f,
      t.replaceAll("sdt-th", "sdt-tx"),
    ]),
  );
  assert.equal(found(renamedTh), true);
  assert.equal(
    found({
      "A.svelte": '<script lang="ts"></script>\n<div class="sdt-end"></div>',
    }),
    false,
  );
});

// ---- the unpacked package the report pages are read from (no pack: a planted dist/)
const MESSAGES_JS = [
  'const number = new Intl.NumberFormat("en-US");',
  'export const defaultMessages = { cancel: "Cancel" };',
  'export const defaultPagerMessages = { next: "Next" };',
  'export const defaultPageSizeMessages = { label: "Rows" };',
].join("\n");
let packages = 0;
/** A planted unpacked package: dist/ holding the given files (path to text, or null for absent). */
function plantedPackage(files: Record<string, string | null>): string {
  const pkg = join(tmp, `package${String(++packages)}`);
  const all: Record<string, string | null> = {
    "styles.css": STYLES,
    "messages.js": MESSAGES_JS,
    ...MARKUP,
    ...files,
  };
  mkdirSync(join(pkg, "dist", "parts"), { recursive: true });
  writeFileSync(join(pkg, "package.json"), '{ "type": "module" }');
  for (const [f, text] of Object.entries(all))
    if (text !== null) writeFileSync(join(pkg, "dist", f), text);
  return pkg;
}

// @spec("REF-05")
test("REF-05: the report pages of an unpacked package hold words.md, with its loaded words", () => {
  const pages = reportPages(plantedPackage({}));
  assert.ok(pages instanceof Map, JSON.stringify(pages));
  assert.deepEqual([...pages.keys()], ["words.md", "css.md"]);
  assert.ok(pages.get("words.md")?.includes('cancel: "Cancel"'));
});

// @spec("REF-06")
test("REF-06: the report pages of an unpacked package hold css.md, read from its stylesheet and markup", () => {
  const pages = reportPages(plantedPackage({}));
  assert.ok(pages instanceof Map, JSON.stringify(pages));
  assert.equal(pages.get("css.md"), cssPage(STYLES, MARKUP));
});

// ---- the cases that could not be checked (REF-05, REF-06), each with the words its summary names
const noPublic = Object.fromEntries(
  Object.keys(MARKUP).map((f) => [
    f,
    '<script lang="ts"></script>\n<b class="sdt-end"></b>',
  ]),
);
const COULD_NOT: readonly [
  string,
  RegExp,
  () => string | Result | Map<string, string>,
][] = [
  [
    "REF-05: a map missing",
    /defaultPageSizeMessages/,
    () =>
      wordsPage(SOURCE, {
        defaultMessages: DEFAULTS,
        defaultPagerMessages: { next: "Next" },
      }),
  ],
  [
    "REF-05: a map empty",
    /defaultMessages has no key/,
    () => wordsPage(SOURCE, wordsOf({})),
  ],
  [
    "REF-05: a map that is an array",
    /defaultMessages/,
    () => wordsPage(SOURCE, { ...wordsOf({}), defaultMessages: ["Cancel"] }),
  ],
  [
    "REF-05: a value neither a text nor a function",
    /cancel is a number/,
    () => wordsPage(SOURCE, wordsOf({ cancel: 5 })),
  ],
  [
    "REF-05: no dist/messages.js",
    /dist\/messages\.js/,
    () => reportPages(plantedPackage({ "messages.js": null })),
  ],
  [
    "REF-05: a dist/messages.js that does not load",
    /did not load: boom/,
    () =>
      reportPages(
        plantedPackage({ "messages.js": 'throw new Error("boom");' }),
      ),
  ],
  [
    "REF-06: no stylesheet in the tarball",
    /dist\/styles\.css/,
    () => reportPages(plantedPackage({ "styles.css": null })),
  ],
  [
    "REF-06: no --sdt-* name read",
    /0 --sdt-\* names/,
    () =>
      reportPages(plantedPackage({ "styles.css": ".sdt-a { color: red; }" })),
  ],
  [
    "REF-06: no .svelte file",
    /0 \.svelte files/,
    () =>
      reportPages(
        plantedPackage(
          Object.fromEntries(Object.keys(MARKUP).map((f) => [f, null])),
        ),
      ),
  ],
  [
    "REF-06: the canary not found (no public class written)",
    /canary/,
    () => reportPages(plantedPackage(noPublic)),
  ],
];
/** A could-not-check result whose summary names `says`, and no page written. */
function assertCouldNot(
  r: string | Result | Map<string, string>,
  says: RegExp,
): void {
  assert.notEqual(typeof r, "string", "a page was written");
  assert.ok(!(r instanceof Map), "the pages were written");
  assert.equal((r as Result).code, CANNOT);
  assert.match((r as Result).summary, says);
}
// @spec("REF-05")
for (const [name, says, call] of COULD_NOT.filter(([n]) =>
  n.startsWith("REF-05:"),
))
  test(`${name} could not check`, () => assertCouldNot(call(), says));
// @spec("REF-06")
for (const [name, says, call] of COULD_NOT.filter(([n]) =>
  n.startsWith("REF-06:"),
))
  test(`${name} could not check`, () => assertCouldNot(call(), says));

// ---- the check on copies (pack)

// @spec("REF-05")
test("REF-05: a word changed is a finding naming words.md and no other file, and --write then passes with the new word", () => {
  const dir = copyOfRepo();
  change(dir, "src/lib/messages.ts", 'cancel: "Cancel"', 'cancel: "Stop"');
  const r = check(dir);
  assertFinding(r);
  const files = named(r).map((d) => /docs\/api\/[\w.-]+/.exec(d)?.[0]);
  assert.deepEqual([...new Set(files)], ["docs/api/words.md"]);
  const w = write(dir);
  assert.equal(w.code, PASS, `${w.summary}\n${w.details.join("\n")}`);
  assert.ok(page(dir, "words.md").includes('cancel: "Stop"'));
});

// @spec("REF-06")
test("REF-06: a token, a public class's element and sdt-th's name changed is a finding naming css.md and no other file, and --write then passes with the new rows", () => {
  const dir = copyOfRepo();
  change(
    dir,
    "src/lib/styles.css",
    "var(--sdt-border, color-mix(in srgb, CanvasText 15%, Canvas));",
    "var(--sdt-border, var(--sdt-fresh, red));",
  );
  change(
    dir,
    "src/lib/Pagination.svelte",
    '<nav class="sdt-pager"',
    '<div class="sdt-pager"',
  );
  change(dir, "src/lib/Pagination.svelte", "</nav>", "</div>");
  // sdt-th renamed for real: the compare's finding, not a canary failure
  for (let i = 0; i < 2; i++)
    change(
      dir,
      "src/lib/DataTable.svelte",
      '"sdt-th sdt-control"',
      '"sdt-header sdt-control"',
    );
  change(dir, "src/lib/parts/HeaderCell.svelte", '"sdt-th",', '"sdt-header",');
  const r = check(dir);
  assertFinding(r);
  const files = named(r).map((d) => /docs\/api\/[\w.-]+/.exec(d)?.[0]);
  assert.deepEqual([...new Set(files)], ["docs/api/css.md"]);
  const w = write(dir);
  assert.equal(w.code, PASS, `${w.summary}\n${w.details.join("\n")}`);
  assert.ok(page(dir, "css.md").includes("--sdt-fresh"));
  assert.ok(page(dir, "css.md").includes("| `sdt-pager` | `div` |"));
  assert.ok(page(dir, "css.md").includes("| `sdt-th` | none |"));
});
