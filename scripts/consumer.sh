#!/bin/sh
# Installs the packed package into a copy of consumer/ and builds the copy for consumer.spec.ts (CON):
# the Tailwind 4 app at its root, the plain app in plain/ and the Bootstrap app in bootstrap/ (PRD-W8). Checks on the
# way: each app's type check with the package's types (CON-09, CON-25, CON-36), no peer issue naming the package
# (CON-11), each app at the Svelte floor of the package's peer range (CON-16), and the built stylesheets (CON-27,
# CON-38, CON-44, CON-47). Then the copies the browser tests also need: plain-control/, the plain app built without its
# style-src-attr allowance, with the routes /second and /canary (CON-30, CON-07's canary), and, for the development
# servers only, the Tailwind 4 app without its import of the package's stylesheet (CON-10), the plain app without its
# layout's (CON-29), the mismatch route (CON-08) and the orders route's failures by cookie (CON-53).
#   sh scripts/consumer.sh <tarball> <dir>     <dir> is emptied first; playwright.config.ts serves it (SDT_CONSUMER_DIR)
set -eu
tgz=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
dir=$2
name=@coding_doc/sveltedt
repo=$PWD
# CON-01, CON-20 and CON-31: nothing committed names the package; only the copy installs it, from the tarball
if grep -F -l "$name" consumer/package.json consumer/plain/package.json consumer/bootstrap/package.json \
  consumer/pnpm-lock.yaml; then
  echo "CON-01: a committed consumer file above names $name"
  exit 1
fi
rm -rf "$dir"
mkdir -p "$dir"
# The tracked files as they are in the working tree, each command's failure its own (no pipe hides one)
git ls-files -z consumer > "$dir/.files"
tar -cf "$dir/.tar" --null -T "$dir/.files"
tar -xf "$dir/.tar" -C "$dir" --strip-components 1
rm "$dir/.files" "$dir/.tar"
cd "$dir"
pnpm install --frozen-lockfile --prefer-offline
pnpm add -D --prefer-offline -w "$tgz"
for app in plain bootstrap; do (cd "$app" && pnpm add -D --prefer-offline "$tgz"); done
grep -F -q "$name@file:" pnpm-lock.yaml

# CON-16: the peer range is a caret range of one version, which every app installs
# Node, not jq: Playwright's CI image, where the browser jobs run this, has no jq
field() { node -p "require(process.argv[1])$2" "$1"; }
floor=$(tar -xOzf "$tgz" package/package.json | node -p '
  /^\^(\d+\.\d+\.\d+)$/.exec(JSON.parse(require("fs").readFileSync(0, "utf8")).peerDependencies?.svelte ?? "")?.[1] ?? ""')
[ -n "$floor" ] || { echo "CON-16: the packed peer range for svelte is not a caret range of one version"; exit 1; }
for app in . plain bootstrap; do
  got=$(field "$PWD/$app/node_modules/svelte/package.json" .version)
  [ "$got" = "$floor" ] || { echo "CON-16: $app installs svelte $got, not the peer floor $floor"; exit 1; }
done
# CON-11: pnpm reports no peer issue that names the package. Its exit is read through the report: an issue naming only
# another package is not this statement's, and output with neither of pnpm's two verdicts is no report at all
peers=$(pnpm peers check 2>&1) || :
case $peers in
  *"No peer dependency issues found"*) ;;
  *"Issues with peer dependencies found"*)
    if printf '%s\n' "$peers" | grep -F "$name"; then echo "CON-11: pnpm peers check names $name"; exit 1; fi ;;
  *) printf '%s\n' "$peers"; echo "CON-11: pnpm peers check printed no peer report"; exit 1 ;;
esac
# CON-42: the Bootstrap app runs Bootstrap 5.3, the host PRD-T11 names
case $(field "$PWD/bootstrap/node_modules/bootstrap/package.json" .version) in
  5.3.*) ;;
  *) echo "CON-42: the Bootstrap app does not install a Bootstrap 5.3 release"; exit 1 ;;
esac

# Each app's production build (it also writes SvelteKit's generated tsconfig, which the type check extends), then its
# type check (CON-09, CON-25, CON-36). The first app holds the guides' pages, which an adopter's own check may refuse for
# a warning; the plain app shows a rule Svelte warns of (CON-46)
for app in . plain bootstrap; do
  level="--threshold error"; [ "$app" = . ] && level=--fail-on-warnings
  (cd "$app" && node_modules/.bin/vite build && node_modules/.bin/svelte-check --tsconfig ./tsconfig.json $level)
done

# CON-27 and CON-38: no Tailwind output in the plain and Bootstrap apps' client CSS; CON-44 and CON-47: no app's own
# rules in another's (the Bootstrap app's compiled Bootstrap and `.app td`, the plain app's `.global-hook`). Each mark
# is first found in its own app's build, Tailwind's two in the Tailwind 4 app's, so a mark that changed cannot pass
css() { find "$1/.svelte-kit/output/client" -name '*.css' -exec cat {} +; }
found() { css "$1" | grep -F -q -- "$2" || { echo "consumer.sh: the $1 app's CSS lacks its own mark $2"; exit 1; }; }
found . '@layer theme'
found . '--tw-'
for app in plain bootstrap; do
  if css "$app" | grep -E -q '@layer theme|--tw-'; then echo "CON-27/CON-38: $app's CSS holds Tailwind's output"; exit 1; fi
done
for mark in '--bs-blue:#0d6efd' '.app td'; do
  found bootstrap "$mark"
  for app in . plain; do
    if css "$app" | grep -F -q -- "$mark"; then echo "CON-44: $app's CSS holds the Bootstrap app's $mark"; exit 1; fi
  done
done
found plain .global-hook
for app in . bootstrap; do
  if css "$app" | grep -F -q .global-hook; then echo "CON-47: $app's CSS holds the plain app's .global-hook"; exit 1; fi
done

# CON-30's control: the plain app without its style-src-attr allowance, with /second and /canary, built
mkdir plain-control
cp -R plain/package.json plain/vite.config.js plain/tsconfig.json plain/src plain/static plain-control/
perl -0pi -e 's/\n[ \t]*"style-src-attr": \[[^\]]*\],//' plain-control/vite.config.js
if grep -q '"style-src-attr"' plain-control/vite.config.js; then echo "CON-30: the control keeps its allowance"; exit 1; fi
mkdir plain-control/src/routes/second plain-control/src/routes/canary
printf '<h1>Second</h1>\n' > plain-control/src/routes/second/+page.svelte
printf '<h1>Canary</h1>\n<p style="color: red">A planted inline style</p>\n' > plain-control/src/routes/canary/+page.svelte
(cd plain-control && ../plain/node_modules/.bin/vite build)

# The development servers' plants, after the production builds
grep -q 'sveltedt/styles.css' src/app.css
grep -q 'sveltedt/styles.css' plain/src/routes/+layout.svelte
sed -i.bak '/@coding_doc\/sveltedt\/styles\.css/d' src/app.css plain/src/routes/+layout.svelte
rm src/app.css.bak plain/src/routes/+layout.svelte.bak
mkdir src/routes/mismatch
printf '<script lang="ts">\n  const src = typeof window === "undefined" ? "/a.png" : "/b.png";\n</script>\n\n<img {src} alt="x" />\n' \
  > src/routes/mismatch/+page.svelte
# CON-53: the failures by cookie exist only in this copy: the committed route and the guide that shows it hold none
# (the production build above, made before the plant, has none either, which consumer.spec.ts also asks its server)
route=src/routes/connection/orders/+server.ts
[ -f "$route" ] && [ -f "$repo/docs/guides/connect-a-server.md" ]
if grep -l sdt-fail "$route" "$repo/docs/guides/connect-a-server.md"; then
  echo "CON-53: the file above holds sdt-fail"
  exit 1
fi
grep -q '^export const GET: RequestHandler = ({ url }) => {$' "$route"
perl -0pi -e 's/^export const GET: RequestHandler = \(\{ url \}\) => \{\n/export const GET: RequestHandler = ({ url, request }) => {
  const fail = \/(?:^|;\\s*)sdt-fail=(\\w+)\/.exec(request.headers.get("cookie") ?? "")?.[1];
  if (fail === "status") return new Response("sdt-secret-body", { status: 500 });
  if (fail === "text")
    return new Response("sdt-secret-body", { headers: { "content-type": "text\/plain" } });
  if (fail === "null") return json(null);
/m' "$route"
grep -q sdt-fail "$route"
# The mark playwright.config.ts looks for: only a run that reached the end leaves it
touch .ready
echo "consumer.sh: $dir is ready"
