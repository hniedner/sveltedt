# Contributing to SvelteDT

Thank you for your interest. Questions go to [Discussions](https://github.com/hniedner/sveltedt/discussions/categories/q-a),
bugs and ideas to [the issue tracker](https://github.com/hniedner/sveltedt/issues). Everyone taking part follows [the code
of conduct](CODE_OF_CONDUCT.md).

## Your first change

You need Node (the major version in `.node-version`), pnpm (the version in `package.json`'s `packageManager`) and `jq`.

```sh
pnpm install --frozen-lockfile
pnpm site:build   # the test site, which some unit tests read, so it comes first
pnpm test         # the unit tests
```

1. Start from an issue that names the behaviour to add or the defect to fix; open one if there is none.
2. Write the test that fails without your change, then the change. The component is in `src/lib/`, its tests beside it,
   the browser specs in `site/browser/`. `pnpm site:serve` serves the built test site at http://127.0.0.1:4173; stop it
   before the unit tests, which use the same port.
3. Run `pnpm run static` (formatting, lint and types) and the unit tests.
4. If adopters get something new or different, add a changeset with `pnpm changeset`.
5. Open the pull request. CI runs every other check, the browsers included, so you need none of them on your machine.

[What SvelteDT does](docs/features.md) and [what it does not do yet](docs/not-yet.md) say where the work stands. The rest
of this page is the detail behind these steps: [the engineering method](docs/engineering/method.md) is the full version,
and [the companion](docs/engineering/gates.md) says how each check works.

## The gate

An unreviewed branch's `pnpm install` and `pnpm gate` run its code as you, wherever they run: leave them to CI, which
runs a pull request with a read-only token and no secrets. Read such a branch with `git fetch` and
`git diff origin/main...<ref>`, and check it out only in a separate clone without `core.hooksPath`, or with
`git -c core.hooksPath=/dev/null` in front of the checkout, merge or pull command: with the setting in place, git
runs any hook the branch puts in `.githooks/`.

One command runs every check, in order, stopping at the first failure:

```sh
pnpm install --frozen-lockfile
pnpm gate
```

It needs Node (the major version in `.node-version`), pnpm (the version in `package.json`'s `packageManager`), `jq`,
the browsers of the pinned Playwright (`pnpm exec playwright install`; on Linux with `--with-deps`) and 127.0.0.1:4173
to 4179 free (stop `pnpm site:serve` first; 4174 to 4179 are the consumer project's servers). `pnpm run consumer`
installs the consumer apps' packages from the npm registry or a warm pnpm store.

`pnpm gate` is `pnpm gate:push` followed by `pnpm run test:browser`. Each is a script in `package.json`:

- `pnpm run static`: Prettier, ESLint (with the Vitest, Playwright, Svelte and browser-floor rules in
  `eslint.config.mjs`, which refuse a skipped, focused, `todo`, `fixme` or `test.fail` test written in the source; a
  skip decided at run time, such as Vitest's `skipIf` or a `node:test` skip under `scripts/`, is held by review;
  inline configuration is ignored), stylelint over the
  package stylesheet (`stylelint.config.mjs`: the theming rules THEME-01, 04, 12, 46 and 57 and EXP-07) and
  `@eslint/css`'s Baseline rule over it (`eslint.css.config.mjs`, the PRD-E1 floor), a scan for comments that switch a
  check off (`pnpm run suppressions`), tsc over `scripts/`, svelte-check over everything else, jscpd (`.jscpd.json`),
  and the scripts' own tests (`scripts/*.test.ts`, run by `node --test`). The ESLint bans hold THEME-07 (no inline
  style): `scripts/lint-bans.test.ts` plants each banned form and checks that every file under `src/lib` carries them.
- `pnpm run deps`: what ships is `esm-env` (the range Svelte declares) and the `svelte` peer; development versions
  are exact (PRD-S5, SUP-04; `scripts/deps.jq`).
- `pnpm site:build`: Vite builds the test site into `site/dist`, which the site's HTTP tests and the browser specs
  read.
- `pnpm test`: Vitest with coverage, failing below 95 % of `src/`'s lines (`vitest.config.ts`, PRD-G1), then
  `pnpm run test:async`, which compiles the components with Svelte's `experimental.async`, as an adopter's own compiler
  options may, and runs `test/async/` and the files its `BOTH` list shares with the default run. A test written before
  the spec files were retired carries its statement's id in a `// @spec("<id>")` comment above it: keep that comment
  when you change the test, because the id is the test's name in the accessibility statement and in the release
  review. A new test that proves a must names the requirement's id in its title (`"PRD-B6: ..."`).
- `pnpm run size`: size-limit holds the probes' production builds to `.size-limit.json` (PRD-P3, PRD-P5). Before that it
  fails when a figure in the README's Size table is more than 0.3 kB from what it built: write the measured one there.
- `pnpm run consumer`: `scripts/pack.sh` builds and packs the package into `reports/pack/` (publint on the tarball,
  its file list held to `package-files.txt`, `./query`'s file imported in plain Node; after changing what the tarball
  holds, run `sh scripts/pack.sh <dir>` and commit `package-files.txt`). Then `scripts/consumer.sh` installs the
  tarball into a copy of `consumer/` in `reports/consumer/` (a pnpm workspace: the SvelteKit app with Tailwind 4 at
  its root, the plain app without Tailwind in `consumer/plain/`, the Bootstrap 5.3 app in `consumer/bootstrap/`),
  builds the three with their type checks, peer check and stylesheet checks, and plants what the development servers
  need; `playwright.config.ts` serves that copy for `consumer.spec.ts`. The consumer pins `svelte` at the peer floor,
  the lowest version `package.json`'s `peerDependencies.svelte` accepts (CON-16); a raised floor moves the pin in the
  three apps' `package.json` (`consumer.sh` finds one left behind) and their lockfile with it.
- `pnpm run api`: TypeDoc rewrites `docs/api/`, the API reference (PRD-K1); `gate:push` and CI's static job then fail
  when it differs from the committed files (`git status --porcelain docs/api`). After changing the public API or its
  descriptions, commit `docs/api/`.
- `pnpm run test:browser`: Playwright runs `site/browser/` in Chromium, Firefox and WebKit against the built site. A
  failed test keeps its trace in `test-results/`, beside the consumer's development servers' logs; never attach a
  local trace or log to an issue (they can hold local paths). On macOS, Playwright's Firefox has rarely failed to
  launch or to reach a running local server; CI on Linux has not shown it (#217). Rerun it; if a test fails any other
  way, keep `test-results/` and open an issue. Without a prepared consumer copy (`reports/consumer/`) a local run
  leaves `consumer.spec.ts` and the consumer's servers out, so one spec in one engine needs only the site:
  `pnpm site:build && pnpm exec playwright test site/browser/sort.spec.ts --project=chromium`. CI fails instead.

CI (`.github/workflows/ci.yml`) runs the same commands (PRD-G3), one browser engine per job and WebKit also on macOS,
plus the secret scan of the commits and their messages, a check that no workflow names an npm token, actionlint and
zizmor, and the `budget` job: PRD-P2's time budgets in Chromium (`pnpm run budget`), which hold only on CI's runner,
so a local run of it informs and proves nothing. Its `gate` check is required on `main`. Mutation testing runs by
hand before a release, over the new and changed library files or the whole library (gates.md G8).

CI is the proof, so a contributor needs only the steps at the top. A maintainer runs `pnpm gate:push` before a pull
request, and before each later push that changes code, tests, configuration or the site (`pnpm run static` alone for a
text-only change), and the whole `pnpm gate` when the change touches the browser specs, the gate or the build.

## Git hooks and commit headers

Optional: `git config core.hooksPath .githooks` runs gitleaks and Prettier on each commit's staged files, and gitleaks
on its message (it needs gitleaks on `PATH`). CI checks the same, so a clone without hooks loses only time.

Commit headers use the conventional form, `<type>(<scope>): <subject>` (`build`, `chore`, `ci`, `docs`, `feat`, `fix`,
`perf`, `refactor`, `revert`, `style`, `test`), as Dependabot's do. Nothing reads them: the version and the release
notes come from changesets (below).

## How a change is made

- **An issue first.** A change starts from an issue that names the behaviour it adds or the defect it fixes (method
  section 2). The issue and the tests bind; [the features page](docs/features.md) and the guides say what is built. The
  product requirements set the requirements up to 1.0.0 and were retired then; an id that begins with PRD- still names
  one of them in tests and docs, and their text is kept [as last
  held](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md). The spec files
  were retired on 2026-12-17; their statements, [as last
  held](https://github.com/hniedner/sveltedt/tree/2d664e77e093aa25ce6dd16c38570898d83987a0/spec), are history and bind
  nothing. Keep a test's PRD id in its title, and its `// @spec("ID")` comment, when you change the test.
- **Every automated check reports exactly one of pass, fail or could not check.** Could not check blocks like a fail
  and never shows as a pass: a check that cannot run or finds nothing to scan. Where an engine or tool cannot decide a
  criterion (axe's incomplete items among them), the check does not decide it there: the criterion is assigned by name
  to a manual step, and the release pull request's description records that step's pass or fail ([how a release is made](docs/engineering/releasing.md)); a manual step
  not recorded is could not check.
- **Test first, from the outside in.** The acceptance test is written at the outermost layer that can prove the
  behaviour and is shown failing for the right reason before the code is written; the commit message names the break
  that turned it red (method section 2, steps 4-6).
- **One change, one commit**, holding its tests and its code, so no commit holds a failing test.
- **Coverage and mutation:** at least 95 % of `src/`'s lines covered by the Vitest run; the mutation run's
  survivors are killed by tests (method section 4).
- **The connection helper's request fixtures.** A change of what the helper sends turns CONN-37 red: rewrite
  `test/fixtures/connection-requests.json` with `pnpm test src/lib/connection/fixtures.test.ts -u` and review its diff,
  since datatables-backend's tests read that file at a pinned commit, which its session then moves.
- **Alerts on a recorder's dependencies.** The backend recorders (`test/recorders/*`: `requirements.txt`,
  `composer.json`, `pom.xml`) run by hand and never ship, but a Dependabot alert on one of their dependencies is
  dismissed only when it is a false positive, with the reason written in the dismissal. Otherwise it is mitigated: the
  version is raised, and when that changes the backend's own version (`version` in its `backend.json`), its exchange is
  recorded again (`test/recorders/record.ts`).
- **Synthetic data only.** No real data, names or hosts in code, tests or fixtures (method section 9): emails and
  URLs on reserved domains such as example.com, IPs from the documentation or loopback ranges, row ids such as "r01"
  or "row_1", no absolute user path. Review reads them.
- **Licence** (PRD-L1): the package is MIT (`LICENSE`, `package.json`'s `license`); third-party code that ships keeps
  its notice in `NOTICE`.
- **Pull requests** merge with a merge commit after review against the method. Nothing merges automatically.

## What a change means for adopters

**What counts as breaking** (PRD-K3; REL-11): a change that makes one of these says so in its changeset.
PRD-K3: "Breaking: removing an `exports` path or condition (READ); removing or renaming a prop, callback, snippet,
message key or token; changing a payload shape, a default role or a default English accessible name; raising the Svelte
or browser floor; removing or renaming a public class or moving it to another element; removing a documented ARIA state
selector; changing a variant's default or the element a hook lands on." The public classes and the ARIA state selectors
are in the [styling guide](docs/styling.md#classes). "A change to a token's fallback value is a minor, named in the
release notes." "Deprecation: in a minor, with a documented replacement and a development-only warning; removal only in
the next major."

**Changesets.** A pull request that changes what adopters get (the package's code, types, styles or words) adds a
changeset: `pnpm changeset`, the bump and the sentences an adopter reads (`.changeset/README.md`). A breaking change
(the list above) says "Breaking:" and what an application changes; a fixed vulnerability names its `GHSA-` or `CVE-`
id. The review asks for it; nothing in CI does.

How a release is made from them is in [the maintainer's page](docs/engineering/releasing.md).

## Known limits of the merge rules

- A pull request can change its own gate: the workflow and the scripts it runs come from the pull request. Review
  and code ownership cover it; a check that the gate job runs the gate unchanged is planned.
- Inline suppressions: `pnpm run suppressions` (`scripts/suppressions.sh`) refuses `svelte-ignore`,
  `@ts-expect-error`, `@ts-nocheck`, `jscpd:ignore`, `prettier-ignore` and the coverage hints the V8 provider reads in
  code files, Prettier's ignore comment in Markdown, HTML and YAML, every inline zizmor ignore comment, and a tracked
  file that `.gitignore` hides, which zizmor skips; it also fails when git cannot run. typescript-eslint's
  `ban-ts-comment` refuses `@ts-ignore`; ESLint ignores its inline configuration. The secret scan ignores gitleaks
  allow comments and refuses a `.gitleaksignore`. A change to `.github/zizmor.yml` is covered by review.

- CodeQL merge protection does not apply to Dependabot pull requests analysed by CodeQL default setup.
- CodeQL default setup does not scan pull requests from forks.

Both are GitHub's documented behaviour (see the companion, G10). Review covers them.
