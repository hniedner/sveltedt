// Tests for check-size.ts: the statements are pure functions of what a run measured, so they are driven by synthetic
// `Measured` values whose files have gzip figures the test controls. No build, pack or `check()` runs here: the gate
// step itself is the one end-to-end check.
import assert from "node:assert/strict";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { test } from "node:test";
import { transform } from "lightningcss";
import { CANNOT, FINDING, PASS } from "./pinned.ts";
import {
  BUDGET,
  figureOf,
  jsFigure,
  PATHS,
  PINNED,
  planted,
  report,
  SLACK,
  verdict,
} from "./check-size.ts";
import type {
  Emitted,
  ExportPath,
  Figure,
  Measured,
  Report,
} from "./check-size.ts";
import type { Result } from "./gate-step.ts";

const DIST = "/x/node_modules/@coding_doc/sveltedt/dist";
const SVELTE_ID = "/x/node_modules/svelte/src/internal/client/runtime.js";
const NAMES = ["DataTable", "Pagination"];

// An independent oracle: the figures straight from node:zlib, never from the code under test.
const oracle = (bytes: Uint8Array): Figure => ({
  min: bytes.length,
  gzip: gzipSync(bytes, { level: 9 }).length,
  brotli: brotliCompressSync(bytes).length,
});
const add = (a: Figure, b: Figure): Figure => ({
  min: a.min + b.min,
  gzip: a.gzip + b.gzip,
  brotli: a.brotli + b.brotli,
});
const sub = (a: Figure, b: Figure): Figure => ({
  min: a.min - b.min,
  gzip: a.gzip - b.gzip,
  brotli: a.brotli - b.brotli,
});
const ZERO: Figure = { min: 0, gzip: 0, brotli: 0 };
const jsOracle = (files: readonly Emitted[]): Figure =>
  files
    .filter((f) => f.fileName.endsWith(".js"))
    .reduce((sum, f) => add(sum, oracle(f.bytes)), ZERO);

const noise = (seed: number, length: number): Buffer => {
  const out = Buffer.alloc(length);
  let s = seed * 2654435761 || 1;
  for (let i = 0; i < length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    out[i] = s & 255;
  }
  return out;
};
const exactCache = new Map<number, Buffer>();
/** Incompressible bytes whose gzip (level 9) is exactly `target` bytes. */
function exactGzip(target: number): Buffer {
  const cached = exactCache.get(target);
  if (cached) return cached;
  for (let seed = 1; seed <= 60; seed++) {
    for (let n = Math.max(1, target - 60); n <= target; n++) {
      const bytes = noise(seed, n);
      if (gzipSync(bytes, { level: 9 }).length === target) {
        exactCache.set(target, bytes);
        return bytes;
      }
    }
  }
  throw new Error(`no bytes with gzip ${target}`);
}

/** Lightning CSS's minified `css`, straight from the library: an oracle independent of the code under test. */
const minified = (css: Uint8Array): Buffer =>
  Buffer.from(
    transform({ filename: "styles.css", code: css, minify: true }).code,
  );
const cssCache = new Map<number, Buffer>();
/** A stylesheet whose Lightning CSS-minified file measures exactly `target` bytes gzip (level 9). */
function cssWithMinifiedGzip(target: number): Buffer {
  const cached = cssCache.get(target);
  if (cached) return cached;
  const css = (n: number, k: number): Buffer =>
    Buffer.from(
      `.t{--v:${noise(11, n).toString("base64").replace(/=/g, "")};--w:${"a".repeat(k + 1)}}`,
    );
  const found = (c: Buffer): Buffer | undefined => {
    if (oracle(minified(c)).gzip !== target) return undefined;
    cssCache.set(target, c);
    return c;
  };
  for (let n = Math.max(1, target - 100); n <= target * 2; n++) {
    const hit = found(css(n, 0));
    if (hit) return hit;
    if (oracle(minified(css(n, 0))).gzip < target) continue;
    // One noise byte more can add two bytes of gzip and skip `target`: grow a run of one letter after the noise that
    // was still short of it, which adds at most a byte at a time
    for (let k = 1; k <= 256; k++) {
      const c = css(n - 1, k);
      const late = found(c);
      if (late) return late;
      if (oracle(minified(c)).gzip > target) break;
    }
    break;
  }
  throw new Error(`no stylesheet with minified gzip ${target}`);
}

const ENTRY: Emitted = {
  fileName: "index.js",
  bytes: Buffer.from("export{DataTable,Pagination};"),
  exports: NAMES,
  moduleIds: [`${DIST}/index.js`, SVELTE_ID],
  isEntry: true,
};
const PROBE_ENTRY_GZIP = oracle(ENTRY.bytes).gzip;
/** A probe build whose figure is `gzip` bytes gzip: the entry and one chunk. */
const probeOf = (gzip: number): Emitted[] => [
  ENTRY,
  { fileName: "chunk.js", bytes: exactGzip(gzip - PROBE_ENTRY_GZIP) },
];
const PLANTED = (): Buffer => Buffer.from(planted(40_000));
const plantedGzip = (): number => oracle(PLANTED()).gzip;
// Clamped so the red stays an assertion while `planted` is still the stub; the real one is far above the clamp.
const needed = (): number => Math.max(plantedGzip() - SLACK, 30);

const PATH_DIFF: Record<ExportPath, number> = {
  connection: 5_000,
  local: 6_500,
  query: 7_250,
};
function pathsOf(probe: Emitted[], diff = PATH_DIFF): Measured["paths"] {
  const one = (path: ExportPath) => ({
    with: [
      {
        ...ENTRY,
        exports: [...NAMES, "more"],
        moduleIds: [...(ENTRY.moduleIds ?? []), `${DIST}/${path}/index.js`],
      },
      ...probe.slice(1),
      { fileName: "path.js", bytes: exactGzip(diff[path]) },
    ] as Emitted[],
    alone: [
      {
        fileName: "index.js",
        bytes: exactGzip(diff[path] + 100),
        exports: ["more"],
        moduleIds: [`${DIST}/${path}/index.js`],
        isEntry: true,
      },
    ] as Emitted[],
  });
  return {
    connection: one("connection"),
    local: one("local"),
    query: one("query"),
  };
}

/** A run that read the package and is inside every budget and every canary. */
function good(over: Partial<Measured> = {}): Measured {
  const probe = over.probe ?? probeOf(30_238);
  return {
    versions: {
      vite: PINNED.vite,
      rolldown: PINNED.rolldown,
      lightningcss: PINNED.lightningcss,
      svelte: "5.1.0",
      plugin: "6.0.0",
    },
    dist: DIST,
    entries: {
      ".": "index.js",
      connection: "connection/index.js",
      local: "local/index.js",
      query: "query/index.js",
    },
    probe,
    external: [
      { ...ENTRY, moduleIds: [`${DIST}/index.js`] },
      { fileName: "chunk.js", bytes: exactGzip(20_000) },
    ],
    narrow: [
      { ...ENTRY, moduleIds: [`${DIST}/index.js`, SVELTE_ID] },
      { fileName: "chunk.js", bytes: exactGzip(21_000) },
    ],
    staticCanary: [...probe, { fileName: "planted.js", bytes: PLANTED() }],
    dynamicCanary: [
      ...probe,
      { fileName: "lazy.js", bytes: PLANTED() },
      { fileName: "loader.js", bytes: Buffer.from("import('./lazy.js')") },
    ],
    paths: pathsOf(probe),
    stylesheet: cssWithMinifiedGzip(3_000),
    ...over,
  };
}
const text = (r: Result): string => [r.summary, ...r.details].join("\n");
const withEntry = (files: Emitted[], patch: Partial<Emitted>): Emitted[] =>
  files.map((f) => (f.isEntry ? { ...f, ...patch } : f));

// ---- the figures --------------------------------------------------------------------------------------------------

test("figureOf: min is the byte length, gzip is level 9, brotli is the default quality", () => {
  const bytes = Buffer.from("export const a = 1;\n".repeat(200));
  assert.deepEqual(figureOf(bytes), oracle(bytes));
});

test("jsFigure: sums the figures of the .js files and counts no other file", () => {
  const a = Buffer.from("export const a = 1;\n".repeat(100));
  const b = noise(3, 3_000);
  const other = noise(4, 5_000);
  const files: Emitted[] = [
    { fileName: "a.js", bytes: a },
    { fileName: "style.css", bytes: other },
    { fileName: "b.js", bytes: b },
    { fileName: "a.js.map", bytes: other },
    { fileName: "meta.json", bytes: other },
  ];
  assert.deepEqual(jsFigure(files), add(oracle(a), oracle(b)));
});

test("planted: the same characters on every call, of the requested length, which gzip cannot shrink much", () => {
  for (const length of [100, 9_000, 40_000]) {
    const first = planted(length);
    assert.equal(first, planted(length));
    assert.equal(Buffer.byteLength(first), length, "one byte a character");
  }
  assert.ok(oracle(Buffer.from(planted(40_000))).gzip > 25_000);
});

// ---- the verdict --------------------------------------------------------------------------------------------------

test("SIZE-01: a run inside every budget passes and lists one headroom line per budget first", () => {
  const r = verdict(good());
  assert.equal(r.code, PASS, text(r));
  assert.deepEqual(r.details.slice(0, 5), [
    "probe 30,238 of 37,000 B gzip, 6,762 B left",
    "stylesheet 3,000 of 4,000 B gzip, 1,000 B left",
    "connection 5,000 of 8,000 B gzip, 3,000 B left",
    "local 6,500 of 8,000 B gzip, 1,500 B left",
    "query 7,250 of 8,000 B gzip, 750 B left",
  ]);
});

test("SIZE-01: a probe at exactly 37,000 bytes gzip passes; one byte over is a finding naming the bytes over", () => {
  const ok = verdict(good({ probe: probeOf(BUDGET.probe) }));
  assert.equal(ok.code, PASS, text(ok));
  const r = verdict(good({ probe: probeOf(BUDGET.probe + 1) }));
  assert.equal(r.code, FINDING, text(r));
  assert.equal(r.details[0], "probe 37,001 of 37,000 B gzip, 1 B over");
  assert.match(
    text(r),
    /^SIZE-01 probe measures 37,001 B gzip, over its budget of 37,000 B/m,
  );
});

test("SIZE-01: a file that is not JavaScript is a finding in any build whose figure is reported", () => {
  const css: Emitted = { fileName: "leak.css", bytes: Buffer.from("a{}") };
  const plants: [string, (m: Measured) => void][] = [
    ["probe", (m) => m.probe.push(css)],
    ["external", (m) => m.external.push(css)],
    ...PATHS.flatMap((p): [string, (m: Measured) => void][] => [
      [`${p} with`, (m) => m.paths[p].with.push(css)],
      [`${p} alone`, (m) => m.paths[p].alone.push(css)],
    ]),
  ];
  for (const [build, plant] of plants) {
    const m = good();
    plant(m);
    const r = verdict(m);
    assert.equal(r.code, FINDING, `${build}: ${text(r)}`);
    assert.match(text(r), /leak\.css/, build);
  }
});

test("SIZE-01: entry exports other than exactly DataTable and Pagination are could not check", () => {
  for (const exports of [["DataTable"], [...NAMES, "Extra"], []]) {
    const r = verdict(good({ probe: withEntry(probeOf(30_238), { exports }) }));
    assert.equal(r.code, CANNOT, `${exports.join()}: ${text(r)}`);
    assert.match(text(r), /export/i);
  }
});

test("SIZE-01: a probe holding no module of the package's dist/index.js is could not check", () => {
  const probe = withEntry(probeOf(30_238), { moduleIds: [SVELTE_ID] });
  const r = verdict(good({ probe }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /index\.js/);
});

for (const canary of ["static", "dynamic"] as const)
  test(`SIZE-01: a ${canary} canary that rises by its planted gzip less the slack passes, one byte less is could not check`, () => {
    const rising = (rise: number): Partial<Measured> => ({
      [`${canary}Canary`]: [
        ...good().probe,
        { fileName: "planted.js", bytes: exactGzip(rise) },
      ],
    });
    const ok = verdict(good(rising(needed())));
    assert.equal(ok.code, PASS, text(ok));
    const short = verdict(good(rising(needed() - 1)));
    assert.equal(short.code, CANNOT, text(short));
    assert.match(text(short), new RegExp(canary, "i"));
  });

test("SIZE-01: a dynamic canary with a single JavaScript file is could not check, however much it rose", () => {
  const dynamicCanary: Emitted[] = [
    { ...ENTRY, bytes: noise(9, 40_000) },
    { fileName: "notes.css", bytes: Buffer.from("") },
  ];
  const r = verdict(good({ dynamicCanary }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /dynamic/i);
});

test("SIZE-01: a read proof that fails is could not check even when a figure is over its budget", () => {
  const probe = withEntry(probeOf(BUDGET.probe + 500), { exports: ["X"] });
  const r = verdict(good({ probe }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /export/i);
});

test("SIZE-01: a finding is reported ahead of a failed canary", () => {
  const r = verdict(
    good({
      probe: probeOf(BUDGET.probe + 1),
      staticCanary: [...good().probe],
    }),
  );
  assert.equal(r.code, FINDING, text(r));
});

test("SIZE-01: every finding is listed, not only the first", () => {
  const m = good({ stylesheet: cssWithMinifiedGzip(BUDGET.stylesheet + 1) });
  m.versions = { ...m.versions, vite: "9.9.9" };
  m.probe = [...m.probe, { fileName: "leak.css", bytes: Buffer.from("a{}") }];
  const r = verdict(m);
  assert.equal(r.code, FINDING, text(r));
  for (const marker of [
    "9.9.9",
    "leak.css",
    "SIZE-04 stylesheet measures 4,001",
  ]) {
    assert.ok(text(r).includes(marker), `${marker} listed: ${text(r)}`);
  }
});

// ---- SIZE-02 ------------------------------------------------------------------------------------------------------

test("SIZE-02: vite at another version is a finding naming both versions", () => {
  const m = good();
  m.versions = { ...m.versions, vite: "8.9.0" };
  const r = verdict(m);
  assert.equal(r.code, FINDING, text(r));
  assert.match(text(r), /8\.9\.0/);
  assert.ok(text(r).includes(PINNED.vite));
});

test("SIZE-02: rolldown at another version, vite as recorded, is a finding naming both versions", () => {
  const m = good();
  m.versions = { ...m.versions, rolldown: "1.9.0" };
  const r = verdict(m);
  assert.equal(r.code, FINDING, text(r));
  assert.match(text(r), /1\.9\.0/);
  assert.ok(text(r).includes(PINNED.rolldown));
});

test("SIZE-02: lightningcss at another version, the other two as recorded, is a finding naming both versions", () => {
  const m = good();
  m.versions = { ...m.versions, lightningcss: "1.9.0" };
  const r = verdict(m);
  assert.equal(r.code, FINDING, text(r));
  assert.match(text(r), /^SIZE-02 lightningcss 1\.9\.0 is installed/m);
  assert.ok(text(r).includes(PINNED.lightningcss));
});

// ---- SIZE-03 ------------------------------------------------------------------------------------------------------

test("SIZE-03: a module of the svelte package in the external build is a finding", () => {
  const external = withEntry(good().external, {
    moduleIds: [`${DIST}/index.js`, SVELTE_ID],
  });
  const r = verdict(good({ external }));
  assert.equal(r.code, FINDING, text(r));
  assert.match(text(r), /external/i);
});

test("SIZE-03: a module of another package whose name starts with svelte is not a leak", () => {
  const external = withEntry(good().external, {
    moduleIds: [`${DIST}/index.js`, "/x/node_modules/svelte-select/index.js"],
  });
  const r = verdict(good({ external }));
  assert.equal(r.code, PASS, text(r));
});

test("SIZE-03: an external build with no module of the laid-out package is could not check", () => {
  const external = withEntry(good().external, { moduleIds: [] });
  const r = verdict(good({ external }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /external/i);
});

test("SIZE-03: an external build whose entry does not export exactly DataTable and Pagination is could not check", () => {
  const external = withEntry(good().external, { exports: [] });
  const r = verdict(good({ external }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /^SIZE-03 the svelte-external build's entry exports/m);
});

test("SIZE-03: a canary that finds no svelte module is could not check", () => {
  const narrow = withEntry(good().narrow, { moduleIds: [`${DIST}/index.js`] });
  const r = verdict(good({ narrow }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /narrow/i);
});

// ---- SIZE-04 ------------------------------------------------------------------------------------------------------

test("SIZE-04: a stylesheet whose minified file is exactly 4,000 bytes gzip passes, one byte more is a finding", () => {
  const ok = verdict(
    good({ stylesheet: cssWithMinifiedGzip(BUDGET.stylesheet) }),
  );
  assert.equal(ok.code, PASS, text(ok));
  const over = verdict(
    good({ stylesheet: cssWithMinifiedGzip(BUDGET.stylesheet + 1) }),
  );
  assert.equal(over.code, FINDING, text(over));
  assert.ok(text(over).includes("stylesheet 4,001 of 4,000 B gzip, 1 B over"));
  assert.match(text(over), /^SIZE-04 stylesheet measures 4,001 B gzip/m);
});

test("SIZE-04: the budget is held on the minified file: a shipped file over 4,000 bytes gzip passes when its comment is not counted", () => {
  const comment = Buffer.from(`/*${planted(9_000)}*/`);
  const stylesheet = Buffer.concat([cssWithMinifiedGzip(3_000), comment]);
  assert.ok(
    oracle(stylesheet).gzip > BUDGET.stylesheet,
    "the shipped file is over",
  );
  const r = verdict(good({ stylesheet }));
  assert.equal(r.code, PASS, text(r));
  assert.equal(r.details[1], "stylesheet 3,000 of 4,000 B gzip, 1,000 B left");
});

test("SIZE-04: a stylesheet that already holds the planted rules does not rise by them: could not check", () => {
  // The canary plants 9,000 characters of rules; the same characters already in the file compress away.
  const stylesheet = cssWithMinifiedGzip(3_000);
  const held = Buffer.from(`.t{--v:${planted(4_000)}}`);
  assert.ok(oracle(minified(held)).gzip < BUDGET.stylesheet);
  const r = verdict(good({ stylesheet: held }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /^SIZE-04 .*planted rules/m);
  assert.equal(verdict(good({ stylesheet })).code, PASS);
});

test("SIZE-04: a stylesheet Lightning CSS cannot parse is could not check, and its figure cannot be measured", () => {
  const m = good({ stylesheet: Buffer.from("a { color: red; ; }}") });
  const r = verdict(m);
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /^SIZE-04 .*Lightning CSS/m);
  assert.ok(
    r.details.includes(
      "stylesheet: Lightning CSS cannot measure dist/styles.css",
    ),
    text(r),
  );
  assert.equal(report(m).minified, null);
  assert.equal(report(m).headroom.stylesheet, null);
});

test("SIZE-04: a stylesheet that minifies to nothing (empty, a comment alone) is could not check", () => {
  for (const css of ["", "/* only a comment */"]) {
    const r = verdict(good({ stylesheet: Buffer.from(css) }));
    assert.equal(r.code, CANNOT, `${JSON.stringify(css)}: ${text(r)}`);
    assert.match(text(r), /^SIZE-04 .*minifies to nothing/m);
  }
});

test("SIZE-04: a tarball with no stylesheet is could not check", () => {
  const r = verdict(good({ stylesheet: undefined }));
  assert.equal(r.code, CANNOT, text(r));
  assert.match(text(r), /stylesheet/i);
});

// ---- SIZE-05 ------------------------------------------------------------------------------------------------------

for (const path of PATHS) {
  const probe = (): Emitted[] => good().probe;
  const diffOf = (diff: number): Measured["paths"] =>
    pathsOf(probe(), { ...PATH_DIFF, [path]: diff });

  test(`SIZE-05: ${path} adding exactly 8,000 bytes gzip passes, one byte more is a finding naming it`, () => {
    const ok = verdict(good({ paths: diffOf(BUDGET.path) }));
    assert.equal(ok.code, PASS, text(ok));
    const over = verdict(good({ paths: diffOf(BUDGET.path + 1) }));
    assert.equal(over.code, FINDING, text(over));
    assert.ok(
      text(over).includes(`${path} 8,001 of 8,000 B gzip, 1 B over`),
      text(over),
    );
    assert.ok(
      text(over).includes(`SIZE-05 ${path} measures 8,001 B gzip, over`),
      text(over),
    );
  });

  test(`SIZE-05: ${path} whose entry exports are not a strict superset of DataTable and Pagination is could not check`, () => {
    for (const exports of [NAMES, ["DataTable", "more"], ["more"]]) {
      const paths = good().paths;
      paths[path] = {
        ...paths[path],
        with: withEntry(paths[path].with, { exports }),
      };
      const r = verdict(good({ paths }));
      assert.equal(r.code, CANNOT, `${exports.join()}: ${text(r)}`);
      assert.ok(text(r).includes(`the probe with ${path} exports`), text(r));
    }
  });

  test(`SIZE-05: ${path} whose modules lack its dist/${path}/index.js is could not check`, () => {
    const paths = good().paths;
    paths[path] = {
      ...paths[path],
      with: withEntry(paths[path].with, { moduleIds: [`${DIST}/index.js`] }),
    };
    const r = verdict(good({ paths }));
    assert.equal(r.code, CANNOT, text(r));
    assert.ok(text(r).includes(`the probe with ${path} holds no`), text(r));
  });

  test(`SIZE-05: ${path} whose build alone lacks its dist/${path}/index.js is could not check`, () => {
    const paths = good().paths;
    paths[path] = {
      ...paths[path],
      alone: withEntry(paths[path].alone, { moduleIds: [] }),
    };
    const r = verdict(good({ paths }));
    assert.equal(r.code, CANNOT, text(r));
    assert.ok(text(r).includes(`the build of ${path} alone holds no`), text(r));
  });
}

// ---- the report ---------------------------------------------------------------------------------------------------

test("SIZE-01: the report holds every figure, each path's difference field by field, and the headroom", () => {
  const m = good({ probe: probeOf(37_500) });
  const probe = jsOracle(m.probe);
  const expectedPath = (path: ExportPath) => ({
    difference: sub(jsOracle(m.paths[path].with), probe),
    with: jsOracle(m.paths[path].with),
    alone: jsOracle(m.paths[path].alone),
  });
  const expected: Report = {
    versions: m.versions,
    pinned: PINNED,
    probe,
    external: jsOracle(m.external),
    stylesheet: oracle(m.stylesheet as Uint8Array),
    minified: oracle(minified(m.stylesheet as Uint8Array)),
    paths: {
      connection: expectedPath("connection"),
      local: expectedPath("local"),
      query: expectedPath("query"),
    },
    headroom: {
      probe: -500,
      stylesheet: 1_000,
      connection: 3_000,
      local: 1_500,
      query: 750,
    },
  };
  assert.deepEqual(report(m), expected);
});

test("SIZE-04: with no stylesheet the report holds null for its figure and its headroom, and the rest as before", () => {
  const r = report(good({ stylesheet: undefined }));
  assert.equal(r.stylesheet, null);
  assert.equal(r.minified, null);
  assert.equal(r.headroom.stylesheet, null);
  assert.equal(r.headroom.probe, 6_762);
  assert.equal(r.probe.gzip, 30_238);
});

test("SIZE-04: a planted comment raises the shipped figure and leaves the minified figure as it was", () => {
  const base = cssWithMinifiedGzip(3_000);
  const comment = Buffer.from(`/*${planted(9_000)}*/`);
  const before = report(good({ stylesheet: base }));
  const after = report(good({ stylesheet: Buffer.concat([base, comment]) }));
  assert.deepEqual(after.minified, before.minified);
  assert.deepEqual(before.minified, oracle(minified(base)));
  assert.ok(
    (after.stylesheet?.gzip ?? 0) > (before.stylesheet?.gzip ?? 0) + 5_000,
  );
  assert.equal(after.headroom.stylesheet, 1_000);
});
