// The package as it ships: built with svelte-package from a private copy of its inputs, packed with pnpm and unpacked,
// for the script that tests the tarball (the release preview).
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

/** This process's environment without git's variables: a child started inside a git hook must not reach the repo. */
export const childEnv = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
  );

/** The tarball's files by their path inside the package ("package.json", "dist/index.js"). */
export type Contents = Map<string, Buffer>;

export const run = (
  cmd: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = childEnv(),
) =>
  spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env,
    timeout: 300_000, // not forever
  });

/** What the package build reads from the repository: `packed()` copies these and nothing else. */
export const PACK_INPUTS: readonly string[] = [
  "package.json",
  "LICENSE",
  "NOTICE",
  "README.md",
  "svelte.config.js",
  "tsconfig.json",
  "src/lib",
];

/** Build with svelte-package, pack with pnpm, unpack: the tarball's contents, or the reason none could be read. */
export function packed(
  root: string,
  dir: string,
): { contents: Contents; tgz: string } | string {
  // A private copy of what the package is built from: runs at once (node --test runs the test files in parallel) share
  // no dist/, and nothing is written into the repository
  const pkg = join(dir, "pkg");
  for (const f of PACK_INPUTS)
    if (existsSync(join(root, f)))
      cpSync(join(root, f), join(pkg, f), { recursive: true });
  if (existsSync(join(root, "node_modules")))
    symlinkSync(join(root, "node_modules"), join(pkg, "node_modules"));
  const build = run(
    join(root, "node_modules", ".bin", "svelte-package"),
    ["-i", "src/lib", "-o", "dist"],
    pkg,
  );
  if (build.status !== 0)
    return `svelte-package exited ${build.status ?? "without a status"}`;
  const pack = run("pnpm", ["pack", "--pack-destination", dir], pkg);
  const tgz = readdirSync(dir).find((f) => f.endsWith(".tgz"));
  if (pack.status !== 0 || !tgz) return "pnpm pack made no tarball";
  const out = join(dir, "unpacked");
  mkdirSync(out);
  if (run("tar", ["-xzf", join(dir, tgz), "-C", out], dir).status !== 0)
    return "the tarball could not be unpacked";
  const files: Contents = new Map();
  for (const f of readdirSync(join(out, "package"), {
    recursive: true,
    encoding: "utf8",
  }))
    if (!statSync(join(out, "package", f)).isDirectory())
      files.set(f, readFileSync(join(out, "package", f)));
  return { contents: files, tgz: join(dir, tgz) };
}

/** A tarball of `c` laid out as npm packs it (everything under package/), for the tools to read. */
export function planted(c: Contents, dir: string, name: string): string {
  const base = join(dir, name);
  for (const [path, bytes] of c) {
    mkdirSync(dirname(join(base, "package", path)), { recursive: true });
    writeFileSync(join(base, "package", path), bytes);
  }
  const tgz = `${base}.tgz`;
  const r = spawnSync("tar", ["-czf", tgz, "-C", base, "package"], {
    env: { ...childEnv(), COPYFILE_DISABLE: "1" }, // macOS tar would add ._ files that publint reads as a package
  });
  if (r.status !== 0) throw new Error(`tar could not write ${tgz}`);
  return tgz;
}
