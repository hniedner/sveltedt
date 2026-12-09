# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. Each 0.x minor
release adds one feature group; what it already does is in [What SvelteDT does](features.md). The ids name requirements
of the [product requirements](PRD.md); a check fails when a required feature that no test names is missing from this
list (a feature tested in part is listed by hand).

Planned, in this order:

- **Sticky columns, and focus kept clear of the sticky parts** (PRD-B14; [#703], [#704], [#173]): the sticky header is
  in place; a focused control can still lie under it until [#704].
- **Accessibility beyond the automated checks**: forced colours (PRD-A8), 200 % zoom, 320 px width and text spacing
  (PRD-A11), right-to-left (PRD-I3), the "Skip past table" link (PRD-A9), the contrast check over the token pairs
  (PRD-A12), the target size of every control (PRD-A6), and the criterion-by-criterion proof of PRD section 4.3
  ([#100], [#120], [#309]). SvelteDT claims that axe finds no serious or critical violation in Chromium, Firefox and
  WebKit, not that every WCAG 2.2 AA criterion is proved.
- **Announcing a local page that keeps its row count** ([#414]): with the local data source, a page change, search
  or filter that leaves the number of rows on the page unchanged is not announced (LOCAL-35); the live count
  changes only with that number, as the source never sets `busy`.
- **Screen-reader runs beyond the first task script** (PRD-A5, [#637], [#638]): NVDA runs the first part of the
  [screen-reader task script](screen-reader-tasks.md) in Firefox, Chrome and Edge in the Windows workflow, which is
  not a required check; filters, loading, selection and moving a column are not in the script yet, VoiceOver is not
  driven in CI, the release notes do not yet say which reader runs are not done, no record of the reader and browser
  versions is kept per release, and no screen reader is run by hand before the 1.0 release.
- **The browser floor and real Safari** (PRD-E1, [#181]): the tests run in the browsers' current versions, not in
  Chrome and Edge 114, Firefox 128 or Safari 17; those floor versions are covered only in part, by static checks of
  the JavaScript APIs and the stylesheet; WebKit stands for Safari, which Playwright cannot drive.
- **Styling variants, and the sort mark at an aligned edge** (PRD-T13, PRD-T10, PRD-T14 in part; [#118], [#400]):
  `orderColumn`, the compact variant, and the sort mark at the edge a column's `align`
  names. Until then the public classes and the class hooks of the [styling guide](styling.md) style the table.
- **The test site's page with every feature** (PRD-W6, [#172]): the page needs the features above.
- **Speed and memory budgets** (PRD-P2, PRD-P4): SvelteDT draws every row it is given, up to 1,000, with no
  virtualisation, and adds more than 250 new rows in parts (PRD-P1, PRD-P6). CI holds its speed with 1,000 rows to
  PRD-P2's targets (mount 500 ms, page swap 200 ms, selection change 70 ms), but not yet to budgets measured on CI's
  runner ([#606]), and its speed and memory with 10,000 rows are not yet held to a budget (PRD-P4). Its bundle and
  stylesheet sizes are (PRD-P3, PRD-P5).
- **The 50,000-row dataset on the site** (PRD-W3, [#596]): the generator and the synthetic-shape check of checked-in
  fixtures exist, but the site does not yet build its rows at start or page through them.
- **Recorded exchanges with four DataTables backends** (PRD-W11; [#248] to [#250], [#252]): the connection helper's
  tests use the answers of one backend, datatables-backend, not recordings of four.
- **The migration guide's answers** (PRD-D8; [#647], [#675]): the
  [migration guide](guides/migrate-from-datatables.md) answers every entry of DataTables' core reference index but
  two, every departure, StateRestore, CardView and Editor once each, by name (CardView's answer is open), every entry
  of AutoFill, KeyTable, RowGroup, Scroller and SearchBuilder, and the entries of Buttons, ColReorder, ColumnControl,
  FixedColumns, Responsive, RowReorder, SearchPanes and Select sorted equivalent or departure. Every other entry of
  the fourteen extensions, their API methods included, is listed as not answered yet, sorted open; of the core's two,
  `deferLoading` waits for a first page loaded on the server ([#684]), and `orderClasses` for `orderColumn` ([#118]).
- **The server guide's section for projects leaving DataTables** (PRD-D6, in part; [#645]): what each DataTables
  backend sends and expects through the connection helper. The [guide for your own server](guides/own-server.md) is
  written; until the section is, the [connection spec](../spec/connection.md) states the requests the helper sends
  and the answers it reads.

Not yet scheduled:

- **Easier column reordering, and the column state saved on the server** (PRD-B32, PRD-B33; [#460], [#461]): the
  reordering the columns group brings works but is awkward; the table emits its column state and the application keeps
  it where it chooses, with no help from the connection helper to load or save it on the server.
- **The connection helper's writable query and a first page loaded on the server** (PRD-B20; [#684]): the helper reads
  the query once, when it is created, and loads the first page in the browser.
- **The default words and the CSS names in the API report** (PRD-K1): the [API reference](api/README.md) is the
  report of the exported types and fails CI on an unreviewed change; the default-word map, the stylesheet's `--sdt-*`
  names and the public classes are not in it yet.
- **A public documentation site** (PRD-W10) on GitHub Pages; until then the documents live in this repository.

After the 1.0 release ([#611]):

- **Further screen readers and touch** (PRD-A13, PRD-A14, PRD-E2, each a should): the task script with JAWS and Chrome,
  with VoiceOver on iOS and with TalkBack on Android, and touch in emulated iOS Safari and Android Chrome.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.

[#100]: https://github.com/hniedner/sveltedt/issues/100
[#118]: https://github.com/hniedner/sveltedt/issues/118
[#120]: https://github.com/hniedner/sveltedt/issues/120
[#172]: https://github.com/hniedner/sveltedt/issues/172
[#173]: https://github.com/hniedner/sveltedt/issues/173
[#181]: https://github.com/hniedner/sveltedt/issues/181
[#248]: https://github.com/hniedner/sveltedt/issues/248
[#250]: https://github.com/hniedner/sveltedt/issues/250
[#252]: https://github.com/hniedner/sveltedt/issues/252
[#309]: https://github.com/hniedner/sveltedt/issues/309
[#400]: https://github.com/hniedner/sveltedt/issues/400
[#414]: https://github.com/hniedner/sveltedt/issues/414
[#460]: https://github.com/hniedner/sveltedt/issues/460
[#461]: https://github.com/hniedner/sveltedt/issues/461
[#596]: https://github.com/hniedner/sveltedt/issues/596
[#606]: https://github.com/hniedner/sveltedt/issues/606
[#611]: https://github.com/hniedner/sveltedt/issues/611
[#637]: https://github.com/hniedner/sveltedt/issues/637
[#638]: https://github.com/hniedner/sveltedt/issues/638
[#645]: https://github.com/hniedner/sveltedt/issues/645
[#647]: https://github.com/hniedner/sveltedt/issues/647
[#675]: https://github.com/hniedner/sveltedt/issues/675
[#684]: https://github.com/hniedner/sveltedt/issues/684
[#703]: https://github.com/hniedner/sveltedt/issues/703
[#704]: https://github.com/hniedner/sveltedt/issues/704
