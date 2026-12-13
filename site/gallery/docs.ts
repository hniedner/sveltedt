// The documentation pages (spec/site.md, section 15): each published document rendered at build time into a static page
// of the gallery's folder, its links rewritten to the pages or to GitHub at the build's commit, its code highlighted by
// highlight.ts. The pages are plain files: no client chunk, no inline script or style.
import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import MarkdownIt from "markdown-it";
import type { Token } from "markdown-it";
import type { Plugin } from "vite";
import { headingAnchors } from "./anchors.ts";
import { highlightText } from "./highlight.ts";

const REPO = "https://github.com/hniedner/sveltedt/";
// The repository's own links that check-links reads as repository paths (REF-04)
const OWN = /^https:\/\/github\.com\/hniedner\/sveltedt\/(?:blob|tree)\/main\//;
const SITE = "https://hniedner.github.io/sveltedt/";
const ABSOLUTE = /^[a-z][a-z\d+.-]*:|^\/\//i;
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'";
const ROOT_FILES = new Set(["README.md", "SECURITY.md", "CONTRIBUTING.md"]);
const EXCLUDED = new Set([
  "docs/PRD.md",
  "docs/datatables-index.md",
  "docs/release-summary.md",
]);

/** The published documents among the tracked files, sorted (spec/site.md, section 15). */
export const publishedDocuments = (tracked: readonly string[]): string[] =>
  tracked
    .filter(
      (f) =>
        (ROOT_FILES.has(f) || /^docs\/(?:guides\/|api\/)?[^/]+\.md$/.test(f)) &&
        !EXCLUDED.has(f),
    )
    .sort();

// A repository file's path in the gallery folder: under docs/, a docs/ path keeping its own
const sitePath = (path: string): string =>
  `docs/${path.startsWith("docs/") ? path.slice(5) : path}`;

/** A document's page, by its path in the gallery folder: a folder's README is its index. */
export const pageOf = (doc: string): string =>
  sitePath(doc)
    .replace(/(^|\/)README\.md$/, "$1index.md")
    .replace(/\.md$/, ".html");

// A relative path that would read as a scheme (`javascript:x`) keeps `./` in front
const relativeTo = (page: string, path: string): string => {
  const link = posix.relative(posix.dirname(page), path);
  return ABSOLUTE.test(link) ? `./${link}` : link;
};

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

// Raw HTML is text a reader of the source sees; a comment (the quick-start markers) is nothing
const md = new MarkdownIt({ html: true, linkify: true });
const html = (tokens: Token[], i: number): string =>
  /^<!--[\s\S]*-->$/.test(tokens[i].content.trim())
    ? ""
    : md.utils.escapeHtml(tokens[i].content);
md.renderer.rules.html_block = html;
md.renderer.rules.html_inline = html;
// A code block is focusable, so a keyboard scrolls a line wider than the page (axe's scrollable-region-focusable)
md.renderer.rules.fence = (tokens, i) =>
  String(tokens[i].meta?.html).replace(/^<pre /, '<pre tabindex="0" ');
const image = md.renderer.rules.image;
// An image from elsewhere, which the policy blocks, is its alt text
md.renderer.rules.image = (tokens, i, options, env, self) =>
  tokens[i].meta?.alt
    ? md.utils.escapeHtml(
        self.renderInlineAsText(tokens[i].children ?? [], options, env),
      )
    : (image?.(tokens, i, options, env, self) ?? "");

interface Build {
  readonly root: string;
  readonly commit: string;
  readonly tracked: ReadonlySet<string>;
  // The folders that hold a tracked file, as REF-04 counts a folder
  readonly folders: ReadonlySet<string>;
  // Each copied image's repository path, by its file in the gallery folder
  readonly images: Map<string, string>;
  readonly pages: ReadonlyMap<string, string>;
  readonly out: Map<string, string | Buffer>;
}

// Where a link of `doc` leads from its page: a published document's page, the site's own page, or GitHub at the
// commit for any other repository path; another site's link as it is
function linkTarget(href: string, doc: string, build: Build): string {
  const hash = href.indexOf("#");
  const path = hash < 0 ? href : href.slice(0, hash);
  const fragment = hash < 0 ? "" : href.slice(hash);
  if (!path) return href;
  const page = pageOf(doc);
  if (path.startsWith(SITE))
    return (
      relativeTo(
        page,
        path.slice(SITE.length).replace(/(^|\/)$/, "$1index.html"),
      ) + fragment
    );
  const own = OWN.exec(path);
  if (!own && ABSOLUTE.test(path)) return href;
  const named = own
    ? path.slice(own[0].length)
    : path.startsWith("/")
      ? path.slice(1)
      : posix.join(posix.dirname(doc), path);
  const repoPath = posix.normalize(decoded(named)).replace(/\/$/, "");
  const target = build.pages.get(repoPath);
  if (target !== undefined) return relativeTo(page, target) + fragment;
  const folder = build.folders.has(repoPath);
  const where = repoPath === "." ? "" : encodeURI(repoPath);
  return `${REPO}${folder ? "tree" : "blob"}/${build.commit}/${where}${fragment}`;
}

// A tracked file's bytes; a symbolic link git tracks would publish whatever it points at
function readTracked(root: string, path: string): Buffer {
  if (lstatSync(join(root, path)).isSymbolicLink())
    throw new Error(`${path} is a symbolic link`);
  return readFileSync(join(root, path));
}

// A relative image is copied beside the pages, if git tracks it; one from elsewhere is marked to show its alt text
function imageSource(token: Token, doc: string, build: Build): void {
  const src = String(token.attrGet("src") ?? "");
  if (ABSOLUTE.test(src)) {
    token.meta = { alt: true };
    return;
  }
  const path = posix.normalize(posix.join(posix.dirname(doc), decoded(src)));
  if (!build.tracked.has(path))
    throw new Error(`${doc}: the image ${src} is not a file git tracks`);
  // A raster image only: an SVG or a page opened at its own address runs its scripts outside the pages' policy
  if (!/\.(?:png|jpe?g|gif|webp|avif)$/i.test(path))
    throw new Error(
      `${doc}: the image ${src} is not a PNG, JPEG, GIF, WebP or AVIF file`,
    );
  const file = sitePath(path);
  const other = build.images.get(file);
  if (other !== undefined && other !== path)
    throw new Error(`${other} and ${path} both make ${file}`);
  build.images.set(file, path);
  build.out.set(file, readTracked(build.root, path));
  token.attrSet("src", relativeTo(pageOf(doc), file));
}

// The heading ids, links, images, table alignment and highlighted fences of one parsed document; its fences' styles
async function prepare(tokens: Token[], doc: string, build: Build) {
  const css: string[] = [];
  const anchors = headingAnchors(tokens);
  for (const t of tokens) {
    if (t.type === "heading_open") t.attrSet("id", anchors.shift() ?? "");
    const align = /text-align:(\w+)/.exec(String(t.attrGet("style") ?? ""));
    if (align) {
      t.attrs = (t.attrs ?? []).filter(([name]) => name !== "style");
      t.attrJoin("class", `align-${align[1]}`);
    }
    if (t.type === "fence") {
      const block = await highlightText(
        t.content,
        t.info.trim().split(/\s/)[0],
      );
      t.meta = { html: block.html };
      css.push(block.css);
    }
    for (const c of t.children ?? []) {
      if (c.type === "link_open")
        c.attrSet("href", linkTarget(String(c.attrGet("href")), doc, build));
      if (c.type === "image") imageSource(c, doc, build);
    }
  }
  return css;
}

// The text of a document's first heading as written, its raw HTML included
function titleOf(tokens: readonly Token[], doc: string): string {
  const at = tokens.findIndex((t) => t.type === "heading_open");
  if (at < 0) throw new Error(`${doc}: no heading to title its page`);
  return (tokens[at + 1].children ?? [])
    .filter((c) => ["text", "code_inline", "html_inline"].includes(c.type))
    .map((c) => c.content)
    .join("");
}

function frame(doc: string, title: string, body: string, commit: string) {
  const page = pageOf(doc);
  const up = "../".repeat(page.split("/").length - 1);
  const docs = relativeTo(page, "docs/x").slice(0, -1);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />
    <meta charset="utf-8" />
    <script src="${up}csp-listener.js"></script>
    <script src="${docs}scheme.js"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${md.utils.escapeHtml(title)}: SvelteDT documentation</title>
    <link rel="stylesheet" href="${docs}docs.css" />
    <link rel="stylesheet" href="${docs}code.css" />
  </head>
  <body>
    <header>
      <nav aria-label="Site">
        <a href="${up}index.html">Examples</a>
        <a href="${docs}index.html">Documentation</a>
      </nav>
    </header>
    <main>
${body}    </main>
    <footer>
      <a href="${REPO}blob/${commit}/${encodeURI(doc)}">Source of this page</a>
    </footer>
  </body>
</html>
`;
}

/** The files of the documentation pages, by their path in the gallery folder: one page per published document of
 * `root` (its `tracked` files), their stylesheets and script, and the images they show. Fails on two documents with
 * one page or two images with one file, no README.md, a document without a heading, a document or image that is a
 * symbolic link, and an image that git does not track or that is not a raster file. */
export async function renderDocs(
  root: string,
  tracked: readonly string[],
  commit: string,
): Promise<Map<string, string | Buffer>> {
  const docs = publishedDocuments(tracked);
  const pages = new Map<string, string>();
  const owners = new Map<string, string>();
  for (const doc of docs) {
    const page = pageOf(doc);
    const other = owners.get(page);
    if (other) throw new Error(`${other} and ${doc} both make ${page}`);
    owners.set(page, doc);
    pages.set(doc, page);
  }
  if (!owners.has("docs/index.html"))
    throw new Error(
      "no README.md among the tracked files of the documents' root",
    );
  const folders = new Set(
    tracked.flatMap((f) =>
      f
        .split("/")
        .slice(0, -1)
        .map((_, i, parts) => parts.slice(0, i + 1).join("/")),
    ),
  );
  const build: Build = {
    root,
    commit,
    tracked: new Set(tracked),
    folders: new Set([".", ...folders]),
    images: new Map(),
    pages,
    out: new Map(),
  };
  const own = (name: string) => readFileSync(join(import.meta.dirname, name));
  // The code surface's rule, which a page of plain fences needs too, and each fence's token classes, once each; then
  // the colours that pick the scheme's from them (code-colours.css, which the gallery shares)
  const css = new Set((await highlightText("", "css")).css.split("\n"));
  for (const doc of docs) {
    const tokens = md.parse(String(readTracked(root, doc)), {});
    for (const sheet of await prepare(tokens, doc, build))
      for (const rule of sheet.split("\n")) if (rule) css.add(rule);
    const body = md.renderer.render(tokens, md.options, {});
    build.out.set(pageOf(doc), frame(doc, titleOf(tokens, doc), body, commit));
  }
  build.out.set("docs/docs.css", own("docs.css"));
  build.out.set("docs/scheme.js", own("docs-scheme.js"));
  build.out.set(
    "docs/code.css",
    `${[...css].join("\n")}\n${own("code-colours.css").toString()}`,
  );
  return build.out;
}

// git in the documents' root, or the build fails
function git(root: string, ...args: string[]): string {
  const r = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  if (r.status !== 0)
    throw new Error(
      `git ${args.join(" ")} failed in ${root}: ${r.error?.message ?? r.stderr}`,
    );
  return r.stdout;
}

/** The gallery build's documentation pages, from the documents' root (SDT_SITE_DOCS, else this repository). */
export const docs = (): Plugin => ({
  name: "gallery-docs",
  apply: "build",
  async generateBundle() {
    const root =
      process.env.SDT_SITE_DOCS || join(import.meta.dirname, "..", "..");
    const files = await renderDocs(
      root,
      git(root, "ls-files", "-z").split("\0").filter(Boolean),
      git(root, "rev-parse", "HEAD").trim(),
    );
    for (const [fileName, source] of files)
      this.emitFile({ type: "asset", fileName, source });
  },
});
