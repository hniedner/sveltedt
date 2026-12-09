// The browser figure of the diff-coverage step (G4): Chromium's V8 coverage of the site's pages, collected by the
// browser specs' fixture (site/browser/fixture.ts) and mapped through the source maps of an unminified copy of the
// site's build onto src/, as @vitest/coverage-v8 maps a module's: vite's parser, then ast-v8-to-istanbul.
import convert from "ast-v8-to-istanbul";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseAstAsync } from "vite";
import { isCovered } from "./gate-step.ts";

/** The address the site's server answers on: only scripts it served are mapped. */
export const SITE_ORIGIN = "http://127.0.0.1:4173";

/** One script's V8 coverage, as Playwright's page.coverage.stopJSCoverage() returns it (url and functions kept). */
export interface ScriptCoverage {
  url: string;
  functions: {
    functionName: string;
    isBlockCoverage: boolean;
    ranges: { startOffset: number; endOffset: number; count: number }[];
  }[];
}

/** Per source file under src/ (its path relative to the root), the hit count of each line with data. */
export type Figure = Map<string, Map<number, number>>;

/** Every entry of the JSON files in `dir`, each file an array of ScriptCoverage. */
export const readEntries = (dir: string): ScriptCoverage[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .flatMap(
      (f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as ScriptCoverage[],
    );

/**
 * The figure of `entries`: each entry served by SITE_ORIGIN is read from `dist` (its path under the origin) with its
 * `.map`, converted by ast-v8-to-istanbul, and mapped onto the source files under `root` that the coverage counts
 * (isCovered). A line's hits are the largest of the statements that start on it (istanbul's line rule, which Vitest's
 * lcov report follows), over all entries. A script with no `.map` (a file of site/public) maps to no source.
 */
export async function browserFigure(
  root: string,
  dist: string,
  entries: ScriptCoverage[],
): Promise<Figure> {
  const figure: Figure = new Map();
  type Script = Parameters<typeof convert>[0];
  const scripts = new Map<string, Pick<Script, "code" | "sourceMap" | "ast">>();
  for (const entry of entries) {
    if (!entry.url.startsWith(`${SITE_ORIGIN}/`)) continue;
    const file = join(dist, new URL(entry.url).pathname);
    if (!existsSync(`${file}.map`)) continue;
    let script = scripts.get(file);
    if (!script) {
      const code = readFileSync(file, "utf8");
      script = {
        code,
        sourceMap: JSON.parse(
          readFileSync(`${file}.map`, "utf8"),
        ) as Script["sourceMap"],
        ast: await parseAstAsync(code),
      };
      scripts.set(file, script);
    }
    const data = await convert({
      ...script,
      coverage: { url: pathToFileURL(file).href, functions: entry.functions },
    });
    for (const [source, coverage] of Object.entries(data)) {
      const path = relative(root, source);
      if (!isCovered(path)) continue;
      const lines = figure.get(path) ?? new Map<number, number>();
      figure.set(path, lines);
      for (const [id, { start }] of Object.entries(coverage.statementMap))
        lines.set(
          start.line,
          Math.max(lines.get(start.line) ?? 0, coverage.s[id]),
        );
    }
  }
  return figure;
}

/**
 * The scripts of a build folder that are not minified, and any `.map` file in it. A script over 2 KB whose lines
 * average under 120 characters is read as not minified: Vite's unminified output averages 17 to 40, a minified one
 * is a line or two, or some hundred lines when it keeps multi-line template strings (the gallery's: 267 lines over
 * 137 KB, MEASURED 2026-12-09).
 */
export function notMinified(dist: string): string[] {
  const found: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".map")) found.push(relative(dist, path));
      else if (entry.name.endsWith(".js")) {
        const size = statSync(path).size;
        const lines = readFileSync(path, "utf8").split("\n").length;
        if (size > 2048 && size / lines < 120) found.push(relative(dist, path));
      }
    }
  };
  walk(dist);
  return found.sort();
}
