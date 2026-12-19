# Notes for coding agents

SvelteDT is a data table component for Svelte 5, built test-first: the component in `src/lib/`, a test
site that uses it in `site/`. Its styling is one stylesheet with prefixed tokens: every class in
`src/lib` is `sdt` or an `sdt-*` class.

- **The rules:** [the engineering method](docs/engineering/method.md) binds every change; [the companion](docs/engineering/gates.md)
  says how each check works. Read them before planning a change.
- **The gate:** `pnpm gate` (package.json's scripts, in order, stopping at the first failure); `pnpm gate:push`
  is the same without the browser specs. Report what it printed as it is; a command that could not run is a failure.
- **The package name** is `@coding_doc/sveltedt` (npm refused the bare name).
- **Order of work:** an issue, then tests, then code (method section 2). Do not build what no issue asks for. The
  spec files (retired 2026-12-17) and the product requirements (retired at 1.0.0) are history and bind nothing; the
  issue and the tests bind. Keep a test's `// @spec("ID")` comment and a PRD id in its title when you change the
  test (the id is its name in the accessibility statement and the release review).
- **Commits:** one change per commit with its tests; never a failing test in a commit; never skip a hook; merge
  commits only (method sections 2 and 10).
- **Public repository:** synthetic data only; no secret, private name, host or path in any file or commit
  (method section 9).
- **Contributing:** see [CONTRIBUTING.md](CONTRIBUTING.md).
