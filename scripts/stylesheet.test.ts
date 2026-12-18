// The package stylesheet's lint rules, each row a stylesheet the config must flag or pass: stylelint.config.mjs
// (PRD-T1, THEME-04, 12, 46, 57 and EXP-07) and eslint.css.config.mjs (the PRD-E1 floor, THEME-57).
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { ESLint } from "eslint";
import stylelint from "stylelint";

const ROOT = join(import.meta.dirname, "..");
const configFile = join(ROOT, "stylelint.config.mjs");

type Row = [css: string, flagged: boolean];

// THEME-12: one class at most, pseudo-elements not counted; no !important
const THEME_12: Row[] = [
  [".sdt-a .sdt-b { color: inherit }", true],
  [".sdt-row:not(:last-child) { color: inherit }", true],
  ["#x { color: inherit }", true],
  [":is(.sdt-a, .sdt-b .sdt-c) { color: inherit }", true],
  [".sdt-a:has(.sdt-b) { color: inherit }", true],
  [".sdt-a td { color: inherit }", true],
  [".sdt-x { color: inherit !important }", true],
  [".sdt-x { color: inherit }", false],
  [".sdt-x::after { content: '' }", false],
  [".sdt-x:before { content: '' }", false],
  [".sdt-row:where(:not(:last-child)) { color: inherit }", false],
  [":where(.sdt-table > tbody) > tr { color: inherit }", false],
];

const ROWS: Row[] = [
  // THEME-57: no nested rule
  [".sdt-a { & .sdt-b { color: inherit } }", true],
  // THEME-04: no cascade layer, no import
  ["@layer sdt { .sdt-x { color: inherit } }", true],
  ['@import "./more.css";', true],
  ["@LAYER sdt { .sdt-x { color: inherit } }", true],
  ['@IMPORT "./more.css";', true],
  // THEME-46: the stylesheet defines no token
  [".sdt { --sdt-cell-padding-block: 0.25rem }", true],
  ["@media (min-width: 1px) { .sdt { --sdt-a: 1px } }", true],
  [
    "@property --sdt-x { syntax: '*'; inherits: true; initial-value: 1px }",
    true,
  ],
  [".sdt-x { padding-block: var(--sdt-cell-padding-block, 0.25rem) }", false],
  // no comment switches a rule off
  ["/* stylelint-disable */ .sdt-x { color: #333 }", true],
  // EXP-07: the stylesheet loads nothing
  [".sdt-x { background-image: url(x.png) }", true],
  [".sdt-x { background-image: URL(x.png) }", true],
  [".sdt-x { background-image: image-set('x.png' 1x) }", true],
];

// PRD-T1 (the retired THEME-01's example rows, and the forms around them): every colour value reads a --sdt-* property
// whose fallback, followed through further --sdt-* properties, is a system colour or a color-mix() of two system colours
// or transparent; keywords, a zero-width border and declarations inside @media (forced-colors: active) are left out
const T1: Row[] = [
  [".sdt-x { color: #333 }", true],
  [".sdt-x { border: 1px solid blue }", true],
  [".sdt-x { color: rgb(0 0 0) }", true],
  [".sdt-x { color: RGB(0 0 0) }", true],
  [".sdt-x { color: light-dark(Canvas, CanvasText) }", true],
  [".sdt-x { color: var(--sdt-text, #333) }", true],
  [".sdt-x { color: var(--sdt-text) }", true],
  [".sdt-x { color: var(--sdt-text,) }", true],
  [".sdt-x { color: var(--sdt-a, var(--sdt-b, #333)) }", true],
  [".sdt-x { color: var(--sdt-a, var(--app-b, CanvasText)) }", true],
  [".sdt-x { color: var(--sdt-a, var(--app-b, var(--sdt-c, Canvas))) }", true],
  [".sdt-x { color: var(--sdt-a, var(--sdt-b)) }", true],
  [".sdt-x { border: var(--sdt-a, var(--sdt-b, Canvas) #333) }", true],
  [".sdt-x { border: var(--sdt-a, var(--sdt-b, Canvas) Canvas) }", true],
  [
    ".sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, var(--sdt-b, Canvas))) }",
    true,
  ],
  [".sdt-x { color: var(--app-text, CanvasText) }", true],
  [".sdt-x { color: VAR(--app-text, CanvasText) }", true],
  [".sdt-x { color: Canvas }", true],
  [".sdt-x { color: CANVAS }", true],
  [".sdt-x { box-shadow: 0 0 0 1px Highlight }", true],
  ["@media (min-width: 1px) { .sdt-x { color: Canvas } }", true],
  [
    ".sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, Canvas)) }",
    true,
  ],
  [".sdt-x { color: color-mix(in srgb, CanvasText 30%, Canvas) }", true],
  [
    ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas, GrayText)) }",
    true,
  ],
  [
    ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30% 40%, Canvas)) }",
    true,
  ],
  [".sdt-x { color: var(--sdt-a, light-dark(Canvas, CanvasText)) }", true],
  // a gradient: a colour of its own inside one is flagged, the tokens' system colours are not
  [".sdt-x { background-image: linear-gradient(red, transparent) }", true],
  [".sdt-x { background-image: linear-gradient(#333, transparent) }", true],
  [
    ".sdt-x { background-image: linear-gradient(red, var(--sdt-a, Canvas)) }",
    true,
  ],
  [
    ".sdt-x { background-image: linear-gradient(Canvas, var(--sdt-a, Canvas)) }",
    true,
  ],
  [
    ".sdt-x { background-image: linear-gradient(var(--app-a, Canvas), transparent) }",
    true,
  ],
  [".sdt-x { color: var(--sdt-text, CanvasText) }", false],
  [
    ".sdt-x { border-color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas)) }",
    false,
  ],
  [
    ".sdt-x { background: var(--sdt-a, color-mix(in oklab, CanvasText 4%, transparent)) }",
    false,
  ],
  [".sdt-x { color: var(--sdt-a, var(--sdt-b, CanvasText)) }", false],
  [
    ".sdt-x { border: 2px dashed var(--sdt-a, var(--sdt-b, var(--sdt-c, color-mix(in srgb, CanvasText 55%, Canvas)))) }",
    false,
  ],
  // a zero-width border paints nothing (a named colour in one stays color-named's finding)
  [".sdt-x { color: currentColor; border: 0 solid Canvas }", false],
  [
    "@media (forced-colors: active) { .sdt-x { outline-color: Highlight } }",
    false,
  ],
  [".sdt-x { background: transparent }", false],
  [".sdt-x { color: inherit }", false],
  [
    ".sdt-x { background-image: linear-gradient(var(--sdt-a, Canvas), transparent) }",
    false,
  ],
  // a token read for something other than a colour is not PRD-T1's, in a shorthand too; with no fallback it may be one
  [
    ".sdt-x { border: var(--sdt-bw, 1px) solid var(--sdt-c, CanvasText) }",
    false,
  ],
  [
    ".sdt-x { box-shadow: 0 0 0 var(--sdt-ring, 2px) var(--sdt-c, CanvasText) }",
    false,
  ],
  [".sdt-x { text-decoration: var(--sdt-deco, underline) }", false],
  [".sdt-x { border: 1px solid var(--sdt-c) }", true],
  [
    ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText .5%, Canvas)) }",
    false,
  ],
  // only a border or outline of width 0 is left out, not a 0 of another border property
  [".sdt-x { border-image: linear-gradient(Canvas, Canvas) 0 0 1 0 }", true],
  // a token read for something other than a colour is not PRD-T1's
  [".sdt-x { padding-block: var(--sdt-pad, 0.25rem) }", false],
];

async function holds(rows: Row[]): Promise<void> {
  for (const [code, flagged] of rows) {
    const { results } = await stylelint.lint({ code, configFile });
    // A row that does not parse proves no rule
    assert.ok(
      !results[0].warnings.some((w) => w.rule === "CssSyntaxError"),
      code,
    );
    const warnings = results[0].warnings.map((w) => w.text);
    assert.equal(
      warnings.length > 0,
      flagged,
      `${code}\n${warnings.join("\n")}`,
    );
  }
}

// @spec("THEME-12")
test("THEME-12: a selector above one class, pseudo-elements not counted, or !important is flagged", () =>
  holds(THEME_12));

for (const [code, flagged] of T1)
  test(`PRD-T1: ${flagged ? "flags" : "passes"} ${code}`, () =>
    holds([[code, flagged]]));

for (const [code, flagged] of ROWS)
  test(`${flagged ? "flags" : "passes"} ${code}`, () =>
    holds([[code, flagged]]));

const eslint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: join(ROOT, "eslint.css.config.mjs"),
});
const FLOOR: Row[] = [
  [".sdt-x { field-sizing: content }", true],
  [".sdt-a { & .sdt-b { color: inherit } }", true],
  [
    "@supports (field-sizing: content) { .sdt-x { field-sizing: content } }",
    false,
  ],
  [".sdt-x { clip: rect(0, 0, 0, 0) }", false],
  [".sdt-x { inset-inline: 0; max-block-size: 100dvh }", false],
];
for (const [code, flagged] of FLOOR)
  test(`floor: ${flagged ? "flags" : "passes"} ${code}`, async () => {
    const [r] = await eslint.lintText(code, { filePath: "styles.css" });
    assert.equal(r.messages.length > 0, flagged, JSON.stringify(r.messages));
  });
