// check-classes: THEME-08 (spec/table.md) over the component source: every class the component writes is `sdt`, starts
// with `sdt-`, or comes from a hook prop, in the forms THEME-08 lists. A `class:` directive's name is read too. Not read,
// left to the ESLint bans: spread attributes, {@attach}, and classes handled from a script (classList, className,
// setAttribute("class"); THEME-08, scripts/lint-bans.test.ts).
//   node scripts/check-classes.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { parse } from "svelte/compiler";
import ts from "typescript";
import { isResult, result, scriptMain, trackedFiles } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

export interface Finding {
  file: string;
  line: number;
  message: string;
}
/** One row of THEME-08's table: the files it plants into a copy of the source, and whether it must be found. */
export interface Canary {
  row: string;
  files: Record<string, string>;
  found: boolean;
}

const component = (markup: string, script = ""): string =>
  `<script lang="ts">${script}</script>\n${markup}\n`;
const planted = (markup: string, script = ""): Record<string, string> => ({
  "src/lib/Canary.svelte": component(markup, script),
});
// The rows of THEME-08's table, each planted in a copy of the source: a component's markup, or the two rows below
const MARKUP: [string, boolean][] = [
  ['<td class="app-x"></td>', true],
  ["<td class={`x-${kind}`}></td>", true],
  ['<td class={["sdt-cell", "app-x"]}></td>', true],
  ['<td class={{ "app-x": on }}></td>', true],
  ['<td class={["sdt-cell", end && "sdt-end", column.class]}></td>', false],
  ['<tr class={["sdt-row", rowClass?.({ row })]}></tr>', false],
];
export const CANARIES: Canary[] = [
  ...MARKUP.map(([row, found]) => ({ row, files: planted(row), found })),
  {
    row: 'export const stripe = "app-x"; in src/lib/classes.ts',
    files: { "src/lib/classes.ts": 'export const stripe = "app-x";\n' },
    found: true,
  },
  {
    row: "const c = rowClass({ row }); then <tr class={c}>",
    files: planted("<tr class={c}></tr>", "const c = rowClass({ row });"),
    found: true,
  },
];
const CLASSES = "src/lib/classes.ts";
const COMPONENT = /^src\/lib\/.+\.svelte$/;
// PRD-T7, PRD-T14: a column's own classes, read as `column.class` or `column.headerClass` (the scan has no types: the
// name `column` stands for a column value); PRD-T8: the row and cell hooks, called by name or on `props`.
const HOOK_MEMBERS = new Set(["class", "headerClass"]);
const HOOK_CALLS = new Set(["rowClass", "cellClass"]);

/** The subset of ESTree the forms are read from. */
interface Expr {
  type: string;
  value?: unknown;
  operator?: string;
  right?: Expr;
  elements?: (Expr | null)[];
  expression?: Expr;
  computed?: boolean;
  property?: Expr;
  object?: Expr;
  name?: string;
  callee?: Expr;
}
interface AttributeNode {
  type: "Attribute" | "ClassDirective";
  name: string;
  start: number;
  value:
    | true
    | { type: string; data?: string; expression?: Expr }
    | { type: string; data?: string; expression?: Expr }[];
}

/** A problem with the class names of one literal, or undefined when each is `sdt` or starts with `sdt-`. */
function names(text: string): string | undefined {
  const bad = text
    .split(/\s+/)
    .filter((n) => n && n !== "sdt" && !n.startsWith("sdt-"));
  return bad.length ? `not sdt or sdt-*: ${bad.join(" ")}` : undefined;
}
const unchain = (e: Expr): Expr =>
  e.type === "ChainExpression" && e.expression ? e.expression : e;
const text = (e: Expr): string | undefined =>
  e.type === "Literal" && typeof e.value === "string" ? e.value : undefined;
const notListed = (e: Expr): string =>
  `a form THEME-08 does not list (${e.type})`;

/** The name a non-computed member reads, or an identifier's own name. */
const nameOf = (e: Expr): string =>
  (e.type === "Identifier" ? e.name : e.computed ? "" : e.property?.name) ?? "";
/** A value from the application: a column's class member, a row or cell hook's call, or a name from classes.ts. */
const fromHook = (e: Expr, imported: Set<string>): boolean =>
  (e.type === "MemberExpression" &&
    HOOK_MEMBERS.has(nameOf(e)) &&
    e.object?.type === "Identifier" &&
    e.object.name === "column") ||
  (e.type === "CallExpression" &&
    !!e.callee &&
    HOOK_CALLS.has(nameOf(e.callee)) &&
    (e.callee.type === "Identifier" ||
      (e.callee.object?.type === "Identifier" &&
        e.callee.object.name === "props"))) ||
  (e.type === "Identifier" && imported.has(nameOf(e)));

/** One element of a class array: its problem, or undefined when it is a listed form with sdt names. */
function element(slot: Expr | null, imported: Set<string>): string | undefined {
  if (!slot) return "an empty array slot";
  const e = unchain(slot);
  const literal = text(
    e.type === "LogicalExpression" && e.operator === "&&" && e.right
      ? e.right
      : e,
  );
  if (literal !== undefined) return names(literal);
  return fromHook(e, imported) ? undefined : notListed(e);
}

/** One class attribute's value: its problem, or undefined when it passes. */
function attribute(
  attr: AttributeNode,
  imported: Set<string>,
): string | undefined {
  if (attr.type === "ClassDirective") return names(attr.name);
  if (attr.value === true) return "a class attribute with no value";
  const parts = Array.isArray(attr.value) ? attr.value : [attr.value];
  if (parts.every((p) => p.type === "Text"))
    return names(parts.map((p) => p.data ?? "").join(""));
  if (parts.length !== 1 || !parts[0].expression)
    return "text mixed with an expression";
  const e = unchain(parts[0].expression);
  const literal = text(e);
  if (literal !== undefined) return names(literal);
  if (e.type !== "ArrayExpression") return notListed(e);
  const problems = (e.elements ?? [])
    .map((x) => element(x, imported))
    .filter((p) => p !== undefined);
  return problems.length ? problems.join("; ") : undefined;
}

/** Every `class` attribute (any case) and `class:` directive in a component's markup, at any depth: plain elements,
 * svelte:element and components; each with the name of the node that carries it. */
function classAttributes(
  node: unknown,
  owner = "",
  out: [AttributeNode, string][] = [],
): [AttributeNode, string][] {
  if (Array.isArray(node)) for (const n of node) classAttributes(n, owner, out);
  else if (node && typeof node === "object") {
    const n = node as Partial<AttributeNode> & { attributes?: unknown };
    if (
      n.type === "ClassDirective" ||
      (n.type === "Attribute" && /^class$/i.test(n.name ?? ""))
    )
      out.push([n as AttributeNode, owner]);
    const carrier = Array.isArray(n.attributes) ? (n.name ?? "") : owner;
    for (const v of Object.values(node)) classAttributes(v, carrier, out);
  }
  return out;
}

/** The literal class names one attribute writes: its text, a string expression, or an array's strings and `&&` strings. */
function literalNames(attr: AttributeNode): string[] {
  if (attr.type === "ClassDirective") return [attr.name];
  if (attr.value === true) return [];
  const parts = Array.isArray(attr.value) ? attr.value : [attr.value];
  const expr = parts.length === 1 ? parts[0].expression : undefined;
  const e = expr ? unchain(expr) : undefined;
  const texts = !e
    ? parts.map((p) => p.data ?? "")
    : e.type === "ArrayExpression"
      ? (e.elements ?? []).map((x) => {
          const u = x && unchain(x);
          return (
            u && text(u.type === "LogicalExpression" && u.right ? u.right : u)
          );
        })
      : [text(e)];
  return texts.flatMap((t) => (t ?? "").split(/\s+/)).filter(Boolean);
}

interface Script {
  content: {
    body: {
      type: string;
      source?: { value?: unknown };
      specifiers?: { type: string; local: { name: string } }[];
    }[];
  };
}
/** The local names a component imports from src/lib/classes.ts (`import { a as b }` gives `b`). */
function importedNames(file: string, scripts: (Script | null)[]): Set<string> {
  const out = new Set<string>();
  for (const s of scripts)
    for (const st of s?.content.body ?? []) {
      const source = st.source?.value;
      if (
        st.type === "ImportDeclaration" &&
        typeof source === "string" &&
        source.startsWith(".") &&
        posix.join(posix.dirname(file), source).replace(/\.js$/, ".ts") ===
          CLASSES
      )
        for (const sp of st.specifiers ?? [])
          if (sp.type !== "ImportNamespaceSpecifier") out.add(sp.local.name);
    }
  return out;
}

/** Every string of src/lib/classes.ts; an import or re-export, or a template with a substitution, cannot be read. */
function classStrings(source: string): Finding[] {
  const sf = ts.createSourceFile(CLASSES, source, ts.ScriptTarget.Latest, true);
  const out: Finding[] = [];
  const at = (n: ts.Node, message: string): Finding => ({
    file: CLASSES,
    line: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1,
    message,
  });
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier)
        return void out.push(
          at(n, "classes.ts takes values from another module"),
        );
    } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const problem = names(n.text);
      if (problem) out.push(at(n, problem));
    } else if (ts.isTemplateExpression(n))
      return void out.push(
        at(n, "a template with a substitution cannot be read"),
      );
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Each `sdt`/`sdt-*` class the components' markup writes as a literal, with the names of the elements that carry it. */
export function writtenClasses(
  files: Record<string, string>,
): Map<string, Set<string>> {
  const written = new Map<string, Set<string>>();
  for (const source of Object.values(files))
    for (const [attr, owner] of classAttributes(
      parse(source, { modern: true }).fragment,
    ))
      for (const name of literalNames(attr))
        if (name === "sdt" || name.startsWith("sdt-"))
          written.set(name, (written.get(name) ?? new Set()).add(owner));
  return written;
}

export function analyse(files: Record<string, string>): {
  read: number;
  findings: Finding[];
} {
  let read = 0;
  const findings: Finding[] = [];
  for (const [file, source] of Object.entries(files)) {
    if (file === CLASSES) findings.push(...classStrings(source));
    if (!COMPONENT.test(file)) continue;
    const ast = parse(source, { modern: true });
    const imported = importedNames(file, [
      ast.instance,
      ast.module,
    ] as (Script | null)[]);
    for (const [attr] of classAttributes(ast.fragment)) {
      read++;
      const problem = attribute(attr, imported);
      if (problem)
        findings.push({
          file,
          line: source.slice(0, attr.start).split("\n").length,
          message: problem,
        });
    }
  }
  return { read, findings };
}

export function check(root: string): Result {
  const tracked = trackedFiles(root);
  if (isResult(tracked)) return tracked;
  const source = Object.fromEntries(
    tracked
      .filter((f) => f === CLASSES || COMPONENT.test(f))
      .map((f) => [f, readFileSync(join(root, f), "utf8")]),
  );
  // Each row is planted in a copy of the real source; only findings in the planted files count for the row
  const missed = CANARIES.filter(
    (c) =>
      analyse({ ...source, ...c.files }).findings.some(
        (f) => f.file in c.files,
      ) !== c.found,
  ).map((c) => `THEME-08: ${c.row}`);
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  const { read, findings } = analyse(source);
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `THEME-08 ${f.file}:${f.line}: ${f.message}`),
    );
  if (!read) return result(CANNOT, "0 class attribute(s) read under src/lib");
  const components = Object.keys(source).filter((f) =>
    COMPONENT.test(f),
  ).length;
  return result(
    PASS,
    `${read} class attribute(s) read in ${components} component(s)${CLASSES in source ? ` and ${CLASSES}` : ""}; canaries found`,
  );
}

await scriptMain("check-classes", import.meta.url, check);
