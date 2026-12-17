// @vitest-environment jsdom
// The strict policy's statements at the HTTP layer, against the site's real build
// folder (site/dist, written by `pnpm site:build`). The server listens on a port the system assigns.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { get } from "../test/http.ts";
import { siteServer } from "./server.ts";

const DIST = join(import.meta.dirname, "dist");

// Every .html file of the build folder, as its path in the folder ("index.html", "canary.html", ...)
function htmlFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) =>
      relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"),
    )
    .sort();
}

// The listener of POL-01 as the server answers a page: the page's script elements, and the first whose `src`, resolved
// against the page's own URL, is on the server's origin and which has no async, defer or type attribute (-1 when none)
async function scriptsOf(
  server: Server,
  path: string,
): Promise<{
  status: number;
  scripts: HTMLScriptElement[];
  first: number;
  url: URL | undefined;
}> {
  const answer = await get(server, path);
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}`;
  const scripts = [
    ...new DOMParser()
      .parseFromString(answer.body, "text/html")
      .querySelectorAll("script"),
  ];
  const urls = scripts.map((script) => {
    const src = script.getAttribute("src");
    return src === null ? undefined : new URL(src, `${origin}${path}`);
  });
  const first = scripts.findIndex(
    (script, index) =>
      urls[index]?.origin === origin &&
      !["async", "defer", "type"].some((name) => script.hasAttribute(name)),
  );
  return { status: answer.status, scripts, first, url: urls[first] };
}

// @spec("POL-01")
describe("POL-01", () => {
  const pages = htmlFiles(DIST);
  let server: Server;
  beforeAll(async () => {
    server = siteServer(DIST);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  });
  afterAll(async () => {
    await new Promise<void>((done) => server.close(() => done()));
  });

  it("finds index.html and canary.html in the build folder (otherwise: could not check)", () => {
    expect(pages).toEqual(
      expect.arrayContaining(["index.html", "canary.html"]),
    );
  });

  it.each(pages)(
    "%s loads the listener from the site before every other script",
    async (page) => {
      const { status, scripts, first, url } = await scriptsOf(
        server,
        page === "index.html" ? "/" : `/${page}`,
      );
      expect(status).toBe(200);
      expect(first).toBeGreaterThanOrEqual(0);
      const listener = await get(server, `${url?.pathname}${url?.search}`);
      expect(listener).toMatchObject({
        status: 200,
        type: "text/javascript; charset=utf-8",
      });
      // The site's script of PRD-S1 (spec conventions): the one that records each violation
      expect(listener.body).toContain("securitypolicyviolation");
      const early = scripts
        .slice(0, first)
        .filter(
          (script) =>
            script.getAttribute("type") !== "module" ||
            script.hasAttribute("async"),
        );
      expect(early).toEqual([]);
    },
  );

  // Planted pages in a build folder of their own, each served by the real server at its path
  describe("the listener by its origin", () => {
    const LISTENER = readFileSync(
      join(import.meta.dirname, "public", "csp-listener.js"),
    );
    let folder: string;
    let planted: Server;
    beforeAll(async () => {
      folder = mkdtempSync(join(tmpdir(), "pol-01-"));
      mkdirSync(join(folder, "gallery"));
      writeFileSync(join(folder, "index.html"), "<html></html>");
      writeFileSync(join(folder, "csp-listener.js"), LISTENER);
      writeFileSync(join(folder, "gallery", "csp-listener.js"), LISTENER);
      const page = (src: string): string =>
        `<!doctype html><html><head><script src="${src}"></script></head><body></body></html>`;
      writeFileSync(
        join(folder, "gallery", "relative.html"),
        page("./csp-listener.js"),
      );
      writeFileSync(
        join(folder, "gallery", "other-origin.html"),
        page("http://example.invalid/csp-listener.js"),
      );
      writeFileSync(
        join(folder, "gallery", "protocol-relative.html"),
        page("//example.invalid/csp-listener.js"),
      );
      planted = siteServer(folder);
      await new Promise<void>((done) => planted.listen(0, "127.0.0.1", done));
    });
    afterAll(async () => {
      await new Promise<void>((done) => planted.close(() => done()));
      rmSync(folder, { recursive: true, force: true });
    });

    it("counts ./csp-listener.js on a page under /gallery/ as the listener, which the server answers", async () => {
      const { first, url } = await scriptsOf(planted, "/gallery/relative.html");
      expect(first).toBe(0);
      expect(url?.pathname).toBe("/gallery/csp-listener.js");
      expect(await get(planted, url?.pathname ?? "")).toMatchObject({
        status: 200,
        type: "text/javascript; charset=utf-8",
      });
    });

    it.each(["other-origin", "protocol-relative"])(
      "does not count a src on another origin (%s) as the listener",
      async (name) => {
        const { first } = await scriptsOf(planted, `/gallery/${name}.html`);
        expect(first).toBe(-1);
      },
    );
  });
});
