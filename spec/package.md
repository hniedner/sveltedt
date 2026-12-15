# The package and the consumer project: package spec

- **Name:** what a consumer gets: the packed package (the tarball of `@coding_doc/sveltedt`) and the consumer project
  in `consumer/`, a SvelteKit app with server rendering that takes SvelteDT from that tarball (CON-01) (PRD section
  5.3, PRD-W8).
- **Status:** part 1 of the package spec. Later parts add their statements to this file; the trace at the end says
  which requirements the statements so far cover.
- **Scope:** part 1: the packed package's `exports`, what the tarball holds and its licence files (PRD-K2,
  PRD-L1), and the consumer project's install, peer check, type check, stylesheet import, server rendering,
  hydration, server HTML and policy header (PRD-K2, PRD-K4, PRD-T3, PRD-W8, part of PRD-S1). CON-07 states that the
  three apps' pages raise no policy violation with PRD-W8's allowance (PRD-S1, the server-rendered half); CON-57 states it under Trusted Types (PRD-S6). PKG-01 states
  every `exports` path in one table: the root, `./connection`, `./local`, `./query` and `./styles.css` (PRD-K3, PRD-T3,
  PRD-B20, PRD-B21, in part), PKG-11 a plain Node import of `./query` (PRD-B21, in part), and PKG-12 that the packed
  manifest has no `sideEffects` field (PRD-K2). The rule
  that `svelte` is the only peer dependency and that `esm-env` is the only runtime dependency is SUP-04 of
  `spec/release.md`, not restated here.
  CON-14 states that the components' development-only fault texts are absent from the consumer's production build,
  and their codes present (PRD-D3, PRD-B14, in part).
  CON-15 states that the `./connection` export works in the consumer's production build (PRD-B20, in part).
  CON-16 states that the consumer runs the Svelte peer floor (PRD-K2).
  CON-17 states that a server-rendered loading or busy table keeps its status line through hydration (PRD-B22, in
  part).
  CON-18 and DOC-01 state the README quick start and the guides' code: the list page it shows sorts and pages, and
  its blocks and the guides' blocks equal the consumer project's files (PRD-D1, in part).
  DOC-02 states the page `docs/not-yet.md` against the PRD's musts (PRD section 6.1, item 12).
  DOC-07 to DOC-09 state the migration guide from DataTables against a snapshot of DataTables' reference index (core and
  the extensions it holds) and against the departure list, and the snapshot's licence notice (PRD-D8, in part).
  CON-20 to CON-30, DOC-03 and DOC-04 state the plain app (no Tailwind) of PRD-W8: the earlier checks that apply to
  every app, the control run of its policy allowance, and its import line and files in the README (PRD-W8, PRD-D1,
  PRD-T3, in part).
  DOC-05 and DOC-06 state the Bootstrap 5.3 app's import lines in the styling guide and its list page and list (PRD-D1,
  PRD-W8, in part); CON-31 to CON-38 its checks over files and HTTP, as the plain app's, CON-42 its Bootstrap version
  and CON-43 its load order, CON-39 to CON-41 its hydration, THEME-10's table and THEME-11's override in a browser
  (PRD-W8, PRD-T11, PRD-K4, PRD-T3, PRD-D9, in part).
  CON-44 states that the Tailwind 4 and plain apps' builds hold none of the Bootstrap app's own rules (PRD-W8, in
  part).
  CON-45 and CON-46 state the plain app's hook page: a single-class hook rule in both load orders, and a hook rule in a
  component's `<style>` block, scoped and with `:global(...)` (PRD-D9, in part); CON-47 that the other two apps' builds
  hold none of its rules (PRD-W8, in part).
  CON-48 states that the `./local` export works in the consumer's production build, rendered on the server and
  hydrated (PRD-B21, in part).
  CON-49 states A11Y-28's focus hand-off of `spec/table.md` in the consumer's production build at the Svelte peer floor
  (PRD-K2, PRD-B23, in part).
  CON-50 states the own-transport page and its route, which the server implementer guide shows: the table wired to a
  server without the connection helper, with cancel and Try again, and the query function answering on a server
  (PRD-D6, in part).
  CON-51 states the connection helper's first page loaded on the server in the consumer's production build (PRD-B20,
  in part).
  CON-52 states the connection helper's query kept in the page's address, with its first page loaded on the server
  (PRD-B20, in part).
  CON-53 states the first-page and address loads' fallback when the data route fails (PRD-B20, in part).
  CON-54 states the cells page, which the guide "Cells and filters" shows: `cell`, `heading` and `actions` snippets
  and a text and a categorical filter over the local data source (PRD-D4, in part).
  CON-56 states the guarded table the same guide shows: the application's own boundary around the table, whose
  fallback replaces it when a column throws while its rows are drawn (PRD-D4, in part).
  REF-01 to REF-03 state the API reference generated from the packed declarations and its descriptions, and REF-04
  the docs' links (PRD-D2, in part); REF-01 is also PRD-K1's report of the exports, and REF-05 and REF-06 its default
  words and its CSS section.
  SIZE-01 to SIZE-05 state the size budgets of the gate: the table and pager's probe, the pinned bundler, the
  runtime-external build, the stylesheet (PRD-P3) and each further export path (PRD-P5).

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7).
- **Test layers.**
  - **pack**: the package built and packed from the test's own checkout in the test's run, then the tarball read, or
    handed to the named tool. A tarball left over from an earlier run is never read.
  - **consumer**: a copy of the consumer project with that tarball installed as CON-01 states, built for production in
    the test's run unless the statement names its development server, then read as files or handed to the named tool
    (**consumer files**), started and sent real requests through `node:http` and read
    as status, headers and body (**consumer HTTP**), or opened in a real engine, in Chromium, Firefox and WebKit unless
    the statement names fewer and says why (**consumer browser**).
  - A row that the test runs as a canary is a manifest or a file planted in a copy, which must be found.
- **The tarball** is the file the package manager's pack command writes for the repository's root package after the
  package build. **The packed manifest** is the `package.json` inside it.
- **The strict policy** is the one of PRD section 4.4: `default-src 'self'; script-src 'self'; style-src 'self'`.
- **The listener** is a script of the consumer project whose bytes equal what the site's server answers at the
  listener's `src` (POL-01 of `spec/site.md`); it adds
  each `securitypolicyviolation` event of its page, one entry per event, to the array `window.__csp`, which it creates
  and a test reads. "The listener's list" is that array. Being the same bytes, it is proven able to see a violation by
  POL-02 of the site spec.
- **The list page** is the consumer's page at `/`. It renders a `DataTable` with the caption "Orders" and the site's
  fixed list of 20 rows (LIST-02 of `spec/site.md`), in the same order until a sort, and sorts and pages them
  (CON-18).
- **Hydrated.** A page is hydrated when SvelteKit's route announcer, `#svelte-announcer`, which only the browser renders
  once the app has started, is in the document.
- **The consumer project** is a pnpm workspace in `consumer/` with one lockfile: its root is the Tailwind 4 app, and its
  two members are `consumer/plain/`, the plain app, which has no Tailwind (the host "none" of PRD-T11), and
  `consumer/bootstrap/`, the Bootstrap app, which loads Bootstrap 5.3's CSS before the package's stylesheet (the host
  "Bootstrap 5.3"); each member has its own manifest, configuration, page shell, listener, root layout and list page.
  "The consumer" in CON-01 to CON-19 is the Tailwind 4 app, except in CON-07, which names the three apps; CON-20 to
  CON-30 name the plain app, and CON-31 to CON-38, CON-42 and CON-43 the Bootstrap app; CON-44 and CON-47 read two
  apps' builds; CON-45 and CON-46 open the plain app's hook page; CON-48 to CON-56 are the Tailwind 4 app's, and
  CON-57 names the three apps as CON-07 does. Each member's list page is its page at `/`, as the list page.
  Limit: Node's lookup from a member reaches the Tailwind 4 app's install, so CON-27 and CON-38 hold that their builds
  have no Tailwind.
- **Data.** Example data is synthetic.
- **Ids.** A statement keeps its id while its meaning stays. A new behaviour takes the next free number in its group.
  A requirement id from `docs/PRD.md` is written `PRD-K2`. CON-26 and CON-37, the members' peer checks, were
  removed on 2026-12-05 (#482; CON-16 reads each app's Svelte) and are not reused; so were PKG-05, PKG-06, PKG-09
  and PKG-10, the checks of one `exports` path each (#482; PKG-01's table holds every path).
- **One milestone per statement.** Every example of a statement can be run inside the milestone that owns the
  statement. A part written for a later milestone never adds a row, a path or a page to an earlier statement; it
  writes a new statement with the next free id in its own group, which may cite the earlier one ("as PKG-01, for the
  subpath `./x`"). A statement's test arrives with the pull request that makes its last example runnable.
- **What a statement covers.** A statement covers what its examples show; an earlier statement is never widened to
  anticipate a later part's paths or pages.

## 1. The packed package (PKG)

**PKG-01** The packed manifest's `exports` MUST equal this table: the same paths, in any order, and for each path the
same conditions, naming the same files, in the same order.

  | Path | Conditions, in order |
  |---|---|
  | `.` | `types` `./dist/index.d.ts`, `svelte` `./dist/index.js` |
  | `./connection` | `types` `./dist/connection/index.d.ts`, `svelte` `./dist/connection/index.js` |
  | `./local` | `types` `./dist/local/index.d.ts`, `svelte` `./dist/local/index.js` |
  | `./query` | `types` `./dist/local/query.d.ts`, `default` `./dist/local/query.js` |
  | `./styles.css` | `style` `./dist/styles.css`, `default` `./dist/styles.css` |

- Examples (the first row is the real tarball; the others are canaries, each the real packed manifest with the one
  change named, planted in a copy of the tarball's contents):

  | Packed manifest | Result |
  |---|---|
  | the real tarball's | passes |
  | the table's paths in another order | passes |
  | `.` without `types` | finding |
  | `.` as the repository's own `{ "types": "./src/lib/index.ts", "svelte": "./src/lib/index.ts" }` | finding |
  | `.` as the string `"./dist/index.js"` (no conditions) | finding |
  | `.` with `svelte` before `types` | finding |
  | `./styles.css` without `default` | finding |
  | `./styles.css` with `default` before `style` | finding |
  | `./connection` with a third condition, `default` | finding |
  | `./connection` with `default` in place of `svelte` | finding |
  | `./local` with `types` `./dist/connection/index.d.ts`, the declarations of another file | finding |
  | `./query` with `svelte` in place of `default` | finding |
  | `./query` absent | finding |
  | a path `./extra` the table does not hold | finding |
  | no `exports` field | finding |

  Each finding names the path, what the manifest holds there and what the table holds. That each file is in the
  tarball is publint's check (PKG-02); that each path resolves in a consumer's build is the consumer project's
  (CON-09, CON-10, CON-15, CON-48). Break that turns it red: the `types` condition left out of the root export.
- Reason: the table is the package's public surface; removing a path or a condition is a breaking change (PRD-K3).
  A resolver takes the first condition it knows, so the order is part of it: `types` first, for TypeScript. The
  paths whose modules hold Svelte code (the components, and the runes of the connection helper and the local data
  source's wrapper) carry `svelte`, which a Svelte-aware bundler resolves (PRD-K2, PRD-B20, PRD-B21). The query
  function holds none and runs on a Node server, so `./query` carries `default`, which plain Node resolves (PKG-11
  runs it), and maps straight to the module, which imports nothing at run time (LOCAL-07), not to an index. With
  `style` and `default`, one import line of `./styles.css` serves every host (PRD-T3): MEASURED 2026-11-18 in a probe
  (three packed stubs installed with pnpm 12.19.0, built with Vite 8.3.8 and, for Tailwind, `@tailwindcss/vite`
  4.3.5), the specifier resolves from a JavaScript import, a CSS `@import` and a Tailwind 4 `@import ...
  layer(components)`; with `style` alone the JavaScript import fails. A `types` file of another module passes publint
  and a check that the file exists, while a consumer's type check fails on any name that module lacks; the table names
  each file.
  The repository's own `exports` point at `src/lib` for the site's workspace link, and only pnpm replaces them from
  `publishConfig` when it packs, so the check reads the tarball's manifest and never the repository's.
- Layer: pack.
- Traces: PRD-K2, PRD-K3, PRD-T3, PRD-B20, PRD-B21.

**PKG-02** publint MUST report no error and no warning on the tarball.
- Examples (the first row is the real tarball; the second is a canary planted in a copy of its contents):

  | Tarball | publint |
  |---|---|
  | the real tarball | 0 errors, 0 warnings |
  | the real contents with the packed manifest's `svelte` condition pointing at `./dist/missing.js` | at least one error, found |
  | the real contents with the packed manifest's `repository` field set to a value for which publint reports its rule `INVALID_REPOSITORY_VALUE` at the level warning | that rule at that level, found |

  publint's suggestions are listed in the output and do not fail. When publint reads no package or exits without a
  report, the check reports "could not check", which blocks like a finding. Break that turns it red: the manifest's
  `files` field leaves out `dist`.
- Reason: publint checks the published shape the way consumers' tools read it (READ, publint.dev); a warning there
  marks a published shape that some consumers' tools read differently from ours.
- Layer: pack.
- Traces: PRD-K2.

**PKG-03** The tarball MUST hold only `package.json`, `README.md`, `LICENSE`, `NOTICE` and, under `dist/`, files
ending in `.js`, `.svelte` or `.d.ts` whose names contain no `.test.` and no `.spec.`, and one `.css` file, the
target of the `./styles.css` export (PKG-01).
- Examples (the first row is the real tarball; every other row is a canary: the file planted in a copy of its
  contents):

  | File in the tarball | Result |
  |---|---|
  | the real tarball's files | passes |
  | `dist/index.js`, `dist/DataTable.svelte`, `dist/DataTable.svelte.d.ts`, `dist/styles.css` | passes |
  | `dist/DataTable.test.js` | finding: a test file |
  | `dist/sort.spec.d.ts` | finding: a test file |
  | `src/lib/index.ts` | finding: source outside `dist/` |
  | `site/server.ts` | finding: the site |
  | `consumer/package.json` | finding: the consumer project |
  | `dist/app.css` beside `dist/styles.css` | finding: a second stylesheet (THEME-04 of `spec/table.md`) |
  | `.npmrc` | finding: not listed |

  That a listed file is present is not this statement's (PKG-02, PKG-04 and the README's own part check that). When
  the tarball cannot be listed, the check reports "could not check". Break that turns it red: the manifest's `files`
  field removed, so the whole repository is packed.
- Reason: what is not listed is either noise a consumer downloads or something that should never leave the
  repository; the build of the component files from `src/lib` also copies test files beside them unless they are
  kept out, so the list is checked on the tarball, not on the configuration. `LICENSE` and `NOTICE` travel with the
  code, as the MIT licences of the adapted code ask; that they are there is PKG-04.
- Layer: pack.
- Traces: PRD-K2.

**PKG-04** The tarball MUST hold `LICENSE` and `NOTICE`, each with the same bytes as the repository's file of that name.
- Examples (the first row is the real tarball; the others are canaries, the tarball's contents planted in a copy):

  | Tarball | Result |
  |---|---|
  | the real tarball | passes |
  | the real contents without `NOTICE` | finding |
  | the real contents without `LICENSE` | finding |
  | the real contents with a `NOTICE` that differs from the repository's | finding |

  Break that turns it red: the manifest's `files` field lists `dist` only, so the package manager adds `LICENSE` by
  itself but not `NOTICE`.
- Reason: the MIT licences of the adapted code ask that their notice is kept with every copy, and the `NOTICE` file
  holds it; the package manager packs `LICENSE` without being asked but never `NOTICE`.
- Layer: pack.
- Traces: PRD-L1, PRD-K2.

**PKG-07** A `.svelte` or `.js` file in the tarball MUST NOT import a relative module whose path ends in `.ts`.
- Examples (the check runs every row on a copy of the tarball's contents):

  | File in the tarball | Result |
  |---|---|
  | the real tarball's files | passes |
  | `import { x } from "./messages.ts";` planted in `dist/Pagination.svelte` | finding |
  | the same line planted in `dist/index.js` | finding |
  | `import type { T } from "./types.ts";` planted in a `.d.ts` file | passes (declaration files are not run) |

  When no `.svelte` or `.js` file is read, the check reports "could not check". Breaks that turn it red: a `.ts`
  specifier left in a `.svelte` file of `src/lib`, or a value import ending in `.ts` in a `.ts` module of `src/lib`,
  including the inline-type import `import { type X } from "./x.ts"`, which TypeScript keeps as
  `import {} from "./x.ts"`.
- Reason: `svelte-package` leaves relative specifiers as written unless `rewriteRelativeImportExtensions` is set,
  which this package does not set, and TypeScript erases only `import type` and `export type` (with
  `verbatimModuleSyntax`, which this package sets); a `.ts` specifier in a built file fails a consumer's build with an
  unresolved import, and publint does not see it (MEASURED 2026-11-24, svelte-package 3.0.3, TypeScript 6.0.3).
- Layer: pack.
- Traces: PRD-K2.

**PKG-08** A dependency of the packed manifest MUST NOT use a local or workspace link.
- Examples (the first row is the real tarball; the others are canaries, each a packed manifest planted in a copy of
  the tarball's contents):

  | In the packed manifest | Result |
  |---|---|
  | the real tarball's | passes |
  | `dependencies` `{ "esm-env": "npm:esm-env@1.2.2" }` | passes |
  | `dependencies` `{ "esm-env": "~1.2.1" }` | passes |
  | `dependencies` `{ "esm-env": "workspace:^" }` | finding |
  | `dependencies` `{ "esm-env": "link:../esm-env" }` | finding |
  | `dependencies` `{ "esm-env": "file:../esm-env-1.2.1.tgz" }` | finding |
  | `dependencies` `{ "esm-env": "./esm-env" }` | finding |
  | `dependencies` `{ "esm-env": "catalog:" }` | finding |
  | `dependencies` `{ "esm-env": "npm:esm-env@workspace:*" }` | finding |
  | `optionalDependencies` `{ "x": "portal:../x" }` | finding |
  | `peerDependencies` `{ "svelte": "workspace:*" }` | finding |
  | `dependencies` `["esm-env"]` (not a mapping of names to strings) | finding |
  | `devDependencies` `{ "x": "workspace:*" }` | passes: not read |

  The fields read are `dependencies`, `optionalDependencies` and `peerDependencies`; a field that is absent passes.
  A value is read with surrounding whitespace removed and an `npm:<name>@` alias unwrapped. It is a link when it
  starts with `link:`, `file:`, `workspace:`, `portal:`, `catalog:` or `git+file:` (in any case), with `.`, `/`, `\`
  or `~/`, or with a drive letter and `:\` or `:/`, or when it holds no `:` and ends in `.tgz`, `.tar.gz` or `.tar`
  (a tarball's file name; a tarball URL is not a link). When the packed manifest cannot be read, the check reports
  "could not check". Break that turns it red: a `link:` dependency in the repository's manifest, which pnpm packs as
  written.
- Reason: a consumer's package manager cannot resolve a path on our disk or a workspace or catalog of ours, so a
  published package holding one cannot be installed. pnpm rewrites `workspace:` and `catalog:` when it packs but
  leaves `link:`, `file:`, `portal:`, `git+file:` and a path as written (MEASURED 2026-12-03, pnpm 12.19.0), so the
  check reads the tarball, not the repository's manifest (which SUP-04 of `spec/release.md` reads).
  `devDependencies` are never installed by a consumer.
- Layer: pack.
- Traces: PRD-K2.

**PKG-11** A plain `node` process MUST import `createLocalQuery` from `@coding_doc/sveltedt/query` of the packed
package, resolved inside the packed package, and answer with it.
- Examples (each row runs `node` with no loader and no flag in a new folder that holds a `package.json` named `probe`
  and the tarball's contents under `node_modules/@coding_doc/sveltedt/`; the process imports the path, prints where
  `import.meta.resolve` puts it and the answer of `createLocalQuery({ rows: R, columns: { id: {} }, locale: 'en' })`
  to `{ limit: 2 }`, R being the 25 rows `{ id: 'r0' }` to `{ id: 'r24' }`):

  | Tarball contents | Result |
  |---|---|
  | the real tarball's | passes: resolved to the folder's `node_modules/@coding_doc/sveltedt/dist/local/query.js`; rows r0, r1, total 25, unfilteredTotal 25 |
  | the manifest with `exports["./query"]` `{ "types": "./dist/local/query.d.ts", "svelte": "./dist/local/query.js" }` (run for real) | finding: the import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` |
  | the real tarball's, the answer read as resolved outside the folder's `node_modules` | finding |

  When `node` does not start or prints nothing the check can read, the check reports "could not check".
- Reason: PRD-K2's `default` condition exists so that plain Node, which runs a SvelteKit app's server and the site's,
  resolves the path; PKG-01 reads the manifest, this runs it. The folder's own `package.json` has another name because
  Node resolves a package's own name to itself first (self-reference): run inside this repository without it, the
  import resolves to `src/lib/local/query.ts` and passes on any tarball (MEASURED 2026-12-04); the resolved path
  is checked for the same reason.
- Layer: pack (a child process).
- Traces: PRD-K2, PRD-B21.

**PKG-12** The packed manifest MUST NOT have a `sideEffects` field.
- Examples (the first row is the real tarball; the others are canaries, each a packed manifest planted in a copy of
  the tarball's contents):

  | `sideEffects` in the packed manifest | Result |
  |---|---|
  | absent (the real tarball's) | passes |
  | `false` | finding |
  | `["**/*.css"]` | finding |
  | `["./dist/styles.css"]` | finding |
  | `true` | finding |

  When the packed manifest cannot be read, the check reports "could not check".
- Reason: with no field, a bundler treats every module of the package as having side effects, so it keeps a bare
  `import "@coding_doc/sveltedt/styles.css"` (PRD-K2). A field that marks modules free of side effects lets a bundler
  drop one whose import matters: `false` drops the stylesheet, and a list of the stylesheet alone drops any script
  that comes to rely on being imported. SvelteKit removed the field from its packaging guide and its library template
  on 2026-12-02 for that reason (sveltejs/kit#17902, sveltejs/svelte#19491), and none of these packages sets it
  (MEASURED 2026-12-05 with `npm view <name> sideEffects`): bits-ui, @melt-ui/svelte, flowbite-svelte,
  @skeletonlabs/skeleton-svelte, svelte-headless-table, @tanstack/svelte-table, @tanstack/table-core, svelte-sonner,
  @svar-ui/svelte-grid. `true` says what the absent field says, so it is refused too: one rule, no field. The cost
  (INFERRED, not measured): a bundler keeps the root export's component the application does not import.
- Layer: pack.
- Traces: PRD-K2.

## 2. The consumer project (CON)

**CON-01** The consumer test MUST install SvelteDT with the package manager from the tarball into a copy of the
consumer project, and leave the committed consumer project unchanged.
- Examples (the test copies the files git tracks under `consumer/`, and nothing else, to a temporary folder, installs
  the copy from its copied lockfile unchanged, then adds the tarball with one package-manager command that takes the
  package from the tarball's path, not from the registry (`pnpm add -D --prefer-offline` and the tarball's path, with
  `-w` at the workspace root, which pnpm requires there once the workspace has two members: ERR_PNPM_ADDING_TO_ROOT,
  MEASURED 2026-12-04, pnpm 12.19.0;
  `--offline` fails on a clean runner, whose metadata cache is empty after a frozen install: "Failed to resolve ... in
  package mirror", MEASURED 2026-11-23, pnpm 12.19.0); the first three rows are read after that, the others are
  canaries, each planted in a copy, which must be found):

  | What is read | Result |
  |---|---|
  | the copy's `node_modules/@coding_doc/sveltedt`, links followed | lies under the copy's `node_modules/.pnpm/`, and holds exactly the tarball's files, with the same names and bytes |
  | the copy's lockfile | records the tarball as the source of `@coding_doc/sveltedt` |
  | `consumer/package.json` and `consumer/pnpm-lock.yaml` in the checkout | the same bytes after the test as before it, and neither names `@coding_doc/sveltedt` |
  | `@coding_doc/sveltedt` named in the committed `consumer/package.json` (any dependency field) | finding |
  | the copy's installed package resolving to a folder of the repository outside the copy | finding |

  The copy includes the consumer's own tracked package-manager settings (SUP-10 of `spec/release.md`). When the copy
  holds no installed `@coding_doc/sveltedt`, the check reports "could not check". Break that turns it red: the committed
  `consumer/package.json` given `"@coding_doc/sveltedt": "link:.."`.
- Reason: a package is tested as a consumer gets it: packed, then installed by the package manager into a project of its
  own; a linked install reads the repository instead, so broken `exports`, missing files or types that only resolve
  inside the repository pass unseen. The committed project names no tarball, so its frozen install never meets a tarball
  whose checksum changes with every build, and no `file:` entry is committed. A reader of the README quick start adds
  the package the same way, with the same command form (`pnpm add -D @coding_doc/sveltedt`): as a development dependency,
  which the Node adapter bundles into the app's server build ("Development dependencies will be bundled into your app",
  READ, svelte.dev/docs/kit/adapter-node); the Svelte documentation recommends neither form (READ, its packaging, FAQ
  and adapter pages), so this one is stated here once. The two installs run in the consumer test itself; if they ever
  move into a workflow step, the review of that step holds them frozen and this statement must be revisited.
- Layer: consumer files.
- Traces: PRD-W8.

**CON-02** The consumer's server-rendered list page MUST hold the table with the 20 rows of its fixed list.
- Example: `GET /` to the consumer's production server: status 200, and the HTML of the body, read without running
  any script, holds exactly one `table`, whose `caption` reads "Orders" and then the table's hidden sort sentence
  ("Column names that are buttons sort the table.", its column being sortable, CON-18), with 20 body rows whose first
  cells read the fixed list's entries in its order ("Order 07", "Order 03", ... "Order 08", as LIST-02 of
  `spec/site.md`). Break that turns it red: the component reads `window` while it renders.
- Reason: most Svelte applications render on the server. A render that touches a browser global (`window`,
  `document`, `localStorage`) throws there, and the page then holds no table, so this example is also the proof that
  the component renders without browser globals (PRD-K4).
- Layer: consumer HTTP.
- Traces: PRD-K4, PRD-W8.

**CON-03** The consumer's server-rendered HTML MUST NOT hold a `style` attribute.
- Examples (the test runs every row; no element of the HTML, as an HTML parser reads it, may have a `style`
  attribute; text that only contains the letters `style=` inside a cell is not an attribute):

  | Request | The response | `style` attributes |
  |---|---|---|
  | `GET /` | status 200, holding the table of CON-02 (otherwise "could not check") | none |
  | `GET /no-such-page` | status 404, the HTML error page (otherwise "could not check") | none |

  Break that turns it red: SvelteKit's default page shell wrapper `<div style="display: contents">` kept in
  `consumer/src/app.html`.
- Reason: under the strict policy a static `style` attribute raises a report (PRD-S1, MEASURED in Chromium), and
  server-rendered HTML is where such attributes appear: in the page shell and in markup a component renders.
- Layer: consumer HTTP.
- Traces: PRD-S1, PRD-W8.

**CON-04** The consumer server's HTML responses to the list page and to a page that does not exist MUST each carry a
`Content-Security-Policy` header that is the strict policy with one fresh nonce added to `script-src` and, as its only
other addition, the `style-src-attr` allowance of PRD-W8.
- Examples (the test runs every row; `N1` and `N2` are the nonces of the two responses; the hash is the one measured on
  2026-11-17 for the announcer's style, recomputed as PRD-D3 says when SvelteKit changes that style):

  | Request | `Content-Security-Policy` |
  |---|---|
  | `GET /` | `default-src 'self'; script-src 'self' 'nonce-N1'; style-src 'self'; style-src-attr 'unsafe-hashes' 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=' 'report-sample'` |
  | `GET /` again | the same, with `'nonce-N2'`, `N2` different from `N1` |
  | `GET /no-such-page` (an HTML 404 page) | the same form, with its own nonce |

  The directives may come in any order; `style-src` carries no nonce, no hash and no `'unsafe-inline'`; `style-src-attr`
  carries exactly `'unsafe-hashes'`, the hash of SvelteKit's route announcer style and `'report-sample'`; no directive
  carries `'unsafe-eval'`. Break that turns it red: `'unsafe-inline'` added to `style-src` in the consumer's policy
  configuration.
- Reason: the framework's own bootstrap is an inline script, which the strict policy allows only by a nonce; the
  nonce is what the consumer adds for its own scripts (PRD section 4.4), the component needs none, and a nonce that
  repeats across responses protects nothing. Where the nonce sits is what it allows: in `script-src` only; the one
  `style-src-attr` hash allows only the framework's announcer style (PRD-W8, MEASURED in three engines on
  SvelteKit 2.21.1 and 3.2.0), so no other inline style is allowed.
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-05** The list page of the consumer MUST load the listener from its own origin so that it runs before every
other script of the page.
- Example: `GET /`: the HTML holds a `script` element with a `src` that is a path on the consumer (it starts with one
  `/` and names no scheme or host), which the server answers with 200 and the bytes of the listener, and which
  has no `async`, no `defer` and no `type` attribute; every other `script` element comes after it, or is a module
  script without `async`. Such a script runs as the parser reaches it, so the listener runs first. Break that turns it
  red: the listener's element placed after the framework's bootstrap script.
- Reason: the listener must record every violation from the page's first script on; a listener that starts late
  misses them, and any check of the page's violations would then prove nothing.
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-06** The consumer's list page, built for production, MUST hydrate in place.
- Example: open `/` in each engine: once the page is hydrated, the `table` element the browser built while parsing the
  server's HTML, taken before any of the page's scripts runs, is still in the document; it was not replaced by a new
  one. A page that is not hydrated within the test's time limit fails. Break that turns it red: the list page renders
  the table inside a branch that differs between the server and the browser, so hydration finds a different structure
  and Svelte renders the table again.
- Reason: a structural mismatch between the server's HTML and the browser's render makes Svelte throw the server's
  markup away and render again, which costs the work and can move focus and scroll (INFERRED). A production build does
  this without a word (its hydration warnings exist only in development), so the only proof there is the element itself;
  the warnings are CON-08's.
- Layer: consumer browser.
- Traces: PRD-K4.

**CON-07** With the `style-src-attr` allowance of PRD-W8, each page of the three apps, built for production, MUST
raise no policy violation on a first load, on a client-side navigation to another page or on a client-side navigation
back to it.
- Examples (each app's production server; the test runs every row in each engine and reads the entries of the page's
  listener (CON-05, CON-24, CON-35), each time once an image the test asks for from a host of its own, which the policy
  blocks, has given its own entry, which is not counted, as CON-30 counts):

  | App | Pages | Entries |
  |---|---|---|
  | the Tailwind 4 app | `/`, `/cells`, `/connection`, `/first-page`, `/local`, `/slow`, `/status`, `/status?busy`, `/theme`, `/theme?rows=0`, `/theme?wrap`, `/url-query`, `/column-state`, `/guarded`, `/sticky`, `/transport` | none |
  | the plain app | `/`, `/hook` | none |
  | the Bootstrap app | `/`, `/theme`, `/theme?rows=0`, `/theme?app` | none |

  Each page is opened and read once hydrated (`/sticky`: and once its "Mount" button, which draws its table, is
  pressed), its table shows with its first body row (none on `/slow` and `/status`, which stay loading, or on
  `/theme?rows=0`, which is empty; on `/connection`, its first five rows) and two frames have passed, so the effects
  of that render have run. Then a press of a link added after hydration, as in CON-30, goes to the app's list page
  `/` (from `/` itself, to the Tailwind 4 and Bootstrap apps' `/theme` or the plain app's `/hook`), and a second one
  back to the page; each is shown to stay on the page's window, not a full load, ends once the earlier page's table
  has left the document, and is read in the same way once that page shows. A state a page reaches later, by time or
  by a test's input (the slow page's "Cancel" from 6 seconds of loading, the states CON-17 and CON-49 drive), is not
  read here: the component's states under the strict policy are PRD-S1's client-rendered half, on the test site
  (`spec/site.md`). Break that turns the rows red: a `style` attribute on an element of the plain app's `/hook` page
  (the row of `/hook` on its first load, the row of `/` on its navigation to `/hook`).
  Canary, the counting shown to find an entry on each step: in CON-30's control (the plain app built without the
  allowance) with a second planted route `/canary` whose page holds a `style` attribute, its first load of `/` gives one
  `style-src-attr` entry (the route announcer's style), and a client-side navigation to `/canary` adds one more (its
  planted style); both found.
  Before a first load's entries are read, each row checks that the base64 SHA-256 of SvelteKit's route announcer's
  `style` attribute is among the hashes of the policy the page was served with; if not, it fails with "the route
  announcer's style no longer matches the allowance's hash: recompute it (docs/accessibility.md, "The route
  announcer's policy allowance", PRD-D3)": SvelteKit changed the announcer's style, so the allowance's hash is stale.
  A page served without a policy header fails as "could not check". The canary's control, whose policy lacks the
  hash, is shown to fail that check.
- Reason: PRD-S1 asks for no violation on every page of the server-rendered consumer project under PRD-W8's policy,
  after a first load and after a client-side navigation. A first load parses the server's HTML and hydrates it; a
  client-side navigation renders the next page in the browser, where the component creates its markup itself. A
  `style` attribute, an inline style or a script the policy does not allow is blocked either way: the reader's page
  loses it, and the browser raises a violation, which a reader's report endpoint would receive. The server HTML
  holding no `style` attribute (CON-03) does not show what the browser renders.
- Layer: consumer browser.
- Traces: PRD-S1, PRD-W8, PRD-D3.

**CON-08** Opening the consumer's list page on its development server MUST raise no hydration warning.
- Examples (the test runs every row in each engine, records the console from the start, and reads it once the page is
  hydrated, or fails at the test's time limit; a warning is a console message that the page's scripts write and whose
  text contains `[svelte] hydration_`; the second row shows, in each engine, that the test reads such a message):

  | Consumer | Warnings |
  |---|---|
  | the real consumer project's list page | none |
  | a second route `/mismatch`, planted in the copy the development server runs, whose page renders an `img` whose `src` differs between the server and the browser | at least one `[svelte] hydration_attribute_changed`, found |

  The second row shows the test sees a warning when there is one (MEASURED 2026-11-23 on SvelteKit 3.4.0 in Chromium,
  Firefox and WebKit; Chromium and WebKit write the text with `%c` style markers, Firefox without). Messages the browser itself logs (a failed request,
  a policy report) are not warnings in this sense. Break that turns it red: the second row's change made to the real
  list page.
- Reason: Svelte writes its hydration warnings with their `[svelte]` text only in development (a production build
  is silent on a structural mismatch and writes at most a bare link for a changed attribute), so the development
  server is where every mismatch Svelte reports becomes visible. It runs with SvelteKit's development policy, which
  is looser than the strict policy; the policy checks (CON-03, CON-04) are on the production build only.
- Layer: consumer browser.
- Traces: PRD-K4.

**CON-09** The consumer's type check MUST pass with SvelteDT's types resolved from the installed package.
- Examples (the type check is the one the repository uses, `svelte-check` 4.7.0 or later, which has `--config`, run in
  the copy of CON-01 with `--config vite.config.js`, the copy's own configuration file (SvelteKit 3 reads no
  `svelte.config.js`), so that no configuration outside the copy is read, and `--tsconfig` naming the copy's
  `tsconfig.json`, which extends `$app/tsconfig`, the file SvelteKit 3 writes under `node_modules/$app/tsconfig.json`
  (MEASURED 2026-11-23, SvelteKit 3.4.0), and includes only `src`, so that the adapter's build output is not read; the
  consumer's `src/lib/query-types.ts`, which no page imports, calls `createLocalQuery` from
  `@coding_doc/sveltedt/query` with the list page's 20 orders and assigns its answer to a typed constant; the second and
  third rows are canaries planted together in one copy of the consumer project, each found by its own file's error):

  | Consumer | Type check |
  |---|---|
  | the real consumer project | 0 errors |
  | a copy with a page that passes `rows={42}` to `DataTable` | at least one error on that line, found |
  | the same copy with `rows: 42` passed to `createLocalQuery` in `src/lib/query-types.ts` | at least one error on that line, found |

  The second and third rows show the types of `.` and `./query` are SvelteDT's own: had they resolved to nothing, the
  wrong value would pass. When the type check reads no file or exits without a report, the check reports "could not
  check". Breaks that turn it red: the packed manifest's `types` condition names a file the tarball does not hold;
  `./query`'s `types` condition names another module's declarations.
- Reason: types that resolve inside the repository can still fail from an installed package; a consumer's type check
  is where that shows, and it is the proof PRD-W8 names for broken types.
- Layer: consumer files.
- Traces: PRD-K2, PRD-W8.

**CON-10** The component's styles MUST apply in the consumer through one import of the package's stylesheet by its
public specifier.
- Examples (in the Tailwind 4 app of the consumer project (PRD-W8), whose stylesheet holds `@import "tailwindcss";` and
  then `@import "@coding_doc/sveltedt/styles.css" layer(components);`, as PRD-T3 tells a Tailwind 4 application to write;
  the test opens `/` in each engine and measures the caption as A11Y-13 of `spec/table.md` does; the second row is a
  canary, a copy without the second import, which must be found):

  | Consumer | Caption |
  |---|---|
  | the real consumer project | visually hidden: its bounding box at most 1 by 1 CSS px |
  | a copy without the import of `@coding_doc/sveltedt/styles.css` | larger than 1 by 1 CSS px, found |

  Only the package's stylesheet hides the caption; the second row shows that no rule of the consumer's own files does
  it instead. The second row's copy is the one the development server runs (CON-08), which goes without the import.
  Break that turns it red: the import removed. The other two apps' import lines are CON-29's and CON-40's.
- Reason: a consumer who installs the package and leaves out the line gets an unstyled table; the consumer project
  must show the line the documentation will tell consumers to write, and show that it is enough.
- Layer: consumer browser.
- Traces: PRD-T3, PRD-W8.

**CON-11** The package manager's peer check in the consumer copy MUST report no issue that names `@coding_doc/sveltedt`.
- Examples (the test runs the peer check for the Tailwind 4 app alone, `pnpm --filter sveltedt-consumer peers check`,
  in the copy of CON-01 after the tarball is added, and reads the issues of its report that name `@coding_doc/sveltedt`;
  the other apps' Svelte is CON-16's; when the command gives no report, or the planted run does not fail with an
  issue that names `@coding_doc/sveltedt` and the planted range (a failure for another package's peer, or another
  range, has not seen it), the check reports "could not check";
  the second row is a canary, a tarball whose packed manifest is planted with the range, added to its own copy, which
  must be found):

  | `peerDependencies.svelte` of the added tarball | `pnpm peers check` |
  |---|---|
  | the real tarball's range | no issue names `@coding_doc/sveltedt` |
  | a range above the Svelte version the copy installs (`^6.0.0` against 5.x) | an unmet peer `svelte` wanted by `@coding_doc/sveltedt`, found |

  An issue that names only the consumer's own packages is not this statement's. Break that turns it red: the packed
  manifest's peer range raised above the Svelte version the consumer's lockfile holds.
- Reason: the add command only warns when the installed Svelte is outside the peer range and still exits 0 (MEASURED in
  this project's probe); the peer check is the package manager's own command that fails on it, so a consumer whose
  Svelte the range refuses cannot pass unseen.
- Layer: consumer files.
- Traces: PRD-K2, PRD-W8.

**CON-12** In the consumer's Tailwind 4 app, every element of the table MUST have the computed values of THEME-10's
literal table.
- Example: the Tailwind 4 app of the consumer project (PRD-W8), its stylesheet as CON-10 states, Tailwind's Preflight
  on, renders THEME-10's table; every row of THEME-10's literal table holds there, and the caption measures at most 1
  by 1 CSS px. Break that turns it red: a table part that sets no border style of its own, which Preflight's
  `border: 0 solid` then makes `solid` (MEASURED 2026-12-02 on the region and the table, three engines).
- Reason: the third host of PRD-T11 (a); Preflight is a reset loaded first, as Bootstrap's reboot is.
- Layer: consumer browser.
- Traces: PRD-T11, PRD-W8.

**CON-13** In the consumer's Tailwind 4 app, a utility on a wrapper MUST override the stylesheet's cell padding
without `!`.
- Example: the table of THEME-10 inside `<div class="[&_td]:p-2">`: every body cell's padding computes to `8px` on each
  side; the app's built CSS holds no `!important` for it. Break that turns it red: the utility written `[&_td]:p-2!`.
- Reason: a Tailwind application restyles the table with its own utilities, which the layered import puts above the
  stylesheet (PRD-T11 (b), PRD-T3).
- Layer: consumer browser.
- Traces: PRD-T11, PRD-T3.

**CON-14** The consumer's production client build MUST NOT hold the English fault texts of the console line of the
table and the pager (RND-17 and PAGE-41 of `spec/table.md`) or the fixed text of the development warning of STK-10, and
MUST hold that line's production form (`SvelteDT: ` and the code) and every fault code as a string.
- Examples (consumer files: the test reads each fault code and its text from the `texts` object inside `faultLine` in
  `src/lib/faults.ts`, so a new fault is covered, and the fixed parts of the template `stickyWarning` returns there,
  and reads every `.js` file under the build's `client/` folder; a code counts when it stands in quotes):

  | Client build, or what `faults.ts` gives | Then |
  |---|---|
  | the consumer's production build | no file holds a text; `SvelteDT: ` and every code are in some file |
  | one text planted into a file of it | a finding naming the file and the text |
  | the warning's fixed text planted into a file of it | a finding naming the file and the text |
  | `SvelteDT: ` removed from every file of it | a finding |
  | one code removed from every file of it | a finding naming the code |
  | a `texts` entry that is not a plain name with a plain string of printable ASCII without `"` or `\` (a bundler could write it escaped or split) | could not check, naming the entry |
  | a fixed part of the warning's template that is not a plain string of printable ASCII without `"` or `\` | could not check, naming the part |
  | no text read, no part of the warning read, or no `.js` file in the build | could not check |

  Break that turns it red: a fault text or the warning written behind a check that is true in production (measured:
  with `faultLine`'s `!DEV` return made unreachable, the check names all 35 texts in the chunk that holds them; with
  the `!DEV` returns of `stickyWarning` and of the table's effect that calls it both made unreachable, it names the
  warning's two parts, while either one alone still keeps them out).
  Limits: the texts are searched as written, so a bundler that splits one string literal would hide it; only `.js`
  files are read, which is what the consumer's build emits as script.
- Reason: `esm-env`'s `DEV` is false under the production condition, so the bundler drops what sits behind it: the
  fault texts would otherwise sit in every bundle (and a development warning reach every user's console); the codes stay,
  so a developer who meets a blank table in production has a word to search for.
- Layer: consumer files.
- Traces: PRD-D3, PRD-B14.

**CON-15** The consumer's connection page, built for production, MUST show the rows and the pager that
`createConnection`, imported from `@coding_doc/sveltedt/connection` of the installed package, maps from its `send`'s
answers, and load the page a press of the pager asks for.
- Example (consumer browser): the connection page is the consumer's page at `/connection`. It renders a `DataTable`
  with the caption "Orders" and a `Pagination` labelled "Orders pages" from one `createConnection` with the query
  `{ limit: 5 }`, whose `send` fetches the request in the bracketed form from the page's own route
  `/connection/orders`, which answers from the list page's fixed list (CON-19); with no search and no filter: `draw` as
  sent, `recordsTotal` and `recordsFiltered` 20, and as `data` the rows `start` to `start + length` of that list. The
  test opens `/connection` in each engine:

  | Step | The table's body rows (first cells) | The pager |
  |---|---|---|
  | once hydrated | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | reads "Showing 1 to 5 of 20 rows" |
  | after a press of "Page 2" | "Order 11", "Order 05", "Order 18", "Order 09", "Order 13" | reads "Showing 6 to 10 of 20 rows" |

  Breaks that turn it red: `onpage` left off the page's `Pagination` (it then shows its invalid-input alert in
  place of the pager, so the first row's pager fails, and no other consumer test does); the `./connection` entry
  removed from the packed manifest's `exports` (the consumer's build then cannot resolve the import, and the check
  reports "could not check"). How the helper maps the two counts is `spec/connection.md`'s; equal counts here do not
  tell them apart.
- Reason: the helper's module holds runes (`connection.svelte.js`), which the consumer's bundler, not this package's
  build, compiles; PKG-01 and PKG-02 prove the export names files the tarball holds, not that a consumer build compiles them into state that
  updates the page. The helper sends its first request on mount, which runs only in the browser, so the proof is
  there; the request's form is `spec/connection.md`'s.
- Layer: consumer browser.
- Traces: PRD-B20, PRD-W8.

**CON-16** Each app of the consumer copy MUST install the lowest Svelte version the packed manifest's peer range
accepts.
- Examples (the check reads `peerDependencies.svelte` of the tarball's `package.json`, which must be a caret range of
  one version, and the version of `svelte` installed in each app of the copy of CON-01: the Tailwind 4 app, `plain/`
  and `bootstrap/`; every row but the first is a canary planted in the state the check reads, each must be found):

  | Peer range | Installed Svelte | Result |
  |---|---|---|
  | `^5.57.1` | 5.57.1 in each app | passes |
  | `^5.99.0` (raised above the consumer's pin) | 5.57.1 | finding |
  | `^5.57.1` | 5.99.0 in the Tailwind 4 app (the consumer moved on, the floor did not) | finding |
  | `^5.57.1` | 5.0.0 in the plain app, 5.57.1 in the others (its pin left behind) | finding that names the plain app |
  | `^5.57.1` | 5.0.0 in the Bootstrap app, 5.57.1 in the others | finding that names the Bootstrap app |
  | `>=5.57.1` or `^5.57.1 \|\| ^6.0.0` | 5.57.1 | finding: not a caret range of one version |

  The consumer's CON-01 to CON-15 then run at the floor; the current Svelte runs in the repository's own tests and the
  test site (the root's pinned `svelte`). Below the floor the consumer does not build: SvelteKit 3.4.0 imports
  `parseCss`, which Svelte 5.20.0 lacks (MEASURED 2026-12-02), so a range lowered with the pin ends as "could not check"
  at the consumer's build. Break that turns it red: `peerDependencies.svelte` raised in `package.json`.
- Reason: PRD-K2 makes the floor the lowest 5.x that CI runs; a floor no build runs can claim a version whose API the
  package no longer compiles against. Each app pins its own Svelte, and Dependabot leaves the pins alone (they move by
  hand with the floor), so a pin left behind in one app is found here, where its install of the tarball only warns
  (CON-11's reason).
- Layer: consumer files.
- Traces: PRD-K2.

**CON-17** A table the consumer's production server renders with `status` `loading`, or with `busy` true, MUST keep
its status line through hydration, and hydration MUST NOT move or resize its region.
- Examples (the status page is the consumer's page at `/status`; it renders a `DataTable` with the caption "Orders"
  and `status` `loading` and no rows, or with `?busy` the list page's 20 orders, `status` `ready` and `busy` true,
  neither of which ever settles. The test opens each row's address in each engine with the page's entry scripts held,
  reads the region's `getBoundingClientRect()` x, y, width and height and the class of the status line, the parent of
  the element with role `status`, once the stylesheets have loaded and before SvelteKit's announcer exists, then
  releases the scripts and reads both again once the page is hydrated and two frames have passed):

  | Address | Before hydration | After hydration |
  |---|---|---|
  | `/status` | class `sdt-status` | the same class and the same box |
  | `/status?busy` | class `sdt-status` | the same class and the same box |

  Break that turns it red: the status line's class made to wait for a client-only state (`view.started` alone, which
  an effect sets after mount): the server renders the line without its room, and the region moves down once the
  effect runs.
- Reason: a page whose first answer is still on its way is rendered on the server in `loading`, and one that refetches
  as it renders in `busy`; STATE-15 and STATE-29 measure only a table mounted in the browser. A line that gained its
  room at hydration would move the table under a pointer already on its way (PRD-B22). The simulated DOM has no layout,
  and the test site only mounts, so the proof is the consumer's production build in a real browser.
- Layer: consumer browser.
- Traces: PRD-B22.

**CON-18** The consumer's list page, built for production, MUST sort its rows by a press of the Order column's sort
button and page them with a `Pagination` labelled "Orders pages" and a `PageSize` in the table's `actions` snippet.
- Example (consumer browser): the list page passes its fixed list to the table sorted by the order it is given and
  sliced to the pager's page, as the site's list page does (LIST-03, LIST-04 of `spec/site.md`), with the page sizes 10
  and 25 and 25 first, offered by `PageSize` above the table (PRD-B9), not by the pager, which holds no select: the
  select's label ends above the table's region and starts at its start, within 1 px. The test opens `/` in each
  engine and takes these steps in order:

  | Step | The table's body rows (first cells) | The pager |
  |---|---|---|
  | once hydrated | the 20 rows of CON-02 | reads "Showing 1 to 20 of 20 rows" |
  | a press of the sort button "Order" | "Order 01" to "Order 20" | |
  | a second press | "Order 20" to "Order 01" | |
  | the page size 10 chosen | "Order 20" to "Order 11" | reads "Showing 1 to 10 of 20 rows" |
  | a press of "Page 2" | "Order 10" to "Order 01" | reads "Showing 11 to 20 of 20 rows" |
  | the page size 25 chosen | "Order 20" to "Order 01" | reads "Showing 1 to 20 of 20 rows" |

  Breaks that turn it red: the page's `onsort` left out (the table is replaced by its invalid-input alert); its rows
  not sliced to the page (20 rows after the page size 10); the offset kept when the size grows (rows 11 to 20 only
  after the size 25).
- Reason: the README quick start shows this page (DOC-01) as the first table a reader writes; this test proves that the
  code the reader copies sorts and pages with the installed package, not only that it renders.
- Layer: consumer browser.
- Traces: PRD-D1, PRD-W8.

**CON-19** The consumer's connection page, built for production, MUST send its global search and the Order column's
text filter to its route `/connection/orders` and show the rows and counts the route answers for them; the route MUST
refuse a request whose paging it cannot answer with HTTP 400, and the page MUST then show the failed state with
"Try again".
- Examples (consumer browser): the page of CON-15, its Order column with a text filter and the helper's `search`,
  `onsearch`, `filters`, `onfilters`, `onreset`, `oncancel` and `onretry` passed to
  `DataTable`. The route reads `search[value]` and `columns[1][search][value]` and keeps the rows whose name contains
  both, ignoring case. The test opens `/connection` in each engine and takes these steps in order:

  | Step | The table's body rows (first cells) | The pager |
  |---|---|---|
  | once the first page shows | 5 rows | |
  | "order 1" typed in the search field "Search", then Enter | "Order 15", "Order 11", "Order 18", "Order 13", "Order 17" | reads "Showing 1 to 5 of 10 rows (filtered from 20 total rows)" |
  | the button "Filter Order" pressed, "0" typed in the field "Filter Order text" of the dialog "Order filter", then Enter | "Order 10" | reads "Showing 1 to 1 of 1 row (filtered from 20 total rows)" |
  | the Order filter's clear button pressed (its name starts "Clear filter Order") | the rows of the second step | reads "Showing 1 to 5 of 10 rows (filtered from 20 total rows)" |

  The route's paging values are whole numbers written in one to nine digits; a request sent straight to the route:

  | Query | Answer |
  |---|---|
  | `draw=1&start=0&length=0` | HTTP 400 |
  | `draw=1&start=0&length=101` | HTTP 400 |
  | `draw=1&start=-1&length=5` | HTTP 400 |
  | `draw=&start=0&length=5` | HTTP 400 |
  | `draw=1&start=1e1&length=5` | HTTP 400 |
  | `draw=1&start=0&length=100` | HTTP 200, the 20 rows |

  With every request to the route answered HTTP 400 and the body "Invalid paging.", the page shows "The data could
  not be loaded." and not the body's text; once the route answers again, a press of "Try again" shows 5 rows.

  The page holds no rows of its own, so every row shown is the route's answer. Breaks that turn it red: `onsearch`
  left off the page's `DataTable` (no search field shows); the route not reading the column's search (the third step
  still shows the second step's rows); `filters` left off (no clear button shows); the route's cap of 100 removed;
  `onretry` left off (no "Try again" shows).
- Reason: the guide `docs/guides/connect-a-server.md` shows this page and its route (DOC-01) as the reader's first
  server connection; this test proves that the search and the filter the reader copies reach a server and come back as
  rows, that the route refuses what it cannot answer, and that the page recovers, with the installed package.
- Layer: consumer browser.
- Traces: PRD-D1, PRD-B20, PRD-W8.

### The plain app (CON-20 to CON-30)

The plain app is PRD-W8's app without Tailwind (convention "The consumer project"). Each of CON-20 to CON-25, CON-28 and CON-29 states
for it what the earlier statement it names states for the Tailwind 4 app, with that statement's examples, could-not-
check cases, reason and layer, read on the plain app's folder (`plain/` of the copy), its production server and its
development server; only what differs is written here.

**CON-20** As CON-01, for the plain app: its installed SvelteDT MUST be the tarball's, and the test MUST leave its
committed manifest unchanged.
- Examples: after the copy's install, the tarball is added in the copy's `plain/` with the same command form as CON-01;
  the copy's `plain/node_modules/@coding_doc/sveltedt`, links followed, lies under the copy's `node_modules/.pnpm/` and
  holds exactly the tarball's files with the same names and bytes; `consumer/plain/package.json` in the checkout has the
  same bytes after the test as before it and does not name `@coding_doc/sveltedt`. Canary: `@coding_doc/sveltedt` named
  in the committed `consumer/plain/package.json`, found. The committed lockfile is CON-01's.
- Reason: as CON-01's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer files.
- Traces: PRD-W8.

**CON-21** As CON-02: the plain app's server-rendered list page MUST hold the table with the 20 rows of its fixed list.
- Example: CON-02's, on the plain app's production server. Canary: a page that holds no table, found.
- Reason: as CON-02's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer HTTP.
- Traces: PRD-K4, PRD-W8.

**CON-22** As CON-03: the plain app's server-rendered HTML MUST NOT hold a `style` attribute.
- Examples: CON-03's two rows, on the plain app's production server. Canary: a `style` attribute in its 404 page, found.
- Reason: as CON-03's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer HTTP.
- Traces: PRD-S1, PRD-W8.

**CON-23** As CON-04: the plain app server's HTML responses MUST each carry the strict policy with one fresh nonce in
`script-src` and, as its only other addition, the `style-src-attr` allowance of PRD-W8.
- Examples: CON-04's three rows, on the plain app's production server. Canary: `'unsafe-inline'` added to `style-src`,
  found.
- Reason: as CON-04's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-24** As CON-05: the plain app's list page MUST load the listener from its own origin so that it runs before
every other script of the page.
- Example: CON-05's, on the plain app's production server, its listener being the copy's `plain/static/csp-listener.js`.
  Canary: the listener placed after the framework's bootstrap script, found.
- Reason: as CON-05's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-25** As CON-09: the plain app's type check MUST pass with SvelteDT's types resolved from the installed package.
- Examples: CON-09's first two rows, run in the copy's `plain/` with its own `vite.config.js` and `tsconfig.json`.
- Reason: as CON-09's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer files.
- Traces: PRD-K2, PRD-W8.

**CON-27** The plain app's production client build MUST hold no stylesheet output of Tailwind.
- Examples (every `.css` file under the plain app's `build/client`; Tailwind 4's output starts its theme layer with
  `@layer theme` and names its own properties `--tw-`):

  | Plain client CSS | Result |
  |---|---|
  | the plain app's production build | neither `@layer theme` nor `--tw-` in any file |
  | one file planted with `@layer theme{` | finding |
  | no `.css` file in the build | could not check |
  | the Tailwind 4 app's own client CSS (the control, read in the same run) without one of the two marks | could not check: the marks are not Tailwind's output |

  Break that turns it red: `@import "tailwindcss";` added to a stylesheet the plain app imports.
- Reason: the plain app is a member of the consumer's workspace, so Node's lookup from it reaches the Tailwind app's
  install and an import of Tailwind would build there (MEASURED 2026-12-03); without Tailwind installed, a reader's
  application would fail on that import. This keeps the plain app what PRD-W8 calls it: no Tailwind.
- Layer: consumer files.
- Traces: PRD-W8.

**CON-28** As CON-06: the plain app's list page, built for production, MUST hydrate in place.
- Example: CON-06's, on the plain app's production server, in each engine.
- Reason: as CON-06's, for the plain app (PRD-W8's app without Tailwind).
- Layer: consumer browser.
- Traces: PRD-K4.

**CON-29** As CON-10: the component's styles MUST apply in the plain app through one import of the package's
stylesheet in its root layout.
- Examples (the plain app's root layout, `src/routes/+layout.svelte`, imports `@coding_doc/sveltedt/styles.css` and
  the app has no stylesheet of its own, as PRD-T3 tells an application without Tailwind to write; measured as CON-10):

  | Plain app | Caption |
  |---|---|
  | the real plain app, production server | visually hidden: its bounding box at most 1 by 1 CSS px |
  | the copy its development server runs, without that import | larger than 1 by 1 CSS px, found |

  Break that turns it red: the import removed.
- Reason: as CON-10's, for the line the README gives an application without Tailwind (DOC-03).
- Layer: consumer browser.
- Traces: PRD-T3, PRD-W8.

**CON-30** Without its `style-src-attr` allowance, the plain app MUST raise exactly one `style-src-attr` violation on
a first load of its list page and none on a client-side navigation that follows (the control run of PRD-W8).
- Examples (the control is a copy of the plain app whose policy configuration lacks the `style-src-attr` entry, built
  for production, with a planted second route `/second`; the test runs in each engine and counts the listener's
  entries whose `effectiveDirective` is `style-src-attr`; each count is taken once an image the test asks for from a
  host of its own, which the policy blocks, has given its own entry (an `img-src` one, not counted), so every earlier
  event has arrived):

  | Step | Entries |
  |---|---|
  | `/` opened, once hydrated | exactly 1, an inline style, and SvelteKit's route announcer has a `style` attribute |
  | a press of a link to `/second`, added after hydration; the window of `/` is still the page's (a client-side navigation) and `/second` shows | still exactly 1 |

  On a first load with no entry the test fails with "the allowance is no longer needed: remove it (PRD-D3,
  sveltejs/kit#11747)"; with more than one, or with one more after the navigation, it fails as a PRD-S1 failure. Break
  that turns it red: the control built with the allowance (no entry on the first load).
- Reason: the allowance is for an upstream defect, SvelteKit's route announcer style (PRD-W8, PRD-D3); the control run
  shows it is still needed, and that it covers the only inline style the plain app raises. That a page with the
  allowance raises none is CON-07's.
- Layer: consumer browser.
- Traces: PRD-W8, PRD-D3.

### The Bootstrap app (CON-31 to CON-43)

The Bootstrap app is PRD-W8's app with Bootstrap 5.3 (convention "The consumer project"). Each of CON-31 to CON-36 and
CON-38 states for it what the plain app's statement it names states, with that statement's examples, could-not-check cases,
reason and layer, read on the Bootstrap app's folder (`bootstrap/` of the copy) and its production server; the canary
rows are the plain app's, planted in the Bootstrap app's part. Only what differs is written here.

**CON-31** As CON-20, for the Bootstrap app: its installed SvelteDT MUST be the tarball's, and the test MUST leave its
committed manifest unchanged.
- Example: CON-20's, with `bootstrap/` and `consumer/bootstrap/package.json`.
- Reason: as CON-01's, for the Bootstrap app (PRD-W8's Bootstrap 5.3 app).
- Layer: consumer files.
- Traces: PRD-W8.

**CON-32** As CON-21: the Bootstrap app's server-rendered list page MUST hold the table with the 20 rows of its fixed
list.
- Example: CON-02's, on the Bootstrap app's production server.
- Reason: as CON-02's, for the Bootstrap app.
- Layer: consumer HTTP.
- Traces: PRD-K4, PRD-W8.

**CON-33** As CON-22: the Bootstrap app's server-rendered HTML MUST NOT hold a `style` attribute.
- Examples: CON-03's two rows, on the Bootstrap app's production server.
- Reason: as CON-03's, for the Bootstrap app.
- Layer: consumer HTTP.
- Traces: PRD-S1, PRD-W8.

**CON-34** As CON-23: the Bootstrap app server's HTML responses MUST each carry the strict policy with one fresh nonce
in `script-src` and, as its only other addition, the `style-src-attr` allowance of PRD-W8.
- Examples: CON-04's three rows, on the Bootstrap app's production server.
- Reason: as CON-04's, for the Bootstrap app. Bootstrap's compiled CSS is part of the app's own static stylesheet, so
  `style-src 'self'` allows it.
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-35** As CON-24: the Bootstrap app's list page MUST load the listener from its own origin so that it runs before
every other script of the page.
- Example: CON-05's, its listener being the copy's `bootstrap/static/csp-listener.js`.
- Reason: as CON-05's, for the Bootstrap app.
- Layer: consumer HTTP.
- Traces: PRD-W8, PRD-S1.

**CON-36** As CON-25: the Bootstrap app's type check MUST pass with SvelteDT's types resolved from the installed
package.
- Examples: CON-09's first two rows, run in the copy's `bootstrap/`.
- Reason: as CON-09's, for the Bootstrap app.
- Layer: consumer files.
- Traces: PRD-K2, PRD-W8.

**CON-38** As CON-27: the Bootstrap app's production client build MUST hold no stylesheet output of Tailwind.
- Examples: CON-27's rows, read on the Bootstrap app's `build/client`. Bootstrap 5.3's compiled CSS holds neither
  mark (MEASURED 2026-12-04, 5.3.9).
- Reason: as CON-27's: the Bootstrap app is a member of the consumer's workspace too.
- Layer: consumer files.
- Traces: PRD-W8.

**CON-42** The Bootstrap app MUST install a Bootstrap 5.3 release.
- Examples (the version in the copy's `bootstrap/node_modules/bootstrap/package.json`):

  | Installed | Result |
  |---|---|
  | `5.3.9` (the pinned one) or `5.3.10` | passes |
  | `6.0.0`, `5.4.0` or `5.30.0` | finding |
  | none installed | could not check |

  Canary: `6.0.0`, found. Break that turns it red: the app's pin moved to a Bootstrap 6 release.
- Reason: PRD-T11 names Bootstrap 5.3 as the host. Dependabot proposes the consumer's updates, a major one in its own
  pull request; without this check an update to another Bootstrap would pass and the app would no longer be the host
  PRD-T11 names.
- Layer: consumer files.
- Traces: PRD-T11, PRD-W8.

**CON-43** The Bootstrap app's served list page MUST link a stylesheet of its own build that holds Bootstrap's rules,
then the package's, then the app's own, with no layer.
- Examples (the stylesheets the production server's `/` links with `rel="stylesheet"`, each read from the Bootstrap
  app's `build/client`; the marks are `--bs-blue:#0d6efd` of Bootstrap 5.3's compiled CSS, `.sdt-` of the package's
  stylesheet and `.app td` of the app's own file; Vite bundles the root layout's three imports into one file in their
  order, MEASURED 2026-12-04):

  | The linked file | Result |
  |---|---|
  | the real build | passes |
  | the package's rules before Bootstrap's, or the app's before the package's | finding |
  | no Bootstrap rule | finding |
  | an `@layer` anywhere in the file, as around the real file (a canary) | finding |
  | the plain app's list page in the Bootstrap app's place, which links a file the Bootstrap build does not hold | finding (the canary) |

  Break that turns it red: Bootstrap's import moved after the package's in the root layout.
- Reason: PRD-T11 loads Bootstrap 5.3 unlayered first, then the stylesheet, then the application's rules, the order
  PRD-D9 advises; the stylesheet's row rule wins over Bootstrap's element rules only by coming later (THEME-10). Its
  canary also shows that a list page served by another app's server is found.
- Layer: consumer HTTP.
- Traces: PRD-T11, PRD-W8.

**CON-39** As CON-28: the Bootstrap app's list page, built for production, MUST hydrate in place.
- Example: CON-06's, on the Bootstrap app's production server, in each engine.
- Reason: as CON-06's, for the Bootstrap app.
- Layer: consumer browser.
- Traces: PRD-K4.

**CON-40** As CON-12: in the Bootstrap app, with Bootstrap 5.3 in force, every element of the table MUST have the
computed values of THEME-10's literal table.
- Example: the Bootstrap app's production server, `/theme?rows=2` and `/theme?rows=0`, in each engine: the root's
  `--bs-blue` computes to `#0d6efd` (Bootstrap 5.3's compiled CSS is in force), then every row of THEME-10's literal
  table holds and the caption measures at most 1 by 1 CSS px. The app's own rule (`.app td`) matches nothing on these
  pages. Breaks that turn it red: Bootstrap's import removed from the root layout (no `--bs-blue`); the package's
  import removed (the caption larger than 1 by 1 CSS px, as CON-29's second row; MEASURED 2026-12-04).
- Reason: PRD-T11 (a) on the Bootstrap 5.3 host in a SvelteKit app, whose bundler joins the three imports; THEME-10's
  values are the same on every host, so the Bootstrap check is what makes this page the Bootstrap host and not a second
  "none". It is also the Bootstrap app's import check, as CON-10 and CON-29 are the other apps'.
- Layer: consumer browser.
- Traces: PRD-T11, PRD-T3, PRD-W8.

**CON-41** As THEME-11, in the Bootstrap app: the app's rule of a class and an element on a body cell MUST override the
stylesheet's padding.
- Example: the Bootstrap app's production server, `/theme?app`, in each engine: with `--bs-blue` computing to
  `#0d6efd`, the four body cells of the table inside `.app` compute `4px` on each side, and those of the table
  "Other table" outside it keep the stylesheet's `8px 10px`. Break that turns it red: the app's rule removed from
  `src/app.css`.
- Reason: PRD-T11 (b) on the Bootstrap 5.3 host: an application restyles the table with an ordinary rule loaded after
  the stylesheet (PRD-D9), as THEME-11 shows on the test site's page.
- Layer: consumer browser.
- Traces: PRD-T11, PRD-D9, PRD-W8.

### The Bootstrap app's CSS stays in its app (CON-44)

CON-44 reads the other two apps' builds; it sits after the Bootstrap app's statements because its marks are CON-43's.

**CON-44** The production client CSS of the Tailwind 4 app and of the plain app MUST NOT hold Bootstrap 5.3's compiled
CSS or the Bootstrap app's `src/app.css`, as read by their marks.
- Examples (every `.css` file under each of the two apps' `build/client`; the marks are CON-43's, `--bs-blue:#0d6efd`
  of Bootstrap 5.3's compiled CSS and `.app td` of the Bootstrap app's `src/app.css`, which a passing CON-43 finds in
  the Bootstrap app's own build; the canary rows are planted in a copy of the state, as CON-27's):

  | Client CSS | Result |
  |---|---|
  | the two apps' production builds | neither mark in any file |
  | one file of the plain app's planted with `.app td{padding:4px}` | finding |
  | one file of the Tailwind 4 app's planted with `--bs-blue:#0d6efd` | finding |

  The could-not-check cases are CON-27's: no `.css` file in the plain app's build, or Tailwind's marks not in the
  Tailwind 4 app's. No other app writes a rule of the class `app`, so `.app td` is the Bootstrap app's alone. Break
  that turns it red: the plain app's root layout importing the Bootstrap app's `src/app.css`.
- Reason: PRD-W8's three apps share no CSS, so each shows its host alone; the apps sit in one workspace, so a relative
  import or Node's lookup can reach another app's files. Tailwind's output in the other two apps is CON-27's and
  CON-38's; the plain app's own rule is CON-47's.
- Layer: consumer files.
- Traces: PRD-W8.

### The plain app's hook page (CON-45 to CON-47)

**The hook page** is the plain app's page at `/hook`. It renders a `DataTable` with the caption "Hooks", two rows and
two columns: "Scoped", whose `class` is `scoped-hook`, and "Global", whose `class` is `global-hook`. The page's own
`<style>` block styles both classes with `padding: 4px`, `.scoped-hook` as an ordinary rule and `.global-hook` written
`:global(.global-hook)`. The stylesheet's cell padding (`.sdt-cell`, `8px 10px` at the default font size) is a rule of
one class, as the stylesheet's selectors have one class at most (PRD-T16), so the `:global(...)` rule ties with it.

**CON-45** On the hook page, the `:global(...)` hook rule of one class MUST win over the stylesheet's cell padding when
the page's CSS loads after the stylesheet, and MUST lose to it when the page's CSS loads first.
- Examples (the plain app's production server, in each engine; the four sides of each Global body cell):

  | The page's style sheets, in document order | Global cells |
  |---|---|
  | as built: the root layout's (the stylesheet), then the page's | `4px` on each side |
  | the same two files with their `<link>` elements swapped in the served HTML | `8px 10px` |

  The second row could not check unless the served page links exactly two style sheets and the document then holds
  the page's rule in its first. Break that turns the first row red: the stylesheet's cell rule given a second class.
- Reason: PRD-D9 promises both outcomes of a single-class hook and advises importing the stylesheet before the
  application's own rules; this shows the tie and its order in a SvelteKit build, where a page's CSS is linked after
  its layouts'.
- Layer: consumer browser.
- Traces: PRD-D9.

**CON-46** On the hook page, a hook class styled by an ordinary rule of the page's `<style>` block MUST NOT reach a cell
the table renders, and the same class written with `:global(...)` MUST.
- Example: the plain app's production server, `/hook`, in each engine: the Scoped body cells keep the stylesheet's
  `8px 10px` and the Global body cells compute `4px` on each side. Break that turns it red: `:global(...)` removed
  from the Global rule (Svelte scopes it and drops it from the build, as the Scoped one).
- Reason: Svelte scopes a component's styles to the elements that component renders, and the cells are the
  table's; a hook that silently does nothing is the support question PRD-D9 anticipates.
- Layer: consumer browser.
- Traces: PRD-D9.

**CON-47** The production client CSS of the Tailwind 4 app and of the Bootstrap app MUST NOT hold the plain app's own
rule, as read by its mark.
- Examples (every `.css` file under each of the two apps' `build/client`; the mark is `.global-hook`, the hook page's
  rule, which the plain app's own client CSS must hold; the canary rows are planted in a copy of the state, as
  CON-44's):

  | Client CSS | Result |
  |---|---|
  | the two apps' production builds | the mark in no file |
  | one file of the Bootstrap app's planted with `.global-hook{padding:4px}` | finding |
  | one file of the Tailwind 4 app's planted with `.global-hook{padding:4px}` | finding |

  Could not check: the plain app's client CSS without the mark. No other app writes a rule of the class
  `global-hook`. Break that turns it red: the Bootstrap app's `src/app.css` holding a `.global-hook` rule.
- Reason: as CON-44's, for the plain app's own CSS, which its hook page brings.
- Layer: consumer files.
- Traces: PRD-W8.

**CON-48** The consumer's local page, built for production, MUST show in the server's HTML the first page that
`createLocalSource`, imported from `@coding_doc/sveltedt/local` of the installed package, computes; hydrate with the
same row elements; and answer a press of the pager and of the sort header.
- Example (consumer browser): the local page is the consumer's page at `/local`. It renders a `DataTable` with the
  caption "Orders" and an Order column sortable ascending and descending, and a `Pagination` labelled "Orders pages",
  from one `createLocalSource` over the list page's fixed list (`rows: () => orders`), `columns: { name: {} }`,
  `tableColumns` (its columns), `locale: 'en'` and the query `{ limit: 5 }`. The test opens `/local` in each engine with the page's entry scripts
  held, as CON-17's, reads the table, then releases the scripts and reads it again once the page is hydrated and two
  frames have passed:

  | Step | The table's body rows (first cells) | The pager |
  |---|---|---|
  | server HTML, before any script of the app | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | reads "Showing 1 to 5 of 20 rows" |
  | once hydrated | the same five row elements, with the same text | the same |
  | after a press of "Page 2" | "Order 11", "Order 05", "Order 18", "Order 09", "Order 13" | reads "Showing 6 to 10 of 20 rows" |
  | then a press of the Order column's sort button | "Order 01", "Order 02", "Order 03", "Order 04", "Order 05" | reads "Showing 1 to 5 of 20 rows" |

  Breaks that turn it red: a source that computes its first page only once mounted (the server's HTML then has no
  rows); `onpage` left off the page's `Pagination`; the `./local` entry removed from the packed manifest's `exports`
  (the consumer's build then cannot resolve the import, and the check reports "could not check"). The last row's first
  page is LOCAL-35's: a sort goes to the first page, so a kept offset would show "Order 06" to "Order 10".
- Reason: the wrapper's module holds runes (`source.svelte.js`), which the consumer's bundler compiles; PKG-01 and PKG-02
  prove the export names files the tarball holds, and LOCAL-34 the server render and hydration with the repository's source, not that a
  consumer's production build of the packed package keeps them.
- Layer: consumer browser.
- Traces: PRD-B21, PRD-W8.

**CON-51** The consumer's first-page page, built for production, MUST show in the server's HTML the first page its
server load fetched with the request `createConnectionRequest` builds, hydrate with the same row elements without a
request, and send the helper's first request, `draw=2`, on a press of "Page 2".
- Example (consumer browser): the first-page page is the consumer's page at `/first-page`. Its server load
  (`+page.server.ts`) imports `createConnectionRequest` from `@coding_doc/sveltedt/connection` of the installed package,
  builds the request of the query `{ limit: 5 }` with the connection page's column map and passes it to `firstAnswer`
  (CON-53), which fetches `/connection/orders` with it (CON-15's route) and gives of the answer only `data`,
  `recordsTotal`, `recordsFiltered`, whether it reports an error and `errorCode` when it is a string; the page passes
  that as `answer`, with the same query and map, to `createConnection`, and renders `DataTable` (caption "Orders") and
  `Pagination` ("Orders pages") as the connection page does. The test records every request the page sends to
  `/connection/orders` from before it opens the page, opens `/first-page` in each engine with the page's entry scripts
  held, as CON-48's, reads the table, then releases the scripts and reads it again once the page is hydrated and two
  frames have passed:

  | Step | The table's body rows (first cells) | The pager | Requests to `/connection/orders` |
  |---|---|---|---|
  | server HTML, before any script of the app (holds no word `draw`) | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | reads "Showing 1 to 5 of 20 rows" | none |
  | once hydrated | the same five row elements, with the same text | the same | none |
  | after a press of "Page 2" | "Order 11", "Order 05", "Order 18", "Order 09", "Order 13" | reads "Showing 6 to 10 of 20 rows" | one, with `draw=2`, `start=5`, `length=5` |

  Breaks that turn it red: a helper that ignores `answer` (the server's HTML then has no rows, and a request goes out
  on mount); a helper that counts from draw 1 after it; a load that returns the whole answer body (its `draw` is in
  the HTML); the `./connection` entry removed from the packed manifest's
  `exports` (the build cannot resolve the imports, and the check reports "could not check").
- Reason: the option exists so the server's HTML shows rows and the browser sends nothing for them (PRD-B20);
  CONN-42 and CONN-43 prove it with the repository's source, this with a consumer's production build of the packed
  package, its server load and its hydration.
- Layer: consumer browser.
- Traces: PRD-B20, PRD-W8.

**CON-52** The consumer's address page, built for production, MUST keep the connection helper's query in the page's
address: its server load fetches the first page of the address's query, a change of the query by the table or the
pager writes it to the address, and Back and Forward show the query of the address they reach, each without a request
for the page's server data.
- Example (consumer browser): the address page is the consumer's page at `/url-query`. One module,
  `src/lib/url-query.ts`, holds the column map of the connection page, the page size 5, and `parse` and `format`, which
  read a query from the address's parameters and write one as them. The keys, in this order, each left out while its
  field has its default: `sort`, `name` for the lead column `name` ascending or `-name` descending; `name`, the Order
  column's text filter; `search`, the global search; `offset`, the page's first row. `parse` reads the address as
  untrusted text: a `sort` other than those two, a `name` or `search` longer than 255 code points, or an `offset` that
  is not one to nine digits gives that field's default, and other keys are ignored. Its server load (`+page.server.ts`)
  reads the address inside `untrack`, builds the request of its query with `createConnectionRequest` (which cannot throw
  for a query `parse` built) and passes it to `firstAnswer`, as CON-51's load does. The page creates the helper with
  that query and answer, and renders `DataTable` (caption "Orders", the Order column sortable ascending and descending,
  with its text filter) and `Pagination` ("Orders pages"). One `$effect` writes the address's query to
  `connection.query` (an equal query does nothing); another writes the helper's query to the address with `goto` when
  its `format` differs from the address's, with `reset: false` so focus and scroll stay where they are, and `replace`
  when the search differs from the address's (no history entry per word typed), else a new history entry. CON-15's
  orders route sorts by the name column when the request's first order entry names it, as DataTables' server-side
  processing does. The test records every request to `/connection/orders` and every request for the page's server data
  (`__data.json`) from before it opens the page:

  | Step | The table's body rows (first cells) | The address's query | Requests |
  |---|---|---|---|
  | open `/url-query?sort=-name&name=1&offset=5`: the server's HTML, then the hydrated page | "Order 14", "Order 13", "Order 12", "Order 11", "Order 10", in both | as opened | none |
  | a press of "Page 3" | "Order 01" | `sort=-name&name=1&offset=10`, a new history entry; focus on the button pressed | one to the orders route, `draw=2`, `start=10` |
  | Back | "Order 14" to "Order 10" again | `sort=-name&name=1&offset=5` | one to the orders route |
  | Forward | "Order 01" again | `sort=-name&name=1&offset=10` | one to the orders route |
  | open `/url-query`, type "1" in the Order filter | "Order 15", "Order 01", "Order 11", "Order 18", "Order 13" | `name=1`, a new history entry | one to the orders route |
  | then a press of "Page 2" | "Order 17", "Order 14", "Order 10", "Order 19", "Order 12" | `name=1&offset=5`, a new history entry | one to the orders route |
  | then type "Order 1" in the search field | "Order 15", "Order 11", "Order 18", "Order 13", "Order 17" | `name=1&search=Order+1` (a search starts at the first page), replacing the entry | one to the orders route |
  | then a press of "Order", and a second | "Order 10" to "Order 14", then "Order 19" to "Order 15" | `sort=name&name=1&search=Order+1`, then `sort=-name&…`, a new history entry each | one to the orders route each, the first with `order[0][dir]=asc` |
  | open `/url-query?sort=up&offset=-3&x=1` | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20", no alert | `sort=up&offset=-3&x=1`, unchanged: no navigation | none |

  No step sends a request for `__data.json`. Breaks that turn it red: a `parse` that drops the filter (the row after
  "Page 2" loses it), a load that reads the address outside `untrack` (Back and the page press request `__data.json`),
  a raw text compare (opening the last address navigates), `goto` without `reset: false` (focus leaves the button), a
  route that ignores the order (the first row's rows).
- Contract check, under this statement (no page): `parse(format(q))` equals `q` for every query the page can reach: sort
  none, `name` ascending or descending; a filter and a search each absent or holding text with a lone space, spaces,
  `&`, `=`, `+`, `%`, `#` and non-ASCII letters, up to 255 code points; offsets 0, 5 and 10. `parse` of each untrusted
  value above (a `sort` of `up`, `name,-name` or `-id`; a `name` or `search` of 256 code points; an `offset` of `-3`,
  `1.5`, `5e2`, ten digits or empty) gives that field's default, the other fields kept.
- Reason: keeping the query in the address is the helper's main use of its writable `query` (#711), and its traps (a
  lossy `parse`, a load that runs again on each navigation, a raw text compare that navigates during hydration, focus
  moved on each page press) are only shown by a consumer's production build of the packed package.
- Layer: consumer browser.
- Traces: PRD-B20, PRD-W8.

**CON-53** When the orders route fails, the consumer's first-page and address loads MUST log the failure on the server
without the route's answer body and return no answer, so the page loads its first page in the browser and shows the
table's own failed state, not an error page; an answer that reports an error goes to the page, as CON-51 allows.
- Example (consumer browser, the development server): both loads get the answer through one module,
  `src/lib/first-answer.ts`, whose `firstAnswer(fetch, request)` fetches `/connection/orders` with the request and gives
  the fields CON-51's load returns, or `undefined` after one `console.error` line that names the failure: the status of
  an answer that is not OK, the name and the system's code of an error the fetch throws (its message can repeat the
  address, a token included), or that the body is not JSON, not an object, or an object that is no page (a list `data`
  and two counts). An answer that reports an `error` is the backend's own failure: it goes to the page, which starts
  failed with "Try again" as CON-51's statement allows, after one line saying it was an error answer. The line never
  holds the body, an error answer's text, a parser's message about the body or the address. In the copy the development
  server runs (not in its build, nor in the repository's route), the orders route is planted to fail while the request
  carries the cookie `sdt-fail`; SvelteKit's server fetch passes the page's cookies on, so the load and the browser's
  own request both meet the fault. Each faulty body holds the text `sdt-secret-body`. For each page, `/first-page` and
  `/url-query`, and each fault, with the cookie set before the page opens, in each engine:

  | `sdt-fail` | The route answers | The server's log, from the load | The page |
  |---|---|---|---|
  | `status` | 500, body `sdt-secret-body` | one line naming 500 | the server's HTML holds no body row; once hydrated, one request to the route and the table's failed state with "Try again"; no error page |
  | `text` | 200, the text `sdt-secret-body` | one line saying the body is not JSON | the same |
  | `null` | 200, the JSON `null` | one line saying the body is not an object | the same |

  In no row does the log or the server's HTML hold `sdt-secret-body` (the `null` row's body cannot hold it: that row
  shows the line's wording). The log is read for the development server's own lines; it also echoes the browser's
  console, marked `(client)`, where the page's `onerror` reports the browser's own failed request. Without the cookie
  the planted route answers as the repository's does, on both pages, and the production server's route answers a page
  with the cookie set (CON-15, CON-51 and CON-52 run on the production build, which has no plant).
- Contract check, under this statement (no page): `firstAnswer` with a stub `fetch` gives no answer and exactly one
  line, worded as above, for an error status, a thrown fetch whose message holds a secret address, a body that is not
  JSON, a JSON `null`, a JSON list, an object with no `data` and a page whose count is no count, none of which the line
  repeats; for an error answer it gives the fields, `error` true, and one line without its text; for a page it gives the
  fields and logs nothing.
- Contract check, under this statement: the planted route exists only in the development server's copy:
  `consumer/src/routes/connection/orders/+server.ts` and the guide that shows it hold no `sdt-fail`, and the plant is
  written into the copy after the production build was made, so that build has none.
- Reason: the loads are code adopters copy. A failure that becomes an error page with nothing logged leaves the reader
  with no table and the operator with no cause; a backend's error body can carry internals, so the line names only
  the kind of failure.
- Layer: consumer browser.
- Traces: PRD-B20, PRD-W8.

**CON-54** The consumer's cells page, built for production, MUST render its `cell` snippets (a link and a formatted
amount), its `heading` and `actions` snippets, and a text and a categorical filter, over `createLocalSource` from the
installed package, and answer the page size, the sort, both filters and the search.
- Example (consumer browser): the cells page is the consumer's page at `/cells`, which the guide
  `docs/guides/cells-and-filters.md` shows (DOC-01). Its rows are the list page's 20 orders, each with an amount of
  its number times 125 and the category "Books", "Games" or "Tools" for its number modulo 3 being 0, 1 or 2. It
  renders a `DataTable` with the caption "Orders" and three columns: Order (a `cell` snippet: a link named the order to
  `/orders/<id>`; a text filter), Category (a categorical filter of the three categories) and Amount (a `cell` snippet:
  a `data` element whose `value` is the number and whose text is the amount in US dollars, `en-US`), the last two
  sortable; `heading` holds the `h1` "Orders" and `actions` the rows-per-page select, sizes 5 and 10. The source is
  `createLocalSource` with `locale: 'en'`, the query `{ limit: 5 }`, and Amount's entry giving the shown text as
  `filterValue`. The test opens `/cells` in each engine and reads it once hydrated:

  | Step | The table's body rows (Order cells) | Also |
  |---|---|---|
  | once hydrated | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | each Order cell holds one link, named the order, to `/orders/o07` and so on; the Amount cells read "$875.00", "$375.00", "$1,875.00", "$125.00", "$2,500.00" in `data` elements valued "875", "375", "1875", "125", "2500"; the Category cells "Games", "Books", "Books", "Games", "Tools"; the `h1` "Orders" precedes the table; the pager reads "Showing 1 to 5 of 20 rows" |
  | 10 chosen in the rows-per-page select | the first ten in the list's order, "Order 07" first and "Order 13" last | "Showing 1 to 10 of 20 rows" |
  | a press of Amount's sort button | "Order 01" to "Order 10" | the first Amount cell reads "$125.00" |
  | "Tools" selected in Category's filter | "Order 02", "Order 05", "Order 08", "Order 11", "Order 14", "Order 17", "Order 20" | a badge for Category; the pager reads "Showing 1 to 7 of 7 rows (filtered from 20 total rows)" |
  | then "Order 1" applied in Order's filter | "Order 11", "Order 14", "Order 17" | a badge for each filter |
  | a press of "Clear column filters", then the search "$1,000.00" | "Order 08" | no badge |

  Breaks that turn it red: Amount's map entry sorting by the shown text (the comma ends "$1,000.00"'s first digit
  group, 1, which the collation puts before 125, so "Order 08" leads the sort); its
  `filterValue` left out (then the search finds no row); the Order cell's link replaced by the text.
- Contract check, under this statement (no page): the guide's `restoredSelection(restored, filter)`, from
  `src/lib/restored-selection.ts`, keeps the restored values that are options of the categorical filter, each once,
  in their restored order, and `''` only while `emptyOption` is true, and gives `undefined` when it keeps none or the
  options are empty (so the page leaves the column's entry out of `filters`): what it gives never shows FILT-32's
  invalid-input alert of `spec/table.md`.

  | `restored` | The filter's options, `emptyOption` | The result |
  |---|---|---|
  | "Tools", "Nope", "Books" | Books, Games, Tools; absent | `{ kind: 'categorical', selected: ['Tools', 'Books'] }` |
  | "", "Games" | Books, Games, Tools; false | `{ kind: 'categorical', selected: ['Games'] }` |
  | "", "Games" | Books, Games, Tools; true | `{ kind: 'categorical', selected: ['', 'Games'] }` |
  | "Tools", "Books", "Tools" | Books, Games, Tools; absent | `{ kind: 'categorical', selected: ['Tools', 'Books'] }` |
  | "Tools" | none; absent | `undefined` |
  | "" | none; true | `undefined` |
  | "Nope" | Books, Games, Tools; absent | `undefined` |

- Reason: the guide shows the first things an adopter does after the quick start (a link and a formatted number in a
  cell, a categorical filter, the heading and actions snippets); this test runs the page the guide shows, with the
  installed package in a production build.
- Layer: consumer browser.
- Traces: PRD-D4, PRD-W8.

**CON-55** The consumer's column-state page, built for production, MUST keep each visitor's column state on its
server: its server load reads the saved state with the first page, so the server's HTML shows the saved order and
hidden columns, and each change the user makes is posted to its state route, one request at a time.
- Example (consumer browser): the column-state page is the consumer's page at `/column-state`, whose module, load and route
  the guide `docs/guides/connect-a-server.md` shows (DOC-01). One module, `src/lib/column-state.ts`, holds `read`, which builds a
  column state from a stored value field by field, and `saver`, which posts each state it is given as JSON to
  `/column-state/state` with `keepalive`, one at a time: a state given while one is on its way waits, a later one
  replaces it, and a failed post is logged with `console.error`. A server module keeps the states in memory by visitor,
  the value of the cookie `sdt-visitor`, at most 1,000, dropping the oldest (no row shows the cap); the load gives out a new visitor (a
  cookie `httpOnly`, `sameSite` `lax`, kept a year) when the request carries none it gave out.
  The load passes the visitor's state through `read` and fetches the first page as CON-51's does, with its map and the
  query `{ limit: 5 }`; the page creates the helper with them and renders `DataTable` (caption "Orders"; Order, the
  name, sortable both ways; Code, the id) with that `columnState` and an `oncolumnstate` that sets it and gives it to
  the `saver`. The state route takes a POST whose `content-type` is `application/json` and whose declared length is at
  most 16,000 bytes, from a visitor the load gave out, stores `read` of its body and answers 204. Each test opens the
  page in a new browser context (a new visitor), waits for the state route's answer to each post, and reads the
  server's HTML (its header row and its 5 body rows) in a context without JavaScript that carries the visitor's
  cookies, before it opens the page:

  | Step | The server's HTML | Once hydrated | Posts |
  |---|---|---|---|
  | open `/column-state` | header row Order, Code | the same; a separator "Order width" (the state's `widths` is `{}`) | none |
  | press "Move earlier Code" in the chooser and Right on the separator "Code width", then reload | header row Code, Order | Code's header cell 160 px wide | two, the last `{ hidden: [], order: ['code', 'name'], widths: { code: 160 } }` |
  | another visitor opens the page | header row Order, Code | the same | |
  | uncheck Code in the chooser, then reload | header row Order only | the same | one more |
  | with every post held, Right three times on "Order width", then each post released | | Order's header cell 180 px wide | two in all: the second with `widths.name` 180 |
  | the first post answered 500, then Right on "Order width" | | the console's error "The column state was not saved: 500." | the next post, `widths.name` 170, answered 204 |
  | a state of unknown and missing ids posted by the test (`{ hidden: ['gone'], order: ['gone', 'code'] }`), then reload | header row Code, Order; no alert | the same | |

  The state route, called by the test with the visitor's cookie unless a row says otherwise: a body of the wrong shape
  (`null`, `[]`) is stored as `read` gives it (204, and the page then shows the default, header row Order, Code); a
  `content-type` of `application/xml` answers 415, and one of `text/plain` 403 (SvelteKit's own origin check); a
  declared length over 16,000 answers 413, and one of 16,000 is taken; no visitor, or one the load did not give out
  (`made-up`), answers 401; none of them changes the state stored. Breaks that
  turn it red: a load that ignores the saved order, or a page that drops it only in the server render (the header
  rows); a `read` that leaves `widths` out (a first visit then has no separator); a `saver` that posts each state at
  once, or that posts a waiting state twice (the held row); a load that reads another visitor's state (the other
  visitor's row); the route without its content-type check or its visitor check (the `application/xml` and `made-up`
  rows). The load's `read` guards a store written by an earlier release; this store holds only what `read` gave, so
  no row shows it.
- Contract check, under this statement (no page): `read(stored)` gives `{ hidden, order, widths }`, each field taken
  from `stored` only where it has its type, else its default, so the table never shows its invalid-input alert for it:

  | `stored` | The result |
  |---|---|
  | `undefined`, `null`, `"x"`, `[]` | `{ hidden: [], order: null, widths: {} }` |
  | `{ hidden: 'a', order: 'b', widths: [1] }` | `{ hidden: [], order: null, widths: {} }` |
  | `{ hidden: ['a', 1] }`, a list of 101 ids | `hidden` `[]` (a list of strings only, at most 100) |
  | `widths` with 101 entries | `widths` `{}` (at most 100) |
  | `{ hidden: ['gone'], order: ['gone', 'name'], widths: { gone: 90, name: '1', code: NaN } }` | `{ hidden: ['gone'], order: ['gone', 'name'], widths: { gone: 90 } }`: ids that name no column are kept, as the table ignores them (COL-25) |

- Reason: PRD-B33 keeps the column state on the application's server, loaded with the first page so a server-rendered
  page shows it (the widths are set in the browser, after hydration, as `DataTableColumnState` says), and saved only
  on a user's change; a stored value outlives the application's releases, so it is read field by field, never passed
  through; adopters copy the route, so it names its checks.
- Layer: consumer browser.
- Traces: PRD-B33, PRD-W8.

**CON-49** In the consumer's slow page, built for production, when "Cancel" goes while it has focus, focus MUST move
to the `table` element without scrolling, as A11Y-28 of `spec/table.md` states.
- Examples (the slow page is the consumer's page at `/slow`; it renders a `DataTable` with the caption "Orders",
  `status` `loading`, no rows and `oncancel` passed, sets `overflow-anchor: none` and has room to scroll below the
  table; once mounted it takes the next props from the test. The test pauses Playwright's clock before the page loads,
  opens it in each engine, waits until it is hydrated, then runs A11Y-28's steps and rows, the same function the test
  site's rows run):

  | Consumer passes |
  |---|
  | `status 'ready'` with 25 rows |
  | `status 'stopped'` |
  | `status 'failed'` |

  Break that turns it red: the hand-off removed (`if (!next) keepFocus(cancelButton);` in `shownCancel`'s callback in
  `src/lib/DataTable.svelte` left out): all nine rows fail, focus is not on the table (MEASURED 2026-12-15 on Svelte
  5.59.2, the peer floor since that day, in Chromium, Firefox and WebKit). The earlier break, "Cancel" drawn from
  `cancel` instead of the hand-over copy (`{#if cancel}` for `{#if shownCancel.current}`), failed these rows on the
  floor 5.57.1 (INFERRED) and fails none on 5.59.2 (MEASURED 2026-12-15, the nine rows pass; in the simulated DOM
  A11Y-28's unit rows likewise fail on 5.57.1 and none on 5.59.2, MEASURED 2026-12-08, #616). Before #616 the break
  was the removal of `untrack(ending)` in `src/lib/view.svelte.ts`, a call #616 removed: all nine rows failed
  (MEASURED 2026-12-06, #589).
- Reason: the hand-off depends on the order in which Svelte runs its effects, which changed between 5.57.1 and 5.59.2
  and may change again between the peer floor and a later Svelte. The test site and its A11Y-28 rows run only the
  root's pinned Svelte; the consumer runs the floor (CON-16), so only here does a consumer on the floor keep its focus
  tested (PRD-K2, PRD-B23).
- Layer: consumer browser.
- Traces: PRD-K2, PRD-B23.

**CON-50** The consumer's transport page, built for production, MUST send each intent's query to its route
`/transport/orders` and show the rows and counts the route answers; abort a superseded request and drop its result;
on "Cancel" abort the request and return to the rows on screen and their query without a request, or show the stopped
state while none are; and show the failed state for a request the route refuses or an answer that is no page. The
route MUST refuse with HTTP 400 a query it cannot answer.
- Examples (consumer browser): the transport page is the consumer's page at `/transport`. It renders a `DataTable`
  with the caption "Orders", an Order column sortable ascending and descending, and `onsort`, `onsearch`, `onreset`,
  `oncancel` and `onretry`, and a `Pagination` labelled "Orders pages", wired by hand without the connection helper.
  Each intent posts the whole query (`sort`, `filters`, `search`, `offset`, `limit`) as JSON; the route answers it
  over the list page's fixed list. The test opens `/transport` in each engine:

  | Step | The table's body rows (first cells) | The pager |
  |---|---|---|
  | once the first page shows | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | reads "Showing 1 to 5 of 20 rows" |
  | "Page 2" pressed | "Order 11", "Order 05", "Order 18", "Order 09", "Order 13" | reads "Showing 6 to 10 of 20 rows" |
  | the Order column's sort button pressed | "Order 01" to "Order 05" (a sort goes to the first page) | reads "Showing 1 to 5 of 20 rows" |
  | the sort button pressed again | "Order 20" to "Order 16" | |
  | "Page 2" pressed | "Order 15" to "Order 11" | reads "Showing 6 to 10 of 20 rows" |
  | "7" typed in the search field "Search", then Enter | "Order 17", "Order 07" | reads "Showing 1 to 2 of 2 rows (filtered from 20 total rows)" |
  | "Reset table" pressed | the first step's rows | reads "Showing 1 to 5 of 20 rows" |

  With the requests the test holds (it answers one only when the row says), from the first page; "aborted" is a
  failed request in the engine's network events:

  | Held | Then | Shown |
  |---|---|---|
  | the sort's request | "7" typed in the search field, then Enter | the sort's request aborted; while the search's is held, the table's `aria-busy` is `true`, the first step's rows, no alert; once it is answered: "Order 07", "Order 17" |
  | the sort's request | 6 seconds of loading run on the page's paused clock, then "Cancel" pressed | the request aborted; the first step's rows, the Order header without `aria-sort`, no alert; then "Page 2" pressed: the next request held is the second, with the query `{ sort: [], filters: {}, search: "", offset: 5, limit: 5 }`; answered: the second step's rows |
  | the first request, from the page's load | 6 seconds of loading run, then "Cancel" pressed | the request aborted; "Loading stopped" and "Try again"; then "Try again" pressed: the second request held, with the first one's query; answered: 5 rows |
  | every request, answered HTTP 400 with "Invalid query." | | "The data could not be loaded."; once the route answers again, "Try again" pressed: 5 rows |
  | every request, answered HTTP 200 with `{}` | | the same |

  A request sent straight to the route, as a POST of this body as JSON:

  | Body | Answer |
  |---|---|
  | `{"limit":5}` | HTTP 200, 5 rows, `total` 20 |
  | `{"limit":100}` | HTTP 200, 20 rows, `total` 20 |
  | `{"limit":101}`; `{"limit":-1}` | HTTP 400 |
  | `{"limit":5,"offset":-1}` | HTTP 400 |
  | `{"limit":5,"sort":[{"id":"x","direction":"asc"}]}`; the same with `"id":"name","direction":"up"` | HTTP 400 |
  | `{"limit":5,"search":"` and 2,000 `a`, then `"}` | HTTP 400 |
  | `limit=5` (not JSON) | HTTP 400 |
  | `{"limit":5}` sent in chunks with no `content-length` | HTTP 400 |

  The page holds no rows of its own, so every row shown is the route's answer. Breaks that turn it red: the abort of
  the request that runs removed from the page's load (the superseded request is not aborted) or from its cancel (the
  cancelled one is not); the page's check that a request is still its latest removed (the aborted request's rejection
  shows the failed state); its cancel not returning the query (the Order header keeps its `aria-sort`); its check
  that an answer is a page removed; a sort that keeps the offset (the third step shows "Order 06" to "Order 10"); the
  route's cap of 100 rows, its cap on the body's declared length, its refusal of a body with none or its refusal
  of a body that is not JSON removed; `onretry`
  left off (no "Try again" shows). Limit: `{"limit":-1}` is refused by the route's own check and by the query
  function's, so no row can tell them apart; the route's check is there for a route over a database, which has no
  query function to refuse it.
- Reason: the guide `docs/guides/own-server.md` shows this page and its route (DOC-01) as the way to answer the table
  from a server or transport of your own; this test proves that the code the reader copies sends each intent, aborts
  and drops what it no longer asked for, stops and returns as the table's Cancel promises, and recovers from a
  refusal, with the installed package. The connection helper's same duties are CONN-22, CONN-30 and CONN-33 to
  CONN-35 of `spec/connection.md`.
- Layer: consumer browser.
- Traces: PRD-D6, PRD-W8.

**CON-56** The consumer's guarded page, built for production, MUST show the fallback of the guide's `GuardedTable`
in place of the table when a column's `value` throws while the table draws its rows in the browser, with no
uncaught error, and its "Try again" MUST draw the table again.
- Example (consumer browser): the guarded page is the consumer's page at `/guarded`. It renders `GuardedTable`
  (`src/lib/GuardedTable.svelte`, which the guide `docs/guides/cells-and-filters.md` shows, DOC-01): a `DataTable`
  inside a `<svelte:boundary>` whose `failed` snippet holds an element with `role="alert"` reading "The orders cannot
  be shown." and the button "Try again", which calls the snippet's `reset`. The page gives the table, once mounted,
  1000 orders `o1` to `o1000` at once, so the table adds them in parts (ROWS-02 of `spec/table.md`: the first 100,
  then 250 a frame), and one column, Order, whose `value` throws for the order `?throwAt=` or `?fixAt=`
  names; each throw adds one to the page body's `data-throws` count, so a draw that throws again is seen. With
  `?fixAt=` the page also shows the button "Fix the orders", which gives new rows and stops the throw. The test opens
  each address in each engine and records every `pageerror` event:

  | Address | Step | Shown |
  |---|---|---|
  | `/guarded` | once 1000 rows show | the table, no alert |
  | `/guarded?throwAt=1` | once loaded | the alert, no `table` element |
  | `/guarded?throwAt=300` | once loaded | the alert, no `table` element |
  | `/guarded?throwAt=900` | once loaded | the alert, no `table` element |
  | `/guarded?throwAt=300` | "Try again" while the rows still throw | `data-throws` grows, then the alert again |
  | `/guarded?fixAt=900` | "Fix the orders" (the button then goes), then "Try again" | the alert until "Try again", then the table, 1000 rows |

  No row records a `pageerror`, read two frames after the last step. The page's orders come at once and the table
  adds them in parts (ROWS-02, held by its own tests), so orders 300 and 900 throw in a later frame than order 1.
  Breaks that turn it red: the `failed` snippet removed (the boundary passes the throw on) or the boundary removed:
  no alert shows; "Try again" not calling `reset` (the throws do not grow, and the table does not come back).
- Reason: the table catches nothing a column throws (RND-05 of `spec/table.md`), so the guide shows the application
  how to catch it; this test runs the component the guide shows, with the installed package in a production build.
- Layer: consumer browser.
- Traces: PRD-D4, PRD-W8.

**CON-57** Under Trusted Types enforcement, each page of CON-07's table, in the three apps built for production, MUST
raise no policy violation on a first load, on a client-side navigation to another page or on one back to it.
- Examples (CON-07's rows, each app's production server, in each engine; the test adds `require-trusted-types-for
  'script'; trusted-types svelte-trusted-html` after the policy each document response carries, so the apps'
  configuration is as CON-07 reads it, and each row checks that the policy it was served with ends with those
  directives; the reads are CON-07's, with CON-07's check of the route announcer's hash and its sentinel image; the
  entries of the listener are none on each row). `svelte-trusted-html` is the policy Svelte's client runtime creates as
  it loads (`spec/site.md`'s POL-06). A client-side navigation has no document response of its own: it runs under the
  policy of the page's first load.
  Canary, one per app: with `require-trusted-types-for 'script'; trusted-types 'none'` added instead, the app's `/`
  gives an entry whose directive is `trusted-types` on its first load (Svelte's policy is refused), read through the
  same sentinel read: the engine enforces the header on that app's page. That the engine refuses a plain string
  written to an HTML sink is POL-06's, in each engine.
  Break that turns the rows red: `trusted-types` naming another policy than `svelte-trusted-html` (the page does not
  hydrate: Svelte's policy is refused as its runtime loads).
  Measured 2026-12-14 (Svelte 5.57.1, SvelteKit 3.4.1, in Chromium, Firefox, WebKit and Chrome): every row read none.
  Limits: the directives are added to the header the apps send, not set through the `csp.directives` option of
  `sveltekit()`, whose build check for the policy's name (`svelte-trusted-html`) is therefore not run. None of the
  apps registers a service worker (READ in `consumer/`), which is when SvelteKit 3.4.1 creates its
  `sveltekit-trusted-url` policy (READ in its source), so the list does not name it. A state a page reaches later
  (CON-07's limit) is not read.
- Reason: PRD-S6 asks for the behaviour under Trusted Types to be measured before it is claimed; a SvelteKit page runs
  its router and hydration code, which `spec/site.md`'s POL-06 does not.
- Layer: consumer browser.
- Traces: PRD-S6, PRD-S1.

## 3. The README's and the guides' checked parts (DOC)

**DOC-01** Each marker `<!-- quick start: <file> -->` in `README.md` or in a Markdown page under `docs/` MUST name an
existing file and be followed by a fenced code block whose text equals the file's text and which is the first non-blank
line after the marker; and each block the table names MUST be present in its document.
- Examples (the first table is the real one: the blocks that must be present. The test reads the tracked `README.md` and
  `docs/` pages and the files, then runs the canary rows on a planted document `D.md` whose required block is `a.css`):

  | Document | File |
  |---|---|
  | `README.md` | `consumer/src/app.css` |
  | `README.md` | `consumer/src/routes/+layout.svelte` |
  | `README.md` | `consumer/src/routes/+page.svelte` |
  | `README.md` | `consumer/src/lib/orders.ts` |
  | `docs/guides/connect-a-server.md` | `consumer/src/routes/connection/+page.svelte` |
  | `docs/guides/cells-and-filters.md` | `consumer/src/routes/cells/+page.svelte` |
  | `docs/guides/local-rows.md` | `consumer/src/routes/local/+page.svelte` |
  | `docs/guides/own-server.md` | `consumer/src/routes/transport/+page.svelte` |
  | `docs/styling.md` | `consumer/src/app.css` |

  | `D.md` | Result |
  |---|---|
  | the marker, then a block equal to `a.css` | passes |
  | the marker, a blank line, then a block of four backticks equal to `a.css` | passes |
  | the block with one character changed | finding: the block differs |
  | the block with a blank line added at its end | finding: the block differs |
  | the block with no marker | finding: no block marked `a.css` |
  | a line of prose between the marker and the block | finding: no code block after the marker |
  | the marker, then a fence that is never closed | finding: no code block after the marker |
  | a second marker for `a.css` whose block differs | finding at that marker's line |
  | a marker for `a.csss`, which does not exist | finding: the marker names a file that does not exist |
  | a document no row names, with a marker whose block differs | finding: the block differs |
  | a required document that is not among the scanned ones | finding: the document is missing |
  | a second block after `<!-- quick start: a.css  -->` (two spaces before `-->`) | finding: not a well-formed marker |

  The marker is an HTML comment, so neither GitHub nor npm shows it. Break that turns it red: one character changed in
  the README's page block.
- Reason: setup is where adoption fails (PRD-D1); a quick start copied by hand drifts from the project the consumer
  tests run, and a reader then copies code nobody ran. The styling guide's Tailwind block is held too, so the two
  copies of the import lines cannot part; so are the page of the guide "Connect a server", which CON-19
  runs, the page of the guide "Rows the application holds", the page of the guide "Cells and filters", which CON-54
  runs, and the page of the server implementer guide, which CON-50 runs. The markers are the rows: a new
  block in any page is held without a table edit, and a page that no row names is still read. Stated limit: only
  the table's blocks are held to be present, so a guide that drops a block, or its marker, outside the table leaves the
  copy unchecked.
- Layer: static check (as `spec/release.md` defines it; the canary rows are its planted canaries, a required document
  that is not among the scanned ones is a finding, and so is a marker's missing file).
- Traces: PRD-D1, PRD-W8, PRD-D6, PRD-D4.

**DOC-02** Every PRD requirement whose priority is must and none of whose statements is named by a test MUST have its
id on the page `docs/not-yet.md`, and every `#### PRD-` heading of `docs/PRD.md` MUST be a bare id whose section has
a `- **Priority:**` line of must, should or later.
- Definitions: a requirement's statements are those whose `- Traces:` line in a `spec/*.md` file names its id; a
  statement is named by a test when its id appears as a whole word in a tracked test file (`*.test.*` or `*.spec.*`
  ending in `.js`, `.ts`, `.mjs`, `.mts`, `.cjs` or `.cts`) outside `scripts/canaries/`, other than DOC-02's own test,
  or in a `/* @spec("ID") */` marker of `src/lib/styles.css`; a requirement's priority is the `**Priority:**` line of
  its `#### PRD-...` section in `docs/PRD.md`; only `spec/*.md` files directly in `spec/` are read; the whole page
  counts, and no other document does.
- Examples. The canary rows run on a planted PRD with the musts `PRD-X1`, `PRD-X2` and `PRD-X4` and the should
  `PRD-X5`, a planted spec whose `TST-01` traces `PRD-X1` and whose `TST-02` traces `PRD-X2` and `PRD-X5`, and a
  planted test file naming `TST-01`:

  | Planted page | Result |
  |---|---|
  | the page names `PRD-X2` and `PRD-X4` | passes |
  | the page names `PRD-X4` only | finding: `PRD-X2` is a must with no test, not on the page |
  | the page names `PRD-X2` only | finding: `PRD-X4` (no statement at all), likewise |
  | an empty page | findings for `PRD-X2` and `PRD-X4` |
  | `TST-01` named by a comment in the stylesheet, not a marker, and the test file empty; the page names `PRD-X2` and `PRD-X4` | finding for `PRD-X1` |
  | `TST-01` in a stylesheet marker, the test file empty; the page names `PRD-X2` and `PRD-X4` | passes |
  | a `- Traces:` line naming `PRD-X4` under a `## ` heading that follows `TST-01`; the page names `PRD-X2` | finding for `PRD-X4` |
  | `PRD-X4` named in a heading of the page | passes |
  | `PRD-X4` named in the body after the page's last heading | passes |
  | the test file names `TST-010` and `XTST-01`, not `TST-01` | finding for `PRD-X1` |
  | `PRD-X5` (should) holds `- **Priority:** must` inside a line of its text | passes |
  | a section `PRD-X6` whose priority is `must-not`, and a heading `#### PRD-X7 (draft)` | a finding for each |

  On a planted repository: an id named only in `README.md`, not on the page, does not count, and a missing page stops
  the test with an error; an id named only by `scripts/canaries/`, by DOC-02's own test, by a `.svelte` test file, by
  an untracked test file or under a spec in `spec/sub/` does not count; a tracked `*.spec.mjs` naming it does.
  The should `PRD-X5` needs no entry. Break that turns it red: one id removed from the real page.
- Reason: a first release tells its readers what is missing so they do not find it in production (PRD section 6.1,
  item 12); a list kept by hand drifts as the PRD and the tests change, and this check catches a must that nobody
  tested and nobody listed. Stated limits: "named by a test" is a text match, so an id in a test file's comment counts;
  any mention of an id on the page counts, whatever the line says about it;
  a must with one tested statement and an untested part passes without an entry, so those parts are listed by hand
  (the coverage column of each spec's trace says what is "in part").
- Layer: static check (the canary rows are its planted canaries; a missing document stops the test with an error).
- Traces: PRD section 6.1, item 12 (no PRD requirement states the list).

**DOC-03** As DOC-01, for the plain app's file: README.md and docs/styling.md MUST each hold
`consumer/plain/src/routes/+layout.svelte` as the block after its marker.
- Examples: DOC-01's rules and canary rows, with the table:

  | Document | File |
  |---|---|
  | `README.md` | `consumer/plain/src/routes/+layout.svelte` |
  | `docs/styling.md` | `consumer/plain/src/routes/+layout.svelte` |

  DOC-01's and DOC-03's tables are read in one pass: a block either lists for its document must be present. Break
  that turns it red: one character changed in the README's block of that file.
- Reason: PRD-D1 holds the import line for an application without Tailwind to the plain app's files, so the line the
  README gives is the one CON-29 runs.
- Layer: static check, as DOC-01.
- Traces: PRD-D1, PRD-W8.

**DOC-04** Each of the plain app's list page and list MUST equal the Tailwind 4 app's file that the README's quick
start shows.
- Examples:

  | Plain app file | Equals |
  |---|---|
  | `consumer/plain/src/routes/+page.svelte` | `consumer/src/routes/+page.svelte` (a README block of DOC-01) |
  | `consumer/plain/src/lib/orders.ts` | `consumer/src/lib/orders.ts` (likewise) |
  | a planted pair whose first file has one character changed, or one of whose files is missing | finding, naming the pair or the missing file |

  Break that turns it red: one character changed in the plain app's list page.
- Reason: PRD-W8 makes the README quick start equal the plain app's files; with DOC-01 this holds the README's list page
  and list to the plain app's too, so the code a reader copies is what CON-21 and CON-28 run without Tailwind.
- Layer: static check.
- Traces: PRD-D1, PRD-W8.

**DOC-05** As DOC-03, for the Bootstrap app's file: docs/styling.md MUST hold
`consumer/bootstrap/src/routes/+layout.svelte` as the block after its marker.
- Examples: DOC-01's rules and canary rows, with the table:

  | Document | File |
  |---|---|
  | `docs/styling.md` | `consumer/bootstrap/src/routes/+layout.svelte` |

  DOC-01's, DOC-03's and DOC-05's tables are read in one pass, as DOC-03 says. Break that turns it red: one character
  changed in the styling guide's block of that file.
- Reason: the styling guide tells an application to import the stylesheet after any framework and before its own rules
  (PRD-D9); this block shows that order beside Bootstrap 5.3, and holds it to the layout the Bootstrap app runs. The
  README keeps its two import blocks (the plain and Tailwind lines), which a reader without a framework needs first.
- Layer: static check, as DOC-01.
- Traces: PRD-D1, PRD-W8.

**DOC-06** As DOC-04: each of the Bootstrap app's list page and list MUST equal the Tailwind 4 app's file that the
README's quick start shows.
- Examples: DOC-04's rows, read with the Bootstrap app's files:

  | Bootstrap app file | Equals |
  |---|---|
  | `consumer/bootstrap/src/routes/+page.svelte` | `consumer/src/routes/+page.svelte` (a README block of DOC-01) |
  | `consumer/bootstrap/src/lib/orders.ts` | `consumer/src/lib/orders.ts` (likewise) |

  Break that turns it red: one character changed in the Bootstrap app's list page.
- Reason: as DOC-04's, for the Bootstrap app: the code a reader copies from the README is what the Bootstrap app runs
  beside Bootstrap's CSS.
- Layer: static check.
- Traces: PRD-D1, PRD-W8.

**DOC-07** Under each kind, every entry of the snapshot `docs/datatables-index.md` MUST be given in the
migration guide `docs/guides/migrate-from-datatables.md` exactly once: in a row of that kind's answers or in that
kind's list of entries not answered yet; every name the guide gives under a kind MUST be an entry of that kind in the
snapshot; each item of a list of entries not answered yet MUST start with `equivalent:`, `departure:` or `open:`; the
guide MUST have each kind's `## ` section and its `### ` subsection under `## Not answered yet`, each once, and no
other `### ` there than the kinds' and `Departures`; no `## ` heading of the guide MUST repeat; and while any of the
lists holds a name, the page `docs/not-yet.md` MUST name PRD-D8.
- Definitions: the kinds are the `## ` sections of the snapshot, by heading text: the six core kinds Options, Features,
  Events, Sent parameters, Returned data and API (DataTables' API methods, such as `row().child()`), and each
  extension's, headed `<Library>: <kind>` (such as `Select: options`), present even when empty (an empty one is DOC-09's
  finding, not an unknown `### `); each kind's heading is the `## ` heading of its section in the guide too; a snapshot
  entry is a list item `` - `name` `` of its kind's section; an answer is a table row of the guide's kind section, and
  its names are the backticked names in the row's first cell (a cell may hold several, such as
  `` `language.info`, `language.infoEmpty` ``); a list item is a line starting with `-`, `*` or `+` and a space,
  indented or not (a nested item is an item of its own), with the indented lines without a marker that follow it; the
  names of a list not answered yet are all the backticked names in its items under the guide's `### <kind>` heading
  inside `## Not answered yet` (an item holds names only, so a backticked word that is no entry is a finding);
  `equivalent` means SvelteDT has it and its answer is still to write, `departure` that a departure-list entry answers
  it, `open` that its prop, callback, snippet or departure is still to decide or build (never a method on the table:
  DEP-12; not the status "open" of `docs/departures.md`); a name counts under its kind only, so `info`, an option, a
  feature and an event, is given three times; the page `docs/not-yet.md` names PRD-D8 when the id appears in it as a
  whole word; each finding starts with its statement's id.
- Examples. The canary rows run on a planted snapshot of the six core kinds and one extension kind `Select: options`
  (`select`, `select.style`), in which `info` is an option, a feature and an event, `paging` an option and a feature,
  `draw` a sent parameter and returned data, and the API holds `$()`, `row().child`, `row().child()` and
  `DataTable.util.get()`, and a planted guide that answers or lists each entry once:

  | Planted change | Result |
  |---|---|
  | none | passes |
  | an option's answer row removed | finding: that option is given neither as an answer nor as not answered yet |
  | an answered option also listed as not answered yet | finding: given 2 times |
  | the same name in two answer rows of one kind | finding: given 2 times |
  | an answer row naming `pagingg`, no entry of Options | finding: no entry of the snapshot's Options |
  | `info` answered under Options only, its Features and Events rows removed | a finding for each of the two kinds |
  | `paging` given under Features only, its Options row removed | finding for Options |
  | `draw` answered under Sent parameters only | finding for Returned data |
  | a first cell holding two answered options, their two rows removed | passes |
  | an option's name moved from the first cell to the second | finding: that option is not given |
  | a list item starting `- maybe:` | finding naming the item |
  | two items, the second holding two names | passes |
  | a second item starting `- maybe:` after a good one | finding naming it |
  | a nested item `  - bogus:` under a good one | finding naming it |
  | an item `- open` with no colon, or starting `- openly:` | finding naming the item |
  | the guide's `## Events` section removed, its names listed as not answered yet | finding: no `## Events` section |
  | the guide's `### Features` heading under `## Not answered yet` removed, no feature left in its list | finding |
  | a name listed as not answered yet, and the page does not name PRD-D8 | finding |
  | nothing listed as not answered yet, and the page does not name PRD-D8 | passes |
  | a name in a list item's continuation line, the item's first line holding none | passes |
  | `select.style`'s answer row removed from the guide's `## Select: options` | finding for `Select: options` |
  | `select` answered under Options instead of `Select: options` | finding: no entry of Options; finding for `Select: options` |
  | a `### Select: rows` with an item under `## Not answered yet`, no such snapshot section | finding naming the heading |
  | the same heading without an item | finding naming the heading |
  | a second, empty `## Options` section in the guide | finding: repeated heading |
  | a second, empty `### Options` under `## Not answered yet`, the first listing `info` | finding: repeated heading |
  | `row().child()` answered, `row().child` neither answered nor listed | one finding, for `row().child` |

  Break that turns it red: one name removed from the real guide's lists not answered yet.
- Reason: a project leaving DataTables finds every entry its code uses (PRD-D8); a list of entries not answered yet
  lets the guide land in parts while a new or lost entry turns the test red, and its sort counts what is still to
  build or decide (`open`); the page names PRD-D8 until the list is empty, because the guide is complete only then (PRD
  section 6, item 7). The API methods are a kind because the owner's decision of 2026-12-07 that SvelteDT has no
  imperative API (DEP-12) rests on every API method, the core's and those of the extensions the snapshot holds, being
  answered here or listed as not answered yet. Stated limits: whether a sort word or an answer is true is review's,
  not the test's; the snapshot holds DataTables' core index and the extensions it names; StateRestore, CardView and
  Editor, with no MIT source for their current names, are answered once each, by name, in a guide section the test
  does not read (PRD-D8).
- Layer: static check (node:test in `pnpm run static`, as DOC-02).
- Traces: PRD-D8.

**DOC-08** Every departure of `docs/departures.md` MUST be given in the migration guide exactly once: in a row of its
`## Departures` section or in the `### Departures` list under `## Not answered yet`; every departure id the guide gives
there MUST be a departure.
- Definitions: a departure is a table row of `docs/departures.md` whose first cell, trimmed, is `DEP-` and two digits;
  the guide gives the ids `DEP-` and digits (`DEP-100` too) in a row's first cell of `## Departures` and in the items of
  the `### Departures` list, and nowhere else (an item holds ids only, so every id in it counts); a withdrawn number,
  named only in the departure list's prose, is no departure.
- Examples, on a planted departure list of `DEP-01` to `DEP-03` whose prose names the withdrawn `DEP-04`:

  | Planted guide | Result |
  |---|---|
  | `DEP-01` and `DEP-02` answered, `DEP-03` listed | passes |
  | `DEP-03` neither answered nor listed | finding for `DEP-03` |
  | `DEP-02` answered and listed | finding: given 2 times |
  | `DEP-04` also answered | finding: `DEP-04` is no departure |
  | `DEP-03` unlisted, named only in a row of the guide's Options answers | finding for `DEP-03` |
  | `DEP-100` also answered | finding: `DEP-100` is no departure |
  | a departure-list row `DEP-1`, also answered | finding: `DEP-1` is no departure |
  | the departure list's first cells padded with extra spaces | passes |

  Break that turns it red: one id removed from the real guide's `### Departures` list.
- Reason: PRD-D8: the guide gives every departure with its reason, so a project leaving DataTables reads each
  difference in one place.
- Layer: static check, as DOC-07.
- Traces: PRD-D8.

**DOC-09** The snapshot `docs/datatables-index.md` MUST hold DataTables' MIT licence notice with a copyright line for
each extension it holds, and each of the six core kinds of DOC-07 as a `## ` section; each of its `## ` sections MUST
hold at least one entry and appear once, and every list item of those sections MUST be an entry.
- Definitions: the notice is held when the snapshot contains both "Permission is hereby granted" and "SpryMedia"; an
  extension is the text before `: ` in a `## ` heading, and its copyright line is held when the snapshot contains
  `<extension>: Copyright`; list items are DOC-07's, and an entry is an unindented item `` - `name` `` and nothing else.
- Examples: the planted snapshot of DOC-07 passes; with "Permission is hereby granted" removed, a finding; with
  "SpryMedia" removed, a finding; with its line `Select: Copyright (c) ...` removed, a finding naming Select; with its
  `## Events` section removed, a finding; with its `## Returned data` section left without entries, a finding; with a
  line `` - `x` note `` or `` * `x` `` added to its Options, a finding naming the line; with its `## Select: options`
  left without entries and the guide's answers of it kept, one DOC-09 finding and no DOC-07 finding; with a second,
  empty `## Options` section, a finding: repeated heading; with its `## Select: options` removed together with the
  guide's two `Select: options` sections, it passes (the limit below); with its `## API` removed together with the
  guide's two `API` sections, a finding (a core kind). Break that turns it red: the notice removed from the real
  snapshot.
- Reason: PRD-D8 requires the notice on the copied index, and the MIT licence asks that each copyright notice stay with
  the copies: an extension added without its line, or a line lost, would pass on the core's phrases alone; a lost or
  emptied section, or a line that is not read as an entry, would leave DOC-07 nothing to compare for it, so it would
  pass; a repeated heading would leave one of its two sections unread, so it is a finding. Stated limit: the kinds are
  read from the snapshot, so an extension's section removed from the snapshot together with its guide sections passes;
  such a removal is a visible deletion in review, and a list of kinds kept in the same file would be removed by the same
  edit.
- Layer: static check, as DOC-07.
- Traces: PRD-D8.

## 4. The API reference (REF)

**REF-01** The files under `docs/api/` MUST equal, byte for byte and file for file, the Markdown that TypeDoc with
typedoc-plugin-markdown writes from the packed package's declarations of the exports `.` and `./connection`, with the
options `scripts/check-reference.ts` sets, and the two pages of REF-05 and REF-06.
- Examples (the first row is the real repository; the others run on a copy of it; the rows that change `docs/api/`
  alone compare it with the real repository's pages, which the first row holds equal to what the check writes):

  | Copy | Result |
  |---|---|
  | the repository as it is | passes, naming each file compared |
  | a file added to `docs/api/` that the check does not write | finding naming that file and no other |
  | one byte added to `docs/api/connection.md` | finding naming it and no other file |
  | `docs/api/connection.md` deleted | finding naming it and no other file |
  | `docs/api/` absent | finding naming each file the check writes |
  | a `{@link}` in a comment of `src/lib` that resolves to nothing | finding with TypeDoc's message |
  | no `node_modules` (TypeDoc not installed) | could not check |
  | a prop renamed in `src/lib/types.ts`, a file added to `docs/api/` and `docs/api/connection.md` deleted | finding naming `docs/api/sveltedt.md` |
  | the same, then `node scripts/check-reference.ts --write` | passes, and `docs/api/` holds the renamed prop, `connection.md` again and no file the check does not write |
  | the broken `{@link}`, then `--write` | finding, and `docs/api/` is left as it was |

  Every finding names the command that rewrites the reference. The command line checks and writes the `--root` it
  is given, not the copy it runs from, and exits 1 for a finding, 0 for a pass and 2 for an unknown argument (G1 of
  `docs/engineering/gates.md`). Break that turns it red: a prop renamed in
  `src/lib/types.ts` with the reference left as it was.
- Reason: one source for the reference (PRD-D2); a reference kept by hand drifts from the types a consumer compiles
  against. It is read from the packed declarations, so it shows what the tarball ships, not the source.
- Layer: pack.
- Traces: PRD-D2, PRD-K1.

**REF-02** In `docs/api/sveltedt.md`, the entry of each component the root export names MUST hold a description with a
link to the component's props type.
- Examples:

  | Component | Link |
  |---|---|
  | `DataTable` | `[DataTableProps](#datatableprops)` |
  | `Pagination` | `[PaginationProps](#paginationprops)` |
  | `PageSize` | `[PageSizeProps](#pagesizeprops)` |

  A component's own declaration (`$$IsomorphicComponent`, `Component`) names no props, so this link is the reader's
  route from the component to its props.
- Reason: the reader looks a component up by its name and must reach its props from there (PRD-D2).
- Layer: static check of the reference that REF-01 holds to the declarations.
- Traces: PRD-D2.

**REF-03** Every export of `.` and `./connection` in the packed declarations, and every member that TypeDoc's
`validation.notDocumented` reads in them (each prop, callback prop, snippet prop and snippet argument member, message
key and nested object member of an exported interface or type alias), MUST carry a description; and the reference MUST
show a description of the members whose own comment it does not print.
- Examples (the first row is the real repository; the others run on a copy of it; the check is REF-01's step):

  | Copy | Result |
  |---|---|
  | the repository as it is | passes |
  | ten members undescribed: among them `DataTableProps.caption`, `DataTableProps.onsort` written as a `//` comment, `DataTableMessages.loading`, `cell`'s argument member `row` in one arm of `DataTableColumn`, `ConnectionColumn.data` and the export `createConnection` | finding naming all ten and the count |

  On the real reference: `docs/api/sveltedt.md`'s entry of `DataTableColumn` describes `value` and `cell`, and
  `docs/api/connection.md`'s entry of `ConnectionRequest` describes a `columns` entry's `data` (the plugin prints no
  comment of a member inside a union arm of an intersection or of an array's element type, so the enclosing comment
  says it). Break that turns it red: the description of `DataTableProps.caption` removed.
- Reason: a reference with undescribed props is worse than none (PRD-D2); the check makes the gap a failure, read from
  what the tarball ships. Stated limits: a callback's parameters, and the members of their types, are not checked
  (TypeDoc reads nothing under a parameter), so each callback's description names its arguments; a comment holding
  only tags counts as a description; tokens are CSS, not in the declarations: their descriptions are the Paints column
  of the styling guide's token table (THEME-47), and the API report's CSS section lists their names (REF-06).
- Layer: pack.
- Traces: PRD-D2.

**REF-04** Every link and image of a tracked Markdown file whose target is relative, or starts with
`https://github.com/hniedner/sveltedt/blob/main/`, MUST name a tracked file or a directory holding one (the
repository root included); when it has a `#fragment` and names a Markdown file (or none, for the same file), the
fragment MUST be empty, `top`, one of that file's heading anchors, or an `id` or `name` of an `<a>` element in it.
- Definitions: links, images and reference definitions as a CommonMark parser reads them, so code blocks and code
  spans hold none, and table cells, lists and quotes hold them; a query string (`?...`) is not part of the path; a
  percent-escape is decoded, and one that is not UTF-8 is a finding; a heading's anchor is GitHub's: the text it
  shows (code spans as their text, emphasis and link markup dropped) in lower case, every character but letters,
  digits, `-`, `_` and the space dropped, each space a `-`, and the second and later repeats of an anchor in a file
  suffixed `-1`, `-2`; a fragment is compared as written, case included.
- Examples (the first row is the real repository; the others on a planted repository with tracked `a.md` and `b.md`):

  | Planted in `a.md` | Result |
  |---|---|
  | the real repository | passes, naming the count of relative links checked |
  | `[x](b.md)` | passes |
  | `[x](missing.md)` | finding `a.md:<line>: missing.md` |
  | `[x](c.md)`, `c.md` present but not tracked | finding |
  | `[x](sub/)`, `sub/` holding a tracked file; `[x](.)` | passes |
  | `[x](../b.md)`, above the root | finding |
  | `[x](b%20c.md)`, `b c.md` tracked | passes |
  | `[x](b%FF.md)` | finding, not a crash |
  | `[x](b.md?plain=1)` | passes |
  | `[x](b.md#two-words)`, `b.md` has `## Two words`; `[x](b.md#the-foo-option)`, `b.md` has ``## The `foo` option`` | passes |
  | `[x](b.md#gone)`, `[x](b.md#Two-words)` | finding |
  | `[x](b.md#)`, `[x](#top)` | passes |
  | `[x](#x-1)`, `a.md` has two `## X` headings | passes |
  | `[x](#y)`, `a.md` has `<a id="y"></a>` or `<a id='y'></a>` | passes |
  | `[x]: missing.md` and `[x][x]`; the definition inside a list item or a quote | one finding, at the definition's line |
  | `[a](missing.md)`, a wrapped code span, `[b](missing.md)` on the next line | a finding at each link's line |
  | `[x](#y)`, `a.md` has `<a data-id="y"></a>` | finding |
  | `![i](missing.png)`; `[t](missing.md)` in a table cell | finding |
  | `[x](https://github.com/hniedner/sveltedt/blob/main/missing.md)` | finding |
  | `[x](missing.md)` in a code fence, or in a code span that wraps to the next line | passes |
  | a link after a code span that wraps over three lines | its finding names the link's own line |
  | `[x](https://example.com/)`, `[x](mailto:a@example.com)` | passes (not checked) |
  | no tracked Markdown file; a folder that is no git repository | could not check |
  | tracked Markdown files holding no link | could not check |

  Break that turns it red: a link to a renamed file in the real `README.md`.
- Reason: a broken link in the docs sends the reader nowhere (PRD-D2); a link check kept to the repository's own
  files runs offline. Stated limits: HTML `href` and `src` attributes, autolinks (`<...>`) and remote links are not
  checked; a fragment into a non-Markdown file is not checked; the same target twice on one line counts once, and a
  link whose target a reference definition also names is checked once, at the definition's line; a definition whose
  label spans lines is reported at line 1.
- Layer: static check.
- Traces: PRD-D2.

**REF-05** `docs/api/words.md` MUST show the default words of the packed package: for each of its three maps
(`defaultMessages`, `defaultPagerMessages` and `defaultPageSizeMessages` of `dist/messages.js`), every key with its
value, a text as a JSON string and a function as its packed source, keys in code-unit order (a capital before a
lowercase letter); and the top-level
declarations of `dist/messages.js` that are not exported, as the packed source, since the words read them.
- Examples (REF-01's check writes and compares the page; the first row is the real repository, the others a copy):

  | Copy | Result |
  |---|---|
  | the repository as it is | passes; the page holds `cancel: "Cancel"` and `const number = new Intl.NumberFormat("en-US");` |
  | `cancel` changed to `"Stop"` in `src/lib/messages.ts` | finding naming `docs/api/words.md` and no other file |
  | the same, then `--write` | passes, and the page holds `cancel: "Stop"` |
  | the locale of `number` changed | finding naming `docs/api/words.md` |
  | a key moved inside its map | passes |
  | no `dist/messages.js`, one that does not load, one of the three maps missing or empty, or a value neither a text nor a function | could not check |

- Reason: the default words are not exported, so TypeDoc does not show them, yet a changed default English name breaks
  a consumer's tests (PRD-K3); the shared declarations are shown because a word that formats a number reads them.
- Layer: pack.
- Traces: PRD-K1.

**REF-06** `docs/api/css.md` MUST show the `--sdt-*` names that the packed stylesheet (`dist/styles.css`) reads, in
code-unit order, and for each of the seven public classes of PRD-K3, in PRD-K3's order, the elements of the packed
markup (`dist/**/*.svelte`) whose class attribute or `class:` directive writes it, in code-unit order.
- Examples (REF-01's check writes and compares the page; the first row is the real repository, the others a copy):

  | Copy | Result |
  |---|---|
  | the repository as it is | passes; the page lists `--sdt-border` and `sdt-cell` on `td` and `th` |
  | a `--sdt-*` name added to a declaration of `src/lib/styles.css` | finding naming `docs/api/css.md` and no other file |
  | `sdt-pager` written on a `div` instead of the `nav` | finding naming `docs/api/css.md` |
  | `sdt-th` renamed in the markup | finding naming `docs/api/css.md` (its row lists no element) |
  | an internal `sdt-*` class renamed | passes |
  | no stylesheet in the tarball, no `--sdt-*` name read, or no `.svelte` file | could not check |

  Canary, run with every check and write: the packed markup with every public class renamed, in memory, must give a
  page that differs from the real one; if it does not, the step could not check. Every class, not one, so that a real
  rename of `sdt-th` is the finding above, not a canary failure.
- Reason: the tokens and the public classes are the styling surface a consumer builds on (PRD-K3), and neither is a
  type TypeDoc shows. Internal classes are left out: they can change in any release.
- Layer: pack.
- Traces: PRD-K1, PRD-K3.

## 5. The size budgets (SIZE)

The size step (`scripts/check-size.ts`) packs the package as PKG-01 does, lays the unpacked package out as a consumer's
install (`node_modules/@coding_doc/sveltedt` in a folder of its own, with its own `package.json` and the repository's
installs of the packed manifest's `dependencies` and `peerDependencies`), and builds probe entries there with the
repository's Vite in production mode and the Svelte plugin. A probe's figure is the sum over every JavaScript file the
build emits (the entry and every chunk, eager and lazy, the Svelte runtime included): its bytes as minified, gzip at
level 9 and brotli. KB is 1,000 bytes (PRD-P3); figures are given in bytes. Each run empties `reports/size/` first; a
run that builds the probes writes `reports/size/size.json` there (its verdict, the versions of Vite, Rolldown and
Lightning CSS that measured and of Svelte and the Svelte plugin, every figure, each budget and its headroom), which CI
keeps with the other reports, and prints one line per budget with its figure, budget and headroom, whether it passes or
not. A run that stops before it builds (the package cannot be packed, or its manifest exports no file under `dist/` for
a probed path) is could not check and writes no report. A figure over its budget stops the work and goes to the owner
(PRD-P3, PRD-P5); a budget changes only by the owner's word.

**SIZE-01** The probe that re-exports `DataTable` and `Pagination` from the package MUST measure at most 37,000 bytes
gzip.
- Examples (the probe is `export { DataTable, Pagination } from "@coding_doc/sveltedt";`, its entry's exports kept
  as written; the canaries run with every check, in the same folder):

  | Build | Result |
  |---|---|
  | the probe | passes at 37,000 bytes or less; one byte more is a finding naming figure, budget and headroom |
  | the probe also re-exporting a planted module (40,000 characters from a seeded generator, which gzip cannot shrink much) | the figure rises by at least the planted module's own gzip less 1,000 bytes: found |
  | the probe also exporting a function that imports the planted module with `import()` | likewise, from a lazy chunk |
  | a file that is not JavaScript (a component's style as CSS) in the probe, the svelte-external build or a path's build | finding: neither figure would count it |

  Could not check, unless the build read the package: the entry's exports are exactly `DataTable` and `Pagination`, and
  the build's modules include the file the packed manifest exports for `.` (`dist/index.js`) of the laid-out package; or
  when a canary row does not rise by its planted gzip less 1,000 bytes, or the dynamic one emits a single JavaScript
  file (no lazy chunk). The verdict is could not check first, then every finding, then the canaries. Break that turns it
  red: a statement holding the planted 40,000 characters added at module level to the packed `dist/index.js` (a side
  effect, which the build keeps).
- Reason: PRD-P3's budget, measured as libraries that enforce one do (size-limit's tree-shaken probe), on what a
  consumer installs. Without its exports kept the probe keeps 1,918 bytes (MEASURED 2026-12-07), so the exports and the
  package's modules are the proof that the figure is the table's; a canary that only goes over the budget would pass on
  the dynamic loader's own bytes, so each must show its planted bytes counted. A probe that also mounts both components
  measures 32,979 bytes at the tip of the branch `feat/selection` at bba88b92 (merge of #602), before selection merged
  into main (MEASURED 2026-12-07): `mount` is the runtime every Svelte application pays once, not the table's (decision
  record 014).
- Layer: gate step `size`.
- Traces: PRD-P3.

**SIZE-02** The `vite` and `rolldown` that build the probes (the versions the running Vite reports) and the
`lightningcss` that minifies the stylesheet MUST be the exact versions recorded beside the budgets in
`scripts/check-size.ts`.
- Examples:

  | Installed | Result |
  |---|---|
  | all three as recorded | passes |
  | `vite` another version | finding naming both versions and the re-base |
  | `rolldown` another version, `vite` as recorded | likewise |
  | `lightningcss` another version, the other two as recorded | likewise |

  The report is written before the versions are judged, so a re-base has the new figures. Break that turns it red:
  the recorded `rolldown` version changed, and likewise the recorded `lightningcss` version.
- Reason: PRD-P3 pins the bundler and its minifiers so that an upgrade is a recorded re-base of the budget, never a
  silent one. Vite 8 bundles with Rolldown, and its minifier (Oxc's) runs inside Rolldown; Vite asks for `~1.4.0`, so
  Rolldown can move without Vite. Lightning CSS minifies the stylesheet SIZE-04 budgets; it is a development dependency
  of its own, pinned exactly, since Vite and Tailwind 4 each ask for a range of it. A re-base happens in the pull request
  that moves any of them: the new versions in `check-size.ts` and the old and new figures in its text; the budgets stay.
- Layer: gate step `size`.
- Traces: PRD-P3.

**SIZE-03** The probe built with `svelte` and every `svelte/*` path external MUST hold no module of the `svelte`
package.
- Examples (its figures go into the report, not budgeted):

  | Build | Result |
  |---|---|
  | the probe with `/^svelte($\|\/)/` external | passes: no module under `node_modules/svelte/` |
  | the canary: only `svelte` and `svelte/internal/client` external | modules of `svelte` in the output, as it must find |

  Could not check, unless the build read the package: its entry exports exactly `DataTable` and `Pagination` and its
  modules include the laid-out package's; or when the canary finds no module of `svelte`. Break that turns it red: the
  external list narrowed to the canary's.
- Reason: PRD-P3's runtime-external build tells a change of the Svelte runtime apart from the component's own growth;
  it says so only if no runtime module is left in it (29 are left with the canary's list, MEASURED 2026-12-07).
- Layer: gate step `size`.
- Traces: PRD-P3.

**SIZE-04** The stylesheet the tarball holds (`dist/styles.css`), minified by Lightning CSS, MUST measure at most
4,000 bytes gzip.
- Examples (the report holds the packed file's raw, gzip and brotli bytes beside the minified file's):

  | Stylesheet | Result |
  |---|---|
  | the packed file | its minified figure passes at 4,000 bytes or less; one byte more is a finding |
  | the packed file and a planted comment of 9,000 characters | the minified figure is the packed file's: a comment is not measured; the shipped figure rises |
  | the packed file and planted rules holding 9,000 characters from the seeded generator | the minified figure rises by at least the planted rules' own minified gzip less 1,000 bytes: found |

  Could not check when the tarball holds no `dist/styles.css`, when Lightning CSS cannot parse it or it minifies to
  nothing (an empty file, comments alone), or when the canary of planted rules falls short. Break that turns it red: the
  planted rules added to the packed file.
- Reason: PRD-P3's stylesheet budget is held on the minified file, as DataTables' figures are (its core and
  extensions' minified CSS as one file: 6,491 bytes gzip, MEASURED 2026-11-18) and as an application's production
  build serves an imported stylesheet; the shipped figures stay in the report for an application that links the file
  without a build. The canary plants rules, not a comment, because minifying drops a comment.
- Layer: gate step `size`.
- Traces: PRD-P3.

**SIZE-05** For each further export path, the probe with that path's exports also re-exported MUST measure at most
8,000 bytes gzip more than the probe alone.
- Examples (each path's standalone figure, the path's exports alone, goes into the report, not budgeted):

  | Path | Budget of the difference |
  |---|---|
  | `./connection` | 8,000 bytes |
  | `./local` | 8,000 bytes |
  | `./query` | 8,000 bytes |

  One byte over is a finding naming the path. Could not check, unless each build read the package: the entry's
  exports hold `DataTable`, `Pagination` and more, and its modules (and those of the path alone) include the file the
  packed manifest exports for the path (`dist/connection/index.js`, `dist/local/index.js`, `dist/local/query.js`).
  Break that turns it red: the probe of `./local` also re-exporting the planted module.
- Reason: importing a data source must not cost the table's budget (PRD-P5). P5 names 8 KB for the connection helper
  and the local data source; `./query` takes the same figure, INFERRED from P5's "each further export path has a size
  budget", the only figure it gives (decision record 014).
- Layer: gate step `size`.
- Traces: PRD-P5.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| PKG-01 | PRD-K2, PRD-K3, PRD-T3, PRD-B20, PRD-B21 |
| PKG-02 | PRD-K2 |
| PKG-03 | PRD-K2 |
| PKG-04 | PRD-L1, PRD-K2 |
| PKG-07 | PRD-K2 |
| PKG-08 | PRD-K2 |
| PKG-11 | PRD-K2, PRD-B21 |
| PKG-12 | PRD-K2 |
| CON-01 | PRD-W8 |
| CON-02 | PRD-K4, PRD-W8 |
| CON-03 | PRD-S1, PRD-W8 |
| CON-04 | PRD-W8, PRD-S1 |
| CON-05 | PRD-W8, PRD-S1 |
| CON-06 | PRD-K4 |
| CON-07 | PRD-S1, PRD-W8, PRD-D3 |
| CON-08 | PRD-K4 |
| CON-09 | PRD-K2, PRD-W8 |
| CON-10 | PRD-T3, PRD-W8 |
| CON-11 | PRD-K2, PRD-W8 |
| CON-12 | PRD-T11, PRD-W8 |
| CON-13 | PRD-T11, PRD-T3 |
| CON-14 | PRD-D3, PRD-B14 |
| CON-15 | PRD-B20, PRD-W8 |
| CON-16 | PRD-K2 |
| CON-17 | PRD-B22 |
| CON-18 | PRD-D1, PRD-W8 |
| CON-19 | PRD-D1, PRD-B20, PRD-W8 |
| CON-20 | PRD-W8 |
| CON-21 | PRD-K4, PRD-W8 |
| CON-22 | PRD-S1, PRD-W8 |
| CON-23 | PRD-W8, PRD-S1 |
| CON-24 | PRD-W8, PRD-S1 |
| CON-25 | PRD-K2, PRD-W8 |
| CON-27 | PRD-W8 |
| CON-28 | PRD-K4 |
| CON-29 | PRD-T3, PRD-W8 |
| CON-30 | PRD-W8, PRD-D3 |
| CON-31 | PRD-W8 |
| CON-32 | PRD-K4, PRD-W8 |
| CON-33 | PRD-S1, PRD-W8 |
| CON-34 | PRD-W8, PRD-S1 |
| CON-35 | PRD-W8, PRD-S1 |
| CON-36 | PRD-K2, PRD-W8 |
| CON-38 | PRD-W8 |
| CON-42 | PRD-T11, PRD-W8 |
| CON-43 | PRD-T11, PRD-W8 |
| CON-44 | PRD-W8 |
| CON-45 | PRD-D9 |
| CON-46 | PRD-D9 |
| CON-47 | PRD-W8 |
| CON-39 | PRD-K4 |
| CON-40 | PRD-T11, PRD-T3, PRD-W8 |
| CON-41 | PRD-T11, PRD-D9, PRD-W8 |
| CON-48 | PRD-B21, PRD-W8 |
| CON-49 | PRD-K2, PRD-B23 |
| CON-50 | PRD-D6, PRD-W8 |
| CON-51 | PRD-B20, PRD-W8 |
| CON-52 | PRD-B20, PRD-W8 |
| CON-53 | PRD-B20, PRD-W8 |
| CON-54 | PRD-D4, PRD-W8 |
| CON-55 | PRD-B33, PRD-W8 |
| CON-56 | PRD-D4, PRD-W8 |
| CON-57 | PRD-S6, PRD-S1 |
| DOC-01 | PRD-D1, PRD-W8, PRD-D6, PRD-D4 |
| DOC-02 | none: PRD section 6.1, item 12 |
| DOC-03 | PRD-D1, PRD-W8 |
| DOC-04 | PRD-D1, PRD-W8 |
| DOC-05 | PRD-D1, PRD-W8 |
| DOC-06 | PRD-D1, PRD-W8 |
| DOC-07 | PRD-D8 |
| DOC-08 | PRD-D8 |
| DOC-09 | PRD-D8 |
| REF-01 | PRD-D2, PRD-K1 |
| REF-02 | PRD-D2 |
| REF-03 | PRD-D2 |
| REF-04 | PRD-D2 |
| REF-05 | PRD-K1 |
| REF-06 | PRD-K1, PRD-K3 |
| SIZE-01 | PRD-P3 |
| SIZE-02 | PRD-P3 |
| SIZE-03 | PRD-P3 |
| SIZE-04 | PRD-P3 |
| SIZE-05 | PRD-P5 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-K2 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-07, PKG-08, PKG-11, PKG-12, CON-09, CON-11, CON-16, CON-25, CON-36, CON-49 | in part (as amended by the owner on 2026-11-17: the consumer's type check, CON-09, replaces the earlier third-party types check): PKG-03 holds the shape of what the build packs; CON-16 runs the consumer at the Svelte peer floor, and CON-49 holds A11Y-28 there; every `exports` path in PKG-01's table; built with `svelte-package` is shown by the tarball's shape, not stated |
| PRD-K3 | PKG-01 | in part: removing an `exports` path or condition fails PKG-01's table; the rest of PRD-K3 is not this file's (`spec/table.md` states the public classes, the ARIA state selectors and the props' one-object arguments; REL-09 and REL-11 of `spec/release.md` the release notes, the mark of a breaking change, the deprecation rule and a token's fallback value) |
| PRD-K4 | CON-02, CON-06, CON-08, CON-21, CON-28, CON-32, CON-39 | in full for what Svelte reports: server rendering without browser globals (CON-02, CON-21, CON-32), a re-render after a structural mismatch on the production build (CON-06, CON-28, CON-39), every hydration warning in development (CON-08, the Tailwind 4 app); a text that differs between server and browser is neither warned about nor re-rendered by Svelte, so no test can see it |
| PRD-W8 | CON-01, CON-02, CON-03, CON-04, CON-05, CON-07, CON-09, CON-10, CON-11, CON-12, CON-15, CON-18, CON-19, CON-20, CON-21, CON-22, CON-23, CON-24, CON-25, CON-27, CON-29, CON-30, CON-31, CON-32, CON-33, CON-34, CON-35, CON-36, CON-38, CON-40, CON-41, CON-42, CON-43, CON-44, CON-47, CON-48, CON-50, CON-51, CON-52, CON-53, CON-54, CON-55, CON-56, DOC-01, DOC-03, DOC-04, DOC-05, DOC-06 | in part: the three apps (none, Bootstrap 5.3, Tailwind 4), each with its install, server HTML, policy header, listener, hydration and type check; no policy violation on their pages (CON-07); the plain app's control run (CON-30); the README's blocks equal to the apps' files (DOC-01, DOC-03 to DOC-06); that the apps share no CSS is held for Tailwind's output (CON-27, CON-38), the Bootstrap app's own rules (CON-44) and the plain app's own rules (CON-47) |
| PRD-D1 | DOC-01, DOC-03, DOC-04, DOC-05, DOC-06, CON-18, CON-19 | in part: the Tailwind lines, the three layouts, the list page and its data (the plain and Bootstrap apps' too, DOC-04 and DOC-06), and the connection page and its route |
| PRD-K1 | REF-01, REF-05, REF-06 | in part: the report of the exported types, held to the packed declarations (REF-01), its default words (REF-05) and its CSS section with the canary (REF-06); runes, generics and no `any` in exported types are not stated here |
| PRD-D2 | REF-01, REF-02, REF-03, REF-04 | in part: the reference generated from the types and held to them, every export, prop, callback, snippet and message key described, and the docs' relative links resolved; the tokens are described in the styling guide's token table (THEME-47 of `spec/table.md`) and listed in the API report's CSS section (REF-06) |
| PRD-D3 | CON-07, CON-14, CON-30 | in part: the development warning is absent from a production build, a first load names the accessibility statement when the allowance's hash is stale (CON-07), and the control run names an allowance that is no longer needed (CON-30); the warning itself is STK-10 of `spec/table.md` |
| PRD-B14 | CON-14 | in part: the rest is section 14 of `spec/table.md` |
| PRD-B20 | PKG-01, CON-15, CON-19, CON-51, CON-52, CON-53 | in part: the rest is `spec/connection.md` |
| PRD-B21 | PKG-01, PKG-11, CON-48 | in part: the export paths, a plain Node import and the wrapper in a consumer's production build; the rest is `spec/local.md` |
| PRD-L1 | PKG-04 | in part: the files' presence and text in the repository and `"license"` in `package.json` are not this file's |
| PRD-T3 | PKG-01, CON-10, CON-13, CON-29, CON-40 | in part: the export (PKG-01), the Tailwind 4 app's layered import (CON-10), the plain app's import (CON-29) and the Bootstrap app's (CON-40); one static, unlayered stylesheet is THEME-04 of `spec/table.md` |
| PRD-B22 | CON-17 | in part: hydration of a server-rendered loading or busy table; the rest is section 2 of `spec/table.md` |
| PRD-B23 | CON-49 | in part: A11Y-28 at the Svelte peer floor; the rest is sections 2 and 3 of `spec/table.md` |
| PRD-D4 | CON-54, CON-56, DOC-01 | in part: the guide "Cells and filters" quotes the cells page and the guarded table (DOC-01), which CON-54 and CON-56 run; the rest is PANEL-01 and PANEL-02 of `spec/site.md` |
| PRD-D6 | CON-50, DOC-01 | in part: the guide's blocks held to the transport page and its route (DOC-01), which CON-50 runs; the section for projects leaving DataTables is a later part |
| PRD-T11 | CON-12, CON-13, CON-40, CON-41, CON-42, CON-43 | in part: the Tailwind 4 host; the Bootstrap 5.3 host in a SvelteKit app (CON-40 to CON-43); the none and Bootstrap 5.3 hosts are THEME-10 and THEME-11 of `spec/table.md` |
| PRD-D9 | CON-41, CON-45, CON-46 | in part: an application's rule of a class and an element on the Bootstrap host (CON-41), a single-class hook rule in both load orders (CON-45) and a hook rule in a component's `<style>` block, scoped and with `:global(...)` (CON-46); the rest is THEME-11 and THEME-47 of `spec/table.md` and the styling guide |
| PRD-D8 | DOC-07, DOC-08, DOC-09 | in part: DataTables' core index (options, features, events, sent parameters, returned data, API methods), the index entries of fourteen extensions (Select, FixedHeader, FixedColumns, ColReorder, Buttons, Responsive, SearchBuilder, SearchPanes, AutoFill, ColumnControl, KeyTable, RowGroup, RowReorder, Scroller), their API methods included, and the departure list, each entry answered or listed as not answered yet; StateRestore, CardView and Editor, with no MIT source for their current names, are answered once each by name, outside the test |
| PRD-S1 | CON-03, CON-04, CON-05, CON-07, CON-57, CON-22, CON-23, CON-24, CON-33, CON-34, CON-35 | in part: the server-rendered half, in the three apps: the server HTML, the header, the listener, and no violation on their pages after a first load and a client-side navigation (CON-07, and CON-57 under Trusted Types); the client-rendered half is in `spec/site.md` (POL-01, POL-02, POL-04, POL-05); the component injecting no `style`, `link` or `script` is `spec/table.md`'s FOOT-04, and its build holding no `eval`, `new Function` or string timers has no statement yet |
| PRD-S6 | CON-57 | in part: the server-rendered half, the three apps' pages under `require-trusted-types-for 'script'` with `trusted-types svelte-trusted-html`, measured; the client-rendered half is `spec/site.md`'s POL-06 |
| PRD-P3 | SIZE-01, SIZE-02, SIZE-03, SIZE-04 | in full: the probe and its canaries, the pinned Vite, Rolldown and Lightning CSS, the runtime-external build, the stylesheet's figures and its budget on the minified file, the report CI keeps |
| PRD-P5 | SIZE-05 | in full: the differences of `./connection`, `./local` and `./query` (its figure INFERRED from P5), each path's standalone figure in the report |

PRD musts touched by this file and left to later parts: PRD-K1, PRD-K2, PRD-W8, PRD-D1, PRD-D2, PRD-D9, PRD-S1, PRD-S6, PRD-T3, PRD-T11, PRD-D3, PRD-D8, PRD-B14 and PRD-D6
(as above). PRD-W9's
three engines for the consumer's browser statements are carried by the consumer browser layer; their CI wiring is the
gates'.
