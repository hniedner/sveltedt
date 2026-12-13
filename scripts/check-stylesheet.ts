// check-stylesheet: THEME-01, 02, 04, 12, 13, 21, 34, 46, 47 and 57 and EXP-07 (spec/table.md) over the package's
// stylesheet, the example token set and the styling guide.
//   node scripts/check-stylesheet.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import css from "@eslint/css";
import { Linter } from "eslint";
import postcss, { CssSyntaxError, list } from "postcss";
import type { AtRule, ChildNode, Declaration, Node, Root, Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import { parse } from "svelte/compiler";
import { isResult, result, scriptMain, trackedFiles } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { contrast } from "./contrast.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import { parseSpec } from "./trace.ts";

export interface Finding {
  id: string;
  message: string;
}
export interface Reads {
  selectors: number;
  declarations: number;
  rules: number;
  /** The distinct `--sdt-*` names the declarations read, in order of first use. */
  tokens: string[];
  /** The length and font-size declarations THEME-21 reads. */
  sizes: number;
}
/** One row of a statement's example table: the stylesheet it plants and whether the statement must find it. */
export interface Canary {
  id: string;
  row: string;
  css: string;
  found: boolean;
}

/** The statements the canary stylesheets may name, each with whether it is a real-browser statement (THEME-13). */
export const CANARY_SPECS = new Map([
  ["THEME-10", true],
  ["THEME-12", false],
]);

export const CANARIES: Canary[] = [
  {
    id: "THEME-12",
    row: ".sdt-a .sdt-b",
    css: ".sdt-a .sdt-b { color: inherit }",
    found: true,
  },
  {
    id: "THEME-12",
    row: ".sdt-row:not(:last-child)",
    css: ".sdt-row:not(:last-child) { color: inherit }",
    found: true,
  },
  { id: "THEME-12", row: "#x", css: "#x { color: inherit }", found: true },
  {
    id: "THEME-12",
    row: ":is() with a compound argument",
    css: ":is(.sdt-a, .sdt-b .sdt-c) { color: inherit }",
    found: true,
  },
  {
    id: "THEME-12",
    row: ":has()",
    css: ".sdt-a:has(.sdt-b) { color: inherit }",
    found: true,
  },
  {
    id: "THEME-12",
    row: "a nested rule",
    css: ".sdt-a { & .sdt-b { color: inherit } }",
    found: true,
  },
  {
    id: "THEME-12",
    row: "!important",
    css: ".sdt-x { color: inherit !important }",
    found: true,
  },
  {
    id: "THEME-12",
    row: "one class",
    css: ".sdt-x { color: inherit }",
    found: false,
  },
  {
    id: "THEME-12",
    row: "a pseudo-element is left out",
    css: '.sdt-x::after { content: "" }',
    found: false,
  },
  {
    id: "THEME-12",
    row: ":where() counts 0",
    css: ".sdt-row:where(:not(:last-child)) { color: inherit }",
    found: false,
  },
  {
    id: "THEME-13",
    row: "a marker before the rule",
    css: '/* @spec("THEME-10") */ .sdt-x { color: inherit }',
    found: false,
  },
  {
    id: "THEME-13",
    row: "no marker",
    css: ".sdt-x { color: inherit }",
    found: true,
  },
  {
    id: "THEME-13",
    row: "no spec holds the id",
    css: '/* @spec("THEME-99") */ .sdt-x { color: inherit }',
    found: true,
  },
  {
    id: "THEME-13",
    row: "the statement is not a real-browser one",
    css: '/* @spec("THEME-12") */ .sdt-x { color: inherit }',
    found: true,
  },
  {
    id: "THEME-13",
    row: "a marked rule inside @media",
    css: '@media (min-width: 40rem) { /* @spec("THEME-10") */ .sdt-x { color: inherit } }',
    found: false,
  },
  {
    id: "THEME-13",
    row: "a marker before the @media does not mark the rule inside",
    css: '/* @spec("THEME-10") */ @media (min-width: 40rem) { .sdt-x { color: inherit } }',
    found: true,
  },
  {
    id: "THEME-13",
    row: "@keyframes is one rule",
    css: '/* @spec("THEME-10") */ @keyframes sdt-spin { from { opacity: 0 } to { opacity: 1 } }',
    found: false,
  },
  {
    id: "THEME-13",
    row: "a second rule after one marker",
    css: '/* @spec("THEME-10") */ .sdt-x { color: inherit } .sdt-y { color: inherit }',
    found: true,
  },
  {
    id: "THEME-13",
    row: "another comment between the marker and the rule",
    css: '/* @spec("THEME-10") */ /* note */ .sdt-x { color: inherit }',
    found: true,
  },
  {
    id: "THEME-13",
    row: "@font-face with no marker",
    css: "@font-face { font-family: sdt-x; src: local(sdt-x) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "color: #333",
    css: ".sdt-x { color: #333 }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a shorthand with a named colour",
    css: ".sdt-x { border: 1px solid blue }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a gradient with one raw colour",
    css: ".sdt-x { background-image: linear-gradient(red, var(--sdt-a, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a fallback that is not a system colour",
    css: ".sdt-x { color: var(--sdt-text, #333) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "no fallback",
    css: ".sdt-x { color: var(--sdt-text) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a nested --sdt-* fallback that ends in a colour that is not a system colour",
    css: ".sdt-x { color: var(--sdt-a, var(--sdt-b, #333)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a nested fallback that reads a property without the --sdt- prefix",
    css: ".sdt-x { color: var(--sdt-a, var(--app-b, CanvasText)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a nested --sdt-* property without a fallback",
    css: ".sdt-x { color: var(--sdt-a, var(--sdt-b)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a raw colour after a nested --sdt-* property in the fallback",
    css: ".sdt-x { border: var(--sdt-a, var(--sdt-b, Canvas) #333) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with a raw operand beside an --sdt-* property",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, var(--sdt-b, Canvas))) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a chain through a property without the prefix, with an --sdt-* property after it",
    css: ".sdt-x { color: var(--sdt-a, var(--app-b, var(--sdt-c, Canvas))) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "not the --sdt- prefix",
    css: ".sdt-x { color: var(--app-text, CanvasText) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a system colour outside forced-colors and outside a fallback",
    css: ".sdt-x { color: Canvas }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with a raw operand",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix that is no fallback",
    css: ".sdt-x { color: color-mix(in srgb, CanvasText 30%, Canvas) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix of three operands",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas, GrayText)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix of one operand",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with no colour space",
    css: ".sdt-x { color: var(--sdt-a, color-mix(CanvasText 30%, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix in an unknown colour space",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in red, CanvasText 30%, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with a raw second operand",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, #333)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with a var() operand",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, var(--sdt-b, Canvas) 30%, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix operand with two percentages",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30% 40%, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix with no percentage",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText, Canvas)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a mix with a percentage before its colour",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, 30% CanvasText, Canvas)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a mix operand of two system colours",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText Canvas, Canvas)) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a mix in a polar space with a hue method",
    css: ".sdt-x { color: var(--sdt-a, color-mix(in oklch longer hue, CanvasText 30%, Canvas)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a raw mix in a box-shadow",
    css: ".sdt-x { box-shadow: 0 1px 2px color-mix(in srgb, #333 30%, transparent) }",
    found: true,
  },
  {
    id: "THEME-01",
    row: "a --sdt-* property with a system-colour fallback",
    css: ".sdt-x { color: var(--sdt-text, CanvasText) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a --sdt-* property with a mix of two system colours",
    css: ".sdt-x { border-color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a --sdt-* property with a mix of a system colour and transparent",
    css: ".sdt-x { background: var(--sdt-a, color-mix(in oklab, CanvasText 4%, transparent)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a nested --sdt-* fallback that ends in a system colour",
    css: ".sdt-x { color: var(--sdt-a, var(--sdt-b, CanvasText)) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "three --sdt-* levels that end in a mix of system colours",
    css: ".sdt-x { border: 2px dashed var(--sdt-a, var(--sdt-b, var(--sdt-c, color-mix(in srgb, CanvasText 55%, Canvas)))) }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a keyword and a zero-width border",
    css: ".sdt-x { color: currentColor; border: 0 solid red }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "a system colour inside forced-colors",
    css: "@media (forced-colors: active) { .sdt-x { outline-color: Highlight } }",
    found: false,
  },
  {
    id: "THEME-01",
    row: "transparent",
    css: ".sdt-x { background: transparent }",
    found: false,
  },
  {
    id: "THEME-46",
    row: "a --sdt-* property defined in a rule",
    css: ".sdt { --sdt-cell-padding-block: 0.25rem }",
    found: true,
  },
  {
    id: "THEME-46",
    row: "a --sdt-* property registered by @property",
    css: "@property --sdt-x { syntax: '*'; inherits: true; initial-value: 1px }",
    found: true,
  },
  {
    id: "THEME-46",
    row: "a --sdt-* property defined inside @media",
    css: "@media (min-width: 1px) { .sdt { --sdt-a: 1px } }",
    found: true,
  },
  {
    id: "THEME-46",
    row: "a --sdt-* property read with a fallback",
    css: ".sdt-compact td { padding-block: var(--sdt-compact-cell-padding-block, 0.25rem) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "padding-block, a rem fallback",
    css: ".sdt-x { padding-block: var(--sdt-cell-padding-block, 0.5rem) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "padding-block, a px fallback",
    css: ".sdt-x { padding-block: var(--sdt-cell-padding-block, 8px) }",
    found: true,
  },
  {
    id: "THEME-21",
    row: "font-size, inherit",
    css: ".sdt-x { font-size: var(--sdt-body-font-size, inherit) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "font-size, a rem fallback",
    css: ".sdt-x { font-size: var(--sdt-body-font-size, 0.875rem) }",
    found: true,
  },
  {
    id: "THEME-21",
    row: "vertical-align, a keyword token",
    css: ".sdt-x { vertical-align: var(--sdt-header-align, bottom) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "height on a body cell, a rem fallback",
    css: ".sdt-x { height: var(--sdt-row-min-height, 2.5rem) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "height, no fallback",
    css: ".sdt-x { height: var(--sdt-row-min-height) }",
    found: true,
  },
  {
    id: "THEME-21",
    row: "padding-inline, 0",
    css: ".sdt-x { padding-inline: var(--sdt-cell-padding-inline, 0) }",
    found: false,
  },
  {
    id: "THEME-21",
    row: "padding-inline, an em fallback",
    css: ".sdt-x { padding-inline: var(--sdt-cell-padding-inline, 1em) }",
    found: true,
  },
  {
    id: "THEME-21",
    row: "border-radius, a calc() fallback",
    css: ".sdt-x { border-radius: var(--sdt-radius, calc(0.25rem + 1px)) }",
    found: true,
  },
  {
    id: "THEME-04",
    row: "a layer",
    css: "@layer sdt { .sdt-x { color: inherit } }",
    found: true,
  },
  {
    id: "THEME-04",
    row: "an import",
    css: '@import "./more.css";',
    found: true,
  },
  {
    id: "THEME-04",
    row: "neither",
    css: '/* @spec("THEME-10") */ .sdt-x { color: inherit }',
    found: false,
  },
];

// THEME-21: a length property (padding, a width or height in any form, a corner radius) and font-size. A token read in
// any other property (a margin, a gap, a border width) is not scanned: the statement names these properties only
const LENGTH =
  /^(?:padding(?:-[\w-]+)?|(?:(?:min|max)-)?(?:width|height|inline-size|block-size)|border(?:-[\w-]+)?-radius)$/i;
const REM = /^-?(?:\d+\.?\d*|\.\d+)rem$/;
const VAR = /^var\(/i;

/**
 * Each `var()` of a value whose name matches `names`, with its fallback as written (undefined: none); a fallback's own
 * var() is read too. CSS function names ignore case, so `VAR(` is read as `var(`.
 */
function varReads(
  value: string,
  names = "--sdt-[\\w-]+",
): { name: string; fallback?: string; start: number; end: number }[] {
  const found: {
    name: string;
    fallback?: string;
    start: number;
    end: number;
  }[] = [];
  for (const start of value.matchAll(
    new RegExp(`var\\(\\s*(${names})\\s*(,?)`, "gi"),
  )) {
    let depth = 1;
    let end = start.index + start[0].length;
    while (end < value.length && depth > 0) {
      if (value[end] === "(") depth++;
      else if (value[end] === ")") depth--;
      end++;
    }
    found.push({
      name: start[1],
      fallback: start[2]
        ? value.slice(start.index + start[0].length, end - 1).trim()
        : undefined,
      start: start.index,
      end,
    });
  }
  return found;
}

/**
 * The value a fallback ends in, following a var() of a name `names` matches to its own fallback; undefined where one
 * has none, or reads a name `names` does not match.
 */
function lastFallback(
  fallback: string | undefined,
  names = "--[\\w-]+",
): string | undefined {
  let last = fallback;
  while (last !== undefined && VAR.test(last)) {
    // Only a var() that is the whole value counts: a name `names` skips must not hand on to a later var(), and a
    // colour written after the var() must not go unread
    const read = varReads(last, names)[0];
    last =
      read?.start === 0 && read.end === last.length ? read.fallback : undefined;
  }
  return last;
}

/** THEME-21's finding for a declaration, or null: each token read falls back to 0 or rem, a font size to inherit. */
function sizeProblem(prop: string, value: string): string | null {
  const font = /^font-size$/i.test(prop);
  const wrong = varReads(value).find(({ fallback }) => {
    const last = lastFallback(fallback);
    if (last === undefined) return true;
    if (font) return last !== "inherit";
    return !last.split(/\s+/).every((part) => part === "0" || REM.test(part));
  });
  if (!wrong) return null;
  const read = `var(${wrong.name}${wrong.fallback === undefined ? "" : `, ${wrong.fallback}`})`;
  return `${prop}: ${read} does not fall back to ${font ? "inherit" : "0 or a rem value"}`;
}

/** A declaration's findings of THEME-01, THEME-12 and THEME-21, counting what it reads into `reads`. */
function declFindings(node: Declaration, reads: Reads): Finding[] {
  const findings: Finding[] = [];
  reads.declarations++;
  for (const [, name] of node.value.matchAll(/var\(\s*(--sdt-[\w-]+)/gi))
    if (!reads.tokens.includes(name)) reads.tokens.push(name);
  if (LENGTH.test(node.prop) || /^font-size$/i.test(node.prop)) {
    reads.sizes++;
    const problem = sizeProblem(node.prop, node.value);
    if (problem) findings.push({ id: "THEME-21", message: problem });
  }
  if (node.important)
    findings.push({
      id: "THEME-12",
      message: `${node.prop} is declared !important`,
    });
  if (!inForcedColors(node) && !zeroWidth(node.prop, node.value))
    for (const colour of rawColours(node.prop, node.value))
      findings.push({
        id: "THEME-01",
        message: `${node.prop}: ${colour} is not a --sdt-* property with a system-colour fallback`,
      });
  return findings;
}

type Spec = [number, number, number];
const ZERO: Spec = [0, 0, 0];
const ONE_CLASS: Spec = [0, 1, 0];
const plus = (a: Spec, b: Spec): Spec => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const compare = (a: Spec, b: Spec): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const mostSpecific = (list: Spec[]): Spec =>
  list.reduce((m, s) => (compare(s, m) > 0 ? s : m), ZERO);
const LEGACY_ELEMENTS = new Set([
  ":before",
  ":after",
  ":first-line",
  ":first-letter",
]);
// Selectors Level 4: these take their most specific argument; `:where()` counts 0
const TAKE_ARGUMENT = new Set([":is", ":not", ":has", ":matches"]);

/** The specificity of one selector, pseudo-elements left out, a nested rule counted with its parent (`parent`). */
function specOf(sel: selectorParser.Selector, parent: Spec): Spec {
  let own = ZERO;
  let nested = false;
  sel.each((node) => {
    if (node.type === "id") own = plus(own, [1, 0, 0]);
    else if (node.type === "class" || node.type === "attribute")
      own = plus(own, [0, 1, 0]);
    else if (node.type === "tag") own = plus(own, [0, 0, 1]);
    else if (node.type === "nesting") {
      nested = true;
      own = plus(own, parent);
    } else if (node.type === "pseudo") {
      const name = node.value.toLowerCase();
      if (
        name.startsWith("::") ||
        LEGACY_ELEMENTS.has(name) ||
        name === ":where"
      )
        return;
      own = plus(
        own,
        TAKE_ARGUMENT.has(name)
          ? mostSpecific(node.map((arg) => specOf(arg, ZERO)))
          : [0, 1, 0],
      );
    }
  });
  return nested ? own : plus(own, parent);
}

const inKeyframes = (rule: Rule): boolean => {
  for (let p: Node | undefined = rule.parent; p; p = p.parent)
    if (p.type === "atrule" && /keyframes$/i.test((p as AtRule).name))
      return true;
  return false;
};
/** The most specific selector of a rule's list, counted with the rules it is nested in. */
function ruleSpec(
  rule: Rule,
  selectors: (spec: Spec, text: string) => void,
): Spec {
  let outer: Rule | undefined;
  for (let p: Node | undefined = rule.parent; p && !outer; p = p.parent)
    if (p.type === "rule") outer = p as Rule;
  const parent = outer ? ruleSpec(outer, () => {}) : ZERO;
  const specs: Spec[] = [];
  selectorParser((root) =>
    root.each((sel) => {
      const spec = specOf(sel, parent);
      specs.push(spec);
      selectors(spec, sel.toString().trim());
    }),
  ).processSync(rule.selector);
  return mostSpecific(specs);
}

// CSS Color 4: the named colours and the system colours (lower case); `transparent` and `currentColor` are keywords
const words = (list: string): Set<string> => new Set(list.split(" "));
const NAMED = words(
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen",
);
const SYSTEM = words(
  "accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext",
);
const COLOUR_FUNCTION =
  /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)$/i;
// Properties whose value is a colour: a custom property of a var() with no colour in its fallback is judged by this
const COLOUR_PROPERTY =
  /color$|^(?:background(?:-image)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|outline|fill|stroke|box-shadow|text-shadow|text-decoration|column-rule)$/i;

// THEME-01's fallbacks: a system colour, or a color-mix() in a colour space of CSS Color 5 whose two operands are each
// a system colour or transparent with at most one percentage, before or after it
const MIX_SPACE =
  /^in\s+(?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|lab|oklab|xyz|xyz-d50|xyz-d65|hsl|hwb|lch|oklch)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?$/i;
const systemOperand = (operand: string): boolean => {
  const tokens = list.space(operand);
  const percentages = tokens.filter((token) => /^\d+(?:\.\d+)?%$/.test(token));
  const colours = tokens.filter((token) => !percentages.includes(token));
  // One colour, with its percentage before or after it, or none
  return (
    colours.length === 1 &&
    (SYSTEM.has(colours[0].toLowerCase()) ||
      colours[0].toLowerCase() === "transparent") &&
    percentages.length <= 1
  );
};
const systemFallback = (fallback: string): boolean => {
  if (SYSTEM.has(fallback.toLowerCase())) return true;
  const mix = /^color-mix\(([\s\S]*)\)$/i.exec(fallback);
  const [space, ...operands] = mix ? list.comma(mix[1]) : [];
  return (
    MIX_SPACE.test(space?.trim() ?? "") &&
    operands.length === 2 &&
    operands.every(systemOperand)
  );
};

/** THEME-01: the colour values in a declaration's value that are not a --sdt-* property with a system-colour fallback. */
function rawColours(prop: string, value: string): string[] {
  const found: string[] = [];
  for (const part of list.comma(value))
    for (const token of list.space(part)) {
      const call = /^([\w-]+)\(([\s\S]*)\)$/.exec(token);
      if (!call) {
        if (
          /^#[0-9a-f]{3,8}$/i.test(token) ||
          NAMED.has(token.toLowerCase()) ||
          SYSTEM.has(token.toLowerCase())
        )
          found.push(token);
      } else if (call[1].toLowerCase() === "var") {
        const comma = call[2].indexOf(",");
        const fallback = comma < 0 ? "" : call[2].slice(comma + 1).trim();
        // A fallback that reads another --sdt-* property is judged by the value it ends in (as THEME-21's sizes)
        const fine =
          call[2].trim().startsWith("--sdt-") &&
          systemFallback(lastFallback(fallback, "--sdt-[\\w-]+") ?? "");
        if (
          !fine &&
          (COLOUR_PROPERTY.test(prop) || rawColours(prop, fallback).length)
        )
          found.push(token);
      } else if (COLOUR_FUNCTION.test(call[1])) found.push(token);
      else if (call[1].toLowerCase() !== "url")
        found.push(...rawColours(prop, call[2]));
    }
  return found;
}
const inForcedColors = (node: Node): boolean => {
  for (let p = node.parent; p; p = p.parent)
    if (
      p.type === "atrule" &&
      /^\(forced-colors:\s*active\)$/i.test((p as AtRule).params.trim())
    )
      return true;
  return false;
};
// A border or outline of width 0 paints no colour
const zeroWidth = (prop: string, value: string): boolean =>
  /^(?:border|outline)/i.test(prop) &&
  list.space(value).some((t) => /^0(?:\.0+)?[a-z]*$/i.test(t));

const MARKER = /^@spec\("([^"]+)"\)$/;
/** THEME-13: the id of the marker comment directly before a node, or a word for what is wrong with it. */
function markerProblem(
  node: ChildNode,
  specs: Map<string, boolean>,
): string | undefined {
  const before = node.prev();
  const id =
    before?.type === "comment"
      ? MARKER.exec(before.text.trim())?.[1]
      : undefined;
  if (!id) return "no marker comment directly before it";
  if (!specs.has(id)) return `no spec holds ${id}`;
  return specs.get(id) ? undefined : `${id} is not a real-browser statement`;
}
const isMarked = (node: ChildNode): boolean =>
  (node.type === "rule" && !inKeyframes(node)) ||
  (node.type === "atrule" &&
    /^(?:-\w+-)?keyframes$|^font-face$|^property$/i.test(node.name));

/**
 * The CSS functions that load a resource: url() (and its string form src()), image-set() and its prefixed form. A
 * string that only spells one, as in `content: "url(x)"`, is a finding too: the stylesheet needs none.
 */
const LOADS = /(?:-webkit-image-set|\b(?:url|src|image-set))\(/gi;

/** EXP-07 (PRD-S3): a resource the browser would load for the stylesheet is a request the component starts. */
function loadFindings(node: ChildNode): Finding[] {
  const [where, text] =
    node.type === "decl"
      ? [node.prop, node.value]
      : node.type === "atrule" && !/^import$/i.test(node.name)
        ? [`@${node.name}`, node.params]
        : ["", ""];
  return [...text.matchAll(LOADS)].map(([call]) => ({
    id: "EXP-07",
    message: `${where}: ${call}) loads a resource`,
  }));
}

/** The distinct `--sdt-*` names the stylesheet's declarations read (THEME-02's list; REF-06). */
export const tokensRead = (css: string): string[] =>
  analyse(css, CANARY_SPECS).reads.tokens;

export function analyse(
  css: string,
  specs: Map<string, boolean>,
): { reads: Reads; findings: Finding[] } {
  const reads: Reads = {
    selectors: 0,
    declarations: 0,
    rules: 0,
    tokens: [],
    sizes: 0,
  };
  const findings: Finding[] = [];
  postcss.parse(css).walk((node) => {
    if (isMarked(node)) {
      reads.rules++;
      const problem = markerProblem(node, specs);
      if (problem)
        findings.push({
          id: "THEME-13",
          message: `${node.type === "rule" ? node.selector : `@${(node as AtRule).name}`}: ${problem}`,
        });
    }
    // THEME-46: the tokens are the application's, so the stylesheet defines none, by a declaration or by @property
    if (
      node.type === "atrule" &&
      /^property$/i.test(node.name) &&
      node.params.trim().startsWith("--sdt-")
    )
      findings.push({
        id: "THEME-46",
        message: `@property ${node.params.trim()} is defined by the stylesheet`,
      });
    if (node.type === "decl" && node.prop.startsWith("--sdt-"))
      findings.push({
        id: "THEME-46",
        message: `${node.prop} is defined by the stylesheet`,
      });
    if (node.type === "atrule" && /^(?:layer|import)$/i.test(node.name))
      findings.push({
        id: "THEME-04",
        message: `the stylesheet holds an @${node.name} rule`,
      });
    findings.push(...loadFindings(node));
    if (node.type === "rule" && !inKeyframes(node)) {
      ruleSpec(node, (spec, text) => {
        reads.selectors++;
        if (compare(spec, ONE_CLASS) > 0)
          findings.push({
            id: "THEME-12",
            message: `${text} has the specificity (${spec.join(",")}), above (0,1,0)`,
          });
      });
    } else if (node.type === "decl")
      findings.push(...declFindings(node, reads));
  });
  return { reads, findings: [...findings, ...floorFindings(css)] };
}

/** One row of THEME-04's source table: the tracked files it plants (path to text) and whether it must be found. */
export interface LayoutCanary {
  row: string;
  files: Record<string, string>;
  found: boolean;
}
const SHEET = '/* @spec("THEME-10") */ .sdt-x { color: inherit }';
const COMPONENT = '<div class="sdt"></div>';
export const LAYOUT_CANARIES: LayoutCanary[] = [
  {
    row: "the real source: one .css file, no <style> block",
    files: { "src/lib/styles.css": SHEET, "src/lib/A.svelte": COMPONENT },
    found: false,
  },
  {
    row: "a second .css file",
    files: { "src/lib/styles.css": SHEET, "src/lib/more.css": SHEET },
    found: true,
  },
  {
    row: "no .css file",
    files: { "src/lib/A.svelte": COMPONENT },
    found: true,
  },
  {
    row: "a <style> block at the top level of a .svelte file",
    files: {
      "src/lib/styles.css": SHEET,
      "src/lib/A.svelte": `${COMPONENT}<style>.x { color: inherit }</style>`,
    },
    found: true,
  },
];

/** THEME-04, the part that reads files: exactly one stylesheet under src/lib and no <style> block in a component. */
export function layout(files: Record<string, string>): Finding[] {
  const found = (message: string): Finding => ({ id: "THEME-04", message });
  const paths = Object.keys(files);
  const sheets = paths.filter((f) => /^src\/lib\/.+\.css$/.test(f));
  return [
    ...(sheets.length === 1
      ? []
      : [
          found(
            sheets.length
              ? `${sheets.length} stylesheets: ${sheets.join(", ")}`
              : "no stylesheet under src/lib",
          ),
        ]),
    ...paths
      .filter((f) => /^src\/lib\/.+\.svelte$/.test(f) && parse(files[f]).css)
      .map((f) => found(`${f} holds a <style> block`)),
  ];
}

const GUIDE_TABLE = (rows: string): string =>
  `# Styling\n\n## Tokens\n\n| Token | Paints | Fallback |\n|---|---|---|\n${rows}\n\n## Token pairs\n\nText.\n`;
/** One row of THEME-02's table: the names the stylesheet reads, the guide's text, and the verdict it must give. */
export interface TokenCanary {
  row: string;
  read: string[];
  guide: string;
  /** A finding's message part, "pass", or "cannot" for could-not-check. */
  expect: string;
}
export const TOKEN_CANARIES: TokenCanary[] = [
  {
    row: "the table lists exactly the names read",
    read: ["--sdt-border"],
    guide: GUIDE_TABLE("| `--sdt-border` | the divider | `GrayText` |"),
    expect: "pass",
  },
  {
    row: "a name read with no table row",
    read: ["--sdt-border"],
    guide: GUIDE_TABLE(""),
    expect: "--sdt-border is read by the stylesheet and not in the token table",
  },
  {
    row: "a table row no declaration reads",
    read: ["--sdt-border"],
    guide: GUIDE_TABLE(
      "| `--sdt-border` | x | `GrayText` |\n| `--sdt-unused` | x | `Canvas` |",
    ),
    expect: "--sdt-unused is in the token table and no declaration reads it",
  },
  {
    row: "no token table",
    read: ["--sdt-border"],
    guide: "# Styling\n\nNo table.\n",
    expect: "cannot",
  },
  {
    row: "a table without the Fallback column",
    read: ["--sdt-border"],
    guide:
      "## Tokens\n\n| Token | Paints |\n|---|---|\n| `--sdt-border` | x |\n",
    expect: "cannot",
  },
  {
    row: "0 names read from the stylesheet",
    read: [],
    guide: GUIDE_TABLE("| `--sdt-border` | x | `GrayText` |"),
    expect: "cannot",
  },
];

/** The styling guide's two tables (THEME-47): each a level-2 heading's exact text and its table's columns. */
const GUIDE_TABLES = [
  ["Tokens", ["Token", "Paints", "Fallback"]],
  [
    "Token pairs",
    [
      "Foreground role",
      "Foreground token",
      "Background role",
      "Background token",
      "Ratio",
    ],
  ],
] as const;

/** The body rows of the table under a heading of the guide, or a string saying why the table cannot be read. */
function guideTable(
  guide: string,
  [heading, columns]: (typeof GUIDE_TABLES)[number],
): string[][] | string {
  const lines = guide.split("\n");
  const start = lines.findIndex((l) => l.trimEnd() === `## ${heading}`);
  const table = lines
    .slice(start + 1)
    .filter(
      (l, i, rest) =>
        !rest.slice(0, i).some((x) => x.startsWith("#")) && l.startsWith("|"),
    )
    .map((l) =>
      l
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim()),
    );
  if (start < 0 || !table.length)
    return `no table under the heading ## ${heading}`;
  if (table[0].join() !== columns.join())
    return `the columns under ## ${heading} are ${table[0].join(", ")}, not ${columns.join(", ")}`;
  return table.slice(2);
}

/** The names of the token table under "## Tokens" (THEME-02), or a string saying why the table cannot be read. */
export function tokenTable(guide: string): string[] | string {
  const rows = guideTable(guide, GUIDE_TABLES[0]);
  return typeof rows === "string"
    ? rows
    : rows.map((r) => r[0].replace(/`/g, ""));
}

/** THEME-47: a finding for each of the guide's two tables that is missing or has other columns, and for each token
 * row whose Paints cell, the token's description, is blank. */
export function guideTables(guide: string): Finding[] {
  const tokenRows = guideTable(guide, GUIDE_TABLES[0]);
  const blank =
    typeof tokenRows === "string"
      ? []
      : tokenRows
          .filter((r) => !r[1])
          .map((r) => `${r[0].replace(/`/g, "")} has a blank Paints cell`);
  return [
    ...GUIDE_TABLES.map((t) => guideTable(guide, t)).filter(
      (r): r is string => typeof r === "string",
    ),
    ...blank,
  ].map((message) => ({ id: "THEME-47", message }));
}

const PAIR_HEAD =
  "| Foreground role | Foreground token | Background role | Background token | Ratio |\n|---|---|---|---|---|\n";
const GUIDE_PAIRS = `## Token pairs\n\n${PAIR_HEAD}| a | \`--sdt-border\` | b | none | 3 |\n`;
const GUIDE_TOKENS = GUIDE_TABLE("| `--sdt-border` | x | `GrayText` |").replace(
  /## Token pairs[\s\S]*$/,
  "",
);
/** One row of THEME-47's table: the guide's text and the findings' messages it must give (none: it passes). */
export const GUIDE_CANARIES: {
  row: string;
  guide: string;
  expect: string[];
}[] = [
  {
    row: "both tables under their headings, with their columns",
    guide: GUIDE_TOKENS + GUIDE_PAIRS,
    expect: [],
  },
  {
    row: "no heading Token pairs",
    guide: GUIDE_TOKENS,
    expect: ["no table under the heading ## Token pairs"],
  },
  {
    row: "Token pairs as a level-3 heading",
    guide: GUIDE_TOKENS + `#${GUIDE_PAIRS}`,
    expect: ["no table under the heading ## Token pairs"],
  },
  {
    row: "the heading Token pairs with text and no table",
    guide: `${GUIDE_TOKENS}## Token pairs\n\nText.\n`,
    expect: ["no table under the heading ## Token pairs"],
  },
  {
    row: "the token-pair table without the column Ratio",
    guide:
      GUIDE_TOKENS +
      GUIDE_PAIRS.replace(" Ratio |", "")
        .replace("---|\n|", "\n|")
        .replace(" 3 |", ""),
    expect: [
      "the columns under ## Token pairs are Foreground role, Foreground token, Background role, Background token, not Foreground role, Foreground token, Background role, Background token, Ratio",
    ],
  },
  {
    row: "the token-pair table with Ratio renamed Contrast",
    guide: GUIDE_TOKENS + GUIDE_PAIRS.replace("Ratio", "Contrast"),
    expect: [
      "the columns under ## Token pairs are Foreground role, Foreground token, Background role, Background token, Contrast, not Foreground role, Foreground token, Background role, Background token, Ratio",
    ],
  },
  {
    row: "the heading Token pairs (WCAG)",
    guide: GUIDE_TOKENS + GUIDE_PAIRS.replace("pairs", "pairs (WCAG)"),
    expect: ["no table under the heading ## Token pairs"],
  },
  {
    row: "no heading Tokens",
    guide: GUIDE_PAIRS,
    expect: ["no table under the heading ## Tokens"],
  },
  {
    row: "the --sdt-border row with a blank Paints cell",
    guide:
      GUIDE_TOKENS.replace("| `--sdt-border` | x |", "| `--sdt-border` |  |") +
      GUIDE_PAIRS,
    expect: ["--sdt-border has a blank Paints cell"],
  },
  {
    row: "a second token row, --sdt-progress, with a blank Paints cell",
    guide:
      GUIDE_TOKENS.replace(
        "| `--sdt-border` | x | `GrayText` |",
        "| `--sdt-border` | x | `GrayText` |\n| `--sdt-progress` |   | `CanvasText` |",
      ) + GUIDE_PAIRS,
    expect: ["--sdt-progress has a blank Paints cell"],
  },
  {
    row: "a token table with no heading above it",
    guide: GUIDE_TOKENS.replace(/^#.*\n/gm, ""),
    expect: [
      "no table under the heading ## Tokens",
      "no table under the heading ## Token pairs",
    ],
  },
];

const PAIR_LIST = (rows: string, head = "Foreground"): string =>
  `**THEME-33** x\n\n  | ${head} | Backgrounds | Ratio |\n  |---|---|---|\n${rows}\n**THEME-41** y\n`;
const PAIR_ROWS = (...rows: string[]): string =>
  `## Token pairs\n\n${PAIR_HEAD}${rows.map((r) => `| ${r.replace(/ (\S+)$/, " | none | $1")} |\n`).join("")}`;
const AB = PAIR_LIST("  | a | b; c | 3 |");
const HELD = PAIR_ROWS("a | x | b 3", "a | x | c 3");
/** THEME-33's rows: the spec's list, the guide's pair table (foreground | token | background ratio), and the findings'
 * messages it must give, or "cannot". */
export const PAIR_CANARIES: {
  row: string;
  spec: string;
  guide: string;
  expect: string[] | "cannot";
}[] = [
  ["every listed pair held", AB, HELD, []],
  ["a pair missing", AB, PAIR_ROWS("a | x | b 3"), ['no row for "a" on "c"']],
  [
    "a lower ratio",
    AB,
    PAIR_ROWS("a | x | b 3", "a | x | c 2"),
    ['"a" on "c" has ratio 2, the list asks 3'],
  ],
  ["an extra row", AB, `${HELD}| x | y | z | none | 1 |\n`, []],
  [
    "a trailing note matches",
    AB,
    PAIR_ROWS("a (the note) | x | b 3", "a | x | c (here) 3"),
    [],
  ],
  [
    "one of several rows high enough",
    AB,
    PAIR_ROWS("a | x | b 3", "a | x | c 2", "a | x | c 4.5", "a | x | c 2"),
    [],
  ],
  [
    "a guide ratio that is no plain number counts as 0",
    AB,
    PAIR_ROWS("a | x | b 3", "a | x | c 1e1"),
    ['"a" on "c" has ratio 0, the list asks 3'],
  ],
  ["no THEME-33 list", "# Spec\n", HELD, "cannot"],
  ["no pair table in the guide", AB, "## Token pairs\n\nText.\n", "cannot"],
  ["0 rows in the guide's table", AB, PAIR_ROWS(), "cannot"],
  ["0 rows in the list", PAIR_LIST(""), HELD, "cannot"],
  [
    "other list columns",
    PAIR_LIST("  | a | b; c | 3 |", "Text"),
    HELD,
    "cannot",
  ],
  ["a list row of 2 cells", PAIR_LIST("  | a | 3 |"), HELD, "cannot"],
  ["a blank Foreground", PAIR_LIST("  |  | b | 3 |"), HELD, "cannot"],
  ["a list ratio no number", PAIR_LIST("  | a | b | high |"), HELD, "cannot"],
  ["a list ratio below 1", PAIR_LIST("  | a | b | 0.5 |"), HELD, "cannot"],
  ["a blank background", PAIR_LIST("  | a | b; | 3 |"), HELD, "cannot"],
  [
    "no separator row",
    PAIR_LIST("  | a | b; c | 3 |\n  | a | b | 3 |").replace(
      "  |---|---|---|\n",
      "",
    ),
    HELD,
    "cannot",
  ],
  [
    "a later table is not the list",
    PAIR_LIST("  | a | b; c | 3 |\n\n  | q | r | 9 |"),
    HELD,
    [],
  ],
  [
    "a next statement's table is not the list",
    AB.replace("x\n", "x\n**A11Y-41** y\n"),
    HELD,
    "cannot",
  ],
].map(
  ([row, spec, guide, expect]) =>
    ({ row, spec, guide, expect }) as (typeof PAIR_CANARIES)[number],
);

/** A role cell without one trailing note in parentheses (THEME-33). */
const role = (cell: string): string => cell.replace(/\s*\([^()]*\)$/, "");
/** A ratio cell's number, written as digits with an optional decimal part, else NaN. */
const ratioOf = (cell: string): number =>
  /^\d+(?:\.\d+)?$/.test(cell) ? Number(cell) : NaN;

/** THEME-33: the pairs of the spec's THEME-33 list the guide's token-pair table does not hold at the list's ratio, or a
 * string saying why they cannot be compared. */
export function tokenPairs(spec: string, guide: string): Finding[] | string {
  const lines = spec.split("\n").map((l) => l.trim());
  const start = lines.findIndex((l) => l.startsWith("**THEME-33**"));
  const end = lines.findIndex(
    (l, i) => i > start && /^\*\*[A-Z][A-Z0-9]*-\d+/.test(l),
  );
  const block =
    start < 0 ? [] : lines.slice(start + 1, end < 0 ? undefined : end);
  const first = block.findIndex((l) => l.startsWith("|"));
  const run = first < 0 ? [] : block.slice(first);
  const after = run.findIndex((l) => !l.startsWith("|"));
  const table = (after < 0 ? run : run.slice(0, after)).map((l) =>
    l
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim()),
  );
  if (!table.length) return "no pair list under **THEME-33** in the spec";
  if (table[0].join() !== "Foreground,Backgrounds,Ratio")
    return `the THEME-33 list's columns are ${table[0].join(", ")}, not Foreground, Backgrounds, Ratio`;
  const list = table.slice(2);
  // A reformatted list must stop the check, never pass it: a separator row, then rows of a foreground, backgrounds and
  // a ratio of at least 1
  const bad = list.findIndex(
    (r) =>
      r.length !== 3 ||
      !r[0] ||
      r[1].split(";").some((bg) => !bg.trim()) ||
      !(ratioOf(r[2]) >= 1),
  );
  if (!table[1]?.every((c) => /^:?-+:?$/.test(c)))
    return "the THEME-33 list has no separator row";
  if (!list.length || bad >= 0)
    return `the THEME-33 list has ${list.length ? `a malformed row ${bad + 1}` : "0 rows"}`;
  const rows = guideTable(guide, GUIDE_TABLES[1]);
  if (typeof rows === "string") return rows;
  if (!rows.length) return "0 rows in the token-pair table";
  return list.flatMap(([fg, bgs, ratio]) =>
    bgs.split(";").flatMap((cell): Finding[] => {
      const bg = cell.trim();
      const held = rows
        .filter((r) => role(r[0]) === fg && role(r[2]) === bg)
        .map((r) => ratioOf(r[4]) || 0);
      const best = Math.max(...held);
      const message = !held.length
        ? `no row for "${fg}" on "${bg}"`
        : best < ratioOf(ratio)
          ? `"${fg}" on "${bg}" has ratio ${best}, the list asks ${ratio}`
          : null;
      return message ? [{ id: "THEME-33", message }] : [];
    }),
  );
}

/** THEME-02: the findings of the token table against the names read, or a string saying why it cannot be checked. */
export function tokens(read: string[], guide: string): Finding[] | string {
  const listed = tokenTable(guide);
  if (typeof listed === "string") return listed;
  if (!read.length) return "0 --sdt-* names read from the stylesheet";
  const finding = (message: string): Finding => ({ id: "THEME-02", message });
  return [
    ...read
      .filter((n) => !listed.includes(n))
      .map((n) =>
        finding(`${n} is read by the stylesheet and not in the token table`),
      ),
    ...listed
      .filter((n) => !read.includes(n))
      .map((n) =>
        finding(`${n} is in the token table and no declaration reads it`),
      ),
  ];
}

/** The example token set (THEME-34): the stylesheet of `--sdt-*` values the site ships and the styling guide shows. */
export const TOKEN_SET = "site/src/example-tokens.css";
const SET = (light: string, dark: string): string =>
  `[data-theme="light"] { ${light} }\n[data-theme="dark"] { ${dark} }\n`;
/** One row of THEME-34's table: the token table's names, the example set's text, and the verdict it must give. */
export interface TokenSetCanary {
  row: string;
  names: string[];
  css: string;
  /** The findings' messages, or "cannot" for could-not-check. */
  expect: string[] | "cannot";
}
export const TOKEN_SET_CANARIES: TokenSetCanary[] = [
  {
    row: "both sets define every name",
    names: ["--sdt-border", "--sdt-stripe"],
    css: SET(
      "--sdt-border: #767676; --sdt-stripe: #f5f5f5",
      "--sdt-border: #8a8a8a; --sdt-stripe: #1f1f1f",
    ),
    expect: [],
  },
  {
    row: "the dark set leaves a name out",
    names: ["--sdt-border", "--sdt-stripe"],
    css: SET(
      "--sdt-border: #767676; --sdt-stripe: #f5f5f5",
      "--sdt-border: #8a8a8a",
    ),
    expect: ['--sdt-stripe is not defined in the dark set [data-theme="dark"]'],
  },
  {
    row: "no dark set",
    names: ["--sdt-border"],
    css: '[data-theme="light"] { --sdt-border: #767676 }',
    expect: ['--sdt-border is not defined in the dark set [data-theme="dark"]'],
  },
  {
    row: "the light set leaves a name out",
    names: ["--sdt-border", "--sdt-stripe"],
    css: SET(
      "--sdt-border: #767676",
      "--sdt-border: #8a8a8a; --sdt-stripe: #1f1f1f",
    ),
    expect: [
      '--sdt-stripe is not defined in the light set [data-theme="light"]',
    ],
  },
  {
    row: "no light set",
    names: ["--sdt-border"],
    css: '[data-theme="dark"] { --sdt-border: #8a8a8a }',
    expect: [
      '--sdt-border is not defined in the light set [data-theme="light"]',
    ],
  },
  {
    row: "an empty value defines nothing",
    names: ["--sdt-border"],
    css: SET("--sdt-border: #767676", "--sdt-border: "),
    expect: ['--sdt-border is not defined in the dark set [data-theme="dark"]'],
  },
  {
    row: "a set inside an at-rule is not the set",
    names: ["--sdt-border"],
    css: '[data-theme="light"] { --sdt-border: #767676 }\n@media (max-width: 1px) { [data-theme="dark"] { --sdt-border: #8a8a8a } }',
    expect: ['--sdt-border is not defined in the dark set [data-theme="dark"]'],
  },
  {
    row: "0 names read from the token table",
    names: [],
    css: SET("--sdt-border: #767676", "--sdt-border: #8a8a8a"),
    expect: "cannot",
  },
];

export const SETS = ["light", "dark"] as const;
/**
 * The values each set of the example token set defines: a set is a top-level rule whose selector is exactly
 * `[data-theme="<set>"]`; an empty value defines nothing.
 */
export function exampleSets(
  css: string,
): Record<(typeof SETS)[number], Map<string, string>> {
  const sets = {
    light: new Map<string, string>(),
    dark: new Map<string, string>(),
  };
  for (const rule of postcss.parse(css).nodes) {
    if (rule.type !== "rule") continue;
    const set = SETS.find(
      (n) => rule.selector.trim() === `[data-theme="${n}"]`,
    );
    if (set)
      rule.walkDecls(/^--sdt-/, (d) => {
        if (d.value.trim()) sets[set].set(d.prop, d.value.trim());
      });
  }
  return sets;
}

/** THEME-34: the token table's names that a set of the example token set does not define, or why it cannot be checked. */
export function tokenSet(names: string[], css: string): Finding[] | string {
  if (!names.length) return "0 names read from the token table";
  const sets = exampleSets(css);
  return SETS.flatMap((set) =>
    names
      .filter((n) => !sets[set].has(n))
      .map((n) => ({
        id: "THEME-34",
        message: `${n} is not defined in the ${set} set [data-theme="${set}"]`,
      })),
  );
}

/** THEME-17's example rows, one per line: the foreground value, the surface's, the ratio asked, and the finding's
 * message in each set (blank: none; "cannot": could not check). "--sdt-g" names a token no set defines, "--sdt-b" a
 * background token (#999999), "none" the browser's own foreground. */
const CONTRAST_ROWS = `#333333 | #ffffff | 4.5 |
#000000 | #ffffff | 21 |
#999999 | #ffffff | 4.5 | "a" on "b" is 2.85, the table asks 4.5
#777777 | #fff | 4.5 | "a" on "b" is 4.48, the table asks 4.5
#807474 | #ffffff | 4.5 | "a" on "b" is 4.50, the table asks 4.5
#0000ff | #ffff | 9 | "a" on "b" is 8.59, the table asks 9
#767676 | rgb(255 255 255) | 3 |
rgb(50% 50% 50%) | #ffffff | 4.5 | "a" on "b" is 3.98, the table asks 4.5
#aaaaaa | #ffffffff | 3 | "a" on "b" is 2.32, the table asks 3
rgb(0 0 0 / 0.5) | #ffffff | 3 | --sdt-f rgb(0 0 0 / 0.5) is not opaque
rgba(0, 0, 0, 0.5) | #ffffff | 3 | --sdt-f rgba(0, 0, 0, 0.5) is not opaque
#0008 | #ffffff | 3 | --sdt-f #0008 is not opaque
#333333 | --sdt-b | 4.5 | "a" on "b" is 4.43, the table asks 4.5
#333333 | #ffffff | 4.5:1 | cannot
#333333 | #ffffff | 0.5 | cannot
--sdt-g | #ffffff | 4.5 | cannot
color-mix(in srgb, #000 50%, #fff) | #ffffff | 3 | cannot
rgb(256 0 0) | #ffffff | 3 | cannot
rgb(0 0 0 1 1) | #ffffff | 3 | cannot
#fffff | #ffffff | 3 | cannot
none | #ffffff | 3 | cannot`;
/** A token-pair table of rows, each "role | token | role | token | ratio", as a guide. */
const pairGuide = (...rows: string[]): string =>
  `## Token pairs\n\n${PAIR_HEAD}${rows.map((r) => `| ${r} |\n`).join("")}`;
/** A light and a dark set of tokens, each "name: value". */
const pairSets = (light: string, dark = light): string =>
  `[data-theme="light"] { ${light} }\n[data-theme="dark"] { ${dark} }`;
/** THEME-17's canaries: a guide of pair rows and a set holding their colours, and the findings' messages, or
 * "cannot". */
export const CONTRAST_CANARIES: {
  row: string;
  guide: string;
  css: string;
  expect: string[] | "cannot";
}[] = [
  ...CONTRAST_ROWS.split("\n").map((line) => {
    const [fg, bg, ratio, said] = line.split(/ \| ?/);
    const token = /^--sdt-|^none$/.test(fg) ? fg : "--sdt-f";
    const back = bg === "--sdt-b" ? "`--sdt-b`" : "none";
    const surface = bg === "--sdt-b" ? "#ffffff" : bg;
    return {
      row: line,
      guide: pairGuide(
        `a | ${token === "none" ? "none" : `\`${token}\``} | b | ${back} | ${ratio}`,
      ),
      css: pairSets(
        `--sdt-f: ${fg}; --sdt-surface: ${surface}; --sdt-b: #999999`,
      ),
      expect:
        said === "cannot"
          ? ("cannot" as const)
          : said
            ? SETS.map((n) => `${n} set: ${said}`)
            : [],
    };
  }),
  {
    row: "no set",
    guide: pairGuide("a | `--sdt-f` | b | none | 3"),
    css: "",
    expect: "cannot",
  },
  {
    row: "a row below its ratio in the dark set only",
    guide: pairGuide("a | `--sdt-f` | b | none | 4.5"),
    css: pairSets(
      "--sdt-f: #333333; --sdt-surface: #ffffff",
      "--sdt-f: #999999; --sdt-surface: #ffffff",
    ),
    expect: ['dark set: "a" on "b" is 2.85, the table asks 4.5'],
  },
  {
    row: "a row below its ratio, then a row that cannot be read",
    guide: pairGuide(
      "a | `--sdt-f` | b | none | 4.5",
      "c | `--sdt-g` | b | none | 3",
    ),
    css: pairSets("--sdt-f: #999999; --sdt-surface: #ffffff"),
    expect: SETS.map((n) => `${n} set: "a" on "b" is 2.85, the table asks 4.5`),
  },
  {
    row: "a browser's-own row is skipped, the next row compared",
    guide: pairGuide("a | none | b | none | 3", "c | `--sdt-f` | b | none | 3"),
    css: pairSets("--sdt-f: #333333; --sdt-surface: #ffffff"),
    expect: [],
  },
];

/** A colour written as hex (3, 4, 6 or 8 digits) or rgb()/rgba(), as [r, g, b, alpha] 0 to 1, or null. */
export function colourOf(value: string): number[] | null {
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value)?.[1];
  if (hex) {
    const pairs =
      hex.length <= 4 ? [...hex].map((d) => d + d) : hex.match(/../g)!;
    return [...pairs, "ff"].slice(0, 4).map((p) => parseInt(p, 16) / 255);
  }
  const rgb = /^rgba?\(([^)]*)\)$/i.exec(value)?.[1];
  const parts = rgb?.split(/[\s,/]+/).filter(Boolean) ?? [];
  if (parts.length < 3 || parts.length > 4) return null;
  const read = parts.map((p, i) =>
    /^\d+(?:\.\d+)?%$/.test(p)
      ? parseFloat(p) / 100
      : /^\d+(?:\.\d+)?$/.test(p)
        ? Number(p) / (i < 3 ? 255 : 1)
        : NaN,
  );
  return read.some((v) => !(v >= 0 && v <= 1))
    ? null
    : [...read, 1].slice(0, 4);
}

/** A token's colour in one example set, or why it cannot be read (THEME-17). */
function tokenColour(
  set: Map<string, string>,
  name: string,
  token: string,
): number[] | string {
  const value = set.get(token);
  if (value === undefined) return `${token} is not defined in the ${name} set`;
  return (
    colourOf(value) ?? `${name} set: ${token} ${value} is not hex or rgb()`
  );
}

/** THEME-17: the token-pair rows whose colours in the example set fall below the row's ratio, and how many rows were
 * compared and how many name the browser's own foreground (skipped), or why they cannot be compared. A row that
 * cannot be read never hides another row's finding. */
export function tokenContrast(
  guide: string,
  css: string,
): { findings: Finding[]; compared: number; skipped: number } | string {
  const rows = guideTable(guide, GUIDE_TABLES[1]);
  if (typeof rows === "string") return rows;
  const sets = exampleSets(css);
  const findings: Finding[] = [];
  let cannot = "";
  let compared = 0;
  let skipped = 0;
  for (const [fgRole, fgCell, bgRole, bgCell, asked] of rows) {
    // A row short of its Ratio cell is caught here, before its token cells are read
    if (!(ratioOf(asked) >= 1)) {
      cannot ||= `"${fgRole}" on "${bgRole}" asks ratio "${asked}", not a number of at least 1`;
      continue;
    }
    const [fg, bg] = [fgCell, bgCell].map((c) => c.replace(/`/g, ""));
    if (fg === "none") {
      skipped++;
      continue;
    }
    compared++;
    for (const set of SETS) {
      const read: number[][] = [];
      for (const token of [fg, bg === "none" ? "--sdt-surface" : bg]) {
        const colour = tokenColour(sets[set], set, token);
        if (typeof colour === "string") cannot ||= colour;
        else if (colour[3] < 1)
          findings.push({
            id: "THEME-17",
            message: `${set} set: ${token} ${sets[set].get(token)} is not opaque`,
          });
        else read.push(colour);
      }
      if (read.length < 2) continue;
      const ratio = contrast(read[0], read[1]);
      if (ratio < ratioOf(asked))
        findings.push({
          id: "THEME-17",
          message: `${set} set: "${fgRole}" on "${bgRole}" is ${ratio.toFixed(2)}, the table asks ${asked}`,
        });
    }
  }
  if (findings.length || (!cannot && compared))
    return { findings, compared, skipped };
  return cannot || "0 token pairs compared";
}

// ---- the step: the canary tables first, then the tracked files of the repository at `root`

/** Every statement id of the spec files, with whether its Layer line says real browser. */
function specIds(texts: string[]): Map<string, boolean> {
  const ids = new Map<string, boolean>();
  for (const text of texts) {
    const lines = text.split("\n");
    const { statements } = parseSpec("", text);
    statements.forEach((st, i) => {
      const end = statements[i + 1]?.line ?? lines.length + 1;
      ids.set(
        st.id,
        lines
          .slice(st.line - 1, end - 1)
          .some((l) => /^- Layer: real browser/.test(l)),
      );
    });
  }
  return ids;
}

// ---- THEME-57: the stylesheet stays inside Baseline 2022 and holds no nested rule
/** The year of the baseline THEME-57 reads; it stays below the PRD-E1 floor (the year test holds it to LAST_RELEASE). */
export const BASELINE_YEAR = 2022;
/** The last release each browser shipped in a year (MDN browser data), the versions that year's baseline means. */
export const LAST_RELEASE: Record<
  number,
  Record<"chrome" | "edge" | "firefox" | "safari", number>
> = { 2022: { chrome: 108, edge: 108, firefox: 108, safari: 16.2 } };

/** One example row of THEME-57: the stylesheet it plants and the message fragment the finding must hold (null: none). */
export interface FloorCanary {
  row: string;
  css: string;
  expect: string | null;
}
const floorRow = (css: string, expect: string | null): FloorCanary => ({
  row: css,
  css,
  expect,
});
export const FLOOR_CANARIES: FloorCanary[] = [
  floorRow(".sdt-x { field-sizing: content }", "Property 'field-sizing'"),
  floorRow(".sdt-x { display: ruby }", "Value 'ruby' of property 'display'"),
  floorRow(".sdt-x { inline-size: round(10.5px, 1px) }", "Function 'round'"),
  floorRow(
    "@starting-style { .sdt-x { opacity: 0 } }",
    "At-rule '@starting-style'",
  ),
  floorRow(".sdt-x:user-invalid { color: inherit }", "Selector 'user-invalid'"),
  floorRow(
    "@media (scripting: enabled) { .sdt-x { color: inherit } }",
    "Media condition 'scripting'",
  ),
  floorRow(".sdt-x { inline-size: 1rcap }", "Unit 'rcap'"),
  floorRow(".sdt-a { & .sdt-b { color: inherit } }", "a nested rule"),
  floorRow(".sdt-a { .sdt-b { color: inherit } }", "a nested rule"),
  floorRow(
    ".sdt-a { @media (min-width: 1px) { color: inherit } }",
    "a nested rule",
  ),
  floorRow(
    "@supports (anchor-name: --a) { .sdt-a { & .sdt-b { color: inherit } } }",
    "a nested rule",
  ),
  floorRow(
    "/* eslint-disable */ .sdt-x { field-sizing: content }",
    "Property 'field-sizing'",
  ),
  floorRow(
    "@supports not (position-area: block-end) { .sdt-x { field-sizing: content } }",
    "Property 'field-sizing'",
  ),
  floorRow(
    "@supports not (position-area: block-end) { @supports (anchor-name: --a) { .sdt-x { field-sizing: content } } }",
    "Property 'field-sizing'",
  ),
  floorRow(
    "@supports (anchor-name: --a) { @supports not (position-area: block-end) { .sdt-x { field-sizing: content } } }",
    "Property 'field-sizing'",
  ),
  floorRow(
    "@supports (anchor-name: --a) { .sdt-x { color: inherit } } .sdt-y { field-sizing: content }",
    "Property 'field-sizing'",
  ),
  floorRow(
    ".sdt-y { field-sizing: content } @supports (anchor-name: --a) { .sdt-x { color: inherit } }",
    "Property 'field-sizing'",
  ),
  // ESLint gives a parse error as a message without a rule: "Parsing error: Missing closing }" (measured)
  floorRow(".sdt-x { inline-size: round(", "Parsing error"),
  floorRow(
    "@supports (anchor-name: --a) { .sdt-x { field-sizing: content } }",
    null,
  ),
  floorRow(
    "@supports (position-area: block-end) { .sdt-x { position-try-fallbacks: flip-block } }",
    null,
  ),
  floorRow(".sdt-x { clip: rect(0, 0, 0, 0) }", null),
  floorRow(".sdt-x { inset-inline: 0; max-block-size: 100dvh }", null),
];
const linter = new Linter({ configType: "flat" });
// Inline configuration is off: a comment in the stylesheet cannot switch the rule off
const FLOOR_CONFIG: Linter.Config[] = [
  {
    files: ["**/*.css"],
    language: "css/css",
    plugins: { css },
    linterOptions: { noInlineConfig: true },
    rules: {
      // clip: CSS 2.1, in every browser; deprecated, so it has no Baseline year
      "css/use-baseline": [
        "error",
        { available: BASELINE_YEAR, allowProperties: ["clip"] },
      ],
    },
  },
];
/** A place in the stylesheet's text, as postcss and ESLint both give it (1-based). */
interface At {
  line: number;
  column: number;
}
const atOrAfter = (a: At, b: At): boolean =>
  a.line > b.line || (a.line === b.line && a.column >= b.column);
/** The source ranges of the `@supports` blocks: those with `not` in their condition, and the others. */
function supportsRanges(root: Root): Record<"plain" | "negated", [At, At][]> {
  const ranges = { plain: [] as [At, At][], negated: [] as [At, At][] };
  root.walkAtRules(/^supports$/i, (at) => {
    if (at.source?.start && at.source.end)
      ranges[/\bnot\b/i.test(at.params) ? "negated" : "plain"].push([
        at.source.start,
        at.source.end,
      ]);
  });
  return ranges;
}
const within = (m: At, ranges: [At, At][]): boolean =>
  ranges.some(([start, end]) => atOrAfter(m, start) && atOrAfter(end, m));
const hasRuleAncestor = (node: Node): boolean => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "rule") return true;
  return false;
};
/** THEME-57: each nested rule, and each message of `use-baseline` outside an `@supports` block or inside one with
 * `not` in its condition (a browser below the floor runs that block); a message without a rule (a parse error, an
 * ignored inline comment) is a finding wherever it is. */
export function floorFindings(text: string): Finding[] {
  const found = (at: At, message: string) => ({
    id: "THEME-57",
    message: `${at.line}:${at.column} ${message}`,
  });
  const findings: Finding[] = [];
  let ranges: Record<"plain" | "negated", [At, At][]> = {
    plain: [],
    negated: [],
  };
  try {
    const root = postcss.parse(text);
    ranges = supportsRanges(root);
    root.walk((node) => {
      if (
        (node.type === "rule" || node.type === "atrule") &&
        hasRuleAncestor(node)
      )
        findings.push(
          found(node.source?.start ?? { line: 0, column: 0 }, "a nested rule"),
        );
    });
  } catch (error) {
    if (!(error instanceof CssSyntaxError)) throw error;
    findings.push(
      found(
        { line: error.line ?? 0, column: error.column ?? 0 },
        `Parsing error: ${error.reason}`,
      ),
    );
  }
  for (const m of linter.verify(text, FLOOR_CONFIG, { filename: "styles.css" }))
    if (
      m.ruleId === null ||
      !within(m, ranges.plain) ||
      within(m, ranges.negated)
    )
      findings.push(found(m, m.message));
  return findings;
}

/** Whether a check's result misses a canary's stated findings' messages, or "cannot" for could-not-check. */
const misses = (got: Finding[] | string, expect: string[] | "cannot") =>
  expect === "cannot"
    ? typeof got !== "string"
    : typeof got === "string" ||
      got.map((f) => f.message).join("\n") !== expect.join("\n");

/** The canary rows that did not give their stated result, as text. */
function missedCanaries(): string[] {
  const hit = (id: string, css: string): boolean =>
    analyse(css, CANARY_SPECS).findings.some((f) => f.id === id);
  return [
    ...CANARIES.filter((c) => hit(c.id, c.css) !== c.found).map(
      (c) => `${c.id}: ${c.row}`,
    ),
    ...LAYOUT_CANARIES.filter(
      (c) => layout(c.files).length > 0 !== c.found,
    ).map((c) => `THEME-04: ${c.row}`),
    ...TOKEN_CANARIES.filter((c) => {
      const got = tokens(c.read, c.guide);
      return c.expect === "cannot"
        ? typeof got !== "string"
        : typeof got === "string" ||
            got.map((f) => f.message).join("\n") !==
              (c.expect === "pass" ? "" : c.expect);
    }).map((c) => `THEME-02: ${c.row}`),
    ...GUIDE_CANARIES.filter(
      (c) =>
        guideTables(c.guide)
          .map((f) => f.message)
          .join("\n") !== c.expect.join("\n"),
    ).map((c) => `THEME-47: ${c.row}`),
    ...FLOOR_CANARIES.filter((c) => {
      const got = floorFindings(c.css).map((f) => f.message);
      return c.expect === null
        ? got.length > 0
        : !got.some((m) => m.includes(c.expect as string));
    }).map((c) => `THEME-57: ${c.row}`),
    ...TOKEN_SET_CANARIES.filter((c) =>
      misses(tokenSet(c.names, c.css), c.expect),
    ).map((c) => `THEME-34: ${c.row}`),
    ...PAIR_CANARIES.filter((c) =>
      misses(tokenPairs(c.spec, c.guide), c.expect),
    ).map((c) => `THEME-33: ${c.row}`),
    ...CONTRAST_CANARIES.filter((c) => {
      const got = tokenContrast(c.guide, c.css);
      return misses(typeof got === "string" ? got : got.findings, c.expect);
    }).map((c) => `THEME-17: ${c.row}`),
  ];
}

export function check(root: string): Result {
  const missed = missedCanaries();
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  const tracked = trackedFiles(root);
  if (isResult(tracked)) return tracked;
  const text = (f: string): string => readFileSync(join(root, f), "utf8");
  const files = Object.fromEntries(
    tracked
      .filter((f) => /^src\/lib\/.+\.(?:css|svelte)$/.test(f))
      .map((f) => [f, text(f)]),
  );
  const specFiles = tracked.filter((f) => /^spec\/.+\.md$/.test(f));
  if (!specFiles.length)
    return result(CANNOT, "no spec file is tracked under spec/");
  const guide = tracked.includes("docs/styling.md")
    ? text("docs/styling.md")
    : undefined;
  if (guide === undefined)
    return result(CANNOT, "docs/styling.md is not tracked");
  if (!tracked.includes(TOKEN_SET))
    return result(CANNOT, `${TOKEN_SET} is not tracked`);
  const specs = specIds(specFiles.map(text));
  const reads: Reads = {
    selectors: 0,
    declarations: 0,
    rules: 0,
    tokens: [],
    sizes: 0,
  };
  const findings = layout(files);
  for (const [f, css] of Object.entries(files).filter(([f]) =>
    f.endsWith(".css"),
  )) {
    const one = analyse(css, specs);
    reads.selectors += one.reads.selectors;
    reads.declarations += one.reads.declarations;
    reads.rules += one.reads.rules;
    reads.sizes += one.reads.sizes;
    reads.tokens.push(
      ...one.reads.tokens.filter((t) => !reads.tokens.includes(t)),
    );
    findings.push(
      ...one.findings.map((x) => ({ ...x, message: `${f}: ${x.message}` })),
    );
  }
  findings.push(
    ...guideTables(guide).map((x) => ({
      ...x,
      message: `docs/styling.md: ${x.message}`,
    })),
  );
  const pairs = tokenPairs(
    tracked.includes("spec/table.md") ? text("spec/table.md") : "",
    guide,
  );
  if (typeof pairs !== "string")
    findings.push(
      ...pairs.map((x) => ({ ...x, message: `docs/styling.md: ${x.message}` })),
    );
  const table = tokens(reads.tokens, guide);
  if (typeof table !== "string") findings.push(...table);
  const listed = tokenTable(guide);
  const set = tokenSet(
    typeof listed === "string" ? [] : listed,
    text(TOKEN_SET),
  );
  if (typeof set !== "string")
    findings.push(
      ...set.map((x) => ({ ...x, message: `${TOKEN_SET}: ${x.message}` })),
    );
  const ratios = tokenContrast(guide, text(TOKEN_SET));
  if (typeof ratios !== "string")
    findings.push(
      ...ratios.findings.map((x) => ({
        ...x,
        message: `${TOKEN_SET}: ${x.message}`,
      })),
    );
  const details = findings.map((x) => `${x.id} ${x.message}`);
  if (findings.length)
    return result(FINDING, `${findings.length} finding(s)`, details);
  const empty = [
    ["declaration", reads.declarations],
    ["selector", reads.selectors],
    ["length or font-size declaration", reads.sizes],
  ].filter(([, n]) => n === 0);
  if (empty.length)
    return result(CANNOT, `0 ${empty[0][0]}(s) read from the stylesheet`);
  if (typeof table === "string") return result(CANNOT, table);
  if (typeof set === "string") return result(CANNOT, set);
  if (typeof pairs === "string") return result(CANNOT, pairs);
  if (typeof ratios === "string") return result(CANNOT, ratios);
  return result(
    PASS,
    `${reads.declarations} declaration(s), ${reads.selectors} selector(s), ${reads.rules} rule(s), ${reads.tokens.length} token name(s), ${reads.sizes} length or font-size declaration(s) read; ${listed.length} token table name(s) defined in the light and the dark set; ${ratios.compared} token pair(s) compared in the light and the dark set, ${ratios.skipped} skipped (the browser's own); canaries found`,
  );
}

await scriptMain("check-stylesheet", import.meta.url, check);
