// The package stylesheet's theming rules (spec/table.md): adopters theme it with --sdt-* tokens and override it with
// one class, so it defines no token, raises no selector above one class and paints no colour of its own.
import { selectorSpecificity } from "@csstools/selector-specificity";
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

export default {
  // No comment in the stylesheet can switch a rule off
  ignoreDisables: true,
  plugins: [oneClass],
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
    // THEME-01: colours come from var(--sdt-*) with a system-colour fallback
    "color-no-hex": true,
    "color-named": "never",
    // EXP-07 (PRD-S3): nothing the stylesheet loads; THEME-01: no raw colour function. CSS names are case-insensitive.
    "function-disallowed-list": [
      "/^(url|image-set|src|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/i",
    ],
  },
};
