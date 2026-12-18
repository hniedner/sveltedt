// The package stylesheet's theming rules: adopters theme it with --sdt-* tokens and override it with
// one class, so it defines no token, raises no selector above one class and paints no colour of its own.
import { selectorSpecificity } from "@csstools/selector-specificity";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import stylelint from "stylelint";

// THEME-12 counts a selector without its pseudo-elements, which stylelint's selector-max-specificity cannot leave out.
const ONE_CLASS = "sdt/one-class";
// A pseudo-element: the :: form, or a CSS 2 one written with one colon
const PSEUDO_ELEMENT = /^(::|:(before|after|first-line|first-letter)$)/i;
const oneClass = stylelint.createPlugin(ONE_CLASS, () => (root, result) => {
  root.walkRules((rule) => {
    selectorParser((selectors) => {
      selectors.each((selector) => {
        selector.walkPseudos((p) => {
          if (PSEUDO_ELEMENT.test(p.value)) p.remove();
        });
        const { a, b, c } = selectorSpecificity(selector);
        if (a > 0 || b > 1 || (b === 1 && c > 0))
          stylelint.utils.report({
            ruleName: ONE_CLASS,
            result,
            node: rule,
            message: `"${selector.toString().trim()}" has the specificity (${a},${b},${c}), above one class (0,1,0) (${ONE_CLASS})`,
          });
      });
    }).processSync(rule.selector);
  });
});

// PRD-T1: every colour value reads a --sdt-* property whose fallback is a system colour or a color-mix() of two system
// colours or transparent. Hex, named colours and colour functions are the stock rules' below; this rule reads the rest:
// a system colour or color-mix() of its own, and each var() in a colour (its name, its fallback, followed through
// further --sdt-* properties). Left out: a zero-width border or outline and @media (forced-colors: active) (PRD-A8).
const TOKEN_COLOUR = "sdt/token-colour";
const SYSTEM = new Set(
  "accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext".split(
    " ",
  ),
);
const COLOUR_FUNCTION =
  /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)$/i;
// A var() read in a *-color property is a colour. In one of these shorthands it is one when its chain ends in a colour
// or in no fallback (a width or style token passes: var(--sdt-w, 1px))
const BORDER =
  /^(border(-(top|right|bottom|left|block|inline)(-(start|end))?)?|outline)$/i;
const SHORTHAND =
  /^(background(-image)?|fill|stroke|box-shadow|text-shadow|text-decoration|column-rule)$/i;
const { comma, space } = postcss.list;
const call = (token) => /^([\w-]+)\(([\s\S]*)\)$/.exec(token);
const isSystem = (word) => SYSTEM.has(word.toLowerCase());
// A mix operand: one system colour or transparent, with at most one percentage before or after it
const mixOperand = (operand) => {
  const words = space(operand);
  const colours = words.filter((w) => !/^(\d+(\.\d+)?|\.\d+)%$/.test(w));
  return (
    words.length - colours.length <= 1 &&
    colours.length === 1 &&
    (isSystem(colours[0]) || /^transparent$/i.test(colours[0]))
  );
};
const systemFallback = (value) => {
  const mix = space(value).length === 1 && call(value);
  if (!mix) return isSystem(value);
  const [colourSpace, ...operands] = comma(mix[2]);
  return (
    /^color-mix$/i.test(mix[1]) &&
    /^in\s+[\w-]+(\s+(shorter|longer|increasing|decreasing)\s+hue)?$/i.test(
      colourSpace,
    ) &&
    operands.length === 2 &&
    operands.every(mixOperand)
  );
};
/** A var()'s name and fallback (undefined: none), or undefined when the value is not one var() alone. */
function varOf(value) {
  const read = space(value).length === 1 && call(value);
  if (!read || !/^var$/i.test(read[1])) return undefined;
  const [name, ...rest] = comma(read[2]);
  return { name, fallback: rest.length ? rest.join(",") : undefined };
}
/** The fallback a --sdt-* var() ends in, through further --sdt-* var()s; undefined where one has none or another name. */
function lastFallback(value) {
  const read = varOf(value);
  if (!read) return value;
  if (!read.name.startsWith("--sdt-") || read.fallback === undefined)
    return undefined;
  return lastFallback(read.fallback);
}
/** The value a var() chain ends in, through any names; undefined where one has no fallback. */
function endOf(value) {
  const read = varOf(value);
  if (!read) return value;
  return read.fallback === undefined ? undefined : endOf(read.fallback);
}
/** The colour values in a declaration's value that do not read a --sdt-* property with a system-colour fallback. */
function rawColours(prop, value) {
  return comma(value).flatMap((part) =>
    space(part).flatMap((token) => {
      const fn = call(token);
      if (!fn) return isSystem(token) ? [token] : [];
      if (/^var$/i.test(fn[1])) {
        const read = varOf(token);
        const fine =
          read.name.startsWith("--sdt-") &&
          read.fallback !== undefined &&
          systemFallback(lastFallback(read.fallback) ?? "");
        const colour =
          /color$/i.test(prop) ||
          ((BORDER.test(prop) || SHORTHAND.test(prop)) &&
            endOf(token) === undefined) ||
          rawColours(prop, read.fallback ?? "").length > 0;
        return !fine && colour ? [token] : [];
      }
      if (COLOUR_FUNCTION.test(fn[1])) return [token];
      return /^url$/i.test(fn[1]) ? [] : rawColours(prop, fn[2]);
    }),
  );
}
const inForcedColours = (node) => {
  for (let p = node.parent; p; p = p.parent)
    if (
      p.type === "atrule" &&
      /^media$/i.test(p.name) &&
      /^\(\s*forced-colors\s*:\s*active\s*\)$/i.test(p.params.trim())
    )
      return true;
  return false;
};
const zeroWidth = (decl) =>
  BORDER.test(decl.prop) &&
  space(decl.value).some((w) => /^0(\.0+)?[a-z]*$/i.test(w));
const tokenColour = stylelint.createPlugin(
  TOKEN_COLOUR,
  () => (root, result) => {
    root.walkDecls((decl) => {
      if (inForcedColours(decl) || zeroWidth(decl)) return;
      for (const colour of rawColours(decl.prop, decl.value))
        stylelint.utils.report({
          ruleName: TOKEN_COLOUR,
          result,
          node: decl,
          message: `${decl.prop}: ${colour} does not read a --sdt-* property with a system-colour fallback (${TOKEN_COLOUR})`,
        });
    });
  },
);

export default {
  // No comment in the stylesheet can switch a rule off
  ignoreDisables: true,
  plugins: [oneClass, tokenColour],
  rules: {
    // THEME-12: one class at most, so an adopter's single class wins; no !important
    [ONE_CLASS]: true,
    "declaration-no-important": true,
    // THEME-57: no nested rule
    "max-nesting-depth": 0,
    // THEME-04: no cascade layer, no import; THEME-46: no registered token
    "at-rule-disallowed-list": ["/^(layer|import|property)$/i"],
    // THEME-46: the tokens are the application's, the stylesheet only reads them
    "property-disallowed-list": [
      "/^--sdt-/",
      { message: "the stylesheet reads --sdt-* tokens and defines none" },
    ],
    // PRD-T1: colours come from var(--sdt-*) with a system-colour fallback
    [TOKEN_COLOUR]: true,
    "color-no-hex": true,
    "color-named": "never",
    // EXP-07 (PRD-S3): nothing the stylesheet loads; PRD-T1: no raw colour function. CSS names are case-insensitive.
    "function-disallowed-list": [
      "/^(url|image-set|src|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/i",
    ],
  },
};
