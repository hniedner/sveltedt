// check-size: the size budgets of spec/package.md section 5 (SIZE-01 to SIZE-05) over the packed package, built with
// the repository's Vite in production mode as a consumer's install (decision record 014).
//   node scripts/check-size.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
// Every run empties reports/size/; a run that builds the probes writes size.json there and prints each budget's figure
// and headroom, whether it passes or not.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { transform } from "lightningcss";
import { build, rolldownVersion, version as viteVersion } from "vite";
import type { Rolldown } from "vite";
import { packed } from "./check-package.ts";
import { freshReports, result, scriptMain } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

/** SIZE-02: the exact versions the budgets were measured with. A pull request that moves any of them re-bases here. */
export const PINNED = {
  vite: "8.4.1",
  rolldown: "1.3.4",
  lightningcss: "1.33.0",
} as const;
/** SIZE-01, SIZE-04, SIZE-05: the budgets in bytes, gzip level 9, the stylesheet's minified (KB = 1,000 B, PRD-P3). */
export const BUDGET = {
  probe: 37_000,
  stylesheet: 4_000,
  path: 8_000,
} as const;
/** SIZE-05: the further export paths, each budgeted as the difference it adds to the probe. */
export const PATHS = ["connection", "local", "query"] as const;
export type ExportPath = (typeof PATHS)[number];
/** A canary must raise its figure by at least its planted bytes' own gzip less this many bytes. */
export const SLACK = 1_000;
/** The probe's re-exports, which its entry chunk must export exactly (SIZE-01). */
export const PROBE_NAMES = ["DataTable", "Pagination"] as const;
/** The planted module's and the planted rules' lengths in characters (SIZE-01, SIZE-04). */
const PLANTED_JS = 40_000;
const PLANTED_CSS = 9_000;

/** One file a build emitted; a chunk also carries its exports, the ids of its modules, and whether it is the entry. */
export interface Emitted {
  fileName: string;
  bytes: Uint8Array;
  exports?: string[];
  moduleIds?: string[];
  isEntry?: boolean;
}
/** A figure in bytes: as emitted (minified), gzip at level 9, brotli. */
export interface Figure {
  min: number;
  gzip: number;
  brotli: number;
}
/** The installed versions the report records; `vite`, `rolldown` and `lightningcss` are judged against PINNED. */
export interface Versions {
  vite: string;
  rolldown: string;
  lightningcss: string;
  svelte: string;
  plugin: string;
}
/**
 * What one run measured. `dist` is the absolute path of the laid-out package's `dist` folder, and `entries` the file
 * under it that the packed manifest's export of `.` and of each further path names: the read proofs look for them
 * among module ids. `stylesheet` is the packed `dist/styles.css`, undefined when the tarball holds none.
 */
export interface Measured {
  versions: Versions;
  dist: string;
  entries: Record<"." | ExportPath, string>;
  probe: Emitted[];
  /** SIZE-03: the probe with `/^svelte($|\/)/` external. */
  external: Emitted[];
  /** SIZE-03's canary: only `svelte` and `svelte/internal/client` external. */
  narrow: Emitted[];
  /** SIZE-01's canaries: the probe also re-exporting the planted module, and exporting an `import()` of it. */
  staticCanary: Emitted[];
  dynamicCanary: Emitted[];
  /** SIZE-05: per path, the probe with that path's exports also re-exported, and the path's exports alone. */
  paths: Record<ExportPath, { with: Emitted[]; alone: Emitted[] }>;
  stylesheet: Uint8Array | undefined;
}
/** What reports/size/size.json holds. */
export interface Report {
  versions: Versions;
  pinned: typeof PINNED;
  probe: Figure;
  external: Figure;
  /** The packed stylesheet as it ships. */
  stylesheet: Figure | null;
  /** SIZE-04: the packed stylesheet minified by Lightning CSS; null with no stylesheet or one it cannot measure. */
  minified: Figure | null;
  paths: Record<
    ExportPath,
    { difference: Figure; with: Figure; alone: Figure }
  >;
  /** Budget minus figure, gzip, for each budget: negative when over. */
  headroom: Record<"probe" | "stylesheet" | ExportPath, number | null>;
}

/** `length` characters from a seeded generator, the same on every run, which gzip cannot shrink much. */
export function planted(length: number): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let state = 605;
  const out: string[] = [];
  for (let i = 0; i < length; i++) {
    // mulberry32
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    out.push(alphabet[((t ^ (t >>> 14)) >>> 0) % 64]);
  }
  return out.join("");
}

/** The figure of `bytes`. */
export function figureOf(bytes: Uint8Array): Figure {
  return {
    min: bytes.length,
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes).length,
  };
}

/**
 * SIZE-04: `css` minified by Lightning CSS, or why it gives no measure: its parse error, or nothing left (an empty
 * file, comments alone, or a lone cut-off rule, which Lightning CSS closes or drops without an error).
 */
export function minifyCss(css: Uint8Array): Uint8Array | string {
  let min: Uint8Array;
  try {
    min = transform({ filename: "styles.css", code: css, minify: true }).code;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return min.length ? min : "it minifies to nothing";
}
const minifiedFigure = (css: Uint8Array): Figure | null => {
  const min = minifyCss(css);
  return typeof min === "string" ? null : figureOf(min);
};

/** `a` plus `sign` times `b`, field by field. */
const sum = (a: Figure, b: Figure, sign = 1): Figure => ({
  min: a.min + sign * b.min,
  gzip: a.gzip + sign * b.gzip,
  brotli: a.brotli + sign * b.brotli,
});
const isJs = (f: Emitted): boolean => f.fileName.endsWith(".js");

/** The sum of the figures of the `.js` files among `files`; other files are not counted. */
export function jsFigure(files: readonly Emitted[]): Figure {
  const zero = { min: 0, gzip: 0, brotli: 0 };
  return files.filter(isJs).reduce((s, f) => sum(s, figureOf(f.bytes)), zero);
}

/** The report of `m`: every figure, each path's difference (with minus probe, field by field), the headroom. */
export function report(m: Measured): Report {
  const probe = jsFigure(m.probe);
  const stylesheet = m.stylesheet ? figureOf(m.stylesheet) : null;
  const minified = m.stylesheet ? minifiedFigure(m.stylesheet) : null;
  const paths = Object.fromEntries(
    PATHS.map((p) => {
      const withPath = jsFigure(m.paths[p].with);
      return [
        p,
        {
          difference: sum(withPath, probe, -1),
          with: withPath,
          alone: jsFigure(m.paths[p].alone),
        },
      ];
    }),
  ) as Report["paths"];
  return {
    versions: m.versions,
    pinned: PINNED,
    probe,
    external: jsFigure(m.external),
    stylesheet,
    minified,
    paths,
    headroom: {
      probe: BUDGET.probe - probe.gzip,
      stylesheet: minified ? BUDGET.stylesheet - minified.gzip : null,
      ...(Object.fromEntries(
        PATHS.map((p) => [p, BUDGET.path - paths[p].difference.gzip]),
      ) as Record<ExportPath, number>),
    },
  };
}

const bytes = (n: number): string => n.toLocaleString("en-US");
/** Each budget with its statement, its figure (gzip; null when not measured) and what its breach names. */
const budgets = (
  r: Report,
): [string, string, number | null, number, string][] => [
  ["SIZE-01", "probe", r.probe.gzip, BUDGET.probe, "PRD-P3"],
  [
    "SIZE-04",
    "stylesheet",
    r.minified?.gzip ?? null,
    BUDGET.stylesheet,
    "PRD-P3",
  ],
  ...PATHS.map((p): [string, string, number, number, string] => [
    "SIZE-05",
    p,
    r.paths[p].difference.gzip,
    BUDGET.path,
    "PRD-P5",
  ]),
];
/** One line per budget: `probe 30,238 of 37,000 B gzip, 6,762 B left` (or `... B over`). */
const headroomLines = (r: Report): string[] =>
  budgets(r).map(([, name, figure, budget]) => {
    if (figure === null)
      return r.stylesheet
        ? `${name}: Lightning CSS cannot measure dist/styles.css`
        : `${name}: the tarball holds no dist/styles.css`;
    const left = budget - figure;
    return `${name} ${bytes(figure)} of ${bytes(budget)} B gzip, ${bytes(Math.abs(left))} B ${left < 0 ? "over" : "left"}`;
  });

const idsOf = (files: readonly Emitted[]): string[] =>
  files.flatMap((f) => f.moduleIds ?? []);
const svelteIds = (files: readonly Emitted[]): string[] =>
  idsOf(files).filter((id) => id.includes("/node_modules/svelte/"));

/** Why the builds of `m` do not show that they read the laid-out package (SIZE-01, SIZE-03, SIZE-04, SIZE-05). */
function unread(m: Measured): string[] {
  const reads = (files: readonly Emitted[], file: string): boolean =>
    idsOf(files).includes(`${m.dist}/${file}`);
  const found: string[] = [];
  // What is wrong with the entry's exports: they must be the probe's names, exactly or (`more`) with a path's too
  const wrong = (
    files: readonly Emitted[],
    more: boolean,
  ): string | undefined => {
    const names = files.find((f) => f.isEntry)?.exports ?? [];
    const held = PROBE_NAMES.every((n) => names.includes(n));
    return held && names.length > PROBE_NAMES.length === more
      ? undefined
      : `exports [${names.join(", ")}], not ${PROBE_NAMES.join(" and ")}${more ? " and more" : " exactly"}`;
  };
  const probeWrong = wrong(m.probe, false);
  if (probeWrong) found.push(`SIZE-01 the probe's entry ${probeWrong}`);
  if (!reads(m.probe, m.entries["."]))
    found.push(
      `SIZE-01 the probe's build holds no module of the package's dist/${m.entries["."]}`,
    );
  const externalWrong = wrong(m.external, false);
  if (externalWrong)
    found.push(`SIZE-03 the svelte-external build's entry ${externalWrong}`);
  if (!idsOf(m.external).some((id) => id.startsWith(`${m.dist}/`)))
    found.push(
      "SIZE-03 the svelte-external build holds no module of the laid-out package",
    );
  for (const p of PATHS) {
    const pathWrong = wrong(m.paths[p].with, true);
    if (pathWrong) found.push(`SIZE-05 the probe with ${p} ${pathWrong}`);
    if (!reads(m.paths[p].with, m.entries[p]))
      found.push(
        `SIZE-05 the probe with ${p} holds no module of the package's dist/${m.entries[p]}`,
      );
    if (!reads(m.paths[p].alone, m.entries[p]))
      found.push(
        `SIZE-05 the build of ${p} alone holds no module of the package's dist/${m.entries[p]}`,
      );
  }
  if (!m.stylesheet)
    found.push("SIZE-04 the tarball holds no stylesheet at dist/styles.css");
  return found;
}

/** What `m` breaks: a version other than PINNED, a figure over its budget, a svelte module left, a file not JS. */
function findings(m: Measured, r: Report): string[] {
  const found: string[] = [];
  for (const name of ["vite", "rolldown", "lightningcss"] as const)
    if (m.versions[name] !== PINNED[name])
      found.push(
        `SIZE-02 ${name} ${m.versions[name]} is installed; the budgets were measured with ${PINNED[name]}: re-base in this pull request (the new version in scripts/check-size.ts, the old and new figures in its text)`,
      );
  for (const [id, name, figure, budget, prd] of budgets(r))
    if (figure !== null && figure > budget)
      found.push(
        `${id} ${name} measures ${bytes(figure)} B gzip, over its budget of ${bytes(budget)} B: this stops the work and goes to the owner (${prd})`,
      );
  const leaked = svelteIds(m.external);
  if (leaked.length)
    found.push(
      `SIZE-03 the svelte-external build holds ${leaked.length} module(s) of svelte, e.g. ${leaked[0]}`,
    );
  const builds: [string, Emitted[]][] = [
    ["the probe", m.probe],
    ["the svelte-external build", m.external],
    ...PATHS.flatMap((p): [string, Emitted[]][] => [
      [`the probe with ${p}`, m.paths[p].with],
      [`the build of ${p} alone`, m.paths[p].alone],
    ]),
  ];
  for (const [name, files] of builds)
    for (const f of files.filter((f) => !isJs(f)))
      found.push(
        `SIZE-01 ${name} emits ${f.fileName}, which is not JavaScript and which no figure counts`,
      );
  return found;
}

/** The canaries that did not give their stated result (SIZE-01, SIZE-03, SIZE-04). */
function missedCanaries(m: Measured, r: Report): string[] {
  const missed: string[] = [];
  const needed = figureOf(Buffer.from(planted(PLANTED_JS))).gzip - SLACK;
  const rise = (files: readonly Emitted[]): number =>
    jsFigure(files).gzip - r.probe.gzip;
  if (rise(m.staticCanary) < needed)
    missed.push(
      `SIZE-01 the static canary rose by ${bytes(rise(m.staticCanary))} B gzip, less than its planted ${bytes(needed + SLACK)} B less ${bytes(SLACK)}`,
    );
  if (m.dynamicCanary.filter(isJs).length < 2)
    missed.push(
      "SIZE-01 the dynamic canary emitted a single JavaScript file: no lazy chunk was counted",
    );
  else if (rise(m.dynamicCanary) < needed)
    missed.push(
      `SIZE-01 the dynamic canary rose by ${bytes(rise(m.dynamicCanary))} B gzip, less than its planted ${bytes(needed + SLACK)} B less ${bytes(SLACK)}`,
    );
  if (!svelteIds(m.narrow).length)
    missed.push(
      "SIZE-03 the canary with the narrow external list found no module of svelte",
    );
  if (m.stylesheet && r.minified) {
    const rules = Buffer.from(
      `.sdt-planted{--planted:${planted(PLANTED_CSS)}}`,
    );
    const own = minifiedFigure(rules);
    const after = minifiedFigure(Buffer.concat([m.stylesheet, rules]));
    const grew = after && after.gzip - r.minified.gzip;
    if (!own || grew === null || grew < own.gzip - SLACK)
      missed.push(
        `SIZE-04 the stylesheet with its planted rules rose by ${grew === null ? "nothing Lightning CSS could parse" : `${bytes(grew)} B gzip`}, less than their own ${bytes(own?.gzip ?? 0)} B less ${bytes(SLACK)}`,
      );
  }
  return missed;
}

/**
 * The verdict on `m`. Its details always start with one line per budget (`probe 30,238 of 37,000 B gzip, 6,762 B left`,
 * or `... B over`). Order: a build that did not read the package is could not check (nothing else is judged); then a
 * stylesheet Lightning CSS cannot measure, likewise; then every finding (a version other than PINNED, a figure over its
 * budget, a `svelte` module in the external build, a file that is not JavaScript); then the canaries, each could not
 * check when it does not show its planted bytes counted or its leak found; else pass.
 */
export function verdict(m: Measured): Result {
  const r = report(m);
  const lines = headroomLines(r);
  const notRead = unread(m);
  if (notRead.length)
    return result(CANNOT, "a build did not read the package", [
      ...lines,
      ...notRead,
    ]);
  if (r.stylesheet && !r.minified)
    return result(CANNOT, "Lightning CSS cannot measure the stylesheet", [
      ...lines,
      `SIZE-04 Lightning CSS cannot measure dist/styles.css: ${String(minifyCss(m.stylesheet as Uint8Array))}`,
    ]);
  const found = findings(m, r);
  if (found.length)
    return result(FINDING, `${found.length} finding(s)`, [...lines, ...found]);
  const missed = missedCanaries(m, r);
  if (missed.length)
    return result(CANNOT, "a canary did not give its stated result", [
      ...lines,
      ...missed,
    ]);
  return result(
    PASS,
    `the probe, the stylesheet and ${PATHS.length} export paths within budget; canaries found`,
    lines,
  );
}

/** The files of one build, read from Rolldown's output in memory. */
function emitted(out: Rolldown.RolldownOutput): Emitted[] {
  return out.output.map((o) =>
    o.type === "chunk"
      ? {
          fileName: o.fileName,
          bytes: Buffer.from(o.code),
          exports: o.exports,
          moduleIds: o.moduleIds,
          isEntry: o.isEntry,
        }
      : {
          fileName: o.fileName,
          bytes:
            typeof o.source === "string" ? Buffer.from(o.source) : o.source,
        },
  );
}

/** Builds `entry` of folder `dir` as a consumer's production build, with `external` left out of the bundle. */
async function built(
  dir: string,
  entry: string,
  external: (string | RegExp)[] = [],
): Promise<Emitted[]> {
  const out = await build({
    configFile: false,
    root: dir,
    logLevel: "silent",
    mode: "production",
    plugins: [svelte()],
    build: {
      write: false,
      rolldownOptions: {
        input: join(dir, entry),
        preserveEntrySignatures: "strict",
        external,
      },
    },
  });
  const outputs = Array.isArray(out) ? out : [out];
  return outputs.flatMap((o) => ("output" in o ? emitted(o) : []));
}

const PACKAGE = "@coding_doc/sveltedt";
const PROBE = `export { ${PROBE_NAMES.join(", ")} } from "${PACKAGE}";\n`;
/** The probe entries, by file name, written beside the laid-out package. */
const SOURCES: Record<string, string> = {
  "probe.js": PROBE,
  "planted.js": `export const planted = "${planted(PLANTED_JS)}";\n`,
  "static.js": `${PROBE}export { planted } from "./planted.js";\n`,
  "dynamic.js": `${PROBE}export const later = () => import("./planted.js");\n`,
  ...Object.fromEntries(
    PATHS.flatMap((p) => [
      [`with-${p}.js`, `${PROBE}export * from "${PACKAGE}/${p}";\n`],
      [`alone-${p}.js`, `export * from "${PACKAGE}/${p}";\n`],
    ]),
  ),
};

const versionOf = (file: string): string =>
  (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;

/** The versions that measure: Vite's and Rolldown's as the running Vite reports them; Svelte's, the plugin's and
 * Lightning CSS's. */
function installed(root: string): Versions {
  const at = (name: string): string =>
    join(root, "node_modules", name, "package.json");
  return {
    vite: viteVersion,
    rolldown: rolldownVersion,
    svelte: versionOf(at("svelte")),
    plugin: versionOf(at("@sveltejs/vite-plugin-svelte")),
    lightningcss: versionOf(at("lightningcss")),
  };
}

/** Packs, lays out, builds every probe, writes the report, and judges: the step's result. */
export async function check(root: string): Promise<Result> {
  // Emptied first: a run that stops early leaves no earlier run's report to be read as its own
  const reports = freshReports(root, "size");
  // The real path: Rolldown names modules by it, and on macOS the temp folder is reached through a link
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "size-")));
  try {
    const made = packed(root, dir);
    if (typeof made === "string") return result(CANNOT, made);
    // The package as a consumer's install, in a folder with its own package.json, so nothing resolves to the
    // repository's own sources by the package's name
    const probe = join(dir, "probe");
    const installedAt = join(probe, "node_modules", PACKAGE);
    for (const [path, content] of made.contents) {
      mkdirSync(dirname(join(installedAt, path)), { recursive: true });
      writeFileSync(join(installedAt, path), content);
    }
    writeFileSync(
      join(probe, "package.json"),
      '{ "name": "size-probe", "private": true, "type": "module" }\n',
    );
    const manifest = JSON.parse(
      made.contents.get("package.json")?.toString() ?? "{}",
    ) as {
      exports?: Record<string, Record<string, string>>;
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    // Each probed path's file, as the packed manifest exports it (the condition a Svelte build takes, else default)
    const entries = {} as Measured["entries"];
    for (const p of [".", ...PATHS] as const) {
      const at = manifest.exports?.[p === "." ? "." : `./${p}`];
      const file = at?.svelte ?? at?.default;
      if (!file?.startsWith("./dist/"))
        return result(
          CANNOT,
          `the packed manifest exports no file under dist/ for ${p === "." ? "." : `./${p}`}`,
        );
      entries[p] = file.slice("./dist/".length);
    }
    for (const name of Object.keys({
      ...manifest.dependencies,
      ...manifest.peerDependencies,
    })) {
      const at = join(probe, "node_modules", name);
      mkdirSync(dirname(at), { recursive: true });
      symlinkSync(realpathSync(join(root, "node_modules", name)), at, "dir");
    }
    for (const [file, source] of Object.entries(SOURCES))
      writeFileSync(join(probe, file), source);
    const svelteRuntime = /^svelte($|\/)/;
    // One build at a time: the figures must not depend on what runs beside them
    const paths = {} as Measured["paths"];
    for (const p of PATHS)
      paths[p] = {
        with: await built(probe, `with-${p}.js`),
        alone: await built(probe, `alone-${p}.js`),
      };
    const m: Measured = {
      versions: installed(root),
      dist: join(installedAt, "dist"),
      entries,
      probe: await built(probe, "probe.js"),
      external: await built(probe, "probe.js", [svelteRuntime]),
      narrow: await built(probe, "probe.js", [
        "svelte",
        "svelte/internal/client",
      ]),
      staticCanary: await built(probe, "static.js"),
      dynamicCanary: await built(probe, "dynamic.js"),
      paths,
      stylesheet: made.contents.get("dist/styles.css"),
    };
    // Written whatever the verdict, with it: a version mismatch or a breach still leaves the figures for its re-base or
    // its owner, and a run that did not read the package says so beside its figures
    const v = verdict(m);
    writeFileSync(
      join(reports, "size.json"),
      `${JSON.stringify({ verdict: { code: v.code, summary: v.summary }, ...report(m), budget: BUDGET }, null, 2)}\n`,
    );
    return v;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

await scriptMain("check-size", import.meta.url, check);
