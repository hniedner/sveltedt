// check-links: REF-04 of spec/package.md. Every relative or own-repository link of a tracked Markdown file names a
// tracked file or a folder holding one, and its fragment a heading anchor (GitHub's rule) or an <a> anchor of the
// Markdown file it names. Read with markdown-it (CommonMark), so code blocks and code spans hold no link.
//   node scripts/check-links.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import MarkdownIt from "markdown-it";
import type { Env, Token } from "markdown-it";
import { isResult, result, scriptMain, trackedFiles } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

export const OWN = "https://github.com/hniedner/sveltedt/blob/main/";
const md = new MarkdownIt({ html: true });
// Bounded, so a long run of `<a ` without `>` cannot make the match slow
const ANCHOR = /<a\s[^>]{0,500}?(?<=\s)(?:id|name)\s*=\s*["']([^"']+)["']/g;
// A reference definition's opening, inside quotes and list items too: its label
const DEFINED = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?\[((?:[^\]\\]|\\.)+)\]:/;
// The fragments GitHub resolves on every page: the top of it
const TOP = new Set(["", "top"]);

interface Link {
  readonly line: number;
  readonly href: string;
}

/** GitHub's anchor of a heading's text: lower case, letters, digits, `-`, `_` and spaces kept, each space a `-`. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");
}

/** The text a reader sees in an inline token (markup dropped, code spans kept as their text). */
const shownText = (inline: Token): string =>
  (inline.children ?? [])
    .filter((c) => c.type === "text" || c.type === "code_inline")
    .map((c) => c.content)
    .join("");

/** The heading anchors (repeats suffixed -1, -2) and the <a> ids and names of a Markdown text. */
function anchorsOf(tokens: readonly Token[]): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  tokens.forEach((t, i) => {
    if (t.type === "heading_open") {
      const base = slug(shownText(tokens[i + 1]));
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      anchors.add(n ? `${base}-${String(n)}` : base);
    }
    const html = [t, ...(t.children ?? [])].filter((c) =>
      c.type.startsWith("html_"),
    );
    for (const h of html)
      for (const m of h.content.matchAll(ANCHOR)) anchors.add(m[1]);
  });
  return anchors;
}

/** A reference label as markdown-it keys it: whitespace collapsed, case folded. */
const labelKey = (label: string): string =>
  label.trim().replace(/\s+/g, " ").toLowerCase().toUpperCase();

// The blocks a definition is never inside: it cannot interrupt a paragraph, and leaves no token of its own
const LEAVES = new Set([
  "paragraph_open",
  "heading_open",
  "fence",
  "code_block",
  "html_block",
  "table_open",
]);

/** The 0-based line of each reference label's definition: the first line outside other blocks that defines it. */
function definitionLines(
  lines: readonly string[],
  tokens: readonly Token[],
): Map<string, number> {
  const code = new Set<number>();
  for (const t of tokens)
    if (t.map && LEAVES.has(t.type))
      for (let l = t.map[0]; l < t.map[1]; l++) code.add(l);
  const defined = new Map<string, number>();
  lines.forEach((l, i) => {
    const m = code.has(i) ? null : DEFINED.exec(l);
    const key = m ? labelKey(m[1]) : null;
    if (key !== null && !defined.has(key)) defined.set(key, i);
  });
  return defined;
}

/** Every link, image and reference definition of a Markdown text, with its 1-based line, each once. */
function linksOf(
  text: string,
  tokens: readonly Token[],
  references: Readonly<Record<string, { href: string }>>,
): Link[] {
  const lines = text.split("\n");
  const links = new Map<string, Link>();
  const add = (line: number, href: string): void => {
    links.set(`${String(line)} ${href}`, { line: line + 1, href });
  };
  const defined = definitionLines(lines, tokens);
  const definedHrefs = new Set<string>();
  for (const [label, { href }] of Object.entries(references)) {
    add(defined.get(label) ?? 0, href);
    definedHrefs.add(href);
  }
  // A table cell's inline token has no line of its own: it takes the line of the row it is in
  let block = 0;
  for (const t of tokens) {
    if (t.map) block = t.map[0];
    if (t.type !== "inline") continue;
    // Where the href is written: the counted line can fall short, as a code span that wraps hides its line break, so
    // the search goes on from the counted line or past the last match, whichever is later. A link whose href is
    // written another way (entities, escapes) keeps its counted line.
    let line = block;
    let at = { line: block, column: 0 };
    for (const c of t.children ?? []) {
      if (c.type === "softbreak" || c.type === "hardbreak") line++;
      const attribute =
        c.type === "link_open"
          ? c.attrGet("href")
          : c.type === "image"
            ? c.attrGet("src")
            : null;
      if (attribute === null) continue;
      // Typed string or number since markdown-it 15; a link's href and an image's src are strings
      const href = String(attribute);
      if (line > at.line) at = { line, column: 0 };
      // A target that a definition names is checked once, at the definition's line
      if (definedHrefs.has(href)) continue;
      const found = find(lines, at, [href, md.normalizeLinkText(href)]);
      if (found !== null && found.line < (t.map?.[1] ?? block + 1)) {
        at = found;
        add(at.line, href);
      } else add(line, href);
    }
  }
  return [...links.values()];
}

/** The first place at or after `from` where one of `written` stands, past its text; or null. */
function find(
  lines: readonly string[],
  from: { line: number; column: number },
  written: readonly string[],
): { line: number; column: number } | null {
  for (let i = from.line; i < lines.length; i++) {
    const start = i === from.line ? from.column : 0;
    for (const w of written) {
      const c = lines[i].indexOf(w, start);
      if (c >= 0) return { line: i, column: c + w.length };
    }
  }
  return null;
}

/** The repository path a link names, or null when the link is remote and not checked. */
function pathOf(file: string, href: string): string | null {
  if (href.startsWith(OWN)) return href.slice(OWN.length);
  if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(href)) return null;
  if (href.startsWith("/")) return href.slice(1);
  return posix.join(posix.dirname(file), href);
}

/** `text` with its percent-escapes decoded, or null when one is not UTF-8. */
function decoded(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

export function check(root: string): Result {
  const files = trackedFiles(root);
  if (isResult(files)) return files;
  const tracked = new Set(files);
  const docs = [...tracked].filter((f) => f.endsWith(".md")).sort();
  if (!docs.length) return result(CANNOT, "no Markdown file is tracked");
  const parsed = new Map(
    docs.map((f) => {
      const text = readFileSync(join(root, f), "utf8");
      const env: Env = {};
      const tokens = md.parse(text, env);
      return [f, { text, tokens, references: env.references ?? {} }];
    }),
  );
  const anchors = new Map<string, Set<string>>();
  const anchorsIn = (f: string): Set<string> => {
    let a = anchors.get(f);
    if (!a) anchors.set(f, (a = anchorsOf(parsed.get(f)?.tokens ?? [])));
    return a;
  };
  const exists = (p: string): boolean =>
    p === "." ||
    tracked.has(p) ||
    [...tracked].some((t) => t.startsWith(`${p}/`));
  const findings: string[] = [];
  let read = 0;
  let checked = 0;
  for (const [file, { text, tokens, references }] of parsed)
    for (const { line, href } of linksOf(text, tokens, references)) {
      read++;
      const hash = href.indexOf("#");
      const before = (hash < 0 ? href : href.slice(0, hash)).replace(
        /\?.*$/,
        "",
      );
      const target = before ? pathOf(file, before) : file;
      if (target === null) continue;
      checked++;
      // As written where it can be decoded, else as markdown-it holds it
      const shown = `${file}:${String(line)}: ${decoded(href) === null ? href : md.normalizeLinkText(href)}`;
      const path = decoded(target);
      const fragment = hash < 0 ? null : decoded(href.slice(hash + 1));
      if (path === null || (hash >= 0 && fragment === null)) {
        findings.push(`${shown}: a percent-escape that is not UTF-8`);
        continue;
      }
      const named = posix.normalize(path).replace(/\/$/, "");
      if (!exists(named)) findings.push(`${shown}: no tracked file or folder`);
      else if (
        fragment !== null &&
        named.endsWith(".md") &&
        !TOP.has(fragment) &&
        !anchorsIn(named).has(fragment)
      )
        findings.push(`${shown}: no such anchor in ${named}`);
    }
  if (findings.length)
    return result(
      FINDING,
      `${String(findings.length)} of ${String(checked)} link(s) do not resolve`,
      findings,
    );
  // Proof that the parse read something: a link of any kind, as a file may hold only remote ones
  if (!read)
    return result(
      CANNOT,
      `0 links read in ${String(docs.length)} Markdown file(s)`,
    );
  return result(
    PASS,
    `${String(checked)} relative link(s) in ${String(docs.length)} Markdown file(s) resolve; ${String(read - checked)} remote link(s) not checked`,
  );
}

await scriptMain("check-links", import.meta.url, check);
