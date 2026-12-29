// PRD-E1, THEME-57: the package stylesheet uses no CSS feature newer than Baseline 2022, which all browsers of the
// support floor have (docs/decisions/001-quality-tooling.md, Stylesheet floor). Its own config: the repository's
// eslint.config.mjs applies JavaScript and Svelte presets to every file it lints.
//   eslint -c eslint.css.config.mjs src/lib/styles.css
import css from "@eslint/css";

export default [
  {
    files: ["**/*.css"],
    language: "css/css",
    plugins: { css },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
    rules: {
      // The rule passes a feature inside an @supports block that tests it; the anchor-positioning parts that come
      // with position-area sit inside its @supports block and are listed. clip is CSS 2.1, deprecated, so it has no
      // Baseline year.
      "css/use-baseline": [
        "error",
        {
          available: 2022,
          allowProperties: ["clip", "position-try-fallbacks"],
          allowAtRules: ["position-try"],
          allowFunctions: ["anchor"],
          allowPropertyValues: {
            "position-area": ["span-inline-end", "span-inline-start", "none"],
          },
        },
      ],
    },
  },
];
