#!/bin/sh
# Builds and packs the package into <dir>, and checks the tarball as it ships (spec/package.md section 1): publint, its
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
tar -xOzf "$tgz" package/package.json | jq -e '
  .repository.url == "git+https://github.com/hniedner/sveltedt.git" and (has("private") | not)
  and ([(.dependencies // {}) | .[] | test("^(file|link|workspace|portal):|^[./~]")] | any | not)' > /dev/null
mkdir "$dir/unpacked"
tar -xzf "$tgz" -C "$dir/unpacked"
node --input-type=module -e '
const q = await import(process.argv[1]);
if (typeof q.createLocalQuery !== "function") throw new Error("./query exports no createLocalQuery");
' "$dir/unpacked/package/dist/local/query.js"
