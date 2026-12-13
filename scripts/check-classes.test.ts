// Tests for check-classes.ts (THEME-08). analyse() is a pure function of a map of paths to text, so the forms are
// called directly; the step's exit codes are run once each through the script, the rest through check() on fixture
// git repositories. The messages are not asserted (wording is the script's), the file and the line are.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { analyse, CANARIES, check, writtenClasses } from "./check-classes.ts";
import { HERE } from "./gate-step.ts";

const component = (markup: string, script = ""): string =>
  `<script lang="ts">${script}</script>\n${markup}\n`; // the markup is line 2
const BASE: Record<string, string> = {
  "src/lib/Base.svelte": component('<td class="sdt-x"></td>'),
};
const findings = (files: Record<string, string>) => analyse(files).findings;
/** The findings of one component holding `markup` (and `script`), next to a passing one. */
const inComponent = (markup: string, script = "") =>
  findings({ ...BASE, "src/lib/A.svelte": component(markup, script) });

test("THEME-08: the canary table holds the statement's rows and results", () => {
  assert.deepEqual(
    CANARIES.map((c) => [c.row, c.found]),
    [
      ['<td class="app-x"></td>', true],
      ["<td class={`x-${kind}`}></td>", true],
      ['<td class={["sdt-cell", "app-x"]}></td>', true],
      ['<td class={{ "app-x": on }}></td>', true],
      ['<td class={["sdt-cell", end && "sdt-end", column.class]}></td>', false],
      ['<tr class={["sdt-row", rowClass?.({ row })]}></tr>', false],
      ['export const stripe = "app-x"; in src/lib/classes.ts', true],
      ["const c = rowClass({ row }); then <tr class={c}>", true],
    ],
  );
});

// ---- names imported from src/lib/classes.ts
const CLASSES = 'export const stripe = "sdt-stripe";\n';
test("a name imported from classes.ts passes, from a component and from parts/", () => {
  assert.deepEqual(
    findings({
      "src/lib/classes.ts": CLASSES,
      "src/lib/A.svelte": component(
        "<tr class={[stripe]}></tr>",
        'import { stripe } from "./classes.js";',
      ),
      "src/lib/parts/B.svelte": component(
        "<tr class={[stripe]}></tr>",
        'import { stripe } from "../classes.js";',
      ),
    }),
    [],
  );
});
test("an import alias records the local name: the alias passes, the original name does not", () => {
  const files = (use: string) => ({
    "src/lib/classes.ts": CLASSES,
    "src/lib/A.svelte": component(
      `<tr class={[${use}]}></tr>`,
      'import { stripe as s } from "./classes.js";',
    ),
  });
  assert.deepEqual(findings(files("s")), []);
  assert.equal(findings(files("stripe")).length, 1);
});
test("a name imported from another module is a finding", () => {
  assert.equal(
    inComponent(
      "<tr class={[stripe]}></tr>",
      'import { stripe } from "./other.js";',
    ).length,
    1,
  );
});
test("a member of a namespace import of classes.ts is a finding", () => {
  assert.equal(
    inComponent(
      "<tr class={[c.stripe]}></tr>",
      'import * as c from "./classes.js";',
    ).length,
    1,
  );
});

// ---- classes.ts
test("classes.ts: an sdt string and a template without a substitution pass", () => {
  assert.deepEqual(
    findings({
      "src/lib/classes.ts":
        'export const a = "sdt sdt-a";\nexport const b = `sdt-b`;\n',
    }),
    [],
  );
});
test("classes.ts: a template with a substitution cannot be read and is a finding, with its line", () => {
  assert.deepEqual(
    findings({
      "src/lib/classes.ts":
        'const k = "sdt-a";\nexport const t = `sdt-${k}`;\n',
    }).map((f) => [f.file, f.line]),
    [["src/lib/classes.ts", 2]],
  );
});
test("classes.ts: an import or a re-export is a finding (its values are not read)", () => {
  for (const line of [
    'import { y } from "./other.ts";',
    'export { w } from "./w.ts";',
    'export * from "./w.ts";',
  ])
    assert.equal(
      findings({ "src/lib/classes.ts": `${line}\n` }).length,
      1,
      line,
    );
});

// ---- the forms of a class attribute
test("a hook prop in an array passes: headerClass, column?.class, props.rowClass?.() and cellClass()", () => {
  assert.deepEqual(
    inComponent(
      '<th class={["sdt-h", column.headerClass, column?.class, props.rowClass?.({ row }), cellClass({ row })]}></th>',
    ),
    [],
  );
});
test("a condition with a string literal passes, and its literal is checked", () => {
  assert.deepEqual(inComponent('<td class={[on && "sdt-on"]}></td>'), []);
  assert.equal(inComponent('<td class={[on && "app-on"]}></td>').length, 1);
});
test("a string literal in an expression passes, and is checked", () => {
  assert.deepEqual(inComponent('<td class={"sdt-x"}></td>'), []);
  assert.equal(inComponent('<td class={"app-x"}></td>').length, 1);
});
// Forms THEME-08 does not list, each in an array (or as the whole value where said): each must be a finding
for (const form of [
  "column.style",
  "o.class",
  "column['class']",
  "foo()",
  "o.rowClass({ row })",
  "o.cellClass({ row })",
  "rowClass",
  'on ? "sdt-a" : "sdt-b"',
  'on || "sdt-x"',
  "on && column.class",
  "...xs",
  ", ",
  '["sdt-x"]',
  "`sdt-x`",
])
  test(`a form THEME-08 does not list is a finding: [${form}]`, () => {
    assert.ok(inComponent(`<td class={[${form}]}></td>`).length > 0);
  });
test("a class attribute inside a block, a snippet or a child's content is read", () => {
  const nested = [
    '{#if on}<td class="app-x"></td>{/if}',
    '{#each rows as row}<td class="app-x"></td>{/each}',
    '{#snippet s()}<td class="app-x"></td>{/snippet}',
    '<Inner><td class="app-x"></td></Inner>',
    '<svelte:element this="tr"><td class="app-x"></td></svelte:element>',
  ];
  for (const markup of nested)
    assert.equal(inComponent(markup).length, 1, markup);
  assert.equal(analyse({ "src/lib/A.svelte": component(nested[0]) }).read, 1);
});
test("a class: directive is read: an sdt name passes, another is a finding", () => {
  assert.deepEqual(inComponent("<td class:sdt-on={on}></td>"), []);
  assert.equal(inComponent("<td class:app-on={on}></td>").length, 1);
});
test("column.class outside an array is a finding", () => {
  assert.equal(inComponent("<td class={column.class}></td>").length, 1);
});
test("a boolean class, a mixed text and tag, and an upper-case CLASS are findings", () => {
  assert.equal(inComponent("<td class></td>").length, 1);
  assert.equal(inComponent('<td class="sdt-{x}"></td>').length, 1);
  assert.equal(inComponent('<td CLASS="app-x"></td>').length, 1);
});
test("sdt and sdt-* pass, a name that only starts with sdt is a finding", () => {
  assert.deepEqual(inComponent('<td class="sdt"></td>'), []);
  assert.deepEqual(inComponent('<td class="sdt-a sdt-b"></td>'), []);
  assert.equal(inComponent('<td class="sdtx"></td>').length, 1);
  assert.equal(inComponent('<td class="sdt-a app-b"></td>').length, 1);
});
test("a finding names the file and the line", () => {
  assert.deepEqual(
    findings({
      ...BASE,
      "src/lib/parts/A.svelte": `<script lang="ts"></script>\n<p></p>\n<td class="app-x"></td>\n`,
    }).map((f) => [f.file, f.line]),
    [["src/lib/parts/A.svelte", 3]],
  );
});
test("the class attributes read are counted, on elements, svelte:element and components, in every component", () => {
  assert.equal(
    analyse({
      "src/lib/A.svelte": component(
        '<td class="sdt-a"></td><svelte:element this="td" class="sdt-b"></svelte:element><Inner class="sdt-c" />',
      ),
      "src/lib/parts/B.svelte": component(
        "<td class={[on && 'sdt-d']}></td><p></p>",
      ),
    }).read,
    4,
  );
});

// ---- the step over a repository: a fixture is a git repository holding the files the step reads
const tmp = mkdtempSync(join(tmpdir(), "check-classes-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function fixture(files: Record<string, string>): string {
  const root = join(tmp, `repo${n++}`);
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  return root;
}
const run = (root: string): { status: number | null; out: string } => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-classes.ts"), "--root", root],
    { encoding: "utf8" },
  );
  return { status: r.status, out: r.stdout };
};

test("the step passes on a component of sdt classes with no classes.ts tracked, exit 0, and says how many class attributes it read", () => {
  const r = run(fixture(BASE));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^PASS check-classes: .*1 class attribute\(s\) read/m);
});
test("the step exits 1 and lists the finding with its file when a class is not sdt", () => {
  const r = run(
    fixture({
      ...BASE,
      "src/lib/A.svelte": component('<td class="app-x"></td>'),
    }),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /src\/lib\/A\.svelte/);
});
test("the step exits 3, could not check, when it read 0 class attributes", () => {
  const r = run(fixture({ "src/lib/A.svelte": component("<td></td>") }));
  assert.equal(r.status, 3, r.out);
  assert.match(
    r.out,
    /^COULD NOT CHECK check-classes: 0 class attribute\(s\) read/m,
  );
});
// The canary rows run in the step (check), not as tests of their own (#475)
test("a canary row that misses its stated result is could not check, and is named", () => {
  const row = "a planted row whose stated result is wrong";
  for (const found of [true, false]) {
    CANARIES.push({
      ...CANARIES.find((c) => c.found === found)!,
      row,
      found: !found,
    });
    try {
      const r = check(fixture(BASE));
      assert.equal(r.code, 3, r.summary);
      assert.deepEqual(r.details, [`THEME-08: ${row}`]);
    } finally {
      CANARIES.pop();
    }
  }
});
test("a tracked classes.ts holding a non-sdt string is a finding of the step", () => {
  const r = check(
    fixture({
      ...BASE,
      "src/lib/classes.ts": 'export const stripe = "app-x";\n',
    }),
  );
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /src\/lib\/classes\.ts/);
});
test("a folder that is not a git repository cannot be checked", () => {
  assert.equal(check(join(tmp, "not-a-repository")).code, 3);
});
test("an unknown argument is a usage error, exit 2", () => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-classes.ts"), "--nope"],
    {
      encoding: "utf8",
    },
  );
  assert.equal(r.status, 2);
});

// ---- writtenClasses (REF-06): each sdt class the markup writes, with the elements that carry it
/** The map as sorted [class, elements] pairs. */
const written = (files: Record<string, string>): [string, string[]][] =>
  [...writtenClasses(files)]
    .map(([name, owners]): [string, string[]] => [name, [...owners].sort()])
    .sort(([a], [b]) => a.localeCompare(b));

// @spec("REF-06")
test("REF-06: a class is listed with every element that writes it, in each form of the attribute and in every file", () => {
  assert.deepEqual(
    written({
      "A.svelte": component(
        [
          '<table class="sdt sdt-table">',
          '<th class={["sdt-th", end && "sdt-end", column.class]}></th>',
          '<td class={"sdt-cell"} class:sdt-active={on}></td>',
          "</table>",
        ].join("\n"),
      ),
      "parts/B.svelte": component(
        '<td class="sdt-cell sdt-control"></td><th class="sdt-th"></th>',
      ),
    }),
    [
      ["sdt", ["table"]],
      ["sdt-active", ["td"]],
      ["sdt-cell", ["td"]],
      ["sdt-control", ["td"]],
      ["sdt-end", ["th"]],
      ["sdt-table", ["table"]],
      ["sdt-th", ["th"]],
    ],
  );
});

// @spec("REF-06")
test("REF-06: a hook value and a class that is not sdt-* are not listed", () => {
  assert.deepEqual(
    written({
      "A.svelte": component(
        '<tr class={["sdt-row", rowClass?.({ row })]}></tr><td class="app-x {column.class}"></td>',
      ),
    }),
    [["sdt-row", ["tr"]]],
  );
});
