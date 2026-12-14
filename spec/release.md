# Release path: release spec

- **Name:** the path from a merged pull request to a published package: the workflows, the repository files they
  depend on (`package.json`, the lockfile and package-manager settings, the Dependabot configuration), the release
  workflow and the release record.
- **Status:** parts 1a and 1b of the release spec. Later parts add their statements to this file; the trace at the
  end says which requirements the statements so far cover.
- **Scope:** part 1a: the supply-chain rules for the repository's files (PRD-S5); SUP-09 and SUP-10 extend two of
  them to the consumer project's own folder (`consumer/`, `spec/package.md`). Part 1b: the release workflow and the
  publishing path (PRD-S7), and the deploy of the public site from a release (REL-12, PRD-W10). The release record
  (the rest of PRD-S5 and PRD-S7) comes with the trusted-publisher set-up.

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7). SUP-01, SUP-03, SUP-04 and SUP-06 to SUP-10 are checked by the gate
  (steps `supply` and `dependencies`); SUP-02 and SUP-05 are retired (see the trace). REL-02 is tested by its
  behaviour test and REL-08 by the `package` step; REL-09 by its behaviour test and the `supply` step, REL-10 by its
  behaviour test; REL-04 and REL-11 are held by review; the other REL statements are checked by the `supply` step
  (`scripts/check-release.ts`).
- **Test layers.**
  - **static check**: a scan of the repository's files, run in the gate, behind a wrapper that must find a planted
    canary. Each scan reports how many files it read; when it reads none, or a file it needs is missing, it reports
    "could not check", which blocks like a finding (PRD rule 4.0).
  - **review**: held by the review of each change to the files the statement names; no gate step proves it, so the
    trace lists it as held by review, which blocks nothing, and a marker that names it fails (gates.md G6, method
    section 2 step 7).
- **The workflows** are the files under `.github/workflows/`; the actions of this repository are those under
  `.github/actions/`.
- **Jobs, by workflow file and job id.** `ci.yml`: `static`, `browser`, `branded`, `webkit-macos`,
  `budget`, `gate`. `mutation.yml`: `mutation`, `survivors`
  (**the survivors job**: files the survivors in one issue). `dependency-review.yml`: `dependency-review`.
  `scorecard.yml`: `analysis` (**the scorecard job**). `ci.yml` also has `release` (**the release caller**: on a push
  to `main`, calls `tag.yml` after `gate`). `tag.yml`: `tag` (**the tag job**: creates the version tag and the draft
  GitHub release, and starts the release run on the tag). `release.yml`: `build` (**the build job**: packs the
  tarball of the tag), `publish` (**the publish job**: runs `npm publish`), `finish` (**the finish job**: attaches
  the tarball and publishes the GitHub release), `site` (**the site job**: builds the public site's gallery),
  `deploy` (**the deploy job**: deploys the gallery to GitHub Pages), `readers` (**the readers job**: waits for the
  NVDA jobs on the release commit, REL-13).
- **A stable version** is three numbers (`0.2.1`); **a prerelease** adds `-<identifier>.<number>`
  (`0.1.0-rehearsal.0`). **A published release** is a GitHub release that is not a draft. **The shipped files** are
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
  | `contents: write` | the tag job, the release caller and the finish job |
  | `actions: write` | the tag job and the release caller (it starts the release run on the tag) |
  | `id-token: write` | the publish job, the deploy job (GitHub Pages needs it) and the scorecard job |
  | `pages: write` | the deploy job |
  | `security-events: write` | the scorecard job |
  | `issues: write` | the survivors job |

  A job that calls a reusable workflow grants it every scope the called jobs use, so the release caller holds the tag
  job's scopes. The scorecard job as it is on `main` (`security-events: write`, `id-token: write`) passes; the tag
  job and the release caller with `contents: write`, `actions: write` and `checks: read` pass. Canaries:
  `contents: write` in `ci.yml`'s `static` job is a finding; `id-token: write` in the tag job is a finding;
  `contents: write` in the publish job is a finding; `contents: write` in a `release.yml` job named `tag` is a
  finding; `pages: write` in the publish job is a finding; `issues: write`
  in the mutation job is a finding; `packages: write`, `pull-requests: write`, `actions: write` or
  `attestations: write` in any other job, and `issues: write` in any job but the survivors job, is a finding; a job's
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
  check"; the test runs every row as a canary; Svelte declares `^1.2.1` in each row but the last):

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

**REL-01** `tag.yml` MUST run only when the release caller calls it, after `gate` in the run of a push to `main`, or
when it is started by hand with the kind `rehearsal` or `release` chosen (a required choice with no default and
neither as its first entry); its one job, the tag job, MUST run its version and tag steps only after its `decide`
step lets them, and that step MUST always run and read the run's own event, ref, commit and kind.
- The `decide` step's guards, held by the review of each change to it: a run by hand releases only on `main` and only
  after `gate` passed on the commit; nothing is released when `main` has moved past that commit, while a release run
  is open, or while the draft release of an earlier commit exists, and an automatic run releases nothing while no
  stable version has a published release. A run by hand that releases nothing fails; an automatic one says why and
  passes, except for a summary finding (REL-09) or a release list at neither version (REL-10). No workflow starts
  `tag.yml` by a dispatch (only the tag job and the release caller hold `actions: write`, SUP-03).
- Examples: a merge to `main` before the first release tags nothing; the owner starts the rehearsal by hand with
  the kind `rehearsal` and gets `v0.1.0-rehearsal.0`; a run started on another branch, or with no kind, fails before
  any tag; a release pull request merged and another merge a minute later: the first run finds `main` moved and stops,
  and the second releases both while the list is still at their next version (REL-10); a merge while `v0.2.0` waits
  for approval tags nothing, and the next release pull request after it is published releases the rest.
- Reason: the first release and the rehearsal are the owner's to start; the tag ruleset makes every `v*` tag
  permanent, so a tag made by mistake can never be taken back; two releases waiting at once could be approved in the
  wrong order and move `latest` back.
- Layer: static check of the workflows' keys; the guards' shell is not read.
- Traces: PRD-S7.

**REL-02** The next version MUST follow from the shipped commits since the newest published stable release on the
commit's history, by this table; a commit that changes no shipped file (a `package.json` change counts only when it
changes a field other than `scripts`, `devDependencies`, `packageManager` and `prettier`), or whose header is none
of `feat`, `fix` and `perf` and marks no breaking change, releases nothing; the release notes list the released
headers under Added, Changed (a breaking change of another type), Fixed and Performance, after the summary (REL-09).
A published stable release whose tag is not on the commit's history, or a shallow clone, cannot be checked. A
stable release from a published base counts its version from the newest stable tag on the commit's history, a declined
one included (REL-10 counts the same way); its notes still hold every commit since the published base.
- Examples (the test builds each history in a scratch repository):

  | Base | Commits since it | Next version |
  |---|---|---|
  | none | `feat`, `fix` | `0.1.0` |
  | none | `docs` only | no release |
  | `0.1.0` | `fix` or `perf` | `0.1.1` |
  | `0.1.0` | `feat` | `0.2.0` |
  | `0.1.0` | `fix!`, or a `BREAKING CHANGE:` footer | `0.2.0` (below 1.0 a breaking change bumps the minor) |
  | `1.0.0` | `feat!` | `2.0.0` |
  | `1.0.0` | `feat` | `1.1.0` |
  | `0.1.0` | `docs`, `test`, `chore`, `ci`, `style`, `build`, `refactor`, a revert, a `fixup!` | no release |
  | `0.1.0` | `feat(gate)` changing only `scripts/`, `fix(docs)` changing only `spec/` | no release |
  | `0.1.0` | `fix` changing only `README.md` | `0.1.1` |
  | `0.1.0` | `feat(gate)` changing only `scripts` in `package.json` | no release |
  | `0.1.0` | `fix` changing `peerDependencies` | `0.1.1` |
  | `0.1.0` | `refactor(table)!`, or a `chore` with a `BREAKING CHANGE:` footer | `0.2.0`, under Changed |
  | `0.1.0` and `0.2.0` | `fix` | `0.2.1` |
  | `0.1.0`, a published `0.2.0-rehearsal.0` | `fix` | `0.2.0` (a prerelease is never the base) |
  | `0.1.0`, `v0.2.0` tagged and declined | `feat` (in `0.2.0`), `fix` | `0.2.1`, its notes holding both |
  | `0.1.0`, `v0.2.0` tagged and declined | `feat` (in `0.2.0`), `feat` | `0.3.0` |
  | `0.1.0`, `v0.2.0` tagged at the commit, not published | `feat` | `0.2.0` (a re-run resumes) |
  | none, kind `rehearsal` | `feat` | `0.1.0-rehearsal.0`; with that tag on an earlier commit, `0.1.0-rehearsal.1` |

- Reason: PRD-S7 separates a fix release, approved at once, from a minor release, approved after the owner's preview;
  a change to the gate or the docs is no new package; a declined release's changes must reach the next notes.
- Layer: behaviour test of `scripts/release-version.ts` on scratch repositories.
- Traces: PRD-S7.

**REL-03** The tag job's tag step MUST run with the run's own commit and repository and the version step's version,
and stop the job when it fails; its commands MUST create the tag (`git/refs`), then the draft GitHub release
(`gh release create`), then start the release run (`gh workflow run`), in that order.
- Held by the review of each change to the step: it pushes no commit; it creates the tag `v<version>` at the
  validated commit and a draft release of it with the notes of REL-09, and starts the release run on that tag; it
  starts no release run for a tag whose release is published. The repository's rulesets refuse a push to `main` that
  is not a merged pull request and keep a `v*` tag from being moved or deleted.
- Example: after `v0.1.1` is tagged, the Releases page shows a draft "v0.1.1" and the Actions page a Release run on
  `v0.1.1`; `main` has no new commit.
- Reason: PRD-S7 ("it pushes no commit to `main`"); immutable releases lock a tag only when its release is published,
  so the draft keeps a declined release from locking anything more than its tag.
- Layer: static check of the step's keys and the order of its command words; the rest of its shell is not read.
- Traces: PRD-S7.

**REL-04** `release.yml` MUST run only when started by hand, and its publish job MUST need the build job and
download the artifact the build job uploaded.
- Held by the review of each change to `release.yml`. The build job first checks that the run is on a tag
  `v<version>` whose commit is on `main` (its merge-base step), and packs that commit with the tag's version, checks
  the tarball with the package checks (`spec/package.md` part 1 and REL-08) and uploads that tarball. That the tag's
  commit is on `main` rests on that step, the tags the tag job creates and the owner's approval in the `npm`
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
- Examples: `0.1.0-rehearsal.0` publishes with `--tag rehearsal`; `0.1.1` without `--tag`, which sets `latest`. A
  `pnpm publish` in a manifest script, or `npm dist-tag` in the finish job, is a finding, also in a comment.
- Reason: npm's trusted publishing conditions (PRD-S7 step 2); a prerelease must never move `latest`; the environment
  is where the owner's approval waits.
- Layer: static check; a registry command split over two lines, or made by other means than a package manager (`curl`
  to the registry, a third-party publish action), is not read.
- Traces: PRD-S7.

**REL-06** A workflow MUST NOT reference an npm token.
- Examples: `NPM_TOKEN`, `NODE_AUTH_TOKEN`, `_authToken` or a `secrets.` name in a publish path is a finding.
- Reason: PRD-S7 publishes by trusted publishing only; a stored token is a credential that outlives a run.
- Layer: static check.
- Traces: PRD-S7.

**REL-07** The finish job, which attaches the tarball to the draft release and then publishes it, MUST run only after
the publish job succeeded (it needs that job, has no `if`, and nothing in the publish job continues on an error), and
its commands MUST attach the tarball (`gh release upload`) before they publish the release (`gh release edit`).
- Held by the review of each workflow change: every release is created as a draft (REL-03), only the finish job
  edits one, and it publishes a stable version as the latest release and a prerelease as a prerelease.
- Example: the owner rejects the approval: `npm` is unchanged and the release stays a draft.
- Reason: immutable releases: once published, a release's tag and assets are locked; a draft is not.
- Layer: static check of the jobs' keys and the order of the finish job's command words.
- Traces: PRD-S7.

**REL-08** The packed manifest MUST have `repository.url` exactly `git+https://github.com/hniedner/sveltedt.git`
and no `private` field.
- Examples: a missing `repository`, the URL in other case or without `git+`, or `"private": true` is a finding.
- Reason: npm's provenance needs the repository URL to match the repository exactly, case included; a private package
  cannot be published.
- Layer: static check of the packed tarball (the `package` step).
- Traces: PRD-S7.

**REL-09** When there is a release, its notes MUST open with the text of `docs/release-summary.md` (the summary),
followed by `## All changes` and the list of REL-02 one heading level down; the summary MUST hold exactly the sections
`## What changed for adopters`, `## Upgrade impact`, `## Security`, `## Screen readers` and `## Accessibility
reviews`, in that order, each with
text; the Security section MUST name a `GHSA-` or `CVE-` id or say `None`; the Screen readers section MUST open with a
sentence (by convention, which run its versions come from), then hold one list line for each reader and browser pair of
PRD-A5, in the order NVDA with Firefox, NVDA with Chrome, NVDA with Edge, VoiceOver with Safari, and nothing else (an
indented line continues the item above it); a line MUST say either `not run, <reason>`, or, for an NVDA pair, `run, NVDA
<version>, <browser> <version>, Windows <version>, image <name> <version>, <run link>` with the pair's own browser and a
link `https://github.com/hniedner/sveltedt/actions/runs/<id>`, followed by `; rows not run: <id> (#N), ...` naming
exactly the rows that `docs/screen-reader-tasks.md` at the commit marks `not run: #N`, in the table's order, or by
nothing when it marks none (a task script that is missing or cannot be read when a run line is checked is "could not
check", exit 3); VoiceOver's line MUST say `not run` (decision 011); the Accessibility reviews section MUST open with a
sentence (by convention, where the axe items come from), then hold exactly two list lines, the two manual steps of PRD
section 4.3: `Default words (WCAG 1.3.3): reviewed, pass, <text>.` and `axe incomplete items: reviewed, <n> elements,
<run link>, pass, <text>.`, with `n` at least 1 and the run link in the shape above; a line that says `fail` in
place of `pass` is a finding (PRD 4.0: a fail blocks), as is any other line; when a released commit is breaking and a stable
version exists (the tag job: a base; the pull-request check: a stable `v*` tag on the history), the Upgrade impact
section MUST have a sentence that says "breaking" without denying it ("not breaking", "non-breaking", "no breaking
changes" deny it); and when there is a base, the file MUST differ between the base's tag and the commit. Otherwise the
tag job MUST release nothing and fail (also an automatic run, the exception to REL-01's "passes"), with the reason in
its log. For every pull request and push to `main`, REL-10 says when the `static` job holds the summary to this rule
and from which commit it must differ; with no stable `v*` tag on the history, it is held when a commit of the range
would release (REL-02), from the range's base.
- Examples (the test builds each history in a scratch repository):

  | Range | Summary | Result |
  |---|---|---|
  | no base, `feat` | shaped | `0.1.0`; the notes are the summary, `## All changes`, `### Added` |
  | no base, `feat` | missing | finding (exit 1), no notes, no version |
  | no base, `feat` | sections out of order, one empty, or a fourth section | finding |
  | no base, `feat` | Security says neither an id nor `None` | finding |
  | base `v0.1.0`, `fix!` | Upgrade impact "None." or "Not breaking." | finding |
  | no base, `refactor!` | Upgrade impact "Not breaking." | `0.1.0` (nothing released to break) |
  | base `v0.1.0`, `fix` | unchanged since `v0.1.0` | finding: "not rewritten since v0.1.0" |
  | base `v0.1.0`, `fix` | changed since `v0.1.0` | `0.1.1` with the summary |
  | base `v0.1.0`, `docs` only | unchanged | no release, no finding |
  | pull request with a `fix`, no stable tag | unchanged in its range | finding |
  | pull request with a `fix`, no stable tag | changed in its range | pass |
  | pull request with a `docs` commit only, no stable tag | unchanged | pass |
  | no base, `feat` | no `## Screen readers` section | finding |
  | no base, `feat` | Screen readers empty, without its opening sentence, without NVDA with Edge's line, with its pairs out of order or one twice, with a fifth list line, or with any other line after the list | finding |
  | no base, `feat` | an NVDA line with a run's job link, with `NVDA 0.2.1-2026.3` (Guidepup's asset string), or naming another pair's browser | finding |
  | no base, `feat` | VoiceOver's line `not run.` with no reason, or `run, ...`; an NVDA line `not run.` with no reason | finding |
  | no base, `feat` | NVDA with Edge `not run, the job failed in <run link>.` | `0.1.0` |
  | no base, `feat`, the task script marks N15 `not run: #753` | each NVDA line ends `; rows not run: N15 (#753).` | `0.1.0` |
  | no base, `feat`, the task script marks N15 | the NVDA lines name no row, or one of them names N12 and N15 | finding |
  | no base, `feat`, the task script marks no row | the NVDA lines name N15 | finding |
  | no base, `feat`, the task script marks N12 and N15 | the NVDA lines name `N12 (#753), N15 (#753)` | `0.1.0`; in the other order, a finding |
  | no base, `feat` | the task script removed, or unreadable | could not check (exit 3), naming the file |
  | no base, `feat`, the task script removed | every pair `not run, <reason>` | `0.1.0` (no run line reads it) |
  | no base, `feat` | an NVDA line wrapped onto an indented second line | `0.1.0` |
  | no base, `feat` | no `## Accessibility reviews` section; or it empty, without its opening sentence, with its lines swapped or a third line | finding |
  | no base, `feat` | `Default words (WCAG 1.3.3): not reviewed.` | finding |
  | no base, `feat` | either review says `fail` | finding: "a review that failed blocks the release" |
  | no base, `feat` | the axe line `none, <run link>.`, with `0 elements`, with no count, or with a job link | finding |
  | no base, `feat` | the axe line `reviewed, 1 element, <run link>, pass, <text>.` | `0.1.0` |
- Reason: PRD-S7 and PRD-K3: a release's notes say in words what changed, what an upgrade costs and which
  vulnerabilities it fixes (OpenSSF `release_notes`, `release_notes_vulns`); a generated list alone does not. Checking
  each pull request's own commits forces the change that ships to bring its words, and blames no pull request for the
  state of `main`. PRD-D5: these notes are the changelog, and each one's Upgrade impact section is that release's
  upgrade notes, so no `CHANGELOG.md` repeats them and none can drift from them. PRD-A5: the release statement says
  which reader runs are not done, and the versions a release was checked with are recorded per release in the
  repository: the summary at the release's tag is that record, and the notes carry it. The check holds the lines' shape
  and the task script's marks, not that the versions and the link are those of the run the sentence names, that the run
  tested the released code, or that it passed; the NVDA version is that of the build Guidepup installs (decision 010),
  not one read from the running reader. The pull request's review reads them (#760 fills them from the run when a hand
  copy goes wrong). PRD section 4.3 assigns WCAG 1.3.3 (no default word relies on shape or position) and every axe
  *incomplete* item to a manual review in the release record, and rule 4.0 makes a review not recorded "could not
  check": the summary's Accessibility reviews section is that record, so a release cannot go out without both lines,
  nor with one that failed. The review reads the default-word maps of `src/lib/messages.ts` (or their change since the
  base) and the `axe-incomplete-<n>.json` files the browser specs write to each test's output folder (`axeClean` in
  `site/browser/reads.ts`), which CI uploads with the engine jobs' results; it judges each distinct rule and element,
  not each node, as the same few elements recur in many tests. Here too the check holds the shape, not the review.
- Layer: behaviour test of `scripts/release-version.ts`; static check that the `static` job runs it on its range.
- Traces: PRD-S7, PRD-K3, PRD-D5, PRD-A5.

**REL-10** The release list (`site/src/release.ts`, `spec/site.md` section 10) MUST decide when a release starts. T is
the newest stable `v*` tag on the head's history (a tag at the head is the release's own, resumed, never T); N is the
version REL-02 gives the shipped commits since T, with those tags taken as published. For every pull request and push to
`main`, whenever the commits since T release or its own commits change the list or the summary, the `static` job MUST
pass in two states only: the list at T (the changes accumulate; a breaking commit of the range MUST change the summary's
Upgrade impact section in the range, to a sentence that says "breaking" as REL-09 asks), or the list at N (a release
pull request: the summary meets REL-09 and differs from the range's base, or from T when the list was at N at the
range's base already). Any other list, a missing one included, is a finding whose first log line names the list's
version, T and N. With no stable tag on the history, a range with a commit that would release MUST have the list at N.
The tag job MUST read the list for a release from a published base, not for a prerelease, with T and N counted as here:
at N, when a commit since T releases, it releases; at T it releases nothing and says so in its log (an automatic run
passes); at any other version, or with no list, it fails. While the list is at T the summary's shape is not checked:
REL-09 holds it in the release pull request. A list that does not load or exports no version cannot be checked, nor one
with uncommitted changes in the pull-request check (the tag job reads the committed list).
- Examples (the test builds each history in a scratch repository; T is `v0.1.0` unless the row says otherwise):

  | Commits | Release list | Summary | Result |
  |---|---|---|---|
  | a `feat` in the range | `0.1.0` | unchanged | pass: accumulating |
  | a `fix!` in the range | `0.1.0` | Upgrade impact unchanged in the range | finding |
  | a `feat` before the range | moved to `0.2.0` in the range | rewritten in the range | pass: merging it releases |
  | a `feat` before the range | moved to `0.2.0` in the range | changed before the range only | finding |
  | a `feat` before the range, a `fix` in it | `0.2.0` before the range | changed since `v0.1.0` | pass |
  | a `fix` in the range | `0.2.0` | changed | finding: the list is for 0.2.0, T 0.1.0, N 0.1.1 |
  | nothing since `v0.1.0` releases | moved to `0.1.1` in the range | - | finding |
  | a `fix!` in the range | `0.1.0` | Upgrade impact removed, or only Security changed | finding |
  | a `feat` after a declined `v0.2.0` | `0.3.0` | changed | pass (the tag job gives 0.3.0 too) |
  | a `docs` commit only in the range | `0.1.0`, or none | unchanged | pass (the list is not read) |
  | a `fix` in the range | none | changed | finding |
  | no stable tag; a `feat` in the range | `0.1.0` | changed | pass |
  | `v0.2.0` at the head too (a re-run) | `0.2.0` | changed | pass |
  | a `feat` in the range | a syntax error, or uncommitted changes | - | could not check (exit 3) |
  | tag job: a `feat` since `v0.1.0` | `0.1.0` | unchanged | no release, exit 0, the log names 0.1.0 and 0.2.0 |
  | tag job: a `feat` since `v0.1.0` | `0.1.1` | changed | finding (exit 1) |
- Reason: PRD-S7 (owner, 2026-12-11): shipped changes accumulate on `main` until a release pull request sets the list
  to the next version, so features need no long-lived release branch, and the version a release starts at is a state
  the machine checks, not prose. The preview of a release shows its "New in this release" page, and PREV-02 refuses a
  tag whose version is not the list's; 0.2.0 was once tagged with the list still at 0.1.0. Both readers count from the
  newest stable tag, a declined one included, so they agree on the version. Only the version is checked: that the
  entries are the release's new features is the owner's reading of the preview.
- Layer: behaviour test of `scripts/release-version.ts`; the `static` job's step is REL-09's.
- Traces: PRD-S7.

**REL-11** A commit that makes a change PRD-K3 calls breaking MUST mark it as breaking, with `!` before the colon of
its header; a deprecation MUST follow PRD-K3: "Deprecation: in a minor, with a documented replacement and a
development-only warning; removal only in the next major." A change to a token's fallback value MUST be released as
PRD-K3 says: "A change to a token's fallback value is a minor, named in the release notes." `CONTRIBUTING.md` MUST
list the changes PRD-K3 calls breaking.
- Example: a `feat` commit that removes the message key `selectPage`, renames the public class `sdt-row` or moves
  `aria-current="page"` to another element is a review finding without the `!`; as `feat!` it gives the next minor
  below 1.0 (REL-02), and its release's Upgrade impact must say "breaking" (REL-09).
- Reason: PRD-K3. Whether a change breaks an adopter cannot be read from a diff in general (a default role, a default
  English accessible name, a variant's default, the element a hook lands on); the API report (PRD-K1), the token
  table (THEME-02) and the public classes (THEME-09) show the change, the reviewer judges it, and the version (REL-02)
  and the notes (REL-09) follow from the mark.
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
- Examples: `v0.9.0` deploys the gallery once its release is published; `v0.9.0-rehearsal.0` deploys nothing; a
  declined release deploys nothing; a failed deploy re-run a week later still finds the artifact. Canary rows (one per
  clause): the site job without `finish` or `build` in its needs, without its prerelease `if` or with `always()`; the
  site build with `continue-on-error`, or in the build job; the upload without `retention-days`, kept one day, of
  `site/dist` or with hidden files; the deploy job without `site` in its needs, in another environment, self-hosted,
  with an `if`, `continue-on-error` or `contents: write`; a checkout or a `run` step in the deploy job; an `env` on its
  step; `deploy-pages` by tag, or another action as its step.
- Reason: PRD-W10 deploys the public site from each release tag. After the finish job, the site never shows a version
  that is not on npm and on the release page, and the site's toolchain (Vite, Tailwind and their native binaries)
  never runs on the runner, or in the run, before the checked tarball is published. A prerelease would replace the
  stable site with a page nothing links to. The deploy job holds the Pages token, so, like the publish job (REL-05),
  it runs no repository code. Only the gallery is published, never the test site's canary or host pages. The upload's
  default retention of one day would leave a failed deploy only a day to be re-run.
- Layer: static check.
- Traces: PRD-W10.

**REL-13** A release MUST NOT be published before NVDA read the task script on the release commit: the publish job MUST
need the readers job, which MUST pass only once the Windows workflow's (`windows.yml`) run on a push to `main` at the
tag's commit (`github.sha`) has completed with its NVDA jobs for Chrome and Edge concluded `success` (each browser's
jobs found by the name's start, `nvda (chrome` or `nvda (msedge` before `,` or `)`: at least one, every one, their
latest attempt), and MUST fail when one did not or none was found. The readers job, its steps and the publish job MUST
NOT have an `if` or `continue-on-error`. So that every release commit has that run with those jobs, the Windows
workflow's `push` trigger MUST be `branches: [main]` with no `paths`, its `nvda` job MUST run under exactly `if:
inputs.jobs != 'contrast'` with a default browser list (the matrix's fallback after `||`) holding `chrome` and `msedge`,
and that job and its step that runs the task script (`playwright test`) MUST NOT have a `continue-on-error`, nor that
step an `if` or `shell`.
- Held by review: the readers step's shell beyond the order of its command words (the wait, the retry of a failed API
  call and its stop after five failures in a row, the match of the jobs' names, the message, which names both ways out
  of a red: re-run, or the steps of a release run that failed for good); the job's permission (`actions: read`, which
  SUP-03 does not restrict) and that it runs no action and no repository code.
- Examples: a release commit whose push run passed: the readers job passes within a minute and the owner is asked to
  approve; a run still going: the job waits (up to its timeout); NVDA with Edge failed on the release commit: the job
  fails and names the run, whose failed jobs are re-run, then the readers job; a runner failure that does not pass on
  re-runs while a security fix cannot wait: the owner's break-glass publish (PRD-S7), listed in the release record with
  its reason. Canary rows (one per clause): the publish job without the readers job in its needs; an `if` or
  `continue-on-error` on the readers job, the publish job or the readers step; the readers step without the commit, the
  push-event or the branch filter, on another workflow's runs, without the jobs query, without Chrome or without Edge,
  or with the SHA of another source; a `paths` filter on the Windows push, or another branch; the `nvda` job's `if`
  narrowed; Chrome or Edge left out of its default list; `continue-on-error` on the `nvda` job; the task-script step
  with `continue-on-error`, an `if` or a `shell`. Not findings: the nvda `if` written in `${{ }}`, Firefox added to
  either list.
- Reason: PRD release criterion 5 ("The CI-driven screen-reader runs of PRD-A5 are green on the release commit")
  and PRD-S7 ("a minor or major release only after the PRD-A5 checks for it are green"), checked before the owner's
  approval instead of by his reading; every release, patch and prerelease included, since a patch can change what
  NVDA says. The push run is the one every release commit has: the tag job tags only `main`'s head (REL-01), a push
  run is never cancelled (its concurrency group is its own run), and a dispatch may run no NVDA job. The jobs are
  read, not the run's conclusion: a skipped job leaves a run green. Firefox's NVDA job joins the default list when
  PRD-A5 resumes it.
- Layer: static check of the keys and of the order of the readers step's command words.
- Traces: PRD-A5, PRD-S7.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| SUP-01 | PRD-S5 |
| SUP-03 | PRD-S5 |
| SUP-04 | PRD-S5 |
| SUP-06 | PRD-S5 |
| SUP-07 | PRD-S5 |
| SUP-08 | PRD-S5 |
| SUP-09 | PRD-S5 |
| SUP-10 | PRD-S5 |
| REL-01 | PRD-S7 |
| REL-02 | PRD-S7 |
| REL-03 | PRD-S7 |
| REL-04 | PRD-S7 |
| REL-05 | PRD-S7 |
| REL-06 | PRD-S7 |
| REL-07 | PRD-S7 |
| REL-08 | PRD-S7 |
| REL-09 | PRD-S7, PRD-K3, PRD-D5, PRD-A5 |
| REL-10 | PRD-S7 |
| REL-11 | PRD-K3 |
| REL-12 | PRD-W10 |
| REL-13 | PRD-A5, PRD-S7 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-S5 | SUP-01, SUP-03, SUP-04, SUP-06, SUP-07, SUP-08, SUP-09, SUP-10 | in part: "development dependencies locked, installs frozen" is held by the review of each workflow change (pnpm freezes the lockfile in CI by default); "actions pinned by commit SHA" and Dependabot's cooldown are zizmor's, in `ci.yml`'s static job (`pnpm run suppressions` refuses an inline zizmor ignore comment for either, and a tracked file `.gitignore` hides from it; a change to `.github/zizmor.yml` is held by review); the repository settings (secret scanning with push protection, Dependabot alerts and security updates, read-only default token, the required checks) are read by the owner into the release record |
| PRD-S7 | REL-01, REL-02, REL-03, REL-04, REL-05, REL-06, REL-07, REL-08, REL-09, REL-10, REL-13 | in part: the trusted-publisher set-up, the rehearsal, the owner's preview and approval and the release record are the owner's steps; all of REL-04, held by review; what REL-01, REL-03 and REL-07 name as held by review |
| PRD-K3 | REL-09, REL-11 | in part: its release notes (REL-09), and the mark of a breaking change, the deprecation rule and a token's fallback value (REL-11, held by review); the exports paths are PKG-01 of `spec/package.md`, the public classes, the ARIA state selectors and the one-object arguments are `spec/table.md`'s |
| PRD-A5 | REL-09, REL-13 | in part: the release statement of the reader runs and the versions recorded per release (the summary's Screen readers section, REL-09); no publish before the NVDA jobs passed on the release commit (REL-13); the runs themselves are A11Y-50 of `spec/table.md`, whose markers the trace counts as left to the Windows run |
| PRD-W10 | REL-12 | in part: the deploy from each stable release tag; the gallery's pages are `spec/site.md`'s (GAL-01 to GAL-07), the Pages settings the owner's |
| PRD-D5 | REL-09 | in part: the release notes as the changelog and their Upgrade impact section as the upgrade notes (REL-09); `SECURITY.md` (private vulnerability reporting, the support promise) is held by review; that private vulnerability reporting is turned on is a repository setting (`docs/engineering/gates.md`, G13 row S2) |

SUP-05 (every install frozen and every tool pinned, read from `run:` text, the manifest's scripts, `working-directory`,
`shell:` and pnpm/action-setup's version and `run_install`) is retired (#474): its reader of shell text had false passes
and false failures of its own and caught no real mistake in 633 runs; the review of each workflow change holds it. Its
id is not reused; its reading of settings by environment (the `env:` keys and a job container's `options`) and of
pnpm/action-setup's `package_json_file` moved to SUP-06.

SUP-02 (no write scope at the top level of a workflow) is retired (#474): a top-level grant reaches only the jobs
without `permissions` of their own, and SUP-03 judges the grant each of those jobs inherits. Its id is not reused.
