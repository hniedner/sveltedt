COMPANION to the engineering method ([`method.md`](method.md)), APPROVED by the owner 2026-11-17 11:04 as binding with it, streamlined 2026-12-01; changes only by an owner decision.

# Gates and public intake: the detail behind the method

The method states each rule; this file says how each check works. Sections G3, G5, G7 and G12 were removed; the
others keep their numbers. Facts marked *(fetched)* were read from the named page on 2026-11-17.

**What runs.** `pnpm gate` = the release-summary and release-list check (`node scripts/release-version.ts --since
$(git merge-base origin/main HEAD)`, REL-09 and REL-10, over the same range as CI's pull-request run; `pnpm gate:push`
starts with it too), then `pnpm run static` (Prettier, ESLint, tsc over `scripts/`, svelte-check, jscpd, and the
gate's own `node:test` files, among them the document checks DOC-01 to DOC-06 and REF-01 to REF-06; their
`scripts/no-skip.ts` reporter makes a skipped or todo test a finding, since node exits 0 on one) followed by
`node scripts/check-repo.ts all`, whose steps are `dependencies`, `supply`, `site`, `inline`, `stylesheet`,
`classes`, `package`, `size`, `consumer`, `test`, `trace`, `diff-coverage` and `browser`, in
that order, stopping at the first that does not pass. `node scripts/check-repo.ts <step>...` runs the named steps; five
steps run only when named, in CI: `chromium`, `firefox` and `webkit` (the browser specs in one engine each, a job each,
`webkit` also on macOS) and `branded` (in Google Chrome), since `browser` already runs the three engines on a
maintainer's machine, which need not have Chrome; and `budget` (PRD-P2's and PRD-P4's time budgets and PRD-P4's memory
test), the first with no local twin: its budgets hold only on CI's runner class (PRD-G3), so run on a laptop it
informs, and a red there on a slow machine means nothing. CI runs the same commands plus the secret scan, commitlint,
actionlint and zizmor (G10); its release check takes the pull request's base or main before the push as the range.

## G1. Our own checks

A standard tool is judged by its exit code. A check of our own (`scripts/check-*.ts`, `trace.ts`,
`diff-coverage.ts`) has:
- **proof that it read something**: files, pages or tests read are counted, and none when some are expected is
  *could not check*;
- **distinct exit codes**: 0 pass, 1 finding, 2 crash or bad input, 3 could not check;
- **could not check blocks** exactly like a finding, and it is reported under its own name, never as pass;
- four non-blocking states, each exiting 0 and printed under its own name, never as pass: G6's *not yet tested*,
  *held by review* and *PRD musts no statement traces*, and *not applicable*, with its reason, when nothing of the
  step's kind is present (no site, no stylesheet yet, nothing under `src/` to judge);
- **a planted canary** where a PRD statement asks for one: the inline-script scan (PRD-W4), the stylesheet scans
  (PRD-E1 and the theming statements), the class scan (THEME-08), the API report's CSS section (REF-06) and the
  workflow and settings scan (SUP-01, SUP-03 and SUP-06 to SUP-10 of `spec/release.md`); the diff-coverage reader
  also reads a planted report first, with a planted browser figure through the real converter, which must cover one
  of the two lines the report misses and leave the other; the size step (SIZE-01, SIZE-03 and SIZE-04 of
  `spec/package.md`) builds its planted probes and measures its planted stylesheet rules with every run.

**The size step.** `check-size.ts` holds the packed package to PRD-P3's and PRD-P5's budgets; a run that builds the
probes writes `reports/size/size.json`, which CI keeps with the other reports, and prints each figure, its budget and
its headroom. A figure over its budget stops the work and goes to the owner; no one raises a budget alone. A pull
request that moves Vite, Rolldown or Lightning CSS fails SIZE-02 until it re-bases: it records the new versions in
`check-size.ts` and writes the old and new figures in its text (decision record 014).

Each check has its own tests showing it refuse every failure listed in its section.

**No litter (#370).** `check-repo.ts` and the script tests in `static` (through `scripts/no-litter.ts`) run with
`TMPDIR` set to a new folder of their own. An entry left in it when the run ends is a finding (`FINDING litter:`, the
names listed), and the folder is removed either way, so even a killed child leaves nothing behind (a Ctrl-C of
`check-repo.ts` itself leaves its `sdt-` folder; the wrapper waits for its command and still removes it). Two shared caches
are not litter: Node's `node-compile-cache` and Playwright's `playwright-transform-cache-<uid>`; nor is `.ses`, which
a branded browser writes there on Linux. Node code and every
child see the folder; native code on macOS (the browsers) writes to its own temp folder, so browser files are judged
only on Linux, in CI.

## G2. Secret scan

- Pinned gitleaks (`scripts/gitleaks.version`, installed by checksum in CI), with `scripts/gitleaks.toml`. Gitleaks is
  MIT-licensed *(fetched, github.com/gitleaks/gitleaks)*.
- CI, job `static`: `gitleaks git` over the pull request's commits (or the pushed ones on main), then `gitleaks stdin`
  over their messages, because the git scan has missed a token in a message body (measured). Merge commits are
  scanned against their first parent, so a conflict resolution is read. The step first asserts that `git rev-list
  --count` of the range is above 0, so a wrong range cannot scan nothing and pass, and that no `.gitleaksignore`
  exists; `--ignore-gitleaks-allow` makes an allow comment count for nothing.
- Optional hooks (G9): the staged change in `pre-commit`, the message in `commit-msg`.
- GitHub secret scanning and push protection are on (G13 row S1): a second net, not the gate.

## G4. `diff-coverage`

- The shared Vitest run of `test` and `trace` writes V8 coverage as an lcov report, `include` set to
  `src/**/*.{ts,svelte}` without test files, so a file no test imports is listed at 0 %. `scripts/diff-coverage.ts`
  reads it with `git diff -U0 -M` from the base of the change (a pull request's merge parent; locally the merge base
  with `origin/main`) to the working tree. A changed line is a line on the new side of a hunk, as Codecov's patch
  status and diff-cover count it; it counts when the report has data for it. At least 95 % must be covered, every
  uncovered line is named, and the changed lines without data are counted in the output. Chosen over diff-cover,
  which passes a missing file and an empty report, and over the Node tools, none of which reports *could not check*
  (evaluated 2026-11-22). The shared run refuses a Vitest config that sets coverage options, which could take a line
  out of the count.
- **The browser figure** (#717, owner 2026-12-09): a line Vitest's report gives data counts as covered when Vitest's
  run or the browser figure hits it; a line only the browser figure has is not counted, so the lines with data stay
  Vitest's. The figure comes from the step's own run: it builds a copy of the site unminified with source maps into a
  temporary folder (`site/dist`, which every other step and job measures, stays minified with no map: the `site` step
  fails a build that is not), serves it with `site/server.ts` (`SDT_SITE_DIR`), and runs the specs under
  `site/browser/` but `budget/` in the `chromium` project with `SDT_V8_DIR` set. Their `test` comes from
  `site/browser/fixture.ts`, whose `page` then writes Chromium's V8 coverage of the scripts the site's server sent;
  ESLint holds every spec to that import. `scripts/browser-coverage.ts` maps each script through its
  source map with vite's parser and ast-v8-to-istanbul (what Vitest's provider does) onto `src/`, a line's hits the
  largest of the statements starting on it, over all tests. Every test of the run must pass. The details name each
  changed line only the browser covered. CI runs the step in a job of its own, `coverage`, in Playwright's image;
  locally the step took 445 s on the #704 branch with it (MEASURED 2026-12-09, a laptop), most of it that run.
- **The development server's lines** (#726): a line behind esm-env's `DEV` runs only in a development build, which
  the site is not. The run sets `SDT_CONSUMER_SOURCE=1`, under which `scripts/consumer-serve.ts` starts the Tailwind 4
  app's development server (4175) with a config of its own: each entry of the package's `exports` resolves to its
  file under `src/lib`, so the server compiles `src/lib` and serves each module under `/@fs/<root>/src/`. The fixture
  keeps those scripts with their code (the root written `ROOT`), and each is mapped through its own inline source map.
  The installed package cannot serve: its `dist/` has no source map and other line numbers (MEASURED 2026-12-09). The
  other servers, and every other step and job, keep the packed package. The planted canary holds a development
  server's script too (`dev.json`), so the step's self-check reads that path on every run. On the #716 branch it took
  the five `DEV` lines that Vitest left uncovered (23 of 23 changed lines); the step, consumer servers included, took
  352 s locally, and the consumer spec's development-server scripts, kept per test, came to 1.3 MB on main (MEASURED
  2026-12-09, a laptop). A failed consumer test says it ran in source mode, as the browser step tests the packed package there.
- Limits, measured on 2026-11-22 and 2026-12-09. Only `src/` counts; the gate's own `scripts/` are left out. The
  browser figure is Chromium's alone (V8 coverage), the site's production build's and the Tailwind 4 app's development
  server's: a line behind `DEV` gets data only from that server, a page a test opens beyond its `page` none, nor do the
  other consumer servers (4174, 4176 to 4179). Of Vitest's lines with data,
  1678 of 1780 had browser data on the #704 branch (MEASURED 2026-12-09); the minified build gave 1415, which is why
  the copy is unminified. A line counts by the statements the source map places on it, as in Vitest's figure, so a
  statement the Svelte compiler adds and maps to a line can mark that line run; the details list every changed line
  the browser alone covered, for review. A Svelte markup line carries data only when it holds an expression or a
  block, so a change to static markup alone is *not applicable*. Locally, a new file counts once it is tracked.
- *Could not check* when a changed or added source file is missing from the report, or the report is empty; and, with
  browser specs tracked, when the copy's build fails, the run wrote no V8 coverage, a dump file cannot be read, a
  bundle the pages loaded has no source map, a development server's script has none inline, the run took
  `consumer.spec.ts` but holds no script the development server compiled from `src/` (source mode did not take), or
  the browser figure lists no file under `src/`.
  With no tracked browser spec, Vitest's figure counts alone (stricter) and the details say so.
- **The `src/lib` floor** (GATE-02 of `spec/gate.md`): the same step holds all of `src/lib` to 95 % of its lines with
  data, on every run of a pull request or a local run, whether or not the change touches `src/`; PRD-G1 asks it at
  each release, and every run is stricter. Each file with an uncovered line is named with its count; a tracked file
  under `src/lib` missing from the report is *could not check*. With no changed line under `src/` the changed-lines
  part reads *not applicable* inside the summary and the step passes or fails on the floor alone; it is *not
  applicable* as a whole only on a push (left to its pull request) or with no source file under `src/lib`. The
  planted canary must be found by both figures.

## G6. `trace`

- Reads test results, not test names (Vitest JSON; for browser specs the `browser` step reads Playwright JSON).
  Every statement has at least one test that ran and passed, except one reported as *not yet tested* or *held by
  review*.
- Marker: `// @spec("TABLE-07")`, a leading comment of the test statement it names. A malformed marker, a marker in
  any other position, two on one statement, or an id no spec holds fails.
- The results of a marker in a browser spec (`site/browser/**/*.spec.ts`) are judged by the `browser` step, in the
  job that ran Playwright, with the same marker reading: no test under the marker or a test that did not pass fails
  there, and a marked test missing in an engine is could not check. `trace` checks such a marker's id and position
  and counts it as left to the `browser` step, never as tested.
- A marker in `windows/nvda-tasks.ts`, run only by the Windows workflow, is checked the same way and counted as left
  to the Windows run, never as tested; the release run's proof of that run is REL-13 (`spec/release.md`).
- A statement that a `check-repo` step proves whole (its canary rows and its run over the repository) is named
  once, in `PROVES` (`scripts/trace.ts`): that entry is the step's marker. A statement no test marker names counts
  as *tested by a gate step* when every step that names it passed earlier in the same run; run alone, or after such
  a step was not applicable, `trace` lists it as not yet tested. The gate's own tests hold each entry to a statement
  of the spec and to a mention in its step's script (a guard against drift, not a proof that the step checks it).
  When a gate step proved a statement, the summary gives the two counts apart: tested by a marked test, tested by a
  gate step.
- The gate's own tests (`scripts/*.test.ts`, run by `pnpm run static`) are judged like Vitest's: `static`'s reporter
  `scripts/test-results.ts` writes each test's file, line and status to `reports/static/node-test.json`, with a
  fingerprint of the tracked files taken when the run starts. A marker in `scripts/` whose report is missing, or whose
  fingerprint differs from the files `trace` reads (a file edited, renamed or deleted since), is could not check: run
  `static` again. A test that passes only as an expected failure (`expectFailure`) is no pass. A marked test counts
  on its own, as any marker does: where a check-repo step proves another part of the statement (THEME-08's markup
  scan is `classes`, REL-09's range check runs in `supply`), that step fails the gate itself, but `trace` does not
  read it.
- The trace is a map of which statement has a passing proof, not a proof that the proof can fail: that is the
  author's stated break (method section 2) and review.
- *Not yet tested* means that no marker names the statement, no gate step proved it in the run and its layer is not
  review. The check exits 0 on untested statements and prints their ids under the heading `not yet tested`, never
  under pass. A skipped, failing or focused test (`.skip`, `.only`, `.todo`, `.fails`) is never this state; it fails.
- A statement runs from its `**ID**` line to the next statement or heading; one with no `- Reason:` or no `- Layer:`
  line fails, an id defined twice fails, and a line that looks like an id but is not one (`**tst-01**`) fails. A spec
  file it cannot read, or a file under `spec/` that is not a top-level `.md`, is could not check.
- A change to a statement's text is read in its diff, together with the tests that name it. A deleted test is
  caught only by review and by the statement reappearing in the *not yet tested* list. Before 1.0 a release's notes
  give the untested count; from 1.0 on a release needs every statement tested (PRD release criteria), except a
  statement whose layer is `review` alone, which the check lists under *held by review*; a marker that names it
  fails.
- *PRD musts no statement traces* lists each requirement of `docs/PRD.md` whose `- **Priority:**` is `must` and
  whose id no statement's `- Traces:` bullet names, and the PASS line counts them. Any PRD id in the bullet counts,
  a statement held by review included. The step exits 0 on the list, before 1.0 and after: a must may wait for its
  group, and release criterion 1 (no must untraced at 1.0) is checked by reading this list at the release, not by
  the step failing. It fails on what would let a must drop out of the list unseen: a requirement section
  (`#### PRD-<id>`, up to the next heading outside a code fence) with no or two priority lines, or a priority other
  than `must`, `should` or `later`; an unclosed code fence; an id defined twice; a heading that looks like a
  requirement but is not one (`### PRD-A1`, `#### PRD-A1: Title`); a Traces id the PRD does not hold. A
  `docs/PRD.md` git does not track is could not check.

## G8. `mutation` (weekly and before a release)

GATE-06 and GATE-07 of `spec/gate.md` state the run and the handling of its survivors.

- StrykerJS with the Vitest runner (`stryker.config.mjs`) mutates `src/lib/**/*.ts` and `*.svelte`, tests excluded,
  in Stryker's sandbox copy. A mutant's tests may run 1.5 times their unmutated time plus 30 s (`timeoutMS`), so a
  test slowed by the run's load rarely runs past it: a timeout counts as detected, and one caused by load would hide a
  survivor. A real infinite loop still ends as a timeout. The workflow `mutation.yml` runs it every Monday, and by
  hand before a release: on the branch of the pull request whose merge tags the release
  (`gh workflow run mutation.yml --ref <branch>`), after `main` was last merged into it, so the run tests the code of
  the release commit. Its survivors in the issue below are read before that pull request merges; a run after the
  merge comes after the tag.
- It gates nothing. The survivors (`Survived` and `NoCoverage` mutants) are written into one open issue titled
  "Mutation survivors", which each run updates and closes when none is left. Each survivor is killed by a test, or
  named equivalent with its reason in the review of the fix.
- Shards: the run is split into shards of whole files (the list in `mutation.yml`'s `shards` job), each a job of
  its own, so the run takes about as long as its largest shard: `DataTable.svelte` alone, about 31% of the tests
  the 0.13.0 run's mutants ran (119 minutes unsplit). A line range cannot split a file: Stryker mutates only nodes
  wholly inside a range, so a mutant across the cut would be in no shard. The survivors job merges the shards'
  reports; the run counts as finished only when every shard finished.
- Limits: each shard's job may take 300 minutes, twice the longest finished run (140). Stryker runs under
  `timeout --foreground` for 280 and, on its SIGTERM, writes the mutants tested so far to its incremental file
  (`--incremental`, absent on a fresh checkout, so each run still mutates everything). The survivors job then
  comments that partial list on the issue (opening it if none is open), with the number of mutants whose tests ran,
  and neither replaces its body nor closes it. A run whose `shards` job failed is red and touches no issue.
- Why not per pull request: a run of the changed lines needed its own wrapper (220 lines and 390 of tests) and job;
  the weekly run of the whole library finds the same survivors a few days later, at no cost to each change.

## G9. Git hooks (optional)

`git config core.hooksPath .githooks` turns them on in a clone. `pre-commit` runs gitleaks over the staged change
and Prettier over the staged files; `commit-msg` runs commitlint (`commitlint.config.mjs`, conventional headers of
at most 100 characters) and gitleaks over the message. Both need `pnpm install` and gitleaks on `PATH`. CI runs the
same checks over every pull request, so a clone without hooks loses nothing but time.

## G10. CI: what "full use of Actions" means

CI is on in every repo (owner, 2026-11-17 11:06). Sources, read 2026-11-17 and cited below by short name:
- *runners* docs.github.com/en/actions/reference/runners/github-hosted-runners · *limits*
  docs.github.com/en/actions/reference/limits · *secure-use* docs.github.com/en/actions/reference/security/secure-use
  · *lockfiles* docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles · *syntax*
  docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax · *caching*
  docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching · *concurrency*
  docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency ·
  *environments* docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments ·
  *actions-settings* docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository
- *codeql-default* docs.github.com/en/code-security/code-scanning/enabling-code-scanning/configuring-default-setup-for-code-scanning
  · *codeql-about* docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning-with-codeql
  · *codeql-suites* docs.github.com/en/code-security/code-scanning/managing-your-code-scanning-configuration/codeql-query-suites
- *dep-review* github.com/actions/dependency-review-action · *scorecard* github.com/ossf/scorecard-action ·
  *playwright-ci* playwright.dev/docs/ci · *playwright-docker* playwright.dev/docs/docker · *setup-uv*
  docs.astral.sh/uv/guides/integration/github
- Read 2026-12-04: *playwright-browsers* playwright.dev/docs/browsers · *runner-images*
  github.com/actions/runner-images (images/ubuntu/Ubuntu2404-Readme.md, images/macos/macos-15-arm64-Readme.md)
- *npm-tp* docs.npmjs.com/trusted-publishers · *npm-prov* docs.npmjs.com/generating-provenance-statements · *pypi-tp*
  docs.pypi.org/trusted-publishers/adding-a-publisher · *pypi-action* github.com/pypa/gh-action-pypi-publish ·
  *crates-tp* blog.rust-lang.org/2025/07/11/crates-io-development-update-2025-07

**Facts and limits.** "Use of the standard GitHub-hosted runners is free and unlimited on public repositories"; public
Linux and Windows runners have 4 CPU and 16 GB; larger runners are billed even on public repos *(fetched, runners;
docs.github.com/en/billing/concepts/product-billing/github-actions)*. 6 h per job, 35 days per run, 20 concurrent
jobs (5 macOS) on the Free plan, 256 matrix jobs, 10 GB cache per repo *(fetched, limits)*. Standard runners only, a
$0 budget, no self-hosted runners.

**Workflows in every repo.**
- `ci.yml`, on `pull_request` and on `push` to main (main's run also fills the cache that pull requests may read
  *(fetched, caching)*). Jobs:
  - `static`: the secret scan (G2), commitlint and the release-summary and release-list check
    (`release-version.ts --since`, REL-09 and REL-10) over the change's commits, actionlint and zizmor (pinned binaries,
    installed by checksum; zizmor reads the whole repository, `--strict-collection` failing a file it cannot read, and
    `.github/zizmor.yml` requires a hash pin for every action and a Dependabot cooldown of 7 days),
    `pnpm run static`, then `check-repo.ts` with every step of `all` but `browser` and `diff-coverage`. The steps'
    reports (`reports/`) are uploaded as one artifact, also when the job fails.
  - `browser`: real-browser component tests and journey tests, `check-repo.ts site <engine>`, one job for each of
    Playwright's three projects `chromium`, `firefox` and `webkit` (a matrix, each job running to its end). The step
    requires every spec in its engine and names the engine of each failure. On a pull request a second step reruns
    the spec files the pull request adds or changes in the job's engine, ten times or as often as 600 test runs
    allow, with retries off; over 300 tests it only warns, and a change to a helper, page or `src/lib` file selects
    no spec (owner 2026-12-13). The jobs run in Playwright's own image
    (`mcr.microsoft.com/playwright`, pinned by tag and digest, `--user 1001` as in its CI example) with the engines
    inside *(fetched, playwright-ci, playwright-docker)*. Its tag must equal the `@playwright/test` pin: Dependabot does
    not update an image under `container:`, so the `@playwright/test` pull request edits the tag and digest by hand,
    in each job that runs it (`browser`, `coverage`, `budget`).
  - `coverage`: `check-repo.ts site diff-coverage` (G4), in the same image: the Vitest run and the browser specs in
    Chromium against the step's own unminified copy of the site. Its reports and any failed test's trace are uploaded.
  - `branded`: `check-repo.ts site branded`, the browser specs in the stable Google Chrome that the `ubuntu-latest`
    image installs, through Playwright's `chrome` channel (PRD-E1). Edge, the same engine, is not run on its own (owner,
    2026-12-05: in 63 runs it caught nothing the other jobs missed). No container: the Playwright image has no Chrome
    and its user 1001 cannot install it *(fetched, playwright-browsers, runner-images)*. The branded channel runs
    Chrome's new headless mode, which differs from the headless shell the `chromium` project runs. The job writes the
    version to its summary. The image updates it, so a failure only here on an unchanged commit is read against the
    recorded version, not retried; it blocks merges like any finding until the spec or the component is fixed, and
    making it non-blocking is the owner's decision.
  - `webkit-macos`: `check-repo.ts site webkit` on a `macos-15` runner, the specs in Playwright's WebKit, the
    closest run to Safari that Playwright offers *(fetched, playwright-browsers)*; Playwright cannot drive real Safari,
    so WebKit stands for it (PRD-E1, owner 2026-12-04). The job writes the macOS version to its summary.
  - `budget`: `check-repo.ts site budget`, PRD-P2's time budgets (TIME-01 and TIME-02 of `spec/table.md`) and PRD-P4's
    (LOCAL-47 of `spec/local.md`, with LOCAL-48's figures at 100,000 rows, which have no budget), and PRD-P4's memory
    test (LOCAL-49 and LOCAL-50, which fail "could not check" when the heap readings do not settle or the heap figure
    lacks the arrays' storage): the specs
    under `site/browser/budget/`, with their own `playwright.budget.config.ts` (Chromium only, the site's server only,
    no trace, which would take snapshots inside the measured runs), in Playwright's image as `browser`, on the runner
    label `ubuntu-24.04`, pinned so a new image major comes only with an edit to the job and the recalibration PRD-P2
    asks for. The job writes each median, its budget and the Chromium and Svelte versions to its summary, with what
    the local source adds at 10,000 and 100,000 rows and the growth's largest distance from its formula beside the
    tolerance, and uploads every run's figures (`reports/budget/`). A red time step may be rerun once (a job rerun);
    a second red is a finding for whoever changed the code, never a reason to edit a budget, which changes only
    through its decision record.
    A red TIME-02 (a new runner label, Chromium major or Svelte minor) is not rerun: its pull request measures the
    budgets and the tolerance again in new records (`docs/decisions/016-time-budgets.md` sets the rule, which records
    017 and 019 follow).
  - `gate`: `needs:` every job above, `if: always()`; a shell step fails unless every needed job's result is
    `success` (a `failure`, `cancelled` or `skipped` job fails it). `gate` is the one `ci.yml` check the ruleset
    requires, so adding or removing a job never touches the ruleset.
- `mutation.yml`, weekly and by hand (G8): the `shards` job, with no permissions, lists the shards; each `mutation`
  job runs Stryker on one with `contents: read` and uploads its report; the `survivors` job, with `issues: write`
  only, files the survivors' issue from them and runs no dependency code.
- `dependency-review.yml`, on `pull_request`: `actions/dependency-review-action` v5, supported on public repos
  *(fetched, dep-review)*. `fail-on-severity: low` (its default); `fail-on-scopes: runtime, development`, because
  development packages run in CI and on our machines *(inferred)*; `allow-licenses` from the licence rule of method §8
  (`deny-licenses` is deprecated *(fetched, dep-review)*). No pull-request comment, so `contents: read` is enough.
  Required check `dependency-review`.
- `scorecard.yml`: the OpenSSF Scorecard action on `push` to main and a weekly `schedule` (its supported triggers;
  `pull_request` is experimental), `publish_results: true`, SARIF uploaded to code scanning. When publishing, the
  workflow has no top-level `env` or `defaults` and no workflow-level write permission, runs on Ubuntu, and its job
  uses only `actions/checkout`, `actions/upload-artifact`, `github/codeql-action/upload-sarif`,
  `ossf/scorecard-action` and `step-security/harden-runner`. Rulesets are readable with the default token, so no
  personal token is stored *(all fetched, scorecard)*. Not a merge gate, because it does not run on pull requests;
  its findings arrive as code scanning alerts and are triaged like any finding.
- CodeQL: default setup, no workflow file (G13 row C1).
- `release.yml`, on a `v*` tag (below).

**CodeQL: default setup, `extended` suite, per repo.** Languages `javascript-typescript` and `actions` (the workflow
files) in both repos, plus `python` or `rust` where the server or a component uses it. Why default, not advanced:
- every language here is analysed without our build. JS/TS and Python need none, and default setup uses build mode
  `none` for Rust *(fetched, codeql-default)*, so an advanced workflow adds no analysis we need;
- the only suite that needs advanced setup is `security-and-quality` *(fetched, codeql-suites)*; its maintainability
  queries repeat what the linters in `static` already fail on (method §5, one source);
- default setup has no workflow file to pin and update, and its whole state reads back in one call (G13 row C1).

A repo moves to advanced setup only when a spec statement needs a custom query or a build step, recorded as a
library-first decision (method §8). The ruleset's `code_scanning` rule blocks a merge while CodeQL reports an alert
at or above its threshold, while its analysis is running, or when it is not configured *(fetched, rulesets in G11)*.
Default setup scans pull requests against the default branch or a protected branch, excluding pull requests from
forks *(fetched, docs.github.com/en/code-security/concepts/code-scanning/setup-types)*. Merge protection does not
apply to Dependabot pull requests analysed by default setup *(fetched,
docs.github.com/en/code-security/concepts/code-scanning/merge-protection)*. So a Dependabot pull request can merge
without a CodeQL result, and what the rule does on a pull request from a fork is not confirmed: it is seen on the
first one.

**A matrix only where it proves something.**
- Browser engines: method §2 requires Chromium, Firefox and WebKit for real-browser tests, a matrix of one job per
  engine; it proves nothing a single job would not, but runs the engines side by side, so a pull request waits for
  the slowest engine rather than all three (#473). PRD-E1 adds the branded Chrome channel and WebKit on macOS, each a
  job of its own (above).
- Rust release targets: each prebuilt package (method §7) is built and tested on its own OS and architecture.
- `@coding_doc/sveltedt`'s Svelte peer range: its lowest and highest allowed Svelte versions, because the range is a public
  promise *(inferred)*.
- Nothing else. The server pins one Python (3.14, method §8) and the build pins one Node LTS, so a runtime-version
  matrix would test versions nobody runs. No OS matrix for JS or Python: the engines are the variable, and the server
  deploys to one OS. Mutation runs on Linux only (G8).

**Cache, concurrency, artifacts.**
- Cache: `actions/setup-node` with `cache: pnpm` (setup actions create and restore the cache themselves *(fetched,
  caching)*); `astral-sh/setup-uv` with `enable-cache: true` *(fetched, setup-uv)*; Cargo through `actions/cache`
  keyed on `hashFiles('Cargo.lock')` *(inferred)*. Entries unused for 7 days are evicted *(fetched, caching)*. The
  release workflow restores no cache, so nothing a pull request wrote can reach a published package *(inferred)*.
- Concurrency in `ci.yml` and `dependency-review.yml`: group `${{ github.workflow }}-${{
  github.event.pull_request.number || github.run_id }}` with `cancel-in-progress: true`. Only superseded runs of the
  same pull request are cancelled (a branch name would join pull requests from forks whose branches share a name);
  each push to main keeps its own run *(fetched, concurrency)*. A cancelled run leaves `gate` at *could not check*. `release.yml`:
  group `release`, `cancel-in-progress: false`, so a publish is never cut off halfway.
- Artifacts: every job uploads its reports with `actions/upload-artifact` under `if: ${{ !cancelled() }}`, so a
  failed run keeps them *(fetched pattern, playwright-ci)*: JUnit XML, coverage, the trace report, browser reports
  and traces, the mutation report. Retention stays at the default 90 days, the most a public repo
  allows *(fetched, actions-settings)*.

**Least-privilege `permissions:`.** Every workflow starts with `permissions: {}`; once any permission is named, every
other one is `none` *(fetched, syntax)*. Jobs add only:

| Job | Permissions |
|---|---|
| every `ci.yml` job but `gate` and `release`; `dependency-review` | `contents: read` |
| `ci.yml` `gate`; `mutation.yml` `shards` | none |
| `ci.yml` `release`, which calls `tag.yml`, and `tag.yml` `tag` (the tag and the release run's dispatch) | `contents: write`, `actions: write`, `checks: read` |
| `mutation.yml` `mutation` | `contents: read` |
| `mutation.yml` `survivors` (the survivors' issue) | `issues: write` |
| `windows.yml` jobs `site`, `nvda` and `contrast` | `contents: read` |
| `scorecard.yml` `analysis` | `contents: read`, `security-events: write`, `id-token: write`, `issues: read`, `pull-requests: read`, `checks: read` *(fetched, scorecard)* |
| release `build`, `site` | `contents: read` |
| release `readers` (the NVDA jobs of the release commit, REL-13) | `actions: read` |
| release `publish` | `id-token: write` |
| release `finish` (the tarball on the draft release, which it publishes, after `publish`) | `contents: write` |
| release `deploy` (the gallery to Pages) | `pages: write`, `id-token: write` |

Pull requests from forks get read-only tokens anyway *(fetched, syntax)*. No `pull_request_target` workflow at all
*(fetched advice, secure-use)*. CI holds no secrets: publishing uses OIDC.

**Actions pinned by full commit SHA.** Every `uses:` names a full SHA with its tag in a comment on the same line
(`@<sha> # v5.0.0`). Dependabot updates SHA pins, and the tag comment when it is on the same line *(fetched,
secure-use)*. The repo setting `sha_pinning_required: true` makes GitHub refuse a tag reference *(fetched,
actions-settings; G13 row A1)*. Gap: Dependabot raises no alert for a vulnerable action pinned by SHA *(fetched,
secure-use)*; the weekly `github-actions` updates and reading each bump's release notes at review cover it. Not
adopted now: the workflow lockfile `.github/workflows/actions.lock`, which "supersedes SHA pinning" *(fetched,
lockfiles)*; the pages read did not show its release status or how Dependabot updates it. Reopen when they do.

**Release workflows: trusted publishing, no stored tokens.** On a `v*` tag. Job `build` (no cache) builds, packs
and checks the package (`check-package.ts`) and uploads it; the mutation run (G8) comes before the merge that tags.
Job `publish` runs in the environment `npm`, whose required reviewer is the owner (method §1: the owner decides
releases); required reviewers are
available on public repos on every plan *(fetched, environments)*.
- npm, `@coding_doc/sveltedt`: trusted publishing over OIDC; npm CLI 11.5.1+ and Node 22.14.0+; GitHub-hosted runner; the
  workflow file name entered exactly; provenance is generated automatically for a public package from a public repo
  *(fetched, npm-tp; npm-prov)*. Afterwards the package is set to "Require two-factor authentication and disallow
  tokens". A new trusted publisher must publish within 2 days or it expires *(fetched, npm-tp)*.
- PyPI, if the server is Python and ships as a package: a trusted publisher naming owner, repo, workflow file and
  environment (the environment is "strongly recommended") *(fetched, pypi-tp)*; `pypa/gh-action-pypi-publish` with
  `id-token: write` in the publish job only, the build in a separate job; PEP 740 attestations are on by default
  *(fetched, pypi-action)*.
- crates.io, if Rust: trusted publishing from GitHub Actions with `rust-lang/crates-io-auth-action@v1` and
  `id-token: write`; the first release of a crate is published by hand *(fetched, crates-tp)*.

## G11. Supply chain, Dependabot and public intake

Sources (2026-11-17): *dbot-ecosystems* docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories
· *dbot-options* docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference ·
*dbot-optimize* docs.github.com/en/code-security/dependabot/dependabot-version-updates/optimizing-pr-creation-version-updates
· *dbot-security* docs.github.com/en/code-security/dependabot/dependabot-security-updates/customizing-dependabot-security-prs
· *dbot-actions* docs.github.com/en/code-security/dependabot/working-with-dependabot/automating-dependabot-with-github-actions
· *uv-ga* github.blog/changelog/2025-03-13-dependabot-version-updates-now-support-uv-in-general-availability ·
*rulesets* docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
· *codeowners* docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners

- Lockfiles are committed and installs are frozen: `pnpm install --frozen-lockfile`, `uv sync --frozen`,
  `cargo build --locked`.
- Dependency lifecycle scripts are off, except for an allow-list.
- **Dependabot, `.github/dependabot.yml`: version updates for every ecosystem the repo has.**

  | Ecosystem | `package-ecosystem` | Version updates | Security updates |
  |---|---|---|---|
  | npm and pnpm | `npm` (pnpm uses this value) | yes | yes *(fetched, dbot-ecosystems)* |
  | uv | `uv` | yes, generally available since 2025-03-13 *(fetched, uv-ga)* | *not confirmed*: the table row shows support marks, but its column headings did not render |
  | Cargo | `cargo` | yes | yes *(fetched, dbot-ecosystems)* |
  | GitHub Actions | `github-actions`, directory `/` | yes, SHA pins included (G10) | yes, but no alerts for SHA-pinned actions *(fetched, dbot-ecosystems; secure-use)* |
  | Docker, only if a repo has a Dockerfile | `docker` | yes | no *(fetched, dbot-ecosystems)* |

  - Weekly schedule. `open-pull-requests-limit` stays at its default of 5 *(fetched, dbot-options)*.
  - Groups per ecosystem: one for minor and patch version updates (`update-types: [minor, patch]`), and one with
    `applies-to: security-updates` *(fetched, dbot-options; dbot-security)*. A major update stays its own pull
    request, because it may break and needs its own upgrade note. npm has one more group, first because a dependency
    goes to the first group it matches *(fetched, dbot-options)*: `vitest`, for vitest and @vitest/coverage-v8 in every
    update type, majors included, since the provider pins vitest's exact version.
  - Cooldown: `default-days: 7`, `semver-major-days: 30`, `semver-minor-days: 7`, `semver-patch-days: 3` *(syntax
    fetched, dbot-optimize)*. It delays version updates only; security updates are never delayed *(fetched,
    dbot-options)*. Reason: a hijacked release is usually found and pulled within days *(inferred)*.
  - Security updates are on (G13 rows D1, D2).
  - pnpm: a `pnpm-lock.yaml` written as two YAML documents is invisible to the dependency graph, so it gets no alerts
    and no security updates *(fetched, dbot-ecosystems)*. G13 row F2 reads the dependency graph back and fails a
    repo whose packages are missing.
  - **No auto-merge.** Dependabot pull requests pass `gate` and the review like any change. Reasons, quality first:
    method §10 has every change reviewed against the method before merge, and auto-merge skips that; a patch release
    is where a hijacked package lands, and green tests do not prove it harmless; auto-merge needs a workflow holding
    `contents: write` and `pull-requests: write` *(fetched, dbot-actions)*, against least privilege. Grouping and the
    cooldown keep the load near one pull request per ecosystem per week *(inferred)*. Changing this is a method
    change for the owner.
- The dependency-review action fails a pull request that adds a vulnerable package (G10).
- `SECURITY.md` points to private vulnerability reporting (G13 row S2).
- Packages are published by trusted publishing with provenance (G10).
- **Main ruleset** (G13 row R1): pull request required; required checks `gate` and `dependency-review`; CodeQL
  results required; force push and deletion blocked; only the merge-commit method allowed. **No "require linear
  history" rule:** it "prevents collaborators from pushing merge commits", leaving only squash or rebase *(fetched,
  rulesets)*, which contradicts the merge commits of method §10.
- **CODEOWNERS** at `.github/CODEOWNERS`. GitHub looks in `.github/`, then the root, then `docs/` and uses the first
  it finds; code owners need write access *(fetched, codeowners)*. It names the owner for `*` and for `/.github/`, so
  a workflow change asks for the owner *(fetched advice, secure-use)*. While the owner is the only person with write
  access it requests review but cannot block (the ruleset needs 0 approvals, G13); raise it to blocking when a second
  maintainer joins *(inferred)*.
- Workflows from **all external contributors** need approval. The default covers only first-time contributors
  *(fetched, actions-settings)*.
- Contributed fixtures pass the synthetic-shape check: `scripts/check-synthetic.ts` reads every file git tracks under
  `test/fixtures/` and allows only reserved email domains and URL hosts, documentation and loopback IP ranges, sequence
  row ids and no absolute user path (`spec/site.md`, DATA-05 to DATA-07). `pnpm static` runs it on every change. Names
  and host names standing alone cannot be checked; review keeps them synthetic.
- Contributor sign-off (DCO or none) is the owner's decision. The default is none until outside contributions arrive.
- Commits use the address the owner chose for the project; no other personal, employer or institutional address appears.
- **Stays local only:**
  - The optional git hooks (G9). CI is the second run, not a replacement.
  - `repo-setup` (G13): it needs an admin token, which never goes into CI.
  - Each package's name reservation or first publish, by the owner with two-factor authentication (G10).

## G13. Repository setup checklist

Every new repo, the component repo and the application repo alike, is set up from this list by one script,
`repo-setup`. **The script comes later**, with its own tests against recorded API responses (per row: the expected
value, a wrong value, 404, 403, a missing field, a timeout), and it **fails closed** (method §6, G1): a read-back
that differs from the expected value is a finding; a call it cannot make or a response it cannot read is *could not
check*; neither is ever reported as pass. It applies each row, then reads it back. It runs from the owner's machine
with an admin token, never in CI. Paths are relative to `https://api.github.com`; `<owner>/<repo>` stands for the
repo. Calls and fields are *(fetched)* from docs.github.com/en/rest: `actions/permissions` (A1-A3), `repos/repos`
(A0, D1, D2, S1, S2, M1, F1), `pages/pages` (P1), `code-scanning/code-scanning` (C1), `repos/rules` (R1),
`deployments/environments` (E1), `dependency-graph/sboms` (F2); exceptions are marked.

**Order.** A0, then A1-A3, D1, D2, S1, S2, M1, P1; then the first commit, holding every file of F1, is pushed to main
and its `ci.yml` run must be green; then C1; then R1 (the `code_scanning` rule blocks every merge while CodeQL is not
configured *(fetched, rulesets)*), then E1 and F2. From R1 on, every change is a pull request, so `gate` is required
from the first workflow on.

| Row | Setting | Call | Read-back and expected values |
|---|---|---|---|
| A0 | Precondition | none | `GET /repos/<owner>/<repo>`: 200, `permissions.admin` true, `visibility` "public". Anything else makes every row *could not check*: without it, a later 404 cannot be read as "off" |
| A1 | Actions on; SHA pins required | `PUT /repos/<owner>/<repo>/actions/permissions` `{"enabled": true, "allowed_actions": "all", "sha_pinning_required": true}` | `GET` same path: `enabled` true, `allowed_actions` "all", `sha_pinning_required` true |
| A2 | Workflow token read-only; cannot approve pull requests | `PUT /repos/<owner>/<repo>/actions/permissions/workflow` `{"default_workflow_permissions": "read", "can_approve_pull_request_reviews": false}` | `GET` same path: `default_workflow_permissions` "read", `can_approve_pull_request_reviews` false |
| A3 | Approval for all outside contributors | `PUT /repos/<owner>/<repo>/actions/permissions/fork-pr-contributor-approval` `{"approval_policy": "all_external_contributors"}` | `GET` same path: `approval_policy` "all_external_contributors" |
| D1 | Dependabot alerts and the dependency graph | `PUT /repos/<owner>/<repo>/vulnerability-alerts`, no body, 204 | `GET` same path: 204 = on; 404 after A0 passed = off (finding); anything else *could not check* |
| D2 | Dependabot security updates | `PUT /repos/<owner>/<repo>/automated-security-fixes`, no body, 204 | `GET` same path: 200 with `enabled` true and `paused` false; 404 = off |
| S1 | Secret scanning and push protection | `PATCH /repos/<owner>/<repo>` `{"security_and_analysis": {"secret_scanning": {"status": "enabled"}, "secret_scanning_push_protection": {"status": "enabled"}}}` | `GET /repos/<owner>/<repo>`: `security_and_analysis.secret_scanning.status`, `.secret_scanning_push_protection.status` and `.dependabot_security_updates.status` all "enabled"; an absent object or key is *could not check* |
| S2 | Private vulnerability reporting | `PUT /repos/<owner>/<repo>/private-vulnerability-reporting`, no body, 204 | `GET` same path: `enabled` true |
| M1 | Merge commits only; issues on; wiki and projects off | `PATCH /repos/<owner>/<repo>` `{"allow_merge_commit": true, "allow_squash_merge": false, "allow_rebase_merge": false, "allow_auto_merge": false, "delete_branch_on_merge": true, "has_issues": true, "has_wiki": false, "has_projects": false}` | `GET /repos/<owner>/<repo>`: the same eight values |
| P1 | Pages off | none while off; if on, `DELETE /repos/<owner>/<repo>/pages`, 204 | `GET /repos/<owner>/<repo>/pages`: 404 = off *(inferred: the page documents 404 only as "Resource not found")*; 200 = on (finding) |
| F1 | Files on main | the first commit: `.github/workflows/ci.yml`, `dependency-review.yml`, `scorecard.yml`, `release.yml`; `.github/dependabot.yml`; `.github/CODEOWNERS`; `SECURITY.md` | `GET /repos/<owner>/<repo>/contents/<path>?ref=main`: 200 and `type` "file" for each *(not checked: the contents endpoint was not read)*; `GET /repos/<owner>/<repo>/codeowners/errors`: 200 with `errors` empty, counted only together with the contents check, because the docs do not say what a missing file returns |
| C1 | CodeQL default setup | `PATCH /repos/<owner>/<repo>/code-scanning/default-setup` `{"state": "configured", "query_suite": "extended", "languages": ["javascript-typescript", "actions"]}`, adding "python" or "rust" where used | `GET` same path: `state` "configured", `query_suite` "extended", `languages` equal as a set to those sent. The documented `languages` values do not include `rust`: a Rust repo whose read-back lacks it is *could not check* |
| R1 | Main ruleset | `POST /repos/<owner>/<repo>/rulesets` with the body below | `GET /repos/<owner>/<repo>/rulesets`: exactly one ruleset named "main"; `GET /repos/<owner>/<repo>/rulesets/<id>`: `enforcement` "active", `bypass_actors` empty, `conditions` and `rules` equal to the body, no `required_linear_history` rule |
| E1 | Release environment | `PUT /repos/<owner>/<repo>/environments/npm` `{"reviewers": [{"type": "User", "id": <owner's user id>}], "prevent_self_review": false, "deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}`, then a tag policy for `v*` *(endpoint not checked)* | `GET` same path: a protection rule whose `reviewers` holds the owner's id; `deployment_branch_policy.custom_branch_policies` true. `prevent_self_review` stays false, because the owner both tags and approves |
| F2 | Dependency graph sees every ecosystem | none | `GET /repos/<owner>/<repo>/dependency-graph/sbom/generate-report`: 201 with `sbom_url`; then `GET /repos/<owner>/<repo>/dependency-graph/sbom/fetch-report/<sbom_uuid>`: 302 to the report, which lists packages from every ecosystem in `dependabot.yml`. Still 202 at the script's time limit: *could not check*. The one-call SBOM endpoint is retired after 2026-11-13, and the docs do not say how `sbom_uuid` follows from `sbom_url` *(fetched)*: *could not check* until the script's test pins it |

Body of R1:

```json
{"name": "main", "target": "branch", "enforcement": "active", "bypass_actors": [],
 "conditions": {"ref_name": {"include": ["~DEFAULT_BRANCH"], "exclude": []}},
 "rules": [
  {"type": "deletion"},
  {"type": "non_fast_forward"},
  {"type": "pull_request", "parameters": {"required_approving_review_count": 0, "dismiss_stale_reviews_on_push": true,
    "require_code_owner_review": false, "require_last_push_approval": false, "required_review_thread_resolution": true,
    "allowed_merge_methods": ["merge"]}},
  {"type": "required_status_checks", "parameters": {"strict_required_status_checks_policy": true,
    "do_not_enforce_on_create": false, "required_status_checks": [
      {"context": "gate", "integration_id": 15368}, {"context": "dependency-review", "integration_id": 15368}]}},
  {"type": "code_scanning", "parameters": {"code_scanning_tools": [
      {"tool": "CodeQL", "security_alerts_threshold": "medium_or_higher", "alerts_threshold": "errors"}]}}]}
```

- `integration_id` 15368 is the GitHub Actions app *(fetched, api.github.com/apps/github-actions)*, so no other app
  can post a passing `gate`.
- `required_approving_review_count` is 0 because the owner is the only person with write access and a pull-request
  author cannot approve their own pull request *(not checked)*. The review against the method is recorded on the pull
  request. Raise it to 1, with `require_code_owner_review` and `require_last_push_approval` true, when a second
  maintainer joins.
- `strict_required_status_checks_policy` true: the branch must be up to date with main, so `gate` ran on what will
  merge *(fetched, rulesets)*. The extra runs are free on public repos.
- No bypass actors: the owner's own changes pass the same gate.
- The check name `gate` is the job's name; a job with no matrix reports under that name *(inferred)*.
