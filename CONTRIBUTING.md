# Contributing to SvelteDT

Thank you for your interest. [What SvelteDT does](docs/features.md) and [what it does not do yet](docs/not-yet.md) say
where the work stands, and [See it running](docs/guides/see-it-running.md) starts the test site. Every change follows
[the engineering method](docs/engineering/method.md); [the companion](docs/engineering/gates.md) says how each check
works. This page is the short version.

## The gate

An unreviewed branch's `pnpm install` and `pnpm gate` run its code as you, wherever they run: leave them to CI, which
runs a pull request with a read-only token and no secrets. Read such a branch with `git fetch` and
`git diff origin/main...<ref>`, and check it out only in a separate clone without `core.hooksPath`, or with
`git -c core.hooksPath=/dev/null` in front of the checkout, merge or pull command: with the setting in place, git
runs any hook the branch puts in `.githooks/`.

One command runs every check, in order, stopping at the first finding or could-not-check:

```sh
pnpm install --frozen-lockfile
pnpm gate
```

It needs Node (the major version in `.node-version`), pnpm (the version in `package.json`'s `packageManager`), the
browsers of the pinned Playwright (`pnpm exec playwright install`; on Linux with `--with-deps`) and 127.0.0.1:4173
to 4179 free (stop `pnpm site:serve` first; 4174 to 4179 are the consumer project's servers). The `consumer` step installs from the npm registry or a warm pnpm store. The
checks read tracked files: a new file counts once it is added with `git add`.

`pnpm gate` runs three parts, in this order:

- `node scripts/release-version.ts --since $(git merge-base origin/main HEAD)`: the release summary and the release
  list (spec/release.md REL-09, REL-10) over your branch's commits, the range CI's pull-request run checks; it needs an
  `origin/main` ref (`git fetch origin main`). The `$(...)` needs a POSIX shell: on Windows, pnpm runs scripts through
  `cmd`, so run the three parts by hand there.
- `pnpm run static`: Prettier, ESLint (with the Vitest, Svelte and browser-floor rules in `eslint.config.mjs`; inline
  configuration is ignored), a scan for comments that switch a check off (`pnpm run suppressions`), tsc over
  `scripts/`, svelte-check over everything else, jscpd (`.jscpd.json`), and the gate's own tests
  (`scripts/*.test.ts`, run by `node --test`). The ESLint bans hold THEME-07 (no inline style): its test,
  `scripts/lint-bans.test.ts`, plants each banned form and checks that every file under `src/lib` carries the bans.
- `node scripts/check-repo.ts all`, the checks of our own (gates.md G1); `pnpm gate:push` runs every one of them but
  `browser` (see below). Each ends with one line: `PASS`, `FINDING`,
  `COULD NOT CHECK`, or `NOT APPLICABLE` when there is nothing of its kind to check. "Could not check" blocks exactly
  like a finding (method section 6). `node scripts/check-repo.ts <step>...` runs the named steps.
  - **dependencies:** what ships is `esm-env` (the range Svelte declares) and the `svelte` peer; development versions
    are exact (PRD-S5).
  - **supply:** the workflows, the Dependabot configuration and the package-manager settings keep the supply-chain
    rules SUP-01, SUP-03 and SUP-06 to SUP-10, and the release workflows REL-01, REL-03, REL-05 to REL-07 and REL-12
    (`spec/release.md`).
  - **site:** Vite builds the test site into `site/dist` (as `pnpm site:build` does); the site's HTTP tests read it,
    so run `pnpm site:build` before running them on their own.
  - **inline:** no inline script, event handler, `javascript:` URL or `style` element in the built pages (POL-03).
  - **stylesheet:** the `src/lib` stylesheet keeps the theming rules THEME-01, 02, 04, 12, 13 and 46, and the example
    token set defines every token (THEME-34).
  - **classes:** every class a component writes is `sdt` or starts with `sdt-`, or comes from a hook prop, in the
    forms THEME-08 lists.
  - **package:** builds and packs the package and reads the tarball: PKG-01 to PKG-04, PKG-07, PKG-08, PKG-12, a
    plain Node import of `./query` from it (PKG-11) and publint.
  - **size:** builds the size probes from the packed package and holds them and the stylesheet to their budgets
    (SIZE-01 to SIZE-05 of `spec/package.md`); a figure over its budget goes to the owner (gates.md G1).
  - **consumer:** installs the tarball into a copy of `consumer/` (a pnpm workspace: the SvelteKit app with Tailwind 4
    at its root, the plain app without Tailwind in `consumer/plain/`, the Bootstrap 5.3 app in `consumer/bootstrap/`),
    builds and serves the three: CON-01 to CON-05, CON-09, CON-11, CON-14, CON-16, CON-20 to CON-25, CON-27,
    CON-31 to CON-36, CON-38, CON-42 and CON-43. The consumer pins `svelte` at the peer floor, the lowest version
    `package.json`'s `peerDependencies.svelte` accepts (CON-16), so the floor is the Svelte CI runs it on; a raised
    floor moves the pin in `consumer/package.json`, `consumer/plain/package.json` and `consumer/bootstrap/package.json`
    (CON-16 finds an app's pin left behind) and their lockfile with it. The current Svelte runs in the tests and the
    site.
  - **test:** Vitest; every tracked test file must run with a passing test, none may fail or be skipped. The same run
    writes the coverage `diff-coverage` reads. A second run, `vitest.async.config.ts` (`pnpm run test:async`), compiles
    the components with Svelte's `experimental.async`, as an adopter's own compiler options may: it runs
    `test/async/` and the files its `BOTH` list shares with the default run, with the same forced flags and no
    coverage, and a test file counts as run when either run runs it.
    `trace` reads the default run only, so a `@spec` marker goes in a file that run runs.
  - **trace:** ties each spec statement (`spec/*.md`) to the tests that prove it, through a `// @spec("<id>")`
    marker leading a test; a marked test that is skipped or failing, a marker with no test under it, or an id no
    spec holds is a finding; a statement no marker names counts as tested when the `check-repo` step that proves it
    (`PROVES` in `scripts/trace.ts`) passed earlier in the same run, and is otherwise listed as not yet tested; a
    statement whose layer is review is listed as held by review, and a marker that names it is a finding (gates.md
    G6).
  - **diff-coverage:** at least 95 % of the changed lines under `src/` are covered, and at least 95 % of all of
    `src/lib`'s lines, on every run (gates.md G4). A line counts as covered when Vitest or the browser figure hits
    it: the step builds its own unminified copy of the site and runs the browser specs in Chromium against it, so it
    needs Playwright's Chromium and takes as long as that run. A spec under `site/browser/` takes `test` and `expect`
    from `./fixture.ts`, which collects that coverage.
  - **browser:** Playwright runs `site/browser/` in Chromium, Firefox and WebKit against the built site, and judges
    the specs' markers. A failed test keeps its Playwright trace in `test-results/`, beside the consumer
    servers' `consumer-serve.log`; never attach a local trace or log to an issue (they can hold local paths).
    On macOS, Playwright's Firefox has rarely failed to launch or to reach a running local server; CI on Linux has
    not shown it (#217). Rerun it; if a test fails any other way, keep `test-results/` and open an issue.
    To run one spec in one engine while working on it, build the site and leave out the consumer's servers:
    `pnpm site:build && SDT_SITE_ONLY=1 pnpm exec playwright test site/browser/sort.spec.ts --project=chromium`.

CI (`.github/workflows/ci.yml`) runs the same plus the secret scan of the commits and their messages, commitlint over
their headers, actionlint and zizmor, and the `budget` job: PRD-P2's time budgets in Chromium
(`node scripts/check-repo.ts site budget`), which hold only on CI's runner, so a local run of it informs and proves
nothing; its `gate` check is required on `main`. Mutation testing runs weekly
and before each release (gates.md G8). Before a pull request, and before each later push that changes code, tests,
configuration or the site, run `pnpm gate:push`: the whole local gate but its Firefox and WebKit runs, so a failure CI
finds in Chromium shows up first, a failed browser test naming the folder that keeps its trace where Playwright kept
one; a text-only change needs `pnpm run static` only. Run the whole `pnpm gate` when the change touches the gate or the
build.

## Git hooks and commit headers

Optional: `git config core.hooksPath .githooks` runs gitleaks and Prettier on each commit's staged files, and
commitlint and gitleaks on its message (they need gitleaks on `PATH`). CI checks the same, so a clone without hooks
loses only time.

A commit header is conventional: `<type>(<scope>): <subject>`, at most 100 characters, with the types of
`@commitlint/config-conventional` (`build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`,
`style`, `test`); `!` before the colon marks a breaking change. The release version and the list of changes in
the release notes come from these headers. Merge, revert and `fixup!` headers are left alone; squash fixups before
the pull request.

## How a change is made

- **Requirements first.** A behaviour is a numbered statement in a spec before it is code (method section 2).
- **Test first, from the outside in.** The acceptance test is written at the outermost layer that can prove the
  statement and is shown failing for the right reason before the code is written; the commit message names the break
  that turned it red (method section 2, steps 4-6).
- **One statement, one commit**, holding its tests and its code, so no commit holds a failing test.
- **Coverage and mutation:** at least 95 % of changed lines covered, and of `src/lib` as a whole; the weekly
  mutation run's survivors are killed by tests (method section 4).
- **The connection helper's request fixtures.** A change of what the helper sends turns CONN-37 red: rewrite
  `test/fixtures/connection-requests.json` with `pnpm test src/lib/connection/fixtures.test.ts -u` and review its diff,
  since datatables-backend's tests read that file at a pinned commit, which its session then moves.
- **Synthetic data only.** No real data, names or hosts in code, tests or fixtures (method section 9). Every file
  under `test/fixtures/` passes the synthetic-shape check (`scripts/check-synthetic.ts`, run by `pnpm static`):
  emails and URLs on reserved domains such as example.com, IPs from the documentation or loopback ranges, row ids
  such as "r01" or "row_1", no absolute user path. Names and host names standing alone (without a scheme or an `@`)
  are not checked, so review reads them.
- **Pull requests** merge with a merge commit after review against the method. Nothing merges automatically.

## How a release is made

Releases come from the commit headers (`spec/release.md`, REL-01 to REL-11; PRD-S7, PRD-K3). Only `feat`, `fix` and
`perf` commits, and breaking changes of any type, that change a shipped file (`src/lib/`, `LICENSE`, `NOTICE`,
`README.md`, or a packed field of `package.json`) make a release; below 1.0 a feature or a breaking change bumps the
minor, anything else the patch.

**What counts as breaking** (PRD-K3; REL-11): a commit that makes one of these changes marks its header with `!`.
PRD-K3: "Breaking: removing an `exports` path or condition (READ); removing or renaming a prop, callback, snippet,
message key or token; changing a payload shape, a default role or a default English accessible name; raising the Svelte
or browser floor; removing or renaming a public class or moving it to another element; removing a documented ARIA state
selector; changing a variant's default or the element a hook lands on." The public classes and the ARIA state selectors
are in the [styling guide](docs/styling.md#classes). "A change to a token's fallback value is a minor, named in the
release notes." "Deprecation: in a minor, with a documented replacement and a development-only warning; removal only in
the next major."

**The release summary.** Every release's notes open with `docs/release-summary.md`, followed by the list of its
commits. The release pull request rewrites that file, or CI's `static` job fails. A pull request with a breaking change
or a vulnerability fix writes its sentence into Upgrade impact or Security itself (the review checks it); before the
release pull request, a breaking commit that leaves Upgrade impact unchanged also fails the `static` job. The file
holds exactly five sections:

- `## What changed for adopters`: the props, snippets, events, messages, stylesheet tokens and connection-helper
  changes an adopter sees, in words, not commit headers.
- `## Upgrade impact`: breaking or not, and the steps an adopter takes. When a released commit is breaking, it says
  "breaking" in a sentence that does not deny it ("not breaking", "non-breaking").
- `## Security`: each fixed vulnerability with its `GHSA-` or `CVE-` id, or `None`.
- `## Screen readers`: a sentence that says which Windows run the versions come from, then one line per reader and
  browser pair, in this order and shape. The check holds the shape, not that the values are that run's. A made-up
  example, while the task script marks N15 not run:

  ```markdown
  - NVDA with Firefox: run, NVDA 2026.3, Firefox 159.0, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/<id>; rows not run: N15 (#753).
  - NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/<id>; rows not run: N15 (#753).
  - NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/<id>; rows not run: N15 (#753).
  - VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
  ```

  Take the run: the releasing pull request's latest Windows run when it has one (it runs on a pull request into `main`
  or a `feat/` branch whose change touches a path in the `paths` of `.github/workflows/windows.yml`, again on each
  push), otherwise the last run on `main` whose three `nvda` jobs passed. Replace `<id>` with that run's id. Copy from
  each `nvda` job's log, which prints every test's record: `nvda` is `<Guidepup build>-<NVDA version>`, and the line
  takes the NVDA version after the hyphen; `browser`, `windows` and `image` as they are. `rows not run` names every row
  the [task script](docs/screen-reader-tasks.md) marks `not run: #N`, with its issue, in the table's order, and is left
  out when none is. A pair whose job failed is `not run, the job failed in <run link>`. Until the last milestone before
  1.0.0, NVDA with Firefox is `not run, deferred to the last milestone before 1.0.0 (PRD-A5)` unless a workflow dispatch
  with `firefox` ran it.

- `## Accessibility reviews`: a sentence that says where the axe items come from, then the two manual reviews of PRD
  section 4.3, done by the release pull request's author and read by the owner there; a `fail` stops the release. The
  check holds the shape, not the review. For WCAG 1.3.3, read the default-word maps of `src/lib/messages.ts` (or their
  change since the last release) for a word that relies on shape, size, position, orientation or sound. For the axe
  items, which the browser specs write to `axe-incomplete-<n>.json` in each test's output folder, list each distinct
  rule, element and reason of the pull request's finished CI run (latest attempt `<a>`; `repeat/` holds copies), judge
  each in the page, and record how many lines the list has as `<n> elements`:

  ```sh
  d=$(mktemp -d)
  gh run download <id> -p 'browser-results-*-<a>' -p 'branded-results-<a>' -p 'webkit-macos-results-<a>' -D "$d"
  find "$d" -name 'axe-incomplete-*.json' -not -path '*/repeat/*' -exec jq -r '.[] | .id as $rule | .nodes[] |
    [$rule, (.target | tostring), ([(.any, .all, .none)[]? | .data.messageKey? // empty] | join(","))] | @tsv' {} + |
    sort | uniq -c
  ```

  ```markdown
  - Default words (WCAG 1.3.3): reviewed, pass, no word changed since v0.16.0, and none names a shape or position.
  - axe incomplete items: reviewed, 40 elements, https://github.com/hniedner/sveltedt/actions/runs/<id>, pass, each partly covered element's text meets 4.5:1 against what is behind it.
  ```

**The mutation run.** Before the release pull request merges, and after `main` was last merged into it, start the
mutation run on its branch with `gh workflow run mutation.yml --ref <branch>`, then read the
survivors in the "Mutation survivors" issue it updates. A run after the merge comes after the tag (gates.md G8).

**The release list.** Shipped changes accumulate on `main` while the `version` of `site/src/release.ts` (the "New in
this release" page of the release preview) stays at the newest stable tag's (a declined release's counts). The release
pull request sets it to the version the release will get, and its merge releases; any other version fails the `static`
job with the list's, the tag's and the next version. A feature pull request writes its draft entry for the list in its
description, and the release pull request copies it. `main` stays releasable after every merge: a feature that needs
several pull requests lives on a short `feat/<issue>` branch with one pull request to `main`, or each part is complete
on its own.

It describes everything since the last published release: after a declined release, extend the text rather than
replace it. Write one line per paragraph or list item (a release body shows each line break), use absolute links,
and leave version numbers out where the text can do without (a declined release moves the version on). CI checks
that the file changed and has its shape, not that it is true: the pull request's review reads it.

**The README's image.** `docs/images/table.png` is taken from the test site, and npm and GitHub both show the copy on
`main`. A pull request that changes how the table looks redoes it: `pnpm site:build`, then
`node scripts/readme-screenshot.ts`, and commit the image with an updated alt text in the README if what it shows has
changed.

**The gallery's previews.** The entry page's tiles show `site/gallery/previews/<page>-light.png` and `-dark.png`. A
pull request that changes how a gallery example or the table looks redoes them: `pnpm site:build`, then
`node scripts/gallery-previews.ts`, and commit the images.

1. After `gate` passes on a push to `main`, CI's `release` job (`.github/workflows/tag.yml`) works out the version
   and, when the release list is at it (a merged release pull request), creates the tag `v<version>` and a draft GitHub
   release with the notes, and starts the Release workflow on the tag. It pushes no commit. Until a first stable
   version has a published release it does nothing: the owner starts the rehearsal and the first release by hand
   (Actions, Tag, "Run workflow" on `main`, kind `rehearsal` or `release`). While a release run is open or an earlier
   draft release exists, it releases nothing; once that release is published, a push to `main` with the list still
   at the next version releases the rest (or start the Tag workflow by hand).
2. The Release workflow (`.github/workflows/release.yml`) packs the tarball of the tag and checks it, and its readers
   job waits until the Windows workflow's run on the tag's commit has passed its NVDA jobs for Chrome and Edge
   (`spec/release.md`, REL-13); only then does its publish job wait in the `npm` environment for the owner's approval.
   A failed NVDA job is re-run in that Windows run, then the readers job; one that no re-run can pass makes a release
   run that failed for good (below).
3. The owner reviews the preview of a release (the test site built from the release candidate, with its "New in
   this release" page) only when his review could change something: a decision that is not clear-cut, a fact that
   needs him, or a tiebreak (PRD-S7); then the approval waits for his acceptance. Approve only a run on the tag the
   draft release names. To start the preview: `git fetch --tags`, a worktree at `v<version>`,
   `pnpm install --frozen-lockfile`, then `node scripts/preview.ts`. It packs the tag's
   sources (with the repository's version field, not the release run's tarball), builds the site against that
   tarball, prints the version and serves http://127.0.0.1:4173/new.html until stopped (4173 must be free). It refuses
   when the list in `site/src/release.ts`, which the pull requests of each release rewrite, is for another version
   than the tag, or when the tagged checkout has uncommitted changes.
4. On approval the tarball is published to npm with provenance (a prerelease under the dist-tag of its identifier),
   and the draft release gets the tarball and is published.
5. For a stable version, the Release workflow's `site` job then builds the gallery (`site/dist/gallery`) and its
   `deploy` job deploys it to https://hniedner.github.io/sveltedt/ (`spec/release.md`, REL-12). A prerelease deploys
   nothing.

A declined release is **rejected** in the environment, never left waiting, and its draft is deleted
(`gh release delete v<version>`, which keeps the tag). Its tag stays (`v*` tags can be neither moved nor deleted),
and its changes go into the next release's notes under the next free version. A release run that failed for good
(say, a package check finding, or NVDA failing on the tag's commit) is handled the same way: delete its draft, fix,
and the next release takes its changes. If a run stops after the tag was
created, re-run the Tag job while `main` is still at that commit (it resumes the tag), or start the release by hand:
`gh workflow run release.yml --ref v<version>`. If the finish job fails, the package is on
npm and the release is still a draft: re-run that job. If the site or deploy job fails, the package and the release are
out: re-run the failed jobs while it is the newest release (the site job's artifact is kept 30 days); after that, the
next release deploys. A re-run of an older release's deploy puts its gallery back over the newer one. The
break-glass (a hand publish with two-factor authentication when the workflow cannot publish and a security fix cannot
wait) is PRD-S7's.

## Known limits of the merge rules

- A pull request can change its own gate: the workflow and the scripts it runs come from the pull request. Review
  and code ownership cover it; a check that the gate job runs the gate unchanged is planned.
- Inline suppressions: `pnpm run suppressions` refuses `svelte-ignore`, `@ts-expect-error`, `@ts-nocheck`,
  `jscpd:ignore`, `prettier-ignore` and the coverage hints the V8 provider reads in code files; typescript-eslint's
  `ban-ts-comment` refuses `@ts-ignore`; ESLint ignores its inline configuration. The secret scan ignores gitleaks allow
  comments and refuses a `.gitleaksignore`. A zizmor ignore comment for `unpinned-uses`, `excessive-permissions` or
  `dependabot-cooldown` is refused, and so is a tracked file that `.gitignore` hides, which zizmor skips; another zizmor
  ignore and a change to `.github/zizmor.yml` are covered by review.

- CodeQL merge protection does not apply to Dependabot pull requests analysed by CodeQL default setup.
- CodeQL default setup does not scan pull requests from forks.

Both are GitHub's documented behaviour (see the companion, G10). Review covers them.
