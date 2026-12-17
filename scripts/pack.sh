#!/bin/sh
# Builds and packs the package into <dir>, and checks the tarball as it ships (spec/package.md section 1): publint,
# are-the-types-wrong, its file list against the committed package-files.txt, the manifest's repository and private
# fields (REL-08, which npm's provenance needs), and a plain Node import of ./query's file (PRD-B21).
#   sh scripts/pack.sh <dir>     CI's static job and the release workflow's build run it; the tarball stays in <dir>
set -eu
dir=$1
mkdir -p "$dir"
pnpm exec svelte-package -i src/lib -o dist
pnpm pack --pack-destination "$dir" > /dev/null
tgz=$(ls "$dir"/*.tgz)
pnpm exec publint run --strict "$tgz"
# ESM only; TypeScript's node16 resolution cannot follow a declaration's `./X.svelte` import to `X.svelte.d.ts`, which a
# Svelte consumer's bundler resolution and svelte-check do (the consumer step's type check), so that rule is off
pnpm exec attw "$tgz" --profile esm-only --ignore-rules internal-resolution-error --exclude-entrypoints ./styles.css
# A file that joins or leaves the tarball shows in the pull request's diff
tar -tzf "$tgz" | sort > package-files.txt
git diff --exit-code package-files.txt
tar -xOzf "$tgz" package/package.json |
  jq -e '.repository.url == "git+https://github.com/hniedner/sveltedt.git" and (has("private") | not)' > /dev/null
mkdir "$dir/unpacked"
tar -xzf "$tgz" -C "$dir/unpacked"
node --input-type=module -e "const q = await import('$dir/unpacked/package/dist/local/query.js');
if (typeof q.createLocalQuery !== 'function') throw new Error('./query exports no createLocalQuery');"
