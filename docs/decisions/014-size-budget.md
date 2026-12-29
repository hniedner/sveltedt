# 014: How the size budgets are measured (PRD-P3, PRD-P5)

**Superseded in part, 2026-12-16:** size-limit with `@size-limit/file` replaced `scripts/check-size.ts` (the tooling
cut-back, agreed with the reviewer). The probes are built as below (`scripts/size-probes.ts`), and the budgets stay as
they are. The pinned-version check (SIZE-02), the runtime-external build (SIZE-03) and the planted canaries are gone.
Each further export path's budget is now on the probe with that path: 37 KB + 8 KB = 45 KB. On the day of the switch,
both tools gave the same figures: probe 36,235 B, stylesheet 3,082 B, and the probe with `./connection` 38,867 B
(36,235 + 2,632).

The method behind SIZE-01 to SIZE-05 of `spec/package.md` and the gate step `size` (`scripts/check-size.ts`, #605),
with the library-first evaluation of method section 8. Figures were measured on 2026-12-07 with Vite 8.4.1, Rolldown
1.3.4, Svelte 5.59.2 and `@sveltejs/vite-plugin-svelte` 7.3.2, gzip at level 9; KB is 1,000 bytes (PRD-P3).

- **Need:** PRD-P3 (at most 37 KB gzip for a probe entry importing the table and the pager, built by the repository's
  Vite in production mode, every emitted chunk counted with the Svelte runtime; Vite and its minifier pinned; a size
  report kept by CI with gzip, minified and brotli figures and a runtime-external build; proven able to fail by a
  planted static and a planted dynamic import; the stylesheet, minified, at most 4,000 bytes gzip) and PRD-P5 (each
  further export path at most 8 KB as the difference it adds to that probe).
- **Candidates:**
  - **size-limit** (fetched: https://github.com/ai/size-limit, 2026-12-07): its `import` option is a "partial import to
    test tree-shaking", built by a plugin that adds the library to an empty project: `@size-limit/webpack`,
    `@size-limit/esbuild` or `@size-limit/rolldown`; `@size-limit/file` measures brotli by default, gzip or raw on
    request. PRD-P3 cites it as the practice (TanStack Table and Query, nanostores). Not taken: it builds with its own
    bundler, not the repository's Vite with the Svelte plugin that PRD-P3 names, and it would add a dependency for
    what a check of our own over Vite's build API does.
  - **Our own script over Vite's JS API**, as Solid's own pinned-bundler script and Lit's script do (PRD-P3, fetched
    2026-11-18): taken. It builds with the Vite and Svelte plugin a consumer uses, reads Rolldown's output in memory
    (`build.write: false` gives the same bytes as a written build, MEASURED), and needs no new package.
- **The probe:** `export { DataTable, Pagination } from "@coding_doc/sveltedt";`, its entry's exports kept
  (`preserveEntrySignatures: "strict"`), size-limit's form of an import. Without the kept exports the build shakes the
  components out and keeps 1,918 bytes; a plain import used once measures the same as the re-export (30,222 against
  30,238 bytes on main). A probe that also mounts both components measures 31,885 bytes on main and **32,979 bytes on
  the tip of the branch `feat/selection` at bba88b92 (merge of #602), before selection merged into main, over the
  budget of the time (32,000 B)**. The import reading is taken (reviewer, 2026-12-07): PRD-P3 says "a probe entry
  importing the table and the pager", and `mount` is the Svelte runtime every application pays once, whatever table it
  shows. Both readings and the headroom went to the owner the same day; this record holds no answer from him on the
  reading, and the import reading stays the measure. Mounting added 1,647 bytes on main and 1,655 on `feat/selection`,
  so a mount reading would stay about 1.6 KB above the import reading under any budget (INFERRED).
- **What is pinned:** Vite, Rolldown and Lightning CSS, exactly. Vite 8 bundles with Rolldown, and its minifier (Oxc's)
  runs inside Rolldown; esbuild is only an optional peer and is not installed. Vite asks for `~1.3.4`, so Rolldown can
  move without Vite. Lightning CSS 1.33.0 minifies the stylesheet; it was installed already through Vite and Tailwind 4,
  each of which asks for a range, and is now a development dependency of its own, pinned exactly. Svelte and the Svelte
  plugin also move the figure; PRD-P3 does not pin them, and the report records their versions and the runtime-external
  figure, so their share is told apart.
- **`./query`:** PRD-P5 opens "each further export path has a size budget" and names 8 KB for the connection helper
  and the local data source; `./query` takes the same 8,000 bytes, INFERRED from P5 as the only figure it gives
  (reviewer, 2026-12-07).
- **Baseline (MEASURED 2026-12-07):**

  | Figure, gzip 9                             | main                                      | feat/selection, bba88b92 | Budget   |
  | ------------------------------------------ | ----------------------------------------- | ------------------------ | -------- |
  | probe                                      | 30,238 B (minified 84,629, brotli 27,465) | 31,324 B                 | 38,250 B |
  | probe, `svelte` external                   | 13,376 B                                  |                          | none     |
  | stylesheet as packed                       | 7,274 B (raw 24,985, brotli 6,205)        | 7,442 B                  | none     |
  | `./connection`, difference                 | 1,738 B                                   | 1,679 B                  | 8,000 B  |
  | `./local`, difference                      | 4,205 B                                   | 4,154 B                  | 8,000 B  |
  | `./query`, difference (standalone 3,653 B) | 3,378 B                                   |                          | 8,000 B  |

- **The probe budget raised (owner, 2026-12-07, #627):** from 32,000 to 35,000 bytes. The 0.5.0 candidate measured
  31,573 B in CI (427 B left; the `svelte`-external build 14,698 B), progressive population (#604) measured +268 B in a
  local probe, and the other 1.0 musts without code were estimated (INFERRED) at 600 to 1,230 B (#104, #608, #173, #466)
  and 200 to 820 B (#118, #100, #414, #616, #400): 32,641 to 33,891 B in all. 34,000 B would leave about 110 B at the
  upper estimate; 35,000 B leaves about 1.1 KB, room for a change in Svelte's runtime, which is not pinned. The figures
  in the table above stay as measured; only the budget column moved.
- **The probe budget raised again (owner, 2026-12-08, #703):** from 35,000 to 37,000 bytes, his choice of three
  (36,000, 37,000, or 35,000 with a trim first). `feat/sticky` with the sticky header measured 34,936 B (64 B left) and
  with sticky columns 35,396 B, 460 B more (MEASURED locally); keeping focus clear of the sticky parts (#704), with the
  development warning of #173 merged in (stripped in production), measured 35,976 B, 580 B more, which leaves 1,024 B
  (MEASURED locally, 2026-12-09). The figures in the table above stay as measured; only the budget column moved.
- **The probe budget raised to 38,000 bytes (owner, 2026-12-21, #1737):** the built-in search options (one select
  per option beside the search field, their checks and the settings they read, three fault codes) measured 37,269 B
  against main's 36,610 B, 659 B more, after their checks moved to a module of their own that holds none of the
  connection helper's refusal texts (37,438 B before); 38,000 B leaves 731 B (MEASURED locally, 2026-12-21). The
  alternative, a control the application imports and passes in, would add API and a step for every adopter to save
  268 B. The figures in the table above stay as measured; only the budget column moved.
- **The probe budget raised to 38,250 bytes for 1.4.1 (owner, 2026-12-24):** the repairs of 1.4.1 measured 37,962 B
  locally. CI's figure is about 50 B larger, as its gzip runs on another processor: 37,596 B there against 37,546 B
  here on the same code (MEASURED, 2026-12-24). Back under 38,000 B is work for 1.5.0.
- **The probe budget raised to 38,500 bytes for 1.5.0 (owner, 2026-12-25):** 1.5.0 measured 38,209 B on the
  maintainer's Mac with gzip level 9, which the size step uses here and in CI, and 38,250 B with level 6, which comes
  closest to CI's figure for the same code (about 50 B more there, see 1.4.1). The room above it is for repairs found
  before the release, not for features. The figures below are of level 6. The second scroll layout came to 353 B more
  than 1.4.1 at first; repeated work taken out (one helper for the size observers, one for a length set through the
  CSSOM, the query's key without a copy of the query) brought it back to 37,956 B, and the repairs of keyboard focus
  followed. What each new part costs, measured by taking it out and building, and what would come back without it:

  | Part                                                                   | Cost | Without it                                                              |
  | ---------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------- |
  | the scrolling pane goes back to its top for a new page, sort or search | 93 B | the reader sees the middle of the new page                              |
  | the row in its place takes the focus of a row that goes (#1828)        | 74 B | the table takes it, and the keyboard user walks back through the header |
  | a filter's badge that goes with Back hands its focus on (#1828)        | 67 B | focus falls to the page, as in 1.4.1                                    |
  | a dragged width follows the pointer inside a scaled element            | 59 B | the known limit of 1.4.1                                                |
  | Escape is the application's after a reorder closed a filter's dialog   | 26 B | a dialog of the application around the table does not hear it           |
  | the pane's header lets go where it takes more than half of the pane    | 9 B  | in a small pane the header can cover the rows                           |

  Only without the first five together would it be under 38,000 B (37,930 B). Proposed, not decided: after 1.5.0 a new
  feature saves its own room or comes as an import of its own.

- **The probe budget raised to 39,000 bytes, and that with `./local` to 45,500 bytes, for 1.5.0 (owner, 2026-12-26):**
  the repairs of focus, panes and frames bring the probe from 38,365 B to 38,607 B, and those of the local source the
  table with `./local` to 44,935 B (MEASURED locally, gzip level 9); with the limit for lists within lists 38,648 B and
  45,063 B (2026-12-28). It takes the place of the 38,500 B above, as these repairs were first meant for a release of
  their own. It is no room to fill: each repair names its bytes. About 380 B more, focus for a control that its own cell takes away or disables,
  were taken out again before the release: four rounds of testers each found a case in which it took focus from the user.
  Each measured by taking it out and building; together they are not the sum:

  | Repair                                                                      | Table and pager | With `./local` |
  | --------------------------------------------------------------------------- | --------------- | -------------- |
  | a table in a frame takes no focus from a field of the page around it        | 85 B            | 95 B           |
  | a table in a frame or popup goes by its window                              | 60 B            | 77 B           |
  | Tab in a region partly outside the window keeps the control in the window   | 14 B            | 39 B           |
  | Tab in a region under two scales, as `scale(1, 0.5)`                        | 9 B             | 29 B           |
  | what holds focus stays in view as the rows of another query come            | 12 B            | 14 B           |
  | the drop line's height under two scales                                     | -11 B           | -13 B          |
  | a number across the 1,000th character of long texts is ordered by its value | 0 B             | 123 B          |
  | capitals ẞ, ϴ, Adlam, Osage, Deseret found by their small letters           | 0 B             | 9 B            |

- **The stylesheet measured minified (owner, 2026-12-07, #627):** the budget moved from 8,000 bytes on the file as
  packed to 4,000 bytes on the file minified by Lightning CSS. On main at 5e5ac0b5 (0.5.0) the file measured 7,621 B
  gzip as packed (raw 26,081; 147 comments, 15,469 raw bytes of them) and 2,127 B minified (raw 8,413), MEASURED: about
  72 % of the packed figure is comments and whitespace, so the old budget grew with the documentation of each rule.
  DataTables' figures in PRD-P3 are of minified files, and an application's production build minifies an imported
  stylesheet (INFERRED); the packed figure stays in the report for one that links the file without a build. 4,000 B is
  set with the token surface unfinished: 2,600 to 3,200 B are estimated at 1.0 (INFERRED: PRD-T9's size tokens, the
  tokens the styling examples add, the forced-colours, right-to-left and sticky rules), so a breach before then means
  growth no one planned; it may be tightened once 1.0's stylesheet is measured. 3,000 B was weighed and not taken: its
  likeliest breach is planned token work. The packed row above keeps its figures; its budget column is now none.
- **A re-base:** the pull request that moves Vite, Rolldown or Lightning CSS runs the size step, records the new
  versions in `scripts/check-size.ts` and writes the old and new figures in its text; the budgets stay. Dependabot moves
  Vite, Rolldown and Lightning CSS in a group of their own, so that pull request holds no other update back. A
  dependency of the packed manifest missing from the repository's install fails the layout's link before any build, and
  an import that resolves to nothing fails Vite's build (MEASURED 2026-12-07); either stops the step, so no module can
  drop out of the figure.
