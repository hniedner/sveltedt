// Tests for check-stylesheet.ts. The checks are pure functions of the stylesheet's text, so they are called directly;
// the step's exit codes are run once each through the script.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { ESLint } from "eslint";
import { HERE } from "./gate-step.ts";
import {
  analyse,
  BASELINE_YEAR,
  CANARIES,
  check,
  CONTRAST_CANARIES,
  CANARY_SPECS,
  FLOOR_CANARIES,
  floorFindings,
  GUIDE_CANARIES,
  LAYOUT_CANARIES,
  LAST_RELEASE,
  PAIR_CANARIES,
  layout,
  TOKEN_CANARIES,
  TOKEN_SET,
  TOKEN_SET_CANARIES,
  tokenContrast,
  tokenPairs,
  tokenSet,
} from "./check-stylesheet.ts";

const found = (css: string, id: string): string[] =>
  analyse(css, CANARY_SPECS)
    .findings.filter((f) => f.id === id)
    .map((f) => f.message);

// ---- THEME-57: Baseline 2022 and no nesting. A finding reads `<line>:<column> <message>`.
test("THEME-57: the finding names the line and the column, then the message", () => {
  const got = floorFindings(
    ".sdt-x { color: inherit }\n.sdt-y { field-sizing: content }",
  );
  assert.equal(got.length, 1);
  assert.match(got[0].message, /^2:\d+ Property 'field-sizing' /);
});
test("THEME-57: a nested rule's finding names its own line and column", () => {
  assert.deepEqual(
    floorFindings(".sdt-a {\n  .sdt-b { color: inherit } }").map(
      (f) => f.message,
    ),
    ["2:3 a nested rule"],
  );
});
test("THEME-57: a parse error inside an exempt @supports block is still a finding", () => {
  const got = floorFindings(
    "@supports (anchor-name: --a) { .sdt-x { inline-size: attr(data-w type(<length>)) } }",
  );
  assert.ok(
    got.some((f) => f.message.includes("Parsing error")),
    JSON.stringify(got),
  );
});
test("THEME-57: the step's analysis reports the findings", () => {
  assert.ok(
    found(".sdt-x { field-sizing: content }", "THEME-57").some((m) =>
      m.includes("Property 'field-sizing'"),
    ),
  );
});
test("THEME-57: the baseline year is no later than the floor, by the last releases of that year", async () => {
  // The floor as ESLint applies it to the package's source (eslint-plugin-compat's settings.browsers)
  const config = (await new ESLint({
    cwd: join(HERE, ".."),
  }).calculateConfigForFile("src/lib/index.ts")) as {
    settings?: { browsers?: string[] };
  };
  const browsers: string[] | undefined = config.settings?.browsers;
  assert.ok(browsers, "eslint.config.mjs sets no browsers for src/lib");
  const last = LAST_RELEASE[BASELINE_YEAR];
  assert.ok(last, `LAST_RELEASE has no entry for ${BASELINE_YEAR}`);
  for (const name of ["chrome", "edge", "firefox", "safari"] as const) {
    const query: string =
      browsers.find((q: string) => q.startsWith(`${name} `)) ?? "";
    assert.ok(query, `no floor for ${name}`);
    const floor = Number(query.split(">=")[1]);
    assert.ok(
      floor >= last[name],
      `${name} floor ${floor} is below ${BASELINE_YEAR}'s last release ${last[name]}`,
    );
  }
});
test("THEME-57 guard: the package stylesheet gives no finding", () => {
  assert.deepEqual(
    floorFindings(readFileSync(join(HERE, "..", "src/lib/styles.css"), "utf8")),
    [],
  );
});

test("THEME-12: the finding names the selector and its specificity", () => {
  assert.deepEqual(found(".sdt-a .sdt-b { color: inherit }", "THEME-12"), [
    ".sdt-a .sdt-b has the specificity (0,2,0), above (0,1,0)",
  ]);
});
test("THEME-12: one element is (0,0,1) and passes; a class with an element is (0,1,1) and is a finding", () => {
  assert.deepEqual(found("tr { color: inherit }", "THEME-12"), []);
  assert.equal(found(".sdt-a td { color: inherit }", "THEME-12").length, 1);
});
test("THEME-12: a nested rule counts with its parent, with or without the ampersand", () => {
  assert.equal(found(".a { .b { color: inherit } }", "THEME-12").length, 1);
  assert.equal(
    found(".a { &:hover { color: inherit } }", "THEME-12").length,
    1,
  );
  assert.equal(
    found(":where(.a) { .b { color: inherit } }", "THEME-12").length,
    0,
  );
});
test("THEME-12: :not takes the specificity of its argument", () => {
  assert.equal(
    found(":not(.sdt-a .sdt-b) { color: inherit }", "THEME-12").length,
    1,
  );
});
test("THEME-12: the selectors read are counted", () => {
  assert.equal(
    analyse(".a, .b { color: inherit } .c { color: inherit }", CANARY_SPECS)
      .reads.selectors,
    3,
  );
});

test("THEME-13: the finding names the rule and what is wrong", () => {
  assert.deepEqual(found(".sdt-x { color: inherit }", "THEME-13"), [
    ".sdt-x: no marker comment directly before it",
  ]);
  assert.deepEqual(
    found('/* @spec("THEME-12") */ .sdt-x { color: inherit }', "THEME-13"),
    [".sdt-x: THEME-12 is not a real-browser statement"],
  );
});
test("THEME-13: a @property rule needs a marker; keyframe selectors do not", () => {
  assert.equal(
    found('@property --sdt-a { syntax: "*"; inherits: true }', "THEME-13")
      .length,
    1,
  );
  assert.equal(
    analyse(
      '/* @spec("THEME-10") */ @keyframes k { from { opacity: 0 } }',
      CANARY_SPECS,
    ).reads.rules,
    1,
  );
});
test("THEME-13: the selectors of a vendor-prefixed keyframes block need no marker", () => {
  assert.deepEqual(
    found(
      '/* @spec("THEME-10") */ @-webkit-keyframes k { from { opacity: 0 } to { opacity: 1 } }',
      "THEME-13",
    ),
    [],
  );
});
test("THEME-13: a stylesheet with only an @charset has 0 rules read, which is could-not-check", () => {
  assert.equal(analyse('@charset "utf-8";', CANARY_SPECS).reads.rules, 0);
});

test("THEME-01: the finding names the property and the colour", () => {
  assert.deepEqual(found(".sdt-x { color: #333 }", "THEME-01"), [
    "color: #333 is not a --sdt-* property with a system-colour fallback",
  ]);
});
test("THEME-46: the finding names the property and how it is defined", () => {
  assert.deepEqual(
    found(
      ".sdt { --sdt-a: 1rem } @property --sdt-b { syntax: '*'; inherits: true }",
      "THEME-46",
    ),
    [
      "--sdt-a is defined by the stylesheet",
      "@property --sdt-b is defined by the stylesheet",
    ],
  );
});
// @spec("THEME-21")
test("THEME-21: each finding names the declaration and what its fallback must be", () => {
  assert.deepEqual(
    found(
      ".sdt-x { padding: var(--sdt-a, 8px) var(--sdt-b, 0.5rem); height: var(--sdt-c); font-size: var(--sdt-d, 1rem) }",
      "THEME-21",
    ),
    [
      "padding: var(--sdt-a, 8px) does not fall back to 0 or a rem value",
      "height: var(--sdt-c) does not fall back to 0 or a rem value",
      "font-size: var(--sdt-d, 1rem) does not fall back to inherit",
    ],
  );
});
test("THEME-21: every length property is read, the logical and min/max forms too; a nested var() is followed to its last fallback, of any name and in any case", () => {
  for (const decl of [
    "padding-inline-start: var(--sdt-a, 4px)",
    "inline-size: var(--sdt-a, 4px)",
    "min-height: var(--sdt-a, 4px)",
    "border-start-start-radius: var(--sdt-a, 4px)",
    "padding: calc(var(--sdt-a, 4px) * 2)",
  ])
    assert.equal(found(`.sdt-x { ${decl} }`, "THEME-21").length, 1, decl);
  for (const decl of [
    "padding: var(--sdt-a, var(--app-pad, 8px))",
    "padding: VAR(--sdt-a, 8px)",
    "padding: var(--sdt-a, var(--app-pad))",
  ])
    assert.equal(found(`.sdt-x { ${decl} }`, "THEME-21").length, 1, decl);
  for (const decl of [
    "margin-inline-end: calc(-1 * var(--sdt-a, 0.625rem))",
    "padding: var(--sdt-a, var(--sdt-b, 0.5rem))",
    "padding: var(--sdt-a, var(--app-pad, 0.5rem))",
    "padding: var(--sdt-a, 0.5rem 0.625rem)",
    "width: var(--sdt-a, -0.5rem)",
    "padding: 4px",
  ])
    assert.deepEqual(found(`.sdt-x { ${decl} }`, "THEME-21"), [], decl);
});
test("THEME-21: a stylesheet with no length or font-size declaration cannot be checked", () => {
  const r = check(
    fixture({
      ...GOOD,
      "src/lib/styles.css":
        '/* @spec("THEME-10") */\n.sdt-x { border-color: var(--sdt-border, GrayText) }\n',
    }),
  );
  assert.equal(r.code, 3);
  assert.match(r.summary, /^0 length or font-size declaration\(s\) read/);
});
test("THEME-01: colour functions of CSS Color 4 and 5 are colours anywhere in a value", () => {
  for (const value of [
    "rgb(0 0 0 / 50%)",
    "oklch(60% 0.1 200)",
    "color-mix(in srgb, var(--sdt-a, Canvas), 20% white)",
    "1px solid hsl(0 0% 0%)",
  ])
    assert.equal(
      found(`.a { border-color: ${value} }`, "THEME-01").length,
      1,
      value,
    );
});
test("THEME-01: a var() in a property that takes no colour, with no colour in its fallback, is not judged", () => {
  assert.deepEqual(
    found(".a { padding: var(--sdt-pad, 0.5rem) }", "THEME-01"),
    [],
  );
  assert.equal(
    found(".a { padding: var(--sdt-pad, red) }", "THEME-01").length,
    1,
  );
});
test("THEME-01: a url() and a string are not read for colours", () => {
  assert.deepEqual(
    found('.a { background-image: url(red.png); content: "red" }', "THEME-01"),
    [],
  );
});
// @spec("EXP-07")
test("EXP-07: a url(), src() or image-set() in a declaration or an at-rule's prelude is a finding, named by where it is", () => {
  assert.deepEqual(
    found(
      '.a { background-image: url(x.png) } .b { background: -webkit-image-set("x.png" 1x) } @font-face { font-family: sdt-x; src: src("x.woff2") } @namespace svg url(http://www.w3.org/2000/svg); .c { mask: image-set("y.png" 1x), URL(z.svg) }',
      "EXP-07",
    ),
    [
      "background-image: url() loads a resource",
      "background: -webkit-image-set() loads a resource",
      "src: src() loads a resource",
      "@namespace: url() loads a resource",
      "mask: image-set() loads a resource",
      "mask: URL() loads a resource",
    ],
  );
});
test("EXP-07: a url() in a nested rule and one spelled in a string are findings", () => {
  assert.deepEqual(
    found(
      '@media (min-width: 1px) { .a { background: url(x.png) } } .b { content: "url(x)" }',
      "EXP-07",
    ),
    ["background: url() loads a resource", "content: url() loads a resource"],
  );
});
test("EXP-07: a name that only ends in url or src, a local() font and an @import (THEME-04's) are not its findings", () => {
  assert.deepEqual(
    found(
      '.a { --x: var(--sdt-url, none); filter: sdturl(1); grid-area: imgsrc; content: "a url" } @font-face { font-family: sdt-x; src: local(sdt-x) } @import "x.css"; @import url("y.css");',
      "EXP-07",
    ),
    [],
  );
});
test("THEME-01: the declarations read are counted, those inside forced-colors included", () => {
  assert.equal(
    analyse(
      "@media (forced-colors: active) { .a { color: Canvas } } .b { color: inherit }",
      CANARY_SPECS,
    ).reads.declarations,
    2,
  );
});

test("THEME-04: the findings say which stylesheets and which component", () => {
  assert.deepEqual(
    layout(LAYOUT_CANARIES[1].files).map((f) => f.message),
    ["2 stylesheets: src/lib/styles.css, src/lib/more.css"],
  );
  assert.deepEqual(
    layout(LAYOUT_CANARIES[3].files).map((f) => f.message),
    ["src/lib/A.svelte holds a <style> block"],
  );
});
test("THEME-04: a css file outside src/lib and a <style> element nested in markup are not this statement's", () => {
  assert.deepEqual(
    layout({
      "src/lib/styles.css": "",
      "site/app.css": "",
      "src/lib/A.svelte": "<svelte:head><style>.x{}</style></svelte:head>",
    }),
    [],
  );
});

test("THEME-02: the names a stylesheet reads are collected from every var(), once each, fallbacks included", () => {
  assert.deepEqual(
    analyse(
      ".a { color: var(--sdt-a, Canvas); border-color: var(--sdt-b, var(--sdt-a, Canvas)); padding: var(--app-x, 1px) }",
      CANARY_SPECS,
    ).reads.tokens,
    ["--sdt-a", "--sdt-b"],
  );
});

test("THEME-34: a set is its rule's exact selector; a name defined elsewhere or only read does not count", () => {
  assert.deepEqual(
    tokenSet(
      ["--sdt-border"],
      '[data-theme="light"] { --sdt-border: #767676 } .dark { --sdt-border: #8a8a8a } [data-theme="dark"] { color: var(--sdt-border, red) }',
    ),
    [
      {
        id: "THEME-34",
        message:
          '--sdt-border is not defined in the dark set [data-theme="dark"]',
      },
    ],
  );
});

// ---- the step over a repository: a fixture is a git repository holding the files the step reads
const SPEC_TEXT = `# Spec

**THEME-10** A real-browser statement.
- Reason: r.
- Layer: real browser (Chromium, Firefox, WebKit).

**THEME-12** A static statement.
- Reason: r.
- Layer: static check.

**THEME-33** Pairs.
- Examples (the list):

  | Foreground | Backgrounds | Ratio |
  |---|---|---|
  | a | b; c | 3 |
`;
const PAIRS =
  "## Token pairs\n\n| Foreground role | Foreground token | Background role | Background token | Ratio |\n|---|---|---|---|---|\n| a | `--sdt-border` | b | none | 3 |\n| a (the note) | `--sdt-border` | c | none | 3.5 |\n";
const GUIDE = `## Tokens\n\n| Token | Paints | Fallback |\n|---|---|---|\n| \`--sdt-border\` | x | \`GrayText\` |\n\n${PAIRS}`;
const GOOD_SHEET =
  '/* @spec("THEME-10") */\n.sdt-x { border-color: var(--sdt-border, GrayText); padding: 0 }\n';
const tmp = mkdtempSync(join(tmpdir(), "check-stylesheet-"));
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
const GOOD_SET =
  '[data-theme="light"] { --sdt-border: #767676; --sdt-surface: #fff }\n[data-theme="dark"] { --sdt-border: #8a8a8a; --sdt-surface: #000 }\n';
const GOOD = {
  "src/lib/styles.css": GOOD_SHEET,
  [TOKEN_SET]: GOOD_SET,
  "spec/table.md": SPEC_TEXT,
  "docs/styling.md": GUIDE,
};
const run = (root: string): { status: number | null; out: string } => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-stylesheet.ts"), "--root", root],
    { encoding: "utf8" },
  );
  return { status: r.status, out: r.stdout };
};

test("the step passes on a stylesheet that every statement accepts, exit 0, and says what it read", () => {
  const r = run(fixture(GOOD));
  assert.equal(r.status, 0, r.out);
  assert.match(
    r.out,
    /PASS check-stylesheet: 2 declaration\(s\), 1 selector\(s\), 1 rule\(s\), 1 token name\(s\), 1 length or font-size declaration\(s\) read; 1 token table name\(s\) defined in the light and the dark set; 2 token pair\(s\) compared in the light and the dark set, 0 skipped \(the browser's own\); canaries found/,
  );
});
test("the step exits 1 with each finding listed when a statement finds one", () => {
  const r = run(
    fixture({
      ...GOOD,
      "src/lib/styles.css": `${GOOD_SHEET}.sdt-y { color: #333; field-sizing: content; border-color: var(--sdt-unlisted, Canvas) }\n`,
    }),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /THEME-01 .*color: #333/);
  assert.match(
    r.out,
    /THEME-57 src\/lib\/styles\.css: \d+:\d+ Property 'field-sizing'/,
  );
  assert.match(r.out, /THEME-13 .*\.sdt-y: no marker comment/);
  assert.match(
    r.out,
    /THEME-02 .*--sdt-unlisted is read by the stylesheet and not in the token table/,
  );
});
// The canary rows run in the step (check), not as tests of their own (#475): a row that misses its stated result, in
// any of the six tables, is could not check and is named.
const MISS = "a planted row whose stated result is wrong";
function missed<T extends { row: string }>(table: T[], wrong: T, id: string) {
  table.push({ ...wrong, row: MISS });
  try {
    const r = check(fixture(GOOD));
    assert.equal(r.code, 3, r.summary);
    assert.deepEqual(r.details, [`${id}: ${MISS}`]);
  } finally {
    table.pop();
  }
}
function miss(table: string, plant: () => void) {
  void test(
    `a ${table} canary row that misses its stated result is could not check, and is named`,
    plant,
  );
}
// Each judgment is planted in both directions: a row that says found and finds nothing, and one that says not found
// and finds; a row that says cannot and reads, and one that says pass and cannot read.
miss("THEME-01 to THEME-13", () => {
  for (const found of [true, false]) {
    const rule = CANARIES.find((c) => c.found === found)!;
    missed(CANARIES, { ...rule, found: !found }, rule.id);
  }
});
miss("THEME-04", () => {
  for (const found of [true, false]) {
    const box = LAYOUT_CANARIES.find((c) => c.found === found)!;
    missed(LAYOUT_CANARIES, { ...box, found: !found }, "THEME-04");
  }
});
miss("THEME-02", () => {
  const pass = TOKEN_CANARIES.find((c) => c.expect === "pass")!;
  const cannot = TOKEN_CANARIES.find((c) => c.expect === "cannot")!;
  missed(TOKEN_CANARIES, { ...pass, expect: "never said" }, "THEME-02");
  missed(TOKEN_CANARIES, { ...pass, expect: "cannot" }, "THEME-02");
  missed(TOKEN_CANARIES, { ...cannot, expect: "pass" }, "THEME-02");
  // a second finding the row does not state is a miss too
  const one = TOKEN_CANARIES.find(
    (c) => !["pass", "cannot"].includes(c.expect),
  )!;
  missed(
    TOKEN_CANARIES,
    { ...one, read: [...one.read, "--sdt-other"] },
    "THEME-02",
  );
});
miss("THEME-47", () => {
  const guide = GUIDE_CANARIES[0];
  missed(
    GUIDE_CANARIES,
    { ...guide, expect: [...guide.expect, "never said"] },
    "THEME-47",
  );
});
miss("THEME-57", () => {
  const clean = FLOOR_CANARIES.find((c) => c.expect === null)!;
  const finds = FLOOR_CANARIES.find((c) => c.expect !== null)!;
  missed(FLOOR_CANARIES, { ...clean, expect: "never said" }, "THEME-57");
  missed(FLOOR_CANARIES, { ...finds, expect: null }, "THEME-57");
});
miss("THEME-34", () => {
  const set = TOKEN_SET_CANARIES.find((c) => c.expect !== "cannot")!;
  const cannot = TOKEN_SET_CANARIES.find((c) => c.expect === "cannot")!;
  missed(
    TOKEN_SET_CANARIES,
    { ...set, expect: [...set.expect, "never said"] },
    "THEME-34",
  );
  missed(TOKEN_SET_CANARIES, { ...set, expect: "cannot" }, "THEME-34");
  missed(TOKEN_SET_CANARIES, { ...cannot, expect: [] }, "THEME-34");
});
miss("THEME-33", () => {
  const rows = PAIR_CANARIES.find((c) => c.expect !== "cannot")!;
  const cannot = PAIR_CANARIES.find((c) => c.expect === "cannot")!;
  missed(
    PAIR_CANARIES,
    { ...rows, expect: [...rows.expect, "never said"] },
    "THEME-33",
  );
  missed(PAIR_CANARIES, { ...rows, expect: "cannot" }, "THEME-33");
  missed(PAIR_CANARIES, { ...cannot, expect: [] }, "THEME-33");
});
miss("THEME-17", () => {
  const finds = CONTRAST_CANARIES.find((c) => c.expect !== "cannot")!;
  const cannot = CONTRAST_CANARIES.find((c) => c.expect === "cannot")!;
  missed(
    CONTRAST_CANARIES,
    { ...finds, expect: [...finds.expect, "never said"] },
    "THEME-17",
  );
  missed(CONTRAST_CANARIES, { ...finds, expect: "cannot" }, "THEME-17");
  missed(CONTRAST_CANARIES, { ...cannot, expect: [] }, "THEME-17");
});
test("THEME-17: a token pair below the ratio its table asks is a finding of the step naming the set and the ratio", () => {
  const r = check(
    fixture({
      ...GOOD,
      [TOKEN_SET]: GOOD_SET.replace("#767676", "#aaaaaa"),
    }),
  );
  const details = r.details.join("\n");
  const expected = `THEME-17 ${TOKEN_SET}: light set: "a" on "b" is 2.32, the table asks 3`;
  assert.ok(details.includes(expected), details);
});
test("THEME-17: the repository's own example set meets every ratio its styling guide asks", () => {
  const read = (f: string): string => readFileSync(join(HERE, "..", f), "utf8");
  const r = tokenContrast(read("docs/styling.md"), read(TOKEN_SET));
  if (typeof r === "string") assert.fail(r);
  assert.deepEqual(r.findings, []);
  assert.ok(
    r.skipped > 0,
    "the guide's browser's-own rows are counted as skipped",
  );
});
test("THEME-17: a token value that is not hex or rgb() cannot be checked, and the step says which", () => {
  const r = check(
    fixture({
      ...GOOD,
      [TOKEN_SET]: GOOD_SET.replace(
        "#767676",
        "color-mix(in srgb, #000, #fff)",
      ),
    }),
  );
  assert.equal(r.code, 3);
  assert.match(
    r.summary,
    /light set: --sdt-border color-mix\(in srgb, #000, #fff\) is not hex or rgb\(\)/,
  );
});
test("THEME-33: a guide that lacks a listed pair is a finding of the step naming it", () => {
  const r = check(
    fixture({
      ...GOOD,
      "docs/styling.md": GUIDE.replace(/\| a \(the note\).*\n/, ""),
    }),
  );
  assert.match(
    r.details.join("\n"),
    /THEME-33 docs\/styling\.md: no row for "a" on "c"/,
  );
});
test("THEME-33: a spec without the list cannot be checked", () => {
  const r = check(
    fixture({
      ...GOOD,
      "spec/table.md": SPEC_TEXT.replace(/\*\*THEME-33\*\*[\s\S]*$/, ""),
    }),
  );
  assert.equal(r.code, 3, r.summary);
  assert.match(r.summary, /THEME-33/);
});
test("THEME-33: the repository's own styling guide holds every pair its spec lists", () => {
  const read = (f: string): string => readFileSync(join(HERE, "..", f), "utf8");
  assert.deepEqual(
    tokenPairs(read("spec/table.md"), read("docs/styling.md")),
    [],
  );
});
test("the step exits 3 when the token table cannot be read", () => {
  const files: Record<string, string> = { ...GOOD };
  delete files["docs/styling.md"];
  const r = run(fixture(files));
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /COULD NOT CHECK check-stylesheet: .*docs\/styling\.md/);
});
test("THEME-47: a guide without the token-pair table is a finding of the step", () => {
  const r = check(
    fixture({ ...GOOD, "docs/styling.md": GUIDE.replace(PAIRS, "") }),
  );
  assert.equal(r.code, 1, r.summary);
  assert.match(
    r.details.join("\n"),
    /THEME-47 docs\/styling\.md: no table under the heading ## Token pairs/,
  );
});
test("THEME-47: a guide without the token table is a finding of the step, not could-not-check", () => {
  const r = check(fixture({ ...GOOD, "docs/styling.md": PAIRS }));
  assert.equal(r.code, 1, r.summary);
  assert.match(
    r.details.join("\n"),
    /THEME-47 docs\/styling\.md: no table under the heading ## Tokens/,
  );
});
test("THEME-47: a token whose Paints cell is blank (empty, or only spaces) is a finding of the step naming the token", () => {
  const paints = "| `--sdt-border` | x | `GrayText` |";
  assert.ok(GUIDE.includes(paints), "the guide has no row to blank");
  for (const blank of ["", "   "]) {
    const r = check(
      fixture({
        ...GOOD,
        "docs/styling.md": GUIDE.replace(
          paints,
          `| \`--sdt-border\` |${blank}| \`GrayText\` |`,
        ),
      }),
    );
    assert.equal(r.code, 1, `blank "${blank}": ${r.summary}`);
    assert.match(
      r.details.join("\n"),
      /THEME-47 docs\/styling\.md: --sdt-border has a blank Paints cell/,
    );
  }
});
test("THEME-34: a token table name the dark set leaves out is a finding of the step", () => {
  const r = check(
    fixture({
      ...GOOD,
      [TOKEN_SET]: '[data-theme="light"] { --sdt-border: #767676 }\n',
    }),
  );
  assert.equal(r.code, 1);
  assert.match(
    r.details.join("\n"),
    /THEME-34 site\/src\/example-tokens\.css: --sdt-border is not defined in the dark set/,
  );
});
test("THEME-34: no example token set tracked cannot be checked", () => {
  const files: Record<string, string> = { ...GOOD };
  delete files[TOKEN_SET];
  const r = check(fixture(files));
  assert.equal(r.code, 3);
  assert.match(r.summary, /site\/src\/example-tokens\.css is not tracked/);
});
test("a marker names a statement the tracked specs hold, and only a real-browser one passes", () => {
  const sheet = (id: string): string =>
    `/* @spec("${id}") */\n.sdt-x { color: inherit }\n`;
  for (const [id, part] of [
    ["THEME-12", "THEME-12 is not a real-browser statement"],
    ["THEME-99", "no spec holds THEME-99"],
  ])
    assert.match(
      check(fixture({ ...GOOD, "src/lib/styles.css": sheet(id) })).details.join(
        "\n",
      ),
      new RegExp(part),
    );
});
test("no stylesheet under src/lib is a finding of THEME-04", () => {
  const files: Record<string, string> = { ...GOOD };
  delete files["src/lib/styles.css"];
  const r = check(fixture(files));
  assert.equal(r.code, 1);
  assert.match(r.details.join("\n"), /THEME-04 no stylesheet under src\/lib/);
});
test("no spec file tracked cannot be checked", () => {
  const files: Record<string, string> = { ...GOOD };
  delete files["spec/table.md"];
  assert.equal(check(fixture(files)).code, 3);
});
test("a stylesheet with 0 declarations or 0 rules cannot be checked", () => {
  const r = check(
    fixture({ ...GOOD, "src/lib/styles.css": '@charset "utf-8";\n' }),
  );
  assert.equal(r.code, 3);
  assert.match(r.summary, /^0 declaration\(s\) read/);
});
test("a folder that is not a git repository cannot be checked", () => {
  assert.equal(check(join(tmp, "not-a-repository")).code, 3);
});
test("an unknown argument is a usage error, exit 2", () => {
  const r = spawnSync(
    process.execPath,
    [join(HERE, "check-stylesheet.ts"), "--nope"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 2);
});
test("THEME-01: only a plain (forced-colors: active) query exempts its rules, not a negated or an or-ed one", () => {
  for (const query of [
    "not (forced-colors: active)",
    "(min-width: 1px), (forced-colors: active)",
  ])
    assert.equal(
      found(`@media ${query} { .a { color: red } }`, "THEME-01").length,
      1,
      query,
    );
});
