// check-reference: REF-01 of spec/package.md. The API reference under docs/api/ equals what TypeDoc writes from the
// packed package's declarations, so it cannot drift from the types a consumer compiles against.
//   node scripts/check-reference.ts [--write] [--root <dir>]   --write regenerates docs/api/ instead of comparing
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packed, run } from "./check-package.ts";
import { result, scriptMain, tail } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, FINDING, PASS } from "./pinned.ts";

export const REFERENCE = "docs/api";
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

/** TypeDoc's Markdown for the packed declarations of `root`, written to a scratch folder, or the reason it failed. */
function generate(root: string, dir: string): string | { out: string } {
  const made = packed(root, dir);
  if (typeof made === "string") return made;
  const pkg = join(dir, "unpacked", "package");
  // `svelte`'s types, which the declarations import
  symlinkSync(join(root, "node_modules"), join(pkg, "node_modules"));
  writeFileSync(join(pkg, "tsconfig.json"), JSON.stringify(TSCONFIG));
  const out = join(dir, "reference");
  const typedoc = run(
    join(root, "node_modules", ".bin", "typedoc"),
    [
      ...["--plugin", "typedoc-plugin-markdown"],
      ...["--tsconfig", join(pkg, "tsconfig.json")],
      ...["--entryPoints", join(pkg, "dist", "index.d.ts")],
      ...["--entryPoints", join(pkg, "dist", "connection", "index.d.ts")],
      ...["--out", out],
      ...["--outputFileStrategy", "modules"],
      ...["--readme", "none"],
      "--disableSources",
      "--hidePageHeader",
      "--hideBreadcrumbs",
      // The type svelte2tsx gives a component; the component's own comment links its props instead (REF-02)
      ...["--intentionallyNotExported", "$$IsomorphicComponent"],
      "--treatWarningsAsErrors",
    ],
    root,
  );
  if (typedoc.status !== 0)
    return `typedoc exited ${typedoc.status ?? "without a status"}: ${tail(typedoc.stdout + typedoc.stderr).join(" | ")}`;
  return { out };
}

/** Runs `use` on the generated reference of `root` in a scratch folder that is removed afterwards. */
function withReference(
  root: string,
  use: (generated: Map<string, string>, out: string) => Result,
): Result {
  const dir = mkdtempSync(join(tmpdir(), "reference-"));
  try {
    const made = generate(root, dir);
    if (typeof made === "string") return result(CANNOT, made);
    const generated = filesOf(made.out);
    if (!generated.size) return result(CANNOT, "typedoc wrote no file");
    return use(generated, made.out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function check(root: string): Result {
  const kept = filesOf(join(root, REFERENCE));
  if (!kept.size) return result(CANNOT, `${REFERENCE}/ holds no file`);
  return withReference(root, (generated) => {
    const paths = [...new Set([...generated.keys(), ...kept.keys()])].sort();
    const findings = paths.flatMap((p) => {
      const at = `${REFERENCE}/${p}`;
      if (!kept.has(p)) return [`${at}: missing; typedoc writes it`];
      if (!generated.has(p)) return [`${at}: extra; typedoc does not write it`];
      return kept.get(p) === generated.get(p)
        ? []
        : [`${at}: differs from what typedoc writes`];
    });
    return findings.length
      ? result(
          FINDING,
          `${findings.length} file(s) differ from the types; run ${WRITE}`,
          findings,
        )
      : result(PASS, `${paths.length} file(s) equal what typedoc writes`);
  });
}

export function write(root: string): Result {
  return withReference(root, (generated, out) => {
    rmSync(join(root, REFERENCE), { recursive: true, force: true });
    cpSync(out, join(root, REFERENCE), { recursive: true });
    return result(PASS, `${generated.size} file(s) written to ${REFERENCE}/`);
  });
}

const writing = process.argv.indexOf("--write");
if (writing >= 2) process.argv.splice(writing, 1);
await scriptMain(
  "check-reference",
  import.meta.url,
  writing >= 2 ? write : check,
);
