# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. Each 0.x minor
release adds one feature group; what it already does is in [What SvelteDT does](features.md). The ids name requirements
of the [product requirements](PRD.md); a check fails when a required feature that no test names is missing from this
list (a feature tested in part is listed by hand).

Planned, in this order:

- **Columns** (PRD-B10, PRD-B11, PRD-B12, PRD-A7; [#89] to [#92]): the column chooser, hiding, reordering and
  resizing, each with a way that needs no drag. They come as one group, after the local data source of 0.3.0.
  Resizing sets the widths in the browser, as a strict content-security policy refuses them in the markup: only a
  table that gives `columnState.widths` is affected, and rendered on the server it shows equal columns at the region's
  width until it hydrates.
- **A finished look with the stylesheet alone** (PRD-T17, PRD-T6's defaults, PRD-B9's rows-per-page select on its own;
  [#452]): the stylesheet gives the table its structure and system colours, but the table is only as wide as its
  content, the header has no rule of its own, and the controls
  above the table and the pager's parts are not set on spaced lines. It is planned with the columns group (milestone 7:
  [#452], [#457]).
- **Row selection and child rows** (PRD-B13, PRD-B27; [#95], [#97], [#98]): the group after columns.
- **The sticky header and sticky columns** (PRD-B14; [#104], [#173]): they need the column and selection columns in
  place first.
- **Accessibility beyond the automated checks**: forced colours (PRD-A8), 200 % zoom, 320 px width and text spacing
  (PRD-A11), right-to-left (PRD-I3), the "Skip past table" link (PRD-A9), the contrast check over the token pairs
  (PRD-A12), the target size of every control (PRD-A6), and the criterion-by-criterion proof of PRD section 4.3
  ([#100], [#120], [#309]). SvelteDT claims that axe finds no serious or critical violation in Chromium, Firefox and
  WebKit, not that every WCAG 2.2 AA criterion is proved.
- **Announcing a local page that keeps its row count** ([#414]): with the local data source, a page change, search
  or filter that leaves the number of rows on the page unchanged is not announced (LOCAL-35); the live count
  changes only with that number, as the source never sets `busy`.
- **Screen-reader runs beyond the first task script** (PRD-A5, [#432]): NVDA runs the first part of the
  [screen-reader task script](screen-reader-tasks.md) in Firefox, Chrome and Edge in the Windows workflow, which is
  not a required check; filters, loading, selection and moving a column are not in the script yet, VoiceOver is not
  driven in CI, and the hand run before 1.0 is not yet done.
- **The browser floor and real Safari** (PRD-E1, [#181]): the tests run in the browsers' current versions, not in
  Chrome and Edge 114, Firefox 128 or Safari 17; those floor versions are covered only in part, by static checks of
  the JavaScript APIs and the stylesheet; WebKit stands for Safari, which Playwright cannot drive.
- **Styling variants, and the sort mark at an aligned edge** (PRD-T13, PRD-T10, PRD-T14 in part; [#118], [#400]):
  `orderColumn`, the compact variant, and the sort mark at the edge a column's `align`
  names. Until then the public classes and the class hooks of the [styling guide](styling.md) style the table.
- **The test site's page with every feature** (PRD-W6, [#172]) and its check that the site imports SvelteDT only
  through the package's exports (PRD-W1): the page needs the features above, and the import check is not yet built.
- **Speed, size and memory budgets** (PRD-P1, PRD-P3, PRD-P4, PRD-P5, PRD-P6, and the 50,000-row dataset they run on,
  PRD-W3): SvelteDT renders every row it is given, with no virtualisation, but its speed with 1,000 rows and its bundle
  size are not yet held to a budget.
- **Recorded exchanges with four DataTables backends, and the migration guide from DataTables** (PRD-W11, PRD-D8;
  [#248] to [#250], [#252]): the connection helper's tests use answers written by hand.

Not yet scheduled:

- **Easier column reordering, and the column state saved on the server** (PRD-B32, PRD-B33; [#460], [#461]): the
  reordering the columns group brings works but is awkward; the table emits its column state and the application keeps
  it where it chooses, with no help from the connection helper to load or save it on the server.
- **Column footers** (PRD-B28).
- **The connection helper's writable query and a first page loaded on the server** (PRD-B20): the helper reads the
  query once, when it is created, and loads the first page in the browser.
- **A zero-violation check of the strict policy on a server-rendered page** (PRD-S1): the consumer project's server
  HTML and policy header are checked, and the test site's pages are checked for zero violations; the check of the
  server-rendered page waits for a decision on the requirement's text.
- **The server implementer guide** (PRD-D6): until then the [connection spec](../spec/connection.md) states the requests
  the helper sends and the answers it reads.
- **The default words and the CSS names in the API report** (PRD-K1): the [API reference](api/README.md) is the
  report of the exported types and fails CI on an unreviewed change; the default-word map, the stylesheet's `--sdt-*`
  names and the public classes are not in it yet.
- **A public documentation site** (PRD-W10) on GitHub Pages; until then the documents live in this repository.
- **A `CHANGELOG.md` and upgrade notes** (PRD-D5): until then, the notes of each release on GitHub say what changed and
  its upgrade impact.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.

[#89]: https://github.com/hniedner/sveltedt/issues/89
[#92]: https://github.com/hniedner/sveltedt/issues/92
[#95]: https://github.com/hniedner/sveltedt/issues/95
[#97]: https://github.com/hniedner/sveltedt/issues/97
[#98]: https://github.com/hniedner/sveltedt/issues/98
[#100]: https://github.com/hniedner/sveltedt/issues/100
[#104]: https://github.com/hniedner/sveltedt/issues/104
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
[#432]: https://github.com/hniedner/sveltedt/issues/432
[#452]: https://github.com/hniedner/sveltedt/issues/452
[#457]: https://github.com/hniedner/sveltedt/issues/457
[#460]: https://github.com/hniedner/sveltedt/issues/460
[#461]: https://github.com/hniedner/sveltedt/issues/461
