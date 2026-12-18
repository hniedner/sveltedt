# PRD-S5 and SUP-04 of spec/release.md, over package.json: development dependencies are exact versions; what ships is
# `esm-env`, with the range the installed Svelte declares for it, and the `svelte` peer, nothing else.
#   jq -r --slurpfile svelte node_modules/svelte/package.json -f scripts/deps.jq package.json   (pnpm run deps)
# Prints one line and exits 0, or prints each problem and exits 1.
($svelte[0].dependencies["esm-env"]
  // ("node_modules/svelte/package.json declares no esm-env: install first\n" | halt_error(1))) as $range
| . as $pkg
| [ ($pkg.devDependencies // {} | to_entries[]
      | select(.value | test("^[0-9]+\\.[0-9]+\\.[0-9]+$") | not)
      | "devDependencies: \(.key) is \"\(.value)\", not an exact version"),
    (if ($pkg.dependencies // {}) == {"esm-env": $range} then empty
     else "dependencies: must be esm-env \"\($range)\" alone (the range Svelte declares), not \($pkg.dependencies // {} | tojson)"
     end),
    (if ($pkg.peerDependencies // {} | keys) == ["svelte"] then empty
     else "peerDependencies: must be svelte alone, not \($pkg.peerDependencies // {} | keys | tojson)"
     end),
    ("optionalDependencies", "bundleDependencies", "bundledDependencies"
      | select(. as $k | $pkg | has($k))
      | "\(.) would ship; only esm-env and the svelte peer may")
  ] as $problems
| if $problems == [] then
    "deps: \($pkg.devDependencies | length) exact development dependencies; esm-env and the svelte peer ship"
  else
    ($problems | join("\n") + "\n" | halt_error(1))
  end
