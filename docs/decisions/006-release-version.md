# 006: How the release workflow works out the next version and its notes

Library-first evaluation (method section 8) for PRD-S7's computed version, issue #171 (which took over #170, the
evaluation). Facts were fetched on 2026-12-03 from the page named (FETCHED), read from the npm registry that day
(READ), measured by the REL-02 tests (MEASURED), or reasoned (INFERRED).

- **Need:** REL-02 of `spec/release.md`: the next version from the conventional commit headers since the newest
  published stable release, counting only commits that change a shipped file; 0.x rules (a feature or a breaking
  change bumps the minor); a prerelease `<version>-<identifier>.<n>` with the next free number; release notes grouped
  by type. Constraints from PRD-S7: no commit to `main`, no npm token, the tool runs in the job that can create tags.
- **Constraints:** a development tool only, nothing reaches the package; it runs in a job with `contents: write`, so
  the less installed code there the better.
- **Reuse check:** ontoprism's release workflow (the owner's) runs python-semantic-release after CI on `main` and
  pushes no commit; a Python tool, so not taken, but its "skip when `main` moved past the validated commit" rule is
  (REL-01). datatables-backend's tag and release workflows give the job shape (tag, then a dispatched run on the
  tag, publish in a protected environment, a draft release published last); its version is written by hand in a
  pull request, so there is no tool to take.

## Candidates

- **semantic-release 26.0.1** (MIT; READ 2026-11-16 release). Its FAQ (FETCHED,
  semantic-release.gitbook.io/semantic-release/support/faq) says a 0.x version line "is not supported by
  semantic-release". Not met: REL-02's 0.x rows.
- **release-please 17.11.2** (Apache-2.0; 31 dependencies, READ). Has `bump-minor-pre-major` and prereleases, but
  works by a release pull request that commits the version and changelog to `main` (FETCHED, its README). Not met:
  no commit to `main`.
- **changesets (@changesets/cli 3.1.0)** (MIT; 21 dependencies, READ): a changeset file per change and a "Version
  packages" commit. Not met: conventional headers as the source, no commit to `main`.
- **conventional-recommended-bump 12.1.1** (ISC; 5 dependencies, READ): returns only the bump kind; the version, the
  0.x rule, the prerelease number and the notes (conventional-changelog, 9 more dependencies) are left to us. Met
  with glue that is most of the work.
- **git-cliff 2.14.2** (MIT or Apache-2.0; the npm package is a wrapper needing `execa` and a platform binary,
  READ). `--bumped-version` with `features_always_bump_minor` and `breaking_always_bump_major` covers the 0.x rows
  (FETCHED, git-cliff.org/docs/configuration/bump); prerelease numbering is not documented, so a wrapper is needed
  for it; filtering by shipped paths would be `--include-path` (INFERRED, not fetched). Met with glue.
  datatables-backend uses it (as a binary).
- **Build it ourselves:** `scripts/release-version.ts`, about 220 lines with Node's built-ins and `git`. commitlint
  already holds every header on `main` to the conventional form, so the parse is one regular expression.

## Decision

Build it ourselves. The tool runs in the one job that can create tags; with the script, that job installs nothing
and runs nothing but Node and git. Every candidate that fits needs our own glue for at least the prerelease number,
and the glue plus the configuration is close to the script's size, while the script's every rule is a REL-02 row
(MEASURED: its tests run every row on scratch repositories). Lasting cost: the script and its tests, changed only when the version
rule changes.

Departure from datatables-backend: there a feature bumps the patch below 1.0; here it bumps the minor, because PRD-S7
treats a fix release (approved at once) apart from a minor release (approved after the owner's preview).

**Reopens when** a second package in this repository needs releasing. The release notes needed more than a grouped
list of headers (#260): the script now opens them with the written summary of `docs/release-summary.md` and checks it
(REL-09), a few lines more, so the decision stands.
