# 001: Quality tooling

Library-first evaluations (method section 8) for the repository's own checks. Facts were read on 2026-11-17 from the
pages named, or measured with the command named.

**2026-12-01 (owner, the streamlining plan):** the gate now calls the standard tools directly and keeps wrappers only
for its own checks (gates.md). The hooks are optional and checked by nobody; the licence check is
dependency-review's allow list; the commit header rule was commitlint (below; removed 2026-12-17). The sections are kept as the record of
each choice.

**2026-12-17 (the owner's direction of 2026-12-16 to use vetted tooling, as agreed with the reviewer):** the gate is
`package.json`'s scripts calling standard tools (`pnpm gate`, `pnpm gate:push`; gates.md "What runs"). The gate's
own runner (`scripts/check-repo.ts`), its steps and its canaries are gone, and so are commitlint (with Changesets,
#1647) and the repository's supply scan. Where a section below tells of a step, a canary or a test that is gone, it
says so and names what holds the rule now.

## Hook runner

- **Need:** optional hooks a contributor turns on, run before CI runs the same checks (method section 10; companion
  G9).
- **Candidates:**
  - git's own `core.hooksPath` with our hook files;
  - husky 9 (a `prepare` script sets `core.hooksPath`);
  - lefthook 2 and simple-git-hooks 2 (both install from a `postinstall` script).
- **Decision:** `core.hooksPath`, no runner.
  - A contributor turns the hooks on with `git config core.hooksPath .githooks`; nothing checks that they are on.
    `.githooks/pre-commit` runs gitleaks over the staged change and Prettier over the staged files, and
    `.githooks/commit-msg` runs gitleaks over the message, each directly.
  - Until 2026-12-01 a setup script (`./scripts/setup`) set it and a gate step failed until it had run, and each
    hook was a two-line shim into the gate's runner; the streamlining removed both.
  - The companion already prescribes it.
  - husky only wraps the same setting.
  - lefthook and simple-git-hooks need an install-script exception that PRD-S5 forbids. pnpm blocks dependency
    build scripts by default, and lefthook's own docs say its hooks are then not installed (lefthook.dev,
    installation for Node).
- **Reopens when:** a hook needs a feature we would have to build ourselves.

## Formatter and linter

- **Need:** formatting and lint in the gate (method section 10, PRD-G3), complexity as a failing check (method
  section 5), no `eval`, `new Function` or string timers (PRD-S1).
- **Candidates:**
  - Biome 2: its Svelte parsing, formatting and linting are marked "Experimental" (biomejs.dev, language support);
  - Prettier 3 with prettier-plugin-svelte, plus ESLint 10 with eslint-plugin-svelte.
- **Decision:** Prettier formats and ESLint lints; ESLint carries no formatting rule.
  - Prettier reads `.editorconfig` (prettier.io, configuration), so editors and the formatter share one file.
  - Prettier's config is the `prettier` key of the root `package.json`. `prettier --check .` uses Prettier's own
    lookup, so a Prettier config file or an `.editorconfig` added in a folder applies to that folder; review reads
    such a file. (Until 2026-12-01 the gate fixed the config to the root and refused a stray file by its file
    classes.)
  - ESLint's `complexity` is an error: 5 in library code (`src/lib` outside its test files; the owner's decision of
    2026-11-27, issue #278), its documented default of 20 (eslint.org, rules/complexity) everywhere else. The rule
    scores functions, those written in a component's markup included, and not `{#if}`, `{#each}` or markup outside a
    function; PRD-G2 and record 004 put logic in `.ts` and `.svelte.ts` modules, which keeps it where the rule scores
    it.
  - PRD-S1's rules (`no-eval`, `no-new-func` and typescript-eslint's `no-implied-eval`) are errors for `.ts`,
    `.svelte.ts` and `.svelte` (#276).
  - Every ban message reads `<what> (<why>): <what to write instead>` (#276; the reader is often a coding agent).
  - No test reads the `complexity` levels, plants `eval` in each file kind or checks the ban messages' form: the lint
    step and its canaries were removed on 2026-12-01, so review of a change to `eslint.config.mjs` holds them.
    `scripts/lint-bans.test.ts` plants the bans of PRD-S1's markup and THEME-07 and the import boundaries.
- **Reopens when:** Biome's Svelte support is stable and has the rules the Svelte checks need.

## Browser floor

- **Need:** PRD-E1: JavaScript APIs above the support floor (Chrome and Edge 114, Firefox 128, Safari 17, raised from
  111 and 16.4 by the owner on 2026-11-19; the check followed on 2026-12-04, #181) are flagged, and the support
  statement says the floor is covered by that check only.
- **Decision:** eslint-plugin-compat 7.0.2, recommended, with the floor in `settings.browsers` (no browserslist file
  to classify), on every `.ts` and `.svelte` file; the TypeScript scripts run on Node and raise nothing, and the
  `.mjs` and `.js` files (scripts and configuration) are not checked by it.
- **Measured limit** (eslint-plugin-compat 7.0.2, 2026-11-17): it flags `new IdleDetector()` and
  `new PaymentRequest()` in `.ts`, `.mjs` and `.svelte`, but not `navigator.share`, `showOpenFilePicker`,
  `new CloseWatcher()`, `Promise.withResolvers()` or `[].toSorted()`, even with `lintAllEsApis`. The support
  statement says so; the real-browser tests of PRD-E1 are the proof for the floor browsers.

## Stylesheet floor

- **Need:** PRD-E1: the stylesheet uses no CSS nesting and, outside `@supports`, no feature above the same floor,
  checked statically with a canary (THEME-57, #412).
- **Candidates** (fetched and measured 2026-12-04 on the shipped stylesheet and a canary of 7 features above the floor):
  - doiuse 6.0.6 (regex matching over caniuse data; its README calls the detection "quite naive"; no `@supports`
    handling): it caught nesting only, missing `position-area`, `text-wrap`, `field-sizing`, `light-dark()`,
    `@starting-style` and `interpolate-size`, and reported "partial support" for `clip-path` and multi-column
    layout in the shipped sheet. stylelint-no-unsupported-browser-features 8.1.2 wraps doiuse and adds stylelint.
  - @eslint/css 2.0.1, rule `use-baseline` (the ESLint team's; css-tree parser, web-features data): it caught all 7
    and one row of each kind (property, value, function, at-rule, selector, media condition, unit).
  - A walker of our own over @mdn/browser-compat-data: exact versions, about 200 lines of matching to maintain.
- **Decision** (owner, 2026-12-04): @eslint/css with `available: 2022`, inline configuration off. Its dependency
  entry is under postcss below. Since the tooling cut-back (2026-12-16) it runs as plain ESLint with its own
  `eslint.css.config.mjs` in `pnpm run static`; the rule itself passes a feature inside an `@supports` block that tests
  it, and the anchor-positioning parts that come with `position-area` inside its block are listed in the config.
- **Why 2022:** the rule takes a Baseline year, not versions. Baseline 2022 is what the last releases of 2022 shipped
  (Chrome 108, Edge 108, Firefox 108, Safari 16.2, from MDN's browser data), all below the floor; 2023 would admit
  Chrome 120. A test ties the year's last releases to the eslint-plugin-compat floor. The year is stricter than the
  floor, so a feature inside the floor but Baseline later (`:has()`, `@container`) needs an allow-list entry with its
  fetched versions; today the list holds `clip` (Chrome 1, Edge 12, Firefox 1, Safari 1; deprecated, so it has no
  Baseline year; MDN browser-compat-data 8.1.12, FETCHED 2026-12-04). `color-mix()` (Baseline 2023) is inside the
  floor at Chrome 111, Edge 111, Firefox 113, Safari 16.2 (MDN browser-compat-data `css.types.color.color-mix`,
  FETCHED 2026-12-05); the stylesheet uses it only in a `var()` fallback (THEME-01), which the check does not read
  (the limit below), so it needs no allow-list entry. The stripe's `:nth-child(odd of .sdt-row)` (THEME-20) is inside
  the floor at Chrome 111, Edge 111, Firefox 113, Safari 9 (MDN browser-compat-data `css.selectors.nth-child.of_syntax`,
  FETCHED 2026-12-07); the check reads only the selector's name, `nth-child`, which is older than Baseline, so it
  needs no allow-list entry either.
- **Measured limit:** only a declaration's top-level value is read: `round()`, `rcap` or `ruby` inside `calc()`, `min()`
  or a `var()` fallback pass, as do at-rule descriptors; a selector is looked up by its name only, so the `of S`
  argument of `:nth-child()` passes while `:has()` is a finding (measured 2026-12-07); a feature web-features does not
  map passes unseen. The support statement says the stylesheet check has these limits.

## Duplication

- **Need:** copy detection, a new block repeating an existing one fails (method section 5).
- **Candidates:**
  - jscpd 5 (native, MIT, no install script: `npm view jscpd` shows only optional platform packages);
  - fallow 3 (native, MIT; duplication plus complexity and dead code; its diff mode needs a base ref).
- **Decision:** jscpd over every non-test script (`.jscpd.json`: `.ts`, `.mjs` and `.js` outside tests), any clone
  fails. Svelte components are left out: jscpd 5.4.3 counts a component as several sources and names none (measured,
  2026-11-17), so a run could not prove each one analysed. Review guards duplicated markup until that is solved (issue #7, the remaining
  gate checks).
  - The scripts start at zero clones, so "no clone in them" equals "no new block repeats an existing one"
    without a base ref.
  - fallow's complexity check would repeat ESLint's (method section 5, one source).
- **Measured on jscpd 5.4.3:**
  - a file shorter than the 50-token minimum is not counted as a source; such a file cannot hold a clone;
  - `--fail-on-empty` exits 1 when no file is analysed;
  - reported paths are basenames unless `--absolute` is given.
- **Reopens when:** the repository must accept a known clone.

## pnpm settings

- **pnpm 12.19.0**, pinned in `packageManager`.
- **`pmOnFail: ignore`.** Without it pnpm 12 writes a leading boot document into `pnpm-lock.yaml` (pnpm.io,
  package_json). Measured: the same install without the setting produced a lockfile of two YAML documents. A
  two-document lockfile is invisible to GitHub's dependency graph (companion G11). The version is held by
  `packageManager` alone, an exact pnpm 12 (the build rules above are pnpm 12's); review reads a change to it.
- **No allowed build scripts; `strictDepBuilds: true`** (PRD-S5).
- **`minimumReleaseAge: 7200`** (5 days; the owner's rule for every third-party package; 3 days until 2026-12-30).
  - pnpm re-applies the age to every lockfile entry on each install (pnpm.io, settings, `trustLockfile`). It
    therefore equals Dependabot's shortest npm cooldown, so Dependabot never proposes a version pnpm refuses.
  - A security fix younger than that is listed under `minimumReleaseAgeExclude` with its GHSA id on the same line,
    and review checks it (no script reads the list). Decided in the review of this change: the cooldown guards against a poisoned release, and a security fix is
    not held back by policy.
- **`trustPolicy: no-downgrade`** in the three workspaces (2026-12-23, #1766). An install fails when a release carries
  weaker proof of its publisher (a trusted publisher, provenance) than an earlier release of the package had, as after a
  stolen token. pnpm checks every entry of the lockfile, on a frozen install too.
  - Tried on the three lockfiles (582, 107 and 40 entries): the only release refused was `chokidar@4.0.3`, in the
    root's and the consumer's, published without provenance by its usual maintainer in December 2024. Its code matches
    the tagged source. Each of the two lists it under `trustPolicyExclude` until its own lockfile no longer holds it.
  - A new refusal is looked up on the registry before it is excluded, by exact version, with the reason beside it.

## Licences

- **What ships** (the npm tarball, `dependencies`, `peerDependencies`): Apache Software Foundation Category A only.
  `pnpm run deps` (`scripts/deps.jq`, SUP-04) asserts there is no runtime dependency but `esm-env` and no peer but
  `svelte` (PRD-S5; `esm-env` since record 002).
- **Development dependencies:**
  - Category A or CC0-1.0;
  - or a Category B licence listed here by name with its package.
- **Category X**, or a licence on no list, stops the work.
- **Programs the checks only run** are outside this rule, whatever their licence: they are never linked, bundled or
  distributed, and they are not packages in the lockfile. The ASF page draws the same line: "using a GPL'ed tool
  during the build is okay, but including GPL'ed source code is not" (https://www.apache.org/legal/resolved.html).
  Today: git, Node, pnpm, gitleaks, actionlint, shellcheck and zizmor; with later checks, the browsers that
  `playwright install` downloads.

Source: apache.org/legal/resolved.html. Category B "may be, under certain conditions, included".

**The allowed list**, stated once here; `dependency-review.yml`'s `allow-licenses` is equal to it: 0BSD, Apache-2.0,
BlueOak-1.0.0, BSD-2-Clause, BSD-2-Clause-Views, BSD-3-Clause, CC-BY-4.0, CC0-1.0, ISC, MIT, MIT-0, MPL-2.0,
PSF-2.0, Python-2.0. Another
Category A licence or a listed Category B one
joins both in one commit. Measured with `pnpm licenses list` on 2026-11-17: every development dependency is one of these.
CI fails a licence pnpm cannot detect (ci.yml, since 2026-12-01; dependency-review only reports one), in the root
lockfile's packages only: `consumer/` and `windows/` keep lockfiles of their own, which that job does not install. The
list is matched by dependency-review's `allow-licenses`, which reads SPDX expressions (`MIT OR CC0-1.0`); no check
compares the two lists, so review keeps them equal.

One package is exempt from the licence check by the owner's decision, 2026-12-05: xmlbuilder, in the versions 11.0.1 and
15.1.1 only, written in `dependency-review.yml` as `allow-dependencies-licenses: pkg:npm/xmlbuilder@11.0.1,
pkg:npm/xmlbuilder@15.1.1`; `allow-licenses` is unchanged. Both reach only the Windows tests' lockfile (`windows/`,
#463): 11.0.1 through @guidepup/guidepup, dbus-native and xml2js, 15.1.1 through @guidepup/guidepup and plist. Guidepup
loads dbus-native when it is imported, on Windows too, so an override cannot drop it (READ, guidepup 0.40.0's
lib/index.js and lib/linux/Orca/OrcaClient.js). Each version's package.json and LICENSE file are MIT (READ); only
GitHub's licence scan adds `LicenseRef-scancode-unicode` to 11.0.1 (INFERRED: from Unicode-range text in its source).
The pinned dependency-review-action matches an exempt package by name, without regard to case, and ignores the version
(READ, its src/purl.ts, `purlsMatch`), so review holds the versions (the supply scan did until 2026-12-17): each
entry names an exact version, a version of that package in any tracked `pnpm-lock.yaml`, in any folder, that no entry
names is a finding, and so is a tracked lockfile of another package manager (`package-lock.json`,
`npm-shrinkwrap.json`, `yarn.lock`, `bun.lock`, `bun.lockb`).

Python-2.0 joined the list by the owner's decision, 2026-12-01, for argparse 2.0.1 (through js-yaml under
commitlint at the time; development only), matching datatables-backend's list. The Python Software Foundation License is
Category A (FETCHED, apache.org/legal/resolved.html, 2026-12-01). PSF-2.0, the same licence under the SPDX id that
argparse 3.0.4 declares (through markdown-it 15 under the link check; development only), joined by the owner's decision,
2026-12-05.

MIT-0 joined the list on 2026-12-16 under the rule above (Category A, FETCHED: apache.org/legal/resolved.html names
"MIT No Attribution (MIT-0)"), for @csstools/css-syntax-patches-for-csstree, @csstools/selector-resolve-nested and
@csstools/selector-specificity (through stylelint; development only).

BSD-2-Clause-Views joined the list by the owner's decision, 2026-11-17, for uri-js 4.4.1 (through ajv under eslint;
development only). It is BSD-2-Clause plus a disclaimer that the views are the authors' own. Category A as a variant
of "BSD (without advertising clause)" (INFERRED: the ASF page names that family's variants but not this one).

Three more joined the list by the owner's decision, 2026-11-17, all development only:

- CC-BY-4.0 (Category B, READ): caniuse-lite, through browserslist under eslint-plugin-compat; needed from the
  pull request that brings the Svelte checks on.
- MPL-2.0 (Category B, READ): lightningcss, through Vite and @tailwindcss/node, and since #627 directly, pinned
  exactly for the size probes (decision 014); needed from the first build of the component on.
- 0BSD (Category A, READ: "Zero-Clause BSD"): tslib, through an optional WebAssembly part of Vite's bundler; needed
  from the first build of the component on.

A licence on this list lets any later development tool under it pass. What keeps such a tool out of the published
package is the gate's rule that nothing ships but `esm-env` and a `svelte` peer (SUP-04; it was a `svelte` peer
alone until 002).

## Test toolchain

Development dependencies, exact versions, MIT, no install script (`allowBuilds: {}`); their advisories are the
picomatch entry below.

- **vitest 5.1.0:** runs PRD-G1 and G2 and the companion's component layer (gates.md).
- **@vitest/coverage-v8 5.1.0:** the Vitest team's V8 coverage provider, exact peer `vitest` 5.1.0; the shared test
  run measures coverage under `vitest.config.ts`'s line threshold (gates.md G4). It adds ten packages, all MIT and none with an
  install script: @babel/parser, @babel/types and @babel/helper-string-parser 7.29.14, @bcoe/v8-coverage 1.0.2,
  @vitest/istanbul-lib-coverage and @vitest/istanbul-lib-report 2.1.1, ast-v8-to-istanbul 1.0.8, js-tokens 10.0.0,
  magicast 0.5.5, tinyrainbow 3.2.0. Dependabot moves it with vitest in one group (G11).
- **ast-v8-to-istanbul:** a direct dependency from #717 until 2026-12-17, for the changed-line step's browser figure;
  removed with that step. It stays installed through @vitest/coverage-v8.
- **@vitest/eslint-plugin 1.6.28:** the Vitest team's lint rules; five are used (no test without an assertion, no
  expect without a matcher, no focused and no skipped test, and `no-restricted-vi-methods`, which bans `vi.mock` and
  `vi.doMock` (#276)), with one exception: `test/console-spy.ts` may call `vi.doMock` for esm-env's `DEV` (#213). The
  rule reads the method, not the module: review keeps that `vi.doMock` to esm-env. Since 2026-12-17 `warn-todo` is
  an error too, so a `test.todo` fails. No test plants these rules' forms or the library-internal half of record
  004's import boundaries (the blocks for library tests, the connection helper, the local data source, the package
  entries and a part's own tests): the streamlining of 2026-12-01 removed the canaries of third-party tools, so
  review keeps that configuration in `eslint.config.mjs` (#475). The other half, no path through `src/lib/` to a
  part from the site and the browser specs, is planted by the IMP-01 rows of `scripts/lint-bans.test.ts` (#611).
  The scripts' own `node:test` files are outside these rules: a skip or todo there, and a skip decided at run time
  in Vitest (`skipIf`, `runIf`, `ctx.skip()`), is held by review (CONTRIBUTING.md). Limits, each stated and not
  caught: the import ban does not read `import.meta.glob`, `vi.importActual` or a `vi` re-exported through a
  helper; `const { mock } = vi`,
  `vi.importMock` and `vi.unmock` are not banned; a test in a sub-folder of `src/lib/parts/` is under the parts' own
  block, but a `../` import of a part from there (`../Search.svelte`) holds no `parts/` and is not caught; the package
  entries are listed by hand in the files of the second import block; a file under `src/` outside `src/lib` that
  imports `../lib/parts/X` is covered by neither the library blocks nor the first block.
- **eslint-plugin-playwright 2.12.2:** Playwright's lint rules for the browser specs (GATE-14, #951); 23 are errors
  in every file under `site/browser/`: the ones that catch a missed await, a fixed wait, a forced action, a focused or
  skipped test, a one-shot read where a web-first assertion retries, and the plugin's recommended errors that had no
  finding. Two are off in `site/browser/exempt.ts` alone, which holds the two calls a few rows need (a press on an
  aria-disabled control, a wait for an effect that must not come); the files that use them, and how often, are a
  fixed list in `scripts/lint-bans.test.ts`. Left out: `no-conditional-in-test` (an engine limit returns early, data
  rows branch) and `expect-expect` (rows assert through helpers). MIT, one maintainer, published from GitHub Actions
  with provenance, no install script; it adds globals 17.15.0 (MIT, no install script) beside the two existing copies.
  Exit cost: one config block and its tests. Dependabot moves it in the default groups.

## Component toolchain (build 1a)

Development dependencies on the same terms as the test toolchain.

- **vite 8.3.8, jsdom 31.0.1, tailwindcss 4.3.5, @testing-library/svelte 5.4.2:** chosen before this build: Vite
  builds PRD-P3's size probe, Tailwind 4 is PRD-T3's, jsdom is the component layer of risk R3, and Vitest with
  Testing Library is the companion's component layer (gates.md, mutation).
- **@sveltejs/vite-plugin-svelte 7.3.1:** the Svelte team's plugin that compiles components for Vite and Vitest; the
  alternative is none (Svelte's own compiler has no Vite integration of its own).
- **@tailwindcss/vite 4.3.5:** Tailwind's own Vite integration for version 4 (the PostCSS route would add a PostCSS
  config, which the Svelte lint's settings keep out).
- **parse5 8.1.1:** `scripts/consumer.sh` reads built HTML (first for POL-03's scan of the site, removed on 2026-12-16) with the WHATWG parser that jsdom (already here)
  uses; it was in the lockfile through jsdom, so the pin adds no package. jsdom from `scripts/` would need a
  second type package and a whole DOM; a regular expression does not parse HTML as a browser does. A jsdom bump
  that needs another parse5 moves this pin with it.
- **`import.meta.main` in `site/server.ts`:** the documented way for an ES module to know it is the program's entry
  (Node 24.2 and later; "Stability: 1.0 - Early development" in the Node.js v26.13.1 documentation, read
  2026-11-18). An early-development feature may change in a minor release: when the Node pin moves, the site
  server's start is checked against that release's notes.

- **stylelint 18.2.0 and @csstools/selector-specificity 6.0.1** (MIT, exact pins, 2026-12-16): the theming rules of
  the package stylesheet (THEME-01, 04, 12, 46, 57, EXP-07) as stylelint core rules in `stylelint.config.mjs`, in
  place of the 1,900-line `scripts/check-stylesheet.ts`. THEME-12 counts specificity without pseudo-elements, which
  the core rule `selector-max-specificity` cannot do since stylelint 17 dropped `ignoreSelectors`, so a 20-line rule in
  the config counts it with stylelint's own specificity package (already in its tree: the pin adds no package).
- **postcss 8.5.33 and postcss-selector-parser 7.2.1** (MIT, exact pins): the browser specs read the example token set
  with postcss (`site/browser/tokens.ts`), and the THEME-12 rule of `stylelint.config.mjs` parses selectors with the
  selector parser. Both were in the lockfile (through eslint-plugin-svelte and vite), so the pins add no
  package and change no resolved version (6 lockfile lines, the importer block). Checked 2026-11-23 against the
  registry: released 2026-11-13 and 2026-11-12, past the cooldown. lightningcss, also in the tree, drops comments
  and has no specificity; css-tree adds two packages and its colour data lags. Values are read
  with postcss's own `list.space` and `list.comma`, so no value parser is added. Dependabot moves both in
  `npm-minor-and-patch`.

- **@eslint/css 2.0.1** (Apache-2.0, exact pin): THEME-57's floor check (Stylesheet floor above). It adds three
  packages: @eslint/css, @eslint/css-tree 4.1.5 (MIT) and mdn-data 2.38.1 (CC0-1.0); @eslint/core and
  @eslint/plugin-kit were already in the lockfile at the same versions. Checked 2026-12-04 against the registry:
  released 2026-10-15, 2026-11-30 and 2026-11-20, past the cooldown; each carries npm provenance from its project's
  release workflow (eslint/css, eslint/csstree, mdn/data); none has an install script. The css-tree objection under
  postcss stands for the values THEME-01 reads: @eslint/css-tree is only the parser inside `use-baseline`, and every
  other stylesheet check reads postcss. Leaving it costs only `eslint.css.config.mjs`.
  Dependabot moves it in `npm-minor-and-patch`.

- **@sveltejs/package 3.0.3, publint 0.3.25 and @arethetypeswrong/cli 0.18.5** (MIT, exact pins): `scripts/pack.sh`
  (PKG-01 to 05 and 07) builds `src/lib` with `svelte-package`, packs with `pnpm pack` and reads the tarball; publint
  and attw run on it. 60 packages are added to the lockfile, none removed or re-resolved; every licence is on the allow
  list. Docs read 2026-11-23: the Svelte packaging guide (`.ts` files are imported with a `.js` ending; `files` takes
  `!dist/**/*.test.*`), the attw README (`--pack` uses npm only, so the pnpm tarball is passed as a path) and publint's
  `--help` (a tarball path is accepted). Measured the same day: svelte-package leaves `.ts` specifiers inside `.svelte`
  files, so the two components import with `.js` and PKG-07 keeps it so; publint passes a package whose consumer build
  fails on that. Amended 2026-12-23 (#1781): `rewriteRelativeImportExtensions` in tsconfig.json makes svelte-package
  write a `.ts` ending as `.js`, so the local data source's query files import each other with `.ts` and plain Node
  loads them from source (LOCAL-07); the other files keep `.js`. attw runs with the `esm-only` profile (the package is ESM only), without `./styles.css`
  (a CSS file is not a module) and with `internal-resolution-error` ignored (node16 on the `.svelte` re-exports;
  Svelte consumers resolve with `bundler`, green); CON-04 proves the types for a real consumer.
  Amended 2026-12-05 (#482): attw is removed with its 46 lockfile packages. The owner had taken it out of PRD-K2 on
  2026-11-17 for the consumer's type check, and that check now reaches every path attw read: the consumer imports
  `./query` too (CON-09). PKG-05, the `./styles.css` export, joins PKG-01, which now states every `exports` path in
  one table.
  The repository's own `exports` stay at `src/lib` for the site's workspace link; the dist exports are
  `publishConfig.exports`, which pnpm (not npm) replaces when it packs, so every statement reads the tarball and the
  release publishes that tarball (#171). The Svelte peer was `^5.20.0`: the Svelte changelog's `## 5.20.0` lists
  "feat: SSR-safe ID generation with `$props.id()` (#15185)", which the table's ids need. Amended 2026-12-02 (owner,
  #304): it is `^5.57.1`, because no CI run could hold 5.20.0 (SvelteKit 3.4.0 needs 5.57.1) and Svelte releases up to
  5.55.6 carry known SSR advisories; the consumer pins `svelte` at that floor and CON-16 keeps the two equal.
  Amended 2026-12-15 (owner): it is `^5.59.2`, past two advisories Svelte published on 2026-11-25 for 5.59.1 and
  earlier (GHSA-p965-6jxv-r66x, GHSA-6mgr-mcq2-29qx).
  Dependabot's `/consumer` entry therefore ignores `svelte`, which stops its security updates there too:
  a Svelte alert in `consumer/` is fixed by raising the peer floor, which moves the pin with it.

- **@sveltejs/kit 3.4.0 and @sveltejs/adapter-node 6.0.5** (MIT, exact pins, `consumer/package.json` only; nothing
  ships): the consumer project (CON statements of `spec/package.md`) is a SvelteKit app built for Node, installed with
  its own lockfile and settings (`spec/release.md`, section 1). Both are the latest releases past the 3-day cooldown on 2026-11-23 (Kit
  published 2026-11-18); the rest of its tree is the root's pins (vite 8.3.8, vite-plugin-svelte 7.3.1, svelte 5.57.3,
  since 2026-12-02 the peer floor 5.57.1 (CON-16), typescript 6.0.3, svelte-check 4.7.8); Kit's peers (`svelte ^5.57.1`, `vite ^8.0.12`) are met. A scratch install
  resolved 56 packages, 71 MB, every licence on the allow list. Measured the same day with this tree: in nonce mode
  Kit sends exactly the header CON-04 states and its route announcer style hashes to the hash CON-04 names; Kit 3 reads
  its options from `vite.config.js` (a `kit:` namespace is an error) and writes the generated tsconfig under
  `node_modules/$app/tsconfig.json`.

- **yaml 2.9.1** (ISC, exact pin, no dependencies, its own types; owner's approval 2026-12-02): taken for the
  supply scan (removed 2026-12-17), which read the workflows as YAML 1.2 with unique keys, with the parser GitHub's own `@actions/workflow-parser` uses; a misread file in a
  supply-chain check would be a false pass, so no hand parser. js-yaml 4.3.2, then in the tree through commitlint,
  would need `@types/js-yaml` and is not the parser GitHub's tooling uses. Today the budget calibration spec reads
  its record with it. Measured 2026-12-02: the pin adds one package
  and re-keys vite's optional `yaml` peer in its dependants (59 lockfile lines). Since #474, zizmor in CI
  (`--strict-collection .`: the workflows, every action and the Dependabot file) is the only reader of what
  the scan handed over: SHA pins (`unpinned-uses`) and Dependabot's cooldown (`dependabot-cooldown`, 7 days,
  `.github/zizmor.yml`); `pnpm run suppressions` refuses an inline zizmor ignore comment (for any audit since
  2026-12-18, #1212; before, for either audit or `excessive-permissions`), and any tracked file that `.gitignore`
  hides, which zizmor would skip; a change to `.github/zizmor.yml` (an audit disabled or given an `ignore` list) is
  held by review. As a standard tool it is judged by its exit code, with no canaries (G1), and is not in `pnpm gate`.
  MEASURED with 1.32.0 on planted copies: an action `@v4` fails (exit 14); a top-level `contents`, `id-token`,
  `pull-requests` or `issues` write that a job without `permissions` of its own inherits fails (14) in a workflow of
  two jobs, but passes (0) when that job is the workflow's only one, so review judges the grant each job inherits (the
  supply scan did until 2026-12-17); a job under no top-level block fails (13); `default-days: 6` fails (13); a
  Dependabot file that breaks its schema fails under `--strict-collection` (1) and passes without it.

## Real-browser toolchain (build 2a)

- **@playwright/test 1.65.1** (Apache-2.0, exact pin; with playwright and playwright-core 1.65.1, Apache-2.0, no install
  script): runs the real-browser layer against the built test site in Chromium, Firefox and WebKit
  (`pnpm run test:browser`). Vitest browser mode was left: it injects inline code into the page under test, which the strict
  policy of PRD-S1 refuses on the very page the tests read; Playwright's component testing was left as well (its own
  bundler, not the site's build that POL-04 proves).
- **The browsers** come, locally, from `playwright install`, from Playwright's download hosts over TLS with no hash pinned by
  this repository: they are programs the checks run (Licences, above). A Playwright bump changes them, so its pull
  request is read with the release notes. In CI the browser job uses Playwright's image, pinned by digest.

## Accepted advisories

- **GHSA-fc5q-39xc-vjpf** (picomatch <= 4.0.7, ReDoS from a crafted glob pattern, high, no fixed version), reached
  through typescript-eslint (typescript-estree, tinyglobby, fdir) and svelte-check (fdir); development only. Owner's
  decision, 2026-11-17: allowed by its id in `dependency-review.yml`. Why, measured on 2026-11-17 with svelte-check
  4.7.8: no pattern reaches the vulnerable picomatch 4.0.7 that dependency-review reports. Through typescript-eslint,
  `allowDefaultProject` goes to minimatch. Through svelte-check, the installed fdir and picomatch are never run:
  svelte-check bundles its own fdir and picomatch 4.0.3 (found by comparing with the published versions), inside the
  advisory's range and NOT visible to dependency-review, and that copy is only loaded: no glob call exists in it and
  all its file filters are predicates. Patterns reach prettier's bundled picomatch 2.3.2 only from a Prettier config
  file in the tree, which a pull request can add in any folder. The effect is at most a hung gate, which a pull
  request can already cause. A svelte-check bump re-opens this claim: before it merges, the bundled picomatch is
  instrumented again and svelte-check run with extglob patterns in tsconfig.json's include and exclude.
  Measured on 2026-11-18 with vite 8.3.8 and vitest 5.1.0: vite, vitest and their plugins run the vulnerable
  picomatch 4.0.7 itself, with no vendored copy. Every pattern that reaches it in our set-up comes from vite's and
  vitest's fixed defaults or from our own tracked config; `import.meta.glob` turns extglobs off, Tailwind's `@source`
  is scanned in Rust, and a package's `sideEffects` patterns never reach picomatch in vite 8. Only a pull request
  that writes an extglob into a Vite, Vitest or Svelte config and adds a matching file name can slow it down; the
  effect is at most a hung test step, bounded by the job timeout, which that pull request can already cause. How it
  was measured: a module hook that replaced `picomatch` with a wrapper logging every pattern, its `noextglob` flag,
  its caller and any match slower than 50 ms, run with a test run, the site build and the dev server. Not run under
  it, and inferred to take their patterns from the same tracked config: coverage (its include is the gate's fixed
  `src/**/*.{ts,svelte}`, no extglob), a mutation runner once it is added, and vite's server-side resolve paths. A
  bump of vite, vitest, @sveltejs/vite-plugin-svelte or @tailwindcss/vite re-opens this claim: before it merges,
  picomatch is logged again the same way.
- **Covers** every path that brings in an affected picomatch (<= 4.0.7): a pull request that adds such a path to
  `pnpm-lock.yaml` is a ruling request. A runtime path cannot merge: the gate fails any runtime dependency but a
  `svelte` peer.
- **Removed when** no picomatch at or below 4.0.7 is left in `pnpm-lock.yaml` (`pnpm why picomatch`), or a fixed
  version is released: the commit that moves the lockfile removes the id from `dependency-review.yml` and this entry.

- **GHSA-g3hv-75wg-m249** (minimatch >= 7.0.0 < 11.0.1, denial of service from a crafted glob pattern, moderate) and
  **GHSA-c859-jr93-m5j4** (minimatch >= 7.4.0 <= 11.0.7, `minimatch.escape()` output matches more or less than its
  input, moderate), reached through typedoc 0.28.20 (the API reference, decision 005), which asks for `^10.2.5` and
  resolves 10.2.6; development only. Owner's decision, 2026-12-03: allowed by their ids in `dependency-review.yml`.
  Why, measured on 2026-12-03: no fixed 10.x exists, and the override to 11.0.8 used for Stryker breaks TypeDoc
  (`mini.matchOne is not a function`); TypeDoc matches only the globs of `scripts/check-reference.ts`'s fixed options
  and its own defaults, never outside input, and its code calls no `escape()`. Removal: when typedoc resolves a fixed
  minimatch; Dependabot's `typedoc` group shows it.

## Overrides

Two, both for `@stryker-mutator/core` 10.2.0 (the mutation run, #136), set in `pnpm-workspace.yaml`:

- `@stryker-mutator/core>minimatch` to 11.0.25 (core asks for `~10.2.4`): GHSA-g3hv-75wg-m249, fixed in 11.0.1,
  GHSA-cf2h-pxjq-68xw (quadratic compile time for long wildcard patterns, 11.0.0 to 11.0.6), fixed in 11.0.7,
  GHSA-c859-jr93-m5j4 (`minimatch.escape()` output matches more or less than its input, up to 11.0.7), fixed in
  11.0.8, GHSA-3924-r96c-gp9w (a proto key bypasses the shared matcher cache's key weighting, 11.0.6 to 11.0.9,
  low), fixed in 11.0.10, and GHSA-p9q2-3w37-w9wr (a crafted pattern takes very long to compile, 11.0.0 to 11.0.24,
  moderate), fixed in 11.0.25. 11.0.25 was published 2026-12-25 and taken five days later; the rest of the tree
  (ESLint, typescript-estree) resolves it too.
- `typed-rest-client>qs` to 6.16.1 (typed-rest-client 2.3.1 pins 6.15.1): GHSA-q8mj-m7cp-5q26, GHSA-x5fp-wj9c-mxmx,
  GHSA-4mjr-xmp4-gh2g and GHSA-6pq8-jhm2-2vcw, all fixed by 6.16.1 (published 2026-10-14).

Why: without them `pnpm audit` reports 7 advisories added by the two packages (6 moderate, 1 high), and
dependency-review fails on any. Measured 2026-11-22, with minimatch at 11.0.1: a whole-`src` Stryker run (668 mutants
keyed by file, position, mutator and replacement) gives the same status for every mutant with and without the
overrides, and `pnpm audit` after them reports no known vulnerabilities. The moves to 11.0.8, 11.0.10 and 11.0.25 were
not measured again.
Neither package is reached by the run's use: minimatch matches the `mutate` globs, qs belongs to the dashboard
reporter, which the run does not use.

Removal: when `@stryker-mutator/core` no longer resolves a vulnerable minimatch or qs; Dependabot's `stryker` group
shows it. The earlier override (minimatch 11.0.8 under typescript-estree) came out with typescript-eslint 8.73.0.

## Pinned programs

- **zizmor runs online** (since 2026-12-17, agreed with the reviewer; before, `--offline`): CI passes the job's
  read-only workflow token, so its online audits run too: does a pinned SHA belong to the action's repository and to
  the tag its comment names (`impostor-commit`, `ref-version-mismatch`), and is the action known to be vulnerable
  (`known-vulnerable-actions`), among them. One run makes about 60 API requests (MEASURED 2026-12-17, zizmor 1.33.1
  debug log), against the workflow token's 1,000 an hour per repository.
- **The `scripts/<name>.version` pins** (actionlint, zizmor, gitleaks) are not watched by Dependabot. A maintainer
  moves one by hand, in a `build:` commit that changes the version and its sha256 lines together, when a release
  is at least 7 days old (the actions' cooldown) or at once for a security fix. A zizmor bump re-runs it over the real
  files first: 1.33.1 (MEASURED 2026-12-06) also holds `semver-*-days` to `dependabot-cooldown`'s `days`, so the npm
  entries' `semver-patch-days: 5` (equal to pnpm's `minimumReleaseAge`) fail at `days: 7`, which 1.32.0 reads from
  `default-days` alone; that bump sets `days` to the shortest delay the file keeps, or the file changes.

## Commit messages

- **Need:** the changelog is generated from commit messages (method section 7, PRD-K3).
- **Candidates:**
  - commitlint 21 with its conventional config (8 direct dependencies; body lines over 100 characters are errors,
    which Dependabot's bodies exceed);
  - a header rule in the gate's runner.
- **Decision:** the header rule. The allowed types are listed once, in `TYPES` in `scripts/check-repo.ts`; a
  header of the wrong shape is refused with that list. No document copies the list.
- **Reopens when:** the release workflow's changelog generator is chosen; its parser then sets the rule, and a
  test proves that the types its configuration knows equal `TYPES`.
- **2026-12-01:** reopened by the owner's streamlining plan: commitlint 21 with `@commitlint/config-conventional`
  (`commitlint.config.mjs`) replaces the header rule and its ~175 lines; the body and footer line limits are off,
  so Dependabot's bodies pass, and `subject-case` is off, as the header rule had none. Cost: 83 packages in the
  lockfile, development only.
- **2026-12-17:** commitlint removed: the release notes come from changesets (owner, 2026-12-17; #1647), so nothing
  reads commit headers. The conventional form stays a habit (CONTRIBUTING.md).

## Reuse check against ontoprism

The owner's public repository github.com/hniedner/ontoprism (Apache-2.0) was read at its `main` (`e4f05c25`):
`frontend/eslint.config.js`, `frontend/vite.config.ts`, `frontend/vitest-setup-client.ts`,
`frontend/playwright.config.ts`, `.github/dependabot.yml` and the `web-tests` job of `.github/workflows/ci.yml`.

**Taken now:**

- Dependabot's `commit-message.prefix` per ecosystem (`ci` for GitHub Actions, `build` for npm), with
  `include: scope` (then for the `commits` step, gone; the headers stay conventional by habit);
- `no-undef` off for TypeScript files, as typescript-eslint advises (`eslint.config.mjs`);
- with the Svelte lint: the Svelte block with `projectService`, `extraFileExtensions: ['.svelte']` and the
  TypeScript parser.

**To take with the layer that needs it:**

- with the first component test (taken in build 1a): `expect.requireAssertions: true` in `vitest.config.ts`
  (method section 4), `resolve.conditions: ['browser']`, and a setup file with `cleanup()`
  after each test;
- with the real-browser tests: Playwright's `forbidOnly` in CI, and a `webServer` that builds the site and serves it.

**Left, with the reason:**

- The split into a Node and a jsdom project: the site server's test file names the Node environment in its first
  line (`// @vitest-environment node`).
- The jest-dom matchers: the tests assert with Vitest's own `expect`.
- ESLint ignores read from `.gitignore`: `eslint.config.mjs` lists its own ignores.
- The `globals` package: a hand list is enough.
- Cooldowns of 14 and 7 days: the companion's G11 values and the release age of the pnpm settings above stand.
- Playwright retries in CI: a flaky test is a defect to find, not to retry.
- Chromium only in CI: the method requires Chromium, Firefox and WebKit.
