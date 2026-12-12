// The highlighted source (spec/site.md, section 14; decision 022): `<file>?highlight` is answered at build time with
// the file's text and its Shiki tokens, each `[text, class]`, and a stylesheet of those classes, which set the themes'
// colours as custom properties (gallery.css picks the scheme's): no style attribute, no highlighter in the page.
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

// Each class is named after its token's style, so the names do not depend on the order Vite loads the files
async function highlighted(file: string) {
  const text = readFileSync(file, "utf8");
  const lang = LANGS[extname(file)];
  if (lang === undefined) throw new Error(`${file}: no grammar for ${QUERY}`);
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
  return { text, tokens, css: [surface, ...rules.values()].join("\n") };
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
    const { text, tokens, css: sheet } = await highlighted(file);
    if (id.endsWith(".css")) return sheet;
    return `import ${JSON.stringify(`${PREFIX}${file}.css`)};\nexport default ${JSON.stringify({ text, tokens })};\n`;
  },
});
