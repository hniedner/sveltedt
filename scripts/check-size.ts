// check-size: the size budgets of spec/package.md section 5 (SIZE-01 to SIZE-05) over the packed package, built with
// the repository's Vite in production mode as a consumer's install.
//   node scripts/check-size.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
// STUB (#605): the exports below are the planned interface; their bodies come after the failing tests.
import type { Result } from "./gate-step.ts";
import { result } from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";

/** SIZE-02: the exact versions the budgets were measured with. A pull request that moves either re-bases here. */
export const PINNED = { vite: "8.4.1", rolldown: "1.3.4" } as const;
/** SIZE-01, SIZE-04, SIZE-05: the budgets in bytes, gzip level 9 (KB = 1,000 bytes, PRD-P3). */
export const BUDGET = {
  probe: 32_000,
  stylesheet: 8_000,
  path: 8_000,
} as const;
/** SIZE-05: the further export paths, each budgeted as the difference it adds to the probe. */
export const PATHS = ["connection", "local", "query"] as const;
export type ExportPath = (typeof PATHS)[number];
/** A canary must raise its figure by at least its planted bytes' own gzip less this many bytes. */
export const SLACK = 1_000;
/** The probe's re-exports, which its entry chunk must export exactly (SIZE-01). */
export const PROBE_NAMES = ["DataTable", "Pagination"] as const;

/** One file a build emitted; a chunk also carries its exports, the ids of the modules in it, and whether it is the entry. */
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
/** The installed versions the report records; `vite` and `rolldown` are judged against PINNED. */
export interface Versions {
  vite: string;
  rolldown: string;
  svelte: string;
  plugin: string;
}
/**
 * What one run measured. `dist` is the absolute path of the laid-out package's `dist` folder, which the read proofs
 * look for among module ids. `stylesheet` is the packed `dist/styles.css`, undefined when the tarball holds none.
 */
export interface Measured {
  versions: Versions;
  dist: string;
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
  stylesheet: Figure | null;
  paths: Record<
    ExportPath,
    { difference: Figure; with: Figure; alone: Figure }
  >;
  /** Budget minus figure, gzip, for each budget: negative when over. */
  headroom: Record<"probe" | "stylesheet" | ExportPath, number | null>;
}

/** `length` characters from a seeded generator, the same on every run, which gzip cannot shrink much. */
export function planted(length: number): string {
  return "".padEnd(length, "a");
}

/** The figure of `bytes`. */
export function figureOf(bytes: Uint8Array): Figure {
  return { min: bytes.length, gzip: 0, brotli: 0 };
}

/** The sum of the figures of the `.js` files among `files`; other files are not counted. */
export function jsFigure(files: readonly Emitted[]): Figure {
  return { min: files.length, gzip: 0, brotli: 0 };
}

/** The report of `m`: every figure, each path's difference (with minus probe, field by field), the headroom. */
export function report(m: Measured): Report {
  const zero = { min: 0, gzip: 0, brotli: 0 };
  return {
    versions: m.versions,
    pinned: PINNED,
    probe: zero,
    external: zero,
    stylesheet: null,
    paths: {
      connection: { difference: zero, with: zero, alone: zero },
      local: { difference: zero, with: zero, alone: zero },
      query: { difference: zero, with: zero, alone: zero },
    },
    headroom: {
      probe: null,
      stylesheet: null,
      connection: null,
      local: null,
      query: null,
    },
  };
}

/**
 * The verdict on `m`. Its details always start with one line per budget (`probe 30,238 of 32,000 B gzip, 1,762 B
 * left`, or `... B over`). Order: a build that did not read the package is could not check (nothing else is judged);
 * then every finding (a version other than PINNED, a figure over its budget, a `svelte` module in the external build,
 * a file that is not JavaScript); then the canaries, each could not check when it does not show its planted bytes
 * counted or its leak found; else pass.
 */
export function verdict(m: Measured): Result {
  void m;
  return result(CANNOT, "not built yet");
}

/** Packs, lays out, builds every probe, writes the report, and judges: the step's result. */
export function check(root: string): Promise<Result> {
  void root;
  return Promise.resolve(result(CANNOT, "not built yet"));
}
