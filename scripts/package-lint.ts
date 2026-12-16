// package-lint: PKG-13 of spec/package.md (PRD-S1) over the tarball's .js and .svelte files, for check-package.ts,
// which imports it only outside the release build. The files are read with the parser packages eslint.config.mjs uses
// (eslint-plugin-svelte's, with typescript-eslint's for <script lang="ts">); inline configuration is off, so no comment
// can switch a rule off.
import { Linter } from "eslint";
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";
import type { Contents, Finding } from "./check-package.ts";

const linter = new Linter({ configType: "flat" });
const NO_EVAL: Linter.Config[] = [
  ...svelte.configs.base,
  {
    files: ["**/*.svelte"],
    languageOptions: { parserOptions: { parser: ts.parser } },
  },
  {
    files: ["**/*.js", "**/*.svelte"],
    // no-implied-eval reads only declared globals: the timers and the global objects it knows them through
    languageOptions: {
      globals: Object.fromEntries(
        [
          "setTimeout",
          "setInterval",
          "execScript",
          "window",
          "self",
          "global",
        ].map((g) => [g, "readonly"]),
      ),
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "off",
    },
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
];
// The canaries lint the same file bytes again and again: each Buffer is linted once per path (the path picks the parser)
const linted = new WeakMap<Buffer, Map<string, Linter.LintMessage[]>>();

/** PKG-13: no eval, new Function or string timer in the files at `paths`; a parse error is a finding. */
export function noEval(c: Contents, paths: string[]): Finding[] {
  return paths.flatMap((path) => {
    const bytes = c.get(path) ?? Buffer.alloc(0);
    const byPath = linted.get(bytes) ?? new Map<string, Linter.LintMessage[]>();
    linted.set(bytes, byPath);
    const messages =
      byPath.get(path) ?? linter.verify(bytes.toString(), NO_EVAL, path);
    byPath.set(path, messages);
    // Every message but the warning that a disable comment has no effect: a rule's report, a parse error, and
    // ESLint's "no matching configuration" (a file the scan did not read is not a pass)
    return messages
      .filter((m) => !m.message.includes("because you have 'noInlineConfig'"))
      .map((m) => ({
        id: "PKG-13",
        message: `${path}:${m.line} ${m.ruleId ?? m.message}`,
      }));
  });
}
