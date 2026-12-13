import { compileModule } from "svelte/compiler";
import ts from "typescript";
import { expect, it } from "vitest";

// Every rune module of the library, as text. svelte-check compiles the components but not these modules, so a compiler
// warning in one (state_referenced_locally, say) would reach a consumer's build unseen; this test is where it shows
const modules = import.meta.glob<string>("./**/*.svelte.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

// TypeScript's own transpiler, which only removes the types, then Svelte's compiler: each warning as file, code, the
// first line of its message and the statement's line. The line is quoted, not numbered: removing the types moves lines
const warnings = (file: string, source: string): string[] => {
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ESNext,
      verbatimModuleSyntax: true,
    },
  }).outputText;
  const lines = code.split("\n");
  return compileModule(code, { filename: file }).warnings.map(
    (warning) =>
      `${file} ${warning.code}: ${warning.message.split("\n")[0]} At: ${lines[(warning.start?.line ?? 0) - 1]?.trim()}`,
  );
};

it("the library's rune modules compile without a Svelte warning", () => {
  const files = Object.keys(modules);
  // The glob finds the modules: an empty list would pass without reading one
  expect(files).toContain("./local/source.svelte.ts");
  expect(files.flatMap((file) => warnings(file, modules[file] ?? ""))).toEqual(
    [],
  );
});
