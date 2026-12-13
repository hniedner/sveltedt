// Tests for trace.ts. The statement and marker readers are pure, so they are called directly; the step itself is
// run through check-repo.ts on a fixture repository, as check-repo.test.ts does.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { baseCommit, GATE_VARS, isResult } from "./gate-step.ts";
// `fingerprint` (#508) is read as a member, so its absence failed the rows, not the load
import * as gateStep from "./gate-step.ts";
import {
  gateProven,
  judgeResults,
  parsePrd,
  parseSpec,
  PROVES,
  readMarkers,
  traceSources,
} from "./trace.ts";

/** One spec file with a statement; each part can be replaced to plant a change. */
function spec({
  statement = "A table MUST show rows.",
  example = "| a | 1 |",
  reason = "- Reason: so a reader sees them.",
  layer = "- Layer: component.",
  traces = "- Traces: PRD-A1.",
} = {}): string {
  return `# Spec\n\n**TST-01** ${statement}\n\n${example}\n\n${reason}\n${layer}\n${traces}\n`;
}

test("trace: a statement is read with its id, file and line", () => {
  const [s] = parseSpec("spec/a.md", spec()).statements;
  assert.deepEqual([s.id, s.file, s.line], ["TST-01", "spec/a.md", 3]);
});
test("trace: a statement without a Reason line is a problem naming it, and does not swallow the next statement", () => {
  const text = `${spec({ reason: "" })}\n**TST-02** Next MUST work.\n- Reason: r.\n- Layer: unit.\n`;
  const r = parseSpec("spec/a.md", text);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /spec\/a\.md:3: TST-01: no "- Reason:" line/);
  assert.equal(r.statements[1].id, "TST-02");
});
test("trace: a heading-like line inside a code fence does not end the statement", () => {
  const fenced = spec({ example: "```\n# code\n```" });
  assert.deepEqual(parseSpec("spec/a.md", fenced).problems, []);
});
test("trace: an unclosed code fence is a problem", () => {
  const r = parseSpec("spec/a.md", spec({ example: "```\n# code" }));
  assert.match(r.problems.join("\n"), /spec\/a\.md:\d+: unclosed code fence/);
});
test("trace: a line shaped like a statement id that the reader does not take is a problem", () => {
  const r = parseSpec(
    "spec/a.md",
    `${spec()}\n**tst-02** Lower case MUST NOT pass.\n`,
  );
  assert.match(
    r.problems.join("\n"),
    /spec\/a\.md:\d+: .*looks like a statement id/,
  );
});
test("trace: an id with punctuation inside the bold is a problem, and bold words with a hyphen are not", () => {
  for (const line of ["**TST-04:** x", "**TST-01.** x"])
    assert.match(
      parseSpec("spec/a.md", `${spec()}\n${line}\n`).problems.join("\n"),
      /looks like a statement id/,
    );
  const prose = `${spec()}\n**Non-goal** a note.\n**Read-only** a note.\n`;
  assert.deepEqual(parseSpec("spec/a.md", prose).problems, []);
});
test("trace: a spec file with no statement is a problem", () => {
  const r = parseSpec("spec/a.md", "# Nothing here\n");
  assert.match(r.problems.join("\n"), /spec\/a\.md: no statement/);
});
test("trace: a statement without a Layer line is a problem naming it", () => {
  const r = parseSpec("spec/a.md", spec({ layer: "" }));
  assert.match(
    r.problems.join("\n"),
    /spec\/a\.md:3: TST-01: no "- Layer:" line/,
  );
});
test("trace: a statement is held by review only when its layer is review alone", () => {
  for (const [layer, review] of [
    ["- Layer: review.", true],
    ["- Layer: review", true],
    ["- Layer: Review.", true],
    ["- Layer: review\n  and a static check of the rest.", false],
    ["- Layer: static check\n  of the rest; review.", false],
    ["- Layer: review and a static check.", false],
    ["- Layer: static check; review of the rest.", false],
    ["- Layer: component.", false],
  ] as const) {
    const [s] = parseSpec("spec/a.md", spec({ layer })).statements;
    assert.equal(s.review, review, layer);
  }
});
test("trace: a statement's Traces line gives its PRD ids, continuation lines included, and nothing else", () => {
  const traces =
    "- Traces: PRD-A1, PRD-B12 (the sort part)\n  and PRD-K3; PRD section 6.1, item 12.";
  const [s] = parseSpec("spec/a.md", spec({ traces })).statements;
  assert.deepEqual(s.traces, ["PRD-A1", "PRD-B12", "PRD-K3"]);
  const [none] = parseSpec("spec/a.md", spec({ traces: "" })).statements;
  assert.deepEqual(none.traces, []);
});
test("trace: a Traces bullet ends at the next bullet, and one inside a code fence is not read", () => {
  const next = "- Traces: PRD-A1.\n- Notes: PRD-Z9 comes later.";
  assert.deepEqual(
    parseSpec("spec/a.md", spec({ traces: next })).statements[0].traces,
    ["PRD-A1"],
  );
  const fenced = spec({
    example: "```\n- Traces: PRD-Z9.\n```",
    traces: "- Traces: PRD-A1.",
  });
  assert.deepEqual(parseSpec("spec/a.md", fenced).statements[0].traces, [
    "PRD-A1",
  ]);
});

/** A PRD with one requirement per entry: its id and its priority line (`null` for none). */
const prd = (reqs: [string, string | null][]): string =>
  `# PRD\n\n### 4.1 Rows\n\n${reqs
    .map(
      ([id, p]) =>
        `#### ${id}\n\nText of ${id}.\n\n- **Reason:** why.${p === null ? "" : `\n- **Priority:** ${p}`}\n`,
    )
    .join("\n")}`;

test("trace: the PRD's musts are its requirements whose priority is must, in their order", () => {
  const r = parsePrd(
    prd([
      ["PRD-B2", "must"],
      ["PRD-A1", "should"],
      ["PRD-A2", "must"],
      ["PRD-W3", "later"],
    ]),
  );
  assert.deepEqual(r, {
    ids: ["PRD-B2", "PRD-A1", "PRD-A2", "PRD-W3"],
    musts: ["PRD-B2", "PRD-A2"],
    problems: [],
  });
});
test("trace: a heading that looks like a requirement but is not one is a problem, so its must is not lost", () => {
  for (const heading of [
    "#### PRD-A2: Title",
    "### PRD-A2",
    "#### PRD-a2",
    "####PRD-A2",
  ]) {
    const text = `${prd([["PRD-A1", "must"]])}\n${heading}\n\n- **Priority:** must\n`;
    const r = parsePrd(text);
    assert.match(
      r.problems.join("\n"),
      /docs\/PRD\.md:\d+: looks like a requirement heading, which is "#### PRD-A1"/,
      heading,
    );
  }
});
test("trace: a requirement defined twice, or holding two priority lines, is a problem", () => {
  const twice = parsePrd(
    prd([
      ["PRD-A1", "must"],
      ["PRD-A1", "should"],
    ]),
  );
  assert.match(twice.problems.join("\n"), /PRD-A1: defined twice/);
  const two = parsePrd(prd([["PRD-A1", "should\n- **Priority:** must"]]));
  assert.match(
    two.problems.join("\n"),
    /PRD-A1: more than one "- \*\*Priority:\*\*" line/,
  );
  assert.deepEqual(two.musts, []);
});
test("trace: an unclosed code fence in the PRD is a problem, so the requirements after it are not lost unseen", () => {
  const text = `# PRD\n\n\`\`\`\nstray\n\n${prd([["PRD-A1", "must"]])}`;
  const r = parsePrd(text);
  assert.deepEqual(r.musts, []);
  assert.deepEqual(r.problems, ["docs/PRD.md:3: unclosed code fence"]);
});
test("trace: inside a code fence of the PRD nothing is a requirement, a priority or a section's end", () => {
  const text = prd([
    ["PRD-A1", "must\n\n```\n#### PRD-Z9\n- **Priority:** should\n```"],
  ]);
  assert.deepEqual(parsePrd(text), {
    ids: ["PRD-A1"],
    musts: ["PRD-A1"],
    problems: [],
  });
});
test("trace: a requirement with no priority line, or one the reader does not know, is a problem naming it", () => {
  const r = parsePrd(
    prd([
      ["PRD-A1", null],
      ["PRD-A2", "must (owner)"],
      ["PRD-A3", "must"],
    ]),
  );
  assert.deepEqual(r.musts, ["PRD-A3"]);
  assert.match(
    r.problems.join("\n"),
    /docs\/PRD\.md:\d+: PRD-A1: no "- \*\*Priority:\*\*" line/,
  );
  assert.match(
    r.problems.join("\n"),
    /docs\/PRD\.md:\d+: PRD-A2: priority "must \(owner\)" is not must, should or later/,
  );
  assert.equal(r.problems.length, 2);
});
test("trace: a priority line in the next section is not the requirement's own", () => {
  const text = `${prd([["PRD-A1", null]])}\n## 5. Next\n\n- **Priority:** must\n`;
  const r = parsePrd(text);
  assert.deepEqual(r.musts, []);
  assert.match(r.problems.join("\n"), /PRD-A1: no "- \*\*Priority:\*\*" line/);
});

const MARK = '// @spec("TST-01")';
const markers = (source: string) => readMarkers("src/a.test.ts", source);

test("trace: a marker names the statement after it, with its first and last line", () => {
  const source = `${MARK}\ndescribe("rows", () => {\n  it("a", () => {});\n});\n`;
  const [m] = markers(source).markers;
  assert.deepEqual(
    [m.id, m.file, m.line, m.from, m.to],
    ["TST-01", "src/a.test.ts", 1, 2, 4],
  );
});
test("trace: a marker inside a block names only the statement after it", () => {
  const source = `describe("rows", () => {\n  ${MARK}\n  it("a", () => {\n    expect(1).toBe(1);\n  });\n  it("b", () => {});\n});\n`;
  const [m] = markers(source).markers;
  assert.deepEqual([m.line, m.from, m.to], [2, 3, 5]);
});
test("trace: a marker above a for loop names the whole loop, so every generated test counts", () => {
  const source = `${MARK}\nfor (const row of rows) {\n  it(row, () => {});\n}\nit("other", () => {});\n`;
  const [m] = markers(source).markers;
  assert.deepEqual([m.from, m.to], [2, 4]);
});
test("trace: a marker with no statement after it in its block is a problem", () => {
  for (const source of [
    `it("a", () => {});\n${MARK}\n`,
    `describe("x", () => {\n  it("a", () => {});\n  ${MARK}\n});\nit("b", () => {});\n`,
  ]) {
    const r = markers(source);
    assert.deepEqual(r.markers, []);
    assert.match(
      r.problems.join("\n"),
      /src\/a\.test\.ts:\d: TST-01: names no statement/,
    );
  }
});
test("trace: marker text inside a string is not a marker", () => {
  const source = `const fixture = \`\n${MARK}\nit("a", () => {});\n\`;\n`;
  assert.deepEqual(markers(source), { markers: [], problems: [] });
});
test("trace: a comment that mentions @spec and is not a marker is a problem", () => {
  const r = markers('// see @spec for the form\nit("a", () => {});\n');
  assert.match(
    r.problems.join("\n"),
    /src\/a\.test\.ts:1: malformed @spec marker/,
  );
});
for (const [name, source, why] of [
  [
    "a trailing marker",
    `it("a", () => {}); ${MARK}\n`,
    /outside the one recognised position/,
  ],
  [
    "a marker in an array table",
    `const rows = [\n  ${MARK}\n  1,\n];\n`,
    /outside the one recognised position/,
  ],
  [
    "a marker in a class body",
    `class A {\n  ${MARK}\n  m() {}\n}\n`,
    /outside the one recognised position/,
  ],
  [
    "a marker with a space before the bracket",
    '// @spec ("TST-01")\nit("a", () => {});\n',
    /malformed/,
  ],
  [
    "a marker with another case",
    '// @Spec("TST-01")\nit("a", () => {});\n',
    /malformed/,
  ],
  [
    "a marker in the old form with a hash",
    '// @spec("TST-01", "aaaaaaaa")\nit("a", () => {});\n',
    /malformed/,
  ],
  [
    "a marker with text after it",
    '// @spec("TST-01") extra\nit("a", () => {});\n',
    /malformed/,
  ],
  [
    "a marker with an empty id",
    '// @spec("")\nit("a", () => {});\n',
    /malformed/,
  ],
  [
    "a trailing marker after a string holding //",
    `const u = "http://x"; ${MARK}\nit("a", () => {});\n`,
    /outside the one recognised position/,
  ],
  [
    "a misplaced marker after a glob string holding /**",
    `const g = "src/**";\nit("a", () => {}); ${MARK}\nconst h = "**/*.ts";\n`,
    /outside the one recognised position/,
  ],
  [
    "a marker in a block comment",
    '/* @spec("TST-01") */\nit("a", () => {});\n',
    /malformed/,
  ],
] as const) {
  test(`trace: ${name} is a problem naming its line, never silently unread`, () => {
    assert.match(markers(source).problems.join("\n"), why);
    assert.match(markers(source).problems.join("\n"), /src\/a\.test\.ts:\d+:/);
  });
}
test("trace: two markers on one statement are a problem, and only the first counts", () => {
  const r = markers(`${MARK}\n${MARK}\nit("a", () => {});\n`);
  assert.equal(r.markers.length, 1);
  assert.match(
    r.problems.join("\n"),
    /src\/a\.test\.ts:2: .*two markers on one statement/,
  );
});
for (const [name, body, modifier] of [
  ["only", 'it.only("a", () => {});', ".only"],
  ["skip", 'it.skip("a", () => {});', ".skip"],
  ["todo", 'it.todo("a");', ".todo"],
  ["fails", 'it.fails("a", () => {});', ".fails"],
  [
    "an expectFailure option",
    'it("a", { expectFailure: true }, () => {});',
    "{ expectFailure: true }",
  ],
  ["a skip option", 'it("a", { skip: true }, () => {});', "{ skip: true }"],
  ["a todo option", 'it("a", { todo: true }, () => {});', "{ todo: true }"],
  [
    "a modifier inside a loop",
    "for (const r of rows) { it.only(r, () => {}); }",
    ".only",
  ],
] as const) {
  test(`trace: ${name} under a marked statement is reported as ${modifier}`, () => {
    const [m] = markers(`${MARK}\n${body}\n`).markers;
    assert.deepEqual(m.modifiers, [modifier]);
  });
}
test("trace: a skip or only in test data or in a non-runner call carries no modifier; a skip reason and an options argument on it.each do", () => {
  const data = `${MARK}\ndescribe("x", () => {\n  const row = { skip: 20, todo: "t" };\n  it("a", () => {\n    expect(row.only).toBe(1);\n  });\n});\n`;
  assert.deepEqual(markers(data).markers[0].modifiers, []);
  const call = `${MARK}\ndescribe("x", () => {\n  load({ skip: true });\n});\n`;
  assert.deepEqual(markers(call).markers[0].modifiers, []);
  const reason = markers(`${MARK}\nit("a", { skip: "why" }, () => {});\n`);
  assert.deepEqual(reason.markers[0].modifiers, ['{ skip: "why" }']);
  const each = markers(`${MARK}\nit.each(rows)("a", { skip: true }, fn);\n`);
  assert.deepEqual(each.markers[0].modifiers, ["{ skip: true }"]);
});
test("trace: { skip: false } and an ordinary test carry no modifier", () => {
  const [m] = markers(`${MARK}\nit("a", { skip: false }, () => {});\n`).markers;
  assert.deepEqual(m.modifiers, []);
});

// The scripts whose run each step of PROVES is (dependencies is check-repo's own). A drift guard, not a proof: an id
// counts as named when it appears anywhere in the source, a comment too
const STEP_SCRIPTS: Record<string, string[]> = {
  dependencies: ["check-repo.ts"],
  supply: ["check-supply.ts", "check-release.ts"],
  stylesheet: ["check-stylesheet.ts"],
  package: ["check-package.ts"],
  size: ["check-size.ts"],
  consumer: ["check-consumer.ts"],
};
test("trace: each id a step proves is a statement of the real spec, not one held by review, and is named in that step's script", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const byId = new Map(
    readdirSync(join(root, "spec"))
      .filter((f) => f.endsWith(".md"))
      .flatMap(
        (f) =>
          parseSpec(f, readFileSync(join(root, "spec", f), "utf8")).statements,
      )
      .map((s) => [s.id, s]),
  );
  const wrong = Object.entries(PROVES).flatMap(([step, ids]) => {
    const source = (STEP_SCRIPTS[step] ?? [])
      .map((f) => readFileSync(join(root, "scripts", f), "utf8"))
      .join("\n");
    return ids.flatMap((id) => [
      ...(byId.has(id) ? [] : [`${id}: no spec holds it`]),
      ...(byId.get(id)?.review ? [`${id}: held by review, never proved`] : []),
      ...(new RegExp(`\\b${id}\\b`).test(source)
        ? []
        : [`${id}: ${step}'s script does not name it`]),
    ]);
  });
  assert.deepEqual(wrong, []);
});
test("trace: a statement two steps prove counts only when both passed", () => {
  const steps = Object.keys(PROVES);
  const [id, first, second] = steps
    .flatMap((a, i) =>
      steps
        .slice(i + 1)
        .flatMap((b) =>
          PROVES[a].filter((x) => PROVES[b].includes(x)).map((x) => [x, a, b]),
        ),
    )
    .at(0)!;
  assert.equal(gateProven(new Set([first])).has(id), false);
  assert.deepEqual(gateProven(new Set([first, second])).get(id), [
    first,
    second,
  ]);
});
test("trace: test sources exclude canary fixtures, which are inputs and never counted", () => {
  const r = traceSources(
    new Set(["src/a.test.ts", "scripts/canaries/inline/canary.test.ts"]),
  );
  assert.deepEqual(r, { read: ["src/a.test.ts"], scripts: [], stray: [] });
});
test("trace: a test source under scripts/ is set apart, and one outside the covered folders is stray", () => {
  const r = traceSources(
    new Set([
      "scripts/x.test.ts",
      "site/s.test.ts",
      "test/t.spec.ts",
      "other/o.test.ts",
      "src/lib/a.svelte",
    ]),
  );
  assert.deepEqual(r, {
    read: ["site/s.test.ts", "test/t.spec.ts"],
    scripts: ["scripts/x.test.ts"],
    stray: ["other/o.test.ts"],
  });
});

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "check-repo.ts");
const made: string[] = [];
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tempDir = (): string => {
  const d = mkdtempSync(join(tmpdir(), "trace-"));
  made.push(d);
  return d;
};
const put = (root: string, path: string, text: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
/** This process's environment without git's variables and the gate's own (GATE_VARS): the fixture sets what it needs. */
const cleanEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
  );
  for (const k of GATE_VARS) delete env[k];
  return { ...env, ...extra };
};
const git = (root: string, ...args: string[]): string =>
  execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.org",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ],
    { env: cleanEnv(), encoding: "utf8" },
  );

const SPEC_TEXT = `# Spec

**TST-01** A table MUST show rows.

- Reason: a reader sees them.
- Layer: unit.
- Traces: PRD-A1.

**TST-02** A table MUST sort rows.

- Reason: a reader finds one.
- Layer: unit.
- Traces: PRD-A1.
`;
const mark = (id: string): string => `// @spec("${id}")`;
const vitestFile = (body: string): string =>
  `import { expect, test } from "vitest";\n${body}`;
const ONE = (id = "TST-01"): string =>
  vitestFile(`${mark(id)}\ntest("one", () => {\n  expect(1).toBe(1);\n});\n`);

/**
 * A committed repository holding the spec, a PRD whose one must the spec traces, a Vitest config for src/, and
 * `files`; the real node_modules is linked.
 */
function fixture(files: Record<string, string> = {}): string {
  const root = tempDir();
  const all: Record<string, string> = {
    "spec/a.md": SPEC_TEXT,
    "docs/PRD.md": prd([["PRD-A1", "must"]]),
    "vitest.config.ts":
      'export default { test: { include: ["src/**/*.test.ts"] } };\n',
    ".gitignore": "/node_modules\n",
    ...files,
  };
  for (const [path, text] of Object.entries(all)) put(root, path, text);
  symlinkSync(join(here, "..", "node_modules"), join(root, "node_modules"));
  execFileSync("git", ["init", "-q", root], { env: cleanEnv() });
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "chore: the fixture's first commit");
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  return root;
}

const WORD = ["PASS", "FINDING", "", "COULD NOT CHECK"];
/** Runs the trace step on `root` and asserts its exit code and the word its last line starts with. */
function expectTrace(
  root: string,
  code: number,
  env: Record<string, string> = {},
): string {
  const r = spawnSync(process.execPath, [CLI, "trace", "--root", root], {
    encoding: "utf8",
    env: cleanEnv(env),
  });
  const out = r.stdout + r.stderr;
  assert.equal(r.status, code, out);
  assert.match(
    out.trim().split("\n").at(-1)!,
    new RegExp(`^${WORD[code]} trace\\b`),
    out,
  );
  return out;
}

test("trace: a marked test that ran and passed is tested, and the PASS line counts what was read", () => {
  const out = expectTrace(fixture({ "src/a.test.ts": ONE() }), 0);
  assert.match(
    out,
    /PASS trace: 1 spec file\(s\), 2 statement\(s\), 1 marker\(s\), 1 test result\(s\) read; 1 of 2 statements tested$/m,
  );
});
test("trace: a statement no marker names exits 0 under `not yet tested`, and not in the PASS line", () => {
  const out = expectTrace(fixture({ "src/a.test.ts": ONE() }), 0);
  assert.match(out, /^ {2}not yet tested \(1\):\n {4}TST-02$/m);
  assert.doesNotMatch(out.trim().split("\n").at(-1)!, /TST-02/);
});
test("trace: a spec that no test names lists every statement", () => {
  const out = expectTrace(fixture(), 0);
  assert.match(out, /not yet tested \(2\):\n {4}TST-01\n {4}TST-02/);
});
const REVIEW_SPEC = SPEC_TEXT.replace(
  "- Reason: a reader finds one.\n- Layer: unit.",
  "- Reason: a reader finds one.\n- Layer: review.",
);
assert.notEqual(
  REVIEW_SPEC,
  SPEC_TEXT,
  "REVIEW_SPEC no longer plants its layer",
);
test("trace: a statement held by review exits 0 under `held by review`, never as tested or not yet tested", () => {
  const out = expectTrace(
    fixture({ "spec/a.md": REVIEW_SPEC, "src/a.test.ts": ONE() }),
    0,
  );
  assert.match(out, /^ {2}held by review \(1\):\n {4}TST-02$/m);
  assert.doesNotMatch(out, /not yet tested/);
  assert.match(
    out.trim().split("\n").at(-1)!,
    /; 1 of 2 statements tested, 1 held by review$/,
  );
});
test("trace: a statement held by review is listed beside the untested ones, each under its own heading", () => {
  const out = expectTrace(fixture({ "spec/a.md": REVIEW_SPEC }), 0);
  assert.match(out, /^ {2}not yet tested \(1\):\n {4}TST-01$/m);
  assert.match(out, /^ {2}held by review \(1\):\n {4}TST-02$/m);
});
test("trace: a PRD must that no statement traces exits 0 under its own heading, and the PASS line counts it", () => {
  const out = expectTrace(
    fixture({
      "src/a.test.ts": ONE(),
      "docs/PRD.md": prd([
        ["PRD-A1", "must"],
        ["PRD-A2", "must"],
        ["PRD-A3", "should"],
      ]),
    }),
    0,
  );
  assert.match(out, /^ {2}PRD musts no statement traces \(1\):\n {4}PRD-A2$/m);
  assert.doesNotMatch(out, /PRD-A1$|PRD-A3/m);
  assert.match(
    out.trim().split("\n").at(-1)!,
    /; 1 of 2 statements tested; 1 PRD must\(s\) no statement traces$/,
  );
});
test("trace: when every PRD must is traced the heading and the count are absent", () => {
  const out = expectTrace(
    fixture({
      "src/a.test.ts": ONE(),
      "docs/PRD.md": prd([["PRD-A1", "must"]]),
    }),
    0,
  );
  assert.doesNotMatch(out, /PRD must/);
});
test("trace: a PRD requirement the reader cannot classify is a finding", () => {
  const out = expectTrace(
    fixture({ "src/a.test.ts": ONE(), "docs/PRD.md": prd([["PRD-A1", null]]) }),
    1,
  );
  assert.match(out, /docs\/PRD\.md:\d+: PRD-A1: no "- \*\*Priority:\*\*" line/);
});
test("trace: a docs/PRD.md on disk that git does not track cannot be checked, and the output says why", () => {
  const out = expectTrace(
    fixture({
      "src/a.test.ts": ONE(),
      ".gitignore": "/node_modules\n/docs/PRD.md\n",
    }),
    3,
  );
  assert.match(
    out,
    /docs\/PRD\.md is not tracked: the PRD musts cannot be read/,
  );
});
test("trace: a Traces id that the PRD does not hold is a finding naming the statement", () => {
  const out = expectTrace(
    fixture({
      "src/a.test.ts": ONE(),
      "docs/PRD.md": prd([["PRD-A2", "must"]]),
    }),
    1,
  );
  assert.match(
    out,
    /spec\/a\.md:3: TST-01: traces PRD-A1, which docs\/PRD\.md does not hold/,
  );
});
test("trace: a must that only a statement held by review traces is traced, not listed", () => {
  const out = expectTrace(
    fixture({
      "spec/a.md": REVIEW_SPEC.replace(
        "- Layer: review.\n- Traces: PRD-A1.",
        "- Layer: review.\n- Traces: PRD-A2.",
      ),
      "src/a.test.ts": ONE(),
      "docs/PRD.md": prd([
        ["PRD-A1", "must"],
        ["PRD-A2", "must"],
      ]),
    }),
    0,
  );
  assert.match(out, /^ {2}held by review \(1\):\n {4}TST-02$/m);
  assert.doesNotMatch(out, /PRD must/);
});
test("trace: a must is traced only by its own id, not by a longer id it is a prefix of", () => {
  const prd13 = prd([
    ["PRD-A1", "must"],
    ["PRD-A13", "must"],
  ]);
  for (const [traced, listed] of [
    ["PRD-A13", "PRD-A1"],
    ["PRD-A1", "PRD-A13"],
  ]) {
    const out = expectTrace(
      fixture({
        "spec/a.md": SPEC_TEXT.replaceAll("PRD-A1.", `${traced}.`),
        "src/a.test.ts": ONE(),
        "docs/PRD.md": prd13,
      }),
      0,
    );
    assert.match(
      out,
      new RegExp(
        `^ {2}PRD musts no statement traces \\(1\\):\\n {4}${listed}$`,
        "m",
      ),
    );
  }
});
test("trace: a marker that names a statement held by review is the one finding, beside a good marker", () => {
  const out = expectTrace(
    fixture({
      "spec/a.md": REVIEW_SPEC,
      "src/a.test.ts": ONE(),
      "src/b.test.ts": ONE("TST-02"),
    }),
    1,
  );
  assert.match(
    out,
    /^ {2}src\/b\.test\.ts:2: TST-02: the statement is held by review \(its layer\), so no test names it$/m,
  );
  assert.match(
    out.trim().split("\n").at(-1)!,
    /^FINDING trace: 1 problem\(s\)$/,
  );
});

/** A marked test written as `body` in its own file, so a `.only` in one case cannot touch another. */
const planted = (name: string, body: string) => ({
  [`src/${name}.test.ts`]: vitestFile(`${mark("TST-01")}\n${body}\n`),
});
for (const [name, body, why] of [
  ["skip", 'test.skip("a", () => {});', /\.skip/],
  ["only", 'test.only("a", () => {\n  expect(1).toBe(1);\n});', /\.only/],
  ["todo", 'test.todo("a");', /\.todo/],
  ["fails", 'test.fails("a", () => {\n  expect(1).toBe(2);\n});', /\.fails/],
  ["a skip option", 'test("a", { skip: true }, () => {});', /\{ skip: true \}/],
  ["a todo option", 'test("a", { todo: true }, () => {});', /\{ todo: true \}/],
  [
    "a run-time ctx.skip(), read from the results",
    'test("a", (ctx) => {\n  expect(1).toBe(1);\n  ctx.skip();\n});',
    /skipped: a/,
  ],
  ["skipIf", 'test.skipIf(true)("a", () => {});', /skipped: a/],
] as const) {
  test(`trace: a marked test with ${name} is a finding`, () => {
    assert.match(expectTrace(fixture(planted("p", body)), 1), why);
  });
}
test("trace: a marked test that fails is a finding naming it", () => {
  const out = expectTrace(
    fixture(planted("p", 'test("a", () => {\n  expect(1).toBe(2);\n});')),
    1,
  );
  assert.match(out, /src\/p\.test\.ts:\d: TST-01: failed: a/);
});
test("trace: a marked test missing from the results cannot be checked", () => {
  // the fixture's config runs src/ only, so site/ never runs
  const out = expectTrace(
    fixture({ "site/a.test.ts": ONE(), "src/b.test.ts": ONE("TST-02") }),
    3,
  );
  assert.match(
    out,
    /site\/a\.test\.ts:\d: TST-01: the test file is not in the results/,
  );
});
/** A Playwright spec whose one test carries `marker`; Vitest never runs it. */
const PW = (marker = mark("TST-01")): string =>
  `import { expect, test } from "@playwright/test";\n${marker}\ntest("one", () => {\n  expect(1).toBe(1);\n});\n`;
test("trace: a marker in a browser spec is left to the browser step and not counted as tested", () => {
  const out = expectTrace(fixture({ "site/browser/a.spec.ts": PW() }), 0);
  assert.match(
    out,
    /1 marker\(s\), 0 test result\(s\) read; 0 of 2 statements tested; 1 marker\(s\) left to the browser step$/m,
  );
  // Named, so not listed as untested
  assert.match(out, /^ {2}not yet tested \(1\):\n {4}TST-02$/m);
});
test("trace: beside a browser marker a Vitest marker is judged and counted, and only its file is reported", () => {
  const root = fixture({
    "site/browser/a.spec.ts": PW(),
    "src/b.test.ts": ONE("TST-02"),
  });
  assert.match(
    expectTrace(root, 0),
    /2 marker\(s\), 1 test result\(s\) read; 1 of 2 statements tested; 1 marker\(s\) left to the browser step$/m,
  );
  assert.ok(existsSync(join(root, "reports/trace/src__b.test.ts.json")));
  assert.ok(
    !existsSync(join(root, "reports/trace/site__browser__a.spec.ts.json")),
  );
});
test("trace: a marker in any other test file, under site/browser/ or not, expects a Vitest result, so it cannot be checked", () => {
  // the fixture's Vitest runs src/**/*.test.ts only, so none of these is in the results
  for (const f of [
    "site/browser/a.test.ts",
    "site/browser/a.spec.mts",
    "src/a.spec.ts",
    "site/browserx/a.spec.ts",
  ])
    assert.match(
      // src/b.test.ts gives Vitest a file to run
      expectTrace(fixture({ [f]: PW(), "src/b.test.ts": ONE("TST-02") }), 3),
      /TST-01: the test file is not in the results/,
    );
});
test("trace: a marker in a browser spec that names a statement held by review is a finding of trace", () => {
  assert.match(
    expectTrace(
      fixture({
        "spec/a.md": REVIEW_SPEC,
        "site/browser/a.spec.ts": PW(mark("TST-02")),
      }),
      1,
    ),
    /site\/browser\/a\.spec\.ts:2: TST-02: the statement is held by review/,
  );
});
test("trace: a malformed marker in a browser spec is still a finding of trace", () => {
  assert.match(
    expectTrace(
      fixture({ "site/browser/a.spec.ts": PW("// @spec(TST-01)") }),
      1,
    ),
    /^ {2}site\/browser\/a\.spec\.ts:2: malformed @spec marker$/m,
  );
});
const WIN = "windows/nvda-tasks.ts";
test("trace: a marker in windows/nvda-tasks.ts is left to the Windows run, never tested, and its file gets no result file", () => {
  const root = fixture({ [WIN]: PW() });
  const out = expectTrace(root, 0);
  assert.match(
    out,
    /1 marker\(s\), 0 test result\(s\) read; 0 of 2 statements tested; 1 marker\(s\) left to the Windows run$/m,
  );
  // Named, so only the unmarked statement is untested
  assert.match(out, /^ {2}not yet tested \(1\):\n {4}TST-02$/m);
  assert.ok(
    !existsSync(join(root, "reports/trace/windows__nvda-tasks.ts.json")),
  );
});
test("trace: beside a browser marker the PASS line names the browser clause, then the Windows clause, and counts both markers", () => {
  assert.match(
    expectTrace(
      fixture({
        "site/browser/a.spec.ts": PW(),
        [WIN]: PW(mark("TST-02")),
      }),
      0,
    ),
    /2 marker\(s\), 0 test result\(s\) read; 0 of 2 statements tested; 1 marker\(s\) left to the browser step; 1 marker\(s\) left to the Windows run$/m,
  );
});
for (const [name, files, why] of [
  [
    "malformed",
    { [WIN]: PW("// @spec(TST-01)") },
    /^ {2}windows\/nvda-tasks\.ts:2: malformed @spec marker$/m,
  ],
  [
    "naming no spec statement",
    { [WIN]: PW(mark("NOPE-99")) },
    /windows\/nvda-tasks\.ts:2: NOPE-99: /,
  ],
  [
    "naming a statement held by review",
    { "spec/a.md": REVIEW_SPEC, [WIN]: PW(mark("TST-02")) },
    /windows\/nvda-tasks\.ts:2: TST-02: the statement is held by review/,
  ],
] as const) {
  test(`trace: a marker in windows/nvda-tasks.ts, ${name}, is a finding`, () => {
    assert.match(expectTrace(fixture(files), 1), why);
  });
}
test("trace: a marker in another windows/ file, or in a file of the same name elsewhere, is not read", () => {
  const out = expectTrace(
    fixture({
      "windows/other.ts": PW(),
      "windows/sub/nvda-tasks.ts": PW(mark("TST-02")),
    }),
    0,
  );
  assert.match(
    out,
    /0 marker\(s\), 0 test result\(s\) read; 0 of 2 statements tested$/m,
  );
  assert.match(out, /^ {2}not yet tested \(2\):\n {4}TST-01\n {4}TST-02$/m);
  assert.doesNotMatch(out, /Windows run/);
});
const LOOP = (rows: string): string =>
  vitestFile(
    `${mark("TST-01")}\nfor (const row of ${rows}) {\n  test(row, () => {\n    expect(row).toBe(row);\n  });\n}\ntest("other", () => {\n  expect(1).toBe(1);\n});\n`,
  );
test("trace: a marker above a loop is tested when its generated tests passed", () => {
  const out = expectTrace(fixture({ "src/a.test.ts": LOOP('["a", "b"]') }), 0);
  assert.match(out, /3 test result\(s\) read; 1 of 2 statements tested/);
});
test("trace: a marker above test.each is tested when its generated tests passed", () => {
  const each = `${mark("TST-01")}\ntest.each(["a", "b"])("%s", (row) => {\n  expect(row).toBe(row);\n});\n`;
  const out = expectTrace(fixture({ "src/a.test.ts": vitestFile(each) }), 0);
  assert.match(out, /2 test result\(s\) read; 1 of 2 statements tested/);
});
test("trace: a marker above a loop that generated no test, in a file that ran, is a finding", () => {
  assert.match(
    expectTrace(fixture({ "src/a.test.ts": LOOP("[]") }), 1),
    /TST-01: no test ran under the marker/,
  );
});
test("trace: a statement with no Reason line is a finding", () => {
  const spec = SPEC_TEXT.replace("- Reason: a reader sees them.\n", "");
  assert.match(
    expectTrace(fixture({ "spec/a.md": spec }), 1),
    /TST-01: no "- Reason:" line/,
  );
});
test("trace: a statement with no Layer line is a finding", () => {
  const spec = SPEC_TEXT.replace("- Layer: unit.\n", "");
  assert.match(
    expectTrace(fixture({ "spec/a.md": spec }), 1),
    /no "- Layer:" line/,
  );
});
test("trace: a marker whose id no spec holds is a finding", () => {
  assert.match(
    expectTrace(fixture({ "src/a.test.ts": ONE("TST-99") }), 1),
    /TST-99: no spec holds/,
  );
});
test("trace: a marker attached to nothing is a finding", () => {
  const out = expectTrace(
    fixture({ "src/a.test.ts": `${ONE()}${mark("TST-02")}\n` }),
    1,
  );
  assert.match(out, /TST-02: names no statement/);
});
test("trace: a marker under scripts/canaries/ is not read", () => {
  const out = expectTrace(
    fixture({ "scripts/canaries/x/c.test.ts": ONE("TST-99") }),
    0,
  );
  assert.doesNotMatch(out, /TST-99/);
});
/** The gate's node:test report as `pnpm run static` leaves it (#508): where it is, and its shape. */
const REPORT = "reports/static/node-test.json";
type NodeEntry = { file: string; line: number; name: string; status: string };
/** The files git tracks in `root`, the report's freshness stamp is computed over. */
const stamp = (root: string): string => {
  const files = gateStep.trackedFiles(root);
  assert.ok(Array.isArray(files));
  return gateStep.fingerprint(root, files);
};
/** Plants the report in `root`; the stamp is the tracked files' unless given. `file` entries are absolute paths. */
function plantReport(
  root: string,
  tests: NodeEntry[],
  fingerprint: string | null = stamp(root),
): void {
  put(root, REPORT, JSON.stringify({ fingerprint, tests }));
}
/** A test of `scripts/x.test.ts` (the marker is line 1, the test() call line 2) as the report lists it. */
const entry = (
  root: string,
  status: string,
  over: Partial<NodeEntry> = {},
): NodeEntry => ({
  file: join(realpathSync(root), "scripts/x.test.ts"),
  line: 2,
  name: "a",
  status,
  ...over,
});
const NODE_X = {
  "scripts/x.test.ts": `${mark("TST-01")}\ntest("a", () => {});\n`,
};

test("trace: a marker in a scripts/ test whose node:test result passed counts as tested, and the summary counts it", () => {
  const root = fixture(NODE_X);
  plantReport(root, [entry(root, "passed")]);
  assert.match(
    expectTrace(root, 0),
    /1 marker\(s\), 1 test result\(s\) read; 1 of 2 statements tested$/m,
  );
});
test("trace: a marked scripts/ test that failed, and one that was skipped, are findings naming them", () => {
  const root = fixture({
    "scripts/x.test.ts": `${mark("TST-01")}\ntest("a", () => {});\n${mark("TST-02")}\ntest("b", () => {});\n`,
  });
  plantReport(root, [
    entry(root, "failed"),
    entry(root, "skipped", { line: 4, name: "b" }),
  ]);
  const out = expectTrace(root, 1);
  assert.match(out, /scripts\/x\.test\.ts:1: TST-01: failed: a/);
  assert.match(out, /scripts\/x\.test\.ts:3: TST-02: skipped: b/);
});
test("trace: a Vitest marker and a scripts/ marker that both passed are both tested, and the results add up", () => {
  const root = fixture({
    "src/a.test.ts": ONE(),
    "scripts/x.test.ts": `${mark("TST-02")}\ntest("a", () => {});\n`,
  });
  plantReport(root, [entry(root, "passed")]);
  assert.match(
    expectTrace(root, 0),
    /2 marker\(s\), 2 test result\(s\) read; 2 of 2 statements tested$/m,
  );
});
test("trace: a marker in a scripts/ test with no node:test report cannot be checked, and says to run static first", () => {
  assert.match(
    expectTrace(fixture(NODE_X), 3),
    /no node:test report.*static.*first/s,
  );
});
test("trace: a marked scripts/ test file absent from the node:test report cannot be checked", () => {
  const root = fixture(NODE_X);
  plantReport(root, [
    entry(root, "passed", {
      file: join(realpathSync(root), "scripts/y.test.ts"),
    }),
  ]);
  assert.match(
    expectTrace(root, 3),
    /scripts\/x\.test\.ts:1: TST-01: the test file is not in the results/,
  );
});
// The fingerprint's own rows (test-results.test.ts) cover a rename and a deletion; here, that trace recomputes it
test("trace: a node:test report taken before a tracked file was edited cannot be checked, though its test passed", () => {
  const root = fixture(NODE_X);
  plantReport(root, [entry(root, "passed")]);
  writeFileSync(join(root, "vitest.config.ts"), "// edited\n", { flag: "a" });
  assert.match(expectTrace(root, 3), /changed after the node:test run/);
});
test("trace: a marker in a scripts/ test with no node:test report still lets the other findings through", () => {
  const out = expectTrace(
    fixture({
      "scripts/x.test.ts": `${mark("TST-01")}\ntest("a", () => {});\n${mark("TST-99")}\ntest("b", () => {});\n`,
    }),
    1,
  );
  assert.match(out, /TST-99: no spec holds this statement/);
  assert.match(out, /no node:test report/);
});
for (const [name, text, says] of [
  ["not JSON", "{", /node-test\.json: .*JSON/],
  ["JSON of another shape", '{"fingerprint":"x","tests":{}}', /not the report/],
  [
    "an entry with no status",
    '{"fingerprint":"x","tests":[{"name":"a"}]}',
    /not the report/,
  ],
] as const)
  test(`trace: a node:test report that is ${name} cannot be checked`, () => {
    const root = fixture(NODE_X);
    put(root, REPORT, text);
    assert.match(expectTrace(root, 3), says);
  });
test("trace: a node:test report with no stamp (its run was outside a git work tree) cannot be checked", () => {
  const root = fixture(NODE_X);
  plantReport(root, [entry(root, "passed")], null);
  assert.match(expectTrace(root, 3), /git work tree/);
});
test("trace: an unmarked test under scripts/ is outside the trace", () => {
  expectTrace(fixture({ "scripts/x.test.ts": 'test("x", () => {});\n' }), 0);
});
test("trace: a test file outside the covered folders and scripts/ cannot be checked", () => {
  assert.match(
    expectTrace(fixture({ "other/o.test.ts": ONE() }), 3),
    /other\/o\.test\.ts/,
  );
});

test("trace: a marker that is malformed, with no spec file at all, is a finding and not NA", () => {
  const bad = vitestFile(
    `// @spec('TST-01')\ntest("one", () => {\n  expect(1).toBe(1);\n});\n`,
  );
  const root = fixture({ "src/a.test.ts": bad });
  git(root, "rm", "-q", "spec/a.md");
  assert.match(expectTrace(root, 1), /malformed @spec marker/);
});

test("gate: GATE_VARS names the ten context variables, and childEnv strips each from a child", () => {
  assert.deepEqual([...GATE_VARS].sort(), [
    "CANARY_DIR",
    "GATE_BASE",
    "GATE_EVENT",
    "GATE_HEAD",
    "GITHUB_ACTIONS",
    "SDT_CONSUMER_SOURCE", // #726: the browser step's development server would test src/lib, not the packed package
    "SDT_SITE_DIR", // #717: the browser step would test diff-coverage's unminified copy instead of site/dist
    "SDT_SITE_DOCS", // #924: the gallery's build would write the documentation pages of another tree
    "SDT_SITE_ONLY", // #475: set in a developer's shell, it would leave the consumer spec out of the browser step
    "SDT_V8_DIR", // #717: every chromium run would collect coverage
  ]);
  const probe = `import { childEnv } from "${join(here, "gate-step.ts")}"; console.log(JSON.stringify(Object.keys(childEnv())));`;
  const env = {
    ...process.env,
    ...Object.fromEntries(GATE_VARS.map((k) => [k, "x"])),
  };
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", probe], {
    encoding: "utf8",
    env,
  });
  const seen = (JSON.parse(r.stdout) as string[]).filter((k) =>
    GATE_VARS.includes(k),
  );
  assert.deepEqual(seen, []);
});

test("trace: a statement id defined twice is a finding naming both places", () => {
  const out = expectTrace(fixture({ "spec/b.md": SPEC_TEXT }), 1);
  assert.match(out, /spec\/b\.md:3: TST-01: also defined at spec\/a\.md:3/);
});
test("trace: a tracked file under spec/ that is not a top-level .md cannot be checked", () => {
  const out = expectTrace(fixture({ "spec/sub/b.md": "# x\n" }), 3);
  assert.match(out, /spec\/sub\/b\.md: under spec\/ but not a top-level \.md/);
});

test("trace: a run that exits non-zero with no failed test (an unhandled error) is COULD NOT CHECK", () => {
  const late = `${mark("TST-01")}\ntest("p", () => {\n  void Promise.reject(new Error("late failure"));\n  expect(1).toBe(1);\n});\n`;
  const out = expectTrace(fixture({ "src/a.test.ts": vitestFile(late) }), 3);
  assert.match(out, /vitest exited 1 though no test failed/);
});
test("trace: a vitest that cannot be started is COULD NOT CHECK and says why", () => {
  const out = expectTrace(fixture({ "src/a.test.ts": ONE() }), 3, {
    VITEST_BIN: join(tempDir(), "no-vitest"),
  });
  assert.match(out, /cannot run .*no-vitest: ENOENT/);
});
test("trace: a pending or disabled result is reported as skipped", () => {
  const m = {
    id: "TST-01",
    file: "src/a.test.ts",
    line: 7,
    from: 8,
    to: 9,
    modifiers: [],
  };
  for (const status of ["pending", "disabled"]) {
    const r = judgeResults(
      [m],
      new Map([["src/a.test.ts", [{ line: 8, name: "a", status }]]]),
    );
    assert.match(r.findings.join("\n"), /skipped: a/);
  }
});

/** Commits `files` on top of the fixture's HEAD (null removes a file); origin/main stays where it was. */
function advance(root: string, files: Record<string, string | null>): string {
  for (const [path, text] of Object.entries(files))
    if (text === null) rmSync(join(root, path));
    else put(root, path, text);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "chore: a change");
  return git(root, "rev-parse", "HEAD").trim();
}
const ci = (event: string, base?: string, head?: string) => ({
  GITHUB_ACTIONS: "true",
  GATE_EVENT: event,
  ...(base ? { GATE_BASE: base } : {}),
  ...(head ? { GATE_HEAD: head } : {}),
});

/** main at A2, a branch from A at B and B2, and the merge of B into A2 that a pull request is checked out as (HEAD). */
function history() {
  const root = fixture();
  const a = git(root, "rev-parse", "HEAD").trim();
  const a2 = advance(root, { x: "1\n" });
  git(root, "update-ref", "refs/remotes/origin/main", a2);
  git(root, "checkout", "-q", "--detach", a);
  const b = advance(root, { y: "1\n" });
  const b2 = advance(root, { z: "1\n" });
  git(root, "checkout", "-q", "--detach", a2);
  git(root, "merge", "-q", "--no-ff", "-m", "merge", b);
  return { root, a, a2, b, b2, m: git(root, "rev-parse", "HEAD").trim() };
}
/** The base `baseCommit` names with `env` set (and git's and the gate's own variables otherwise unset). */
function baseWith(root: string, env: Record<string, string>) {
  const saved = Object.fromEntries(GATE_VARS.map((k) => [k, process.env[k]]));
  for (const k of GATE_VARS) delete process.env[k];
  Object.assign(process.env, env);
  try {
    return baseCommit(root);
  } finally {
    for (const k of GATE_VARS)
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
  }
}
// The pull-request rows run with HEAD at the merge m, whose first parent a2 is not the merge base a: a base taken from
// the merge base instead of HEAD^1 (or the reverse) names the wrong commit.
test("baseCommit: one case per row of the truth table", () => {
  const { root, a, a2, b, b2, m } = history();
  // each row: its name, the environment, the base wanted (a pattern: could not check, with that message), and the commit HEAD is at (default m)
  const NOT_ID = /is not a commit id on a pull request/;
  const table: [string, Record<string, string>, unknown, string?][] = [
    [
      "a pull request checked out as the merge of its head",
      ci("pull_request", a, b),
      { kind: "pull_request", base: a2 },
    ],
    [
      "a pull request that is not that merge: the merge base of GATE_BASE and GATE_HEAD, not HEAD^1 (b)",
      ci("pull_request", a2, b2),
      { kind: "pull_request", base: a },
      b2,
    ],
    [
      "a merge whose second parent is not GATE_HEAD: the merge base, not the merge's first parent",
      ci("pull_request", a2, b2),
      { kind: "pull_request", base: a },
    ],
    ["a pull request without GATE_HEAD", ci("pull_request", a), NOT_ID],
    [
      "a pull request without GATE_BASE",
      ci("pull_request", undefined, b),
      NOT_ID,
    ],
    ["a push with GATE_BASE", ci("push", a, b), { kind: "push", base: a }],
    ["a push without GATE_BASE", ci("push"), { kind: "push", base: null }],
    [
      "a push with an all-zero GATE_BASE",
      ci("push", "0".repeat(40)),
      { kind: "push", base: null },
    ],
    [
      "CI with no event",
      { GITHUB_ACTIONS: "true", GATE_BASE: a },
      /GATE_EVENT is not set in CI/,
    ],
    [
      "CI with another event",
      ci("schedule", a, b),
      /GATE_EVENT is "schedule" in CI/,
    ],
    [
      "locally: the merge base with origin/main",
      { GATE_BASE: "ignored" },
      { kind: "local", base: a2 },
    ],
    [
      "locally, on a branch behind main: the merge base, not origin/main's tip",
      {},
      { kind: "local", base: a },
      b,
    ],
  ];
  for (const [row, env, want, at] of table) {
    git(root, "checkout", "-q", "--detach", at ?? m);
    const got = baseWith(root, env);
    if (want instanceof RegExp) {
      assert.ok(isResult(got) && got.code === 3, row);
      assert.match(got.summary, want, row);
    } else assert.deepEqual(got, want, row);
  }
});
test("baseCommit: locally without origin/main there is no base", () => {
  const { root } = history();
  git(root, "update-ref", "-d", "refs/remotes/origin/main");
  const got = baseWith(root, {});
  assert.ok(isResult(got) && got.code === 3);
});

test("trace: a file left in reports/ by an earlier run is gone after the run, and the run writes its results there", () => {
  const root = fixture({ "src/a.test.ts": ONE() });
  put(root, "reports/test/old.json", "{}");
  put(root, "reports/trace/old.json", "{}");
  expectTrace(root, 0);
  assert.equal(existsSync(join(root, "reports/test/old.json")), false);
  assert.equal(existsSync(join(root, "reports/trace/old.json")), false);
  assert.match(
    readFileSync(join(root, "reports/test/vitest.json"), "utf8"),
    /"numTotalTests":1\b/,
  );
  // the marked file's path with / replaced by __
  assert.match(
    readFileSync(join(root, "reports/trace/src__a.test.ts.json"), "utf8"),
    /"name": "one"/,
  );
});
test("trace: a vitest.config.ts the step cannot check still empties reports/test", () => {
  const root = fixture({
    "src/a.test.ts": ONE(),
    "vitest.config.ts": "export default { test: { projects: [] } };\n",
  });
  put(root, "reports/test/old.json", "{}");
  expectTrace(root, 3);
  assert.equal(existsSync(join(root, "reports/test/old.json")), false);
});

test("baseCommit: a malformed GATE_BASE or GATE_HEAD on a pull request cannot be checked, with the message saying so", () => {
  const { root, a, b } = history();
  // the last two hold a whole commit id, with something before or after it
  for (const bad of ["main", a.slice(0, 7), "--all", `x${a}`, `${a} --all`])
    for (const env of [
      ci("pull_request", bad, b),
      ci("pull_request", a, bad),
    ]) {
      const got = baseWith(root, env);
      assert.ok(isResult(got) && got.code === 3, JSON.stringify(env));
      assert.match(got.summary, /is not a commit id on a pull request/);
    }
});
