#!/bin/sh
# The inline suppressions this repository refuses (CONTRIBUTING.md, "Inline suppressions"), over the tracked files.
# Each search fails the run on a match, and also when git cannot run: `git grep` exits 1 for no match and 128 for its
# own error, which a bare `!` would read as a pass.
status=0

# refuse <git grep arguments>: prints the matches; a match or a git error fails the run
refuse() {
  git grep "$@"
  case $? in
    0) status=1 ;;
    1) ;;
    *)
      echo "suppressions: git grep could not run" >&2
      status=2
      ;;
  esac
}

# Comments that turn a check off in code files: Svelte's and TypeScript's, jscpd's, Prettier's and the coverage hints
refuse -nE 'svelte-ignore|@ts-(expect-error|nocheck)|jscpd:ignore|prettier-ignore|(istanbul|[cv]8|node:coverage)[[:space:]]+ignore' \
  -- '*.ts' '*.js' '*.mjs' '*.svelte' '*.css'
# Prettier's ignore comment in the other formats it checks
refuse -nE '<!--[[:space:]]*prettier-ignore|#[[:space:]]*prettier-ignore' -- '*.md' '*.html' '*.yml' '*.yaml'
# A merge conflict's markers left in a file
refuse -nIE '^(<{7}|>{7})( |$)'
# zizmor's inline ignore comment, for any audit; `.github/zizmor.yml` is held by review
refuse -nE 'zizmor:[[:space:]]*ignore' -- '*.yml' '*.yaml'

# A tracked file that .gitignore hides, which zizmor skips
if hidden=$(git ls-files -ci --exclude-standard); then
  if [ -n "$hidden" ]; then
    echo "$hidden"
    status=1
  fi
else
  echo "suppressions: git ls-files could not run" >&2
  status=2
fi

exit "$status"
