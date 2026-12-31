APPROVED by the owner 2026-11-17 11:04, streamlined 2026-12-01; binding; changes only by an owner decision.

# Engineering method (REV 1)

This method binds every repository of the project: the application and each component. It changes only by an owner
decision; the git history of this file records each one. How each check works is in the companion file
[`gates.md`](gates.md). Sections 3 and 11 were removed on 2026-12-01; the other sections keep their numbers. Facts
marked *(fetched)* were read from the named page on 2026-11-17.

**Quality first.** Architectural and engineering quality win over pace wherever they conflict (owner, 2026-11-17).
Cost is measured (section 12) only to plan; it is never a reason to skip a check or accept a weaker design.

## 1. Roles

- **Owner** approves each PRD and decides the principles, the scope, open questions, licences, what is public,
  and releases.
- **Implementer** (one session) plans each non-trivial change itself, writes the code, runs the checks and reports what
  was measured. The failing tests of a behaviour change are written before the code by a separate test agent, from the
  requirement alone, so the tests do not share the code's assumptions; a small fix's test the implementer writes. It rules on routine questions with a reason and never decides an owner
  item; it asks one question with a recommendation. A change with a new public interface, mechanism, workflow or
  security surface gets an adversarial read of its plan before it is built.
- **Review agents** read every change against this method before it merges (section 10).

## 2. From requirements to code

0. **Write the PRD first.** Each repository's product has a product requirements document (PRD), public,
   approved by the owner before any build. It holds: problem and users; goals and non-goals; numbered requirements,
   each with its reason and priority; release criteria; open questions. A requirement changes only by the owner.
   SvelteDT's PRD set its requirements up to 1.0.0 and was retired then (owner, 2026-12-18), as the spec files were:
   its ids stay as names in tests and docs, and its text is kept [as last
   held](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md). From 1.0.0
   a requirement comes from an issue (step 1).
1. **Open an issue.** A change starts from a GitHub issue about the package that names the requirement it serves
   or the defect it fixes, and the behaviour to see: what a user or caller observes, with the reason and
   one example, or an example table when it is a rule over many cases (the test runs every row). It says what
   happens, never how; its example names what is observed (the text shown, the callback and its argument), not a
   state inside the code. The spec files that held numbered statements (`TABLE-07`) until 2026-12-17 are retired,
   kept at commit 2d664e77: their statements are history and bind nothing, as the retired PRD's do; the issue and
   the tests bind.
   Issues, tests and docs are written in our own words. The owner's own earlier work (code, tests, project set-up, workflows) may be
   ported instead of rebuilt where it fits; it enters like new work, through its tests first and every check, and
   loses every private name, host and path. Code from anyone else enters only through a library-first decision
   (section 8) and keeps its licence notice.
2. **Mark the unknown.** If we are not sure a behaviour is wanted, the issue asks the owner, and names the test layer
   that would prove it.
3. **Check the behaviour** before any test. The check is that each behaviour:
   - can be seen to pass and to fail from outside the code;
   - holds no implementation detail and conflicts with no requirement;
   - gives a reason.
4. **Write the acceptance test from the outside in.** Each behaviour is tested at one layer:
   - HTTP for an API; the public interface for a library;
   - a component test (simulated DOM) for what one component shows;
   - a component in a real browser for what needs an engine: sticky layout, CSP reports, focus, axe, time budgets.
     It runs in Chromium, Firefox and WebKit unless the test names fewer and why;
   - a browser test for journeys across pages;
   - a static check for a code constraint (no raw-HTML path, no eval, design tokens only, no shipped CSS): a lint
     rule or a script in the gate (section 10).

   A test that proved a must of the PRD names its id in its title; keep it when you change the test.
5. **Show it red for the right reason.** Whoever wrote the test runs it against the code before the change and sees
   it fail on an assertion, not an import error; the commit message names the break that turned it red, and review
   checks it.
6. **Work inward with TDD:** red, minimal green, refactor. Add a unit test only where the acceptance test cannot
   pin the logic down by itself; a unit test that repeats its proof is padding. A test written only as scaffolding is
   removed before the commit; a test is kept when it is the owning test of a behaviour, an example-table row, a
   contract check, or a regression test that failed before the fix; a test that alone pins logic or kills a mutant
   is not scaffolding. One change is one commit, holding its tests and its code, so no
   commit ever holds a failing test.
7. **Ids.** A test written before the spec files were retired names its statement in a `// @spec("ID")` comment
   above it; keep the comment when you change the test, because the id is the test's name in the accessibility
   statement and in the release review. No check reads it. A must's tests are found through its id, and at 1.0 they
   pass (PRD release criterion 1). A skipped test fails.

## 4. Coverage without padding

**`src/` keeps at least 95 % line coverage in the Vitest run (PRD-G1, Vitest's threshold on every run, G4).** This
is the only coverage rule; a change's new lines are read in its review. A line that no behaviour's test reaches is
removed, given a behaviour and its test, or reached by running a behaviour's test through the real entry point; a test written to
reach it is padding. A line that still cannot be reached is the owner's exception,
recorded with its reason.

Two checks keep the tests honest:
- **"Can this test fail?"** For each new test its author names the one-line break that turns it red. A review
  rejects a test that:
  - asserts only that nothing crashed, or asserts a value it wrote itself;
  - mocks the thing under test;
  - depends on time, order or network;
  - repeats another test's proof.

  A test with no assertion fails ESLint (`vitest/expect-expect`).
- **Mutation testing, by hand.** StrykerJS mutates the library's `.ts`, `.svelte.ts` and `.svelte` files (`mutation`,
  G8), started by hand: before a release over the library files that are new or changed since the last one, and over
  the whole library before the next major version. When a production application uses the package or others have adopted
  it, every release needs the whole run again. It gates no pull request, but the release waits for it: each survivor in
  its reports is killed by a test in a pull request merged before the release, or named equivalent with its reason in
  the release pull request. A survivor that only rewords a message needs no test and is listed there; a lost message, a
  missing value, an error code or a query still needs one. Logic stays in .ts/.svelte.ts; every markup expression has a
  component test that kills its mutants. Real-browser tests and static checks are outside mutation scope; each is shown
  red by its author before the change (section 2, step 5).

## 5. KISS and DRY as checks

| Check | The review asks | Fails when |
|---|---|---|
| Second caller | Where is the second real caller of this interface, base class, factory or generic parameter? | It has one. A component repo's public interface is exempt (the section 7 threshold wins there); its internals are not. |
| Requested setting | Which requirement or issue asks for this option? | None does |
| Complexity | Does it pass the linter's complexity limit (ruff `C901`, ESLint `complexity`, clippy `cognitive_complexity`)? | It is over the limit with no recorded reason |
| Length | Is each library file at 500 lines or less and each function at 100 or less (ESLint `max-lines` and `max-lines-per-function`, blank lines and script comments not counted, tests exempt)? | It is over a limit |
| Smaller diff | Could the same tests pass with fewer lines or moving parts? | A review shows a smaller way |
| New dependency | Is there a library-first page (section 8)? | There is none |
| Duplication | Does copy detection on changed files (e.g. jscpd) find a repeat? | A new block repeats an existing one |
| One source | Is each fact (design tokens, settings list, route list) stated once and derived elsewhere? | A fact is copied by hand |

DRY covers code and facts, not test readability: a test may repeat its setup so it reads on its own. A shared piece is
extracted in the change that creates the second copy, not before.

## 6. No check may fail open

A standard tool (Prettier, ESLint, stylelint, tsc, svelte-check, jscpd, Vitest, Playwright, size-limit, publint,
TypeDoc, gitleaks, actionlint, zizmor) is called directly from a `package.json` script or a CI step and judged by its
exit code; the gate stops at the first that fails. A script of our own (`scripts/`, G1) exits non-zero when it finds a
problem and when it cannot read what it checks, so nothing read never passes; where a requirement asks for a
planted canary, its test plants it.

## 7. Component repositories

- **A thing becomes its own repo** when:
  - its interface needs none of the application's concepts (record types, roles, data tiers, app settings);
  - it has its own requirements, and its tests run without the app;
  - it is more than a helper.

  Until then it lives in a folder of its consumer, with a check that it imports nothing else from there.
- **Example: SvelteDT**, the table component. Its repo is `sveltedt`; its npm package is `@coding_doc/sveltedt`,
  because npm refused the bare name as too similar to an existing package.
- **Versions follow semver.** `0.x` while the interface settles, `1.0.0` once the application ships on it. A breaking
  change is a major version with an upgrade note. Each release is a tag; its notes are that version's section of
  `CHANGELOG.md`, which Changesets writes from the changesets of its pull requests, with an optional hand-written
  lead paragraph above the list (PRD-S7). Changes go to `main`, which stays releasable after
  every merge; a release pull request sets the release list to the next version, and its merge releases.
- **During development** the application uses a local checkout of the component:
  - pnpm `workspace:` *(fetched, pnpm.io)*;
  - for a Python server, a uv editable path source *(fetched, docs.astral.sh)*;
  - a Cargo path dependency.

  Main and every release use a published version, never a local link.
- A Rust component ships prebuilt packages, so no consumer needs Rust installed.

## 8. Library first: the one-page evaluation

Before building anything reusable, fill this in as `docs/decisions/NNN-<need>.md`. Every plan also states a reuse
check: what the owner's earlier work already holds for the step, whether it is taken, and why or why not.

```
Need:         the requirement ids it must satisfy
Constraints:  runtime, our licence, content-security policy, accessibility level, size budget
Candidates:   two or more existing libraries, the owner's earlier work where it has one, plus "build it ourselves"; for each, docs URL fetched on <date>, version, and:
  Licence        OSI-approved, compatible with ours, no commercial-only parts
  Maintenance    last release, releases in 12 months, maintainers, open security issues, response time
  Size           install or bundle size (min+gz), number of transitive dependencies
  Accessibility  what it claims, and what our automated check measured on a probe
  Security       advisory history (OSV, GitHub advisories), time to fix, OpenSSF Scorecard if any
  Fit            per requirement id: met / met with glue / not met
  Own cost       the effort to build it ourselves and the lasting maintenance it adds
  Exit cost      what replacing it later would touch
Decision:     one choice, the reason, and the trigger that reopens it
```

A probe counts as evidence; a README claim does not. The server language is chosen the same way, on its merits; if
it is Python, version 3.14 (3.15 only for a tangible, recorded benefit). Tool names in this method are examples per
language.

Before a non-trivial decision (a mechanism, a measure, a budget, a format, a public interface or a user-facing
pattern), the proposal states how the leading libraries or the relevant standard do it, from primary sources fetched
for that decision, each claim marked as fetched or inferred. A proposal without it is returned. Where no established
practice is found, the proposal says so. A probe's own result is marked measured.

## 9. Public repositories

- **Only synthetic data.** Fixtures come from a seeded generator and use a reserved identifier shape, which review
  reads, including on contributed pull requests (G11).
- **Every change is scanned for secrets** in CI, over its commits and their messages (G2); the optional git hooks
  scan the staged change and the message first.
- **No back-references** to any system the work was derived from, or to any organisation: no links, names, ticket numbers or hosts.
  A decision record may name a public source it ports from. This is kept by review; there is no automated word scan
  (owner, 2026-12-01).
  Commits use the address the owner chose for the project; no other personal, employer or institutional address appears.
- **A pushed leak counts as published.** Rotate the secret, because rewriting history does not recall forks or caches.
- **The supply chain is locked down** (G11):
  - lockfiles and frozen installs;
  - dependency review on every pull request;
  - a `SECURITY.md` with private vulnerability reporting;
  - actions pinned by commit SHA;
  - approval for every outside contributor's workflow run.

## 10. Gates and review

- **CI is the record.** Its `gate` check, which GitHub writes and the main ruleset requires, passes only when every CI
  job passed (G10, G13). `pnpm gate` runs the same checks locally. Before a pull request, and before each later push
  that changes code, tests, configuration or the site, the author runs `pnpm gate:push` (the whole local gate but the
  browser specs; a text-only change needs `pnpm run static` only), and the full `pnpm gate` when a change touches the
  browser specs, the gate or the build; CI runs everything.
- **The git hooks are optional** (G9): they scan the staged change and the message for secrets and check the
  change's formatting. CI runs the same checks over every pull request.
- **CI is on in every repo and uses Actions and Dependabot fully** (owner, 2026-11-17 11:06; G10, G11). Standard
  runners are free on public repos *(fetched, docs.github.com/en/actions/reference/runners/github-hosted-runners)*;
  larger runners are billed and not used. Every repo is set up by the checklist in G13.
- **Every change is reviewed against this method** before merge. A finding gives its severity by impact, the rule it
  rests on and a realistic trigger. Pull requests merge with a merge commit. Nothing merges automatically: Dependabot
  opens grouped pull requests, the `gate` check runs, and a reviewed merge follows (reviewer ruling 2026-11-17; the owner
  may overturn it). The main ruleset binds admins too; it needs 0 approvals while the owner is the only maintainer and
  1 from the day a second maintainer exists (G13).
  A change of docs text alone, with no code, test, script or workflow in it, gets one review read instead of
  rounds of review agents. A text finding counts only if the text is false, ambiguous, out of date or breaks a
  written rule; a preferred phrasing is not a finding.
- **Each repo has its own issues and milestones.** Work is tracked in the repo that holds its code; there is
  no shared tracker and no cross-repo numbering. A cross-repo dependency is one linked issue in each repo. An issue or a
  milestone is written as soon as its scope is clear and the work is wanted or required, and stays open as long as it
  needs. An issue is scoped so an LLM coding agent finishes it in one day, two at most: a larger one is split before it
  starts, and a written issue that proves too large is narrowed to its first part while the rest gets new issues. A
  milestone is done within seven to ten days from the start of its work, time in which the work stops not counted, and
  carries a target date only when there is reasonable intel for one.
- **Process serves the product.** A rule, record or check stays only while it directly improves the code's quality,
  architecture, design or performance, the tests and their set-up (workflows included), or the maintainability or
  adoptability of the codebase. A review reads the change once per relevant agent; each fix diff is re-read until a
  read finds nothing at medium severity or above, so no fix merges unread. A low finding never starts another round.
- **Bugs are fixed where they are found** (owner, 2026-12-16). A finding that is wrong behaviour is never rated low:
  it is fixed test-first in the branch that found it, before the merge; only wording and style wait in the list of low
  findings. A bug found in code already merged is fixed next by whoever found it, in its own pull request; it gets an
  issue only when the fix is more than a day's work. Every new behaviour and every new stylesheet rule shows its test
  failing without it before the merge.

## 12. Cost

A plan states its expected size. Cost is used to plan and to spot work that has gone wrong, never to skip a check or
accept a weaker design. No time ledger is kept.

## 13. Standing rules

Report only what a command proved. A change that would reverse an earlier decision goes to the owner first. A rule
the work keeps fighting is raised with the owner, never bent silently.

## Change log

Each change is a commit to this file; its message and pull request give the owner's decision and its date. The rows
up to 2026-11-29 are in the history of this file (`git log -p docs/engineering/method.md`).

| Date | Change | Reason |
|---|---|---|
| 2026-12-30 | Before a release, mutation testing covers the new and changed library files; the whole library is run before the next major version, and before every release again once a production application uses the package or others have adopted it (section 4). A separate test agent writes the failing tests of a behaviour change; the implementer writes a small fix's test (sections 1 and 2) | The owner, 2026-12-30: effort follows real risk; and tests and code do not share a context |
| 2026-12-23 | A mutant that only rewords a message needs no test; each is listed in the release pull request. A lost message, a missing value, an error code and a query still need one (section 4) | The owner, 2026-12-23: "Yes, use the reworded-message rule with those limits and update the documents" |
| 2026-12-22 | A library file has at most 500 lines and a function at most 100; the five places over a limit are listed in `eslint.config.mjs` at their length of that day, each with its issue, until they are split (section 5) | The owner, 2026-12-22: "agreed, 500 line file limit, consider whether 100 line function limit would work" |
| 2026-12-21 | Mutation testing runs before every release, on `main`'s head before the release pull request; its survivors are fixed before the release, the run repeats if library code merges after it, and the release pull request names it (section 4) | The owner, 2026-12-21: "If we detect surviving tests that need to be fixed ... I think this should all be done before the release - so our process needs updating" |
| 2026-12-18 | The PRD is retired at 1.0.0, as the spec files were: its ids stay as names, its text is kept at its last commit, and a requirement comes from an issue; rule 4.0 (pass, fail or could not check) moves to CONTRIBUTING.md (section 2) | The owner, 2026-12-18: the PRD is retired at 1.0.0 like the spec files |
| 2026-12-17 | Spec-first ends: a change starts from an issue and its test; the spec files are retired, kept at commit 2d664e77; a new test that proves a must names the PRD id in its title (section 2) | The owner, 2026-12-17: "the spec will not help adoption (or is this wrong) - the impplemented code/features does/do."; agreed by the advisor and the reviewer |
| 2026-12-17 | The gate is `package.json`'s scripts and CI's steps calling standard tools; the repository's own gate runner and its exit-code protocol are gone (section 6) | Carrying out the owner's direction of 2026-12-16 to use vetted tooling, as agreed with the reviewer |
| 2026-12-01 | Streamlined: protected categories (3) and Rust (11) removed; red-check replaced by the author's stated break; mutation moved to a weekly run that files survivors; trace without the statement hash; no automated word scan; standard tools called directly, wrappers only for our own checks; local checks targeted, CI the record; review text bar | Owner, 2026-12-01: "approved" (the streamlining plan, both tables) |
