APPROVED by the owner 2026-11-17 11:04, streamlined 2026-12-01; binding; changes only by an owner decision.

# Engineering method (REV 1)

This method binds every repository of the project: the application and each component. It changes only by an owner
decision; the git history of this file records each one. How each check works is in the companion file
[`gates.md`](gates.md). Sections 3 and 11 were removed on 2026-12-01; the other sections keep their numbers. Facts
marked *(fetched)* were read from the named page on 2026-11-17.

**Quality first.** Architectural and engineering quality win over pace wherever they conflict (owner, 2026-11-17).
Cost is measured (section 12) only to plan; it is never a reason to skip a check or accept a weaker design.

## 1. Roles

- **Owner** approves each PRD and decides the principles, the scope, open spec questions, licences, what is public,
  and releases.
- **Implementer** (one session) plans each non-trivial change itself, writes the tests and the code, red first, runs
  the checks and reports what was measured. It rules on routine questions with a reason and never decides an owner
  item; it asks one question with a recommendation. A change with a new public interface, mechanism, workflow or
  security surface gets an adversarial read of its plan before it is built.
- **Review agents** read every change against this method before it merges (section 10).

## 2. From requirements to code

0. **Write the PRD first.** Each repository's product has a product requirements document, `docs/PRD.md`, public,
   approved by the owner before any spec. It holds: problem and users; goals and non-goals; numbered requirements,
   each with its reason and priority; release criteria; open questions. A requirement changes only by the owner.
1. **Write the spec.** A spec is a Markdown file in the repo's `spec/` folder, one per feature. It may open with a
   short conventions block for wording many statements share. Then it lists numbered statements (`TABLE-07`). Each
   statement is ONE observable behaviour, in one sentence a user or caller can see, using MUST or MUST NOT, with the
   reason and one example, or an example table when it is a rule over many cases (the test runs every row). A
   statement holding more than one behaviour is split. It says what happens, never how.
   A statement is written when its build is next, not ahead of it; its example names what is observed (the text shown,
   the callback and its argument), not a state inside the code.
   Specs are written in our own words. The owner's own earlier work (code, tests, project set-up, workflows) may be
   ported instead of rebuilt where it fits; it enters like new work, through its tests first and every check, and
   loses every private name, host and path. Code from anyone else enters only through a library-first decision
   (section 8) and keeps its licence notice.
2. **Mark the unknown.** If we are not sure a behaviour is wanted, write an `OPEN:` line for the owner. It names the
   test layer its statement would use.
3. **Review the spec** before any test. The review checks that each statement:
   - can be seen to pass and to fail from outside the code;
   - holds no implementation detail and conflicts with no other statement;
   - gives a reason.
4. **Write the acceptance test from the outside in.** The spec names one test layer per statement:
   - HTTP for an API; the public interface for a library;
   - a component test (simulated DOM) for what one component shows;
   - a component in a real browser for what needs an engine: sticky layout, CSP reports, focus, axe, time budgets.
     It runs in Chromium, Firefox and WebKit unless the statement names fewer and why;
   - a browser test for journeys across pages;
   - a static check for a code constraint (no raw-HTML path, no eval, design tokens only, no shipped CSS), run as a
     scan in the gate (section 10).

   Each test carries its statement's id in a marker, as G6 defines it.
5. **Show it red for the right reason.** The author runs each new test against the code before the change and sees
   it fail on an assertion, not an import error; the commit message names the break that turned it red, and review
   checks it.
6. **Work inward with TDD:** red, minimal green, refactor. Add a unit test only where the acceptance test cannot
   pin the logic down by itself; a unit test that repeats its proof is padding. A test written only as scaffolding is
   removed before the commit; a test is kept when it is the owning test of a statement, an example-table row, a
   contract check, or a regression test that failed before the fix, each under its statement; a test that alone pins
   logic or kills a mutant is not scaffolding. One statement is one commit, holding its tests and its code, so no
   commit ever holds a failing test.
7. **Trace.** A check (`trace`, G6) reads the test results. Every statement whose layer is not review must have a test
   that ran and passed, with one exception: a statement that no test names yet may be merged, and the check then
   lists it as *not yet tested*, never as a pass. A statement whose layer is review is held by the review of each
   change and listed as *held by review*; it blocks nothing. An untested statement blocks the close of its milestone,
   and blocks 1.0 and every release after it; a release before 1.0 may ship while statements of open milestones are
   not yet tested, and its notes say how many. The check also lists every PRD must that no statement traces; it
   blocks nothing, and before a milestone is planned that list is where an untracked must shows.
   A skipped test or a test of no statement fails. A change to a statement's text is read in its diff, together with
   its tests.
   The gate's own tests (under `scripts/`) are outside the trace: they are contract checks of the companion's rules,
   not of a statement, and each names the gate outcome it pins; a test there that proves a spec statement is that
   statement's test and stays in the trace.
   It also checks the two-way trace: every statement traces to a PRD requirement, and every "must" requirement has
   statements.

## 4. Coverage without padding

**Every change covers at least 95 % of its changed lines, and `src/lib` keeps at least 95 % line coverage (PRD-G1,
checked on every run).** These are the only coverage rules. A changed file that is missing from the coverage report
counts as *could not check* (`diff-coverage`, G4). When a change is below that floor, a changed line that no
statement's test reaches is removed, given a statement, or reached by running a statement's test through the real
entry point; a test written to reach it is padding. A line that still cannot be reached is the owner's exception,
recorded with its reason.

Two checks keep the tests honest:
- **"Can this test fail?"** For each new test the author names the one-line break that turns it red. A review
  rejects a test that:
  - asserts only that nothing crashed, or asserts a value it wrote itself;
  - mocks the thing under test;
  - depends on time, order or network;
  - repeats another test's proof.

  A test with no assertion fails ESLint (`vitest/expect-expect`).
- **Mutation testing, weekly and before a release.** StrykerJS mutates the library's `.ts`, `.svelte.ts` and
  `.svelte` files (`mutation`, G8). The run gates no pull request; its survivors are filed in one issue, and each is
  killed by a test or named equivalent in the review of the fix. Logic stays in .ts/.svelte.ts; every markup
  expression has a component test that kills its mutants. Real-browser tests and static checks are outside mutation
  scope; each is shown red by its author before the change (section 2, step 5).

## 5. KISS and DRY as checks

| Check | The review asks | Fails when |
|---|---|---|
| Second caller | Where is the second real caller of this interface, base class, factory or generic parameter? | It has one. A component repo's public interface is exempt (the section 7 threshold wins there); its internals are not. |
| Requested setting | Which spec statement asks for this option? | None does |
| Complexity | Does it pass the linter's complexity limit (ruff `C901`, ESLint `complexity`, clippy `cognitive_complexity`)? | It is over the limit with no recorded reason |
| Smaller diff | Could the same statements pass with fewer lines or moving parts? | A review shows a smaller way |
| New dependency | Is there a library-first page (section 8)? | There is none |
| Duplication | Does copy detection on changed files (e.g. jscpd) find a repeat? | A new block repeats an existing one |
| One source | Is each fact (design tokens, settings list, route list) stated once and derived elsewhere? | A fact is copied by hand |

DRY covers code and facts, not test readability: a test may repeat its setup so it reads on its own. A shared piece is
extracted in the change that creates the second copy, not before.

## 6. No check may fail open

A standard tool (Prettier, ESLint, tsc, svelte-check, jscpd, Vitest, Playwright, gitleaks, actionlint, zizmor) is
called directly and judged by its exit code. A check of our own (`scripts/`, G1):
- proves it read something;
- separates a finding from a crash and from "could not check";
- finds a planted canary where a PRD statement asks for one.

"Could not check" blocks like a finding and is never shown as a pass. Each such check has tests that show it
refusing.

## 7. Component repositories

- **A thing becomes its own repo** when:
  - its interface needs none of the application's concepts (record types, roles, data tiers, app settings);
  - it has its own spec, and its tests run without the app;
  - it is more than a helper.

  Until then it lives in a folder of its consumer, with a check that it imports nothing else from there.
- **Example: SvelteDT**, the table component. Its repo is `sveltedt`; its npm package is `@coding_doc/sveltedt`,
  because npm refused the bare name as too similar to an existing package.
- **Versions follow semver.** `0.x` while the interface settles, `1.0.0` once the application ships on it. A breaking
  change is a major version with an upgrade note. Each release is a tag; its notes open with a written summary
  (PRD-S7), followed by the list generated from commit messages. Changes go to `main`, which stays releasable after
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
Need:         the spec statement ids it must satisfy
Constraints:  runtime, our licence, content-security policy, accessibility level, size budget
Candidates:   two or more existing libraries, the owner's earlier work where it has one, plus "build it ourselves"; for each, docs URL fetched on <date>, version, and:
  Licence        OSI-approved, compatible with ours, no commercial-only parts
  Maintenance    last release, releases in 12 months, maintainers, open security issues, response time
  Size           install or bundle size (min+gz), number of transitive dependencies
  Accessibility  what it claims, and what our automated check measured on a probe
  Security       advisory history (OSV, GitHub advisories), time to fix, OpenSSF Scorecard if any
  Fit            per statement id: met / met with glue / not met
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

- **Only synthetic data.** Fixtures come from a seeded generator and use a reserved identifier shape that a check
  enforces, including on contributed pull requests (G11).
- **Every change is scanned for secrets** in CI, over its commits and their messages (G2); the optional git hooks
  scan the staged change and the message first.
- **No back-references** to any system a spec was derived from, or to any organisation: no links, names, ticket numbers or hosts.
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
  that changes code, tests, configuration or the site, the author runs `pnpm gate:push` (the whole local gate but its
  Firefox and WebKit runs; a text-only change needs `pnpm run static` only), and the full `pnpm gate` when a change
  touches the gate or the build; CI runs everything.
- **The git hooks are optional** (G9): they scan the staged change for secrets, check its formatting and the commit
  header. CI runs the same checks over every pull request.
- **CI is on in every repo and uses Actions and Dependabot fully** (owner, 2026-11-17 11:06; G10, G11). Standard
  runners are free on public repos *(fetched, docs.github.com/en/actions/reference/runners/github-hosted-runners)*;
  larger runners are billed and not used. Every repo is set up by the checklist in G13.
- **Every change is reviewed against this method** before merge. A finding gives its severity by impact, the rule it
  rests on and a realistic trigger. Pull requests merge with a merge commit. Nothing merges automatically: Dependabot
  opens grouped pull requests, the `gate` check runs, and a reviewed merge follows (reviewer ruling 2026-11-17; the owner
  may overturn it). The main ruleset binds admins too; it needs 0 approvals while the owner is the only maintainer and
  1 from the day a second maintainer exists (G13).
  A change of spec or docs text alone, with no code, test, script or workflow in it, gets one review read instead of
  rounds of review agents. A text finding counts only if the text is false, ambiguous, out of date or breaks a
  written rule; a preferred phrasing is not a finding.
- **Each repo has its own issues and milestones.** A statement is tracked in the repo that holds its spec; there is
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
| 2026-12-01 | Streamlined: protected categories (3) and Rust (11) removed; red-check replaced by the author's stated break; mutation moved to a weekly run that files survivors; trace without the statement hash; no automated word scan; standard tools called directly, wrappers only for our own checks; local checks targeted, CI the record; review text bar | Owner, 2026-12-01: "approved" (the streamlining plan, both tables) |
