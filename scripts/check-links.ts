// check-links: REF-04 of spec/package.md. Every relative or own-repository link of a tracked Markdown file names a
// tracked file or a folder holding one, and its fragment a heading anchor (GitHub's rule) or an <a> anchor of the
// Markdown file it names. Read with markdown-it (CommonMark), so code blocks and code spans hold no link.
//   node scripts/check-links.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import MarkdownIt from "markdown-it";
import type { Token } from "markdown-it";
import { isResult, result, scriptMain, trackedFiles } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

export const OWN = "https://github.com/hniedner/sveltedt/blob/main/";
const md = new MarkdownIt({ html: true });
// Bounded, so a long run of `<a ` without `>` cannot make the match slow
const ANCHOR = /<a\s[^>]{0,500}?\b(?:id|name)=["']([^"']+)["']/g;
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

/**
 * The first line from `from` (0-based) that holds `href` as written, else `from`: the counted line can fall short,
 * as a code span that wraps hides its line break from markdown-it's tokens.
 */
function lineOf(lines: readonly string[], from: number, href: string): number {
  const written = [href, md.normalizeLinkText(href)];
  for (let i = from; i < lines.length; i++)
    if (written.some((w) => lines[i].includes(w))) return i;
  return from;
}

/** Every link, image and reference definition of a Markdown text, with its 1-based line. */
function linksOf(
  text: string,
  tokens: readonly Token[],
  references: Readonly<Record<string, { href: string }>>,
): Link[] {
  const lines = text.split("\n");
  const links: Link[] = [];
  // A table cell's inline token has no line of its own: it takes the line of the row it is in
  let block = 0;
  for (const t of tokens) {
    if (t.map) block = t.map[0];
    if (t.type !== "inline") continue;
    let line = block;
    for (const c of t.children ?? []) {
      if (c.type === "softbreak" || c.type === "hardbreak") line++;
      const href =
        c.type === "link_open"
          ? c.attrGet("href")
          : c.type === "image"
            ? c.attrGet("src")
            : null;
      if (href !== null)
        links.push({ line: lineOf(lines, line, href) + 1, href });
    }
  }
  // Definitions as markdown-it read them (in lists and quotes too); the line is the one that names the label
  for (const [label, { href }] of Object.entries(references)) {
    const at = lines.findIndex((l) =>
      l.toLowerCase().includes(`[${label.toLowerCase()}]:`),
    );
    links.push({ line: at + 1 || 1, href });
  }
  return links;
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
      const env: { references?: Record<string, { href: string }> } = {};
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
      const shown = `${file}:${String(line)}: ${md.normalizeLinkText(href)}`;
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
