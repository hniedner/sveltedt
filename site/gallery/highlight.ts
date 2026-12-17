// The highlighted source (spec/site.md, section 14; decision 022): `<file>?highlight` is answered at build time with
// the file's Shiki tokens, each `[text, class]`, which joined are its text, and a stylesheet of those classes, which
// set the themes' colours as custom properties (code-colours.css picks the scheme's): no style attribute, no highlighter
// in the page.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import css from "shiki/langs/css.mjs";
import svelte from "shiki/langs/svelte.mjs";
import typescript from "shiki/langs/typescript.mjs";
import dark from "shiki/themes/github-dark-default.mjs";
import light from "shiki/themes/github-light-default.mjs";
import type { Plugin } from "vite";

const QUERY = "?highlight";
// A `\0` id ending in .js, which Vite's CSS plugin and the Svelte plugin leave alone; the stylesheet's ends in .css
const PREFIX = "\0highlight:";
const LANGS: Record<string, string> = {
  ".css": "css",
  ".svelte": "svelte",
  ".ts": "typescript",
};

const highlighter = createHighlighterCore({
  themes: [light, dark],
  langs: [css, svelte, typescript],
  engine: createJavaScriptRegexEngine(),
});

// The fence names a documentation page's code block may carry (SITEDOC-05); any other is shown plain
const FENCES: Record<string, string> = {
  css: "css",
  svelte: "svelte",
  ts: "typescript",
  typescript: "typescript",
  // The TypeScript grammar colours JavaScript as it is
  js: "typescript",
  javascript: "typescript",
};

// A text's Shiki tokens, each `[text, class]` (a line break `["\n"]`), and the stylesheet of their classes. Each class
// is named after its token's style, so the names do not depend on the order Vite loads the files
async function tokensOf(text: string, lang: string) {
  const result = (await highlighter).codeToTokens(text, {
    lang,
    themes: { light: "github-light-default", dark: "github-dark-default" },
    defaultColor: false,
  });
  const rules = new Map<string, string>();
  const declarations = (style: Record<string, string>) =>
    Object.entries(style)
      .map(([property, value]) => `${property}:${value}`)
      .sort()
      .join(";");
  const tokens = result.tokens.flatMap((line, i) => [
    ...(i > 0 ? [["\n"]] : []),
    ...line.map((token) => {
      const body = declarations(token.htmlStyle ?? {});
      const name = `tk-${createHash("sha256").update(body).digest("hex").slice(0, 8)}`;
      rules.set(name, `.${name}{${body}}`);
      return [token.content, name];
    }),
  ]);
  const surface = `.code{${result.rootStyle ?? ""}}`;
  return { tokens, css: [surface, ...rules.values()].join("\n") };
}

async function highlighted(file: string) {
  const lang = LANGS[extname(file)];
  if (lang === undefined) throw new Error(`${file}: no grammar for ${QUERY}`);
  return tokensOf(readFileSync(file, "utf8"), lang);
}

const escaped = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

/** A documentation page's code block (SITEDOC-05): a `pre` whose text is `text` as written, every token's text escaped
 * (markdown-it inserts a highlighter's markup as it is), and the stylesheet of its token classes; plain when `lang`
 * names no grammar. */
export async function highlightText(
  text: string,
  lang: string,
): Promise<{ html: string; css: string }> {
  // Own names only: a fence named `constructor` is no grammar
  const grammar = Object.hasOwn(FENCES, lang) ? FENCES[lang] : undefined;
  if (grammar === undefined)
    return {
      html: `<pre class="code"><code>${escaped(text)}</code></pre>`,
      css: "",
    };
  const { tokens, css: sheet } = await tokensOf(text, grammar);
  const spans = tokens
    .map(([content, name]) =>
      name === undefined
        ? escaped(content)
        : `<span class="${name}">${escaped(content)}</span>`,
    )
    .join("");
  return { html: `<pre class="code"><code>${spans}</code></pre>`, css: sheet };
}

export const highlight = (): Plugin => ({
  name: "gallery-highlight",
  // Build only: the plugin reads files itself, outside a dev server's file checks
  apply: "build",
  enforce: "pre",
  async resolveId(source, importer) {
    if (source.startsWith(PREFIX)) return source;
    if (!source.endsWith(QUERY)) return null;
    const file = await this.resolve(source.slice(0, -QUERY.length), importer, {
      skipSelf: true,
    });
    return file && `${PREFIX}${file.id}.js`;
  },
  async load(id) {
    if (!id.startsWith(PREFIX)) return null;
    const file = id.slice(PREFIX.length).replace(/\.(js|css)$/, "");
    this.addWatchFile(file);
    const { tokens, css: sheet } = await highlighted(file);
    if (id.endsWith(".css")) return sheet;
    return `import ${JSON.stringify(`${PREFIX}${file}.css`)};\nexport default ${JSON.stringify({ tokens })};\n`;
  },
});
