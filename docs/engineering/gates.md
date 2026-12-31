COMPANION to the engineering method ([`method.md`](method.md)), APPROVED by the owner 2026-11-17 11:04 as binding with it, streamlined 2026-12-01; changes only by an owner decision.

# Gates and public intake: the detail behind the method

The method states each rule; this file says how each check works. Sections G3, G5, G6, G7 and G12 were removed;
the others keep their numbers. Facts marked *(fetched)* were read from the named page on 2026-11-17.

**What runs.** `pnpm gate` = `pnpm gate:push` then `pnpm run test:browser`; `pnpm gate:push` = `pnpm run static`,
`pnpm run deps`, `pnpm site:build`, `pnpm test`, `pnpm run size`, `pnpm run consumer` and `pnpm run api` with its
diff check, in that order, stopping at the first that fails. Each is a script in `package.json` that calls standard
tools; `CONTRIBUTING.md` says what each holds. CI runs the same commands, one browser engine per job, plus the secret
scan, the no-npm-token line (REL-06), actionlint and zizmor (G10), and the `budget` job (PRD-P2's and PRD-P4's time
budgets and PRD-P4's memory test, `pnpm run budget`), which has no local twin: its budgets hold only on CI's runner
class (PRD-G3), so run on a laptop it informs, and a red there on a slow machine means nothing.

## G1. Our own checks

A standard tool is judged by its exit code. A script of our own (`scripts/consumer.sh`, `scripts/pack.sh`,
`scripts/deps.jq`) exits non-zero on a finding and when it cannot read what it checks, so a run that read nothing
never passes. `scripts/check-quickstart.ts` and `scripts/check-migration.ts` are libraries: their tests
(`node --test`, the last step of `pnpm run static`) fail on a finding. A planted canary is kept where a PRD
requirement asks for one: the stylesheet lint rows (`scripts/stylesheet.test.ts`, PRD-E1 and the theming ids),
the ESLint bans (`scripts/lint-bans.test.ts`) and the consumer's development plants (`scripts/consumer.sh`).

**The size budgets.** size-limit holds the probes `scripts/size-probes.ts` builds to `.size-limit.json` (PRD-P3,
PRD-P5; `pnpm run size`, a step of CI's static job and of `gate:push`) and prints each figure beside its budget. A
figure over its budget stops the work and goes to the owner; no one raises a budget alone. A pull request that moves
Vite, Rolldown or Lightning CSS shows its effect in that step's figures. The step also fails when a figure in the
README's Size table is more than 0.3 kB off the measured one.

## G2. Secret scan

- Pinned gitleaks (`scripts/gitleaks.version`, installed by checksum in CI), with `scripts/gitleaks.toml`. Gitleaks is
  MIT-licensed *(fetched, github.com/gitleaks/gitleaks)*.
- CI, job `static`: `gitleaks stdin` over `git log --patch --text` of the pull request's commits (or the pushed ones
  on main): their messages and their added lines in one scan (`-U0`, removed lines dropped, so a commit that deletes
  a leaked token passes). Not `gitleaks git`, which missed a token in a message body and skips a file that a
  `.gitattributes` marks `-diff` (git prints "Binary files differ"; the same commit can add the attribute), both
  measured. `--text` scans such a file as text; `--no-textconv --no-ext-diff --no-color` keep an attribute or a git
  config from changing what is shown; added lines start with a space, as a `+` would join a base64 run at a line's
  start and hide it (measured); bash's `pipefail` fails the step when git or `sed` fails. Stdin has no file paths,
  so a path allowlist in the config would do nothing, and a changed image is read as text. Merge commits are scanned
  against their first parent, so a conflict resolution is read. The step first
  asserts that `git rev-list --count` of the range is above 0, so a wrong range cannot scan nothing and pass, and that
  no `.gitleaksignore` exists; `--ignore-gitleaks-allow` makes an allow comment count for nothing.
- Optional hooks (G9): the staged added lines, read as the CI step reads the log (`git diff --cached`), in
  `pre-commit`; the message in `commit-msg`.
- GitHub secret scanning and push protection are on (G13 row S1): a second net, not the gate.

## G4. Coverage

- `pnpm test`'s Vitest run (`--coverage`) measures V8 coverage as `vitest.config.ts` says: `src/**/*.{ts,svelte}`,
  test files left out, so a file no test imports counts at 0 %; a line threshold of 95 % (PRD-G1, GATE-02) fails
  the run with Vitest's own line. The summary is printed and the lcov
  report kept under `reports/test/coverage/`. There is no changed-line gate: a change's new lines are read in its
  review, and mutation (G8) is the stronger proof.
- The browser specs are not measured. Vitest alone covered 99.7 % of `src/`'s lines on 2026-12-17 (MEASURED,
  2,235 of 2,242).

## G8. `mutation` (by hand)

Started by hand, the mutation workflow runs StrykerJS over every `.ts`, `.svelte.ts` and `.svelte` file of the
library and uploads each shard's HTML and JSON report; it gates no pull request (GATE-06). A survived or uncovered
mutant is killed by a test, or named equivalent with its reason, before the release (GATE-07); one that only rewords a
message is listed instead (method.md section 4).

- StrykerJS with the Vitest runner (`stryker.config.mjs`) mutates `src/lib/**/*.ts` and `*.svelte`, tests excluded,
  in Stryker's sandbox copy. A mutant's tests may run 1.5 times their unmutated time plus 30 s (`timeoutMS`), so a
  test slowed by the run's load rarely runs past it: a timeout counts as detected, and one caused by load would hide a
  survivor. A real infinite loop still ends as a timeout.
- By hand (owner, 2026-12-30): before a release over the new and changed library files, with Stryker's `--mutate`; before
  the next major version over the whole library, `gh workflow run mutation.yml --ref main`. Both on `main`'s head before
  the release pull request opens, and again over what changed if library code merges after the run. When a production
  application uses the package or others have adopted it, every release needs the whole library again. It gates no pull
  request, but a release waits for it ([how a release is made](releasing.md) has the commands). Each shard uploads its HTML and JSON
  report (`mutation-report-<shard>`); the person who started the run reads the survived and uncovered mutants there.
  Each is killed by a test in a pull request merged before the release, or named equivalent with its reason in the
  release pull request, which also names the run.
- Shards: the run is split into shards of whole files (the list in `mutation.yml`'s `shards` job), each a job of
  its own, so the run takes about as long as its largest shard: `DataTable.svelte` and its parts, about 31% of the tests
  the 0.13.0 run's mutants ran (119 minutes unsplit). A line range cannot split a file: Stryker mutates only nodes
  wholly inside a range, so a mutant across the cut would be in no shard.
- Limits: each shard's job may take 300 minutes, twice the longest finished run (140). Stryker runs under
  `timeout --foreground` for 280 and, on its SIGTERM, writes the mutants tested so far to its incremental file
  (`--incremental`, absent on a fresh checkout, so each run still mutates everything), which the shard uploads.

## G9. Git hooks (optional)

`git config core.hooksPath .githooks` turns them on in a clone. `pre-commit` runs gitleaks over the staged change
and Prettier over the staged files' paths, as they are on disk (a file staged in part is checked whole, as on disk);
`commit-msg` runs gitleaks over the message. Both need `pnpm install` and gitleaks on `PATH`. CI runs the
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
  - `static`: the secret scan (G2) over the change's commits, the no-npm-token `git grep` (no `secrets.`,
    `_authToken` or `NPM_TOKEN` under `.github/`, REL-06), actionlint and zizmor (pinned binaries, installed by checksum; zizmor reads the whole repository, `--strict-collection` failing a file it cannot read, and
    `.github/zizmor.yml` requires a hash pin for every action and a Dependabot default cooldown of at least 7 days; npm patch updates wait 5),
    `pnpm run static`, the package (`scripts/pack.sh`), the API reference's diff, `pnpm run deps`,
    `pnpm site:build`, `pnpm test` and `pnpm run size`. The reports (`reports/`) are uploaded as one artifact, also when
    the job fails.
  - `browser`: real-browser component tests and journey tests, `pnpm exec playwright test --project <engine>
    --shard <n>/<shards>` after `pnpm run consumer` and `pnpm site:build`, for each of Playwright's three projects
    `chromium`, `firefox` and `webkit`: three shards for Firefox, the slowest, two for the others (a matrix, each job
    running to its end). On a pull request shard 1's second step reruns
    the spec files the pull request adds or changes in the job's engine, ten times or as often as 600 test runs
    allow, with retries off; over 300 tests it only warns, and a change to a helper, page or `src/lib` file selects
    no spec (owner 2026-12-13). The jobs run in Playwright's own image
    (`mcr.microsoft.com/playwright`, pinned by tag and digest, `--user 1001` as in its CI example) with the engines
    inside *(fetched, playwright-ci, playwright-docker)*. Its tag must equal the `@playwright/test` pin: Dependabot does
    not update an image under `container:`, so the `@playwright/test` pull request edits the tag and digest by hand,
    in each job that runs it (`browser`, `budget`).
  - `webkit-macos`: the WebKit project on a `macos-15` runner, the specs in Playwright's WebKit, the
    closest run to Safari that Playwright offers *(fetched, playwright-browsers)*; Playwright cannot drive real Safari,
    so WebKit stands for it (PRD-E1, owner 2026-12-04), in two shards as `browser`. Each job writes the macOS version
    to its summary.
  - `budget`: `pnpm run budget`, PRD-P2's time budgets (TIME-01 and TIME-02) and PRD-P4's
    (LOCAL-47, with LOCAL-48's figures at 100,000 rows, which have no budget), and PRD-P4's memory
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
- `mutation.yml`, by hand only (G8): the `shards` job, with no permissions, lists the shards; each `mutation` job runs
  Stryker on one with `contents: read` and uploads its report.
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
- `release.yml`, started by CI's `release` job on a new `v*` tag (`workflow_dispatch` with `--ref`; below).

**CodeQL: default setup, `extended` suite, per repo.** Languages `javascript-typescript` and `actions` (the workflow
files) in both repos, plus `python` or `rust` where the server or a component uses it. Why default, not advanced:
- every language here is analysed without our build. JS/TS and Python need none, and default setup uses build mode
  `none` for Rust *(fetched, codeql-default)*, so an advanced workflow adds no analysis we need;
- the only suite that needs advanced setup is `security-and-quality` *(fetched, codeql-suites)*; its maintainability
  queries repeat what the linters in `static` already fail on (method §5, one source);
- default setup has no workflow file to pin and update, and its whole state reads back in one call (G13 row C1).

A repo moves to advanced setup only when a requirement needs a custom query or a build step, recorded as a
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
  the slowest engine rather than all three (#473). PRD-E1 adds WebKit on macOS, a job of its own (above); the branded
  Chrome job was removed (owner, 2026-12-17).
- Rust release targets: each prebuilt package (method §7) is built and tested on its own OS and architecture.
- No matrix over the Svelte peer range: its floor is run by the consumer apps, pinned at the lowest version the
  range allows (CON-16), and the lockfile's Svelte by the site and the unit tests.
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
  group `release-<the tag's ref>`, `cancel-in-progress: false`, so a publish is never cut off halfway; runs on two
  tags run side by side; ci.yml's release job, which starts them, runs one at a time (`concurrency: release-tag`)
  and starts none while a release run is still open.
- Artifacts: every test and report job uploads its reports with `actions/upload-artifact` under
  `if: ${{ !cancelled() }}` (the scorecard job under `always()`), so a failed run keeps them *(fetched pattern,
  playwright-ci)*: coverage, browser reports and traces, the mutation report. Retention stays at the default 90 days,
  the most a public repo allows *(fetched, actions-settings)*.

**Least-privilege `permissions:`.** Every workflow starts with `permissions: {}`; once any permission is named, every
other one is `none` *(fetched, syntax)*. Jobs add only:

| Job | Permissions |
|---|---|
| every `ci.yml` job but `gate` and `release`; `dependency-review` | `contents: read` |
| `ci.yml` `gate`; `mutation.yml` `shards` | none |
| `ci.yml` `release` (the tag, the draft release and the release run's dispatch) | `contents: write`, `actions: write` |
| `mutation.yml` `mutation` | `contents: read` |
| `windows.yml` jobs `site`, `nvda` and `contrast` | `contents: read` |
| `scorecard.yml` `analysis` | `contents: read`, `security-events: write`, `id-token: write`, `issues: read`, `pull-requests: read`, `checks: read` *(fetched, scorecard)* |
| release `build`, `site` | `contents: read` |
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

**Release workflows: trusted publishing, no stored tokens.** Started by CI's `release` job, which dispatches it on
the new `v*` tag; its only trigger is `workflow_dispatch`. Job `build` (no cache) builds, packs
and checks the package (`scripts/pack.sh`) and uploads it; the mutation run (G8) comes before the release pull request.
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
    request, because it may break and needs its own upgrade note. The root npm entry has more groups before those
    two, because a dependency goes to the first group it matches *(fetched, dbot-options)*: `vitest` (vitest and
    @vitest/coverage-v8, majors included, since the provider pins vitest's exact version), `stryker` (core and its
    Vitest runner pin each other), `playwright` and `playwright-security` (a bump moves the CI image by hand),
    `typedoc` (a bump can rewrite `docs/api/`) and `vite` and `vite-security` (a bump moves the size figures); each
    holds its packages apart from other updates (`.github/dependabot.yml` gives each reason). The `/consumer` entry
    ignores `svelte`, held at the peer floor. A `/windows` pull request that moves Guidepup needs the Windows workflow
    started by hand, as the NVDA jobs do not run on a pull request.
  - Cooldown: `default-days: 7`, `semver-major-days: 30`, `semver-minor-days: 7`, `semver-patch-days: 5` *(syntax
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
- Contributed fixtures keep the synthetic shapes (reserved email domains and URL hosts, documentation and loopback IP
  ranges, sequence row ids, no absolute user path); review reads them.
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
(A0, D1, D2, S1, S2, M1, F1), `pages/pages` (P1), `code-scanning/code-scanning` (C1), `repos/rules` (R1, R2),
`deployments/environments` (E1), `dependency-graph/sboms` (F2); exceptions are marked.

**Order.** A0, then A1-A3, D1, D2, S1, S2, M1, P1; then the first commit, holding every file of F1, is pushed to main
and its `ci.yml` run must be green; then C1; then R1 and R2 (the `code_scanning` rule blocks every merge while CodeQL
is not configured *(fetched, rulesets)*), then E1 and F2. From R1 on, every change is a pull request, so `gate` is
required from the first workflow on.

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
| P1 | Pages on, built by a workflow (the release's `deploy` job, REL-12) | `POST /repos/<owner>/<repo>/pages` `{"build_type": "workflow"}` | `GET /repos/<owner>/<repo>/pages`: 200 with `build_type` "workflow"; 404 = off (finding) |
| F1 | Files on main | the first commit: `.github/workflows/ci.yml`, `dependency-review.yml`, `scorecard.yml`, `release.yml`; `.github/dependabot.yml`; `.github/CODEOWNERS`; `SECURITY.md` | `GET /repos/<owner>/<repo>/contents/<path>?ref=main`: 200 and `type` "file" for each *(not checked: the contents endpoint was not read)*; `GET /repos/<owner>/<repo>/codeowners/errors`: 200 with `errors` empty, counted only together with the contents check, because the docs do not say what a missing file returns |
| C1 | CodeQL default setup | `PATCH /repos/<owner>/<repo>/code-scanning/default-setup` `{"state": "configured", "query_suite": "extended", "languages": ["javascript-typescript", "actions"]}`, adding "python" or "rust" where used | `GET` same path: `state` "configured", `query_suite` "extended", `languages` equal as a set to those sent. The documented `languages` values do not include `rust`: a Rust repo whose read-back lacks it is *could not check* |
| R1 | Main ruleset | `POST /repos/<owner>/<repo>/rulesets` with the body below | `GET /repos/<owner>/<repo>/rulesets`: exactly one ruleset named "main"; `GET /repos/<owner>/<repo>/rulesets/<id>`: `enforcement` "active", `bypass_actors` empty, `conditions` and `rules` equal to the body, no `required_linear_history` rule |
| R2 | Release tag ruleset | `POST /repos/<owner>/<repo>/rulesets` `{"name": "release tags", "target": "tag", "enforcement": "active", "bypass_actors": [], "conditions": {"ref_name": {"include": ["refs/tags/v*"], "exclude": []}}, "rules": [{"type": "deletion"}, {"type": "non_fast_forward"}, {"type": "update"}]}` | `GET /repos/<owner>/<repo>/rulesets`: exactly one ruleset named "release tags" with `target` "tag"; `GET /repos/<owner>/<repo>/rulesets/<id>`: `enforcement` "active", `bypass_actors` empty, `conditions` and `rules` equal to the body (a `v*` tag cannot be moved or deleted; REL-04) |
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
    "require_extra_approval_for_unattributed_changes": true, "required_reviewers": [],
    "allowed_merge_methods": ["merge"]}},
  {"type": "required_status_checks", "parameters": {"strict_required_status_checks_policy": false,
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
- `strict_required_status_checks_policy` false (owner, 2026-12-16): a branch need not be up to date with main, so
  `gate` ran on the branch, not on what merges *(fetched, rulesets)*. Two green pull requests can still break main
  together (a committed generated file such as `package-files.txt` is the usual cause); main's own `gate` run after
  the merge shows it.
- No bypass actors: the owner's own changes pass the same gate.
- The check name `gate` is the job's name; a job with no matrix reports under that name *(inferred)*.
