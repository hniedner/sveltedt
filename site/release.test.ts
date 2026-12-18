// NEW-02: every entry of the release list has a link, and every link is a site path naming
// an HTML page of the site's real build folder (site/dist, written by `pnpm site:build`).
import { existsSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { release, type Feature } from "./src/release.ts";

const DIST = join(import.meta.dirname, "dist");

// Every HTML page of the build folder as its site path ("/index.html", "/sort.html", ...)
function pages(folder: string): Set<string> {
  if (!existsSync(folder)) return new Set();
  return new Set(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
      .map(
        (entry) =>
          `/${relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/")}`,
      ),
  );
}

/** The findings of NEW-02 over `features` against the build's pages: one line per entry or link at fault. */
function dangling(features: Feature[], built: Set<string>): string[] {
  return features.flatMap((feature) =>
    feature.views.length === 0
      ? [`"${feature.name}" has no link`]
      : feature.views
          .filter(({ href }) => {
            // One leading slash: "//host" and "/\host" name another host
            if (!/^\/(?![/\\])/.test(href)) return true;
            const path = new URL(href, "http://site").pathname;
            return !built.has(path === "/" ? "/index.html" : path);
          })
          .map(({ href }) => `"${feature.name}" links ${href}, no page`),
  );
}

const view = (href: string) => ({ label: "View", href, shows: "x" });
const planted = (name: string, hrefs: string[]): Feature => ({
  name,
  sentence: "Planted.",
  views: hrefs.map(view),
});

// @spec("NEW-02")
describe("NEW-02: every entry links to a page of the build", () => {
  const built = pages(DIST);
  it("the build folder holds the site's pages", () => {
    expect(
      built.has("/index.html"),
      "could not check: run pnpm site:build",
    ).toBe(true);
  });
  it("the real list has a link per entry, each naming a page", () => {
    expect(release.features.length).toBeGreaterThan(0);
    expect(dangling(release.features, built)).toEqual([]);
  });
  it.each([
    [planted("No link", []), ['"No link" has no link']],
    [planted("Gone", ["/nope.html"]), ['"Gone" links /nope.html, no page']],
    [
      planted("Away", ["https://example.com/"]),
      ['"Away" links https://example.com/, no page'],
    ],
    [
      planted("Relative", ["sort.html"]),
      ['"Relative" links sort.html, no page'],
    ],
    [
      planted("Other host", ["//example.com/sort.html"]),
      ['"Other host" links //example.com/sort.html, no page'],
    ],
    [
      planted("Backslash host", ["/\\example.com/sort.html"]),
      ['"Backslash host" links /\\example.com/sort.html, no page'],
    ],
    [planted("Root", ["/?tokens=dark"]), []],
  ])("a planted entry %#: its finding", (feature, findings) => {
    expect(dangling([feature], built)).toEqual(findings);
  });
});
