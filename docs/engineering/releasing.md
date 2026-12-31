# How a release is made

For the maintainer. [The contributing guide](../../CONTRIBUTING.md) says what a pull request adds for the next release:
its changeset, and what counts as a breaking change.

A release starts when `package.json`'s version has no tag yet: the release pull request sets it from the changesets
(PRD-S7, PRD-K3). From 1.0.0 a breaking change bumps the major, a feature the minor, anything else the patch;
below 1.0 a feature or a breaking change bumped the minor.

**Version and notes.** The release pull request runs `pnpm changeset version`, which sets
`package.json`'s version, writes that version's section of `CHANGELOG.md` (PRD-D5) from the changesets and deletes
them; that section is the release's notes. When a release needs a lead paragraph, the release pull request writes it
into that section by hand, under the version's heading and above its list of changes (Changesets leaves an empty
changeset out of `CHANGELOG.md`).

**Mutation testing comes first.** Before the release pull request opens, run it on `main`'s head over the library files
that are new or changed since the last release, and read the report:

```sh
git fetch --tags
files=$(git diff --name-only --diff-filter=d v<last version> -- 'src/lib/*.ts' 'src/lib/*.svelte' ':!*.test.ts' | paste -sd, -)
[ -n "$files" ] && pnpm exec stryker run --mutate "$files"
```

Without a list (no library file changed, or the tag is wrong) nothing runs: Stryker would test nothing and report no
survivor.

Before the next major version, run the whole library instead (`gh workflow run mutation.yml --ref main`, gates.md G8) and
read every shard's report. When a production application uses the package or others have adopted it, every release needs
the whole run.

Each survived or uncovered mutant is killed by a test in a pull request merged before the release, or, when no test can tell it from the code (an equivalent
mutant), named with its reason in the release pull request. One that only rewords a message needs no test: it is listed
there as such. A lost message, a missing value, an error code and a query are not wording. When library code merges
after the run (such a fix included), run it again over what changed. A merge of tests alone asks for no second run: the release pull
request then names each further mutant that survived or went uncovered, the test that kills it, and that the test was
seen to fail on it.

**The release pull request's description** holds the release's evidence, which the owner reads before the merge:

- the mutation run, with no library code merged after it: the files it covered, its link when the workflow ran it, and
  that no mutant survived or went uncovered but the ones a test merged since kills, each named with that test, the equivalent ones, each named with
  its reason, and the ones that only reword a message, each listed;

- the accessibility reviews of [PRD section
  4.3](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md), done by the pull
  request's author; a `fail` stops the release. For WCAG 1.3.3, read the default-word maps of `src/lib/messages.ts` (or
  their change since the last release) for a word that relies on shape, size, position, orientation or sound. For the
  axe items, which the browser specs write to `axe-incomplete-<n>.json` in each test's output folder, list each distinct
  rule, element and reason of the pull request's finished CI run (latest attempt `<a>`; `repeat/` holds copies), judge
  each in the page, and record how many lines the list has as `<n> elements`:

  ```sh
  d=$(mktemp -d)
  gh run download <id> -p 'browser-results-*-<a>' -p 'webkit-macos-results-*-<a>' -D "$d"
  find "$d" -name 'axe-incomplete-*.json' -not -path '*/repeat/*' -exec jq -r '.[] | .id as $rule | .nodes[] |
    [$rule, (.target | tostring), ([(.any, .all, .none)[]? | .data.messageKey? // empty] | join(","))] | @tsv' {} + |
    sort | uniq -c
  ```

  ```markdown
  - Default words (WCAG 1.3.3): reviewed, pass, no word changed since v0.16.0, and none names a shape or position.
  - axe incomplete items: reviewed, 40 elements, https://github.com/hniedner/sveltedt/actions/runs/<id>, pass, each partly covered element's text meets 4.5:1 against what is behind it.
  ```

- the screen-reader runs, when the Windows workflow's `nvda` jobs ran for the release: the run's link and, per reader
  and browser, the versions from each job's log.

**The release list.** The `version` of `site/src/release.ts` (the "New in this release" page of the release preview)
is the version being released: the release pull request sets it to the version `pnpm changeset version` wrote and
rewrites the features, with the example views that show them. No CI step compares it with `package.json`'s version;
the release preview refuses a mismatch (step 3 below). A feature pull request writes its draft entry for the
list in its description, and the release pull request copies it. `main` stays releasable after every merge: a feature
that needs several pull requests lives on a short `feat/<issue>` branch with one pull request to `main`, or each part
is complete on its own.

**The README's image.** `docs/images/table.png` is taken from the test site, and npm and GitHub both show the copy on
`main`. A pull request that changes how the table looks redoes it: `pnpm site:build`, then
`node scripts/readme-screenshot.ts`, and commit the image with an updated alt text in the README if what it shows has
changed.

**The gallery's previews.** The entry page's tiles show `site/gallery/previews/<page>-light.png` and `-dark.png`. A
pull request that changes how a gallery example or the table looks redoes them: `pnpm site:build`, then
`node scripts/gallery-previews.ts`, and commit the images.

1. After `gate` passes on a push to `main`, CI's `release` job (`.github/workflows/ci.yml`) reads `package.json`'s
   version; when it has no tag yet (a merged release pull request), it creates the tag `v<version>` and a draft GitHub
   release whose notes are that version's `CHANGELOG.md` section, and starts the Release workflow on the tag. It pushes
   no commit. While a release run is open or a draft release exists, it releases nothing; once that is settled, re-run
   the job on `main`'s latest run.
2. The Release workflow (`.github/workflows/release.yml`) packs the tarball of the tag and checks it; then its publish
   job waits in the `npm` environment for the owner's approval. It does not wait for NVDA: the Windows workflow runs
   the NVDA jobs weekly and by hand (PRD-A5).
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
   `deploy` job deploys it to https://hniedner.github.io/sveltedt/ (REL-12). A prerelease deploys
   nothing.

A declined release is **rejected** in the environment, never left waiting, and its draft is deleted
(`gh release delete v<version>`, which keeps the tag). Its tag stays (`v*` tags can be neither moved nor deleted),
and its changes go into the next release's notes under the next free version. A release run that failed for good
(say, a package check finding) is handled the same way: delete its draft, fix,
and the next release takes its changes. Once the tag exists, a re-run of
the `release` job does nothing ("is tagged already: no release."). If it stopped after creating the tag, start the
release by hand: first create the draft release if it is missing, as the job does
(`gh release create v<version> --draft --verify-tag --title v<version> --notes-file <file>`, the file holding that
version's `CHANGELOG.md` section, with `--prerelease` for a prerelease), then
`gh workflow run release.yml --ref v<version>`; its finish job publishes the draft and fails without one. If the
finish job fails, the package is on
npm and the release is still a draft: re-run that job. If the site or deploy job fails, the package and the release are
out: re-run the failed jobs while it is the newest release (the site job's artifact is kept 30 days); after that, the
next release deploys. A re-run of an older release's deploy puts its gallery back over the newer one. The
break-glass (a hand publish with two-factor authentication when the workflow cannot publish and a security fix cannot
wait) is PRD-S7's.
