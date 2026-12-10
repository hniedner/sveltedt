// @vitest-environment node
// The plain CSS example names only the public classes (spec/site.md, GAL-10): every `sdt-` class of its selectors is
// one of the seven of the styling guide's "Classes"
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
];
const FILE = join(import.meta.dirname, "gallery", "plain.css");

// The `sdt-` class names a stylesheet's selectors use that are not public; "could not check" when it uses no public one
function internalClasses(css: string): string[] {
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{[^{}]*\}/g, "{}");
  const names = [...selectors.matchAll(/\.(sdt(?:-[\w-]+)?)/g)].map(
    (m) => m[1] ?? "",
  );
  if (!names.some((name) => PUBLIC.includes(name)))
    throw new Error("could not check: the stylesheet names no public class");
  return [...new Set(names.filter((name) => !PUBLIC.includes(name)))];
}

// @spec("GAL-10")
describe("GAL-10: plain.css names no sdt- class but the seven public ones", () => {
  const css = readFileSync(FILE, "utf8");

  test("plain.css as it is passes", () => {
    expect(internalClasses(css)).toEqual([]);
  });

  test("a rule for .sdt-region is found", () => {
    expect(internalClasses(`${css}\n.sdt-region { color: red; }\n`)).toEqual([
      "sdt-region",
    ]);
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
});
