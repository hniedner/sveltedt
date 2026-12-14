# The gate and the contributor guide: gate spec

- **Name:** the engineering musts of the PRD: coverage (PRD-G1), the mutation rules (PRD-G2), the one gate command and
  CI (PRD-G3), and the contributor guide (PRD-D7).
- **Status:** complete for those four musts; the stylesheet's own proof (PRD-G4) is THEME-13 and THEME-14 of
  `spec/table.md`, and PRD-G2's rule (b) for `style:` is THEME-07 there.
- **Scope:** GATE-01 and GATE-02 the coverage floors; GATE-03 to GATE-08 the mutation rules; GATE-09 to GATE-11 the
  gate command, CI and the main ruleset; GATE-12 and GATE-13 `CONTRIBUTING.md`. How each check works is
  `docs/engineering/gates.md`; this file states what they must hold.

## Conventions

- **Statement form.** As `spec/package.md`: an id, one MUST or MUST NOT sentence, examples, the reason, the layer and
  a `Traces:` line.
- **Layers.**
  - **static check**: a gate test over the repository's own files (`scripts/*.test.ts`, run by `pnpm run static`),
    which plants each example row and reads the real files.
  - **review**: held by the review of each change to the files the statement names; the trace lists it as held by
    review (gates.md G6). Each such statement's reason says why no check is practical.
- **The library** is `src/lib`, its test files excluded. **A line with data** is a line the lcov report of the gate's
  test run gives a hit count (gates.md G4). **Covered**: such a line that the test run or the browser figure (Chromium's
  coverage of the browser specs, gates.md G4) hits; a line only the browser figure has is not a line with data.
- **Ids.** A statement keeps its id while its meaning stays; a new one takes the next free number.

## Statements

**GATE-01** A change MUST cover at least 95 % of its changed lines with data under `src/`, test files excluded; the
`diff-coverage` step names every uncovered changed line, and a changed file missing from the coverage report, or a
report that lists no file, is could not check.
- Examples (the rows of `scripts/diff-coverage.test.ts`, on planted diffs and reports and on fixture repositories with
  the real Vitest): 19 of 20 changed lines covered passes, 18 of 20 is a finding naming the uncovered lines; a changed
  file missing from the report cannot be checked; deleted lines and files outside `src/` never count; a line the test
  run missed and the browser figure hit is covered, a line only the browser figure has is not counted; the reader must
  first find the uncovered line of its planted canary, and so must GATE-02's floor, with the planted browser figure
  covering the canary's other line.
- Reason: a change whose new lines no test reaches is unproven where it is newest (method section 4).
- Layer: static check.
- Traces: PRD-G1.

**GATE-02** At least 95 % of the library's lines with data MUST be covered, on every run of the `diff-coverage` step
on a pull request or locally, whether or not the change touches `src/` (a push is left to its pull request); each
library file with an uncovered line is named with its count, and a
tracked library file missing from the report, or no line with data, is could not check.
- Examples: 19 of 20 lines covered passes; 18 of 20 is a finding naming the file; a fixture whose change touches only
  `README.md` reports the changed lines as not applicable and still checks the floor, which a library function no test
  calls turns into a finding; with nothing under `src/lib` and no
  changed line the step is not applicable. When written, the real repository had 1,392 of 1,394 lines covered
  (MEASURED 2026-12-07).
- Reason: PRD-G1 asks for the floor at each release; checking it on every run is stricter and costs nothing, since
  the test run writes the report anyway, and a fall below it shows in the change that caused it, not at the release.
- Layer: static check.
- Traces: PRD-G1.

**GATE-03** The library's components MUST NOT use a `class:`, `use:` or `{@attach}` directive, a `bind:` other than
`bind:this`, or a spread attribute (`style:` is THEME-07), and every tracked library source file MUST be linted with
these bans.
- Examples (each row planted in a component of the library and linted with the real configuration's bans):

  | Planted | Result |
  |---|---|
  | `<p {...x}></p>`, `<C {...x.table} cols={1} />` | finding |
  | `<p class:on={x}></p>` | finding |
  | `<p use:act></p>` | finding |
  | `<input bind:value={x} />`, `<C bind:open />` | finding |
  | `<p {@attach f}></p>` | finding |
  | `<p class={x} bind:this={el}></p><C {x} bind:this={c} />` | passes |

  A site component may spread (the mutation tool mutates only the library) and keeps every other ban.
- Reason: the mutation tool does not mutate these forms (PRD-G2), so markup goes through attribute expressions it
  does mutate.
- Layer: static check.
- Traces: PRD-G2.

**GATE-04** The components' logic MUST live in `.ts` and `.svelte.ts` modules; a component's script only wires
props, state and those modules to its markup.
- Reason: what counts as logic is a judgment: no syntax separates a derived value that is wiring from one that is
  logic, and a cap on script lines would fail good components and pass bad ones. The mutation run (GATE-06) mutates
  component scripts too, so logic left there is still mutated.
- Layer: review.
- Traces: PRD-G2.

**GATE-05** Each `{@render}` call site and each `bind:this` of the library MUST have a component test whose named
break (drop the argument, or swap it for another) turns it red; the break is applied once, at the review of the
change that adds or alters the call site, and the review records it.
- Reason: the mutation tool mutates neither form, so the break is applied by hand; no tool applies it, and a check
  could only see that some test exists, not that it fails on the break.
- Layer: review.
- Traces: PRD-G2.

**GATE-06** The mutation workflow MUST run StrykerJS weekly and when started by hand, over every `.ts`, `.svelte.ts`
and `.svelte` file of the library, and file each survived and each uncovered mutant in one issue; it gates no pull
request.
- Examples (read from `stryker.config.mjs` and `.github/workflows/mutation.yml`): the mutate globs are
  `src/lib/**/*.ts` and `src/lib/**/*.svelte` without `src/lib/**/*.test.ts`; the workflow runs on a weekly
  `schedule` and on `workflow_dispatch`, and on no pull request; it runs in shards of whole files that together
  cover the mutate set, each file in one shard; its survivors job reads the merged reports' `Survived` and
  `NoCoverage` mutants into the issue titled "Mutation survivors"; a run in which a shard stopped before it finished
  comments on that issue (opening it if none is open) with the survivors found so far, the shards that did not
  finish and the number of mutants it ran, and closes nothing; a run whose list of shards failed is red and touches
  no issue.
- Reason: a test that cannot fail proves nothing, and a weekly run of the whole library finds the survivors a
  per-change run would, at no cost to each change (owner, 2026-12-01).
- Layer: static check.
- Traces: PRD-G2.

**GATE-07** Each mutant in the "Mutation survivors" issue MUST be killed by a test or recorded as equivalent with its
reason in the review of the fix, and before a release the run on its pull request's branch MUST be read before that
pull request merges.
- Reason: whether a mutant is equivalent is a judgment on the code's meaning; no tool decides it, and the run takes
  most of an hour, so it starts by hand on the release branch (gates.md G8), not in the gate.
- Layer: review.
- Traces: PRD-G2.

**GATE-08** A class string in a `.ts` file of the library MUST be asserted by a component test or carry a disable
comment that names the real-browser statement proving its style.
- Reason: today no `.ts` file of the library holds a class string: THEME-08's scan allows them only in
  `src/lib/classes.ts`, which does not exist. A check written now would read no real string; it comes with the first
  such file, and until then the review of a change that adds one holds this rule.
- Layer: review.
- Traces: PRD-G2.

**GATE-09** `pnpm gate` MUST run `pnpm run static` and then `node scripts/check-repo.ts all`; `static` MUST run
Prettier, ESLint, the suppression scan, tsc over `scripts/`, svelte-check, jscpd and the gate's own tests, and `all`
MUST run, in this order, `dependencies`, `supply`, `site`, `inline`, `stylesheet`, `classes`, `package`, `size`,
`consumer`, `test`, `trace`, `diff-coverage` and `browser`, whose engines are also steps of their own: `chromium`,
`firefox` and `webkit`. `pnpm gate:push` MUST run `pnpm run static` and then every step of `all` but `browser`, in the
same order: the gate before a push, whose Chromium run of the browser specs is `diff-coverage`'s.
- Examples: each command of `static` is in `package.json`; a run of `all` over a fixture repository prints the steps
  in that order.
- Reason: one command a contributor can run is the whole gate (PRD-G3).
- Layer: static check.
- Traces: PRD-G3.

**GATE-10** CI MUST run on every pull request and on every push to `main`; its `static` job MUST run the secret scan
of the commits and their messages, commitlint over their headers, `pnpm run static`, and every step of `all` but
`browser` and `diff-coverage`, those steps in `all`'s order; a job each MUST run the browser steps in Chromium, Firefox
and WebKit (CI adds Google Chrome and WebKit on macOS), `diff-coverage` after `site` (the `coverage` job) and the time
budgets' step (`budget`, TIME-01 and TIME-02 of `spec/table.md`), and the `gate` job MUST need every job that runs a
gate step.
- Examples (read from `.github/workflows/ci.yml`): the `on` keys `pull_request` and `push` to `main`; the static job's
  `gitleaks git`, `gitleaks stdin` and `commitlint` steps; the rows of `scripts/check-repo.test.ts` that compare the
  job's `check-repo` command with `all`, the browser job's engines, the coverage job's command and the `gate` job's
  needs.
- Reason: the gate record that counts is the one GitHub writes (PRD-G3).
- Layer: static check.
- Traces: PRD-G3.

**GATE-11** The ruleset of `main` MUST require the checks `gate` and `dependency-review` and a branch up to date with
`main` (G13 row R1 of gates.md).
- Reason: a repository setting, readable only with an administration scope that CI's token does not hold; the owner
  reads it into the release record (G13 of gates.md), and a change to it is the owner's alone.
- Layer: review.
- Traces: PRD-G3.

**GATE-12** `CONTRIBUTING.md` MUST name every step of `node scripts/check-repo.ts all` as a list item of its own,
`**<step>:**`.
- Examples: the real guide names each step; a step the guide leaves out is a finding naming it.
- Reason: a contributor runs the gate from this guide (PRD-D7); a step added to the gate without its line leaves its
  findings unexplained.
- Layer: static check.
- Traces: PRD-D7.

**GATE-13** `CONTRIBUTING.md` MUST describe the gate, the test layers, red first, statement ids and the trace, the
mutation rule and synthetic data only, citing only files in the repository.
- Reason: a public contributor cannot read private documents (PRD-D7). Whether prose explains a rule is a judgment a
  check of headings or words cannot make; its Markdown links and images are held to tracked files by REF-04 of
  `spec/package.md`, and a file it names in prose by this review.
- Layer: review.
- Traces: PRD-D7.

**GATE-14** A browser spec under `site/browser/` MUST read the browser's state only through a web-first assertion or
`expect.poll`, never by `expect(await read())`; ESLint refuses an `await` inside the arguments of `expect(...)` or
`expect.soft(...)` or of the matcher call after it (`.toBe(await read())`, after `.not`, `.resolves` or `.rejects` too),
other than inside a function there, except in the files `UNMIGRATED` of `eslint.config.mjs` maps to their count of
such reads: at most `UNMIGRATED_MOST` of `scripts/lint-bans.test.ts` (67 when it began, lowered with each migrated
file), each once, each count equal to the reads the file holds.
Playwright's own lint rules (eslint-plugin-playwright, the list of `scripts/lint-bans.test.ts`) MUST be errors in
every browser file, and no other of its rules on; `site/browser/exempt.ts` alone turns off the forced action and the
fixed wait, makes each once, holds `readOnce`, the one read of a value that must stay as it was (a poll cannot prove
an absence), and is used only by the files and as often as that test lists.
- Examples (the rows of `scripts/lint-bans.test.ts`): a planted `expect(await scrolls(page))`, its Prettier-wrapped
  form, `expect((await box()).y)`, `expect(Math.abs((await gaps()).end))`, `.not`, `expect.soft(await ...)` and
  `expect(wide).toBe(await width())` are findings; `await
  expect.poll(() => scrolls(page))`, `await expect(locator).toBeVisible()`, `await expect(promise).resolves` and an
  `await` in `expect(async () => ...).toPass()` stay clean; a listed file holding one read more
  or one fewer than its count, a listed file that holds none and one file more fail the map, and ESLint's
  `no-dupe-keys` refuses a file listed twice.
- Reason: a one-shot read runs right after an input and fails when an engine settles late, as the skip link's scroll
  did in Linux WebKit (#951); Playwright's guidance is the retrying assertion. A read assigned first and asserted
  later, an alias of `expect`, and an `await` in a function inside an `expect` with no `.toPass()` are held by review.
- Layer: static check.
- Traces: PRD-G3.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| GATE-01 | PRD-G1 |
| GATE-02 | PRD-G1 |
| GATE-03 | PRD-G2 |
| GATE-04 | PRD-G2 |
| GATE-05 | PRD-G2 |
| GATE-06 | PRD-G2 |
| GATE-07 | PRD-G2 |
| GATE-08 | PRD-G2 |
| GATE-09 | PRD-G3 |
| GATE-10 | PRD-G3 |
| GATE-11 | PRD-G3 |
| GATE-12 | PRD-D7 |
| GATE-13 | PRD-D7 |
| GATE-14 | PRD-G3 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-G1 | GATE-01, GATE-02 | in full: the branch-coverage figure has no threshold by the PRD's own words |
| PRD-G2 | GATE-03 to GATE-08, THEME-07 of `spec/table.md` | in full: GATE-04, GATE-05, GATE-07 and GATE-08 held by review; the pinned StrykerJS version is the `dependencies` step's exact-version rule |
| PRD-G3 | GATE-09, GATE-10, GATE-11, GATE-14 | in full: GATE-11 held by review |
| PRD-D7 | GATE-12, GATE-13 | in full: GATE-13 held by review |
