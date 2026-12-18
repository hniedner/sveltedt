# Release path: release spec

- **Name:** the path from a merged pull request to a published package: the workflows, the repository files they
  depend on (`package.json`, the lockfile and package-manager settings, the Dependabot configuration), the release
  workflow and the release record.
- **Status:** parts 1a and 1b of the release spec. Later parts add their statements to this file; each statement's
  `Traces:` line names the requirements it covers.
- **Scope:** part 1a: the supply-chain rules for the repository's files (PRD-S5), for the root and each project
  with settings of its own (`consumer/`, `windows/`). Part 1b: the release workflow and the
  publishing path (PRD-S7), and the deploy of the public site from a release (REL-12, PRD-W10). The release record
  (the rest of PRD-S5 and PRD-S7) is each release's `CHANGELOG.md` section and its release pull request's description,
  which holds the manual reviews of PRD section 4.3; the npm trusted-publisher configuration and the `main` ruleset
  are settings on npm and GitHub, which this repository does not copy.

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7). SUP-04 is checked by the gate's `dependencies` step; section 1 says what
  holds the other supply-chain rules. REL-08 is checked by `scripts/pack.sh` and REL-06
  in part by CI's `No npm token` step; the other REL statements are held by review.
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

The supply-chain rules of PRD-S5 are held by these tools and by the review of each change to the files they name;
the repository's own scan of them (`scripts/check-supply.ts`, SUP-01, SUP-03 and SUP-06 to SUP-10) was removed on
2026-12-17 with the move to standard tooling:

- **zizmor** (CI's static job, `.github/zizmor.yml`): every action pinned by commit SHA, every Dependabot entry with a
  cooldown, job permissions no wider than needed, no template injection.
- **The package manager's settings** (`pnpm-workspace.yaml` at the root, in `consumer/` and in `windows/`): no
  install script runs (`allowBuilds: {}`, `strictDepBuilds: true`), a release is installed only after
  `minimumReleaseAge`, and CI installs with `--frozen-lockfile`. Each project with settings of its own keeps these;
  the review of a change to one reads it.
- **The dependency review** (`dependency-review.yml`) on every pull request, with the licences and the exceptions of
  decision 001.
- **Review** holds the rest: container images pinned by `sha256` digest; a write scope only in the job that needs it
  (`contents: write` and `actions: write` in CI's release job, `contents: write` in the finish job, `id-token: write`
  in the publish, deploy and scorecard jobs, `pages: write` in the deploy job, `security-events: write` in the
  scorecard job, and no other); Dependabot covering npm for the root, `consumer/` and `windows/` and GitHub Actions,
  each with grouped version updates.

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
- Examples: CI's static job runs `! git grep -nE 'secrets([.]|[[])|_auth[T]oken|NPM_[T]OKEN' -- .github`, so a
  `secrets.` or `secrets[` reference, an `_authToken` line or `NPM_TOKEN` under `.github/` fails it; a
  `NODE_AUTH_TOKEN` set from anything else is a review finding.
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
