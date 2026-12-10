// The browser figure of the diff-coverage step (G4): Chromium's V8 coverage of the site's pages, collected by the
// browser specs' fixture (site/browser/fixture.ts) and mapped through the source maps of an unminified copy of the
// site's build onto src/, as @vitest/coverage-v8 maps a module's: vite's parser, then ast-v8-to-istanbul. The
// consumer's development server, started on src/lib in source mode (consumer-serve.ts), adds the scripts it compiled
// from src/, each mapped through its own inline source map.
import convert from "ast-v8-to-istanbul";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseAstAsync } from "vite";
import {
  BROWSER_DIR,
  isBrowserSpec,
  isCovered,
  result,
  type Result,
} from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";

/** The address the site's server answers on: only scripts it served are mapped. */
export const SITE_ORIGIN = "http://127.0.0.1:4173";
/**
 * The consumer's development server. Of its scripts, those it compiled from the root's src/ are kept, the root written
 * ROOT in their address (/@fs/ROOT/src/...), so a dump reads the same in any checkout.
 */
export const DEV_ORIGIN = "http://127.0.0.1:4175";
export const DEV_SOURCE = `${DEV_ORIGIN}/@fs/ROOT/src/`;

/**
 * One script's V8 coverage, as Playwright's page.coverage.stopJSCoverage() returns it (url and functions kept; the
 * source too for a development server's script, whose code and inline map are on no disk once the run ends).
 */
export interface ScriptCoverage {
  url: string;
  source?: string;
  functions: {
    functionName: string;
    isBlockCoverage: boolean;
    ranges: { startOffset: number; endOffset: number; count: number }[];
  }[];
}

/** Per source file under src/ (its path relative to the root), the hit count of each line with data. */
export type Figure = Map<string, Map<number, number>>;

// A development server's inline source map, the last line of the script it sent
const INLINE_MAP =
  /\n\/\/# sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)\s*$/;
const inlineMap = (source = ""): string | undefined =>
  INLINE_MAP.exec(source)?.[1];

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
 * (isCovered). An entry under DEV_SOURCE is read from its own source and inline map, as the root's file it names. A
 * line's hits are the largest of the statements that start on it (istanbul's line rule, which Vitest's lcov report
 * follows), over all entries. A script with no map (a file of site/public) maps to no source.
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
    let file: string, code: string, map: string;
    if (entry.url.startsWith(DEV_SOURCE)) {
      const inline = inlineMap(entry.source);
      if (!entry.source || !inline) continue;
      // An HMR update adds a query (?t=...): the file is the path before it
      const [path] = entry.url.slice(DEV_SOURCE.length).split("?");
      file = join(root, "src", path);
      code = entry.source;
      map = Buffer.from(inline, "base64").toString("utf8");
    } else if (entry.url.startsWith(`${SITE_ORIGIN}/`)) {
      file = join(dist, new URL(entry.url).pathname);
      if (!existsSync(`${file}.map`)) continue;
      code = readFileSync(file, "utf8");
      map = readFileSync(`${file}.map`, "utf8");
    } else continue;
    // One parse per script: a development server's module is keyed by its address, as its text can differ by run
    const key = `${file}\0${entry.url}`;
    let script = scripts.get(key);
    if (!script) {
      script = {
        code,
        sourceMap: JSON.parse(map) as Script["sourceMap"],
        ast: await parseAstAsync(code),
      };
      scripts.set(key, script);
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
 * The scripts of a build folder that are not minified, and any `.map` file in it. A script whose code outside its
 * template strings is over 2 KB and whose lines there average under 120 characters is read as not minified: Vite's
 * unminified output averages 17 to 40, a minified one is a line or two. The template strings are left out, since a
 * minified script keeps their line breaks: the gallery's bundle has 267 lines over 137 KB, and the plain CSS page's
 * script, one template string of its stylesheet's text, 125 lines over 4 KB (MEASURED 2026-12-09).
 */
export function notMinified(dist: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dist, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (entry.name.endsWith(".map")) found.push(relative(dist, path));
    else if (entry.name.endsWith(".js")) {
      const code = readFileSync(path, "utf8").replace(
        /`(?:\\[\s\S]|[^`\\])*`/g,
        "``",
      );
      const size = Buffer.byteLength(code);
      const lines = code.split("\n").length;
      if (size > 2048 && size / lines < 120) found.push(relative(dist, path));
    }
  }
  return found.sort();
}

/** The consumer apps' spec: its development server's scripts join the figure. */
export const CONSUMER_SPEC = `${BROWSER_DIR}consumer.spec.ts`;

/**
 * A failed run in which a consumer test failed, saying that test ran on src/lib (source mode): the browser step proves
 * the packed package on the same server, so a failure only here points at source mode. A report names a spec's file
 * under the config's testDir.
 */
export const sourceModeNote = (run: Result): Result =>
  run.details.some((d) =>
    d.startsWith(`${CONSUMER_SPEC.slice(BROWSER_DIR.length)} > `),
  )
    ? result(
        run.code,
        `${run.summary} (${CONSUMER_SPEC} ran its development server on src/lib, in source mode)`,
        run.details,
      )
    : run;

/**
 * The environment of diff-coverage's run of `specs`: the copy's build `dist`, the dump folder `v8`, and with the
 * consumer's spec the development server in source mode, else no consumer servers at all (SDT_SITE_ONLY).
 */
export const coverageEnv = (
  specs: string[],
  dist: string,
  v8: string,
): Record<string, string> => ({
  SDT_SITE_DIR: dist,
  SDT_V8_DIR: v8,
  ...(specs.includes(CONSUMER_SPEC)
    ? { SDT_CONSUMER_SOURCE: "1" }
    : { SDT_SITE_ONLY: "1" }),
});

/** The specs diff-coverage's run takes: the browser specs but budget/'s. */
export const coverageSpecs = (list: Set<string>): string[] =>
  [...list]
    .filter((f) => isBrowserSpec(f) && !f.startsWith(`${BROWSER_DIR}budget/`))
    .sort();

// A script Vite bundled (under an `assets` folder): the copy's build writes its source map beside it
const BUNDLE = /(^|\/)assets\/[^/]+\.js$/;

/**
 * The figure of diff-coverage's run: the fixture's dump folder `v8` read against the copy's build `dist`. Could not
 * check when the run wrote no coverage, a dump file cannot be read, a bundle the pages loaded has no source map, a
 * development server's script has no inline map, a run that took the consumer's spec (`consumer`) holds no script its
 * development server compiled from src/ (source mode did not take), or the figure maps no file under src/.
 */
export async function figureFrom(
  root: string,
  dist: string,
  v8: string,
  consumer = false,
): Promise<Result | Figure> {
  const files = existsSync(v8)
    ? readdirSync(v8).filter((f) => f.endsWith(".json"))
    : [];
  const entries: ScriptCoverage[] = [];
  for (const f of files)
    try {
      entries.push(
        ...(JSON.parse(readFileSync(join(v8, f), "utf8")) as ScriptCoverage[]),
      );
    } catch (e) {
      return result(CANNOT, `cannot read the V8 coverage file ${f}`, [
        String(e),
      ]);
    }
  if (!entries.length)
    return result(
      CANNOT,
      "the chromium run wrote no V8 coverage (does every spec import test from ./fixture.ts?)",
    );
  const unmapped = [
    ...new Set(
      entries
        .filter((e) => e.url.startsWith(`${SITE_ORIGIN}/`))
        .map((e) => new URL(e.url).pathname.slice(1))
        .filter((p) => BUNDLE.test(p) && !existsSync(join(dist, `${p}.map`))),
    ),
  ];
  if (unmapped.length)
    return result(
      CANNOT,
      `${unmapped.length} bundle(s) the pages loaded have no source map`,
      unmapped,
    );
  const dev = entries.filter((e) => e.url.startsWith(DEV_SOURCE));
  const bare = [
    ...new Set(dev.filter((e) => !inlineMap(e.source)).map((e) => e.url)),
  ];
  if (bare.length)
    return result(
      CANNOT,
      `${bare.length} script(s) of the development server have no inline source map`,
      bare,
    );
  if (consumer && !dev.length)
    return result(
      CANNOT,
      "the run took the consumer's specs, but its development server sent no script compiled from src/ " +
        "(was it started in source mode?)",
    );
  let figure: Figure;
  try {
    figure = await browserFigure(root, dist, entries);
  } catch (e) {
    return result(CANNOT, "the browser figure could not be mapped", [
      String(e),
    ]);
  }
  return figure.size
    ? figure
    : result(CANNOT, "the browser figure lists no file under src/");
}
