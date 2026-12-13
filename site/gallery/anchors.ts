// GitHub's heading anchors, shared by the link check (REF-04 of spec/package.md) and the documentation pages' heading
// ids (spec/site.md, section 15), so a fragment that resolves on GitHub resolves on the site. It imports nothing from
// scripts/, which the release preview's copy does not hold.
import type { Token } from "markdown-it";

/** GitHub's anchor of a heading's text: lower case, letters, digits, `-`, `_` and spaces kept, each space a `-`. */
function slug(text: string): string {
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

/** The anchor of each heading of a parsed Markdown text, in order; a repeat is suffixed -1, -2. */
export function headingAnchors(tokens: readonly Token[]): string[] {
  const seen = new Map<string, number>();
  return tokens.flatMap((t, i) => {
    if (t.type !== "heading_open") return [];
    const base = slug(shownText(tokens[i + 1]));
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return [n ? `${base}-${String(n)}` : base];
  });
}
