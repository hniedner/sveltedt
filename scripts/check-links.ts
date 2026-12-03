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
const ANCHOR = /<a\s[^>]*?\b(?:id|name)="([^"]+)"/g;
// A reference definition, which markdown-it resolves into the links that use it and keeps as no token of its own
const DEFINITION = /^ {0,3}\[(?:[^\]\\]|\\.)+\]:\s*(?:<([^>]*)>|(\S+))/;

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

/** Every link and reference definition of a Markdown text, with its 1-based line. */
function linksOf(text: string, tokens: readonly Token[]): Link[] {
  const links: Link[] = [];
  const covered = new Set<number>();
  for (const t of tokens) {
    if (!t.map) continue;
    for (let l = t.map[0]; l < t.map[1]; l++) covered.add(l);
    if (t.type !== "inline") continue;
    // A link's line is its paragraph's first line plus the line breaks before it; a code span that wraps hides one
    // break from this count, so the line can then be one short
    let line = t.map[0] + 1;
    for (const c of t.children ?? []) {
      if (c.type === "softbreak" || c.type === "hardbreak") line++;
      const href = c.type === "link_open" ? c.attrGet("href") : null;
      if (href !== null) links.push({ line, href });
    }
  }
  text.split("\n").forEach((l, i) => {
    const d = covered.has(i) ? null : DEFINITION.exec(l);
    if (d) links.push({ line: i + 1, href: md.normalizeLink(d[1] ?? d[2]) });
  });
  return links;
}

/** The repository path a link names, or null when the link is remote and not checked. */
function pathOf(file: string, href: string): string | null {
  if (href.startsWith(OWN)) return href.slice(OWN.length);
  if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(href)) return null;
  if (href.startsWith("/")) return href.slice(1);
  return posix.join(posix.dirname(file), href);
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
      return [f, { text, tokens: md.parse(text, {}) }];
    }),
  );
  const anchors = new Map<string, Set<string>>();
  const anchorsIn = (f: string): Set<string> => {
    let a = anchors.get(f);
    if (!a) anchors.set(f, (a = anchorsOf(parsed.get(f)?.tokens ?? [])));
    return a;
  };
  const exists = (p: string): boolean =>
    tracked.has(p) || [...tracked].some((t) => t.startsWith(`${p}/`));
  const findings: string[] = [];
  let read = 0;
  let checked = 0;
  for (const [file, { text, tokens }] of parsed)
    for (const { line, href } of linksOf(text, tokens)) {
      read++;
      const hash = href.indexOf("#");
      const before = hash < 0 ? href : href.slice(0, hash);
      const target = before ? pathOf(file, before) : file;
      if (target === null) continue;
      checked++;
      const shown = `${file}:${String(line)}: ${md.normalizeLinkText(href)}`;
      const named = posix
        .normalize(decodeURIComponent(target))
        .replace(/\/$/, "");
      if (!exists(named)) findings.push(`${shown}: no tracked file or folder`);
      else if (
        hash >= 0 &&
        named.endsWith(".md") &&
        !anchorsIn(named).has(decodeURIComponent(href.slice(hash + 1)))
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
