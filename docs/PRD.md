# SvelteDT: product requirements

**Note (owner, 2026-12-18):** from 2026-12-18 a requirement changes only by the owner's decision (a must added, dropped
or lowered); the wording is no longer kept up. Where this text and what is built differ, [the features
page](features.md), the guides in `docs/guides/` and the tests are right. The PRD is retired at 1.0.0, as the spec files
were: its ids stay as names in tests and docs, and its text stays at a permalink.

- **Product:** SvelteDT, an accessible data table for Svelte 5, server-driven or client-side, styled by one stylesheet
  and prefixed tokens, usable with any CSS approach and at home in Tailwind 4 applications.
- **Status:** Approved by the owner on 2026-11-17, REV 7; amended by the owner the same day: releases are automatic
  (PRD-S7); the consumer project's type check replaces "Are the types wrong?" in PRD-K2 (owner's decision,
  2026-11-17), because the tool does not support a package that re-exports `.svelte` files (READ, its source and
  issue tracker); PRD-W8 names that check. Amended by the owner on 2026-11-18: the vision and the two data sources, the
  connection helper and the local data source (PRD-B20, PRD-B21); the progress indicator, the Cancel button and the
  stopped state (PRD-B22 to PRD-B24); PRD-K2 again (a path with no Svelte code carries `types` and `default`); the size,
  time and memory budgets (PRD-P3 to PRD-P5); the route announcer's policy allowance (PRD-S1 with PRD-W8 and PRD-D3); an
  exception path for a runtime dependency (PRD-S5); the server guide (PRD-D6) and the migration guide with its departure
  list (PRD-D8); the dataset and the backend fixtures (PRD-W3, PRD-W11); the risks of section 9; and what follows from
  them in B1, B2, B7, B15, A4, A8, A12, sections 4.3 and 4.4, S3, W10, the release criteria and the Later list (PRD-X4
  dropped: the local data source replaces it); and the row and column identity in PRD-B1 (owner, 2026-11-18).
  Amended by the owner on 2026-11-18: the styling route: the component's own classes and one shipped, unlayered
  stylesheet reading `--sdt-*` tokens, with no Tailwind in the package and none required in the application, and a
  Tailwind 4 application importing the stylesheet into a layer below its utilities (PRD-T1 to PRD-T11, PRD-T13 to
  PRD-T16; PRD-K1 to PRD-K3; PRD-P2 to PRD-P4; PRD-E1; PRD-S1; PRD-G1, PRD-G2, PRD-G4 (dropped 2026-12-16); PRD-W5 to PRD-W9; PRD-D1,
  PRD-D3, PRD-D9; the product line, sections 1 to 3, section 4.3, section 7, R6, R17 and R18). Amended on
  2026-11-18 by the owner's decisions and under his rule of that day for a clear, vetted answer: the global search box
  and the information line (PRD-B25, PRD-B26); a search applies while typing by default (PRD-B6); child rows
  (PRD-B27); a footer row the application fills (PRD-B28, and the non-goals); progressive population (PRD-P6); a
  built-in range filter on the Later list (PRD-X6); and what follows in B2, B20 and B21. Amended by the owner on
  2026-11-18 ("use data instead of rows, except when we actually refer to rows"; "yes to both"): the default words say
  "data" for the data and "rows" for rows, so the information line counts rows (PRD-B26). A requirement changes only
  by the owner from here on. Amended by the owner on 2026-11-19 ("yes, put the find field in"; a vocabulary column as
  "not critical"): the find field of a categorical filter (PRD-B29) and the vocabulary helper of the local data source
  (PRD-B30, later: "keep the row in the PRD but not in scope for 1.0"), with PRD-B2's internal state.
  Amended on 2026-11-20, decided by the reviewer under the owner's rule of 2026-11-18 for a clear, vetted answer, as
  consequences of PRD-B20: in PRD-B20 the column map's optional `searchable`, `orderable` and column id, the JSON
  body's shape, the page after a sort, filter, search or page-size change, what "Reset table" restores, the `error`
  and `draw` failures and `onerror`'s `error_code`. Two of them are no product choice: "Reset table" keeps the page
  size because it exists only for sort and filters (RND-12, FILT-30) and the page size is
  neither; `error_code` is passed on as the server sent it, adding nothing (the alignment the owner ordered on
  2026-11-20). Both were reported to the owner, whose they are to reverse.
  Amended by the owner on 2026-11-20 ("yes for 1.0 on the empty row filter"): PRD-B7's option for "no value"; as its
  consequence, decided by the reviewer, what PRD-B21's local data source matches when it is selected.
  Amended by the owner on 2026-11-21 ("You got my yes on the PRD-B6 wording"): PRD-B6 emits search and filter text
  without its leading and trailing white space, a quoted phrase keeps it, with no message and no quote escape.
  Amended by the owner on 2026-11-21 ("yes"): PRD-S7's publish runs from the version tag in the `npm` environment (the
  environment he created admits only `v*` tags); releases stay automatic.
  Amended by the owner on 2026-11-22: the first release is 0.1.0 with its own criteria (section 6.1); the owner's
  acceptance of a release preview before every publish (PRD-S7); PRD-A5 automated (CI-driven screen readers, a person
  listens once before 1.0); PRD-A8's Firefox contrast check in CI; Q6 amended (no local Windows machine); PRD-E1's
  branded Chrome and Edge channels.
  Amended by the owner on 2026-11-23 at 21:03 PST ("yes on each!"): PRD-T8's class hooks take one object, `rowClass({ row })` and
  `cellClass({ row, column })`, `column` being the column definition with its `id` (ruling 3 of #190).
  Amended by the owner on 2026-11-24 at 12:35 PST ("(a): send({ request, signal })."): PRD-B20's `send` takes one
  object, `send({ request, signal })`, by the rule the props of `DataTable` and `Pagination` follow (#231).
  Amended by the owner on 2026-11-24 at 21:22 PST ("yes, option B: keep the line from the first load until
  unmount"): PRD-B22 reserves a status line above the region from the first load or refetch until unmount (#146).
  Amended by the owner on 2026-11-25 at about 09:27 PST ("the advisor will provide you with the recommendations that I
  have endorsed and approved"; the advisor's recommendation 1): PRD-B31, a `panels` snippet between the toolbar and the
  table, and PRD-X7, an advanced-search builder as a separate optional component, on the Later list; the slot's place
  after the toolbar and before the status line, and its showing in every state, decided by the reviewer (#263).
  Amended by the owner (2026-11-27 about 17:0x PST, relayed by sveltedt-reviewer: "Yes, held and shown"): PRD-B2's
  internal state gains a categorical filter's selection sent and not yet answered, shown until `filters` answers or
  the dialog closes (#274).
  Amended by the owner on 2026-12-01 at about 21:00 PST ("yes open the PR"): PRD-B20's answer key `error_code` is
  `errorCode`, following datatables-backend 0.9.0's rename to DataTables' camelCase wire fields (#283).
  Amended by the owner on 2026-12-02 (his choice "^5.57.1"): PRD-K2's Svelte peer floor is 5.57.1, the lowest that
  SvelteKit 3 accepts and above every Svelte advisory known that day (#304).
  Amended by the owner on 2026-12-03 at about 11:45 PST ("follow the advise from the advisor unless you recommend
  against it"): PRD-S7 step (3) sets the trusted publisher's environment name to `npm` (#171 security review, #164).
  Amended by the owner on 2026-12-03 ("given the we have zero response from the npmjs team - lets abandon
  @hniedner/sveltedt and use @cooding_doc/sveltedt" [sic: the account is `coding_doc`]): the npm package is
  `@coding_doc/sveltedt`, in the user scope of the npm account `coding_doc`, which publishes it (#364). With it, from
  #364's security review and for the owner's reading of the diff: PRD-S7 step (1) turns on "disallow tokens" on the
  new package right after its hand publish, instead of at step (5), and closes the old package to token publishing.
  Amended by the owner on 2026-12-04 (his choice "Ship 0.2.0 now"): 0.2.0, released that day, carries a column's
  `class`, `headerClass` and `align` (PRD-T14 in part); the local data source (PRD-B21) moves from 0.2 to 0.3 (section
  6.1's order of minors).
  Amended by the owner on 2026-12-04 at about 11:25 PST (his choice "WebKit on macOS (Recommended)"): PRD-E1's Safari
  proof is Playwright's WebKit on a macOS runner, since Playwright cannot drive real Safari (#181).
  Amended by the owner on 2026-12-05 ("I agree with the changes", #448): PRD-A5 drives NVDA with Firefox, Chrome and
  Edge in CI, and VoiceOver, which started in one spike job of three (#429), is not driven in CI; PRD-A8's proof is
  Firefox, Chrome and Edge under a real Windows contrast theme in CI (#447), without the emulation fallback; section
  4.3's forced-colours row and question 6 state the spike results (#428, #430).
  Amended by the owner on 2026-12-05 ("I would expect that we have some default styling that could be used out of the
  box"; "yes", #452): goal (5) and PRD-T17, a finished look with the stylesheet alone. Amended by the owner on
  2026-12-05 after five mocks with DataTables' zero-configuration example as the template ("looks good now -
  approved"; "and yes to the proposed PRD changes"): PRD-T17's points, `striped` and `hover` on by default
  (PRD-T6), fallbacks mixed from system colours (PRD-T1), the rows-per-page select placeable on its own (PRD-B9), and
  section 4.3's variant views.
  Amended by the owner on 2026-12-05 ("it is awkward but sufficient in its first iteration"; "including serving the
  state server-side. This is a should for now"; "both order and hidden columns - if we can also sort but only
  without overcomplicating things"): PRD-B32, easier column reordering (#460), and PRD-B33, the column order and
  hidden columns, and the sort if simple, saved on the server (#461), both should.
  Amended by the owner on 2026-12-05 at about 09:30 PST ("remove the edge browser run"): PRD-E1's CI runs the
  browser specs in branded Chrome only; Edge, which shares Chrome's engine, is not run on its own (#473).
  Amended by the owner on 2026-12-05 (his choice "Amend PRD-K2 (Recommended)"): PRD-K2's `package.json` has no
  `sideEffects` field, which keeps a bare import of the stylesheet, in place of a field that lists it; SvelteKit
  withdrew its advice to set the field on 2026-12-02 (#465).
  Amended by the owner on 2026-12-06 at about 08:23 PST ("approved"): PRD-S7 (3)'s static check holds the publish
  step to its reviewed text, which passes `--tag` for a prerelease, and fails any other line of a workflow step or of
  the manifest's scripts that names npm, pnpm or yarn with a registry command (#544).
  Amended by the owner on 2026-12-06 ("we deal with voiceover after release 1.0.0"; "ditto NVDA"; his choice "Only
  hand checks"): PRD-A5 runs no screen reader by hand before 1.0, VoiceOver and NVDA alike, and release criterion 5
  asks only for the CI-driven runs; the NVDA runs in CI stay (#553).
  Amended by the owner on 2026-12-06 at 09:51 PST ("approved"): PRD-S5's last sentence names who checks the repo-file
  parts: zizmor the SHA pins and the Dependabot cooldown, the gate's own scan the images, write scopes, install-script
  settings, Dependabot's folders and groups and the dependency review; frozen installs are held by review (#474).
  Amended by the owner on 2026-12-06 ("yes"): PRD-A4 names the status a filter dialog's find field gives while it
  matches no option, built with FILT-64 and not listed until then (#570).
  Amended by the owner on 2026-12-07 at 06:46 PST ("yes, approved"): PRD-W10's gallery holds five styling examples
  with 1.0.0 (plain CSS, Tailwind 4, shadcn-svelte, daisyUI, Bootstrap 5.3), linked from the README, each styling the
  table only through PRD-K3's surface; PRD-W5 says the test site is a Tailwind 4 application (#573).
  Amended by the owner on 2026-12-07 at 14:27 PST ("yes"): PRD-P3's probe budget is 35 KB, and the stylesheet's budget
  is 4,000 B gzip on the file minified by Lightning CSS, its shipped figure kept in the report (#627).
  Amended on 2026-12-08 for the column footers (#608): PRD-T7 names the footer cell among the places a column's `class`
  lands (the owner: "PRD-T7 change agreed"); PRD-B28's footer row shows while a shown column has a footer snippet or
  footer text that is not empty, agreed with the advisor under the owner's rule of that day for wording that carries
  out an agreed call.
  Amended by the owner on 2026-12-08 ("Yes, land the rule"): PRD-D8's snapshot takes names only from a source under an
  MIT notice, at a named commit, and answers an extension without one once, by its name (#670).
  Amended by the owner on 2026-12-08 ("If there is no solid chance that my review will change anything [...] then I
  do not need to review them. this is irrespective of fix release or not."): PRD-S7's owner review of a release preview
  happens only when it could change something: a decision that is not clear-cut, a fact that needs him, or a tiebreak;
  the `npm` approval stays his (#696).
  Amended by the owner on 2026-12-07 ("I agree NO column groups (multi-row headers) in 1.0"): PRD-X8 on the Later
  list (#647).
  Amended by the owner on 2026-12-08 (his choice "Raise to 37 KB"): PRD-P3's probe budget is 37 KB, after sticky
  columns measured 35,396 B against 35,000 B (#703).
  Amended by the owner on 2026-12-09 ("as long as we get it done and not loose the exisitng work we can finsih testing
  later at the end"): PRD-A5's NVDA with Firefox is not driven in CI until the last milestone before 1.0.0; its job
  stays runnable by hand and nothing of it is removed.
  Amended on 2026-12-10, carrying out the owner's direction on #816 ("a find field above the list from the same column
  count as FILT-52"), its details agreed with the advisor: PRD-B10's chooser shows a find field over 10 entries, and
  PRD-A4 names its "No columns match." status (#827).
  Amended by the owner on 2026-12-11 ("get consensus with the advisor and then proceed"; "quality over speed still
  prevails"), agreed with the advisor: PRD-S7's releases start from a release pull request that sets the release
  list's version to the next version; shipped changes accumulate on `main` until then (#864).
  Amended on the owner's decision of 2026-12-11: section 7 lists svelte-datatables-net, as measured that day.
  Amended on 2026-12-12, carrying out the call on #461 agreed with the advisor: PRD-B33's state is loaded with the
  first page and saved by the application, the connection helper takes no part, and the sort is not saved (#461).
  Amended by the owner on 2026-12-12 ("Should, build it"): PRD-B34, rows the application marks as not selectable,
  in the shape agreed with the advisor on #903.
  Amended by the owner on 2026-12-15 ("yes", to raising the floor): PRD-K2's Svelte peer floor is 5.59.2, the first
  release past GHSA-p965-6jxv-r66x (cross-site scripting via spread attributes in Svelte's client runtime) and
  GHSA-6mgr-mcq2-29qx (unbounded allocation in array destructuring), both published by Svelte on 2026-11-25 for
  5.59.1 and earlier.
  Amended by the owner on 2026-12-15 ("I apporve it", on #1027): release criterion 1 says how a must is met, by its
  statements' tests and the trace check; the hand-written trace tables of the spec files are removed (section 10);
  PRD-W2 and PRD-W5 state what the test site holds.
  Amended by the owner on 2026-12-16 (the move to standard tooling): PRD-G4 dropped; the trace check retired, so
  PRD-G3, PRD-D7, release criterion 1, section 10 and R8 no longer name it, and R17 names the checks that remain.
  Amended by the owner on 2026-12-16 ("on the windows check I agree with your recommendation - we can always run the
  disabled workflows before the 1.0.0 release"): PRD-A5's NVDA runs in CI run weekly and by hand, no release waits for
  them (PRD-S7), and release criterion 5 asks that they pass before 1.0.0.
  Amended on 2026-12-16, carrying out the owner's direction of that day to use vetted tooling ("use vetted tooling
  leveraged by similar projects"), as agreed with the reviewer: size-limit holds PRD-P3's and PRD-P5's budgets; P3's
  pinned-version check, runtime-external build and planted canaries go, and P5's budget is on the probe with the path
  (P3's 37 KB plus 8 KB).
  Amended on 2026-12-17, carrying out the owner's direction of 2026-12-16 to use vetted tooling, as agreed with the
  reviewer: PRD-G1's floor is Vitest's own line threshold; the changed-lines wrapper and its browser figure are gone.
  Amended by the owner on 2026-12-17 (mutation testing "By hand only": "Keep mutation.yml for manual runs with uploaded
  reports; run before 1.0.0 and when worthwhile. PRD-G2 and release criterion 3 reworded; weekly run, survivors issue
  and its test removed."): PRD-G2, PRD-G3 and release criterion 3 say so.
  Amended on 2026-12-17, carrying out the owner's direction of 2026-12-16 to use vetted tooling, as agreed with the
  reviewer: PRD-W3's and PRD-W11's reserved shapes are held by review; the synthetic-shape check is gone.
  Amended by the owner on 2026-12-17 (Changesets, "Yes, Changesets (Recommended)": "Notes = the CHANGELOG section
  written from per-PR changesets (lead changeset when useful); release starts when package.json's version is untagged;
  evidence in the release PR description. S7 amended with your words."): PRD-S7's release start and release notes, and
  PRD-K3's and PRD-D5's mentions of the notes, say so; with the release script's checks gone, S7 (3)'s publish step
  and registry commands (the rule of 2026-12-06) are held by review, and its no-token rule by one CI line.
  Amended on 2026-12-17, carrying out the owner's direction of 2026-12-16 to use vetted tooling, as agreed with the
  reviewer: PRD-S5's repo-file rules (the rule of 2026-12-06, #474) are held by zizmor, the package manager's settings,
  the dependency review and review; the repository's own supply scan is gone.
  Amended by the owner on 2026-12-17 ("Drop branded, keep macOS (Recommended)": "Remove the branded-Chrome job; keep
  WebKit on macOS as the Safari proxy. PRD-E1 amended with your words."): PRD-E1's CI no longer runs the browser specs
  in the branded Chrome channel; Playwright's Chromium stands for Chrome and Edge.
  Amended by the owner on 2026-12-17 ("run this by the advisor with your rationale - I will apporve your consensus -
  always consider unforeseen negative consequences - but at the end of the day - the spec will not help adoption (or
  is this wrong) - the impplemented code/features does/do."): the spec files are retired, kept at commit 2d664e77;
  release criteria 1 and 2, section 10, PRD-D7, R3, R4 and R14 and the lines that named a spec file no longer rely on
  them, and a test written since names its requirement's id; PRD-G3 no longer names the commit-header check, retired
  with commitlint (#1647).
  Amended on 2026-12-17, wording that carries out decisions already made, as agreed with the reviewer (the owner reads
  the diff): the fact labels define FETCHED and dated facts; PRD-B2's list names the chooser's open "More actions" line
  and find text, and drops "Next page", which never vanishes; PRD-B21's empty values include NaN and an invalid date;
  PRD-B26 reads the limit, not rows; section 4.3's 2.4.6 measure is A11Y-44's; PRD-T14 aligns the footer cell; PRD-T17
  and PRD-W10 hold to a preview review only when the owner reviews one (PRD-S7, 2026-12-08); D1-D9 in PRD-W10 and
  criterion 7; section 4.7 names the column-state page's cookie (PRD-B33); R13 follows PRD-G2's by-hand run (owner,
  2026-12-17), so no check fails an upgrade that drops mutants and the run's reports show it; "the release record"
  is the release pull request's description (Changesets, 2026-12-17); and finished work is written as done.
  Amended by the owner on 2026-12-17 ("unless there is a reason for it to stay private sdt-control becomes public";
  "okay make sdt-box public", relayed through the advisor; confirmed in the reviewer's session: "Yes, both public"):
  PRD-K3's public classes are nine, `sdt-control` and `sdt-box` joining the seven (#1448).
  Amended on 2026-12-18, carrying out the merged Changesets practice (CONTRIBUTING), as agreed with the advisor and the
  reviewer: PRD-S7's lead of the release notes is a paragraph the release pull request writes; an empty changeset does
  not reach `CHANGELOG.md`.
  Amended on 2026-12-18 by the owner's decision: section 4.3's walk of 2.4.11 runs a 12-row table, which overflows
  every view and holds every kind of control (#1709); PRD-K1's API report is the generated API reference CI compares,
  with the tokens, the public classes and the default words held by tests, and PRD-D2 names where each description is
  read; PRD-G3's links are checked in CI.
  Amended by the owner on 2026-12-18: the PRD's wording is no longer kept up; a requirement changes only by his
  decision (a must added, dropped or lowered), where this text and what is built differ the features page, the guides
  and the tests are right, and the PRD is retired at 1.0.0 (the note at the top).
  Order: PRD (approved) -> issue -> tests -> code. Order of work (owner): first perfect SvelteDT with its test
  site, only then move on; the first app starts on 1.0.
- **Date:** 2026-11-17.
- **Priority (owner, binding):** quality over speed: architecture and engineering quality, accessibility,
  correctness, a clean public interface, documentation. Effort is reported, never a reason to cut scope.
- **Settled (owner):** licence MIT, "Copyright (c) 2026 R. Hannes Niedner"; npm package `@coding_doc/sveltedt`
  (owner, 2026-12-03; it replaces `@hniedner/sveltedt`: npm support has not answered whether `coding_doc` may keep
  publishing under the scope `@hniedner`; npm refuses the bare name `sveltedt` as too similar to `svelte`, MEASURED
  2026-11-17; the bare name is the one the owner wants and asked npm support for on 2026-11-23, unanswered on
  2026-12-03; if granted, it is published and the scoped package deprecated with a pointer; repo and brand are
  unchanged);
  repo `hniedner/sveltedt` (public, under a personal account: GitHub-hosted standard runners are free for public repos
  and draw on no organisation's minutes); CI on: GitHub Actions in full and every Dependabot option; releases through a
  CI workflow with npm provenance (PRD-S7 gives the one-time first-publish order and the break-glass).
- **Fact labels:** READ (a document or source file read), FETCHED (a web page fetched and read, with its address),
  MEASURED (a command or browser run), INFERRED (reasoning or estimate; to be checked before relying on it). Dates are
  given where known; the facts of the first approved text are of 2026-11-17, from an evaluation of candidate libraries
  or a mutation-testing probe done before this document.

## 1. The problem and who has it

Developers of Svelte 5 apps, with any CSS approach, Tailwind 4 included, under a strict content-security policy need
a data table whose sorting, filtering and paging run on the server, or in the browser for a set of rows it holds,
that keyboard and screen-reader users can work, and that fits their policy and design system. Full grids bring their
own markup, theme and grid keyboard model; headless cores leave all markup, accessibility and policy work to the app.
No candidate meets all of this without a policy or weight cost (MEASURED, section 7).

- **Reference consumers:** SvelteDT's own test site and clean-install consumer project (PRD-W). They prove every claim
  the way a consumer would, before any app depends on the package.
- **First consumer:** the first app built on SvelteDT, starting on 1.0. It lists large server-side result sets.
- **Likely second consumer:** a second app of the owner's, on the same stack.
- **Anyone else** on Svelte 5 with the same needs.

## 2. Goals and non-goals

**Vision.** SvelteDT brings the utility of DataTables (datatables.net) to Svelte 5. DataTables serves as the
inspiration and functional template for both server-side and client-side capabilities: its strengths are matched or
improved upon. An intentional departure is recorded with its reason in the migration guide (PRD-D8); one that is not a
platform constraint, an improvement, best practice or standards compliance remains the owner's decision (those decided
so far are the non-goals below).

Rather than imitating DataTables' imperative JavaScript API, SvelteDT is built idiomatically for Svelte using
components, props, callbacks, and snippets. It treats two adoption paths as first-class: starting a greenfield project,
or migrating away from DataTables by keeping existing server-side backends working via a connection helper (PRD-B20)
and mapping its options through a migration guide (PRD-D8).

**Goals.** One table component and one pager, fed by the application, the connection helper or the local data source,
that (1) render a page of rows exactly as their data source ordered it;
(2) report every user action as one event and keep only the internal state listed in PRD-B2; (3) meet WCAG 2.2 AA with
the WAI-ARIA APG *table* pattern, criterion by criterion (section 4.3); (4) work under the strict policy (section 4.4);
(5) look finished with the stylesheet alone (PRD-T17), take their look from prefixed tokens and stay usable without
them; (6) have a small, typed, stable public interface
and complete public documentation; (7) prove all of this in CI, in three engines, through a test site whose pages stay very simple and a
consumer project that install the packed package.

**Non-goals (it will never do these):**
- A spreadsheet grid: no cell editing, no cell cursor, no roving focus, no `role="grid"`.
- App concepts: no records, users, roles, permissions, data tiers, settings, or criteria other than its own column
  filters and the global search (PRD-B25; section 5.2).
- The component fetches nothing, retries nothing, handles no request-forgery tokens and caches no responses; it
  stores no preferences or selection and makes no export files, downloads or clipboard writes. The connection helper
  (PRD-B20) speaks the DataTables server-side protocol through the application's own transport.
- Raw-HTML rendering; a theme API beyond the one stylesheet, its tokens, its public classes (PRD-K3), the variant
  props (PRD-T5, PRD-T6, PRD-T13) and class hooks for the application's own classes (PRD-T7, PRD-T8, PRD-T14): no
  class map for internal parts, no style props, no stylesheet per CSS framework; bundled translations.
- Virtualisation; grouping, tree, pivot or aggregation rows (a footer row the application fills is none of these:
  PRD-B28).
- A client-side mode inside the component: the component never knows where its rows come from. Client-side
  processing is the local data source (PRD-B21), shipped beside it.

## 3. Users and scenarios

- **App developer.** Installs the package, imports its stylesheet (a Tailwind 4 application imports it into a layer
  below its utilities), optionally sets the tokens, passes rows, columns and state as props, and either sends each
  intent to its server, through the connection helper or its own code, or gives all rows to the local data source.
- **Developer leaving DataTables.** Keeps the server-side backend, connects it through the connection helper
  (PRD-B20), and maps options with the migration guide (PRD-D8).
- **Server implementer.** Maps intents to queries: offsets, direction words, the order list, filter shapes, what
  "reset" restores, and how to answer out of order. Needs PRD-D6.
- **End user, pointer, touch or keyboard.** Sorts by one or more columns, searches the whole table, filters by text
  (applied after a pause in typing, PRD-B6) or by fixed options, reads the information line, opens child rows, clears
  filters, pages, picks a page size, shows, hides, moves and resizes columns, selects rows (a range with Shift). Focus
  stays where they acted while the next page loads.
- **End user with a screen reader, voice control, zoom, text spacing, high-contrast mode or a right-to-left
  language.** Does all of the above, hears loading, failure, a stopped load and the row count, keeps the screen
  reader's table commands.
- **Security reviewer.** Confirms no value becomes markup, nothing breaks the policy (client- or server-rendered),
  nothing is sent, stored or written outside the component, and the supply chain is locked.
- **Visitor of the public site.** Reads the documentation, opens an example, tries the live table, and reads the
  component code and the server handler behind it before installing (PRD-W10).
- **Contributor (public).** Clones, runs one gate command, and finds every rule in the repo (PRD-D7).
- **Maintainer.** Changes code safely: every requirement backed by tests, every check able to fail.

## 4. Requirements

Priority: **must** (in 1.0), **should** (in 1.0 unless the owner moves it), **later**.

**4.0 The rule for every check (stated once; everything below refers to it).** Every automated check reports exactly
one of *pass*, *fail* or *could not check*. *Could not check* blocks like *fail* and never shows as a pass; that
includes a check that cannot run, finds nothing to scan, or returns axe *incomplete* results. Where an engine or tool
cannot decide a criterion, the check does not run there; the criterion is assigned by name to a manual step instead,
and the release pull request's description holds that step's pass or fail. A manual step not recorded is *could not
check*.

### 4.1 Behaviour (B)

#### PRD-B1

Rows render in exactly the given order; the table never sorts, filters or slices them; when the same row ids come in
another order, each row keeps its element, and when the same column ids come in another order, each column keeps its
header cell and cells.

- **Reason:** The data source (a server, the connection helper or the local data source) pages by its own order; focus,
  a text selection and a cell snippet's own state never pass to another row's or column's data when the same rows, or
  the same columns, come in another order (a new sort of the same page, from any data source); keeping focus on a moved
  element is not promised here. A row's id is the one the consumer's `getRowId` prop gives and a column's is its `id`;
  an empty or duplicate row or column id is invalid input (PRD-B16), refused with the alert, never shown.
- **Priority:** must

#### PRD-B2

Each user action emits exactly one callback, and the table shows only what its props say. Internal state is only: the
open dialog and its trigger; unsent filter and search text, its error and its pause timer (PRD-B6); a categorical
filter's selection its dialog sent and `filters` has not answered yet, shown on its checkboxes until `filters`
answers or the dialog closes (PRD-B7); the find text of an
open filter dialog (PRD-B29); which rows of the page are added so far (PRD-P6); whether the chooser is open, which
entry's "More actions" line is open and the chooser's find text, both dropped when it closes; an active
drag and its preview; the measured header height and sticky offsets, whether the header is sticky now (B14) and whether
the region overflows; the text of the last column-move announcement; whether the progress indicator is shown, its delay
timer, its minimum display time and whether it shows the still-loading text (B22); whether a load or a refetch has
started since mount, from which the status line keeps its room until unmount (B22); the focus target pending after any
intent whose control can vanish (a cleared badge, "Clear column filters") and after a
control goes while focused (Cancel when the answer or a cancel removes it, Try again, a detail row that closes while
focus is inside it; PRD-B23, PRD-B24, PRD-B27). It resets on remount and is documented.

- **Reason:** One source of truth; two emits are two requests that can race.
- **Priority:** must

#### PRD-B3

A column has a label and either a text value or the consumer's cell snippet; sort and filter controls appear only where
configured.

- **Reason:** Links and badges are the consumer's; a control that does nothing misleads.
- **Priority:** must

#### PRD-B4

Multi-column sort: a press emits the whole next order; Shift adds or advances a column; single-direction columns are
honoured; hidden columns keep their place.

- **Reason:** The consumer sends the order as is.
- **Priority:** must

#### PRD-B5

The whole sort order is legible: rank marks, descriptions, and a toolbar summary while a sorted column is hidden.

- **Reason:** `aria-sort` names one column only.
- **Priority:** must

#### PRD-B6

A text filter, and the global search of PRD-B25, applies while the user types, once typing pauses for `searchDelay` ms
(a prop, default 400; the local data source's wrapper passes 0, as DataTables does client-side), and at once on Enter;
`searchOnEnter` (a prop, false by default) makes both apply on Enter only. Text with a control character or longer than
`maxLength` (a prop, default 255) sets `aria-invalid`, shows a described error, and emits nothing. The text is emitted
without its leading and trailing white space; the field keeps what the user typed. White space inside a quoted phrase
(PRD-B21's smart search) is kept, so a quoted phrase is the way to search for a leading or trailing space. No message is
shown for the trimming, and there is no escape for a quote. Newer typing survives an older answer.

- **Reason:** DataTables' global search box searches while typing by default, waiting for a pause (`searchDelay`: 400 ms
  under server-side processing, none client-side; `search.return` makes it Enter only; FETCHED 2026-11-18,
  datatables.net/reference/option/searchDelay and search.return); the owner chose that default (2026-11-18); DataTables
  has no built-in column search input, so one setting for both is SvelteDT's addition (`docs/departures.md`); the pause
  sends one query per pause, not one per key; the user learns at the field. The owner decided (2026-11-21) that white
  space around search text is accidental; trimming is the norm in form frameworks and public-sector guidance, quotes are
  DataTables' own phrase syntax, and no grid checked has a quote escape or a trimmed-input message (practice check,
  2026-11-21).
- **Priority:** must

#### PRD-B7

A categorical filter offers only the given options and emits only their values; the application may add one option that
means "no value".

- **Reason:** The data source accepts only its own vocabulary. Owner, 2026-11-20: "yes for 1.0 on the empty row filter",
  so rows without a value can be found too.
- **Priority:** must

#### PRD-B8

Each column filter shows a clearable badge; "Clear column filters" and "Reset table" emit one call each; "Reset table"
covers the global search (PRD-B25), "Clear column filters" leaves it; a `criteria` snippet places the consumer's own
criteria after the badges (section 5.2).

- **Reason:** The user sees and undoes what narrows the rows.
- **Priority:** must

#### PRD-B9

A separate pager: offset-based, at most seven numbered places, page sizes from the consumer. Its rows-per-page select is
also a part of its own, apart from the page buttons; the docs and the test site place it at the start of the line above
the table, where DataTables' zero-configuration example shows its length menu (seen 2026-12-05), and the pager's own
line then holds the information and the page buttons (PRD-T17). For totals 0, 1, limit,
limit + 1 and 2^53 - 1 it shows no NaN and never "Page 0"; a total or offset that is not a safe non-negative integer
renders an alert instead.

- **Reason:** Stores reach billions of rows; a wrong pager is worse than none.
- **Priority:** must

#### PRD-B10

A built-in column chooser shows and hides columns, cannot hide the last one, and keeps hidden columns' sort and filter.
With more than 10 columns it shows a find field above its list that narrows the columns shown, as a filter's find
field narrows its options (B29).

- **Reason:** A view change must not cost a query or drop criteria.
- **Priority:** must

#### PRD-B11

Columns can be reordered in two ways; the order is app state; each move emits once.

(a) "Move earlier" / "Move later" buttons per column in the chooser, each move announced: the keyboard and
single-pointer way.

(b) A drag grip in each header: a drag starts only on the grip and works with pointer and touch; a press anywhere else
on the header keeps its one meaning (sort). The grip is a pointer target of at least 24 by 24 CSS px and no Tab stop
(the buttons are the keyboard way); the drag captures the pointer and emits once on release; Escape or a cancelled
pointer emits nothing; the drop is announced like a button move. The box column and sticky columns stay in place; sort
is unchanged; no modifier key; no "Reset columns" in the component (reset is the consumer's intent).

- **Reason:** Users rearrange wide tables; a grip keeps sort and reorder apart on every input device (owner, 2026-11-17,
  Q1).
- **Priority:** must

#### PRD-B12

Columns can be resized on the APG window-splitter model; widths are app state. Each column edge has a focusable
`separator` with a name, `aria-valuenow`, minimum and maximum; arrow keys step the width, Home and End go to minimum and
maximum; each keyboard step emits once. A pointer drag on the separator captures the pointer and emits once on release,
wherever the pointer is; Escape or a cancelled pointer during the drag emits nothing. "Narrower" / "Wider" buttons in
the chooser are the single-pointer way. The layout is fixed with wrapping cells, never an ellipsis; there is a minimum
width; widths are kept while a column is hidden.

- **Reason:** Per-pixel emits flood the consumer; Escape is the 2.5.2 way out; every part answers a named criterion
  (owner, 2026-11-17, Q2).
- **Priority:** must

#### PRD-B13

Row selection: a box per row and one for the page, a range intent on Shift; the consumer owns the set and the range.

- **Reason:** Only the consumer sees selection across pages.
- **Priority:** must

#### PRD-B14

A sticky header that stays visible below the consumer's fixed app bar (`stickyTop`), and sticky leading columns, in
design D of section 5.1 (the document scrolls; owner, 2026-11-17, Q7), correct after resize, reorder, hide and in
right-to-left (section 5.1). The header is sticky only while `stickyTop` plus the header's height is at most 30 % of the
viewport height; above that it scrolls with the table (proven in the 320 and zoom views, with the 2.4.11 check).

- **Reason:** Labels stay readable on long and wide pages; on small or zoomed screens a sticky band would take the page
  (Understanding Reflow advises static positioning there, per a review of an earlier draft; 30 % is INFERRED).
- **Priority:** must

#### PRD-B15

States: loading shows the loading text, never the empty text, with `aria-busy`; failed shows the failed text in an alert
and no count; stopped shows the stopped text instead of rows, as failed does, not as an alert, with no count and no
empty text (PRD-B24); ready with 0 rows shows the empty text across all columns, or the no-match text instead while
the table's search or a column filter applies.

- **Reason:** A false "no data" is wrong data. A search or filter that matches nothing says so, as DataTables'
  `language.zeroRecords` does; rows that the application's own criteria emptied keep the empty text, which the
  application rewords (owner, 2026-12-07: "yes to all 3", on the no-match text and two other DataTables entries).
- **Priority:** must

#### PRD-B16

Invalid input renders a fixed alert instead of the table and keeps the heading and actions.

- **Reason:** A wrong table is worse than none.
- **Priority:** must

#### PRD-B17

An actions snippet shows in every state; there is no built-in export.

- **Reason:** Export policy is the consumer's.
- **Priority:** must

#### PRD-B18

Two or more tables on one page work independently: every id is unique per instance and stable across server rendering
and hydration.

- **Reason:** Shared ids cross-wire labels and descriptions.
- **Priority:** must

#### PRD-B19

No global footprint. Oracle: before the first mount, a test wraps `addEventListener` and `removeEventListener` on
`document` and `window`; Svelte's own delegated handler, known by the function itself, is excluded while mounted, and
after unmount none is held. It snapshots the root element's attributes and inline style and the window
scroll position; after mount and unmount all equal the snapshot; while a dialog is open the listener delta against the
closed state is at most one passive outside-press listener. Escape: a consumer-side `document` keydown spy receives no
Escape that closed a SvelteDT dialog and receives every other Escape.

- **Reason:** A component must not fight the app's modals or layout.
- **Priority:** must

#### PRD-B20

A connection helper on its own export path connects the table and the pager to a server that speaks the DataTables
server-side protocol in its 1.10-and-later parameter form (a backend that speaks only the 1.9 legacy form is out of
scope): one factory, called in a component's script, given the application's `send({ request, signal })` and a column
map giving, per backend column index, the `data` and `name` the backend reads, optionally `searchable` and `orderable`
(default true) and the table column id it serves, independent of display order and hiding (a sort or filter on a column
id that no entry serves sends nothing and reaches the application through `onerror`); it sends the request in the
bracketed form (default), the dotted form or a JSON body (the nested object a 2.x or 3.x client builds, without its
`fixed` and `groups` keys, its numbers and booleans as JSON values), chosen by the application, and it sends `order[i][name]` beside
`order[i][column]`, as a 2.x or 3.x client does; it returns the table's props, the pager's props, a readable and writable
query, and `reload()`; the query carries the global search text (PRD-B25), sent as `search[value]`; a sort, filter or
search change returns to the first page, a page-size change to the page that holds the first row shown (as DataTables
does), and "Reset table" restores the initial order, clears the column filters and the search, returns to the first page
and keeps the page size; the answer's `recordsFiltered` is the table's and the pager's total and its `recordsTotal` the
pager's unfiltered total (PRD-B26); a first page loaded on the server, with the query from the same call, can be passed
in so the server's HTML already shows rows and no request goes out on mount; without it the helper gives no pager props
until the first answer, so the application shows the pager only once they exist (the pager has no state for a total not
yet known, PRD-B9); rows are passed on as given, never made deeply reactive (MEASURED 2026-11-17 with Svelte 5.57.3 in a
probe of the helper: a deeply reactive array of 100,000 rows sorted 3.4 times slower); only the latest request's answer
is used; an answer it cannot map is a failure, never shown as rows (a count or `draw` given as decimal text is read as
its number), and so is an answer holding a truthy `error` (whatever its counts and rows) and one whose `draw`, when
given, is not the one sent; a failure reaches the application through `onerror` (a cancelled request's rejection
excepted; an answer's failure carries the answer's `errorCode` when it is a string) and never shows server text on
screen (PRD-S4); it passes `oncancel` and `onretry` in the table's props (PRD-B23, PRD-B24): a cancel aborts the request
in flight through its signal and the helper records that it cancelled it, so that request's later answer or rejection is
dropped (never shown, `onerror` not called) whatever error the application's `send` raises; when an earlier answer is on
screen (the request runs as `busy`, an answer of 0 rows included) it clears `busy` and its query returns to the last
answered one, so the sort and filter marks and the filter boxes match the rows, and this return sends no request; when
no answer is on screen (none yet, or after a failure; the request runs as `loading`) it sets `status` to `stopped` and
keeps the query; `onretry` and `reload()` send the current query again; the local data source's wrapper passes no
`oncancel` (it answers synchronously).

- **Reason:** A project leaving DataTables keeps its backend; the helper owns what is easy to get wrong while the
  component stays transport-free.
- **Priority:** must

#### PRD-B21

A local data source shipped beside the table, in two parts on two export paths: a pure query function (rows, query,
column map, locale in; the page of rows, the total and the filtered count out; no runes, no DOM, under a `default`
condition (PRD-K2), so the same function runs in the browser, on a Node server and in tests), and a reactive wrapper
(under a `svelte` condition) returning the same table props, pager props and query as PRD-B20 (without its transport
parts), so a page switches between server and local data without changing the table; the filtered count it returns is
the table's and the pager's total, and the total is the pager's unfiltered total (PRD-B26). The column map gives per
column id an optional type and optional sort and filter values. Order and search follow DataTables (READ, DataTables
3.1.5): a column's text filter matches that column's search text as DataTables' smart search (words in any order, quoted
phrases, a leading `!` excludes; case-insensitive, diacritics removed); a categorical filter matches only its given
values (PRD-B7), and, with the empty option selected, the rows whose value is empty (`''`, null or undefined, and NaN
or an invalid date, which have no value); the global search (PRD-B25) matches a row by the same smart search over the
search text of all its columns; descending order is the exact reverse of ascending, ties within one column included,
and empty values sort first ascending. Four differences, each listed with its reason in the departure list of PRD-D8
(`docs/departures.md`): (1) text in every column is compared by a collator for an explicitly given locale that orders
digit groups by value and ignores case, width and kana differences (as the collator for that locale defines them)
(DataTables uses a collator only for columns holding non-ASCII text, with the browser's locale, `numeric: true` and
`ignorePunctuation: true`, and plain lowercased order otherwise; READ, DataTables 3.1.5), so ASCII text also orders by
digit groups while spaces, punctuation and accents still count ("item2" before "item10", where DataTables puts
"item10" first; "a b" before "ab", where DataTables' non-ASCII rule ties them; "e" before "é"), and values differing
in case, width or kana tie in that locale ("Apple" and "apple"; "１０" and "10"; in Turkish "IŞIK" and "ışık", while
"Istanbul" and "istanbul" differ, because a capital I pairs with the dotless ı), all MEASURED 2026-11-18, and server
and browser order alike where their ICU data agree (INFERRED); (2) nothing is detected from strings: a column without
a declared type is compared by each value's own type (numbers and bigints by value, dates by time, booleans, strings
by that collator), and a declared type or a sort value is needed only where the value to sort by is not the value
held; a string is compared as text whatever it holds, so a column of numbers held as text needs a declared type or a
sort value; (3) search treats the dotted and the dotless i alike in every locale, so "ışık" finds "IŞIK" and
"DIYARBAKIR" finds "Diyarbakır" (MEASURED 2026-11-18 on the probe's search); (4) newlines and the Unicode line and
paragraph separators become spaces in search text (in DataTables 3.1.5 a row holding U+2029 never matches, MEASURED
2026-11-17). The exact rules (the types, the order between values of different types, ties across several sort
columns, empty values in search) are held by B21's tests; the source keeps the order of its sorted and filtered rows
(positions, not rows; PRD-P4's memory sentence) between page changes and recomputes what depends on a changed input (a
change of the rows: all of it; of the sort: the order, the ranks of a newly sorted column, and the positions; of the
filters: the positions) (this is the local data source's own cache, not a response cache of the component).

- **Reason:** The browser holds all rows and sorts, filters and pages them itself, with no server call per click. The
  empty option's rows: a consequence of the owner's decision of 2026-11-20 (PRD-B7), decided by the reviewer.
- **Priority:** must

#### PRD-B22

Once `status` has been `loading`, or `busy` has been true, for 1 second without a gap (a change from loading to busy is
no gap), a visual progress indicator appears, and it goes when neither holds. It is decorative and hidden from assistive
technology, covers no control and is none (PRD-B23's Cancel button sits beside the still-loading text, outside the
indicator), and, once its line has appeared (the one move is stated below), moves nothing (the table region's bounding
box is the same with and without it, the still indicator's text and PRD-B23's button included, so nothing appears under
a pointer); the indicator, its text and the button sit outside the region's horizontal scroll area, so the region never
scrolls them out of view; with `stickyHeader` the document scrolls and takes them with it (section 5.1); they are never
under the sticky header. The room for them is one line above the region, reserved from the
first load or refetch until unmount. A table that never loads has no status line; any other table moves down once, by at
most the height of that line, when its first load or refetch starts (measured for a table mounted ready; for one mounted
in another state the move is that line less what it replaces, not browser-proved). A failed notice adds a line of its
own. Once shown, it stays at least 500 ms, even if the answer arrives sooner. It moves through a class only (strict
policy), for at most 5 seconds counted from when it appears; under `prefers-reduced-motion` it is shown still from the
start; 5 seconds after it appears, whether or not it was already still, it shows a visible text ("Still loading", a prop
with that English default), which the polite status of PRD-A4 also says once, so a screen-reader user hears what a
sighted user reads. Its colours come from tokens.

- **Reason:** A slow answer must be visibly in progress; a fast one must not flash; a long one must not move forever
  beside content a user is reading (WCAG 2.2.2).
- **Priority:** must

#### PRD-B23

When the still-loading text of PRD-B22 shows and the application passes `oncancel`, a "Cancel" button (a prop with that
English default) shows beside it, in the space B22 reserves; each press reports the cancel intent once, and the
component stops nothing itself. It never takes focus when it appears; when it goes (the answer came, or the user
cancelled) while it has focus, focus moves to the table itself without scrolling.

- **Reason:** A user who decides an answer is not worth waiting for can stop waiting without reloading the page; the
  component stays transport-free, so it asks and the transport acts.
- **Priority:** must

#### PRD-B24

A `status` value `stopped` (set by the application or the connection helper after a cancelled load with no answer on
screen) shows the stopped text ("Loading stopped", a prop) where the rows would be, says it once in the polite status of
PRD-A4 (not an alert: the user chose it), shows no count and no empty text, and, when the application passes `onretry`,
a "Try again" button (a prop) that reports the retry intent. With rows on screen a cancel needs no new state: the
application clears `busy`, the rows stay and the row count returns (PRD-A4). When a retry turns `status` to `loading`
and the Try again button goes while it has focus, focus moves to the table itself without scrolling; Try again never
takes focus when it appears or returns. A failed load shows the same Try again button when `onretry` is given, outside
the failed alert and after it in reading order (the alert holds only the failed text); Try again never shows while the
invalid-input alert of PRD-B16 is shown.

- **Reason:** A load stopped with nothing on screen must say so, not show an empty table or an error; a control that
  does nothing misleads (PRD-B3), so Try again shows only when someone acts on it.
- **Priority:** must

#### PRD-B25

A global search box shows when the application passes its callback: a labelled search field (its label a prop, "Search"
by default) that emits the search text by PRD-B6's rules; the applied search text is a prop and the field shows it. What
matches is the data source's: the server's (PRD-D6), the connection helper's request (PRD-B20) or the local data
source's (PRD-B21). A placeholder text for the field is a prop too, with none by default; the label stays.

- **Reason:** It is a control of DataTables' default layout, at the top end (FETCHED 2026-11-18,
  datatables.net/reference/option/layout); a user finds a row without knowing its column. The placeholder answers
  DataTables' `language.searchPlaceholder` and `search.placeholder` (owner, 2026-12-07: "yes to all 3", on the
  placeholder and two other DataTables entries).
- **Priority:** must

#### PRD-B26

The pager shows an information line from the offset, the limit, the total (the filtered count) and, when
given, the unfiltered total: "Showing 1 to 10 of 57 rows", "Showing 0 to 0 of 0 rows" for a total of 0, and, when the
application also passes the unfiltered total and it differs, "(filtered from 1,000 total rows)" after it; its words are
props (PRD-I1) and its numbers go through PRD-I2. The pager's line is visible text and no live region; the table
announces the same words (PRD-A4).

- **Reason:** DataTables' default layout shows it (`info`, `language.info`; READ 2026-11-17); a user reads where they
  are and how many rows matched.
- **Priority:** must

#### PRD-B27

Child rows: shown only when the application gives a detail snippet; each row then has a disclosure button
(`aria-expanded`) with an accessible name that names its row; the open rows are a prop the application owns, as with
selection (PRD-B13), and a press emits one callback; an open row is followed by one detail row filled by the snippet,
and a row keeps its detail row when rows come in another order (PRD-B1).

- **Reason:** DataTables' `row().child()` and its row-details examples (READ 2026-11-17); owner, 2026-11-18: in for 1.0,
  built in a milestone after the core table.
- **Priority:** must

#### PRD-B28

A column definition may give a footer (text or a snippet); when any shown column has a footer snippet or footer text
that is not empty, the table shows one footer row with each column's footer in that column's place, hidden, moved and
resized with its column. The application fills it; the table computes nothing for it (no totals).

- **Reason:** DataTables' footer is the application's markup and callbacks (`footerCallback`, READ 2026-11-17); totals
  stay the application's, so the non-goal on aggregation rows stands.
- **Priority:** must

#### PRD-B29

A categorical filter with more than 10 options shows a find field above its options in its dialog: typing narrows the
options shown to those whose label contains the text, ignoring case; it emits nothing, changes no selection, and its
text is dropped when the dialog closes; its label is a prop.

- **Reason:** A long vocabulary needs a way to reach an option; the earlier table had this field (owner, 2026-11-19:
  "yes, put the find field in"); a short list needs none.
- **Priority:** must

#### PRD-B30

The local data source (PRD-B21) offers a helper that, for a column the application marks as a vocabulary column, returns
the column's distinct values as categorical filter options (PRD-B7) when they number at most a limit (a parameter,
default 20), and no options otherwise, so that column keeps a text filter. In server mode the application passes the
options as before (PRD-B7).

- **Reason:** Owner, 2026-11-19, a nice-to-have: a multiselect for a column with few distinct values; only a source that
  holds all rows knows them, since the table sees one page; owner, 2026-11-19: "keep the row in the PRD but not in scope
  for 1.0".
- **Priority:** later

#### PRD-B31

A `panels` snippet places the application's own panels, such as an advanced search or batch actions that a button in
the actions snippet opens, across the table's width between its toolbar and the status line of PRD-B22. It shows in
every state, the invalid-input alert's included. The table adds no behaviour to it: no open state and no toggle.

- **Reason:** With one fixed order and no layout option in 0.x (`docs/departures.md`, DEP-56), a panel needs a place
  of its own: above the toolbar it would come before the button that opens it, and in the `criteria` snippet it would
  sit among the badges. The status line stays next to the rows it reports on; the panels stay in every state because
  the actions do (PRD-B17), so the button that opens one always works. The slot: owner, 2026-11-25; its place and its
  showing in every state: decided by the reviewer.
- **Priority:** must

#### PRD-B32

Reordering columns is made easier than in the first columns release (PRD-B11).

- **Reason:** "It is awkward but sufficient in its first iteration" (owner, 2026-12-05).
- **Priority:** should

#### PRD-B33

The column state, both the order of the columns (PRD-B11) and the hidden columns (PRD-B10), can be saved on the server.
Users get what DataTables' `stateSave` (with `stateLoadCallback` and `stateSaveCallback`) keeps for these, and more
where SvelteDT does better. The application loads the saved state with the first page, so a first page loaded on the
server shows it, and saves it from `oncolumnstate`; the connection helper (PRD-B20) takes no part, and its requests do
not change with the state. The sort is not saved: it would add complexity, as "Reset table" restores the initial sort,
so a saved sort restored there would become the one Reset brings back; the query in the page's address keeps it instead.
The component still stores no preferences (section 2): it passes the state on, and the application's server keeps it; a
saved state that no longer fits the given columns is normalised as any given column state is. The guide shows how
(`docs/guides/connect-a-server.md`).

- **Reason:** "We should save the column state - both order and hidden columns - if we can also sort but only without
  overcomplicating things. We should meet the expectations that users have from datatables (but we can be better in
  cases)" (owner, 2026-12-05).
- **Priority:** should

#### PRD-B34

The application can mark a row as not selectable (PRD-B13). That row's box stays a Tab stop and shows what the
application's selection says, but is `aria-disabled` and dimmed, and a press on it emits nothing; its name can say why.
The header box speaks for the selectable rows on the page only. "Select page" and a range stay the application's, which
adds no such row to its set; whether clearing drops one it holds stays its call.

- **Reason:** A box that the user presses and that never checks is a control that does nothing; DataTables' Select has
  `select.selectable`, and MUI X, AG Grid and TanStack Table offer the same (FETCHED 2026-12-12). A box that stays
  focusable can be found and its name read, which a `disabled` one cannot. "Should, build it" (owner, 2026-12-12).
- **Priority:** should

**Slow data sources** (explanatory: it restates PRD-B15, PRD-A4, PRD-B20, PRD-B22 to PRD-B24 and PRD-D6 in one place,
and adds no requirement). Loading shows the loading text, never the empty text, with `aria-busy` (PRD-B15) and a polite
status (PRD-A4); while `busy` (the prop that marks a request in flight while the previous rows stay), the rows stay and
are marked busy; after 1 second a progress indicator shows
(PRD-B22); a failure shows the failed text in an alert, and the connection helper's `reload()` retries (PRD-B20);
answers that arrive out of order are dropped (PRD-D6, PRD-B20); the component sets no request timeout: the
application's transport decides when a request has failed; 5 seconds after the indicator appears, a Cancel button lets
the user stop waiting (when the application handles it), and the application or the connection helper stops the request
(PRD-B23, PRD-B24).

### 4.2 Accessibility (A): the claim is WCAG 2.2 Level AA on the APG table pattern
APG: a table "is not an interactive widget"; the pattern defines no keyboard model; use a native HTML `table`; a grid
shortens the Tab sequence when a table holds many widgets (READ, APG table pattern). We keep the table pattern for the
screen reader's table commands, and add a skip link (PRD-A9) for the Tab cost.

#### PRD-A1

Every applicable WCAG 2.2 A and AA criterion is met with the proof path of section 4.3, with the example tokens and with
none.

- **Reason:** The public claim must be true and checkable.
- **Priority:** must

#### PRD-A2

Native `table`, `caption`, `th scope="col"`, `aria-sort` on the lead column only, a named region. The region is in the
Tab order exactly while it is a scroll container whose content overflows (section 5.1). A column the application marks
as a row header renders its body cells as `th scope="row"`, with a body cell's look and class hooks.

- **Reason:** Keeps table navigation; a focus stop that scrolls nothing is noise. A row header lets a screen reader
  name the row as it moves across columns (WCAG 1.3.1), as DataTables' `columns.cellType` does (owner, 2026-12-07:
  "yes to all 3", on row headers and two other DataTables entries).
- **Priority:** must

#### PRD-A3

Every function works by keyboard in reading order. After every intent the focused element is not the page body and is
within the component or the control that acted; when focus has no control left to land on (a cleared badge of a hidden
column), it goes to the table itself (focusable by script only) without scrolling. A new page moves no focus. No intent
except the skip link scrolls the window, apart from STK-08 bringing a focused control into view, clear of the sticky
header and columns: a BT records the window's scroll position before and after every intent and asserts it unchanged.
Scenario, so that scroll anchoring and clamping cannot turn it red: the window starts mid-page (well away from both
ends), the site's test switch keeps the row count constant across the intent, and the site's page sets
`overflow-anchor: none`.

- **Reason:** WCAG 2.1.1, 2.4.3; users keep their place.
- **Priority:** must

#### PRD-A4

Status messages from inside the component: loading in a polite status, failure in an alert, the rows shown in a polite
region whose node is empty while status is not ready or busy (the position and total of the rows shown ('Showing 11 to
20 of 57 rows'), or the row count where the table is given no position), each column move announced, the still-loading
text once, when the progress indicator shows it (B22), the stopped text once when `status` becomes `stopped` (B24),
"No options match." in a polite status inside a filter dialog while its find field matches no option (B29), and "No
columns match." in one inside the column chooser while its find field matches no column (B10); each change to
`failed` is announced, a failure after a retry included.

- **Reason:** WCAG 4.1.3.
- **Priority:** must

#### PRD-A5

The release gate is Playwright with axe and accessibility-tree assertions in Chromium, Firefox and WebKit. Screen
readers are driven in CI: NVDA with Chrome and Edge, and with Firefox once it resumes (below), on a GitHub-hosted
Windows runner (#432; one job per browser), weekly and by hand, by Guidepup, against a written task script with expected
key phrases ([docs/screen-reader-tasks.md](screen-reader-tasks.md)), kept only if three runs agree. Where a reader route
proves reliable it replaces a hand run; where not, the release statement says which reader runs are not yet done. In one
spike run of three jobs each, NVDA agreed word for word with no retry, with Firefox (#179, decision 009) and with Chrome
and Edge (#430, decision 010), each after the one fix of the test its spike allowed (MEASURED); whether these routes are
reliable is decided by their CI job. NVDA with Firefox is not driven in CI from 2026-12-09 to the last milestone before
1.0.0, by the owner's decision of that day: three different environment failures in 25 pull-request runs, none a
SvelteDT defect (#581); it stays runnable on a workflow dispatch with `firefox`, and the release statement names its run
as not yet done unless such a dispatch ran it. VoiceOver with WebKit on a GitHub-hosted macOS runner started in one job
of three (#429, decision 011, MEASURED), so it is not driven in CI, and the release statement names its run as not yet
done. No screen reader is run by hand before 1.0; hand runs, with NVDA and with VoiceOver in Safari, come after the 1.0
release. No release waits for the NVDA runs; they pass before 1.0.0 (release criterion 5). Versions are recorded per
release; records live in the repo. A blocker is a task that cannot be done or an AA failure.

- **Reason:** Automated accessibility checks cannot hear what is announced; CI-driven readers can, where they are
  reliable.
- **Priority:** must

#### PRD-A6

Every pointer target is at least 24 by 24 CSS px or spaced as WCAG 2.5.8 allows.

- **Reason:** AA since 2.2 (READ).
- **Priority:** must

#### PRD-A7

Every drag has a single-pointer alternative and a keyboard way.

- **Reason:** WCAG 2.5.7, AA (READ).
- **Priority:** must

#### PRD-A8

In forced-colours mode, focus indicators, box states, sort marks, separators, the progress indicator and the Cancel and
Try again buttons stay visible.

Proof: Firefox, Chrome and Edge under a real Windows contrast theme on a GitHub-hosted Windows runner in CI (#447)
(owner, 2026-11-22: "Include the Firefox check"). The test projects set Playwright's `forcedColors`, `contrast` and
`colorScheme` to `null`, and Playwright's Firefox turns `ui.use_standins_for_native_colors` off. In one spike run of
three jobs set up this way, the theme was turned on and all three browsers rendered forced colours under it; with
Playwright's defaults, Chrome did not see the theme and Firefox painted stand-in colours (#428, decision 012, MEASURED).

- **Reason:** `box-shadow` is forced to none there (READ, MDN).
- **Priority:** must

#### PRD-A9

A "Skip past table" link, visible on focus, is the component's first focusable item, before the region, and moves focus
to the end of the table (a target focusable by script only).

- **Reason:** With selection a 1000-row page has over 1000 Tab stops; 15 columns add up to 45 header stops: a sort
  button, a filter button and a resize separator each (the reorder grip is no Tab stop).
- **Priority:** must

#### PRD-A10

No content appears on hover or focus alone, other than a focused control's own focus indicator and the skip link
becoming visible; dialogs open on press.

- **Reason:** WCAG 1.4.13 met by design.
- **Priority:** must

#### PRD-A11

At 200 % zoom, at 320 CSS px width and with the WCAG text-spacing values nothing is clipped or overlaps, and at
horizontal scroll 0 nothing outside the table needs horizontal scrolling (a wide table still scrolls the page sideways
in design D; algorithm in section 4.3).

- **Reason:** 1.4.4, 1.4.12; 1.4.10 exempts the table but not the toolbar, badges or pager around it (READ,
  Understanding Reflow).
- **Priority:** must

#### PRD-A12

Focus indicators, box borders, separators, sort marks, the progress indicator and the Cancel and Try again buttons'
boundaries have at least 3:1 contrast with adjacent colours: a unit check over the token-pair table of the example
tokens, and a browser check of computed colours in each theme view.

- **Reason:** 1.4.11; axe has no rule for it (READ by a review of an earlier draft).
- **Priority:** must

#### PRD-A13

The protocol also runs with JAWS + Chrome.

- **Reason:** A widely used Windows reader; needs a JAWS licence on a Windows runner (Q6).
- **Priority:** should

#### PRD-A14

The protocol also runs with VoiceOver on iOS and TalkBack on Android.

- **Reason:** Touch screen-reader users.
- **Priority:** should

### 4.3 WCAG 2.2 AA conformance: criterion -> proof path
CT = component test (simulated DOM); BT = component in a real browser, Chromium, Firefox and WebKit unless marked;
AX = axe inside BT, 0 serious or critical, run at scroll 0 with the header opaque so contrast is decidable; any
remaining *incomplete* item goes to the named manual step "contrast review of the listed nodes" by the maintainer in
the release pull request's description; MP = the CI-driven screen-reader runs of PRD-A5; until a route is reliable,
the release statement names MP as not yet done for that reader. Rule 4.0 applies to every row.

| Criterion | What it means here | Proof |
|---|---|---|
| 1.1.1 Non-text content | Sort arrows, rank marks and gaps are hidden; icon-only controls are named | CT, AX |
| 1.3.1 Info and relationships | Native table, header scope, caption, labelled fields | CT, AX, MP |
| 1.3.2 Meaningful sequence | DOM order is visual order, right-to-left included | CT, BT (rtl view) |
| 1.3.3 Sensory characteristics | No default word relies on shape or position | manual review of the default-word list, in the release pull request's description |
| 1.4.1 Use of colour | Sort, selection, current page and errors carry text or attributes too | CT |
| 1.4.3 Contrast (minimum) | Example tokens light and dark; the no-token fallbacks (text on the surface and on the mixed stripe, hover and sorted-column colours); text on stripe, hover, selected-over-stripe and the sorted-column surface | AX in both variant views, W5 and W6 |
| 1.4.4 Resize text | 200 % zoom | BT (zoom view) |
| 1.4.10 Reflow | Toolbar, badges, dialogs, pager, the still-loading text with Cancel at 320 CSS px; table exempt; also compact with all variants | BT (320 view, both variant views) |
| 1.4.11 Non-text contrast | 3:1 for indicators, borders, separators, marks, the progress indicator; also the ring, box borders and marks on stripe, hover, selected-over-stripe and the sorted-column surface; cell borders not claimed | unit (token pairs), BT (computed colours, both variant views) |
| 1.4.12 Text spacing | WCAG spacing values, the still-loading text with Cancel included; also compact | BT (spacing view, both variant views) |
| 1.4.13 Content on hover or focus | None beyond A10's exceptions | CT, BT (hover and focus every control) |
| 2.2.2 Pause, stop, hide | The progress indicator moves at most 5 seconds after it appears and not at all under reduced motion (B22) | BT (fake clock, reduced-motion emulation) |
| 2.1.1 Keyboard / 2.1.2 No trap | Every function; Tab leaves dialogs and the region | CT |
| 2.1.4 Character key shortcuts | None defined; arrows act only on a focused separator or region | CT |
| 2.4.3 Focus order / 2.4.6 Labels | Reading order; names unique within the component; Cancel beside the still-loading text and Try again take no focus by themselves, and when either goes while focused focus goes to the table (B23, B24) | CT |
| 2.4.7 Focus visible | Every control, on plain, striped, selected and hovered rows | BT (named pointer steps) |
| 2.4.11 Focus not obscured (min.) | Tab forward through a 12-row table under a 48 px app bar, then Shift+Tab back from the last control (moving up brings a control in under the header; moving toward the inline start, which forward Tab also does at each new row, brings it in under sticky columns), on a table that overflows horizontally with sticky columns, in left-to-right and in `dir=rtl`: no focused control fully under the bar, the header (while sticky) or sticky columns; run in the default view, where the test first asserts that the header is sticky, and in the 320 view, where it first asserts that the header is not sticky (30 % rule of B14), and in the zoom view, where it reads the state and applies the matching rule; the Cancel button, when Tab reaches it, is not hidden by the sticky header or the app bar in any of the three views | BT |
| 2.5.1 Pointer gestures / 2.5.7 Dragging | Every drag has buttons | CT |
| 2.5.2 Pointer cancellation | Buttons act on release; a drag commits once on release (the header grip of B11, the separator of B12); Escape or pointer cancel during it emits nothing | CT (buttons), BT (drag) |
| 2.5.3 Label in name | Visible words inside accessible names | CT |
| 2.5.8 Target size (min.) | 24 by 24 CSS px boxes at both densities; spacing not relied on (stricter than PRD-A6, which also allows spacing) | BT (bounding boxes, both densities) |
| 3.2.1 On focus / 3.2.2 On input | Focus and typing change no context: a search applied after a pause in typing (PRD-B6) changes the rows, not the context; the Cancel button appearing moves no focus | CT |
| 3.3.1 Error identification / 3.3.3 Error suggestion | Refused filter: `aria-invalid`, error text saying what to change | CT, MP |
| 3.3.2 Labels or instructions | Fields named; a refused text described (PRD-B6) | CT |
| 4.1.2 Name, role, value | Every control | CT, AX, MP |
| 4.1.3 Status messages | Loading, failure (again after a retry), count, column moves, still loading, stopped | CT, MP |
| Forced colours (A8; not a WCAG criterion) | Indicators and states visible; stripes, hover and the sorted-column surface may vanish, carrying no information | Chromium: BT with Playwright's `forcedColors` emulation in Playwright's bundled headless Chromium, which paints forced colours (MEASURED, #441), in both variant views. Firefox, Chrome and Edge: the A8 job under a real Windows contrast theme (#447); Playwright's emulation does not paint forced colours in headed Chrome and Edge, and paints stand-in colours in Playwright's Firefox (decision 012, MEASURED). WebKit: no rendered proof; macOS has no forced-colours setting (INFERRED), stated as a limit in PRD-D3. |

**Mechanisms that work under the strict policy.** Playwright has no zoom emulation (READ, Playwright emulation docs).
*Zoom view:* 200 % zoom of a 1280 x 800 window is emulated as a 640 x 400 CSS px viewport at device scale factor 2; the
*320 view* is 320 x 256 CSS px at factor 4 (400 % of a 1280 x 1024 window, the size WCAG's reflow criterion names).
*Spacing view:* a URL parameter makes the site link a same-origin stylesheet with the WCAG text-spacing values (allowed
by `style-src 'self'`), so the policy listener stays on and no policy bypass is used. The spacing stylesheet sets the
values with `!important` (as the WCAG text-spacing bookmarklet does, INFERRED; fetched before the spec stated it), and
the test first asserts that a body cell's computed `line-height` and `letter-spacing` equal the spacing values, so an
unlayered class rule of ours cannot make the check pass without checking. *Variant views:* the browser views run on
pages W5 and W6 twice: density normal with the default variants (`striped` and `hover` on, the others off), and the
`compact` view (PRD-W7) with `striped`, `hover`, `cellBorders` and `orderColumn` on, for each variant that ships (PRD-T5
and PRD-T9 are should), in a desktop context without touch, since hover is painted only where the device can hover
(PRD-T6). Named pointer steps in the second view: hover over a striped row, a plain row, a selected row and a sticky
cell; one row both focused and hovered. Checking every pair this way replaces running every combination of variants
(INFERRED). Contrast pairs added for 1.4.3 and 1.4.11: text, the focus ring, box borders and marks on stripe, hover,
selected over stripe and the sorted-column surface. Cell borders are not claimed under 1.4.11: Understanding 1.4.11 asks
contrast of graphics required for understanding, not of those for aesthetic purposes, and says nothing of table borders
(FETCHED https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html, 2026-11-18); the default has no cell
borders and a column separator (A12) never relies on one. With no tokens the stripe, hover and sorted-column fallbacks
are mixes of the text and surface system colours (PRD-T1), so the no-token view runs in both variant views and checks
text and marks on odd, even, hovered and sorted cells as it checks them with the example tokens. *Clipping and overlap
algorithm:* (a) for every text-holding element and control in the component except the scroll region itself (a wide
table overflows it by design), where computed overflow is not `visible`, `scrollWidth <= clientWidth + 1` and
`scrollHeight <= clientHeight + 1`; (b) for every header and body cell, the bounding box of a text range over its
contents lies within the cell's border box (+-1 px), which catches long unbroken values spilling out of visible-overflow
cells (W3 plants them; cells must wrap them); (c) the bounding boxes of visible controls in the toolbar, header cells,
badges and pager intersect by at most 1 px; (d) at horizontal scroll 0, every element outside the table lies within the
viewport width.

Not applicable at component level: 1.2 (no media), 1.3.4 (a component cannot lock orientation), 1.3.5 (filter fields
collect no personal data), 1.4.2, 1.4.5, 2.2.1, 2.3 (no audio, images of text, time limits or flashes), 2.5.4
(no motion actuation), 2.4.1, 2.4.2, 2.4.5, 3.1, 3.2.3, 3.2.4, 3.2.6 (page-level, the consumer's), 2.4.4 (links are the
consumer's snippets), 3.3.4, 3.3.7, 3.3.8 (no submissions or authentication). AAA criteria are not claimed.

### 4.4 Security (S)
**The strict policy** (one definition): `default-src 'self'; script-src 'self'; style-src 'self'`, with no
`'unsafe-inline'`, no `'unsafe-eval'`, no `style-src-attr` allowance, and no nonce needed by the component. A consumer
may add nonces for its own scripts. A framework's own markup may need an allowance of its own (SvelteKit's route
announcer does, PRD-W8); that allowance is the consumer's, never the component's, and the component and the site run
under the strict policy as defined.

#### PRD-S1

Client-rendered (the site, without nonces) and server-rendered (the consumer project, under the policy of PRD-W8: the
strict policy, SvelteKit's nonces and the one allowance for SvelteKit's route announcer): 0 `securitypolicyviolation`
events on every page, after its first load and after a client-side navigation, in Chromium, Firefox and WebKit, recorded
by a listener script loaded before the bundle; the consumer project's server HTML holds 0 `style=` attributes; the
component injects no `style`, `link` or `script`; its build holds no `eval`, `new Function` or string timers. The
stylesheet is a static same-origin file allowed by `style-src 'self'`; neither the component nor the stylesheet needs a
nonce, a hash or `'unsafe-inline'`; PRD-T11's hosts run under the policy with 0 violations.

- **Reason:** A static `style="..."` raises a report (MEASURED, Chromium), and server-rendered HTML can carry style
  attributes (INFERRED). The stylesheet route held under the policy (MEASURED 2026-11-18 in Chromium on the seed table:
  0 violations on 56 pages, while the canary caught 2).
- **Priority:** must

#### PRD-S2

Every given text renders as text; the source has no raw-HTML path.

- **Reason:** Values may hold anything.
- **Priority:** must

#### PRD-S3

The component and the local data source make no network request; the connection helper makes none except through the
application's `send`; none of them sets a cookie, uses web storage or starts a download.

- **Reason:** Data and its destinations are the consumer's.
- **Priority:** must

#### PRD-S4

Error messages never contain row values.

- **Reason:** Messages reach screenshots and logs.
- **Priority:** must

#### PRD-S5

Supply chain: no runtime dependency besides the Svelte peer, the connection helper and the local data source included
(they are part of the package); an exception is the owner's decision, taken on a library-first evaluation that shows
building it ourselves would cost many times the effort of a well-vetted library and add a lasting maintenance burden,
and it is recorded with the library's licence, size and supply-chain exposure; development dependencies locked, installs
frozen, install scripts off except an allow-list; Dependabot alerts, security updates and grouped version updates for
npm and GitHub Actions with a cooldown; dependency review on every pull request; actions pinned by commit SHA; secret
scanning with push protection; workflow tokens read-only by default. zizmor checks that actions are pinned by commit
SHA, that every Dependabot entry has a cooldown and that job permissions are no wider than needed; the package
manager's own settings refuse unlisted install scripts and frozen-lockfile drift at install; the dependency review runs
on every pull request; container images by digest, the write scopes each job holds, Dependabot's folders and groups
and the review's conditions are held by the review of each change. That installs are frozen is held by the review of
each workflow change; repository settings need an admin credential, which is never stored, so the owner records them
in the release pull request's description (rule 4.0).

- **Reason:** Every dependency and workflow is exposure for every consumer.
- **Priority:** must

#### PRD-S6

Behaviour under Trusted Types enforcement is measured, then claimed or documented as a limit.

- **Reason:** Svelte's template code sets `innerHTML` (READ by an evaluation done before this document).
- **Priority:** should

#### PRD-S7

Publishing, in this order (npm facts READ, docs.npmjs.com trusted publishers, 2026-11-17).

(1) The owner publishes the placeholder `@coding_doc/sveltedt@0.0.0` by hand from the account `coding_doc`, with
`--access public` (a scoped package is otherwise restricted): a trusted publisher is configured in the settings of a
package that exists (READ, docs.npmjs.com trusted-publishers, 2026-12-03). It stays on `latest` until the first real
release replaces it. Right after, on that package, the owner turns on "Require two-factor authentication and disallow
tokens" and revokes any token of `coding_doc`: trusted publishers "will continue to work normally, as they use OIDC
tokens" (READ, same page). From `coding_doc`, a maintainer of it, the owner deprecates every version of the earlier
placeholder `@hniedner/sveltedt` (`0.0.0-stage` and `0.0.0`, published by hand on 2026-11-17, MEASURED by `npm
view`) with a message that points to `@coding_doc/sveltedt`, and turns on the same setting there, so nobody can publish
to it with a token.

(2) The release workflow is merged: GitHub-hosted runner, npm CLI 11.5.1+, Node 22.14.0+, `repository.url` matching the
repo exactly, the workflow file name recorded exactly (both case-sensitive).

(3) The owner configures the trusted publisher on npmjs.com with "Allow npm dist-tag" left off (its default, READ): the
workflow runs only `npm publish`, with `--tag rehearsal` for the rehearsal, and a publish without `--tag` sets `latest`
itself (READ, docs.npmjs.com npm-dist-tag), which moves it off the placeholder. For the same reason the workflow passes
`--tag` for every prerelease version, and the review of each workflow change holds the publish step to its reviewed
text (which passes `--tag` for a prerelease) and refuses any other line of a workflow step or of the manifest's scripts
that names npm, pnpm or yarn with a registry command. The npm docs do not say whether `--tag` at publish needs the dist-tag option (INFERRED
that it does not). If the rehearsal publish is refused for lack of it, or because a value of the configuration does not
match, the configuration is deleted and recreated with the option on or the value corrected (npm CLI 11.21.0+ for the
option, READ), the 2-day window starts again (INFERRED: a refused publish does not bind the configuration), and the
release pull request's description says so. npm does not validate the configuration on save. Its "Environment name" is
set to `npm`, the `environment` of the workflow's publish job (READ: "All fields are case-sensitive and must be
exact"): npm lists the field as optional for deployment protection and recommends environments for approval
requirements (READ, docs.npmjs.com trusted-publishers, 2026-12-03), but does not say what a blank field allows.
INFERRED: blank, npm would accept a run of a workflow file of that name that declares no environment, on any branch or
tag; the owner's approval and the `v*` rule bind only a job that declares the `npm` environment, so that run would
publish past both.

(4) Within 2 days the workflow publishes the rehearsal `0.1.0-rehearsal.0` under the dist-tag `rehearsal`; that first
publish validates and binds the configuration, which otherwise expires, cannot be edited, and must be deleted and
recreated. The rehearsal is a prerelease, not a release: it proves the publishing path only,
`npm install @coding_doc/sveltedt` never selects it, so the release duties (A5 protocol, G1 release coverage, criteria of
section 6) do not apply to it.

(5) The owner checks that "Require two-factor authentication and disallow tokens" is still on (set in step (1)) and that
no token exists. From then on every release, except a break-glass, is published only by the release workflow, with
provenance (automatic for a public repo and package).

**Releases start from a release pull request (owner, 2026-12-11, amending the rule of 2026-11-17; Changesets, owner,
2026-12-17):** shipped changes accumulate on `main`, which stays releasable after every merge. A release starts when,
after CI has passed on a push to `main`, `package.json`'s version has no tag yet; a release pull request sets that
version with Changesets (`changeset version`), which writes its `CHANGELOG.md` section from the pull requests'
changesets. The release workflow then creates the version tag `v<version>` and the GitHub release with the release
notes below; it pushes no commit to `main`. The publish happens in a workflow run on that version tag, never in a run on `main`, and publishes the build of
that tag. Its publish job runs in
the `npm` environment, which admits only `v*` tags and has the owner as required reviewer, and waits for the owner's
approval: a release whose preview the owner reviews (below) only after his acceptance. Versions stay at 0.x until the
owner decides on 1.0. Changesets computes the version (owner, 2026-12-17); the release workflow runs only `npm publish`
(with `--tag` for a prerelease) and moves no dist-tag. The workflow files
reference no npm token (a one-line CI check); the npm setting is recorded in the release pull request's description.

**Release notes (owner, 2026-11-25; Changesets, owner, 2026-12-17):** every release's notes are its `CHANGELOG.md`
section, written from the changesets of its pull requests: what changed for adopters, the upgrade impact (breaking or
not, and the steps an adopter takes) and the fixed vulnerabilities with their advisory or CVE ids, each written in the
pull request that causes it; a lead paragraph, written by the release pull request, opens the section when one is
useful. The release's evidence (the accessibility reviews of section 4.3, and the screen-reader runs when there are any)
is in the release pull request's description, which the owner reads before the merge. A release whose version has no
`CHANGELOG.md` section is not tagged: the release workflow stops before it creates the tag.

**Break-glass:** if the workflow cannot publish and a security fix cannot wait, the owner publishes by hand with
two-factor authentication (the setting "only affects traditional token authentication", and under it maintainers publish
interactively with a two-factor prompt; READ by a review of an earlier draft, docs.npmjs.com trusted-publishers and
requiring-2fa-for-package-publishing-and-settings-modification). That version has no provenance; its release pull
request's description says "manual, no provenance" and why; it is the one exception criterion 7 names, and the next
version goes through the workflow.

**Owner review of a release (owner, 2026-11-22; amended 2026-12-08):** the test site built from the release candidate
runs as a preview with a "New in this release" page that lists each new feature and links to its example. The owner
reviews it only when his review could change something: a decision that is not clear-cut, a fact that cannot be
ascertained without him, or a tiebreak, for a fix release as for any other. He is then told the address, the version
and the list, the publish waits for his acceptance, and a finding from his test is fixed and the preview shown again.
When the answer is clear, the maintainer and the advisor agree and there is no reasonable doubt, the release proceeds
without his review. The `npm` environment's required-reviewer approval stays his.

- **Reason:** Consumers can verify every real release; the manual steps are named and recorded.
- **Priority:** must

### 4.5 Theming (T), internationalisation (I), performance (P), browsers (E)
PRD-T12 is not used: the optional precompiled stylesheet of an earlier draft is the one stylesheet of PRD-T3.

#### PRD-T1

Every colour value in any declaration, gradients and shorthands included, reads a prefixed custom property (`--sdt-*`)
with a fallback that is a CSS system colour, or a `color-mix()` whose operands are each a system colour or `transparent`
(the scan checks each operand), except the keywords `inherit`, `currentColor` and `transparent`, a zero-width border,
and declarations inside `@media (forced-colors: active)`, which use system colours directly (PRD-A8); a static scan by
value with a canary file checks it, and the canary includes a gradient.

- **Reason:** Prefixed names cannot collide with an application's tokens; custom properties are the stable theming
  surface (AG Grid keeps only these stable, FETCHED 2026-11-18). A probe of 2026-11-18 on the seed table (PRD-T3), in
  Chromium, found its stylesheet already using `inherit` and a zero-width solid border (READ). A mix of system colours
  gives the light rules and stripes of PRD-T17 with no token and still follows the user's colour scheme; forced colours
  replace it like any other colour (INFERRED). `color-mix()` is in every browser of PRD-E1's floor (Chrome 111, Firefox
  113, Safari 16.2; INFERRED from release notes, checked when the spec stated it).
- **Priority:** must

#### PRD-T2

With the stylesheet and no `--sdt-*` defined: the header is opaque over rows, text is readable, focus is visible, axe
finds 0 serious or critical.

- **Reason:** The fallbacks make "usable without tokens" true.
- **Priority:** must

#### PRD-T3

Exactly one stylesheet ships, on its own export path (PRD-K2), as a static, unlayered file; the docs give one import
line for an application without Tailwind and the layered import for a Tailwind 4 application (`@import "tailwindcss";`
then the package's stylesheet with `layer(components)`: MEASURED 2026-11-18 for a relative file, in Chromium, in a probe
of 2026-11-18 on the seed table (a table, caption, rows and cells only: no sticky header, focus ring, variants, controls
or dialogs); the package specifier through `exports` (`style` and `default` conditions) resolved in a probe of packed
stubs with Vite and Tailwind 4 (MEASURED 2026-11-18), on which the spec named it, and the consumer project proves it
(CON-10)).

- **Reason:** One file for every application; unlayered so an unlayered element-level reset cannot undo it (MEASURED
  2026-11-18, Chromium, seed table: the unlayered file held under Bootstrap 5.3's unlayered reboot, a layered copy of it
  failed there); layered in a Tailwind application so its utilities restyle the table without `!` (MEASURED likewise).
- **Priority:** must

#### PRD-T4

The docs and the site ship an example token set, light and dark, that also gives selected and sorted-column values and,
for each variant that ships, its stripe, hover and size values, and meets 1.4.3 and 1.4.11 for every pair named in
section 4.3.

- **Reason:** A1 is claimed with it.
- **Priority:** must

#### PRD-T5

A `density` prop, `"normal"` (default) or `"compact"`; compact lowers cell padding only, through its own padding tokens
(PRD-T9). It never shrinks a pointer target below 24 by 24 CSS px and never sets a fixed height.

- **Reason:** DataTables' `compact` (FETCHED 2026-11-18, the DataTables 3.1.5 styling classes).
- **Priority:** should

#### PRD-T6

Boolean props `striped` and `hover`, true by default, and `cellBorders`, false by default: alternate surface on data
rows (a message row such as the empty or loading text is not counted), a row surface under a pointer where the device
can hover, borders between all cells. Stylesheet only; stripe and hover are painted on each body cell, so a sticky
cell's opaque surface shows them. Each colour reads a token (PRD-T1). Under forced colours they may vanish; selection,
sort and focus keep their own non-colour marks (PRD-A8).

- **Reason:** DataTables' `stripe`, `hover`, `cell-border` (FETCHED 2026-11-18, the DataTables 3.1.5 styling classes).
  `striped` and `hover` are on by default because DataTables' examples use its `display` class, the look the owner
  approved on 2026-12-05 (PRD-T17); `cellBorders` stays off, as in DataTables. STATE-03 puts the empty text in a
  body row, so the stripe must not count it. It was a should until PRD-T17's default look needed `striped` and
  `hover`; `cellBorders`, stylesheet only, ships with them.
- **Priority:** must

#### PRD-T7

A column definition takes `class`, a string; it lands, unchanged, on that column's header cell, each of its body cells
and its footer cell.

- **Reason:** DataTables' `columns.className` (FETCHED 2026-11-18). Every surveyed grid has class hooks and DataTables
  users rely on them; the owner's instruction is to match DataTables in everything that matters (owner, 2026-11-18).
- **Priority:** must

#### PRD-T8

`rowClass({ row })` returns a string for that body row's `tr`; `cellClass({ row, column })` for that body cell's `td`,
`column` being the column definition with its `id`, the same object a `cell` snippet gets; each is called for each
rendered row or cell and again when reactive state it reads changes; a changed row is a new row object; an empty
string adds nothing; strings pass unchanged.

- **Reason:** DataTables' `createdRow`, `createdCell` (FETCHED 2026-11-18); classes only (DEP-36). Every surveyed grid
  has class hooks and DataTables users rely on them; the owner's instruction is to match DataTables in everything that
  matters (owner, 2026-11-18).
- **Priority:** must

#### PRD-T9

Size tokens, for the cells and named parts only: cell padding (inline and block, one pair per density), minimum row
height, header and body font size, corner radius of the region's outer border, buttons and filter fields, sort-mark
size, header vertical alignment, input padding. Font sizes inherit by default (the table takes the container's font
size) and the font-size tokens accept any length; padding stays in `rem`. Each length token's declaration reads a
`--sdt-*` property with a fallback in `rem`, except the font sizes, whose fallback is `inherit`; vertical alignment
takes keyword values, so the rem-fallback scan covers only length tokens (a static scan with a canary, which also fails
a font-size fallback other than `inherit`). Row height is a minimum. The colour tokens that match DataTables'
(selected-row surface and text, header hover outline, the progress indicator) fall under PRD-T1. All join the token
table.

- **Reason:** What grids expose beside colour (FETCHED 2026-11-18); the selected-row, header-hover and small size tokens
  match DataTables' `--dt-*` variables (FETCHED 2026-11-18, the DataTables 3.1.5 stylesheet). `rem` keeps 1.4.4; a
  minimum keeps A11; font sizes inherit because PRD-T11's font inheritance is a must.
- **Priority:** should

#### PRD-T10

Every shipped variant meets A1's claims with the example tokens and with none, and stays inside the P2 and P3 budgets,
proven by the views of section 4.3.

- **Reason:** The claim covers what ships (PRD-D3).
- **Priority:** must

#### PRD-T11

(a) Host independence: in Chromium, Firefox and WebKit, on three hosts, each a separate page load sharing no CSS, in the
order PRD-D9 advises (framework or reset first, then the stylesheet, then the application's own rules): none (only the
stylesheet), Bootstrap 5.3 loaded unlayered first, then the stylesheet, then the application's own rules, and a Tailwind
4 application with Preflight importing it as PRD-T3 says; every element the full table renders (the table and its parts,
the controls, fields, sort marks, the chooser and dialogs, the pager, the progress indicator) has, for a named set of
properties (box model, `display`, `position`, `box-sizing`, the visually-hidden rule's properties, `appearance`, font
inheritance, `border-collapse`, `caption-side`, `text-align`), the values of a literal table its tests state; the hidden
caption measures at most 1 by 1 CSS px on all three (as CON-10).

(b) Overrides: on every host, an application rule of a class and an element on a body cell (`.app td { padding: 4px }`)
overrides the stylesheet; on the Tailwind host, a utility on a wrapper (`[&_td]:p-2`) overrides it without `!`. The test
lands with the first stylesheet commit; at the end of the walking-skeleton milestone (the plan's first build milestone)
it is run on the then table as the owner's checkpoint, and the result goes to him with figures. The reverse order is
measured at spec time and recorded as supported or as a stated limit.

- **Reason:** MEASURED 2026-11-18 in Chromium on the seed table against a reference built with Tailwind and Preflight:
  holds on all three hosts; the full table is not measured, so the promise is a test on every change and a checkpoint,
  not a claim. A literal table makes the "none" host able to fail.
- **Priority:** must

#### PRD-T13

A boolean prop `orderColumn`, false by default, paints the body cells of the sorted columns by rank (lead, second, third
and later) from tokens.

- **Reason:** Part of DataTables' default `display` (FETCHED 2026-11-18, the DataTables 3.1.5 styling classes); ranks
  are known (PRD-B5).
- **Priority:** must

#### PRD-T14

A column definition takes `align`, `"start"` (default), `"center"` or `"end"`, applied to its header, body and footer
cells, the sort mark sitting at the same inline edge as the header text; and `headerClass`, a string landing on its
header cell only, after `class`.

- **Reason:** DataTables' `dt-left/center/right` and `dt-head-*` / `dt-body-*` (FETCHED 2026-11-18, the DataTables 3.1.5
  styling classes). Logical values keep right-to-left (PRD-I3).
- **Priority:** must

#### PRD-T15

The component adds no `<style>` element, its `.svelte` files hold no `<style>` block, and every class it writes is `sdt`
or starts with `sdt-`, or comes from a hook prop (PRD-T7, PRD-T8, PRD-T14); a static scan with a canary checks the
source and the built package.

- **Reason:** A `<style>` block is compiled by the application's Svelte settings and, when injected, breaks the strict
  policy (INFERRED); one prefix keeps the component's classes from colliding with an application's or a framework's.
- **Priority:** must

#### PRD-T16

No selector in the stylesheet has a specificity above one class (0,1,0), counted without a pseudo-element (so
`.sdt-x::after` counts as one class), and no declaration uses `!important`; parts beyond the one class (a variant, a
state, a structural position) sit inside `:where()`; a static check with a canary computes every selector's specificity
and fails on an `!important`.

- **Reason:** So an application's unlayered plain rule of a class and an element (0,1,1) wins in any load order, and a
  single-class hook rule wins when the application's CSS loads after the stylesheet (PRD-D9). The stylesheet of a probe
  of 2026-11-18 on the seed table, in Chromium, already broke it (`.sdt-body > .sdt-row:not(:last-child)`, 0,3,0, READ).
  Practice: `:where()` keeps shipped CSS overridable (Web Awesome, Open Props, FETCHED 2026-11-18); no source documents
  a one-class cap (our rule, INFERRED). An `!important` in the shipped sheet would beat the application's overrides;
  practice: stylelint's core rule `declaration-no-important` (FETCHED 2026-11-18,
  https://stylelint.io/user-guide/rules/declaration-no-important).
- **Priority:** must

#### PRD-T17

With the stylesheet alone and no `--sdt-*` defined, the table and the pager have a finished look, in the manner of
DataTables' default stylesheet and its zero-configuration example:
- the table is at least as wide as its region; a table wider than the region still scrolls it (section 5.1);
- rows are striped and show a surface under the pointer (PRD-T6), with light dividers and a stronger rule below the
  header and below the last row;
- the header reads as a header: bold labels, a lower rule with more contrast than a row divider, and space between a
  label, its sort mark, its filter button and its grip;
- the sort mark is DataTables' pair of stacked triangles, right after the label. A column that is not sorted shows both,
  muted (3:1 against the surface, section 4.3). In an order of one column, the sorted column shows both, its
  direction's triangle full and the other muted, and no rank. In an order of more than one column, each sorted column
  shows only its direction's triangle, full, and its rank (1 for the lead column) in the place of the missing one:
  below the upward triangle, above the downward one;
- the filter button shows its icon without a border, which appears under the pointer and on focus;
- the line above the table holds the rows-per-page select at its start where the application places it there (PRD-B9)
  and the search field and the table's buttons at its end; the pager's line holds the information at its start and the
  page buttons at its end; each line wraps at a narrow width instead of overflowing;
- the page buttons share one minimum size and have space between them, and only the current page has a border.

Every declaration keeps PRD-T1, PRD-T2 (the floor), PRD-T6 (`striped` and `hover` on by default, `cellBorders` off; a
variant turned on paints its stripe, hover or borders, and one turned off paints none), PRD-T11 (the layout values join
its literal table, equal on its three hosts), PRD-T16 and PRD-A1. The README's image is taken by
`scripts/readme-screenshot.ts` with the example token set (PRD-T4), not with a test page's class hooks.

Proof: each point has a measured value, tested in a real browser in three engines; the owner approved the
look on a mock on 2026-12-05 and accepts it as a whole when he reviews a release preview (PRD-S7).

- **Reason:** The owner, 2026-12-05: "I would expect that we have some default styling that could be used out of the
  box." A DataTables user gets a finished look from its default stylesheet (FETCHED 2026-12-05, DataTables 3.1.5
  `dataTables.dataTables.css`: the table at `width: 100%`; bold header cells over a bottom border darker than the
  body's; control rows laid out by flexbox with 1em between controls; paging buttons with padding and a minimum width,
  a border only on the current page; on every orderable column both sort arrows at opacity 0.125, the current one at
  0.65; seen on its home page and its zero-configuration example the same day). Two points are SvelteDT's own: lines
  that wrap where DataTables stacks its control rows below 768px, and a muted sort mark that keeps the 3:1 of section
  4.3 rather than an opacity of 0.125 (INFERRED). "Usable without tokens" (PRD-T2) is not a finished look.
- **Priority:** must

#### PRD-I1

Every fixed word, announcement and accessible name is a prop with an English default; the defaults are public API
(PRD-K3).

- **Reason:** Consumers translate without forking.
- **Priority:** must

#### PRD-I2

Counts and numbers go through consumer-replaceable functions (plural rules, numerals).

- **Reason:** "1 row" and "2 rows" differ by language.
- **Priority:** must

#### PRD-I3

Correct under `dir="rtl"`: sticky columns at the inline start, arrow keys and move buttons follow reading direction.

- **Reason:** Logical properties are cheap at the start (INFERRED).
- **Priority:** must

#### PRD-P1

Every given row renders, up to 1000, with no virtualisation.

- **Reason:** Find-in-page and table navigation need the rows.
- **Priority:** must

#### PRD-P2

Reference: a GitHub-hosted standard Linux runner (4 CPU, 16 GB, READ), Playwright's pinned Chromium, no throttle, a page
of 1000 rows x 15 columns with selection, the shipped stylesheet and the example token set; 30 runs; the median of
mount, page swap (new rows to the painted frame that shows them, under PRD-P6 the frame with the first part) and one
selection change (press to painted frame).

**Targets, confirmed by the owner ("Confirm", owner 2026-12-08, with the budgets of record 016):** page swap 200 ms
(INP "good" threshold, READ web.dev); selection change 70 ms (owner, 2026-12-08: the measured budget; the press costs
about 2 ms of script and 8 ms of paint, the rest is the frame wait, which no component change removed, #709; it
replaced 50 ms, RAIL's "process input within 50 ms"); mount 500 ms (INP's "needs improvement" upper bound, used as an
INFERRED target since no standard covers a component mount).

**Budgets (test-first exception, owner-visible):** no SvelteDT table existed when the P2 statements were written, so the
statements carried the targets, and the budgets are fixed once, from SvelteDT's own first implementation that can run
the full scenario on that runner class: the median of 30 runs x 1.5, rounded up to 50 ms (mount, page swap) or 10 ms
(selection change), recorded with the runner image and Chromium versions in `docs/decisions/`. The P2 tests asserted the
targets until that record existed (decision 016) and assert the budgets since. The budgets are calibrated on no table
other than SvelteDT's own. If a budget exceeds its target (mount 500 ms, page swap 200 ms, selection change 70 ms),
work stops and goes to the owner.

**Planted slowdowns, one per measured action:** site views add busy work equal to that action's budget to the first
render of the cells (mount), to the rendering of new rows (page swap) and to the selection callback that reruns on a
selection change (selection); each must turn its test red.

**Recalibration** happens, and is recorded, when the runner image's major version, Playwright's Chromium major or
Svelte's minor changes; budgets change only through that record. The pager does no work per page.

- **Reason:** Laptop figures (16 cores, no CSS, auto layout: 140 ms, 124-148 ms, 4 ms; 471 ms and 477-612 ms at 4x
  throttle, MEASURED) do not transfer; a median of 30 is stable where a 90th percentile of 10 is the maximum.
- **Priority:** must

#### PRD-P3

Size (KB = 1,000 bytes): at most 37 KB min+gz for a probe entry importing the table and the pager, built by the repo's
Vite in production mode, all emitted JS (every chunk, eager and lazy) gzipped at level 9, Svelte runtime share included.
The stylesheet, minified by Lightning CSS, is at most 4,000 bytes gzip. size-limit checks both in CI and prints each
figure beside its budget; a breach stops work and goes to the owner. Vite and Lightning CSS are exact development
dependencies, so an upgrade comes in a pull request whose size figures show its effect.

- **Reason:** A prototype without chooser, order, resize and skip link measured 26.1 KB the same way (MEASURED); 32 KB
  was INFERRED to fit. Raised to 35 KB by the owner on 2026-12-07: the 0.5.0 candidate measured 31,573 B (427 B left;
  Svelte's runtime about 16.9 KB of it, the probe less its `svelte`-external build); progressive population (PRD-P6)
  added 268 B in a local probe (MEASURED), and the other 1.0 musts still without code are estimated at 800 to 2,050 B
  more (INFERRED), which leaves about 1.1 KB at the upper estimate, room for a change in Svelte's runtime, which this
  budget does not pin. Raised to 37 KB by the owner on 2026-12-08: sticky columns (#703) measured 35,396 B, 460 B over
  the sticky header's 34,936 B (MEASURED), and keeping focus clear of the sticky parts (#704) measured 35,976 B, 580 B
  more, which leaves 1,024 B (MEASURED). A breach stops work and goes to the owner, never a silent raise.
  The stylesheet's budget is held
  on the minified file, as DataTables' figures below are and as an application's production build serves an imported
  stylesheet (INFERRED; an application that links the file without a build serves the shipped figure, which stays in the
  report). It replaced 8,000 B on the file as shipped, by the owner on 2026-12-07: the file then measured 7,621 B gzip
  as shipped, about 72 % of it comments and whitespace, and 2,127 B minified (MEASURED), so the old budget grew with the
  comments rather than the rules. 4,000 B is set with the token surface unfinished: the stylesheet at 1.0 is estimated
  at 2,600 to 3,200 B minified (INFERRED from PRD-T9's size tokens, the tokens the styling examples of PRD-W10 add, and
  the forced-colours, right-to-left and sticky rules then still to come); it may be tightened once 1.0's stylesheet is
  measured, without a stop. For comparison, DataTables 2.3.2 core plus Select, FixedHeader, FixedColumns, ColReorder and
  Buttons, each minified file gzipped at level 9 and summed: 7,685 B; the same CSS as one file: 6,491 B (MEASURED
  2026-11-18); size-limit's `@size-limit/file` checks a CSS file with gzip (FETCHED 2026-11-18). The method follows the
  practice of libraries that enforce a size budget: a hard limit on a tree-shaken probe (size-limit in TanStack Table
  and Query and in nanostores), Solid's own script with an exactly pinned bundler, Lit's own script; Vue reports
  minified, gzip and brotli sizes (FETCHED 2026-11-18; the sources go into a decision record when the size check is
  built).
- **Priority:** must

#### PRD-P4

With 10,000 rows of the site's seeded dataset (PRD-W3's generator at that count, its 16 columns, the shipped stylesheet
and the example token set) on the P2 reference runner, with pages of 1000 rows as P2: a page change on an unchanged sort
and filter within P2's page-swap budget, measured from the press to the frame P2 names (no request is sent; the same
budget, the slice is inside it); a new sort or a new filter within 500 ms, from the press to the painted frame as P2
measures a selection change (target, confirmed by the owner; INP's "needs improvement" upper bound, as P2 uses for
mount); budgets fixed from the first implementation as P2 fixes them, and a budget over its target stops work and goes
to the owner; a planted slowdown per measured action must turn its test red. The same actions at 100,000 rows are
measured and published in the documentation as beyond the recommended size, with no budget. The local data source keeps
no copy of a row, a cell value or a text after a query returns, and its reactive wrapper keeps the rows as given, never
deeply reactive (as PRD-B20): beside the rows, the current page and the query it keeps only typed integer arrays
(Int32Array, 4 bytes per element): one rank per row for each column sorted so far, the sorted order of all rows and the
positions of the filtered rows, so what it adds is at most 4 bytes per row times (the number of columns sorted so far +
2), however many queries have run; it builds search text per search and keeps none. This is tested in the pinned
Chromium on the reactive wrapper, held alive: sort by three named columns, filter two columns, then change sort and
filters twelve times among those columns; after each step the heap is read after forced collection until two readings
agree (the test fails if the readings do not settle or the heap figure lacks the array storage); the growth per row
between 10,000 and 100,000 rows, the median of five runs, must stay within the formula, with the filtered positions
counted at the filtered row count, plus a tolerance below 4 bytes per row fixed from a calibration run on the CI runner,
and must not grow with the number of query changes. Planted faults turn it red: one cached text column, one extra kept
order; a unit test checks that each kept list is an Int32Array. There is no limit at run time. The peak while ranking (a
multiple of the rows, not kept) is measured and published, not budgeted. The documentation publishes, for the site's
dataset at 10,000 and 100,000 rows, the rows' own megabytes, their size as JSON, the cell count and the source's added
megabytes; the table is for that dataset, and an application's own JSON size is a guide to it, not a limit.

- **Reason:** Client-side processing is budgeted at 10,000 rows, the upper end of the size DataTables advises it for
  (the DataTables manual: client-side under about 10,000 rows, 10,000 to 100,000 a "grey area", server-side above
  100,000, READ datatables.net/manual/data); the grey area is measured at 100,000 and published, not promised. A browser
  tab holding every row should hold them once; what the source adds must be small, fixed and tested, or the client-side
  path loses its point on modest devices (Int32Array: 4 bytes per element by ECMA-262, READ, and MEASURED 2026-11-18 in
  Chromium and Node; a natural search-text cache measured 1.6 to 4.3 times the rows' own size in Chromium on a laptop,
  while search alone took 11 to 26 ms there, a part of the 500 ms that P4's test decides); an application's own data
  size, not its row count, is the better guide to how much memory the table needs.
- **Priority:** must

#### PRD-P5

Each further export path has a size budget on the P3 probe with that path imported, measured as PRD-P3 measures its
probe (Svelte runtime included): P3's budget plus 8 KB, so 45 KB min+gz, for the connection helper, the local data source
and its query helpers (INFERRED to fit; a breach stops work and goes to the owner).

- **Reason:** Importing a data source must not cost the table's budget.
- **Priority:** must

#### PRD-P6

On a page rendered in the browser, when more than 250 rows with new ids come at once, they are added to the document in
parts: rows already in the document stay (PRD-B1), the first part shows before the rest, and once population ends every
given row is present (PRD-P1); 250 or fewer new rows show at once; a page rendered on the server holds all its rows.

- **Reason:** Owner, 2026-11-17: progressive population for larger pages on slow devices. MEASURED 2026-11-17 in a probe
  (plain table, 15 columns, Svelte 5.57.3, Chromium, 4x CPU throttle): 1000 rows at once took 215 ms to the first
  painted frame with a 175 ms long task in every run; 250 rows at once 53 ms; 1000 rows in parts showed the first part
  in 22 to 52 ms. The part size and the scheduling were chosen at spec time by a probe (decision 015).
- **Priority:** must

#### PRD-E1

Support: Chrome and Edge 114+, Firefox 128+, Safari 17+. CI tests Playwright's Chromium, Firefox and WebKit pinned by
the lockfile, versions recorded per release; CI also runs the browser specs in WebKit on a macOS runner (#181), the
version recorded per run; Chrome and Edge share Chromium's engine and are not run on their own;
WebKit stands for Safari, which Playwright cannot drive; the support statement says both; `eslint-plugin-compat` with
that floor flags JavaScript APIs above it. The stylesheet uses no CSS nesting and
no feature above the floor, except inside an `@supports` block whose behaviour below it is stated and tested in a real
browser (owner, 2026-12-03, for the filter dialog's placement by anchor positioning), checked statically; a canary file
using a feature above the floor outside `@supports` and a nested rule must turn the check red (the check is
`@eslint/css`'s `use-baseline` rule in `eslint.css.config.mjs`; `scripts/stylesheet.test.ts`'s floor rows are the
canary that proves it). The support statement says the floor versions are covered by those checks
only. Raising the floor is a major release.

- **Reason:** Claim only what is proven, and say how. The floor is the Popover API's, which the filter dialogs and the
  column chooser use (Chrome 114, Firefox 125, Safari 17, FETCHED 2026-11-19, MDN); the owner raised it on 2026-11-19
  from Chrome and Edge 111 and Safari 16.4. The stylesheet's features need less (custom properties, system colours,
  `:focus-visible`, logical properties, sticky table cells, `:where()`, `forced-colors`, `prefers-reduced-motion`: at
  most about Chrome 89, Firefox 89, Safari 16, FETCHED 2026-11-18; `color-mix()` of PRD-T1: Chrome 111, Firefox 113,
  Safari 16.2, INFERRED; `forced-colors` per browser INFERRED); Svelte 5 needs
  Chrome 87, Firefox 83, Safari 14 (FETCHED likewise); a Tailwind 4 application needs 111, 128 and 16.4 (FETCHED
  likewise); lowering the floor later is not breaking while raising it is (PRD-K3).
- **Priority:** must

#### PRD-E2

Touch works in emulated iOS Safari and Android Chrome.

- **Reason:** Phones and tablets read tables (INFERRED).
- **Priority:** should

### 4.6 Packaging (K), engineering (G), documentation (D), licence (L)

#### PRD-K1

Svelte 5 runes; generic over the row type; callback props and snippets; no `any` in exported types. An API reference
of every export is generated from the packed declarations and checked in; CI fails when it differs from the generated
one. The `--sdt-*` tokens are listed in the styling guide's token table, which a test holds equal to the names the
stylesheet reads. The public classes (PRD-K3) are listed in the styling guide and held on their elements by a test, so
a renamed class fails it. A default word cannot change unnoticed: the component's tests find its controls by those
words.

- **Reason:** The public interface is the product.
- **Priority:** must

#### PRD-K2

Built with `svelte-package`; `exports`: the root and every path that holds Svelte code carry `types` and `svelte`
conditions (READ); a path that holds no Svelte code (the local data source's query function, PRD-B21) carries `types`
and `default` (READ, svelte.dev/docs/kit/packaging: a library that exports no Svelte components may use `default` in
place of `svelte`), because plain Node, which runs the site's server, resolves no `svelte` condition (MEASURED:
`ERR_PACKAGE_PATH_NOT_EXPORTED` for a subpath with only `types` and `svelte`); the `svelte` peer floor is the lowest 5.x
that CI runs and that provides per-instance ids stable across hydration: 5.59.2 (owner, 2026-12-15), the first release
past every Svelte advisory known that day, both fixed in 5.59.2 (READ, the advisories of `sveltejs/svelte`; not yet
in GitHub's advisory database, so `pnpm audit` does not report them), and above 5.57.1, the lowest that SvelteKit
3.4.0 accepts (MEASURED: with 5.20.0 its build stops on a missing `parseCss`); the stylesheet has its own export path `./styles.css` with the conditions `style` and `default` (the `style`
condition is INFERRED, probed in the consumer project before the spec named it) and no `types`: the rule for a path with
no Svelte code applies to JavaScript paths; `package.json` has no `sideEffects` field, so a bundler keeps a bare
import of the stylesheet (READ 2026-12-05); `publint` passes, and the consumer project's type check
(PRD-W8) passes against the packed package.

- **Reason:** Consumers resolve and type it cleanly.
- **Priority:** must

#### PRD-K3

Semver. Breaking: removing an `exports` path or condition (READ); removing or renaming a prop, callback, snippet,
message key or token; changing a payload shape, a default role or a default English accessible name; raising the Svelte
or browser floor; removing or renaming a public class or moving it to another element; removing a documented ARIA state
selector; changing a variant's default or the element a hook lands on. The public classes are nine: `sdt` (the
component's root element), `sdt-table` (the `table`), `sdt-head-row` (the header row), `sdt-th` (every header cell),
`sdt-row` (every body data row), `sdt-cell` (every body cell), `sdt-pager` (the pager's `nav`), `sdt-control` (the
header and body cells of the selection column and the details column) and `sdt-box` (the label around each row's
selection box and around the header box). For state, these ARIA
attributes are documented as stable selectors instead of state classes: `aria-sort` on the lead sorted header (PRD-A2),
`aria-busy` on the table while loading (PRD-B15), and `aria-current="page"` on the pager's current numbered place
(guaranteed by this row; PRD-B9). Every other `sdt-*` class is internal, and the docs say so. A change to a token's
fallback value is a minor, named in the release notes. A consumer that passes its own words is untouched by a
default-word change. Deprecation: in a minor, with a documented replacement and a development-only warning; removal
only in the next major. Release notes: the changesets' sentences, the upgrade impact among them (PRD-S7); a separate
upgrade note per major.

- **Reason:** Consumers' tests find controls by role and name. A small listed set of classes is documented API and
  everything else internal, with custom properties as the stable surface (Svelte Flow, DataTables, MUI X; AG Grid warns
  that its classes can change in minor releases; FETCHED 2026-11-18); the stable surface is a token's name, not its
  value, as AG Grid keeps it.
- **Priority:** must

#### PRD-K4

Renders under server-side rendering without browser globals and hydrates without mismatch or warning (proven in the
consumer project, PRD-W8).

- **Reason:** Most Svelte apps render on the server (INFERRED).
- **Priority:** must

#### PRD-G1

Coverage by Vitest with the V8 provider over the component tests: the run fails when `src/` has less than 95 % line
coverage (Vitest's threshold), on every run and so at each release. Branch coverage is reported but has no threshold
until a probe shows the V8 mapping of `.svelte` branches is accurate; mutation (G2) is the stronger proof meanwhile. The
first commit is the baseline. The stylesheet is not a coverage source; its rules are held by the stylesheet's lint rules
and the browser tests.

- **Reason:** A whole-package figure needs a definition.
- **Priority:** must

#### PRD-G2

Mutation by StrykerJS 10.1.1 with the Vitest runner, pinned (MEASURED by a mutation-testing probe done before this
document: mutants in `.ts`, `.svelte.ts` and `.svelte` files under Svelte 5.57.3 and Vitest 5.1.0; the forms it
exercised were a script block, a `class` attribute ternary, an `onclick` arrow and a `{call(...)}` expression; a
spec-time probe added `{#snippet}` bodies and component children, which its node list does not name).

**What it does not mutate (READ, its Svelte parser source, 2026-11-17):** it parses `.svelte` with the legacy AST and
takes markup expressions only from mustache tags (attribute values included), `{#if}`, `{#each}`, `{#await}`, `{#key}`,
`{@const}` and `on:` handlers; directives (`class:`, `style:`, `bind:`, `use:`), `{@render}` and `{@attach}` arguments
and spread attributes are not mutated, and markup takes no disable comment.

**Rules:** (a) component logic lives in `.ts` and `.svelte.ts`; (b) the component uses no `class:`, `style:`, `use:`,
`{@attach}`, spread attributes, or `bind:` other than `bind:this` (static scan), so conditional markup goes through
mutated attribute expressions; (c) each `{@render}` call site and `bind:this` has a component test whose named break
(drop or swap the argument) is applied once at review and recorded; (d) every markup expression has a component test
that kills its mutants; (e) class strings in `.ts` are either asserted by a component test or marked with a disable
comment naming the real-browser test that proves the style, reviewed. Stryker mutates the whole library when started
by hand, before 1.0.0 and when worthwhile (owner, 2026-12-17); the run gates no pull request, uploads its reports, and
each survived or uncovered mutant in them is killed by a test or recorded as equivalent with its reason and reviewed.
Real-browser tests stay outside mutation (the Vitest runner has no browser mode, READ by that probe).

- **Reason:** A test that cannot fail proves nothing; the run's reports claim only what is mutated.
- **Priority:** must

#### PRD-G3

One local command, `pnpm gate`, runs format, lint, types, all tests (real-browser tests in Chromium, Firefox and
WebKit) and coverage, and the size, API reference and description checks (PRD-P3 to P5, PRD-K1, PRD-D2); links are
checked in CI. The time budgets of PRD-P2, which hold only on CI's runner class, are a step of CI's gate, not of the
local command. CI (GitHub Actions on every pull request and on main, required by the main ruleset) runs the same plus
the secret scan; mutation runs by hand (PRD-G2).

- **Reason:** The gate record that counts is the one GitHub writes.
- **Priority:** must

#### PRD-D1

README quick start whose code blocks equal the consumer project's files (docs test); it shows both import lines of
PRD-T3: the one for an application without Tailwind (equal to the plain consumer app's files) and the layered one for a
Tailwind 4 application (equal to the Tailwind consumer app's file).

- **Reason:** Setup is where adoption fails.
- **Priority:** must

#### PRD-D2

API reference generated from the types; the docs test fails if any export, prop, callback, snippet or message key in
the API reference, or any token in the styling guide's token table, lacks a description, and CI's link check fails if a
relative link in the docs does not resolve.

- **Reason:** One source; hand-kept docs drift.
- **Priority:** must

#### PRD-D3

Accessibility statement: the claim, section 4.3, what the consumer must supply (caption, names, `stickyTop` equal to its
app bar, the layout duty of design D (no ancestor of the table clips overflow; no fixed bar at the inline start), no
inline `style` in its own page shell: SvelteKit's default `app.html` wrapper `<div style="display: contents">` raises a
report under the strict policy, so the consumer project uses no wrapper, and one that is wanted gets a class), the
policy allowance for SvelteKit's route announcer (`'unsafe-hashes'`, the hash of the announcer's style and
`'report-sample'` in `style-src-attr`, the last so that a blocked style shows its first characters in the report, a help
and not a proof: Chromium and Firefox fill it, WebKit leaves it empty, MEASURED; how to compute the hash; re-checked on
every Svelte or SvelteKit update, when the consumer project's test turns red with a message pointing here; the
allowance is for an upstream defect and is removed when SvelteKit's route announcer no longer needs an inline style
(tracked in sveltejs/kit#11747; FETCHED 2026-11-18), which W8's control run detects), known limits (the browser floor,
forced colours in WebKit), the latest protocol record.
The claim holds with the shipped stylesheet, its variants, the example token set and none; it does not cover token
values, classes or styles an application supplies.

- **Reason:** An honest claim states its conditions.
- **Priority:** must

#### PRD-D4

Examples are the test site's pages, quoted from its source.

- **Reason:** Tested examples cannot rot.
- **Priority:** must

#### PRD-D5

`SECURITY.md` (private vulnerability reporting, the support promise), `CHANGELOG.md`, whose section of each version is
that GitHub release's notes (PRD-S7), upgrade notes.

- **Reason:** Public-repo duties.
- **Priority:** must

#### PRD-D6

Server implementer guide: intents to queries (zero-based offset, limit, direction words, the order list, filter shapes,
what reset restores, the global search included), dropping out-of-order answers, `busy` and `status` handling, refusal
as the failed state, the cancel intent with an own transport (abort the request and drop its late answer; with an answer
on screen (0 rows included) clear `busy` and return the query to the last answered one without sending; with no answer
on screen (a first load, or after a failure) set `stopped`; pass `onretry` only if you act on it, and with the helper
drop it from the table's props to hide Try again), the local data source's query function (the site's query module), and
a section for projects leaving DataTables: connecting their server-side backend through the connection helper (PRD-B20),
with what each recorded backend sends and expects (PRD-W11), and ajax-datatables-rails, which speaks the 1.10 form in
the bracketed request (FETCHED 2026-11-18), named as expected to work but not recorded.

- **Reason:** The half of the contract the component cannot enforce.
- **Priority:** must

#### PRD-D7

Contributor guide (`CONTRIBUTING.md`): the gate, the test layers, red first, the ids a test names, the mutation
run, synthetic data only. It cites only files in the repo.

- **Reason:** Public contributors cannot read private documents.
- **Priority:** must

#### PRD-D8

Migration guide from DataTables: for every option, event and server parameter in the reference index of the current
DataTables release when the guide is written, its SvelteDT equivalent or the reason there is none, and every entry of
the departure list (`docs/departures.md`, which holds the measured examples) with its reason; the docs test compares the
guide with a checked-in snapshot of that index, which carries DataTables' MIT licence notice, and fails on an entry the
guide does not list; the docs test also fails on a list entry the guide does not have; an open entry of class owner is
the owner's to decide. The snapshot takes names only from a source under an MIT notice, at a named commit. An extension
that has left MIT keeps its last MIT release while that release's names are still the current ones; otherwise, and for
an extension that never had an MIT source, the guide answers the extension once, by its name, with a link to its index
on datatables.net.

- **Reason:** Adoption by projects leaving DataTables is a goal. Names come only from an MIT source because "we do not
  want to jeopardize reusability by restrictive licences creeping in" (owner, 2026-12-08).
- **Priority:** must

#### PRD-D9

Styling guide: the docs list the public classes and the documented ARIA state selectors (PRD-K3), the token table, and
where an application's rule wins. The stylesheet's selectors are at most one class (PRD-T16), so an application's
unlayered rule of a class and an element (0,1,1) wins in any load order (an application whose own CSS sits in cascade
layers imports the stylesheet into a layer below them, as PRD-T3's Tailwind import does, and the docs state the
outcome); a single-class hook rule (0,1,0) ties and wins only when the application's CSS loads after the stylesheet, so
the docs advise importing the stylesheet after any framework or reset, before your own rules, and state both outcomes,
and the consumer project tests a single-class hook in both orders. With the layered import in a Tailwind 4 application
its utilities win, and so does any unlayered CSS of the application or of a third party (`th { text-align: left }` in
its own stylesheet) and a utilities-layer plugin rule such as the typography plugin's `.prose :where(table, th, td)`
when a table sits in prose content; the consumer project's Tailwind host adds an unlayered `th` rule and a `prose`
wrapper, and the docs state the outcome. A hook class styled in an application component's own `<style>` block is scoped
by Svelte and must be written with `:global(...)`; the plain consumer app tests it. SvelteDT sets some properties inline
through CSSOM (the sticky offsets, column widths); these follow props, and no class rule can override
them without `!important`. The safe route for a hook class is setting `--sdt-*` tokens. Hook classes in a Tailwind
application must be complete literals in files its build scans; `@source inline(...)` forces names that are not in
source (FETCHED https://tailwindcss.com/docs/detecting-classes-in-source-files, 2026-11-18). The Tailwind examples are
quoted from the Tailwind consumer app's source, as PRD-D4 does for the site's pages. Each sentence about an INFERRED
outcome is measured before it is written.

- **Reason:** A hook that silently does nothing, or loses to a rule the application did not expect, is the likely first
  support question (INFERRED). The plain rule and the layered utilities winning are MEASURED (2026-11-18, Chromium, seed
  table, padding only); the unlayered and plugin cases are INFERRED from the cascade, and that tokens set by a hook
  class inherit into its row or cell is INFERRED, each proven by a test.
- **Priority:** must

#### PRD-L1

MIT: `LICENSE` with the full text and the line "Copyright (c) 2026 R. Hannes Niedner", `"license": "MIT"` in
`package.json`, and `NOTICE` with the notices of the third-party code that ships.

- **Reason:** Settled by the owner.
- **Priority:** must

### 4.7 The test site and consumer project (W): part of the product
W1-W9 are the minimum needed to prove the musts; the test pages stay very simple beyond that, and the public site (W10) is built from them. They are (a) where the
real-browser tests run, (b) the consumer smoke test from the **packed** package, (c) the docs' live examples.
Where and in what language: section 5.3. What they are not: no users, sign-in, roles or tiers; no real or realistic
personal data; no application code (the ported table is component code, section 7); no persistence (state lives in the
URL), except the consumer project's column-state page, which keeps each visitor's column state on its server under a
cookie (PRD-B33); no export; not a template for a production server.

#### PRD-W1

The site imports SvelteDT only through the package's public exports (static scan).

- **Reason:** It may use only what a consumer can.
- **Priority:** must

#### PRD-W2

The site's JSON endpoints answer the DataTables protocol: the people route applies multi-column sort, a global search,
offset and limit (at most 1000); the routes refuse unknown columns, directions or sizes with an error, and the people
route refuses column filters. The local data source applies column filters on the local-data page and the full page (the
filter pages only show the controls); a server applies a text filter in the consumer project's connection page (CON-19);
the failed state is reachable by the connection page's `?fail` switch. The other states (an empty result, out-of-order
answers, duplicate row ids, an unknown sort key, all columns hidden, totals at the number limits) are not switches of
the site (owner, 2026-12-15).

- **Reason:** The states and refusals the pages need must be reachable in a real browser.
- **Priority:** must

#### PRD-W3

A seeded synthetic dataset of 50,000 rows by 16 columns, generated at start from a fixed seed (the generator takes the
row count, so PRD-P4 can use 10,000 and 100,000), with long unbroken values and markup-looking strings, using reserved
shapes only (fixed synthetic word lists, RFC 2606 example domains, sequence ids), kept so by review.

- **Reason:** 50 pages even at 1000 rows proves server paging; one page cannot fake it.
- **Priority:** must

#### PRD-W4

Every response carries the strict policy as a header; the listener script of S1 loads before the bundle; a canary page
breaks the policy on purpose and the test must see the report; the site has no inline bootstrap.

- **Reason:** Proves the policy and proves the proof can fail.
- **Priority:** must

#### PRD-W5

Page "plain" is the list page (`/`): sort, and the pager with sizes up to 1000 (PRD-P6) and the information line;
filters and column options are shown on their own pages, and with the search box on the local-data page and the full
page (PRD-W6). The site is a Tailwind 4 application: the local-data page imports the stylesheet with the layered import
(PRD-T3), the other pages with the unlayered import; the consumer project holds both forms in their own apps (PRD-W8).

- **Reason:** The common read-only use.
- **Priority:** must

#### PRD-W6

Page "full": selection with a Shift range worked out by the site, chooser, reorder (chooser buttons and the header grip)
and resize (separators and chooser buttons), sticky header and sticky leading columns, cell actions (a link and a menu
in a cell snippet), the `criteria` and actions snippets, a `rowClass` and a `cellClass` rule, child rows, a footer row.

- **Reason:** Exercises every consumer duty.
- **Priority:** must

#### PRD-W7

Views by URL parameter: light, dark, no tokens, `dir=rtl`, spacing, `compact` (density compact with `striped`, `hover`,
`cellBorders` and `orderColumn` on, for each variant that ships), the three planted slowdowns (P2), two tables on one
page. Real-browser tests also use the zoom view, the 320 view and forced colours (section 4.3).

- **Reason:** Section 4.3 needs each.
- **Priority:** must

#### PRD-W8

A clean-install consumer project (three apps) in `consumer/`: three SvelteKit apps, one per host of PRD-T11 (none,
Bootstrap 5.3, Tailwind 4), which share no CSS; the README quick start equals the plain app's files, and its Tailwind
lines equal the Tailwind app's file. Each app has server rendering and hydration, the strict policy sent as a header,
plus SvelteKit's nonce for its own bootstrap (READ, SvelteKit docs) and exactly one `style-src-attr` allowance
(`'unsafe-hashes'` and the hash of SvelteKit's route announcer style, with `'report-sample'`; without it the announcer
raises one violation per page load in Chromium, Firefox and WebKit, and none on a client-side navigation, MEASURED in
SvelteKit 2.21.1 and 3.2.0), the S1 listener script, a page shell with no inline `style`, installing the packed tarball
with no workspace link; its type check (`svelte-check`) passes against the packed package. A control run of the project
without that allowance, in the plain app only, must raise exactly one `style-src-attr` violation per first load and none
on a client-side navigation, in each engine; when a first load raises none it fails with a message that the allowance is
no longer needed and is to be removed (PRD-D3, sveltejs/kit#11747), and when it raises more it fails as an S1 failure.

- **Reason:** Catches broken `exports`, files, types or import lines, and proves K4 and the server-rendered half of S1;
  the control run finds an allowance that is no longer needed.
- **Priority:** must

#### PRD-W9

Every real-browser test runs against the site or the consumer project, and the consumer project's journeys and S1 checks
run, in CI in Chromium, Firefox and WebKit on every pull request; P2 is measured on the site.

- **Reason:** The real-browser layer needs pages.
- **Priority:** must

#### PRD-W10

One public site on GitHub Pages, deployed by CI from each release tag: the documentation (D1-D9) and the examples
gallery with live tables in a static data mode, shaped as section 8 Q5 describes. Each example page shows the live table
and, in tabs, the component code, the server handler and the last request and response.

With 1.0.0 the gallery also holds the styling examples, and the README links to them: one page per way of styling,
each a very attractive, professional table in light and dark, with its styling source shown. The five ways are plain
CSS, Tailwind 4 utilities, and the themes of shadcn-svelte, daisyUI and Bootstrap 5.3, each library's theme mapped onto
the `--sdt-*` tokens. Each page styles the table only through what PRD-K3 guarantees (the tokens, the nine public
classes, the documented ARIA state selectors and the class hooks), never through an internal `sdt-*` class, and loads
only its own styling, so no page changes another's look. Each page meets PRD-A1 and PRD-S1. Whether the pages are very
attractive and professional is judged by the owner when he reviews a release preview (PRD-S7).

- **Reason:** A visitor can read, see and try the table before installing; tested pages cannot drift from the code
  (owner, 2026-11-17, Q5). The styling examples show an adopter the table in their own application's look, made by
  the means they already use, as DataTables shows one styling example per CSS framework (owner, 2026-12-06).
  shadcn-svelte and daisyUI were chosen on 2026-12-06 by npm downloads (bits-ui, which shadcn-svelte builds on;
  daisyUI's count covers every framework) and the State of CSS 2025 survey (#573); neither State of CSS nor State of
  JS 2025 publishes figures for Svelte applications alone. Bootstrap 5.3 is the one way that is not built on Tailwind,
  is what an application moving from DataTables has, and is already a tested host (PRD-T11). The three library maps
  are also the test of the token names before PRD-K3 holds them fixed at 1.0.
- **Priority:** must

#### PRD-W11

Request and answer fixtures, recorded once over PRD-W3's synthetic dataset from four DataTables server-side backends:
`yajra/laravel-datatables-oracle` (PHP), the `ssp.class.php` helper of DataTables' server-side examples (PHP),
django-rest-framework-datatables (Python) and spring-data-jpa-datatables (Java). Each fixture
set states its backend, the backend's version and licence, and the one pinned DataTables client whose requests every set
records (2.3 or later, named in the fixture sets, in the protocol form the connection helper covers; a new client pin or
a new backend version is a new recording; requests of 1.x clients, which lack `order[i][name]`, are not recorded), and
holds, per backend: a first page, a sort, a column search, a global search value as the client sends it, an error answer
as the body the backend returns together with its HTTP status, and the answer fields that backend adds; the request as
sent (query string, form body, or the dotted or JSON form a backend needs) and the answer body as returned, with no
headers, hosts or paths; each with its backend's licence notice (MIT for three, Apache-2.0 for
spring-data-jpa-datatables); checked in after a review of their shapes; contract tests run the
helper's request serialiser and answer mapper against every set.

- **Reason:** The switch is proven against what real backends send and expect, not against our own endpoint. The four
  cover the most used backend (the Packagist package `yajra/laravel-datatables-oracle`, about 1.27 million installs a
  month), the reference helper, a Python package with 153,612 downloads a month (pypistats), and the one backend that
  reads only dotted names or a JSON body (registry figures and licences FETCHED 2026-11-18). DataTables.AspNet (.NET),
  archived since 2024-01-08, was dropped on 2026-12-01: a recording of it gives no future signal (owner).
- **Priority:** must

**Later:** (PRD-X1, header drag to reorder, moved into 1.0 by the owner: B11 b); PRD-X2 fit width to content; PRD-X3 columns sticky at the inline end;
PRD-X5 a region-scrolling sticky layout for app-shell pages (design R of section 5.1); PRD-B30 the vocabulary helper of the local data source; PRD-X6 a built-in number or date
range filter (until then the application's criteria, section 5.2); PRD-X7 an advanced-search builder, a separate
optional component, on adopter demand (until then the application's own, in the `panels` snippet, PRD-B31); PRD-X8
column groups (multi-row headers), not in 1.0 (owner, 2026-12-07: "I agree NO column groups (multi-row headers) in
1.0").

**Counts:** 101 must (none depends on an open question), 9 should,
7 later.

## 5. Decisions made in this PRD

**5.1 Sticky layout: design D, the document scrolls (owner, 2026-11-17).** A sticky element sticks to its nearest ancestor with a
scrolling mechanism, even if that ancestor does not scroll (READ, MDN `position`). So the header can stick either to the
viewport (the document scrolls) or to the table's own scroll box, not to both.

- **Design D (chosen for 1.0).** With `stickyHeader`, the region is no scroll container. The document scrolls in both
  directions; the header row sticks at `stickyTop` CSS px below the viewport top (the height of the consumer's fixed app
  bar), and sticky columns stick to the viewport's inline start. The sticky-header tests check it: scroll the window
  3000 px, and the header's top is within 1 px of `stickyTop`. A new page leaves the window's scroll where it is.
  Consumer duty (D3): no ancestor of the table may set `overflow` other than `visible` or `clip`, and no fixed bar may
  sit at the inline start; a development-only warning names the ancestor when it detects that the header cannot stick.
  Cost: on a wide table the whole page scrolls horizontally, toolbar included, and the horizontal scrollbar is at the
  end of the document.
- **Design R (not in 1.0; later as PRD-X5).** The region would always be the scroll container, capped at the viewport
  height minus `stickyTop`, with the header stuck to the region's top. It keeps the toolbar and the horizontal
  scrollbar in view for app-shell layouts, at the price of a nested scroll box (touch scroll can trap), a focus stop on
  the region and a layout duty on every consumer.

Without `stickyHeader` the region scrolls horizontally only. The region is in the Tab order exactly while it is a
scroll container whose content overflows (A2), so with `stickyHeader` it is never a stop.
Sticky leading columns are marked by the consumer; the component computes their inline-start offsets from rendered
widths and recomputes them on resize, reorder and hide (no consumer offsets). Logical properties mirror the layout in
right-to-left. For 2.4.11 the component scrolls a focused control clear itself.
When a control inside the component receives keyboard focus and the bar or the stuck header (both with
`stickyHeader` only) or a sticky column covers any part of it, the component scrolls the document (for a sticky column
without `stickyHeader`: the region) just far enough to uncover it. It writes no style on the document or on the
application's elements, and this is never a consumer duty. `scroll-margin` alone does not do it: on Tab, Chromium and
WebKit ignore its inline-start side (measured 2026-12-08; decision record 018). Styles go through CSSOM only
(MEASURED: allowed by the strict policy). Rejected: a script-synced detached header (breaks table semantics, writes
styles on every scroll).

**5.2 Criteria the consumer owns.** By the non-goal "no app concepts", the component knows only its column filters and the global search (PRD-B25).
Its button is "Clear column filters", shown while one applies; badges and counts cover column filters only. A consumer
with its own criteria renders their badges and its own "clear all" in the `criteria` snippet. The live region counts
rows only. "Reset table" is one intent; PRD-D6 documents what a server restores.

**5.3 Where the site lives and what runs it.** `site/` and `consumer/` folders in the `sveltedt` repo, private packages
that are never published to npm: one product, one repo, one tracker, and every pull request tests component and consumers at
the same commit; W8 installs the packed tarball, so the same repo hides no packaging mistake. The site's server is
TypeScript on Node with only `node:http`: the simplest thing that proves the contract, no second toolchain, the policy
written literally, and the local data source's query function (PRD-B21) is the site's query module: the same function
serves the site's endpoint, its static demo and consumers. Server rendering is
proven in the consumer project (W8), because that is how consumers get it. The public site (W10) is a static build
of the same pages plus the documentation, made by the release workflow and deployed to GitHub Pages; in it the query
module runs in the browser, since Pages has no server.

## 6. What "perfected" means: release criteria for 1.0

1. Every must is met: the tests of its behaviour pass in CI in every engine it applies to. The release review finds
   them through the must's id: in the spec files as last held, at commit 2d664e77, for behaviour built before then,
   and in the test's title after. What a must leaves out is named where an adopter reads it (`docs/not-yet.md` or
   `docs/features.md`). No skipped test and no open check result (rule 4.0).
2. Q1-Q7 are answered, and the requirements carry the answers.
3. `pnpm gate` and CI green at the release commit: G1 coverage, P2-P5 budgets, K1 API report reviewed, K2 checks, D2
   docs test; the G2 mutation run, started by hand on the release commit, leaves no survivor without a recorded
   reason.
4. Section 4.3 holds: AX 0 serious or critical, and S1 holds on every page of the site and the consumer project, in
   Chromium, Firefox and WebKit.
5. The CI-driven screen-reader runs of PRD-A5 pass before 1.0.0; they run weekly and by hand.
6. The test site and the clean-install consumer project run in CI in Chromium, Firefox and WebKit, green.
7. Docs D1-D9 complete; 1.0 is published by the release workflow with provenance (S7), with no exception. So is
   every later release, except a break-glass publish, which is listed in its release pull request's description with
   its reason.

The first app starts on 1.0; production use by it is not a criterion.

## 6.1 Release criteria for 0.1.0 (owner, 2026-11-22: "Confirmed as listed")

1. The core table: sort, pager, loading, failed and empty states.
2. Slow-load feedback: PRD-B22 to PRD-B24, as built by #60 and #144 to #147.
3. Unique ids (#148).
4. The connection helper.
5. The global search.
6. The text and categorical column filters.
7. The stylesheet with its tokens.
8. Server rendering proven in a clean consumer project (#24).
9. The strict policy and axe clean in Chromium, Firefox and WebKit.
10. A README quick start.
11. The API reference.
12. A stated "not there yet" list.
13. Published by the release workflow with provenance (PRD-S7).
14. The owner's acceptance of the release preview (PRD-S7).

After 0.1.0, one feature group per 0.x minor: a column's classes and alignment (0.2, released 2026-12-04), the
local data source (0.3), then the column chooser, reorder and resize, then selection and child rows, then the sticky
layout, then the performance and memory budgets, the four-backend recordings and the full migration guide. Section 6
stays the bar for 1.0.

For A5 in 0.1.0: if the CI-driven screen-reader runs of #432 and #429 are not reliable by then, 0.1.0 ships with the
statement "verified by automated checks in Chromium, Firefox and WebKit; screen-reader runs not yet done".

## 7. Alternatives considered (MEASURED or READ in an evaluation done before this document, unless marked)

- **SVAR DataGrid:** 3 policy reports (a font `<style>` via raw HTML, a CDN stylesheet, static `style` attributes);
  grid pattern on `div`s; own theme; 53.5 KB + 7.5 KB CSS.
- **SvGrid:** 0 reports, Svelte 5-native, MIT; 5 months old, vendor-run with a paid tier, grid pattern, 106 KB entry.
- **AG Grid Community:** 321.6 KB; no official Svelte adapter; needs a style nonce and `img-src data:`; its docs admit
  gaps in sort and row-count announcements.
- **Tabulator, Grid.js, RevoGrid:** not Svelte 5-native; own DOM and themes; Grid.js last released 2024-03.
- **TanStack Table v9:** clean, runes-native, 24.2 KB; in server mode its row models do nothing; saves an estimated
  150-300 lines (INFERRED) for a 3-month-old major.
- **Smaller headless handlers:** no accessibility claim; resize missing or server mode undocumented.
- **svelte-datatables-net** (MEASURED 2026-12-11): client-side only; no accessibility (`role="button"` on a
  non-button, no `aria-sort`); inline styles, which fail the strict policy; last released 2025-05-08, about 75
  downloads a week.
- **Decision:** no third-party table library is adopted for the component, nor for the local data source: its row model
  is built as a pure TypeScript engine with a thin Svelte wrapper (the row model, PRD-B21: chosen on the measurement
  that follows; no exception under PRD-S5 was sought), after its own library check (MEASURED 2026-11-17 in Node, in the
  library decision's adversarial re-run: TanStack Table 9 given the same comparator re-sorted 100,000 rows descending
  after an ascending sort, the rank reused, in 117.9 ms against 17.5 ms for the evaluation's own rank-cache probe
  engine, and by two columns in 268.6 ms against 71.7 ms, in the same order, with 120.7 MB of heap above the data
  against 9.6 MB), recorded in `docs/decisions/008-local-data-source.md`. The component is built
  test-first, and it starts from the owner's own earlier Svelte 5 table (server-driven, native table, no runtime
  dependency), ported through the method: its tests first, then its code, with its inline styles replaced to meet the
  strict policy (owner, 2026-11-17: reuse instead of rebuilding to an equivalent result). What that table lacks is
  written new.
- **Styling:** the component's own classes and one unlayered stylesheet reading `--sdt-*` tokens, chosen over a
  Tailwind-built component (with or without a precompiled stylesheet) on the owner's measure of lasting maintenance at
  1.0 (owner, 2026-11-18). Evidence: no surveyed data grid requires Tailwind; about half of surveyed developers use no
  Tailwind, and a quarter of Tailwind installs are v3; Tailwind-coupled libraries took 2 to about 137 days (the last
  inferred) and a breaking major each to follow Tailwind 4, while own stylesheets carry a steady load of about 10 % of
  commits (all FETCHED 2026-11-18 except the inferred figure); on the seed table (PRD-T3), in Chromium, one file held on
  a bare page, under Bootstrap's reboot and in a Tailwind 4 app with the layered import (MEASURED 2026-11-18). The
  optional precompiled stylesheet for applications without Tailwind, approved by the owner as a should on 2026-11-18
  under the Tailwind route, is superseded by the one stylesheet of PRD-T3, and his request that other CSS frameworks be
  a should is met by PRD-T3 and PRD-T11's Bootstrap host. Reopened by: PRD-T11 failing at the checkpoint at the end of
  the walking-skeleton milestone (the plan's first build milestone).

## 8. Open questions for the owner

1. **Column reordering in 1.0, and how?** ANSWERED (owner, 2026-11-17): yes, by the chooser's "Move earlier" /
   "Move later" buttons AND by a drag grip in each header; no modifier key (none exists on touch, and it would be
   hidden). The requirement is PRD-B11. The earlier recommendation was buttons only, with header drag later.
2. **Column resizing in 1.0, on the APG window-splitter model?** ANSWERED (owner, 2026-11-17): yes, with focusable
   separators (keys per APG, READ), pointer drag, and "Narrower" / "Wider" in the chooser. The requirement is PRD-B12.
3. **i18n in 1.0: words only, or words + plural and number functions + right-to-left?** ANSWERED (owner,
   2026-11-17: "do what is reasonable in the age of LLMs"; decided by the reviewer on that word): words as props,
   plural and number functions, and right-to-left, all in 1.0 (PRD-I1 to I3). No translations are bundled: a consumer
   can translate the one exported default-word map in a single pass with a language model, so shipping unreviewed
   translations would add maintenance and no value. The docs show that recipe (PRD-D2 lists every key).
4. **Support promise?** ANSWERED (owner, 2026-11-17; changed by the owner on 2026-12-03: "we use the same values as
   for the datatables_backend project"): only the latest release on npm receives security fixes, as datatables-backend
   promises for PyPI; no other promise; issues before pull requests. It is published in `SECURITY.md` (PRD-D5).
5. **Publish the site as a public demo?** ANSWERED (owner, 2026-11-17): yes, ONE public site on the repo's GitHub
   Pages, deployed by CI from each release tag, holding the documentation and the examples gallery with live
   tables. It is modelled on the jQuery DataTables site, the owner's "greatest inspiration" (READ, datatables.net,
   2026-11-17): a home page with a live table and the install lines; an examples gallery by topic; each example
   page = a short intro, the live table, then tabs showing the component code, the server handler, and the last
   request and response, with links to the props and intents used; a manual (quick start, server contract,
   internationalisation, security, theming) and a reference generated from the types. The examples ARE the test
   site's pages (PRD-D4); its Node server (PRD-W2) is the runnable demo app, started locally with one command and
   used by CI. On Pages there is no server: the same seeded generator and query module run in the browser, no test
   switches, the policy as a `<meta>` tag. Pages sends no headers and a meta policy ignores `frame-ancestors`,
   `report-uri` and `sandbox` (READ, SvelteKit docs), so CI tests use the header-served site only; only the deploy
   job may write to Pages. A publicly hosted Node demo is not in 1.0; it can be added later without changing the
   site.
6. **Windows host: where do NVDA (A5), the contrast-theme check (A8) and JAWS (A13) run?** ANSWERED (owner,
   2026-11-17): a local Windows virtual machine run by the maintainer before each minor release and 1.0; in addition,
   a spec-time probe of Guidepup driving NVDA on a GitHub-hosted Windows runner (free on this public repo), kept in CI
   only if reliable. JAWS stays "should" until a JAWS licence exists on that machine.
   AMENDED (owner, 2026-11-22): no local Windows machine; a Windows virtual machine on Podman with Rosetta is not
   workable on Apple Silicon (FETCHED 2026-11-22). NVDA, the contrast theme and the Windows browser checks run on
   GitHub-hosted Windows runners (#179, #428, #430); JAWS (A13) stays should.
   RESULT (#179, MEASURED 2026-12-05 UTC, decision 009): Guidepup drove NVDA with Firefox on a GitHub-hosted Windows
   runner; three jobs on fresh runners, in one workflow run, agreed word for word with no retry. The NVDA version,
   2026.3, is READ from Guidepup's install manifest. #432 builds the CI job and decides whether the route is reliable.
   RESULT (#430, decision 010): NVDA with Chrome and Edge, the same way, three jobs agreeing with no retry, after the
   one fix the spike allowed (the test sets the page title before entering the page).
   RESULT (#428, decision 012): a real Windows contrast theme, turned on through the Windows API on the runner, was
   rendered by Firefox, Chrome and Edge in all three jobs, with Playwright's media emulation off and its Firefox's
   stand-in colours off; #447 builds its CI job.
7. **Sticky layout: design D (document scrolls) or design R (region scrolls)?** ANSWERED (owner, 2026-11-17): D, the
   page scrolls. One scroller (touch, find-in-page and the screen reader behave as on any page), no focus stop that
   scrolls nothing, and it is how the earlier table that is being ported already works. R is not in 1.0; it is on the later
   list as PRD-X5 for app-shell layouts.

**All seven questions are answered.** The requirements above carry the answers; nothing in this document waits on
an open question.

## 9. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | A Svelte upgrade emits static `style` attributes or changes template internals. | S1 on every pull request and Dependabot bump, three engines, client and server rendered. |
| R2 | Trusted Types cannot be met because of Svelte itself. | S6 measures first; no claim before. |
| R3 | jsdom differs from engines for focus, layout and scroll. | Those behaviours are tested in a real browser in three engines. |
| R4 | Screen readers announce sort, live regions and separators differently. | A5 with expected announcements; findings become tests. |
| R5 | Tab cost of the table pattern (figures in A9). | Skip link (A9); revisit only if editing arrives (non-goal). |
| R6 | Consumers forget the stylesheet import, or import it unlayered in a Tailwind app and cannot restyle with bare utilities. | T2 fallbacks; D1 shows both lines; the consumer apps test both (W8). |
| R7 | Effort (excluding B20-B24, P4, P5, D8 and W11, added after this estimate): 109 statements plus about 40-70 for the uncovered musts (INFERRED), at the method's unmeasured 60-120 min each: about 150-360 hours. An earlier estimate, made before this PRD, was 12-18 plan-days. | Reported, never a reason to cut. The reuse decision lowers it: about 1,300 lines of table code and 1,700 lines of tests are ported instead of rewritten (READ, a count of the owner's earlier table); the plan re-prices after the spec. |
| R8 | One maintainer for a public package. | Narrow support promise (Q4); mutation. |
| R9 | Scope creep toward a grid, or the site toward an app. | Non-goals; a new page or feature needs a requirement here. |
| R10 | CI timing differs between runners and engines; a flaky browser test. | P2 calibrates on the runner class with a planted slowdown; a flake is a defect to find, never re-run away. |
| R11 | The browser floor is not run, only checked statically; WebKit has no rendered forced-colours proof. | Stated in the support and accessibility statements (E1, D3). |
| R12 | Guidepup on hosted runners proves unreliable. | The release statement names the reader runs not yet done; the automated checks in three engines stand. |
| R13 | A StrykerJS move to Svelte's modern AST, or Svelte 6, changes what is mutated. | Pinned version, moved only by a reviewed pull request; the by-hand run's reports (PRD-G2) show what is mutated. |
| R14 | The DataTables server-side protocol changes in a new major. | W11's fixtures name the major they record; the connection guide names the majors it covers; a new major is a new recording and new tests. |
| R15 | Client-side processing of 100,000 rows blocks the main thread or holds too much memory on a modest device. | P4 budgets the time of a new sort or filter at 10,000 rows (500 ms) and bounds what the local data source adds per row (integer arrays only, no text cache, tested); 100,000 rows are measured and published (P4); the documentation publishes a table by data size (the rows' own and JSON megabytes beside the source's added megabytes) and advises server-side processing beyond the recommended size. |
| R16 | A backend answers differently from the recorded fixtures (W11). | The helper reports what it cannot map as a failure (`onerror`) instead of showing wrong rows; a new backend or a backend upgrade is a new recording. |
| R17 | Hand-written selectors drift from the markup. | The stylesheet's lint rules (one class per selector, tokens only) and the variant and state views in three engines. |
| R18 | Firefox does not paint borders on a sticky header cell under `border-collapse: collapse` (bug 1727594, FETCHED 2026-11-18); collapsed borders may not travel with sticky cells (INFERRED). | The stylesheet may use `separate` with zero spacing; header separators are proven by the 1.4.11 browser check in Firefox while scrolled. |

## 10. Trace

A requirement is traced to its tests by its id. Behaviour built before the spec files were retired (2026-12-17) is
traced through their statements: each named its requirements in a `- Traces:` line, the files are kept at commit
2d664e77 (https://github.com/hniedner/sveltedt/tree/2d664e77e093aa25ce6dd16c38570898d83987a0/spec), and each test
still carries its statement's id. A test written since names its requirement's id in its title. This repository holds
no earlier draft to trace against.
