// @vitest-environment jsdom
// The documentation pages' static checks (SITEDOC-01, SITEDOC-02), over the real build folder
// (site/dist/gallery, written by `pnpm site:build`) and over documents of a temporary folder built by the same render.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { pageOf, publishedDocuments, renderDocs } from "./gallery/docs.ts";

const ROOT = join(import.meta.dirname, "..");
const GALLERY = join(import.meta.dirname, "dist", "gallery");
const SUFFIX = ": SvelteDT documentation";

const git = (...args: string[]): string => {
  const r = spawnSync("git", ["-C", ROOT, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`could not check: git ${args[0]}`);
  return r.stdout;
};
const parse = (html: string): Document =>
  new DOMParser().parseFromString(html, "text/html");

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0))
    rmSync(folder, { recursive: true, force: true });
});
function scratch(): string {
  const folder = mkdtempSync(join(tmpdir(), "sitedoc-"));
  folders.push(folder);
  return folder;
}

// The files the render writes for the documents `files` (path -> text) of a temporary folder; `tracked` defaults to all
async function built(
  files: Record<string, string>,
  tracked = Object.keys(files),
): Promise<Map<string, string | Buffer>> {
  const root = scratch();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return renderDocs(root, tracked, "0123abc");
}
// The page of a one-document fixture whose README holds `body` under a first heading
async function shown(body: string): Promise<Document> {
  const out = await built({ "README.md": `# T\n\n${body}` });
  return parse(String(out.get("docs/index.html")));
}
// The comment nodes under a node
function comments(node: Node): string[] {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_COMMENT);
  const found: string[] = [];
  while (walker.nextNode()) found.push(walker.currentNode.nodeValue ?? "");
  return found;
}

// @spec("SITEDOC-01")
describe("SITEDOC-01: one page per published document, titled, its HTML as text", () => {
  // The source's first heading, read from its text, not by the render
  const heading = (doc: string): string =>
    /^#+ (.*)$/m.exec(readFileSync(join(ROOT, doc), "utf8"))?.[1] ?? "";

  it.each([
    ["README.md", "docs/index.html"],
    ["SECURITY.md", "docs/SECURITY.html"],
    ["CONTRIBUTING.md", "docs/CONTRIBUTING.html"],
    ["docs/api/README.md", "docs/api/index.html"],
    ["docs/guides/own-server.md", "docs/guides/own-server.html"],
    ["docs/guides/connect-a-server.md", "docs/guides/connect-a-server.html"],
    ["docs/guides/local-rows.md", "docs/guides/local-rows.html"],
    [
      "docs/guides/migrate-from-datatables.md",
      "docs/guides/migrate-from-datatables.html",
    ],
    ["docs/departures.md", "docs/departures.html"],
    ["docs/styling.md", "docs/styling.html"],
  ])("%s has its page %s, titled by its first heading", (doc, page) => {
    const file = join(GALLERY, page);
    expect(existsSync(file), `${doc}: no page ${page}`).toBe(true);
    expect(parse(readFileSync(file, "utf8")).title).toBe(
      `${heading(doc)}${SUFFIX}`,
    );
  });

  it("titles README's and SECURITY's pages as the spec names them", () => {
    const title = (page: string) =>
      parse(readFileSync(join(GALLERY, page), "utf8")).title;
    expect(title("docs/index.html")).toBe(`SvelteDT${SUFFIX}`);
    expect(title("docs/SECURITY.html")).toBe(`Security policy${SUFFIX}`);
  });

  it.each([
    "docs/PRD.html",
    "docs/datatables-index.html",
    "docs/engineering/method.html",
  ])("builds no page %s", (page) => {
    expect(existsSync(join(GALLERY, page))).toBe(false);
  });

  it("builds a page for every published document of the repository", () => {
    const docs = publishedDocuments(git("ls-files", "-z").split("\0"));
    expect(docs).toContain("docs/features.md");
    expect(
      docs.filter((doc) => !existsSync(join(GALLERY, pageOf(doc)))),
    ).toEqual([]);
  });

  it("shows nothing for a comment line or a comment in a paragraph", async () => {
    const main = (
      await shown("<!-- quick start: begin -->\n\nx <!-- note --> y\n")
    ).querySelector("main");
    expect(main && comments(main)).toEqual([]);
    expect(main?.querySelector("p")?.textContent).toBe("x  y");
    expect(main?.textContent).not.toContain("quick start");
  });

  it("shows a comment inside a code fence as written", async () => {
    const page = await shown("```sh\n<!-- note -->\n```\n");
    expect(page.querySelector("main pre")?.textContent).toBe("<!-- note -->\n");
  });

  it("shows a script on lines of its own as text", async () => {
    const main = (await shown("<script>alert(1)</script>\n")).querySelector(
      "main",
    );
    expect(main?.textContent).toContain("<script>alert(1)</script>");
    expect(main?.querySelector("script")).toBeNull();
  });

  it("shows an img in a paragraph as text", async () => {
    const main = (
      await shown("x <img src=x onerror=alert(1)> y\n")
    ).querySelector("main");
    expect(main?.querySelector("p")?.textContent).toBe(
      "x <img src=x onerror=alert(1)> y",
    );
    expect(main?.querySelector("img")).toBeNull();
  });

  it("titles the page by its first heading's text, markup and all", async () => {
    const out = await built({ "README.md": '# A <b> & "c"\n' });
    expect(parse(String(out.get("docs/index.html"))).title).toBe(
      `A <b> & "c"${SUFFIX}`,
    );
  });

  it("copies a relative image beside the pages and shows an image from elsewhere as its alt text", async () => {
    const out = await built({
      "README.md": "# T\n\n![table](docs/images/t.png)\n",
      "docs/images.md":
        "# I\n\n![table](images/t.png) and [![badge](https://img.shields.io/x.svg)](https://example.org/)\n",
      "docs/images/t.png": "png",
    });
    expect(String(out.get("docs/images/t.png"))).toBe("png");
    const main = parse(String(out.get("docs/images.html"))).querySelector(
      "main",
    );
    expect(
      [...(main?.querySelectorAll("img") ?? [])].map((i) =>
        i.getAttribute("src"),
      ),
    ).toEqual(["images/t.png"]);
    const link = main?.querySelector('a[href="https://example.org/"]');
    expect(link?.textContent).toBe("badge");
    // The same image from a second document: one copy, named relative to that page
    expect(
      parse(String(out.get("docs/index.html")))
        .querySelector("main img")
        ?.getAttribute("src"),
    ).toBe("images/t.png");
  });

  it("gives an aligned column's cells no style attribute", async () => {
    const page = await shown("| a | b |\n|---|--:|\n| 1 | 2 |\n");
    expect(page.querySelectorAll("td").length).toBe(2);
    expect(page.querySelectorAll("[style]").length).toBe(0);
  });

  it("fails on an image git does not track, naming it", async () => {
    await expect(
      built(
        {
          "README.md": "# T\n",
          "docs/a.md": "# A\n\n![x](../x.png)\n",
          "x.png": "",
        },
        ["README.md", "docs/a.md"],
      ),
    ).rejects.toThrow(/x\.png/);
  });

  it("fails on two documents with one page, naming both", async () => {
    await expect(
      built({
        "README.md": "# T\n",
        "SECURITY.md": "# S\n",
        "docs/SECURITY.md": "# S\n",
      }),
    ).rejects.toThrow(/SECURITY\.md.*docs\/SECURITY\.md/);
  });

  it("fails on two images with one file, naming both", async () => {
    await expect(
      built({
        "README.md": "# T\n\n![a](img/a.png) ![b](docs/img/a.png)\n",
        "img/a.png": "a",
        "docs/img/a.png": "b",
      }),
    ).rejects.toThrow(/img\/a\.png.*docs\/img\/a\.png/);
  });

  it("fails on an image that is not a raster file, naming it", async () => {
    await expect(
      built({ "README.md": "# T\n\n![x](x.svg)\n", "x.svg": "<svg/>" }),
    ).rejects.toThrow(/x\.svg/);
  });

  it.each(["x.png", "SECURITY.md"])(
    "fails on %s that git tracks as a symbolic link, naming it",
    async (link) => {
      const root = scratch();
      writeFileSync(join(root, "README.md"), "# T\n\n![x](x.png)\n");
      writeFileSync(join(root, "secret"), "# s\n");
      writeFileSync(join(root, "x.png"), "png");
      writeFileSync(join(root, "SECURITY.md"), "# S\n");
      rmSync(join(root, link));
      symlinkSync(join(root, "secret"), join(root, link));
      await expect(
        renderDocs(root, ["README.md", "x.png", "SECURITY.md"], "0123abc"),
      ).rejects.toThrow(`${link} is a symbolic link`);
    },
  );

  it("fails without README.md", async () => {
    await expect(built({ "SECURITY.md": "# S\n" })).rejects.toThrow(
      /no README\.md/,
    );
  });
});

const REPO = "https://github.com/hniedner/sveltedt/";
const SITE = "https://hniedner.github.io/sveltedt/";

// Why an absolute link or image of a page is a finding, or null
function remoteFinding(
  element: Element,
  url: string,
  commit: string,
  published: ReadonlySet<string>,
): string | null {
  const file = /^(?:blob|tree)\/([^/#]+)\/?([^#]*)/.exec(
    url.startsWith(REPO) ? url.slice(REPO.length) : "",
  );
  const source =
    element.closest("footer") && element.textContent === "Source of this page";
  if (element.localName === "img") return "an image outside the folder";
  if (url.startsWith(SITE)) return "the site's own address, not relative";
  if (!/^https?:/.test(url)) return "not a web link";
  // A full commit hash is pinned and never moves; a branch name (`main`) or a short hash would
  if (file && file[1] !== commit && !/^[0-9a-f]{40}$/.test(file[1]))
    return "not the build's commit";
  if (file && published.has(decodeURIComponent(file[2])) && !source)
    return "a published document on GitHub";
  return null;
}

// The findings (one line each) for the links and images of the documentation pages of a gallery folder, and how many
// it read
function linkFindings(
  folder: string,
  commit: string,
  published: ReadonlySet<string>,
): { found: string[]; read: number } {
  const docs = join(folder, "docs");
  const pages = readdirSync(docs, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".html"))
    .map((e) =>
      relative(folder, join(e.parentPath, e.name)).split(sep).join("/"),
    );
  const parsed = new Map<string, Document>();
  const pageOf = (path: string): Document => {
    let page = parsed.get(path);
    if (!page)
      parsed.set(
        path,
        (page = parse(readFileSync(join(folder, path), "utf8"))),
      );
    return page;
  };
  const found: string[] = [];
  let read = 0;
  for (const page of pages)
    for (const element of pageOf(page).querySelectorAll("a[href], img[src]")) {
      read++;
      const image = element.localName === "img";
      const url = element.getAttribute(image ? "src" : "href") ?? "";
      const say = (why: string) => found.push(`${page}: ${url}: ${why}`);
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(url)) {
        const why = remoteFinding(element, url, commit, published);
        if (why) say(why);
        continue;
      }
      const hash = url.indexOf("#");
      const path = hash < 0 ? url : url.slice(0, hash);
      const fragment = hash < 0 ? "" : decodeURIComponent(url.slice(hash + 1));
      const target = path
        ? posix.normalize(
            posix.join(posix.dirname(page), decodeURIComponent(path)),
          )
        : page;
      if (target.startsWith("../") || path.startsWith("/"))
        say("outside the folder");
      else if (target.endsWith(".md")) say("a Markdown file, not a page");
      else if (!existsSync(join(folder, target))) say("no such file");
      else if (
        fragment &&
        target.endsWith(".html") &&
        !pageOf(target).getElementById(fragment)
      )
        say("no such id on the page");
    }
  return { found, read };
}

// @spec("SITEDOC-02")
describe("SITEDOC-02: every link resolves on the site or leads elsewhere, GitHub's files at the build's commit", () => {
  const commit = git("rev-parse", "HEAD").trim();
  const published = new Set(
    publishedDocuments(git("ls-files", "-z").split("\0")),
  );
  const index = existsSync(join(GALLERY, "docs", "index.html"))
    ? readFileSync(join(GALLERY, "docs", "index.html"), "utf8")
    : "";
  function planted(canary: string): string[] {
    const folder = scratch();
    cpSync(GALLERY, folder, { recursive: true });
    writeFileSync(
      join(folder, "docs", "index.html"),
      index.replace("</body>", `${canary}</body>`),
    );
    return linkFindings(folder, commit, published).found.filter((line) =>
      line.startsWith("docs/index.html: "),
    );
  }

  it("each link and image of each page as built passes (otherwise: could not check)", () => {
    expect(index, "could not check: no docs/index.html").toContain("</body>");
    const { found, read } = linkFindings(GALLERY, commit, published);
    expect(read).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });

  it("rewrites a document's links to the pages, to GitHub at the commit, or keeps them relative", async () => {
    const out = await built({
      "README.md": [
        "# T",
        "",
        "[a](docs/b.md#x) [l](LICENSE) [f](src/) [m](https://github.com/hniedner/sveltedt/blob/main/LICENSE)",
        "[s](https://hniedner.github.io/sveltedt/staff.html) [j](https://hniedner.github.io/sveltedt/docs/javascript:alert(1))",
        "",
      ].join("\n"),
      "docs/b.md": "# B\n",
      "docs/guides/g.md":
        "# G\n\n[b](../b.md#x) [l](/LICENSE) [h](#g) [d](../../src/lib/) [r](../../)\n",
      LICENSE: "",
      "src/lib/a.ts": "",
    });
    const hrefs = [
      ...parse(String(out.get("docs/index.html"))).querySelectorAll("main a"),
    ].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "b.html#x",
      `${REPO}blob/0123abc/LICENSE`,
      `${REPO}tree/0123abc/src`,
      `${REPO}blob/0123abc/LICENSE`,
      "../staff.html",
      "./javascript:alert(1)",
    ]);
    // From a page one folder deeper: the depth, a root path, a fragment, folders without a file of their own
    expect(
      [
        ...parse(String(out.get("docs/guides/g.html"))).querySelectorAll(
          "main a",
        ),
      ].map((a) => a.getAttribute("href")),
    ).toEqual([
      "../b.html#x",
      `${REPO}blob/0123abc/LICENSE`,
      "#g",
      `${REPO}tree/0123abc/src/lib`,
      `${REPO}tree/0123abc/`,
    ]);
  });

  it.each([
    '<a href="https://example.org/">x</a>',
    `<a href="${REPO}issues/1">x</a>`,
  ])("passes %s, a page elsewhere", (canary) => {
    expect(planted(canary)).toEqual([]);
  });

  // A link pinned to a full commit hash does not move, as the retired spec files' link does; a branch or a short hash
  // would
  it("passes a GitHub link pinned to a full commit hash other than the build's", () => {
    expect(
      planted(`<a href="${REPO}tree/${"0".repeat(40)}/spec">x</a>`),
    ).toEqual([]);
  });

  it.each([
    ['<a href="styling.md">x</a>', "styling.md: a Markdown file, not a page"],
    [
      '<a href="styling.html#no-such-heading">x</a>',
      "styling.html#no-such-heading: no such id on the page",
    ],
    [
      `<a href="${REPO}blob/main/src/lib/index.ts">x</a>`,
      `${REPO}blob/main/src/lib/index.ts: not the build's commit`,
    ],
    [
      `<a href="${REPO}blob/${commit}/docs/styling.md">x</a>`,
      `${REPO}blob/${commit}/docs/styling.md: a published document on GitHub`,
    ],
    [
      '<a href="mailto:a@example.org">x</a>',
      "mailto:a@example.org: not a web link",
    ],
    [
      '<img src="https://img.shields.io/x.svg" alt="x">',
      "https://img.shields.io/x.svg: an image outside the folder",
    ],
    [
      `<a href="${SITE}index.html">x</a>`,
      `${SITE}index.html: the site's own address, not relative`,
    ],
  ])("finds %s", (canary, finding) => {
    expect(planted(canary)).toEqual([`docs/index.html: ${finding}`]);
  });
});

// @spec("SITEDOC-06")
describe("SITEDOC-06: README's page links the five styling example pages", () => {
  const STYLING = ["plain", "tailwind", "shadcn", "daisyui", "bootstrap"];
  const index = existsSync(join(GALLERY, "docs", "index.html"))
    ? readFileSync(join(GALLERY, "docs", "index.html"), "utf8")
    : "";
  // The styling pages that `html` does not link
  const unlinked = (html: string): string[] => {
    const hrefs = [...parse(html).querySelectorAll("main a")].map((a) =>
      a.getAttribute("href"),
    );
    return STYLING.filter((page) => !hrefs.includes(`../${page}.html`)).map(
      (page) => `${page}.html`,
    );
  };

  it("links each, and each is a page of the build (otherwise: could not check)", () => {
    expect(index, "could not check: no docs/index.html").toContain("</body>");
    expect(unlinked(index)).toEqual([]);
    expect(
      STYLING.filter((page) => !existsSync(join(GALLERY, `${page}.html`))),
    ).toEqual([]);
  });

  it("finds a page whose link is removed", () => {
    expect(unlinked(index.replaceAll('href="../daisyui.html"', ""))).toEqual([
      "daisyui.html",
    ]);
  });
});
