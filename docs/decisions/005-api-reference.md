# 005: The API reference generated from the types

Library-first evaluation (method section 8) for PRD-D2's reference, issue #157. Facts were measured on 2026-12-03 on
the `svelte-package` output of main ca7c504 (MEASURED), fetched that day from the page or command named (FETCHED), or
reasoned (INFERRED). The owner approved the choice and its cost on 2026-12-03.

- **Need:** REF-01 and REF-02 of `spec/package.md` (the reference equals what the generator makes of the packed
  declarations; each component's entry links its props), and #156's docs test after it (every export, prop, callback,
  snippet and message key described).
- **Constraints:** a development tool only, nothing reaches the package; reads the declarations `svelte-package` emits,
  where a component is `declare const DataTable: $$IsomorphicComponent` and its props are the exported interfaces.
- **Reuse check:** none of the owner's earlier projects generated an API reference; nothing to port.

## How others do it (FETCHED from each repository's default branch)

- Svelte bundles its JSDoc'd types with dts-buddy into a checked-in `types/index.d.ts`; CI fails when the build leaves
  `git status --porcelain` non-empty. svelte.dev builds the type reference from that file with its own script.
- TanStack Table: TypeDoc to Markdown under `docs/reference`, checked in. Skeleton: its own generator (ts-morph and
  the Svelte compiler) to a checked-in JSON file. carbon-components-svelte: sveld, output not checked in.
- bits-ui, shadcn-svelte and runed write their props docs by hand. No API Extractor report was found in any of them.

## Candidates

- **API Extractor 7.60.2 + API Documenter 7.30.21** (MIT, Microsoft; 37 and 40 releases in 12 months).
  - Reads the output (MEASURED); one config per entry point.
  - Writes 92 Markdown files, one per member. Flags a missing description only on exports and interface members: the
    members of a type alias's object type (all of `DataTableColumn`) are not flagged (MEASURED).
  - 46 packages, 51 MB, no install scripts; bundles its own exact `typescript`, so a TypeScript 7 move would not
    break it.
- **TypeDoc 0.28.20 + typedoc-plugin-markdown 4.14.1** (Apache-2.0 and MIT; 5 and 7 releases in 12 months; the
  plugin has one maintainer).
  - Reads both entry points in one run; three files (an index and one page per entry point); identical output on
    two runs, on a path with a space and under three locales (MEASURED); about 0.5 s.
  - `validation.notDocumented` flags props, message keys, type-alias members and snippet argument members; callback
    parameters only when `requiredToBeDocumented` lists them; not CSS tokens (MEASURED).
  - 23 packages, 47 MB, no install scripts; peer `typescript` 5.0 to 6.0. Feature-frozen until a TypeScript 7 port
    (FETCHED: TypeStrong/typedoc#3098). svelte-check 4.7.8 (`^5 || ^6`) and typescript-eslint 8.74.0 (`<6.1.0`) hold
    the repository at TypeScript 6 already (FETCHED, `npm view`), so it adds no cap today.
  - No GitHub advisories for either package (FETCHED).
- **sveld** (Svelte 5 runes per its README): every prop typed by our imported interface came out with type null and
  no description (MEASURED); 68 packages. Not a fit.
- **Build it ourselves** on the TypeScript API: about 200 lines to render generics, unions, snippets and functions,
  kept in step with each TypeScript release; TypeScript 7's API is a rewrite, so it breaks where TypeDoc does
  (INFERRED).

## Decision

TypeDoc with typedoc-plugin-markdown, run by `scripts/check-reference.ts` on the packed declarations; the output is
checked in under `docs/api/` and the check fails when it differs (Svelte's pattern).

- It is the only candidate that flags every undocumented member #156 needs, and its reference is readable as three
  pages; half of API Extractor's packages.
- Options are pinned in the script, with its own tsconfig, because the text depends on the program TypeDoc builds
  (union member order changed with `skipLibCheck`, MEASURED by the plan's adversary read).
- Exit cost: `docs/api/` and its TypeDoc configuration; the descriptions stay in the source as TSDoc, which any
  replacement reads.
- Upkeep: a TypeDoc, TypeScript, Svelte or `@sveltejs/package` bump can rewrite `docs/api/`; its pull request runs
  `pnpm run api` and the diff is reviewed. TypeDoc and its plugin have their own Dependabot
  group so that such a pull request holds no other update back.
- PRD-K1's API report is this reference (owner, 2026-12-03: one tool, not API Extractor beside it); the default words
  page (`words.md`, #923) and `scripts/check-reference.ts` were dropped in the same cut-back: `typedoc.json` and
  `pnpm run api` write the reference, CI fails when it differs from the committed files, and the default words are read
  in `src/lib/messages.ts`. The CSS section
  (`css.md`) was dropped in the 2026-12-16 tooling cut-back: the styling guide's token table and public classes say
  the same for adopters.
- **Reopens when** the rest of the toolchain supports TypeScript 7 and TypeDoc does not, or the plugin has had no
  release for 12 months; then API Extractor.
