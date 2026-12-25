#!/bin/sh
# Builds and packs the package into <dir>, and checks the tarball as it ships: publint, its
# file list against the committed package-files.txt, the manifest's repository and private fields (REL-08, which npm's
# provenance needs) and its dependencies' specifiers (no local or workspace link), and a plain Node import of ./query's
# file (PRD-B21). The types are proven by the consumer project's type check (decision 001: no are-the-types-wrong).
#   sh scripts/pack.sh <dir>     CI's static job and the release workflow's build run it; the tarball stays in <dir>
set -eu
dir=$1
mkdir -p "$dir"
pnpm exec svelte-package -i src/lib -o dist
pnpm pack --pack-destination "$dir" > /dev/null
tgz=$(ls "$dir"/*.tgz)
pnpm exec publint run --strict "$tgz"
# A file that joins or leaves the tarball shows in the pull request's diff
tar -tzf "$tgz" | LC_ALL=C sort > package-files.txt
git diff --exit-code package-files.txt ||
  { echo "package-files.txt differs from the tarball: run sh scripts/pack.sh <dir> and commit package-files.txt."; exit 1; }
# A fresh folder: an earlier run's files must not stand in for this tarball's
rm -rf "$dir/unpacked"
mkdir "$dir/unpacked"
tar -xzf "$tgz" -C "$dir/unpacked"
# Node, not jq: Playwright's CI image, where the browser jobs run this, has no jq
node --input-type=module -e '
import { readFileSync } from "node:fs";
const [dir] = process.argv.slice(1);
const m = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
if (m.repository?.url !== "git+https://github.com/hniedner/sveltedt.git" || "private" in m)
  throw new Error("the packed manifest lacks the repository URL or sets private (REL-08)");
// No script that npm runs as it installs the package
const run = ["preinstall", "install", "postinstall"].filter((name) => m.scripts?.[name]);
if (run.length) throw new Error(`the packed manifest runs a script at install: ${run.join(", ")}`);
const local = Object.values(m.dependencies ?? {}).filter((v) => /^(file|link|workspace|portal):|^[./~]/.test(v));
if (local.length) throw new Error(`the packed manifest depends on a local or workspace link: ${local.join(", ")}`);
const q = await import(`${dir}/dist/local/query.js`);
if (typeof q.createLocalQuery !== "function") throw new Error("./query exports no createLocalQuery");
' "$(cd "$dir/unpacked/package" && pwd)"
