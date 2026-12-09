// Tests for browser-coverage.ts (GATE-01/02, G4): the figure of Chromium's V8 coverage mapped onto src/. The planted
// canary holds a real unminified build, its source map and real V8 coverage of running `canary(true)` and `seen()`.
import assert from "node:assert/strict";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  browserFigure,
  coverageSpecs,
  figureFrom,
  notMinified,
  readEntries,
  SITE_ORIGIN,
} from "./browser-coverage.ts";
import { CANNOT } from "./pinned.ts";
import type { ScriptCoverage } from "./browser-coverage.ts";
import { here, put, tempDir } from "./check-repo.fixture.ts";

const CANARY = join(here, "canaries", "diff-coverage");
const FILE = "src/lib/canary.ts";
const entriesOf = (root: string): ScriptCoverage[] =>
  JSON.parse(readFileSync(join(root, "v8.json"), "utf8")) as ScriptCoverage[];
/** A private copy of the canary root, which a row then bends. */
function copy(): string {
  const root = tempDir();
  cpSync(CANARY, root, { recursive: true });
  return root;
}
const figureOf = (root: string, entries = entriesOf(root)) =>
  browserFigure(root, join(root, "site", "dist"), entries);

// @spec("GATE-01")
test("browser figure: the planted V8 coverage gives the unreached line 0 and the reached lines hits", async () => {
  const lines = (await figureOf(CANARY)).get(FILE);
  assert.ok(lines, "no figure for src/lib/canary.ts");
  assert.equal(lines.get(5), 0);
  assert.ok((lines.get(4) ?? 0) > 0, "line 4 ran");
  assert.ok((lines.get(9) ?? 0) > 0, "line 9 ran");
});
test("browser figure: a script the site's origin did not serve is ignored", async () => {
  const root = copy();
  const entries = entriesOf(root).map((e) => ({
    ...e,
    url: e.url.replace(SITE_ORIGIN, "http://127.0.0.1:9999"),
  }));
  assert.equal((await figureOf(root, entries)).size, 0);
});
test("browser figure: a script with no source map beside it is ignored", async () => {
  const root = copy();
  rmSync(join(root, "site/dist/assets/canary.js.map"));
  assert.equal((await figureOf(root)).size, 0);
});
test("browser figure: a source outside src/ is ignored", async () => {
  const root = copy();
  const mapFile = join(root, "site/dist/assets/canary.js.map");
  const map = JSON.parse(readFileSync(mapFile, "utf8")) as {
    sources: string[];
  };
  map.sources = ["../../../site/canary.ts"];
  writeFileSync(mapFile, JSON.stringify(map));
  put(root, "site/canary.ts", readFileSync(join(root, FILE), "utf8"));
  assert.equal((await figureOf(root)).size, 0);
});
test("browser figure: a line two entries of the same script saw takes the larger count", async () => {
  const [entry] = entriesOf(CANARY);
  const unseen: ScriptCoverage = structuredClone(entry);
  for (const fn of unseen.functions)
    if (fn.functionName === "seen") for (const r of fn.ranges) r.count = 0;
  assert.notDeepEqual(unseen, entry, "the planted entry has no seen() to zero");
  const first = (await figureOf(CANARY, [unseen])).get(FILE);
  assert.equal(
    first?.get(9),
    0,
    "the zeroed entry alone must leave line 9 at 0",
  );
  const both = (await figureOf(CANARY, [unseen, entry])).get(FILE);
  assert.ok((both?.get(9) ?? 0) > 0);
  const reversed = (await figureOf(CANARY, [entry, unseen])).get(FILE);
  assert.ok((reversed?.get(9) ?? 0) > 0);
});
test("browser figure: the entries of a dump folder are every JSON file's array, and none for an empty folder", () => {
  assert.deepEqual(readEntries(tempDir()), []);
  const dir = tempDir();
  const [entry] = entriesOf(CANARY);
  put(dir, "a.json", JSON.stringify([entry]));
  put(dir, "b.json", JSON.stringify([entry, entry]));
  assert.equal(readEntries(dir).length, 3);
});
const BIG = (lines: number): string =>
  Array.from({ length: lines }, (_, i) => `const v${i} = ${i};`)
    .join(lines === 1 ? "" : "\n")
    .padEnd(3000, " ");
test("browser figure: a minified build passes the unminified check, a readable script or a map is named", () => {
  const dist = tempDir();
  put(dist, "assets/min.js", BIG(1));
  assert.deepEqual(notMinified(dist), []);
  put(dist, "assets/readable.js", BIG(50));
  const named = (): string => notMinified(dist).join("\n");
  assert.match(named(), /readable\.js/);
  assert.doesNotMatch(named(), /min\.js/);
  put(dist, "assets/min.js.map", "{}");
  assert.match(named(), /min\.js\.map/);
});
test("browser figure: a minified script whose template strings keep their line breaks passes the unminified check", () => {
  // The gallery's minified bundle keeps multi-line template literals: 267 lines over 137 KB (MEASURED 2026-12-09)
  const dist = tempDir();
  put(dist, "assets/min.js", `${"x".repeat(500)}\n`.repeat(20));
  assert.deepEqual(notMinified(dist), []);
});

// The step's reading of its own run (figureFrom): the dump folder the fixture wrote, the copy's build, the figure
/** A dump folder holding `entries` as one test's file, inside `root`. */
const dumped = (root: string, entries: unknown = entriesOf(root)): string => {
  put(root, "v8/test-1.json", JSON.stringify(entries));
  return join(root, "v8");
};
const readOf = (root: string, v8: string) =>
  figureFrom(root, join(root, "site", "dist"), v8);
const cannot = (r: unknown, why: RegExp): void => {
  assert.ok(!(r instanceof Map), "a figure, not a result");
  const { code, summary, details } = r as {
    code: number;
    summary: string;
    details: string[];
  };
  assert.equal(code, CANNOT, summary);
  assert.match(`${summary}\n${details.join("\n")}`, why);
};
// @spec("GATE-01")
test("browser run: the planted run's dump folder gives the figure", async () => {
  const root = copy();
  const r = await readOf(root, dumped(root));
  assert.ok(r instanceof Map, JSON.stringify(r));
  assert.equal(r.get(FILE)?.get(5), 0);
});
// @spec("GATE-01")
test("browser run: a run whose fixture wrote nothing, or an empty file list, cannot be checked", async () => {
  const root = copy();
  cannot(await readOf(root, join(root, "v8")), /wrote no V8 coverage/);
  cannot(await readOf(root, dumped(root, [])), /wrote no V8 coverage/);
});
// @spec("GATE-01")
test("browser run: a bundle of the copy served without its source map cannot be checked and is named", async () => {
  const root = copy();
  rmSync(join(root, "site/dist/assets/canary.js.map"));
  cannot(await readOf(root, dumped(root)), /assets\/canary\.js/);
});
test("browser run: a script outside the build's assets (a copy of site/public) needs no source map", async () => {
  const root = copy();
  const listener = { url: `${SITE_ORIGIN}/csp-listener.js`, functions: [] };
  put(root, "site/dist/csp-listener.js", "void 0;\n");
  const r = await readOf(root, dumped(root, [...entriesOf(root), listener]));
  assert.ok(r instanceof Map, JSON.stringify(r));
});
// @spec("GATE-01")
test("browser run: a dump file that is not JSON cannot be checked, naming the file", async () => {
  const root = copy();
  const v8 = dumped(root);
  put(root, "v8/test-2.json", '[{"url": ');
  cannot(await readOf(root, v8), /test-2\.json/);
});
// @spec("GATE-01")
test("browser run: a figure that maps no file under src/ cannot be checked", async () => {
  const root = copy();
  const mapFile = join(root, "site/dist/assets/canary.js.map");
  const map = JSON.parse(readFileSync(mapFile, "utf8")) as {
    sources: string[];
  };
  map.sources = ["../../../site/canary.ts"];
  writeFileSync(mapFile, JSON.stringify(map));
  cannot(await readOf(root, dumped(root)), /lists no file under src\//);
});
test("browser run: the specs it runs are the browser specs but budget/'s and the consumer's", () => {
  assert.deepEqual(
    coverageSpecs(
      new Set([
        "site/browser/a.spec.ts",
        "site/browser/consumer.spec.ts",
        "site/browser/budget/time.spec.ts",
        "site/browser/fixture.ts",
        "site/a.spec.ts",
        "site/browser/b.spec.ts",
      ]),
    ),
    ["site/browser/a.spec.ts", "site/browser/b.spec.ts"],
  );
});
