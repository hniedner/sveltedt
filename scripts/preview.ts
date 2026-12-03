// preview: the test site built from the packed package and served for the owner's acceptance before a release
// (spec/site.md section 10, PREV-01 and PREV-02; PRD-S7). Run it in a checkout of the release's tag:
//   node scripts/preview.ts [--root <dir>]
// It packs the package, builds the site in a scratch copy whose @hniedner/sveltedt is that tarball, prints what it
// previews and serves the build as `pnpm site:serve` does (127.0.0.1:4173) until it is stopped. Exit codes
// (docs/engineering/gates.md, G1): 2 usage, 3 could not pack, build or start, or the release list is for another
// version than HEAD's tag.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { release } from "../site/src/release.ts";
import { startSite } from "../site/server.ts";
import { packed, run } from "./check-package.ts";
import type { Contents } from "./check-package.ts";
import { childEnv, result, scriptMain, tail } from "./gate-step.ts";
import type { Result } from "./gate-step.ts";
import { CANNOT, PASS } from "./pinned.ts";

/**
 * PREV-01: the site built in a copy under `dir` whose `@hniedner/sveltedt` holds `contents` (the tarball's files);
 * its build folder. Every other package of the copy is a link to the repository's own node_modules, so nothing is
 * installed; the site and svelte.config.js are copied without node_modules and dist.
 */
export function build(
  root: string,
  dir: string,
  contents: Contents,
): string | Result {
  const copy = join(dir, "copy");
  cpSync(join(root, "site"), join(copy, "site"), {
    recursive: true,
    filter: (path) => !/[\\/]site[\\/](node_modules|dist)$/.test(path),
  });
  cpSync(join(root, "svelte.config.js"), join(copy, "svelte.config.js"));
  const modules = join(copy, "node_modules");
  mkdirSync(modules);
  for (const entry of readdirSync(join(root, "node_modules")))
    if (entry !== ".bin")
      symlinkSync(join(root, "node_modules", entry), join(modules, entry));
  const pkg = join(modules, "@hniedner", "sveltedt");
  for (const [path, bytes] of contents) {
    mkdirSync(dirname(join(pkg, path)), { recursive: true });
    writeFileSync(join(pkg, path), bytes);
  }
  const vite = run(
    join(root, "node_modules", ".bin", "vite"),
    ["build", "--config", "site/vite.config.ts"],
    copy,
  );
  return vite.status === 0
    ? join(copy, "site", "dist")
    : result(
        CANNOT,
        `vite build exited ${vite.status ?? "without a status"} in the preview copy`,
        tail(`${vite.stdout}${vite.stderr}`),
      );
}

const git = (root: string, ...args: string[]) =>
  spawnSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    env: childEnv(),
  });

/**
 * PREV-02: the line that names what is previewed: the `v*` tag at HEAD whose version (before any prerelease part) is
 * the release list's, else HEAD's commit when it carries no `v*` tag; a refusal when its tags name other versions.
 */
export function versionLine(root: string, version: string): string | Result {
  const tags = git(root, "tag", "--points-at", "HEAD", "--list", "v*");
  const commit = git(root, "rev-parse", "--short", "HEAD");
  if (tags.status !== 0 || commit.status !== 0)
    return result(CANNOT, `${root}: git could not read HEAD`);
  const found = tags.stdout.split("\n").filter(Boolean);
  const match = found.find((t) => t.replace(/-.*$/, "") === `v${version}`);
  if (match) return `The release preview of ${match}.`;
  if (found.length)
    return result(
      CANNOT,
      `The list is for v${version}, HEAD is ${found.join(", ")}.`,
    );
  return `The release preview of commit ${commit.stdout.trim()} (no version tag); the list is for v${version}.`;
}

async function preview(root: string): Promise<Result> {
  const line = versionLine(root, release.version);
  if (typeof line !== "string") return line;
  const dir = mkdtempSync(join(tmpdir(), "sdt-preview-"));
  // The server holds every built file in memory once it listens, so the scratch copy goes whatever happens
  try {
    const made = packed(root, join(dir, "pack"));
    if (typeof made === "string") return result(CANNOT, made);
    const folder = build(root, join(dir, "build"), made.contents);
    if (typeof folder !== "string") return folder;
    console.log(line);
    const server = await startSite(folder);
    return server
      ? result(PASS, "New in this release: http://127.0.0.1:4173/new.html")
      : result(CANNOT, "the site did not start (see above)");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

await scriptMain("preview", import.meta.url, preview);
