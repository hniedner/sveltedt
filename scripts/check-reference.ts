// check-reference: REF-01 of spec/package.md. The API reference under docs/api/ equals what TypeDoc writes from the
// packed package's declarations, so it cannot drift from the types a consumer compiles against.
//   node scripts/check-reference.ts [--write] [--root <dir>]   --write regenerates docs/api/ instead of comparing
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { packed, run } from "./check-package.ts";
import { COLOUR, result, scriptMain, tail } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

export const REFERENCE = "docs/api";
/** The pages TypeDoc writes for the exports with types: fewer means an entry point was lost, not that the types changed. */
export const PAGES: readonly string[] = [
  "README.md",
  "connection.md",
  "local.md",
  "query.md",
  "sveltedt.md",
];
const WRITE = "node scripts/check-reference.ts --write";

// Pinned here, not read from the repository's tsconfig: the generated text depends on the program TypeDoc builds
const TSCONFIG = {
  compilerOptions: {
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    target: "esnext",
    skipLibCheck: true,
    noEmit: true,
  },
  include: ["dist"],
};

/** The files under `dir` by their path inside it, or an empty map when it does not exist. */
function filesOf(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  if (!existsSync(dir)) return files;
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }))
    if (!statSync(join(dir, f)).isDirectory())
      files.set(f, readFileSync(join(dir, f), "utf8"));
  return files;
}

/** TypeDoc's pages for the packed declarations of `root`, or the result that stops the step. */
function generate(root: string, dir: string): Result | Map<string, string> {
  const typedocBin = join(root, "node_modules", ".bin", "typedoc");
  if (!existsSync(typedocBin))
    return result(CANNOT, "typedoc is not installed: run pnpm install");
  const made = packed(root, dir);
  if (typeof made === "string") return result(CANNOT, made);
  const pkg = join(dir, "unpacked", "package");
  // `svelte`'s types, which the declarations import
  symlinkSync(join(root, "node_modules"), join(pkg, "node_modules"));
  writeFileSync(join(pkg, "tsconfig.json"), JSON.stringify(TSCONFIG));
  const out = join(dir, "reference");
  const typedoc = run(
    typedocBin,
    [
      ...["--plugin", "typedoc-plugin-markdown"],
      ...["--tsconfig", join(pkg, "tsconfig.json")],
      ...["--entryPoints", join(pkg, "dist", "index.d.ts")],
      ...["--entryPoints", join(pkg, "dist", "connection", "index.d.ts")],
      ...["--entryPoints", join(pkg, "dist", "local", "index.d.ts")],
      ...["--entryPoints", join(pkg, "dist", "local", "query.d.ts")],
      ...["--out", out],
      ...["--outputFileStrategy", "modules"],
      ...["--readme", "none"],
      "--disableSources",
      "--hidePageHeader",
      "--hideBreadcrumbs",
      // The type svelte2tsx gives a component; the component's own comment links its props instead (REF-02)
      ...["--intentionallyNotExported", "$$IsomorphicComponent"],
      // REF-03: an export or member without a description is a warning, which the next option makes an error
      "--validation.notDocumented",
      "--treatWarningsAsErrors",
    ],
    root,
  );
  if (typedoc.status === null)
    return result(
      CANNOT,
      `typedoc did not finish: ${typedoc.error?.message ?? `killed by ${typedoc.signal ?? "a signal"}`}`,
    );
  const said = tail(typedoc.stdout + typedoc.stderr);
  // TypeDoc's exit codes 3 (CompileError) and 4 (ValidationError, also a warning under --treatWarningsAsErrors, such
  // as a {@link} that resolves to nothing or an undescribed member): it read the declarations and refused them, the
  // source's fault. Every warning and error is listed with TypeDoc's count, not a tail: a new interface can lack many
  // descriptions at once
  if (typedoc.status === 3 || typedoc.status === 4) {
    const lines = (typedoc.stdout + typedoc.stderr)
      .replace(COLOUR, "")
      .split("\n")
      .filter((l) => /^\[(?:warning|error)\]/.test(l));
    return result(
      FINDING,
      `typedoc exited ${typedoc.status}: fix what it names in src/lib, then run ${WRITE}`,
      lines.length ? lines : said,
    );
  }
  if (typedoc.status !== 0)
    return result(CANNOT, `typedoc exited ${typedoc.status}`, said);
  const pages = filesOf(out);
  const lost = PAGES.filter((p) => !pages.has(p));
  if (lost.length) return result(CANNOT, `typedoc wrote no ${lost.join(", ")}`);
  return pages;
}

/** Runs `use` on the generated pages of `root` in a scratch folder that is removed afterwards. */
function withPages(
  root: string,
  use: (generated: Map<string, string>) => Result,
): Result {
  const dir = mkdtempSync(join(tmpdir(), "reference-"));
  try {
    const generated = generate(root, dir);
    return generated instanceof Map ? use(generated) : generated;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** One line per file that differs between the generated pages and the files under docs/api/. */
function differences(
  generated: ReadonlyMap<string, string>,
  kept: Map<string, string>,
): string[] {
  const paths = [...new Set([...generated.keys(), ...kept.keys()])].sort();
  return paths.flatMap((p) => {
    const at = `${REFERENCE}/${p}`;
    if (!kept.has(p)) return [`${at}: missing; typedoc writes it`];
    if (!generated.has(p)) return [`${at}: extra; typedoc does not write it`];
    return kept.get(p) === generated.get(p)
      ? []
      : [`${at}: differs from what typedoc writes`];
  });
}

/** The check's result for TypeDoc's pages against the files under `root`'s docs/api/. */
export function compare(
  generated: ReadonlyMap<string, string>,
  root: string,
): Result {
  const findings = differences(generated, filesOf(join(root, REFERENCE)));
  return findings.length
    ? result(
        FINDING,
        `${findings.length} file(s) differ from the types; run ${WRITE}`,
        findings,
      )
    : result(
        PASS,
        `${generated.size} file(s) equal what typedoc writes`,
        [...generated.keys()].sort().map((p) => `${REFERENCE}/${p}`),
      );
}

export function check(root: string): Result {
  return withPages(root, (generated) => compare(generated, root));
}

export function write(root: string): Result {
  return withPages(root, (generated) => {
    const target = join(root, REFERENCE);
    // Written beside the old reference first, so a failed write of a page leaves the old one in place (a failed swap
    // below leaves no docs/api/: git restores it)
    const next = `${target}.next`;
    rmSync(next, { recursive: true, force: true });
    for (const [p, text] of generated) {
      mkdirSync(dirname(join(next, p)), { recursive: true });
      writeFileSync(join(next, p), text);
    }
    rmSync(target, { recursive: true, force: true });
    renameSync(next, target);
    const left = differences(generated, filesOf(target));
    return left.length
      ? result(CANNOT, `${REFERENCE}/ does not hold what was written`, left)
      : result(PASS, `${generated.size} file(s) written to ${REFERENCE}/`);
  });
}

await scriptMain(
  "check-reference",
  import.meta.url,
  process.argv.slice(2).includes("--write") ? write : check,
  ["--write"],
);
