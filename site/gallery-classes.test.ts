// @vitest-environment node
// The styling examples name only the public classes (GAL-10): every `sdt-` class of their stylesheets'
// selectors, and of the class strings of the Tailwind 4 example's components, is one of the nine of the styling
// guide's "Classes"
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const PUBLIC = [
  "sdt",
  "sdt-table",
  "sdt-head-row",
  "sdt-th",
  "sdt-row",
  "sdt-cell",
  "sdt-pager",
  "sdt-control",
  "sdt-box",
];
const FILE = join(import.meta.dirname, "gallery", "plain.css");

// The `sdt-` class names a stylesheet's selectors use that are not public, written as a class (`.sdt-x`) or as an
// attribute selector on `class` (`[class*="sdt-x"]`); "could not check" when it uses no public class
function internalClasses(css: string): string[] {
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{[^{}]*\}/g, "{}");
  const names = [
    ...selectors.matchAll(/\.(sdt(?:-[\w-]+)?)(?![\w-])/g),
    ...selectors.matchAll(/\[class\s*[~|^$*]?=\s*["']?[^"'\]]*?(sdt[\w-]*)/g),
  ].map((m) => m[1] ?? "");
  if (!names.some((name) => PUBLIC.includes(name)))
    throw new Error("could not check: the stylesheet names no public class");
  return [...new Set(names.filter((name) => !PUBLIC.includes(name)))];
}

// The `sdt-` class names a component's markup and strings give that are not public: each word `sdt`, `sdt-...` or a
// bare `sdt-` (the start of a class built from parts) outside its comments; a token, `--sdt-...`, is no class
function internalInMarkup(source: string): string[] {
  // Each comment becomes a space, so text on its two sides never joins into a new word; repeated until none is left
  let code = source;
  for (let before = ""; before !== code;) {
    before = code;
    code = code
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/^\s*\/\/.*$/gm, " ");
  }
  const names = [...code.matchAll(/(?<![\w-])(sdt(?:-[\w-]*)?)(?!\w)/g)].map(
    (m) => m[1] ?? "",
  );
  return [...new Set(names.filter((name) => !PUBLIC.includes(name)))];
}

const TAILWIND = [
  "tailwind.css",
  "TailwindExample.svelte",
  "TailwindPage.svelte",
].map((file) => join(import.meta.dirname, "gallery", file));

// @spec("GAL-10")
describe("GAL-10: the styling examples name no sdt- class but the nine public ones", () => {
  const css = readFileSync(FILE, "utf8");

  test("plain.css as it is passes", () => {
    expect(internalClasses(css)).toEqual([]);
  });

  test("shadcn.css as it is passes", () => {
    expect(
      internalClasses(
        readFileSync(
          join(import.meta.dirname, "gallery", "shadcn.css"),
          "utf8",
        ),
      ),
    ).toEqual([]);
  });

  test("daisyui.css as it is passes", () => {
    expect(
      internalClasses(
        readFileSync(
          join(import.meta.dirname, "gallery", "daisyui.css"),
          "utf8",
        ),
      ),
    ).toEqual([]);
  });

  test("bootstrap.css as it is passes", () => {
    expect(
      internalClasses(
        readFileSync(
          join(import.meta.dirname, "gallery", "bootstrap.css"),
          "utf8",
        ),
      ),
    ).toEqual([]);
  });

  test("a rule for .sdt-region is found", () => {
    expect(internalClasses(`${css}\n.sdt-region { color: red; }\n`)).toEqual([
      "sdt-region",
    ]);
  });

  test('a rule for [class*="sdt-"] is found', () => {
    expect(
      internalClasses(`${css}\n[class*="sdt-"] { color: red; }\n`),
    ).toEqual(["sdt-"]);
  });

  test(".sdt-th written .sdt-th-x is found", () => {
    expect(internalClasses(css.replace(".sdt-th", ".sdt-th-x"))).toEqual([
      "sdt-th-x",
    ]);
  });

  test("a stylesheet naming no public class cannot be checked", () => {
    expect(() => internalClasses("main { color: red; }")).toThrow(
      /^could not check/,
    );
  });

  describe("the Tailwind 4 example", () => {
    const [css = "", ...components] = TAILWIND.map((file) =>
      readFileSync(file, "utf8"),
    );

    // The components name no sdt- word at all, so their row passes by finding none; the rows below prove the reader
    test("tailwind.css and the two components as they are pass", () => {
      expect(internalClasses(css)).toEqual([]);
      expect(components.flatMap(internalInMarkup)).toEqual([]);
    });

    test.each([
      ["a class built from parts", "const c = `sdt-${part}`;", "sdt-"],
      ["an arbitrary variant", 'class="[&_[class*=sdt-]]:p-0"', "sdt-"],
    ])("%s is found", (_name, code, found) => {
      expect(internalInMarkup(code)).toEqual([found]);
    });

    test('a class string with "sdt-region" added is found', () => {
      const [example = ""] = components;
      expect(
        internalInMarkup(
          example.replace('"tabular-nums"', '"tabular-nums sdt-region"'),
        ),
      ).toEqual(["sdt-region"]);
    });

    test("a token and a commented class are no finding", () => {
      expect(
        internalInMarkup(
          'const a = "var(--sdt-text)";\n// the sdt-region\n<!-- sdt-x -->',
        ),
      ).toEqual([]);
    });
  });
});
