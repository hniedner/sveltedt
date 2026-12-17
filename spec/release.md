# Release path: release spec

- **Name:** the path from a merged pull request to a published package: the workflows, the repository files they
  depend on (`package.json`, the lockfile and package-manager settings, the Dependabot configuration), the release
  workflow and the release record.
- **Status:** parts 1a and 1b of the release spec. Later parts add their statements to this file; each statement's
  `Traces:` line names the requirements it covers.
- **Scope:** part 1a: the supply-chain rules for the repository's files (PRD-S5); SUP-09 and SUP-10 extend two of
  them to the consumer project's own folder (`consumer/`, `spec/package.md`). Part 1b: the release workflow and the
  publishing path (PRD-S7), and the deploy of the public site from a release (REL-12, PRD-W10). The release record
  (the rest of PRD-S5 and PRD-S7) is each release's `CHANGELOG.md` section and its release pull request's description,
  which holds the manual reviews of PRD section 4.3; the npm trusted-publisher configuration and the `main` ruleset
  are settings on npm and GitHub, which this repository does not copy.

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7). SUP-01, SUP-03, SUP-04 and SUP-06 to SUP-10 are checked by the gate
  (steps `supply` and `dependencies`); SUP-02 and SUP-05 are retired. REL-08 is checked by `scripts/pack.sh` and
  REL-06 in part by CI's `No npm token` step; the other REL statements are held by review.
- **Test layers.**
  - **static check**: a scan of the repository's files, run in the gate, behind a wrapper that must find a planted
    canary. Each scan reports how many files it read; when it reads none, or a file it needs is missing, it reports
    "could not check", which blocks like a finding (PRD rule 4.0).
  - **review**: held by the review of each change to the files the statement names; no gate step proves it.
- **The workflows** are the files under `.github/workflows/`; the actions of this repository are those under
  `.github/actions/`.
- **Jobs, by workflow file and job id.** `ci.yml`: `static`, `browser`, `branded`, `webkit-macos`,
  `budget`, `gate`. `mutation.yml`: `shards`, `mutation`. `windows.yml`: `site`, `nvda`, `contrast`.
  `dependency-review.yml`: `dependency-review`.
  `scorecard.yml`: `analysis` (**the scorecard job**). `ci.yml` also has `release` (**the release job**: on a push
  to `main`, after `gate`, creates the version tag and the draft GitHub release, and starts the release run on the
  tag). `release.yml`: `build` (**the build job**: packs the
  tarball of the tag), `publish` (**the publish job**: runs `npm publish`), `finish` (**the finish job**: attaches
  the tarball and publishes the GitHub release), `site` (**the site job**: builds the public site's gallery),
  `deploy` (**the deploy job**: deploys the gallery to GitHub Pages).
- **A stable version** is three numbers (`0.2.1`); **a prerelease** adds `-<identifier>.<number>`
  (`0.2.0-next.0`). **A published release** is a GitHub release that is not a draft. **The shipped files** are
  those the packed package is made of: `src/lib/`, `package.json`, `LICENSE`, `NOTICE` and `README.md`.
- **The package manifest** is the `package.json` whose `name` is `@coding_doc/sveltedt`; **the lockfile** is
  `pnpm-lock.yaml` at the repository root; **the package manager's settings** are `pnpm-workspace.yaml` at the root.
- **Exact version.** A version written as three numbers, `11.6.2`; `11`, `^11`, `~11.6` and `latest` are not exact.
- **Data.** Example values are synthetic.
- **Ids.** A statement keeps its id while its meaning stays. A new behaviour takes the next free number in its group.
  A requirement id from `docs/PRD.md` is written `PRD-S5`.

## 1. Supply chain (SUP)

**SUP-01** Every container image a workflow or an action of this repository runs MUST be pinned by its `sha256`
digest.
- Examples (the scan reads the workflows and the actions of this repository; the test runs every row as a canary: a
  workflow file or an action):

  | Image | Result |
  |---|---|
  | a step's `uses: docker://node:22` | finding |
  | a step's `uses: docker://node@sha256:` followed by 64 hex characters | passes |
  | a job's `container: node:22` | finding |
  | a job's `services:` entry with `image: postgres:17` | finding |
  | `container:` or `services:` image `node@sha256:` followed by 64 hex characters | passes |
  | image `node:22@sha256:` followed by 64 hex characters (tag and digest, as Dependabot writes it) | passes |
  | an action's `runs.image: docker://node:22` | finding |
  | an action's `runs.image: Dockerfile` (the Dockerfile's base image is not read) | finding |
  | an action's `runs.image: docker://node@sha256:` followed by 64 hex characters | passes |

  Checked elsewhere: that every action and reusable workflow used from outside this repository is pinned by a full
  40-character commit SHA is zizmor's (its `unpinned-uses` audit, `.github/zizmor.yml`, in `ci.yml`'s static job);
  zizmor's `unpinned-images` audit misses `node:22` at its default persona (MEASURED, zizmor 1.32.0), so images stay
  here. zizmor reads every
  action of the repository; this scan reads those under `.github/actions/` (stated limit: an action elsewhere, which
  review holds, is not read here).
- Reason: a tag can be moved to new code after review; a digest cannot.
- Layer: static check.
- Traces: PRD-S5.

**SUP-03** A write scope a job holds MUST appear only in the jobs this table names; a scope the table does not name is
allowed in no job. A job holds its own `permissions`, or, without them, the workflow's top-level grant.
- Examples (the scan lists every write scope each job holds in every workflow and compares it with this table; the
  test plants each canary in turn):

  | Scope | Allowed only in |
  |---|---|
  | `contents: write` | the release job and the finish job |
  | `actions: write` | the release job (it starts the release run on the tag) |
  | `id-token: write` | the publish job, the deploy job (GitHub Pages needs it) and the scorecard job |
  | `pages: write` | the deploy job |
  | `security-events: write` | the scorecard job |

  The scorecard job as it is on `main` (`security-events: write`, `id-token: write`) passes; the release job with
  `contents: write` and `actions: write` passes. Canaries:
  `contents: write` in `ci.yml`'s `static` job is a finding; `id-token: write` in the release job is a finding;
  `contents: write` in the publish job is a finding; `contents: write` in a `release.yml` job named `tag` is a
  finding; `pages: write` in the publish job is a finding; `issues: write`
  in the mutation job is a finding; `packages: write`, `pull-requests: write`, `actions: write` or
  `attestations: write` in any other job, and `issues: write` in any job, is a finding; a job's
  `permissions: write-all` is a finding. A top-level `contents: write` over `ci.yml`'s `static` job without
  `permissions` of its own is a finding; a top-level `id-token: write` over the publish job without `permissions` of
  its own passes. A top-level write grant that every job overrides reaches no job and passes.

  zizmor's `excessive-permissions` audit reads the same grants but passes a workflow whose one job inherits a top-level
  write (MEASURED, zizmor 1.32.0), so the scan holds it.
- Reason: the token that can create a tag cannot publish, and the token that can publish cannot write to the
  repository; a leak in one job costs only that job's power.
- Layer: static check.
- Traces: PRD-S5.

**SUP-04** The package's `dependencies` MUST be exactly `esm-env`, with the range that the installed Svelte's own
manifest declares for it, and `svelte` MUST be its only peer dependency.
- Examples (the scan reads the package manifest among the files git tracks, so copies under `node_modules` or a
  build folder are never read; no manifest, or more than one, is "could not check"; Svelte's manifest is read from
  the copy the frozen install puts in place, and that manifest missing, or declaring no `esm-env`, is "could not
  check"; the test runs every row as a canary; Svelte declares `^1.2.1` in each row but the last; the Svelte version in the
  peer range is arbitrary, not the package's floor):

  | `package.json` | Result |
  |---|---|
  | `dependencies` `{ "esm-env": "^1.2.1" }`, `peerDependencies` `{ "svelte": "^5.57.1" }` | passes |
  | no `dependencies`, the same peer | finding |
  | `dependencies` `{ "esm-env": "^1.3.0" }`, the same peer | finding |
  | `dependencies` `{ "esm-env": "^1.2.1", "clsx": "^2.0.0" }`, the same peer | finding |
  | `dependencies` `{ "esm-env": "^1.2.1" }`, `peerDependencies` `{ "svelte": "^5.57.1", "tailwindcss": "^4.0.0" }` | finding |
  | `dependencies` `{ "esm-env": "^1.2.1" }`, `optionalDependencies` `{ "x": "1.0.0" }`, the same peer | finding |
  | `dependencies` `{ "esm-env": "^1.2.1" }`, no `peerDependencies` | finding |
  | the first row's manifest, with Svelte's manifest declaring no `esm-env` | could not check |

- Reason: every runtime dependency is code every consumer runs; PRD-S5 allows the Svelte peer only, unless the owner
  decides an exception. The owner took `esm-env` (2026-11-19) for the development-only warning of STK-10 of
  `spec/table.md`, the route Svelte's packaging guide names for a library. Svelte itself depends on it, so the range
  Svelte declares adds no package to any consumer's tree (MEASURED 2026-11-19: Svelte 5.57.3 declares `^1.2.1`, and
  `esm-env` 1.2.2 has no dependencies). Its licence, size and supply-chain exposure are recorded as PRD-S5 asks in the
  decision record `docs/decisions/002-esm-env.md`, which came with its first use, RND-17 of `spec/table.md`.
- Layer: static check.
- Traces: PRD-S5.

**SUP-06** Dependency install scripts MUST NOT run, except for the packages of the reviewed allow-list.
- Examples (the scan reads the package manager's settings; the test runs every row as a canary):

  | Setting | Result |
  |---|---|
  | no package allowed, and an unlisted package with a script fails the install | passes |
  | `esbuild` allowed, with the reason its script must run beside it | passes |
  | `esbuild` allowed as the first entry, with its reason on the line above | passes |
  | `esbuild` allowed with no reason | finding |
  | `esbuild` allowed, with a blank line between it and the reason above | finding |
  | every package allowed | finding |
  | `dangerouslyAllowAllBuilds: false` | passes |
  | an unlisted package with a script only warned about, the install going on | finding |
  | `strictDepBuilds` not written | finding (its default is pnpm's, which may change) |
  | `esbuild` refused (set to `false`) with no reason | passes: refusing needs no reason |
  | `esbuild` left undecided (any value other than `true` or `false`) | finding |
  | a name holding `*` allowed, with a reason | finding |
  | the allow-list written as a flow mapping, `{esbuild: true}` | finding (no reason can stand beside an entry) |
  | a `permissions` setting | finding (its build permission overrides the allow-list and is not read) |
  | an `include`, `configDependencies` or `pnpmfile` setting | finding (settings or hooks from elsewhere) |
  | an allowed entry whose line above is that entry commented out, `# esbuild: true` | finding |
  | a tracked `.npmrc` in any folder, or a `.pnpmfile.cjs` | finding |
  | the package manifest's `packageManager` `pnpm@9.15.9` | finding (an older pnpm ignores these settings) |
  | a `postinstall` script in the package manifest | finding (pnpm runs a project's own install hooks) |
  | a `prepare` script in the manifest of a package of the workspace | finding |
  | a `packages` entry with a glob, `packages/*` | finding (its packages' manifests are not known) |
  | `devEngines.packageManager` pnpm 9.15.9 beside an exact pnpm 12 `packageManager` | finding (pnpm and `pnpm/action-setup` take it first) |
  | a tracked `pnpm-workspace.yaml` in another folder | finding (an install there reads it) |
  | a tracked `package.yaml` | finding (a manifest the scan does not read) |
  | a `postinstall` script in a tracked `tools/package.json`, no project of a workspace | finding (an install in `tools/` runs it) |
  | a workspace package's manifest starting with a byte-order mark | finding (pnpm drops the mark and reads it) |
  | a `patchedDependencies` entry in the root's settings, the dependency pinned and the patch tracked | finding (SUP-10's rule: `windows/` only) |
  | a job `env` `pnpm_config_dangerously_allow_all_builds` | finding (a setting by environment overrides the file) |
  | a step `env` `PNPM_CONFIG_HOME` in an action | finding (it brings a settings file the scan does not read) |
  | `pnpm/action-setup` with `package_json_file` | finding (it may take another manifest's pnpm) |
  | `pnpm/action-setup` with an exact `version` | passes |
  | a job `env` `CI` and `MY_npm_config_x` | passes (no setting) |
  | a workflow `env` `NPM_CONFIG_LOCKFILE` | finding |
  | a job container `env` `XDG_CONFIG_HOME` | finding |
  | a job container's `options` passing `-e pnpm_config_dangerously_allow_all_builds=true` | finding |
  | a job container's `options` with `--env-file` | finding (a file the scan does not read) |
  | a job container's `options` that are a list, not text | finding |
  | a job container's `options` passing `XDG_CONFIG_HOME` | finding |
  | a job container's `options` with the setting split by quotes, `-e "npm_con""fig_lockfile=false"` | finding (the shell joins the word) |
  | a job container's `options` that are an expression, `${{ matrix.opts }}` | finding (they cannot be read) |
  | a job container's `options` `--user 1001` | passes |
  | a step `env` that is an expression, not a mapping | finding (it cannot be read) |
  | `pnpm/action-setup` with no inputs | passes |
  | `pnpm/action-setup` whose inputs are text | finding (they cannot be read) |
  | `pnpm/action-setup` with `version` and `Version` | finding (the runner reads input names without case) |
  | `Pnpm/Action-Setup` with `PACKAGE_JSON_FILE` | finding |
  | `pnpm/action-setup-x` with `package_json_file` (another action) | passes |
  | `pnpm/action-setup` with `package_json_file` in an action | finding |

  The allow-list is the settings' `allowBuilds`, a block mapping (or `{}`, or missing); each allowed entry carries its
  reason in a comment holding a letter after its value on the same line, or on the line directly above it.
  `strictDepBuilds: true` is written. The settings may hold only `packages`, `pmOnFail`, `allowBuilds`,
  `strictDepBuilds`, `dangerouslyAllowAllBuilds` (`false` only), `minimumReleaseAge`, `minimumReleaseAgeExclude`,
  `overrides` and `patchedDependencies` (judged in SUP-10: refused outside `windows/`); any other key is a finding,
  because it is not read (`packages`, `pmOnFail`, the two release-age keys and `overrides` are allowed and not judged
  here: none lets a dependency's script run). These rules are pnpm 12's, so the package manifest's `packageManager` is
  an exact pnpm 12 and it has no `devEngines.packageManager`. A settings file
  other than this one and those of SUP-10, and a manifest written as `package.yaml`, `package.yml` or `package.json5`,
  is a finding. No tracked `package.json` has an install hook (`pnpm:devPreinstall`, `preinstall`, `install`,
  `postinstall`, `preprepare`, `prepare`, `postprepare`): pnpm runs them on every install in its folder, whatever the
  allow-list says; one the scan cannot read is a finding, because pnpm reads more than JSON does (a byte-order mark
  first). In the workflows and actions, an `env:` (of a workflow, a job, its container or a step) that is not a mapping
  or names a key starting with `npm_config_` or `pnpm_config_`, or `XDG_CONFIG_HOME` or `PNPM_CONFIG_HOME`, in any case,
  is a finding (pnpm reads those as settings over the file), and so are a job container's `options` that are not text,
  hold an expression, or name such a key or `--env-file` (read with their quotes and backslashes dropped, as the shell
  drops them), and a `pnpm/action-setup` step whose inputs are not a mapping or hold `package_json_file`. A missing or
  unreadable settings file, or one with a YAML directive (`%YAML`, `%TAG`; so is every file this part's scans read), is
  "could not check". Stated limits: the user's and the runner's global settings, a setting made in `run:` text (an
  `export` or a write to `GITHUB_ENV`), a manifest's `pnpm` field (pnpm 12 does not read it), and whether a reason says
  why.
- Reason: an install script runs with the developer's and the runner's rights before any test or review.
- Layer: static check.
- Traces: PRD-S5.

**SUP-07** The Dependabot configuration MUST cover npm for the repository root and GitHub Actions, each with grouped
version updates.
- Examples (the scan reads `.github/dependabot.yml`; the test runs every row as a canary):

  | Configuration | Result |
  |---|---|
  | `npm` for directory `/` and `github-actions`, each with a `groups` entry for version updates | passes |
  | the `npm` entry with `directories: ["/"]` | passes |
  | a `groups` entry with no `applies-to` (it then applies to version updates) | passes |
  | the `npm` entry missing | finding |
  | the `npm` entry for another directory only | finding |
  | the `npm` entry with `directories: ["/*"]` only | finding (a glob is not read as covering) |
  | the `npm` entry without a group for version updates | finding |
  | the `github-actions` entry without a group for version updates | finding |
  | a group with `applies-to: security-updates` only | finding (no group for version updates) |

  An entry covers a folder for an ecosystem when its `package-ecosystem` is that ecosystem and its `directory`, or one
  of its `directories`, is the folder (one trailing `/` ignored). Every entry that covers a required folder is judged,
  so a clean entry beside it does not excuse it. A missing or unreadable file, or one without `version: 2` and an
  `updates` list of mappings, is "could not check".

  Checked elsewhere: that every entry has a cooldown is zizmor's (its `dependabot-cooldown` audit, `default-days` of at
  least 7 days, `.github/zizmor.yml`); run with `--strict-collection`, zizmor also fails a configuration that breaks
  Dependabot's schema. Held by the review of each change to the file: the keys that narrow or stop the updates
  (`ignore`, `open-pull-requests-limit`, `target-branch`, a cooldown's `semver-*-days`, `include` and `exclude`), and a
  second configuration file (`.github/dependabot.yaml`), which this scan does not read; the one reviewed `ignore` is
  `svelte` for `/consumer` (CON-16).
- Reason: grouped, delayed updates keep the review load small and let a bad release be withdrawn before it lands.
- Layer: static check.
- Traces: PRD-S5.

**SUP-08** A job with the id `dependency-review` MUST run the dependency review on every pull request.
- Examples (the test runs every row as a canary):

  | Workflows | Result |
  |---|---|
  | one workflow on `pull_request` whose job `dependency-review` runs a step using `actions/dependency-review-action` | passes |
  | the same with the job id `review` | finding (the ruleset's required check `dependency-review` would never report) |
  | that job with an `if:` condition | finding |
  | the review step with an `if:` condition | finding |
  | the step or its job with `continue-on-error: true` | finding |
  | the step with `warn-only: true` | finding |
  | the step with `fail-on-severity: low`, `fail-on-scopes: runtime, development`, `allow-licenses` and `allow-ghsas` | passes |
  | the step with `allow-dependencies-licenses: pkg:npm/xmlbuilder@11.0.1`, and `windows/pnpm-lock.yaml` resolving xmlbuilder 11.0.1 only | passes |
  | the same, with that lockfile also resolving xmlbuilder 15.1.1 | finding (the action exempts every version of a name) |
  | the same, with a tracked `package-lock.json` | finding (another package manager's lockfile is not read) |
  | the step with `allow-dependencies-licenses: pkg:npm/xmlbuilder`, no version | finding |
  | the step with `fail-on-severity: critical` | finding |
  | the step with `base-ref` and `head-ref` | finding (a diff of one commit with itself is empty) |
  | a second job `dependency-review`, in another workflow, with an `if:` condition | finding |
  | the step with a `config-file` | finding (its settings are not in the workflow) |
  | the step with `vulnerability-check: false` | finding |
  | the step with `license-check: false` | finding |
  | that job with `needs:` | finding (a failed needed job skips it, and a skipped check passes) |
  | the step only in a workflow on `pull_request_target` | finding |
  | no workflow using `actions/dependency-review-action` | finding |
  | the step only in a workflow on `push` | finding |

  Every job whose id is `dependency-review` is judged. The review step's inputs may only be
  `fail-on-severity: low`, `fail-on-scopes` holding `runtime` and `development`, `allow-licenses` and `allow-ghsas`
  (the reviewed exceptions of decision 001, not judged here), `allow-dependencies-licenses` holding only
  comma-separated `pkg:npm/<name>@<exact version>` entries (decision 001's exemptions; the action ignores the version,
  so a version of such a package in any tracked `pnpm-lock.yaml` that no entry names is a finding, and so, while an
  entry exists, is a tracked lockfile of another package manager, which is not read), `warn-only: false`, `vulnerability-check: true` and
  `license-check: true`; input names are read without regard to case, and a value holding `${{` is a finding.

  Held by the review of each workflow change: the `pull_request` trigger's filters (`paths`, `branches` and their
  `-ignore` forms) and its `types`, which would skip some pull requests; a job `name` that reports as
  `dependency-review`; an `INPUT_` name in an `env:`, which can set an input.

- Reason: a new or changed dependency is reviewed before it can merge; the `main` ruleset requires a check of that
  name, and the release record records that setting.
- Layer: static check.
- Traces: PRD-S5.

**SUP-09** The Dependabot configuration MUST cover npm for the folder of each project with settings of its own, the
consumer project's `/consumer` and the Windows tests' `/windows`, with grouped version updates.
- Examples (the scan reads `.github/dependabot.yml`; the test runs every row as a canary; covering and the group are
  judged as in SUP-07):

  | Configuration | Result |
  |---|---|
  | an `npm` entry for directory `/consumer` with a `groups` entry for version updates | passes |
  | the `npm` entry with `directories: ["/", "/consumer"]`, group as above | passes |
  | no `npm` entry covering `/consumer` | finding |
  | the `/consumer` entry without a group for version updates | finding |
  | an `npm` entry for directory `/windows`, group as above | passes |
  | no `npm` entry covering `/windows` | finding |

  For each folder the statement applies when the repository tracks its `package.json` or `pnpm-workspace.yaml`, as
  SUP-10; with neither, it does not apply to that folder. Break that turns it red: the `/consumer` entry removed from
  the configuration. The cooldown and the keys held by review are as in SUP-07.
- Reason: the consumer project (CON-01 of `spec/package.md`) and the Windows tests (PRD-A5) each have their own
  manifest and lockfile, which the root's entry does not cover; their dependencies need the same delayed, grouped
  updates as the root's.
- Layer: static check.
- Traces: PRD-S5.

**SUP-10** The own package-manager settings of each project with settings of its own, the consumer project
(`consumer/`) and the Windows tests (`windows/`), MUST let no dependency install script run, except for the packages
of the reviewed allow-list, and MUST patch a dependency's code (`patchedDependencies`) only in the Windows tests: for
the exact version their manifest pins, from a tracked `.patch` file directly in `windows/patches/`, for a package not
allowed to build.
- Examples (the scan reads each folder's `pnpm-workspace.yaml`, which the root's settings do not reach because the
  folder is not a member of the root's workspace (the consumer is a workspace of its own, with the members
  `consumer/plain/` and `consumer/bootstrap/`; the Windows tests have no members); each row is judged as in SUP-06;
  the test runs every row as a canary):

  | The folder's settings (`consumer/pnpm-workspace.yaml` unless the row names another file) | Result |
  |---|---|
  | `esbuild` refused (set to `false`), and an unlisted package with a script fails the install | passes |
  | `esbuild` allowed with no reason | finding |
  | every package allowed | finding |
  | an unlisted package with a script only warned about, the install going on | finding |
  | a `postinstall` script in `consumer/package.json` | finding |
  | the consumer's `packageManager` `pnpm@9.15.9` | finding |
  | a `packages` entry with a glob in the consumer's settings | finding |
  | the file missing | could not check |
  | `windows/pnpm-workspace.yaml` allowing no package, an unlisted package with a script failing the install, and an optional dependency removed by an override | passes |
  | every package allowed in `windows/pnpm-workspace.yaml` | finding |
  | a `postinstall` script in `windows/package.json` | finding |
  | a script `build` in `windows/package.json` | passes (not an install hook) |
  | `windows/` patching its pinned `@guidepup/guidepup` from a tracked `windows/patches/` file | passes |
  | the same patch entry in `consumer/pnpm-workspace.yaml` | finding |
  | a patch entry for a version `windows/package.json` does not pin | finding |
  | a patch entry keyed by the version range `windows/package.json` pins | finding |
  | a patch entry keyed by the package name alone | finding |
  | a patch entry whose file is not a tracked `windows/patches/` file | finding |
  | a patch entry whose file is `windows/package.json` | finding |
  | a patch entry for a package `allowBuilds` allows | finding |
  | a patch entry for a package `allowBuilds` allows by version (`name@0.40.0: true`) | finding |

  For each folder the statement applies when the repository tracks its `package.json` or `pnpm-workspace.yaml`; with
  neither, it does not apply to that folder. Each folder's manifest and its `packages` entries are judged as the
  root's in SUP-06 (an exact pnpm 12, no install hook). A patch is judged by its key (`name@x.y.z`, as the manifest
  pins it; pnpm also takes a range or the name alone, which the rule refuses), its file and the package's `allowBuilds`
  entries by name, versioned keys included (pnpm 12 builds a package whose patch adds an install script only under
  `allowBuilds`); what a patch's code does is the pull request's review, not the scan's.

  Break that turns it red: `esbuild: true` with no reason in the consumer's settings.
- Reason: with settings like the root's (no build allowed, unlisted builds failing) the consumer's install refuses
  `esbuild`'s script until `esbuild` is refused by name (MEASURED in this project's probe), and settings that allow
  every script would run code nobody reviewed before any test; SUP-06 states the rule for the repository's own settings,
  this statement for the files of the projects with settings of their own.
- Layer: static check.
- Traces: PRD-S5.

## 2. Release workflow (REL)

**REL-01** CI's release job MUST run only in the run of a push to `main`, after `gate`, and MUST tag a release exactly
when `package.json`'s version (`x.y.z`) has no tag `v<version>` yet: it then creates the tag on the run's commit,
creates the draft GitHub release with that version's `CHANGELOG.md` section as its notes, and starts `release.yml` on
the tag. It MUST release nothing while `main` has moved past the run's commit, a release run is open or a draft
release exists, and it MUST stop when `CHANGELOG.md` has no section for the version.
- Examples: a merge that leaves the version at `0.18.0`, which is tagged, tags nothing; the release pull request's
  `pnpm changeset version` sets `0.19.0` and writes `## 0.19.0` into `CHANGELOG.md`, so its merge tags `v0.19.0`
  with that section as the notes (owner, 2026-12-17); a merge while `v0.19.0` waits for approval releases nothing.
- Reason: the tag ruleset makes every `v*` tag permanent, so a tag made by mistake can never be taken back; two
  releases waiting at once could be approved in the wrong order and move `latest` back.
- Layer: review of each change to the job.
- Traces: PRD-S7.

REL-02, REL-03, REL-09, REL-10 and REL-14 (the version from conventional commits, the summary file and its sections,
the release list's version) were removed on 2026-12-17 with `scripts/release-version.ts` and `tag.yml`: Changesets
writes the version and the notes (owner, 2026-12-17). The release pull request's description holds the release's
evidence (the accessibility reviews of PRD section 4.3, and the screen-reader runs when there are any).

**REL-04** `release.yml` MUST run only when started by hand, and its publish job MUST need the build job and
download the artifact the build job uploaded.
- Held by the review of each change to `release.yml`. The build job first checks that the run is on a tag
  `v<version>` whose commit is on `main` (its merge-base step), checks that package.json's version is the tag's and packs that commit, checks
  the tarball with the package checks (`spec/package.md` section 1 and REL-08, `scripts/pack.sh`) and uploads that tarball. That the tag's
  commit is on `main` rests on that step, the tags the release job creates and the owner's approval in the `npm`
  environment, which admits `v*` tags only; the tag ruleset keeps a `v*` tag from being moved or deleted, but does
  not restrict who creates one or on which commit. A run not started by hand, or a publish job that does not wait for
  the build job, still waits for that approval, and REL-05 holds what the publish job runs.
- Example: a release run started on a branch, or on a tag whose commit is not on `main`, stops in the build job.
- Reason: what is published is exactly the tagged, gated source (PRD-S7 "publishes the build of that tag"); a static
  check of these keys adds little: every run waits for the owner's approval in the `npm` environment, and a publish
  job that does not get the build job's tarball and outputs fails.
- Layer: review.
- Traces: PRD-S7.

**REL-05** The publish job MUST run in the `npm` environment on a GitHub-hosted runner, with no key but its environment,
needs, permissions, runner, steps and timeout, and no workflow-wide `env` or `defaults`, on the Node of `.node-version`
(22.14.0 or later); it MUST run only the actions `download-artifact` (the build job's tarball) and `setup-node` (the
build job's Node), with no other inputs and no step key but `id`, `name`, `uses` and `with`, and one publish step as
reviewed, line for line, with no key but `id`, `name`, `env` and `run`, which stops unless npm is 11.5.1 or later and
runs one `npm publish ./<tarball>`, with `--tag <identifier>` for every prerelease. Any other line of a workflow's or an
action's step (its `run:` or a text input) or of the package manifest's scripts MUST NOT name, as a word in any case, a
package manager (`pnpm`, `pn`, `pnpx`, `pnx`, `npm`, `npx`, `yarn`, `yarnpkg`, `corepack`, `bun`) together with a
registry command (`publish`, `unpublish`, `dist-tag`, `dist-tags`, `deprecate`, `undeprecate`, `owner`, `author`,
`access`, `team`, `org`, `star`, `unstar`, `token`, `adduser`, `add-user`, `login`, `logout`, `hook`, `trust`).
- Examples: a prerelease `0.2.0-next.0` publishes with `--tag next`; `0.1.1` without `--tag`, which sets `latest`. A
  `pnpm publish` in a manifest script, or `npm dist-tag` in the finish job, is a review finding.
- Reason: npm's trusted publishing conditions (PRD-S7 step 2); a prerelease must never move `latest`; the environment
  is where the owner's approval waits.
- Layer: review of each change to a workflow, an action or the manifest's scripts.
- Traces: PRD-S7.

**REL-06** A workflow MUST NOT reference an npm token.
- Examples: CI's static job runs `! git grep -nE 'secrets[.]|_auth[T]oken|NPM_[T]OKEN' -- .github`, so a
  `secrets.` reference, an `_authToken` line or `NPM_TOKEN` under `.github/` fails it; a `NODE_AUTH_TOKEN` set from
  anything else is a review finding.
- Reason: PRD-S7 publishes by trusted publishing only; a stored token is a credential that outlives a run.
- Layer: static check (the one `git grep` line) and review.
- Traces: PRD-S7.

**REL-07** The finish job, which attaches the tarball to the draft release and then publishes it, MUST run only after
the publish job succeeded (it needs that job, has no `if`, and nothing in the publish job continues on an error), and
its commands MUST attach the tarball (`gh release upload`) before they publish the release (`gh release edit`).
- Held by the review of each workflow change: every release is created as a draft (REL-01), only the finish job
  edits one, and it publishes a stable version as the latest release and a prerelease as a prerelease.
- Example: the owner rejects the approval: `npm` is unchanged and the release stays a draft.
- Reason: immutable releases: once published, a release's tag and assets are locked; a draft is not.
- Layer: review.
- Traces: PRD-S7.

**REL-08** The packed manifest MUST have `repository.url` exactly `git+https://github.com/hniedner/sveltedt.git`
and no `private` field.
- Examples: a missing `repository`, the URL in other case or without `git+`, or `"private": true` is a finding.
- Reason: npm's provenance needs the repository URL to match the repository exactly, case included; a private package
  cannot be published.
- Layer: static check of the packed tarball (`scripts/pack.sh`).
- Traces: PRD-S7.

**REL-11** A change PRD-K3 calls breaking MUST be marked so in its changeset: `major` from 1.0.0 (`minor` while the
version is 0.x), with the sentence an adopter reads saying it is breaking and what an application changes; a
deprecation MUST follow PRD-K3: "Deprecation: in a minor, with a documented replacement and a development-only
warning; removal only in the next major." A change to a token's fallback value MUST be released as PRD-K3 says: "A
change to a token's fallback value is a minor, named in the release notes." `CONTRIBUTING.md` MUST list the changes
PRD-K3 calls breaking.
- Example: a pull request that removes the message key `selectPage`, renames the public class `sdt-row` or moves
  `aria-current="page"` to another element adds a changeset that says "Breaking:" and the edit an application makes;
  without it, a review finding.
- Reason: PRD-K3. Whether a change breaks an adopter cannot be read from a diff in general; the reviewer judges it,
  and the changeset carries the judgment into the version and the notes.
- Layer: review.
- Traces: PRD-K3.

**REL-12** The site job MUST need the build job and the finish job and be skipped for a prerelease (its `if` runs it
only when the build job's version holds no `-`). It MUST build the site (`pnpm site:build`, in a step with no `if`,
`continue-on-error` or `shell`) and upload only its gallery folder, `site/dist/gallery`, with
`actions/upload-pages-artifact`, kept for 30 days; no other job of `release.yml` MUST build the site or upload a Pages
artifact. The deploy job MUST need the site job and run in the `github-pages` environment on a GitHub-hosted runner,
with no permission but `pages` and `id-token` (`write`, which the deploy needs) and no key but its environment,
needs, permissions, runner, steps and timeout. Its one step MUST be `actions/deploy-pages`, pinned by commit SHA,
with no key but `id`, `name` and `uses`.
- Held by review: what the gallery holds (`spec/site.md` section 14). The `github-pages` environment admits `main`
  and `v*` tags, and Pages builds from GitHub Actions (repository settings).
- Examples: `v0.9.0` deploys the gallery once its release is published; `v0.9.0-next.0` deploys nothing; a
  declined release deploys nothing; a failed deploy re-run a week later still finds the artifact.
- Reason: PRD-W10 deploys the public site from each release tag. After the finish job, the site never shows a version
  that is not on npm and on the release page, and the site's toolchain (Vite, Tailwind and their native binaries)
  never runs on the runner, or in the run, before the checked tarball is published. A prerelease would replace the
  stable site with a page nothing links to. The deploy job holds the Pages token, so, like the publish job (REL-05),
  it runs no repository code. Only the gallery is published, never the test site's canary or host pages. The upload's
  default retention of one day would leave a failed deploy only a day to be re-run.
- Layer: review.
- Traces: PRD-W10.
