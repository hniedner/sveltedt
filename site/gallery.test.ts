// @vitest-environment jsdom
// The gallery's static check (GAL-01), over the real build folder (site/dist/gallery, written by `pnpm site:build`). It
// reads the folder as it is on disk: the gate's site step builds it afresh before its tests, a bare local run reads the
// last build.
// One function holds the check; the real pages and every planted canary run through it, so the canaries prove the check
// the real pages get.
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { pageOf, publishedDocuments } from "./gallery/docs.ts";
import config from "./gallery/vite.config.ts";

const GALLERY = join(import.meta.dirname, "dist", "gallery");
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'";

// Every .html file of a folder, as its path in the folder
function htmlFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) =>
      relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"),
    )
    .sort();
}

// The pages the gallery's configuration builds: the .html files of its Rollup input, as paths below its root
const input = config.build?.rollupOptions?.input;
const configured = (Array.isArray(input) ? input : [])
  .map((file) =>
    relative(import.meta.dirname + "/gallery", file)
      .split(sep)
      .join("/"),
  )
  .sort();
// ... and the documentation pages, one per published document
const tracked = spawnSync(
  "git",
  ["-C", join(import.meta.dirname, ".."), "ls-files", "-z"],
  {
    encoding: "utf8",
  },
).stdout.split("\0");
const expected = [
  ...configured,
  ...publishedDocuments(tracked).map(pageOf),
].sort();

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

// The findings (one line each) for one page's text
function pageFindings(page: string, html: string): string[] {
  const document = new DOMParser().parseFromString(html, "text/html");
  const found: string[] = [];
  const first = document.head.firstElementChild;
  if (
    first?.localName !== "meta" ||
    first.getAttribute("http-equiv")?.toLowerCase() !==
      "content-security-policy"
  )
    found.push(
      `${page}: the first child of head is not the policy's meta element`,
    );
  else if (first.getAttribute("content") !== POLICY)
    found.push(`${page}: the meta element's content is not the strict policy`);
  for (const element of document.querySelectorAll("[src], [href]")) {
    for (const name of ["src", "href"]) {
      const value = element.getAttribute(name);
      if (value === null) continue;
      if (value.startsWith("/"))
        found.push(`${page}: a root path in ${name}="${value}"`);
      else if (name === "href" && !SCHEME.test(value) && value.endsWith("/"))
        found.push(`${page}: a link to a folder in href="${value}"`);
    }
  }
  return found;
}

const DATA_URL = /data:[a-z]+\/[a-z0-9+.-]+/i;

// The findings for a gallery folder: the pages against the configuration, then each page's own, then any file of it
// that holds a data: URL (the policy refuses one; Vite writes a small asset as one unless told not to)
function galleryFindings(folder: string): string[] {
  const pages = htmlFiles(folder);
  const found: string[] = [];
  for (const entry of readdirSync(folder, {
    recursive: true,
    withFileTypes: true,
  }))
    if (
      entry.isFile() &&
      /\.(html|js|css)$/.test(entry.name) &&
      DATA_URL.test(readFileSync(join(entry.parentPath, entry.name), "utf8"))
    )
      found.push(
        `${relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/")}: a data: URL`,
      );
  for (const page of pages)
    if (!expected.includes(page))
      found.push(`${page}: a page the configuration does not build`);
  for (const page of expected)
    if (!pages.includes(page))
      found.push(`${page}: a page the configuration builds, not in the folder`);
  for (const page of pages)
    found.push(...pageFindings(page, readFileSync(join(folder, page), "utf8")));
  return found;
}

// A script of the gallery's folder that holds a grammar or Shiki (GAL-23): the words survive minification, a grammar's
// `scopeName` key and Shiki's error name
function highlighterFindings(folder: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(folder, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(folder, path).split(sep).join("/");
    const text = readFileSync(path, "utf8");
    if (/\bscopeName\b/.test(text)) found.push(`${name}: a grammar`);
    if (text.includes("ShikiError")) found.push(`${name}: Shiki`);
  }
  return found;
}

// @spec("GAL-23")
describe("GAL-23", () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });
  function planted(script: string): string[] {
    const folder = mkdtempSync(join(tmpdir(), "gal-23-"));
    folders.push(folder);
    cpSync(GALLERY, folder, { recursive: true });
    writeFileSync(join(folder, "canary.js"), script);
    return highlighterFindings(folder);
  }

  it("the gallery as built holds no grammar and no Shiki, in scripts it has (otherwise: could not check)", () => {
    expect(
      readdirSync(GALLERY, { recursive: true }).filter((name) =>
        String(name).endsWith(".js"),
      ).length,
    ).toBeGreaterThan(0);
    expect(highlighterFindings(GALLERY)).toEqual([]);
  });

  it("finds a grammar", () => {
    expect(planted('const g = {"scopeName":"source.css"};\n')).toEqual([
      "canary.js: a grammar",
    ]);
  });

  it("finds Shiki", () => {
    expect(planted('class E extends Error { name = "ShikiError"; }\n')).toEqual(
      ["canary.js: Shiki"],
    );
  });
});

// @spec("GAL-01")
describe("GAL-01", () => {
  const built = existsSync(join(GALLERY, "index.html"))
    ? readFileSync(join(GALLERY, "index.html"), "utf8")
    : "";
  const META = `<meta http-equiv="Content-Security-Policy" content="${POLICY}" />`;
  // A copy of the built page with its policy meta element removed, to plant a known one (the stub holds none)
  const bare = built.replace(/<meta[^>]*http-equiv[^>]*>/i, "");
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });
  // A copy of the built gallery folder whose index.html is `page`, and the findings for it
  function planted(page: string, extra?: string): string[] {
    const folder = mkdtempSync(join(tmpdir(), "gal-01-"));
    folders.push(folder);
    cpSync(GALLERY, folder, { recursive: true });
    writeFileSync(join(folder, "index.html"), page);
    if (extra) writeFileSync(join(folder, extra), built);
    return galleryFindings(folder);
  }
  const asBuilt = (): string[] => galleryFindings(GALLERY);

  it("lists the gallery's pages in the build folder and in its configuration (otherwise: could not check)", () => {
    expect(configured).toContain("index.html");
    expect(htmlFiles(GALLERY)).toContain("index.html");
  });

  it.each(expected)("%s as built has no finding", (page) => {
    expect(asBuilt().filter((line) => line.startsWith(`${page}:`))).toEqual([]);
  });

  it("holds no data: URL in any HTML, script or stylesheet of the build", () => {
    expect(asBuilt().filter((line) => line.endsWith(": a data: URL"))).toEqual(
      [],
    );
  });

  it("holds exactly the pages its configuration builds and the documentation pages", () => {
    expect(expected).toContain("docs/index.html");
    expect(htmlFiles(GALLERY)).toEqual(expected);
  });

  it("finds the meta element moved after <meta charset>", () => {
    const page = bare.replace(/(<meta charset="utf-8"\s*\/?>)/i, `$1${META}`);
    expect(page).not.toBe(bare);
    expect(planted(page)).toContain(
      "index.html: the first child of head is not the policy's meta element",
    );
  });

  it("finds 'unsafe-inline' added to the meta element's style-src", () => {
    const page = bare.replace(
      /<head>/i,
      `<head>${META.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")}`,
    );
    expect(planted(page)).toContain(
      "index.html: the meta element's content is not the strict policy",
    );
  });

  it("finds a script with a root path as its src", () => {
    const page = bare.replace(
      /<head>/i,
      `<head>${META}<script src="/csp-listener.js"></script>`,
    );
    expect(planted(page)).toContain(
      'index.html: a root path in src="/csp-listener.js"',
    );
  });

  it('finds <a href="./">Examples</a>, a link to a folder', () => {
    const page = bare
      .replace(/<head>/i, `<head>${META}`)
      .replace("</body>", '<a href="./">Examples</a></body>');
    expect(planted(page)).toContain(
      'index.html: a link to a folder in href="./"',
    );
  });

  it("passes a link to another origin that ends with /, and a page with the meta element first", () => {
    const clean = bare.replace(/<head>/i, `<head>${META}`);
    const page = clean.replace(
      "</body>",
      '<a href="https://github.com/hniedner/sveltedt/">SvelteDT</a></body>',
    );
    expect(page).not.toBe(clean);
    expect(planted(clean)).toEqual([]);
    expect(planted(page)).toEqual([]);
  });

  it("finds a preview written into a script as a data: URL", () => {
    const folder = mkdtempSync(join(tmpdir(), "gal-01-"));
    folders.push(folder);
    cpSync(GALLERY, folder, { recursive: true });
    writeFileSync(
      join(folder, "canary.js"),
      'const preview = "data:image/png;base64,iVBORw0KGgo=";\n',
    );
    expect(galleryFindings(folder)).toContain("canary.js: a data: URL");
  });

  it.each(["canary.html", "docs/canary.html"])(
    "finds a file %s beside the gallery's pages",
    (name) => {
      expect(planted(built, name)).toContain(
        `${name}: a page the configuration does not build`,
      );
    },
  );
});
