# Release path: release spec

- **Name:** the path from a merged pull request to a published package: the workflows, the repository files they
  depend on (`package.json`, the lockfile and package-manager settings, the Dependabot configuration), the release
  workflow and the release record.
- **Status:** parts 1a and 1b of the release spec. Later parts add their statements to this file; the trace at the
  end says which requirements the statements so far cover.
- **Scope:** part 1a: the supply-chain rules for the repository's files (PRD-S5); SUP-09 and SUP-10 extend two of
  them to the consumer project's own folder (`consumer/`, `spec/package.md`). Part 1b: the release workflow and the
  publishing path (PRD-S7). The release record (the rest of PRD-S5 and PRD-S7) comes with the trusted-publisher
  set-up.

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7). SUP-01 to SUP-10 are checked by the gate (steps `supply` and
  `dependencies`). REL-02 is tested by its behaviour test and REL-08 by the `package` step; REL-09 by its behaviour
  test and the `supply` step, REL-10 by its behaviour test; REL-04 is held by review; the other REL statements are
  checked by the `supply` step (`scripts/check-release.ts`).
- **Test layers.**
  - **static check**: a scan of the repository's files, run in the gate, behind a wrapper that must find a planted
    canary. Each scan reports how many files it read; when it reads none, or a file it needs is missing, it reports
    "could not check", which blocks like a finding (PRD rule 4.0).
  - **review**: held by the review of each change to the files the statement names; no gate step proves it, so the
    trace lists it as not yet tested, which blocks the close of its milestone and 1.0 (method section 2 step 7).
- **The workflows** are the files under `.github/workflows/`; the actions of this repository are those under
  `.github/actions/`.
- **Jobs, by workflow file and job id.** `ci.yml`: `static`, `browser`, `branded`, `webkit-macos`,
  `gate`. `mutation.yml`: `mutation`, `survivors`
  (**the survivors job**: files the survivors in one issue). `dependency-review.yml`: `dependency-review`.
  `scorecard.yml`: `analysis` (**the scorecard job**). `ci.yml` also has `release` (**the release caller**: on a push
  to `main`, calls `tag.yml` after `gate`). `tag.yml`: `tag` (**the tag job**: creates the version tag and the draft
  GitHub release, and starts the release run on the tag). `release.yml`: `build` (**the build job**: packs the
  tarball of the tag), `publish` (**the publish job**: runs `npm publish`), `finish` (**the finish job**: attaches
  the tarball and publishes the GitHub release), `deploy` (**the deploy job**, not written yet: deploys the public
  site to GitHub Pages).
- **A stable version** is three numbers (`0.2.1`); **a prerelease** adds `-<identifier>.<number>`
  (`0.1.0-rehearsal.0`). **A published release** is a GitHub release that is not a draft. **The shipped files** are
  those the packed package is made of: `src/lib/`, `package.json`, `LICENSE`, `NOTICE` and `README.md`.
- **The package manifest** is the `package.json` whose `name` is `@coding_doc/sveltedt`; **the lockfile** is
  `pnpm-lock.yaml` at the repository root; **the package manager's settings** are `pnpm-workspace.yaml` at the root.
- **Exact version.** A version written as three numbers, `11.6.2`; `11`, `^11`, `~11.6` and `latest` are not exact.
- **A package-manager command** starts at a word `pnpm`, `pn`, `pnpx`, `pnx`, `npm`, `npx`, `yarn`, `yarnpkg` or
  `corepack` (also as the last part of a path) anywhere in a line of a `run:` block or of a script of the package
  manifest (also after `sudo`, `env` or `$(`), and ends at the line's end or its next `&&`, `||`, `;`, `|` or `&`; a
  line ending in `\` goes on in the next, unless the `\` is in a comment. A `#` that starts a word ends the line when
  no quote or backslash comes before it, outside a comment, in the `run:` block or script. The words after `corepack
  enable` or `corepack disable` name package managers and run nothing. Its subcommand is its first word not starting
  with `-`; an option before it other than `-s`, `-g` and their long forms makes it unreadable, and an option that
  picks another package of the workspace or changes which packages it reads (`-C`, `--dir`, `-F`, `-r`, `--recursive`,
  `-w`, `--prefix`, `--cwd`, and every long option holding `filter` or `workspace`, such as `--filter-prod`,
  `--workspaces` or `--ignore-workspace`; also written `--name=value`), and a short option of more than one letter
  (`-ws`, `-rw`, `-Csub`), is a finding anywhere in the command: the scan reads the root package manifest only.
- **An install** is a step that may fetch packages: every package-manager command except those known to fetch
  nothing, and the `pnpm/action-setup` action. Known to fetch nothing: the subcommands `run`, `exec` (pnpm), `test`,
  `licenses`, `publish`, `pack`, `why`, `list`, `ls`, `audit` (without `fix` or `--fix`), `view`, `help`, `store
  path`, `config get`, a script name of the package manifest that is not a built-in command of pnpm or yarn (pnpm
  and yarn), and `corepack enable` or `disable`. So an install the scan does not know (`pnpm update`, `pnpm fetch`,
  `npm install-test`, a missing subcommand, one holding `$`) is a finding, never an unread pass; so is any use of an
  installer of another ecosystem (`go`, `uv`, `uvx`, `pip`, `pip3`, `pipx`, `cargo`, `gem`, `bun`, `bunx`, `deno`,
  `brew`, `apt`, `apt-get`), any `${{` in `run:` text, a step's `shell:` other than `bash` or `sh`, a
  package-manager setting by environment (an `npm_config_` or `pnpm_config_` name anywhere in `run:` text, read with
  its quotes and backslashes dropped as the shell drops them; that name or `XDG_CONFIG_HOME` as a key of a workflow's,
  job's, job container's or step's `env:`; an expression naming `env` (`github.env`) in an `env:` value; an `env:`
  that is not a mapping; a job container's `options` that are not text, or name such a setting or `XDG_CONFIG_HOME`
  or hold `--env-file`), and any mention in `run:` text
  of `.npmrc`, `.pnpmfile`, `pnpm-workspace.yaml`, `.config/pnpm`, `XDG_CONFIG_HOME` or `GITHUB_ENV` (a write to one
  of them can change how a later install runs). **A tool
  install** is `install`, `i` or `add` with `--global` or `-g` (not yarn), `pnpm dlx`, `yarn dlx`, `npx`, `pnpx`,
  `pnx`, `npm exec`, `corepack prepare` or the `pnpm/action-setup` action (which installs pnpm itself). Its packages
  are the values of `--package` or `-p` or, with none, its first word after the subcommand not starting with `-`
  (`dlx`, `npx`, `pnpx`, `pnx`, `npm exec`), or every such word (the others); when that first package is a package
  manager, the command given to it is judged too. The action passes with an exact `version`, or with none when the
  package manifest's `packageManager` is an exact pnpm; its input names are read without regard to case, and
  `package_json_file` is a finding. The action's `run_install: true` and every other install are dependency
  installs; only `pnpm install` and `pnpm i` can be frozen: with `--frozen-lockfile`, no option other than
  `--offline`, `--prefer-offline`, `--ignore-scripts`, `-s` and `--silent` (so an option naming the lockfile, a
  `--config.` option or one that lets install scripts run is a finding), and no package. A word holding `$` in an
  install is a finding: its value cannot be read. A download pinned by a checksum (`curl` and `sha256sum`) is not an
  install. Stated limits: a heredoc, a called script file, `eval`, a command name held in a variable (`$PM install`),
  a job's `defaults.run.shell`, an action other than `pnpm/action-setup` that installs, and a `PATH` change
  (`GITHUB_PATH`) are not read as above.
- **Data.** Example values are synthetic.
- **Ids.** A statement keeps its id while its meaning stays. A new behaviour takes the next free number in its group.
  A requirement id from `docs/PRD.md` is written `PRD-S5`.

## 1. Supply chain (SUP)

**SUP-01** Every action and reusable workflow a workflow uses from outside this repository MUST be pinned by a full
40-character commit SHA, and every container image by its `sha256` digest.
- Examples (the scan reads the workflows and the actions of this repository; a local path passes only when it names
  an action or a workflow file the scan reads; the test runs every row as a canary: a workflow file, an action or
  both):

  | `uses:` value | Result |
  |---|---|
  | `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` | passes |
  | `./.github/actions/setup` (an action in this repository, whose `action.yml` the scan reads) | passes |
  | `./tools/x` (a local action outside `.github/actions/`, which the scan does not read) | finding |
  | a step's `./.github/workflows/d` (an action beside the workflows, which the scan does not read) | finding |
  | `actions/checkout@v4` | finding |
  | `actions/checkout@main` | finding |
  | `actions/checkout@3d3c42e` (a short SHA) | finding |
  | `docker://node:22` | finding |
  | `docker://node@sha256:` followed by 64 hex characters | passes |
  | a job's `uses: hniedner/workflows/.github/workflows/x.yml@v1` (a reusable workflow by tag) | finding |
  | a job's `uses: ./.github/workflows/x.yml` (a reusable workflow in this repository) | passes |
  | a job's `container: node:22` | finding |
  | a job's `services:` entry with `image: postgres:17` | finding |
  | `container:` or `services:` image `node@sha256:` followed by 64 hex characters | passes |
  | image `node:22@sha256:` followed by 64 hex characters (tag and digest, as Dependabot writes it) | passes |
  | `./.github/actions/none` (no `action.yml` there that the scan reads: missing, or behind a symlinked folder) | finding |
  | a composite action under `.github/actions/` whose step uses `actions/checkout@v4` | finding |
  | an action's `runs.image: docker://node:22` | finding |
  | an action's `runs.image: Dockerfile` (the Dockerfile's base image is not read) | finding |
  | an action's `runs.image: docker://node@sha256:` followed by 64 hex characters | passes |

- Reason: a tag or branch can be moved to new code after review; a full SHA or digest cannot.
- Layer: static check.
- Traces: PRD-S5.

**SUP-02** Every workflow MUST grant its token no write scope at the top level.
- Examples (the test runs every row as the top-level `permissions` of a canary workflow):

  | Top-level `permissions` | Result |
  |---|---|
  | `contents: read` | passes |
  | `{}` | passes |
  | `read-all` | passes |
  | missing | finding |
  | `write-all` | finding |
  | `contents: write` | finding |
  | `id-token: write` | finding |

  A job may widen its own permissions; SUP-03 limits where.
- Reason: a job that needs a write scope names it, so every other job runs read-only even if the repository default
  changes.
- Layer: static check.
- Traces: PRD-S5.

**SUP-03** A job-level write scope MUST appear only in the jobs this table names; a scope the table does not name is
allowed in no job.
- Examples (the scan lists every job-level write scope in every workflow and compares it with this table; the test
  plants each canary in turn):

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
  `permissions: write-all` is a finding.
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

**SUP-05** Every dependency install in a workflow MUST install from the committed lockfile unchanged, and every tool
install MUST name an exact version.
- Examples (the test runs every row as a canary; a command row as a step of a canary workflow, alone and inside a
  multi-line `run:` block):

  | Step | Result |
  |---|---|
  | `pnpm install --frozen-lockfile` | passes |
  | `pnpm install` | finding |
  | `pnpm install --no-frozen-lockfile` | finding |
  | `pnpm install --lockfile-only` | finding |
  | `pnpm install --frozen-lockfile=false` | finding |
  | `pnpm install --frozen-lockfile $FLAGS` | finding (`$FLAGS` cannot be read) |
  | `pnpm -C site install` | finding |
  | `pnpm/action-setup` with `run_install: true` | finding |
  | `pnpm i` | finding |
  | `pnpm add left-pad` | finding |
  | `pnpm add left-pad@1.3.0` (a dependency install, even at an exact version) | finding |
  | `pnpm/action-setup` with `version: 10` | finding |
  | `pnpm/action-setup` with no `version` (it reads the exact `packageManager` of `package.json`) | passes |
  | `curl -fsSL -o x.tgz <url>` then `sha256sum -c` (a checksum-pinned download) | passes |
  | `npm install` | finding |
  | `npm ci` | finding (the repository's lockfile is pnpm's) |
  | `yarn install` | finding |
  | `npm install --global npm@11.6.2` (a tool at a pinned version, not a dependency) | passes |
  | `npm install --global npm@latest` | finding |
  | `npm install --global npm@^11` | finding |
  | `pnpm dlx publint@0.3.12` | passes |
  | `npx publint@0.3.12` | passes |
  | `npx -p publint@0.3.12 publint` | passes |
  | `pnpm dlx publint` | finding |
  | `npx publint` | finding |
  | `npx -p publint publint@0.3.12` | finding (the package is `publint`, unversioned) |
  | `npm exec publint` | finding |
  | `corepack prepare pnpm@11.6.2 --activate` | passes |
  | `corepack prepare pnpm@latest --activate` | finding |
  | `echo ready && sudo npm ci` | finding |
  | `pnpm update` | finding (not known to fetch nothing) |
  | `pnpm $CMD` | finding |
  | `pnpm install --frozen-lockfile --config.lockfile=false` | finding |
  | `pnpm install --frozen-lockfile left-pad` | finding (a package named) |
  | `pnpm install --frozen-lockfile --dangerously-allow-all-builds` | finding (it lets every install script run) |
  | `pnpm install --frozen-lockfile --allow-build=esbuild` | finding |
  | `pnpm install --frozen-lockfile --offline` | passes |
  | `npm --prefix test install` | finding (an option before the subcommand that the scan does not read) |
  | `pnpm --dir test install` | finding (another package of the workspace) |
  | `pnpm --filter app gate` | finding (another package's script, not read) |
  | `pnpm --filter-prod app gate` | finding |
  | `pnpm test --filter=app` | finding |
  | `pnpm install --frozen-lockfile -Csub` | finding |
  | `npm run build --workspaces` | finding |
  | `npm test -ws` | finding |
  | `npm audit fix` | finding |
  | `npx pnpm@11.6.2 add left-pad` | finding (the pinned pnpm runs an install) |
  | `corepack enable pnpm` | passes (not an install) |
  | `go install example.com/tool@latest` | finding (an installer of another ecosystem) |
  | `yarnpkg add left-pad` | finding |
  | `pnpm install # --frozen-lockfile` | finding (the flag is a comment) |
  | `echo setup # note \` then `pnpm add left-pad` on the next line | finding (a comment does not continue) |
  | `echo "a` then `# " && pnpm add left-pad` on the next line | finding (the `#` is inside a quote) |
  | `echo \ #; pnpm add left-pad` | finding (the space is escaped, so the `#` starts no comment) |
  | `npm_config_lockfile=false pnpm install --frozen-lockfile` | finding |
  | a step with `env: {npm_config_lockfile: "false"}` | finding |
  | a job container with `env: {npm_config_lockfile: "false"}` | finding |
  | a job container with `options: -e npm_config_lockfile=false` | finding |
  | `export npm_config_lockfile` | finding (a setting by environment, its value set elsewhere) |
  | `export pnpm\_config_dangerously_allow_all_builds=true` | finding (the shell drops the backslash) |
  | a step with `env: {XDG_CONFIG_HOME: ci}` | finding (pnpm reads its settings from there) |
  | `echo "lockfile: false" >> pnpm-workspace.yaml` | finding |
  | `echo "$SETTING" >> "$GITHUB_ENV"` | finding (a later step's environment, unread) |
  | `pnpm ${{ inputs.cmd }}` | finding |
  | `pnpm update` where the package manifest has a script `update` | finding (the built-in runs) |
  | a package manifest script `lint: npx publint` | finding |
  | a step with `shell: python {0}` | finding |
  | a step with `working-directory: windows` running `pnpm install --frozen-lockfile` | passes (a project folder of SUP-10) |
  | a step with `working-directory: tools` | finding (a `pnpm <script>` there runs a manifest the scan does not read) |
  | a job with `defaults.run.working-directory: tools` | finding |
  | a workflow with `defaults.run.working-directory: tools` | finding |
  | `Pnpm/Action-Setup` with `run_install: true` | finding |
  | `pnpm/action-setup` with `RUN_INSTALL: true` | finding |
  | `pnpm/action-setup` with no version and `packageManager` `pnpm@11` | finding |
  | `pnpm i` in a composite action | finding |
  | `npm publish` | passes (not an install) |
  | `pnpm gate` | passes (a script of the package manifest) |
  | `pnpm run build` | passes (not an install) |
  | `pnpm exec playwright test` | passes (not an install) |
  | `corepack enable` | passes (not an install) |
  | `test "$(pnpm licenses list --json \| jq 'has("Unknown")')" = false` | passes (not an install) |

- Reason: development dependencies stay locked (PRD-S5): an install that may rewrite the lockfile, or a tool at a
  floating version, can pull code nobody reviewed.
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
  | a script `gate` in `site/package.json`, a package of the workspace | finding (SUP-05 reads the root's scripts only) |
  | a script `gate` in a tracked `tools/package.json`, which `cd tools && pnpm gate` would run | finding |
  | the same `tools/package.json` starting with a byte-order mark | finding (pnpm drops the mark and runs the script) |

  The allow-list is the settings' `allowBuilds`, a block mapping (or `{}`, or missing); each allowed entry carries its
  reason in a comment holding a letter after its value on the same line, or on the line directly above it.
  `strictDepBuilds: true` is written. The settings may hold only `packages`, `pmOnFail`, `allowBuilds`,
  `strictDepBuilds`, `dangerouslyAllowAllBuilds` (`false` only), `minimumReleaseAge`, `minimumReleaseAgeExclude` and
  `overrides`; any other key is a finding, because it is not read (`packages`, `pmOnFail`, the two release-age keys
  and `overrides` are allowed and not judged here: none lets a dependency's script run). These rules are pnpm 12's,
  so the package manifest's `packageManager` is an exact pnpm 12 and it has no `devEngines.packageManager`. A
  settings file other than this one and those of SUP-10, and a manifest written as `package.yaml`, `package.yml` or
  `package.json5`, is a finding. The root's manifest has no install hook (`pnpm:devPreinstall`, `preinstall`,
  `install`, `postinstall`, `preprepare`, `prepare`, `postprepare`): pnpm runs them on every install, whatever the
  allow-list says. Every other tracked `package.json` (a `packages` entry, a literal folder holding one, or any other)
  holds no script at all: SUP-05 reads the root's scripts only, and a `cd` or a `working-directory` into its folder
  would run them unread; one the scan cannot read is a finding, because pnpm reads more than JSON does (a
  byte-order mark first). A missing or unreadable settings file, or one with a YAML directive (`%YAML`,
  `%TAG`; so is every file this part's scans read), is "could not check". Stated limits: the user's and the runner's
  global settings, a manifest's `pnpm` field (pnpm 12 does not read it), and whether a reason says why.
- Reason: an install script runs with the developer's and the runner's rights before any test or review.
- Layer: static check.
- Traces: PRD-S5.

**SUP-07** The Dependabot configuration MUST cover npm for the repository root and GitHub Actions, each with a
cooldown whose every day field is at least 1, and grouped version updates.
- Examples (the scan reads `.github/dependabot.yml`; the test runs every row as a canary):

  | Configuration | Result |
  |---|---|
  | `npm` for directory `/` and `github-actions`, each with a cooldown of at least 1 day and a `groups` entry for version updates | passes |
  | the `npm` entry with `directories: ["/"]` | passes |
  | a `groups` entry with no `applies-to` (it then applies to version updates) | passes |
  | the `npm` entry missing | finding |
  | the `npm` entry for another directory only | finding |
  | the `github-actions` entry without `cooldown` | finding |
  | the `npm` entry without a group for version updates | finding |
  | the `github-actions` entry without a group for version updates | finding |
  | a group with `applies-to: security-updates` only | finding (no group for version updates) |
  | a cooldown of `default-days: 0` | finding |
  | an `npm` cooldown of `semver-patch-days: 3` and no other field | passes |
  | an `npm` cooldown of `default-days: 0` and `semver-patch-days: 3` | finding |
  | the `github-actions` cooldown with `semver-major-days: 30` | finding (GitHub Actions reads `default-days` only) |
  | the `npm` entry with `open-pull-requests-limit: 0` | finding (version updates turned off) |
  | the `npm` entry with `target-branch: next` | finding (a key the scan does not read) |
  | the `npm` entry with an `ignore` entry `dependency-name: "*"` | finding (every update ignored) |
  | the `npm` entry with `directories: ["/*"]` only | finding (a glob is not read as covering) |
  | the `npm` entry with an `ignore` entry `dependency-name: vite` | finding (an ignore also stops security updates) |
  | an `npm` cooldown of `default-days: 7` and `exclude: ["*"]` | finding (every dependency taken out of the delay) |
  | a further `npm` entry for `/site` without `cooldown` | finding (every entry is judged) |

  An entry covers a folder for an ecosystem when its `package-ecosystem` is that ecosystem and its `directory`, or one
  of its `directories`, is the folder (one trailing `/` ignored). Every entry is judged, under the statement of each
  required folder it covers (SUP-07 when it covers none). Its `package-ecosystem` is `npm` or `github-actions`; it has
  either a `directory` or a non-empty `directories` list of folders, not both. Its keys may only be
  `package-ecosystem`, `directory`, `directories`, `schedule`, `commit-message`, `cooldown`, `groups`, `ignore` and
  `open-pull-requests-limit` (at least 1). The one allowed `ignore` is `dependency-name: svelte` in the `npm` entry
  for `/consumer` alone (CON-16): Dependabot's `ignore` stops security updates too. Its `cooldown` holds at least one
  of `default-days`, `semver-major-days`, `semver-minor-days` and `semver-patch-days` (for GitHub Actions
  `default-days`), each a whole number of at least 1, and no other field (`include` and `exclude` take dependencies
  out of the delay). The file holds only `version: 2` and an `updates` list of mappings; another key, or a tracked
  `.github/dependabot.yaml` beside it, is a finding. A missing or unreadable file, or one without `version: 2` or an
  `updates` list of mappings, is "could not check". Stated limits: the schedule's interval and the groups' patterns
  are not judged.

- Reason: grouped, delayed updates keep the review load small and let a bad release be withdrawn before it lands.
- Layer: static check.
- Traces: PRD-S5.

**SUP-08** A job with the id `dependency-review` MUST run the dependency review on every pull request.
- Examples (the test runs every row as a canary):

  | Workflows | Result |
  |---|---|
  | one workflow on `pull_request`, with no filter, whose job `dependency-review` runs a step using `actions/dependency-review-action` | passes |
  | the same with the job id `review` | finding (the ruleset's required check `dependency-review` would never report) |
  | that workflow with a `paths` filter on its `pull_request` trigger | finding (it would skip some pull requests) |
  | that workflow with a `branches` filter on its `pull_request` trigger | finding |
  | that job with an `if:` condition | finding |
  | the review step with an `if:` condition | finding |
  | a `paths-ignore` or `branches-ignore` filter | finding |
  | a `types:` list on `pull_request` that omits any one of `opened`, `synchronize`, `reopened` (for example `[opened, synchronize]`) | finding (that pull request event is not reviewed) |
  | the step or its job with `continue-on-error: true` | finding |
  | the step with `warn-only: true` | finding |
  | the step with `fail-on-severity: low`, `fail-on-scopes: runtime, development`, `allow-licenses` and `allow-ghsas` | passes |
  | the step with `allow-dependencies-licenses: pkg:npm/xmlbuilder@11.0.1`, and `windows/pnpm-lock.yaml` resolving xmlbuilder 11.0.1 only | passes |
  | the same, with that lockfile also resolving xmlbuilder 15.1.1 | finding (the action exempts every version of a name) |
  | the same, with a tracked `package-lock.json` | finding (another package manager's lockfile is not read) |
  | the step with `allow-dependencies-licenses: pkg:npm/xmlbuilder`, no version | finding |
  | the step with `fail-on-severity: critical` | finding |
  | the step with `base-ref` and `head-ref` | finding (a diff of one commit with itself is empty) |
  | that job with `env: {INPUT_WARN-ONLY: "true"}` | finding |
  | that job with `name: review`, and another job with `name: dependency-review` | finding (the other job reports the required check) |
  | a second job `dependency-review`, in another workflow, with an `if:` condition | finding |
  | the step with a `config-file` | finding (its settings are not in the workflow) |
  | the step with `vulnerability-check: false` | finding |
  | the step with `license-check: false` | finding |
  | that job with `needs:` | finding (a failed needed job skips it, and a skipped check passes) |
  | the step only in a workflow on `pull_request_target` | finding |
  | no workflow using `actions/dependency-review-action` | finding |
  | the step only in a workflow on `push` | finding |

  Every job whose id is `dependency-review`, or whose `name` may report as it (in any case or spacing, an expression,
  not text), is judged. The review step's inputs may only be
  `fail-on-severity: low`, `fail-on-scopes` holding `runtime` and `development`, `allow-licenses` and `allow-ghsas`
  (the reviewed exceptions of decision 001, not judged here), `allow-dependencies-licenses` holding only
  comma-separated `pkg:npm/<name>@<exact version>` entries (decision 001's exemptions; the action ignores the version,
  so a version of such a package in any tracked `pnpm-lock.yaml` that no entry names is a finding, and so, while an
  entry exists, is a tracked lockfile of another package manager, which is not read), `warn-only: false`, `vulnerability-check: true` and
  `license-check: true`; input names are read without regard to case, a value holding `${{` is a finding, and so is
  an `INPUT_` name in the step's, job's or workflow's `env:`.

- Reason: a new or changed dependency is reviewed before it can merge; the `main` ruleset requires a check of that
  name, and the release record records that setting.
- Layer: static check.
- Traces: PRD-S5.

**SUP-09** The Dependabot configuration MUST cover npm for the folder of each project with settings of its own, the
consumer project's `/consumer` and the Windows tests' `/windows`, with a cooldown whose every day field is at least 1,
and grouped version updates.
- Examples (the scan reads `.github/dependabot.yml`; the test runs every row as a canary; cooldown and group are judged
  as in SUP-07):

  | Configuration | Result |
  |---|---|
  | an `npm` entry for directory `/consumer` with a cooldown of at least 1 day and a `groups` entry for version updates | passes |
  | the `npm` entry with `directories: ["/", "/consumer"]`, cooldown and group as above | passes |
  | no `npm` entry covering `/consumer` | finding |
  | the `/consumer` entry without `cooldown` | finding |
  | the `/consumer` entry without a group for version updates | finding |
  | the `/consumer` entry with an `ignore` entry `dependency-name: svelte` | passes (CON-16 holds Svelte at the peer floor; a Svelte alert there is fixed by raising the floor) |
  | an `npm` entry for directory `/windows`, cooldown and group as above | passes |
  | no `npm` entry covering `/windows` | finding |
  | the `/windows` entry with an `ignore` entry `dependency-name: svelte` | finding (the ignore is reviewed for `/consumer` only) |

  For each folder the statement applies when the repository tracks its `package.json` or `pnpm-workspace.yaml`, as
  SUP-10; with neither, it does not apply to that folder. Break that turns it red: the `/consumer` entry removed from
  the configuration.
- Reason: the consumer project (CON-01 of `spec/package.md`) and the Windows tests (PRD-A5) each have their own
  manifest and lockfile, which the root's entry does not cover; their dependencies need the same delayed, grouped
  updates as the root's.
- Layer: static check.
- Traces: PRD-S5.

**SUP-10** The own package-manager settings of each project with settings of its own, the consumer project
(`consumer/`) and the Windows tests (`windows/`), MUST let no dependency install script run, except for the packages
of the reviewed allow-list.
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
  | a script `build` in `windows/package.json` | finding (a `pnpm build` in that folder runs text SUP-05 does not read) |

  For each folder the statement applies when the repository tracks its `package.json` or `pnpm-workspace.yaml`; with
  neither, it does not apply to that folder. Each folder's manifest and its `packages` entries are judged as the
  root's in SUP-06 (an exact pnpm 12, no install hook), and they hold no script at all.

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
  passes, except for a summary finding (REL-09). No workflow starts `tag.yml` by a dispatch (only the tag job and
  the release caller hold `actions: write`, SUP-03).
- Examples: a merge to `main` before the first release tags nothing; the owner starts the rehearsal by hand with
  the kind `rehearsal` and gets `v0.1.0-rehearsal.0`; a run started on another branch, or with no kind, fails before
  any tag; two merges a minute apart: the first run finds `main` moved and stops, the second releases both; a merge
  while `v0.2.0` waits for approval tags nothing, and the next merge after it is published releases the rest.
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
A published stable release whose tag is not on the commit's history, or a shallow clone, cannot be checked.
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
followed by `## All changes` and the list of REL-02 one heading level down; the summary MUST hold exactly the
sections `## What changed for adopters`, `## Upgrade impact` and `## Security`, in that order, each with text; the
Security section MUST name a `GHSA-` or `CVE-` id or say `None`; when a released commit is breaking and a stable
version exists (the tag job: a base; the pull-request check: a stable `v*` tag on the history), the Upgrade impact
section MUST have a sentence that says "breaking" without denying it ("not breaking", "non-breaking", "no breaking
changes" deny it); and when there is a base, the file MUST differ between the
base's tag and the commit. Otherwise the tag job MUST release nothing and fail (also an automatic run, the exception
to REL-01's "passes"), with the reason in its log. The same rule MUST hold for every pull request and push to `main`
over its own commits: when one of them would release (REL-02), the summary has the shape and differs between the
range's base and its head, or the `static` job fails.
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
  | pull request with a `fix` | unchanged in its range | finding |
  | pull request with a `fix` | changed in its range | pass |
  | pull request with a `docs` commit only | unchanged | pass |
- Reason: PRD-S7 and PRD-K3: a release's notes say in words what changed, what an upgrade costs and which
  vulnerabilities it fixes (OpenSSF `release_notes`, `release_notes_vulns`); a generated list alone does not. Checking
  each pull request's own commits forces the change that ships to bring its words, and blames no pull request for
  the state of `main`.
- Layer: behaviour test of `scripts/release-version.ts`; static check that the `static` job runs it on its range.
- Traces: PRD-S7, PRD-K3.

**REL-10** For every pull request and push to `main`, over its own commits: when one of them would release (REL-02),
the version of the release list (`site/src/release.ts`, `spec/site.md` section 10) MUST be the version that release
would get, or the `static` job fails with both versions in its log. The release counts every shipped commit since the
newest stable `v*` tag on the head's history, not only the range's, and computes the version by REL-02 with those
tags taken as published (a tag at the head is the release's own, resumed, never the base); a missing release list is
a finding, and one that does not load, exports no version or has uncommitted changes cannot be checked.
- Examples (the test builds each history in a scratch repository):

  | Tags on the history | Commits | Release list | Result |
  |---|---|---|---|
  | `v0.1.0` | a `feat` in the range | `0.2.0` | pass |
  | `v0.1.0` | a `feat` in the range | `0.1.0` | finding: the list is for 0.1.0, the release would be 0.2.0 |
  | `v0.1.0` | a `fix` in the range | `0.1.1` | pass |
  | `v0.1.0` | a `fix` in the range | `0.2.0` | finding |
  | `v0.1.0` | a `feat` before the range, a `fix` in it | `0.2.0` | pass (one release holds both) |
  | none | a `feat` in the range | `0.1.0` | pass |
  | `v0.1.0` | a `docs` commit only in the range | `0.1.0`, or none | pass (no release, the list is not read) |
  | `v0.1.0` | a `fix` in the range | none | finding |
  | `v0.1.0`, and `v0.2.0` at the head (a re-run) | a `feat` in the range | `0.2.0` | pass |
  | `v0.1.0` | a `feat` in the range | a syntax error, or uncommitted changes | could not check (exit 3) |
- Reason: PRD-S7's owner acceptance: the preview of a release shows its "New in this release" page, and PREV-02
  refuses a tag whose version is not the list's; 0.2.0 was tagged with the list still at 0.1.0. Checking the change
  that releases makes it bring its list. A stable tag whose release was declined counts as published here: a `feat`
  after it asks for the next minor where the tag job gives the next patch (REL-02), and PREV-02 still refuses that
  preview (stated limit; the GitHub releases are not read by the `static` job). Only the version is checked: that the
  entries are the release's new features is the owner's reading of the preview.
- Layer: behaviour test of `scripts/release-version.ts`; the `static` job's step is REL-09's.
- Traces: PRD-S7.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| SUP-01 | PRD-S5 |
| SUP-02 | PRD-S5 |
| SUP-03 | PRD-S5 |
| SUP-04 | PRD-S5 |
| SUP-05 | PRD-S5 |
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
| REL-09 | PRD-S7, PRD-K3 |
| REL-10 | PRD-S7 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-S5 | SUP-01, SUP-02, SUP-03, SUP-04, SUP-05, SUP-06, SUP-07, SUP-08, SUP-09, SUP-10 | in part: "development dependencies locked, installs frozen" is SUP-05; the repository settings (secret scanning with push protection, Dependabot alerts and security updates, read-only default token, the required checks) are read by the owner into the release record |

| PRD-S7 | REL-01, REL-02, REL-03, REL-04, REL-05, REL-06, REL-07, REL-08, REL-09, REL-10 | in part: the trusted-publisher set-up, the rehearsal, the owner's preview and approval and the release record are the owner's steps; all of REL-04, held by review; what REL-01, REL-03 and REL-07 name as held by review |

PRD musts of the release path left to later parts: PRD-K3's version rules (REL-09 covers its release notes).
