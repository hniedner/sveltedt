// No litter (#370): a run gets a temp folder of its own and must leave it empty.
//   node scripts/no-litter.ts <command> [args...]
// runs the command with TMPDIR set to a new folder; an entry left in it is a finding, and the folder goes either way.
// check-repo.ts does the same around its steps through privateTemp(). Node's os.tmpdir() reads TMPDIR on each call
// and children inherit it, so tests, servers and their copies are seen; native code on macOS (the browsers) uses
// NSTemporaryDirectory instead and is seen only on Linux.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { result } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { FINDING, PASS, USAGE } from "./pinned.ts";

/** The shared caches tools keep in the temp folder, reused by every run: not litter (they go with the folder). */
const CACHES = [
  "node-compile-cache", // module.enableCompileCache() in the vite and eslint bins
  `playwright-transform-cache-${process.geteuid?.() ?? ""}`,
];

/**
 * Points TMPDIR at a new folder and returns the judge: it puts TMPDIR back (unset stays unset), removes the folder and
 * returns a finding that names every entry left in it (`label` says by whom), else a pass.
 */
export function privateTemp(label = "the run"): () => Result {
  const before = process.env.TMPDIR;
  const dir = mkdtempSync(join(tmpdir(), "sdt-"));
  process.env.TMPDIR = dir;
  return () => {
    try {
      const left = readdirSync(dir)
        .filter((n) => !CACHES.includes(n))
        .sort();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); // a server may still be writing as it stops
      return left.length
        ? result(
            FINDING,
            `${left.length} temp entr(ies) left by ${label}`,
            left,
          )
        : result(PASS, `nothing left by ${label}`);
    } catch (e) {
      return result(
        FINDING,
        `${dir} could not be judged or removed: ${String(e)}`,
      );
    } finally {
      if (before === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = before;
    }
  };
}

/** Prints a finding as the gate does (details first); a pass prints nothing. Returns the exit code. */
export function reportLitter(r: Result): number {
  if (r.code === PASS) return PASS;
  for (const d of r.details) console.log(`  ${d}`);
  console.log(`FINDING litter: ${r.summary}`);
  return r.code;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd) {
    console.log(
      "USAGE no-litter: node scripts/no-litter.ts <command> [args...]",
    );
    process.exitCode = USAGE;
  } else {
    const done = privateTemp(basename(cmd));
    const r = spawnSync(cmd, args, { stdio: "inherit" });
    const litter = reportLitter(done());
    // A run that was killed or never started has not passed, whatever it left
    if (r.error || r.status === null)
      console.log(
        `FINDING no-litter: ${cmd} ${r.error ? `cannot run: ${(r.error as NodeJS.ErrnoException).code}` : `was killed by ${r.signal}`}`,
      );
    process.exitCode =
      r.error || r.status === null ? FINDING : r.status || litter;
  }
}
