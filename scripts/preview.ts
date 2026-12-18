// preview: the test site built from the packed package and served for the owner's acceptance before a release
// (spec/site.md section 10, PREV-01 and PREV-02; PRD-S7). Run it in a checkout of the release's tag:
//   node scripts/preview.ts [--root <dir>]
// It packs the package, builds the site in a scratch copy whose @coding_doc/sveltedt is that tarball, prints what it
// previews and serves the build as `pnpm site:serve` does (127.0.0.1:4173) until it is stopped. Exit codes: 2 usage,
// 3 could not pack, build or start, or the release list is for another version than HEAD's tag.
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
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Release } from "../site/src/release.ts";
import { startSite } from "../site/server.ts";
import { childEnv, packed, run } from "./pack.ts";
import type { Contents } from "./pack.ts";

export const PASS = 0,
  CANNOT = 3;
export interface Result {
  code: number;
  summary: string;
  details: string[];
}
const result = (code: number, summary: string, details: string[] = []) => ({
  code,
  summary,
  details,
});
/** The last lines a child printed, the reason to show. */
const tail = (text: string): string[] =>
  text
    .split("\n")
    .filter((l) => l.trim())
    .slice(-8);

/**
 * PREV-01: the site built in a copy under `dir` whose `@coding_doc/sveltedt` holds `contents` (the tarball's files);
 * its build folder. Every other package of the copy is a link to the repository's own node_modules, and the site's
 * own development dependencies to the site's (#879), so nothing is installed; the site and svelte.config.js are copied
 * without node_modules and dist. The documentation pages come from `root` itself (SDT_SITE_DOCS).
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
  mkdirSync(join(copy, "site", "node_modules"));
  for (const entry of readdirSync(join(root, "site", "node_modules")))
    if (!entry.startsWith(".") && entry !== "@coding_doc")
      symlinkSync(
        join(root, "site", "node_modules", entry),
        join(copy, "site", "node_modules", entry),
      );
  const pkg = join(modules, "@coding_doc", "sveltedt");
  for (const [path, bytes] of contents) {
    mkdirSync(dirname(join(pkg, path)), { recursive: true });
    writeFileSync(join(pkg, path), bytes);
  }
  // The documentation pages are built from the checkout itself, whose git names their files and commit (section 15)
  const vite = run(
    join(root, "node_modules", ".bin", "vite"),
    ["build", "--config", "site/vite.config.ts"],
    copy,
    { ...childEnv(), SDT_SITE_DOCS: root },
  );
  if (vite.status === 0) return join(copy, "site", "dist");
  // A missing binary, the timeout or a full output buffer leave no status and put the cause in `error`
  const how = vite.error
    ? `could not run: ${vite.error.message}`
    : `exited ${vite.status ?? `by signal ${vite.signal ?? "unknown"}`}`;
  return result(
    CANNOT,
    `vite build ${how} in the preview copy`,
    tail(`${vite.stdout}${vite.stderr}`),
  );
}

const git = (root: string, ...args: string[]) =>
  spawnSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    env: childEnv(),
  });

/**
 * PREV-02: the line that names what is previewed, or the refusal. The list's version is a plain x.y.z; a `v*` tag at
 * HEAD matches it when the tag, without any prerelease part, is `v` and that version. A matching tag with uncommitted
 * changes in tracked files is refused (the build would not be the tag's); without a `v*` tag the line names the commit
 * and says when the tree has uncommitted changes.
 */
export function versionLine(root: string, version: string): string | Result {
  const reads = [
    git(root, "tag", "--points-at", "HEAD", "--list", "v*"),
    git(root, "rev-parse", "--short", "HEAD"),
    git(root, "status", "--porcelain", "--untracked-files=no"),
  ];
  const failed = reads.find((r) => r.status !== 0);
  if (failed)
    return result(
      CANNOT,
      `${root}: git could not read HEAD`,
      tail(failed.error?.message ?? failed.stderr),
    );
  const [tags, commit, status] = reads.map((r) => r.stdout.trim());
  const found = (tags ?? "").split("\n").filter(Boolean);
  const dirty = Boolean(status);
  const match = found.find((t) => t.replace(/-.*$/, "") === `v${version}`);
  if (match && dirty)
    return result(
      CANNOT,
      `HEAD is ${match}, but tracked files have uncommitted changes.`,
    );
  if (match) return `The release preview of ${match}.`;
  if (found.length)
    return result(
      CANNOT,
      `The list is for v${version}, HEAD is ${found.join(", ")}.`,
    );
  return `The release preview of commit ${commit ?? ""} (no version tag${dirty ? ", uncommitted changes" : ""}); the list is for v${version}.`;
}

async function preview(root: string): Promise<Result> {
  // The list of the checkout being previewed, not of this script's own
  const { release } = (await import(
    pathToFileURL(join(root, "site", "src", "release.ts")).href
  )) as { release: Release };
  const line = versionLine(root, release.version);
  if (typeof line !== "string") return line;
  const dir = mkdtempSync(join(tmpdir(), "sdt-preview-"));
  // The server holds every built file in memory once it listens, so the scratch copy goes whatever happens
  try {
    const made = packed(root, join(dir, "pack"));
    if (typeof made === "string") return result(CANNOT, made);
    const folder = build(root, join(dir, "build"), made.contents);
    if (typeof folder !== "string") return folder;
    const server = await startSite(folder);
    return server
      ? result(PASS, "New in this release: http://127.0.0.1:4173/new.html", [
          line,
        ])
      : result(CANNOT, "the site did not start (see above)");
  } catch (e) {
    return result(CANNOT, `the preview failed: ${(e as Error).message}`, [
      String((e as Error).stack),
    ]);
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      console.log(`  could not remove ${dir}: ${(e as Error).message}`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [flag, dir, ...rest] = process.argv.slice(2);
  if ((flag !== undefined && (flag !== "--root" || !dir)) || rest.length) {
    console.log("USAGE preview: node scripts/preview.ts [--root <dir>]");
    process.exitCode = 2;
  } else {
    try {
      const r = await preview(
        dir ? resolve(dir) : join(import.meta.dirname, ".."),
      );
      for (const d of r.details) console.log(`  ${d}`);
      console.log(
        `${r.code === PASS ? "PASS" : "COULD NOT CHECK"} preview: ${r.summary}`,
      );
      process.exitCode = r.code;
    } catch (e) {
      console.log(`USAGE preview: crashed: ${(e as Error).stack ?? String(e)}`);
      process.exitCode = 2;
    }
  }
}
