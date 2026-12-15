# DataTable and Pagination: component spec

- **Name:** `DataTable`, the table component of SvelteDT (`@coding_doc/sveltedt`), and `Pagination`, its separate
  pager (section 8).
- **Status:** the first two groups of statements of the component spec. Later groups add their statements to this file;
  the trace at the end says which requirements the statements so far cover.
- **Scope:** the statements a read-only table needs: rows in the given order with text or snippet cells, the
  loading, failed, empty and busy states, the invalid-input alert, the `heading` and `actions` snippets, the words as
  props, the APG table pattern, no global footprint, and theming by prefixed tokens; the strict-policy rules for
  the component source (no raw-HTML path, no injected style, link or script, no inline style, and no request, cookie,
  web storage or download). Then server-driven
  multi-column sort, the pager, ids that stay unique per instance and across hydration, numbers through replaceable
  functions, and focus and window scroll after a sort or pager intent. Then slow loads: the progress indicator,
  "Cancel", the stopped state and "Try again".

The component renders one page of rows in the order the server gives, as a native HTML table following the WAI-ARIA
APG *table* pattern (not *grid*). It owns no data. It shows what its props say, and every user action is reported
to the consumer as one callback (stated with the statements that add user actions).

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Test layers.**
  - **component**: the component mounted in a simulated DOM.
  - **real browser**: the component mounted on a test-site page in a real engine, in Chromium, Firefox and WebKit
    unless the statement names fewer and says why. Used for what needs an engine: layout, scrolling,
    focus (the simulated DOM differs from engines there), focus indicators, hover, axe, time bounds.
  - **static check**: a scan of the source or the built package, run in the gate, behind a wrapper that must find a
    planted canary.
  - **gate wrapper at step boundaries**: a gate step that runs on a step's diff against its base and runs other
    statements' tests on a changed copy, behind a wrapper that must refuse planted canaries.
- **Props used so far.** `rows`; `columns`, each with `id`, `label` and either `value({ row })` (text) or `cell`
  (a snippet, rendered with `{ row, column }`); `getRowId({ row })` (a string or a finite number, handed back to the application as given wherever a
  later statement emits an id); `caption`; `regionLabel`; `status` (`'loading'`, `'failed'` or `'ready'`; default
  `'ready'`); `busy` (default `false`); `messages` (the words); the snippets `heading` and `actions`; `sort` (the
  order, a list of `{ id, direction }`, `direction` being `'asc'` or `'desc'`, lead first), a column's `sortable`
  (the directions it allows, at least one of `'asc'` and `'desc'`; a press steps through them in the order listed) and
  `onsort(next)`; and the props of `Pagination`:
  `offset`, `limit`, `total`, `label`, `sizes`,
  `messages`, `onpage(offset)`, `onsize(n)` and `unfilteredTotal` (optional). Later groups add their own props: the slow-load statements of
  milestone 3 add the `status` value `'stopped'`, `oncancel()`, `onretry()` and the `messages` keys `stillLoading`,
  `cancel`, `stopped` and `retry`; the filter statements of milestone 4 add a column's `filter`, `filters`,
  `onfilters(next)`, `searchDelay`, `searchOnEnter` and `maxLength` (section 11), and `onreset()` and the snippet
  `criteria`, and `search` and `onsearch(text)` (the global search);
  the panels statements of milestone 4 add the snippet `panels` (section 4);
  the column statements of milestone 5 add `columnState` and `oncolumnstate(next)` (section 12); the selection
  statements of milestone 6 add `selection`, `onselectrow(event)` and `onselectpage(selected)` (section 13), the
  sticky statements `stickyHeader`, `stickyTop` and a column's `sticky` (section 14), and the child-row statements the
  snippet `detail` (rendered with `{ row }`), `detailName({ row })`, `expanded` and `onexpand(next)` (section 15); and the class hooks of milestone 8
  a column's `class`, `headerClass` and `align`, `rowClass({ row })` and `cellClass({ row, column })` (section 17); and
  the footer statements of milestone 13 a column's `footer` (text, or a snippet rendered with `{ column }`, section 20). Every function and snippet in these props follows
  "One object argument" below.
- **Orders in examples** are written `[code asc, name desc]`: the lead first; `asc` is `{ id, direction: 'asc' }`.
  Column Name has id `name`, Code has id `code`, Date has id `date`. Every sortable column in an example allows both
  directions unless the row says otherwise. An example with a sortable column passes an `onsort`; an example with a
  column filter passes `onfilters`; an example pager passes an `onpage`, and an `onsize` when it has `sizes`.
- **Pager places.** The pager shows page numbers and gaps; each counts as one place. "Page n" is a page number
  button. A row such as `1 … 4 5 6 … 20` lists the places in order.
- **The region** is the element with `role="region"` that holds the table (A11Y-09). **The alert** is the alert of
  RND-05. **The failed notice** is the element of A11Y-15 that holds the failed message (it also has `role="alert"`; a
  test tells the two apart by their text). **The live count** is the polite live region of A11Y-05, an element with
  `aria-live="polite"` and no role. **The status region** is the element with `role="status"` of A11Y-14 outside the
  filter dialogs (a dialog holds its own, FILT-64), which is not atomic (`aria-atomic="false"`), so a reader says what
  is added to it and not all it holds.
  They are two elements, and both are in the document in every state, the alert's included, where both are empty. A
  test finds the live count by its attribute, `[aria-live="polite"]:not([role])` within the component,
  one of the three elements a test finds by an attribute, because the count has no role of its own. **The progress
  indicator** of PRD-B22 is the element with the attribute `data-sdt-progress` within the component, the second,
  because it is hidden from assistive technology and so has no role or name. **A column's grip** of COL-13 is the
  element `[data-sdt-grip]` within its header cell, the third, for the same reason.
- **Shown columns.** Every given column is shown until the column statements add hiding.
- **"Emits X once"** (used by the statements that add user actions) means the callback prop `X` is called exactly once for that user action
  and no other callback is called.
- **Empty.** A text or an id is empty when nothing is left after trimming white space; `" "` is empty. A row id that
  is a number is never empty; a column id or a text that is not a string counts as empty (RND-05).
- **Same row id.** Two row ids are the same when their text forms are equal: the number 1 and the string "1" are the
  same id.
- **Queries.** A test finds elements by role, accessible name and visible text, may read the tag, the ARIA and HTML
  attributes, the ancestors and the descendants of an element so found, and may assert that the component holds no
  element of a named tag or selector, and may read a checkbox's `checked` and `indeterminate` properties; never a test
  id or a class, except THEME-09 and THEME-49, which test the public classes of PRD-K3 themselves, THEME-48 and
  THEME-50, which test where the stylesheet's internal classes sit, and THEME-23, THEME-24, THEME-27, THEME-28,
  THEME-29, THEME-53, THEME-54 and THEME-65, which test the classes the hook props write and the THEME-09 classes
  beside them, FTR-01 and FTR-08, which test the classes a footer cell carries and those it does not, and CHILD-01, whose header cell's visible text is read as its text outside the visually hidden
  `sdt-sr-only` element. One
  component test of a column's `align`, which carries no statement's id since THEME-26 is tested in a real browser, may
  read the internal alignment classes `sdt-center` and `sdt-end` it writes, so the markup's mutants can be killed. The
  unmarked component and server-render rows of STATE-15 and STATE-29 read the status line's class `sdt-status`: the room
  it keeps can be seen only in a real browser, and the simulated DOM and the server render show only the class. The
  classes `sdt-status`, `sdt-progress` and `sdt-stopped` are internal: they are not among the public classes of PRD-K3.
- **Words.** Quoted words are the English defaults. Every fixed word is a prop (RND-06, SORT-17, PAGE-19).
- **One object argument.** Every function in the props of `DataTable`, `Pagination` and `PageSize`, and every snippet among them
  that receives anything, takes at most ONE argument: an object, read-only in its type, whose fields a later release
  only adds (it never removes, renames or reorders one), or a single value. A row is passed inside the object
  (`value({ row })`, `getRowId({ row })`), never alone. A callback that reports one new state value receives that
  value alone (`onsort(next)`, `onpage(offset)`); one with nothing to report receives nothing (`oncancel()`);
  a snippet with nothing to show takes nothing (`heading`, `actions`, `criteria`, `panels`); none receives two or more
  arguments (`cellClass({ row, column })`, never `cellClass(row, column)`). The words' functions follow the same rule
  (`rowCount(count)`, `info({ first, last, total })`). Reason: a positional list can only grow at its end and never
  drop a place without breaking every caller, and PRD-K3 makes each signature public; one object lets a later
  release add a field without a break and lets a consumer take only the fields it needs. AG Grid passes one object
  to `getRowId`, `valueGetter` and `getRowClass`; TanStack Table and MUI X to their cell renderers (FETCHED
  2026-11-24). Example: `value: ({ row }) => row.name`, `getRowId: ({ row }) => row.id`, and a `cell` snippet
  written `{#snippet open({ row })}`, which takes one of the two fields it is given. RND-18 states it and checks the
  types.
- **Data.** Example data is synthetic: rows such as `{ id: 'r1', name: 'Beta' }`.
- **Ids.** A statement keeps its id while its meaning stays, also when it is narrowed. A new or split-off behaviour
  takes the next free number in its group; A11Y-33 and A11Y-34 (reserved for the slow-load group, which needed
  neither), THEME-18, THEME-35 and THEME-40 stay unused. A requirement id from `docs/PRD.md` is written `PRD-B1`.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7).
- **One milestone per statement.** Every example of a statement can be run inside the milestone that owns the
  statement. A group written for a later milestone never adds a row, a prop or a component to an earlier statement;
  it writes a new statement with the next free id in its own group, which may cite the earlier one ("as RND-05, for
  the sort props"). A statement's test arrives with the pull request that makes its last example runnable. Reason: a
  statement is not yet tested until all its examples run, and that blocks the close of its milestone (the method,
  section 2, step 7).
- **What a statement covers.** A statement covers what its examples show. Where a later group's controls or states
  need the same rule, that group's own statement states it; an earlier statement is never widened to anticipate them.
  One exception: a statement whose words name every state or the whole mounted life ("in every state", "whatever
  `status` is", "exactly while ... ready", "while mounted") also covers a later group's state or control; that group
  writes no sentence for it, lists the statement at the head of its own statements, and its build adds an example row
  to that statement's test, under its marker. The statement's text is not changed.

---

## 1. Rendering and cells (RND)

**RND-01** The table MUST render the rows in exactly the order given, and MUST NOT sort, filter or slice them.
- Examples (the test runs every row):

  | Rows given | Body rows shown, in order |
  |---|---|
  | r3 "Gamma", r1 "Alpha", r2 "Beta" | r3, r1, r2 |
  | r1 "Beta", r2 "Beta", r3 "" | r1, r2, r3 |
  | 25 rows r01 ... r25 | the same 25 rows, r01 first, r25 last |

- Reason: the server orders and pages the rows; a reorder or a cut in the browser would show rows the server did not
  put there.
- Layer: component.
- Traces: PRD-B1.

**RND-02** A column with a `cell` snippet MUST render that snippet in each of its cells, called with one object
`{ row, column }`: that cell's row and its column.
- Example: a `cell` snippet that renders a link "Open <row's name> in <column's id>" for the Name column shows "Open
  Beta in name" in r1's Name cell and "Open Gamma in name" in r2's.
- Reason: links, badges and cell menus belong to the consumer, so the table needs no knowledge of what a value means.
- Layer: component.
- Traces: PRD-B3.

**RND-08** A column without a `cell` snippet MUST render as the cell's text what its `value` returns for `{ row }`, that
cell's row.
- Example: the column `{ id: 'name', label: 'Name', value: ({ row }) => row.name }` shows "Beta" in row r1, and each call
  of `value` received `{ row: r1 }`.
- Reason: most columns are plain text and should not need a snippet each.
- Layer: component.
- Traces: PRD-B3.

**RND-03** Every text the table is given MUST render as text, never as markup.
- Examples (the test runs every row, once with the value `<img src=x onerror=alert(1)>` and once with `<none>`):

  | Prop that carries the text |
  |---|
  | `caption` |
  | a column `label` |
  | a default cell (a column's `value`) |
  | each entry of `messages`, the returned text of `rowCount` included |

  In every row the literal text appears on the page, in an accessible name or in an accessible description, and the
  component holds no `img` and no `none` element. Later groups state their own props in their own statements (SORT-23 for sort, PAGE-20 for the pager). (`regionLabel` has no
  row: an attribute value has no markup path.)
- Reason: the values come from a server and may hold anything; any markup path is a cross-site scripting path.
- Layer: component.
- Traces: PRD-S2.

**RND-04** The component source MUST NOT contain a raw-HTML path.
- Examples (each row, placed in a canary file, is a finding of the ban that names it; that the component source,
  holding none of them, is not a finding is checked from the pull request that adds `src/lib`):

  | Raw-HTML path in a canary file |
  |---|
  | `{@html x}` |
  | `el.innerHTML = x` |
  | `el["innerHTML"] = x` |
  | `el.outerHTML = x` |
  | `Object.assign(el, { innerHTML: x })` |
  | `Object.assign(el, { outerHTML: x })` |
  | `Object.assign(el, { srcdoc: x })` |
  | `el.insertAdjacentHTML("beforeend", x)` |
  | `document.write(x)` |
  | `document.writeln(x)` |
  | `window.document.write(x)` |
  | `el.ownerDocument.write(x)` |
  | `document.execCommand("insertHTML", false, x)` |
  | `range.createContextualFragment(x)` |
  | `new DOMParser().parseFromString(x, "text/html")` |
  | `Document.parseHTML(x)` |
  | `Document.parseHTMLUnsafe(x)` |
  | `el.setHTML(x)` |
  | `el.setHTMLUnsafe(x)` |
  | `createRawSnippet(() => ({ render: () => x }))` |
  | `<iframe srcdoc={x}></iframe>` |
  | `<iframe {srcdoc}></iframe>` |
  | `el.srcdoc = x` |
  | `el.setAttribute("srcdoc", x)` |

  A static check sees literal names and plain string literals only: a name built at run time, a template literal, a
  cast, an alias (`const d = document; d.write(x)`), `Reflect.set`, `setAttributeNS` or a computed `svelte:element`
  `this` is not seen, and such code is left to review.
- Reason: RND-03 sweeps the props that exist; the check also covers every prop added later and each listed API that
  turns a string into markup, Svelte's own `createRawSnippet` among them.
- Layer: static check.
- Traces: PRD-S2.

**RND-05** For invalid input the table MUST render one alert holding the fixed text `invalidInput` ("This table
cannot be shown.") instead of the table.
- Examples (the test runs every row: one element with `role="alert"` holding that text, and no `table` element; the
  code and the console text of each row are the line of RND-17):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `caption` is empty | `captionEmpty` | "Table caption must not be empty." |
  | `caption` is not a string (left out by a plain JavaScript caller) | `captionEmpty` | "Table caption must not be empty." |
  | `regionLabel` is empty | `regionLabelEmpty` | "Table region label must not be empty." |
  | `columns` is empty | `noColumns` | "Table has no columns." |
  | `columns` is not an array (left out) | `noColumns` | "Table has no columns." |
  | a column is not an object (`null`, the text "name") | `columnIdEmpty` | "A column id is empty: columns[i]." |
  | a column id is empty | `columnIdEmpty` | "A column id is empty: columns[i]." |
  | a column id is not a string (the number 7) | `columnIdEmpty` | "A column id is empty: columns[i]." |
  | two columns share an id | `columnIdDuplicate` | "Two columns share an id: columns[i] and columns[j]." |
  | a column label is empty | `columnLabelEmpty` | "A column label is empty: columns[i]." |
  | a column label is not a string (left out) | `columnLabelEmpty` | "A column label is empty: columns[i]." |
  | two column labels are equal after trimming ("Name" and "Name ") | `columnLabelDuplicate` | "Two columns share a label: columns[i] and columns[j]." |
  | a column has neither `value` nor `cell` | `columnContentMissing` | "A column has no value and no cell: columns[i]." |
  | a column's `value` is given and is not a function (the text "name"), and it has no `cell` snippet | `columnContentMissing` | "A column has no value and no cell: columns[i]." |
  | a column's `cell` is given and is not a snippet (the text "name"), and it has no `value` function | `columnContentMissing` | "A column has no value and no cell: columns[i]." |
  | `status` is a value outside its type (the text "done", `null`) | `statusUnknown` | "Table status is not known." |
  | `rows` is not an array (left out), with `status 'ready'` | `rowsNotList` | "Table has no list of rows." |
  | `pageInfo` is given (neither `null` nor `undefined`) and is not an object, or its `total` or `offset` is not a count (a safe whole number of 0 or more, as PAGE-16), its `limit` is not a count above 0, or its `unfilteredTotal` is given (neither `null` nor `undefined`) and is not a count | `pageInfoInvalid` | "The page position is not valid." |
  | a row id is empty | `rowIdEmpty` | "A row id is empty: rows[i]." |
  | two rows share an id | `rowIdDuplicate` | "Two rows share an id: rows[i] and rows[j]." |
  | two rows share an id in its text form (the number 1 and the string "1") | `rowIdDuplicate` | "Two rows share an id: rows[i] and rows[j]." |
  | `getRowId` throws | `rowIdUnreadable` | "A row id could not be read: rows[i]." |
  | `getRowId` returns a value that is neither a string nor a finite number (`NaN`, `Infinity`, `null`) | `rowIdUnreadable` | "A row id could not be read: rows[i]." |

  A console text ending in a place names the fault's position: `i` is the index in `columns` or `rows` of the first
  column or row the fault lies in; for two that share an id or a label, `j` is the first index whose id or label an
  earlier column or row has, and `i` that earlier one's (ids `a`, `b`, `b`, `a`: `columns[1] and columns[2]`). An
  index counts from 0, as the array does. A row's place is its index, never its id.

  A finite number is a valid row id: rows with ids 0 and 1 (numbers, as server JSON gives them) show the table and
  no alert. `rows` that is not an array is no fault while `status` is `loading`, `failed` or `stopped` (STATE-08,
  STATE-22).

  `status` left out or given as `undefined` takes its default, `'ready'`, and is no fault.

  `pageInfo` left out or given as `null` or `undefined` is no fault, and keys beside its four (the pager's `onpage`,
  `onsize` and `sizes`) are not read: `{ offset: 10, limit: 10, total: 57, unfilteredTotal: 100 }`, the same with those
  three keys, the first page of an empty answer `{ offset: 0, limit: 10, total: 0 }`, `unfilteredTotal` given as
  `null`, and `pageInfo` given as `null` or `undefined` each show the table and no alert. It is checked in every
  `status`, after `rowsNotList` and before the row ids: with `rows` left out as well it is `rowsNotList`, with an
  empty row id as well it is `pageInfoInvalid`. The checks are the pager's own (PAGE-16), so the test runs one row per
  check: `total` -1, `offset` 0.5, `limit` 0, `unfilteredTotal` -1, and the text "Showing 1 to 10".

  A column with a `value` function or a `cell` snippet is valid when its other one is given and is not a function:
  it renders by RND-08 or RND-02 (a `value` function beside `cell` the text "name" shows the value's text; a `cell`
  snippet beside `value` the text "name" shows the snippet).

  Rows that cannot be drawn: a column's `value`, a `cell` snippet or a `detail` snippet that throws while the body rows
  are drawn in the browser gives the alert too, with the code `rowsUndrawn` and the console text "The rows could not
  be drawn." with no place (the throw does not say where). It is found by drawing, not before it, so it comes after
  every other fault, and "Reset table" stays beside it (FILT-30). Only what is drawn counts: a hidden column's value
  is not read. The alert replaces the whole table, rows drawn in an earlier part (ROWS-02) included. It stays until
  `rows` or `columns` is a new array; a change inside the same array does not draw again, and an array given again
  after another one is drawn again. Svelte reports the throw to the table after the app's `transformError` option
  of `mount` or `hydrate` has run, so an app whose `transformError` waits shows the header and no rows until then;
  rows or columns given before Svelte reports the throw count as the ones that threw.
  - Examples (the test runs every row):

    | Input | Shown |
    |---|---|
    | rows r1 and r2, a column's value throws for r2 | the alert, `rowsUndrawn` |
    | a column's `cell` snippet throws | the alert, `rowsUndrawn` |
    | a valid table of r1, then new rows r1 and r2 | the alert, `rowsUndrawn` |
    | a valid table, then new columns, one whose value throws for r2 | the alert, `rowsUndrawn` |
    | a `detail` snippet that throws, then r1 expanded | the alert, `rowsUndrawn` |
    | mounted with the column whose value throws for r2 hidden (`columnState`) | the table, no line |
    | the alert, then the same arrays with another caption | the alert, the value not called again |
    | the alert, then new rows holding r1 only; or new columns without the one that throws | the table |
    | rows A throw, then rows B, then A again with the value no longer throwing | the alert, the table, the table |
    | the alert, then new rows whose value throws again | a second line |
    | a server render that draws, hydrated in a browser where the value throws | the alert, no row of the server's left, no hydration report |
    | 1000 rows, a value that throws for row 1, 300 or 900, in Chromium, Firefox and WebKit | the alert, no uncaught error |

  Stated limits, not detected: a plain function given as `cell` is taken as a snippet (a snippet is a function, and
  the two cannot be told apart); a throw in a server render is not caught and fails the render as before, since a
  boundary that caught it there would write the error into the page.

  With several faults at once, the console line names the first row of this table that applies (for example an empty
  caption and two rows sharing an id: `captionEmpty`); the alert is the same for every fault. Later groups state the
  faults of their own props in their own statements (SORT-15 for sort).
- Reason: a wrong table is worse than none; the user would read, and later select or export, the wrong rows. One
  text for every fault keeps developer wording off the user's screen and out of every translator's list; the
  developer gets the cause on the console (RND-17).
- Layer: component.
- Traces: PRD-B16, PRD-B3.

**RND-09** The alert and the console line of RND-17 MUST hold no value taken from the rows, the column definitions or
a thrown error.
- Examples (the test runs every row, and in each it first finds the alert and the console line RND-17 gives that
  input):

  | Invalid input | Text that must not appear in the alert or the console line | The line's place (development) |
  |---|---|---|
  | two rows with id `r2`, the second named "Hidden-77" | "r2", "Hidden-77" | `rows[0] and rows[1]` |
  | a `getRowId` that throws an error saying "token-9" | "token-9" | `rows[0]` |
  | two columns with id `col-x9` | "col-x9" | `columns[0] and columns[1]` |
  | a column with id `col-y7` and an empty label | "col-y7" | `columns[0]` |
  | a column's value that throws an error saying "token-9" | "token-9" | none |

  A place (the index of a column or a row, RND-05) and the name of a prop are no value from the input, and the line
  may hold them. A column id stays out of the line although the errors of LOCAL-05 and LOCAL-28 name one: those are
  thrown to the application's code, which decides where the text goes, while the table writes this line itself, and
  the index finds the column as surely.

  For `rowsUndrawn` in development, a second `console.error` call follows the line and holds the thrown error as
  Svelte hands it to the table, after an app's `transformError` (RND-17). It is not the line, and a production build
  writes nothing of the error.

- Reason: alerts and console lines are often logged, screenshotted or sent to an error tracker, and row values may be
  confidential (PRD-S4).
- Layer: component.
- Traces: PRD-S4, PRD-B16.

**RND-10** While the alert is shown, the `heading` snippet MUST still render.
- Example: `columns []` with a `heading` snippet holding the heading "Orders": the heading "Orders" is on the page
  beside the alert.
- Reason: the user still knows which table failed. The actions stay too (EXP-02), so there is a way back.
- Layer: component.
- Traces: PRD-B16.

**RND-13** While the input is invalid, the alert MUST be the only state the table shows, whatever `status` is.
- Examples (the test runs every row, each with `columns []`; in every row exactly one element has `role="alert"` and
  it holds "This table cannot be shown."):

  | `status` | `busy` | Not shown |
  |---|---|---|
  | `loading` | false | "Loading data…" |
  | `failed` | false | "The data could not be loaded." |
  | `stopped` | false | "Loading stopped" |
  | `ready` | false | "No data." and any count text |
  | `ready` | true | any count text |

- Reason: a state message beside the alert would describe a table that is not there, and two alerts compete for the
  screen reader.
- Layer: component.
- Traces: PRD-B16, PRD-B15.

**RND-17** For invalid input the table MUST write one `console.error` line naming the fault, once for each change of
the line, in the browser only.
- Examples (the test runs every row with a spy on `console.error`; "development" is a build in which `esm-env`'s
  `DEV` is true, "production" one in which it is false; the codes and texts are those of RND-05's and SORT-15's
  tables):

  | Case | `console.error` calls |
  |---|---|
  | each row of RND-05's and SORT-15's tables, in development | one: `SvelteDT: <code>: <console text>`, with the row's place |
  | the same rows, in production | one: `SvelteDT: <code>` |
  | valid input | none |
  | the same fault, props rerendered | still one |
  | the same fault in another place (two columns share an id, then two other columns do), in development | two, one per place |
  | the same, in production | still one |
  | a fault, then another fault | two, one per code |
  | a fault, then valid input, then the same fault | two |
  | two mounted tables with a fault each | one each |
  | several faults at once | one, naming the first row that applies (RND-05's table, then SORT-15's) |
  | the table rendered on the server | none |
  | `rowsUndrawn` (RND-05), in development | two: the line, then the thrown error (after an app's `transformError`) |
  | `rowsUndrawn`, in production | one: `SvelteDT: rowsUndrawn` |

  Each mounted table logs once for each change of its line, so a remount logs again, and in development a fault that
  moves to other columns or rows logs again: a developer who fixed one duplicate learns of the next. The line is for
  the developer, not a word the table shows: English only, no entry of `messages`. In production the texts are absent
  and the code remains, as in Svelte's own warnings and AG Grid's errors. The line holds no value from the input
  (RND-09). The error behind `rowsUndrawn` follows in development only, so the stack of a fault in a consumer's
  function, or in the table's own markup, stays readable; in production it still reaches the `transformError` option
  of Svelte's `mount` and `hydrate`, which receives every error a boundary catches.
- Reason: the user needs no developer text and a translator no list of them, but the developer needs the cause, and
  the code is what they search for; texts that only development shows keep every production bundle free of them.
- Layer: component; the server row is a component test in a Node environment.
- Traces: PRD-B16, PRD-S4.

**RND-18** Every function and every snippet in the props of `DataTable`, `Pagination` and `PageSize` MUST take at most one
argument: an object, read-only in its type, or a single value (a row is a field of the object, as `{ row }`, never the
single value).
- Examples. At run time (rows r1 `{ id: 'r1', name: 'Beta' }` and r2 `{ id: 'r2', name: 'Gamma' }`; columns Id and
  Name, Name with a `cell` snippet; every call recorded):

  | Called | Every call receives |
  |---|---|
  | `getRowId` | one argument, `{ row: r1 }` or `{ row: r2 }`, the row objects themselves; each at least once |
  | Name's `cell` | an object whose `row` is r1 or r2, the row object itself, and whose `column` is the Name column object itself |

  In the exported types, for every function and snippet of the props of `DataTable`, `Pagination` and `PageSize` at any depth
  (the columns, the filters, the messages): none takes two or more parameters, none takes the row itself, and every
  argument object other than a list is read-only. A planted function with two parameters, a planted
  `(row: Row) => string`, a planted snippet `Snippet<[Row, string]>` and a planted function of a mutable object are
  each found. (`value`'s call shape is RND-08's, the snippet's fields RND-02's.)
  Stated limits: a component or props type added later is checked once it is added to the test's list (today
  `DataTableProps`, `PaginationProps` and `PageSizeProps`); whether a one-value callback reports a new state value, or should pass an
  object, is judged in review, not by the check. The check reads each function's parameter list as declared, so it
  misses: a row taken as a single OPTIONAL parameter (`(row?: Row) => string`), overloads whose last signature has one
  parameter, and an argument that is an array or a tuple, read-only or not (`onsort`'s `next` is one); and it flags as a mutable object an argument of a type that
  is not a plain record: a Svelte `Component<...>`, `Date`, `Map`, `ReadonlyMap`, `AbortSignal`, `Event`, or an
  intersection of read-only objects. None of these is in the props today; one added later is judged in review and,
  for a flagged type, the guard is narrowed in that statement's own commit.
- Reason: a list of positional arguments can only grow at its end and never lose a place without breaking each
  caller, and PRD-K3 makes every signature public; one object lets a later release add a field without a break and
  lets a consumer take only what it needs (Conventions, "One object argument").
- Layer: component; the types half a static check: the gate's `svelte` step type-checks the test file, and the
  planted types are its canaries.
- Traces: PRD-K3.

**RND-14** The `heading` snippet MUST render before the region, or before the alert where there is no region, in
every state.
- Examples (the test runs every row; a `heading` snippet holding the heading "Orders"; the heading comes before the
  region in document order, and before the alert where there is no region):

  | State |
  |---|
  | `status 'loading'` |
  | `status 'failed'` |
  | `status 'ready'`, no rows |
  | `status 'ready'`, with rows |
  | the alert of RND-05 |

- Reason: the heading names what follows; read or tabbed after the table it would name nothing.
- Layer: component.
- Traces: PRD-A3, PRD-B16.

**RND-15** After `rows` changes to the same row ids in another order, each row MUST be rendered by the same element as
before.
- Example: `rows` r1, r2, r3 (by `getRowId`) are rendered; the consumer passes new row objects with the same ids and
  data in the order r3, r1, r2. For each id, the `tr` that rendered it before is the same element (`===`) that renders
  it after, now in the new order. Break that turns it red: the rows' key changed to the index (or to the row object).
- Reason: a server answer brings new objects for the same rows; without a stable element per row, the element at a
  place would show another row's data, and focus, a text selection or a cell snippet's own state held there would pass
  to that other row.
- Layer: component.
- Traces: PRD-B1.

**RND-16** After `columns` changes to the same column ids in another order, each column's header cell and each of its
cells MUST be rendered by the same element as before.
- Example: columns `name`, `city` over rows r1 and r2 are rendered; the consumer passes new column objects with the
  same ids in the order `city`, `name`. For each column id, its `th` and its `td` in r1 and in r2 are the same elements
  (`===`) as before, now in the new order. Breaks that turn it red: the header cells' key changed to the index (or to
  the column object); the cells' key changed to the index (or to the column object).
- Reason: column order is app state the consumer changes; without a stable element per column, the header cell at a
  place would show another column, and focus on its sort button (which sits inside the header cell) or a cell
  snippet's own state would pass to that other column.
- Layer: component.
- Traces: PRD-B1.

**RND-06** Every fixed word the table shows or announces MUST come from a prop with an English default.
- Examples (the test runs every row; it passes a full `messages` object of non-English words, then checks that each
  replacement appears where the row says and that no English default is left on the page, in an accessible name or
  in a description):

  | Message | English default | Shown by |
  |---|---|---|
  | `loading` | "Loading data…" | STATE-01 |
  | `failed` | "The data could not be loaded." | STATE-02 |
  | `empty` | "No data." | STATE-03 |
  | `noMatch` | "No matching rows." | STATE-30 |
  | `rowCount` (a function of the count) | "2 rows displayed" for 2 rows; "1 row displayed" for 1 row | A11Y-05 |
  | `invalidInput` | "This table cannot be shown." | RND-05 |
  | any entry given as `undefined` (a translation lookup that misses) or `null`, or not of its type (the number 5 for a word; a text for `rowCount`), or an empty or blank text | that entry's English default | the statement that shows the entry |

  For example `messages={{ loading: 'Laden…' }}` shows "Laden…" while `status` is `loading`, and
  `rowCount: (n) => n + ' Zeilen'` makes the live count say "2 Zeilen". Later groups state their own words in their own
  statements (SORT-17 for sort, PAGE-19 for the pager).
- Reason: consumers translate and reword without forking the component.
- Layer: component.
- Traces: PRD-I1, PRD-I2.

**RND-07** A column that is not sortable MUST NOT show a sort button.
- Example: the columns Name and Note, neither configured as sortable: neither header cell holds a button, and the
  page holds no button named "Name" or "Note". (SORT-10 is the positive half.)
- Reason: a control that does nothing misleads.
- Layer: component.
- Traces: PRD-B3.

**RND-11** A column without a filter MUST NOT show a filter button.
- Example: the columns Name and Note, neither with a filter: no button whose name starts with "Filter" exists. (The
  filter group states the positive half in its own statement.)
- Reason: a control that does nothing misleads.
- Layer: component.
- Traces: PRD-B3.

**RND-12** The "Reset table" button MUST NOT be shown while no column is sortable or has a filter.
- Example: two columns with neither: no button "Reset table" exists, in every state (STATE-01 to STATE-07 and the
  alert). (The filter group states the positive half in its own statement.)
- Reason: read-only tables are a common use and should carry no dead controls.
- Layer: component.
- Traces: PRD-B3, PRD-B8.

## 2. States (STATE)

**STATE-01** With `status 'loading'`, the table MUST show the loading message and MUST NOT show the empty message.
- Example: `status 'loading'`, `rows []`: "Loading data…" is shown and "No data." is not.
- Reason: "no data" before the answer arrives is a false statement about the data.
- Layer: component.
- Traces: PRD-B15.

**STATE-02** With `status 'failed'`, the table MUST show the failed message and MUST NOT show the empty message.
- Example: `status 'failed'`, `rows []`: "The data could not be loaded." is shown and "No data." is not.
- Reason: a failure is not an empty result, and the user must know to try again.
- Layer: component.
- Traces: PRD-B15.

**STATE-03** With `status 'ready'` and no rows, the body MUST show the empty message in one cell that spans every
shown column.
- Example: three columns, `rows []`: one body cell with `colspan="3"` holding "No data."; the same with
  `busy true` (a newer answer is on its way, and STATE-05 keeps what is shown). (The selection statements state
  that the selection column is counted too, in their own statement.)
- Reason: a message squeezed into one column reads as a value in that column.
- Layer: component.
- Traces: PRD-B15.

**STATE-30** With `status 'ready'` and no rows, while `search` is not blank or an entry of `filters` applies (a text
that is not blank, a selection that is not empty, FILT-08), the body MUST show the no-match message in place of the
empty message, in the same one spanning cell.
- Examples (the test runs every row; three columns, Name with a text filter and Note with a categorical filter of the
  options a and b, `rows []`, `status 'ready'`):

  | Applied | The body's one cell, with `colspan="3"` |
  |---|---|
  | `search 'zz'` | "No matching rows." |
  | `filters` with Name's text "zz" | "No matching rows." |
  | `filters` with Note's selection ["a"] | "No matching rows." |
  | `filters` with Name's text "  " first and Note's selection ["a"] (one entry of two applies) | "No matching rows." |
  | `search '  '` and `filters` with Name's text "  " (both blank) | "No data." |
  | `filters` with Note's selection [] | "No data." |
  | neither: the application's own criteria emptied the rows | "No data." |

  With `search 'zz'` and `status 'failed'`: "The data could not be loaded." is shown, and neither "No matching
  rows." nor "No data." is; the same with `status 'loading'` and "Loading data…".
- Reason: a user whose search or filter matches nothing learns that, not that the table holds no data (DataTables'
  `language.zeroRecords`). The table knows only its own search and filters: rows that the application's own criteria
  emptied keep the empty message, and the application words that case through `messages.empty`.
- Layer: component.
- Traces: PRD-B15, PRD-I1.

**STATE-04** The table's `aria-busy` MUST be "true" exactly while `busy` is true or `status` is `loading`, and "false"
otherwise.
- Examples (the test runs every row; the region carries no `aria-busy` in any row):

  | `status` | `busy` | The table's `aria-busy` |
  |---|---|---|
  | `ready` | false | "false" |
  | `ready` | true | "true" |
  | `loading` | false | "true" |
  | `failed` | false | "false" |

  A rerender from the second row to the first turns "true" into "false".
- Reason: assistive technology learns that the content is about to change. `aria-busy` on the table is also a
  documented state selector (PRD-K3): an application's style rules select the loading table by it, so it stays on the
  `table` and off the region.
- Layer: component.
- Traces: PRD-B15, PRD-K3.

**STATE-05** While `status` is `ready` and `busy` is true, the table MUST keep showing the rows it was given.
- Example: 25 rows with `status 'ready'` and `busy true`: 25 body rows are shown.
- Reason: the user keeps their context while the next page loads.
- Layer: component.
- Traces: PRD-B2, PRD-B1.

**STATE-06** With `status 'loading'`, the table MUST show the loading message and none of the rows it is given.
- Example: `status 'loading'` with three rows Beta, Gamma, Delta: "Loading data…" is shown, and no body cell holds
  "Beta", "Gamma" or "Delta"; the same with `busy true`.
- Reason: `loading` means there is no answer yet, so any rows shown are not the answer; a refetch that keeps the
  rows on screen is `busy`, not `loading` (STATE-05).
- Layer: component.
- Traces: PRD-B15.

**STATE-07** With `status 'failed'`, the table MUST show none of the rows it is given.
- Example: `status 'failed'` with three rows Beta, Gamma, Delta: "The data could not be loaded." is shown, and no
  body cell holds "Beta", "Gamma" or "Delta".
- Reason: `failed` means the answer did not arrive, and PRD-B15 gives the failed state no count; a consumer that wants
  to keep the last rows after a failed refetch keeps `status 'ready'` and reports the failure itself.
- Layer: component.
- Traces: PRD-B15.

**STATE-08** With `status 'loading'` or `status 'failed'`, the table MUST show that state's message, and not the
alert, when `rows` is not an array.
- Examples (the test runs every row; columns Name and Code, `rows` as given; no element holds the alert text of RND-05):

  | `status` | `rows` | Shown |
  |---|---|---|
  | `loading` | `undefined` | "Loading data…" |
  | `loading` | `null` | "Loading data…" |
  | `failed` | `undefined` | "The data could not be loaded." |

- Reason: a plain JavaScript caller whose request is still pending, or has failed, often has no rows to pass yet; the
  state already says what the user sees, and the alert would call a normal wait a fault. With `status 'ready'` the
  same input is a fault (RND-05). The type keeps `rows` a required array, as for the "left out" rows of RND-05: this
  serves callers the type does not reach, and a test passes such a value through a cast.
- Layer: component.
- Traces: PRD-B15, PRD-B16.

### Slow loads: the progress indicator, Cancel, the stopped state and "Try again" (milestone 3)

These statements add the `status` value `'stopped'`, `oncancel()`, `onretry()` and four `messages` keys (PRD-B22,
PRD-B23, PRD-B24). Times in their examples are counted from mount and are moved by fake timers: mounted loading or
busy, the indicator appears at 1000 ms and the still-loading text at 6000 ms. "Still loading"
is the still-loading text; "Cancel" and "Try again" are buttons found by those names.

Covered by earlier statements, rows added by this group's build (their words reach every state or the whole mounted
life): STATE-04 (`status 'stopped'`: "false"); A11Y-05 (`status 'stopped'`: the live count is empty); A11Y-22 (a step
from `failed` to `stopped`); RND-13 (`status 'stopped'`: "Loading stopped" is not shown; `status 'loading'` with
`oncancel` passed, at 6000 ms: no progress indicator, no "Still loading", no "Cancel"; `status 'loading'`, at
1100 ms `columns []`: no progress indicator); RND-14 and EXP-02 (`status
'stopped'`, with and without `onretry`); EXP-01 (the same states); FOOT-01 and FOOT-03 (a rerender run
through the indicator, the still-loading text with "Cancel", `stopped` with "Try again" and `failed` with "Try
again"); FOOT-02 (the same run, with a press on each button).

**STATE-09** While the input is valid, the progress indicator MUST appear once `status` has been `loading`, or `busy`
has been true, for 1 second without a gap, and not before.
- Examples (the test runs every row; "present" means the progress indicator is in the component):

  | Steps | Present at |
  |---|---|
  | mounted with `status 'loading'` | not at 999 ms; at 1000 ms |
  | mounted with `status 'ready'`, two rows, `busy true` | not at 999 ms; at 1000 ms |
  | `status 'loading'`; at 600 ms `status 'ready'` with two rows and `busy true` | at 1000 ms (a change from loading to busy is no gap) |
  | `status 'loading'`; at 600 ms `status 'ready'`, `busy false`; at 700 ms `status 'loading'` | not at 1000 ms nor at 1699 ms; at 1700 ms |

- Reason: a fast answer must not flash an indicator; a slow one must be visibly in progress (PRD-B22).
- Layer: component.
- Traces: PRD-B22.

**STATE-10** Once shown, the progress indicator MUST stay at least 500 ms, and MUST go once that time has passed and
neither `status 'loading'` nor `busy` true holds.
- Examples (the test runs every row; mounted with `status 'loading'`, so the indicator appears at 1000 ms):

  | Answer | Present at | Gone at |
  |---|---|---|
  | at 1100 ms `status 'ready'` with two rows, `busy false` | 1499 ms | 1500 ms |
  | at 1100 ms `status 'failed'` | 1499 ms | 1500 ms |
  | at 2000 ms `status 'ready'` with two rows, `busy false` | 1999 ms | 2000 ms |
  | at 2000 ms `status 'stopped'` | 1999 ms | 2000 ms |
  | at 1100 ms `status 'ready'` with two rows, `busy false`; at 1200 ms `status 'loading'`; at 2500 ms `status 'ready'` with two rows, `busy false` | 2499 ms | 2500 ms |

- Reason: an indicator that blinks for a frame reads as a glitch; once the answer is there and the minimum has passed,
  nothing is in progress any more (PRD-B22).
- Layer: component.
- Traces: PRD-B22.

**STATE-11** The progress indicator MUST be hidden from assistive technology and MUST hold no focusable element.
- Example: at 6000 ms with `status 'loading'` and `oncancel` passed: the indicator has `aria-hidden="true"`, and no
  element in it is focusable or a button, link or form control; the button "Cancel" is not in it.
- Reason: the indicator is decoration; what it means reaches a screen-reader user through the polite status, and a
  control inside a hidden element would be reachable but unnamed (PRD-B22, PRD-B23).
- Layer: component.
- Traces: PRD-B22, PRD-B23.

**STATE-12** While the input is valid, the still-loading text MUST be shown exactly while `status 'loading'` or `busy`
true holds and the progress indicator has been present for 5 seconds or more.
- Examples (the test runs every row; "Still loading" is looked for in the component's text):

  | Steps | "Still loading" |
  |---|---|
  | `status 'loading'`, at 5999 ms | not shown |
  | `status 'loading'`, at 6000 ms | shown |
  | `status 'ready'` with two rows, `busy true`, at 6000 ms | shown |
  | `status 'loading'`; at 7000 ms `status 'ready'` with two rows, `busy false` | not shown at 7000 ms |
  | `status 'loading'`; at 6100 ms `status 'failed'` | not shown at 6100 ms; the indicator also goes at 6100 ms (STATE-10) |
  | `status 'loading'`; at 1100 ms `status 'ready'`, `busy false`; at 1200 ms `status 'loading'` | shown at 6000 ms: the indicator never went, so its 5 seconds run from 1000 ms |

- Reason: a load that takes long must say so in words, not only by an indicator that has stopped moving (PRD-B22).
- Layer: component.
- Traces: PRD-B22.

**STATE-13** The progress indicator MUST move for the first 5 seconds after it appears and MUST NOT move after.
- Example: `matchMedia('(prefers-reduced-motion: reduce)').matches` is false; `status 'loading'`. The test moves time
  by fake timers and sets each animation's `currentTime` to the time since it appeared. At 1000 ms and at 5999 ms the
  indicator, or an element in it, has a running animation (`getAnimations({ subtree: true })` holds one whose
  `playState` is "running"); at 6000 ms none is running.
- Reason: a moving part beside content a user is reading must stop within 5 seconds (WCAG 2.2.2), and the strict
  policy lets it move through a class only (PRD-B22, PRD-S1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B22.

**STATE-14** Under `prefers-reduced-motion: reduce`, the progress indicator MUST NOT move at any time.
- Example: `matchMedia('(prefers-reduced-motion: reduce)').matches` is true; `status 'loading'`: at 1000 ms and at
  6000 ms neither the indicator nor any element in it has a running animation.
- Reason: a user who asked the system for less motion gets a still indicator from the start (PRD-B22).
- Layer: real browser (Chromium, Firefox, WebKit), in a browser context the test runner configures with reduced
  motion.
- Traces: PRD-B22.

**STATE-15** After the line for them has appeared, and until unmount, the position and size of the region, and of an
element placed after the component, MUST NOT change as the progress indicator, the still-loading text and "Cancel"
appear and go. The line appears when `status` is first `loading`, or `busy` first true, while the input is valid; the
failed notice is the exception, which adds a line of its own.
- Examples (the test runs every row; `oncancel` passed; times are counted from the mount; the `getBoundingClientRect()`
  x, y, width and height of the region and of a paragraph placed after the component are each equal at every time the
  row names, the first time being read after the line has appeared):

  | Steps | Read at |
  |---|---|
  | mounted with `status 'loading'` | 500 ms, 1000 ms, 6000 ms |
  | mounted with `status 'ready'` and 25 rows; at 100 ms `busy true`; at 7100 ms `busy false` | 100 ms, 1100 ms, 6100 ms, 7150 ms (the frames after `busy false`) |

- Example, the exception: mounted with `status 'loading'`, at 6000 ms `status 'failed'`; the indicator and "Cancel" are
  gone and the region's y is greater than at 6000 ms by the height of the element with role `alert`.
- Reason: content that moves when the indicator, its text or "Cancel" comes or goes, or when removing the indicator,
  the text and "Cancel" at the end of a load that ends in a ready answer, puts something else under the pointer the
  user is about to press (PRD-B22). The failed notice must be seen and announced (WCAG 4.1.3, DEP-61), so it takes a
  line of its own.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B22, PRD-B23.

**STATE-29** Until `status` has first been `loading`, or `busy` first true, while the input is valid, the component
MUST keep no empty line between the status region and the region.
- Example: `status 'ready'` with 25 rows, `oncancel` passed, a `heading` snippet holding a link "All orders" and an
  `actions` snippet holding "Export", never loading or busy since mount: the top of the element with role `region`
  equals the bottom of the element with role `status`, which is empty.
- Reason: a table that never loads, such as one fed by the local data source (PRD-B21), shows no empty line above it;
  from its first load or refetch the line keeps its room until unmount (STATE-15). The owner's choice (PRD-B22).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B22, PRD-B2.

**STATE-16** The progress indicator, the still-loading text and "Cancel", each with its descendants, MUST overlap
neither the region nor a control of the `heading` or `actions` snippet, and MUST lie within the viewport's width.
- Example: 30 columns at least 120 px wide in a 600 px wide viewport, `status 'ready'` with 25 rows, `busy true`,
  `oncancel` passed, a `heading` snippet holding a link "All orders", an `actions` snippet holding "Export", the region
  scrolled to its right end; at 6000 ms the boxes of the indicator, of the still-loading text and of "Cancel", each with
  the boxes of all its descendants, intersect neither the region's box nor the boxes of "All orders" and "Export", and
  each lies within the viewport's width.
- Reason: outside the region they are never scrolled sideways out of view with a wide table, and they cover no control
  (PRD-B22).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B22, PRD-B23.

**STATE-17** While the input is valid, "Cancel" MUST be shown exactly while the still-loading text is shown and
`oncancel` is passed.
- Examples (the test runs every row):

  | Steps | `oncancel` | "Cancel" |
  |---|---|---|
  | `status 'loading'`, at 5999 ms | passed | not shown |
  | `status 'loading'`, at 6000 ms | passed | shown |
  | `status 'loading'`, at 6000 ms | not passed | not shown |
  | `status 'ready'` with two rows, `busy true`, at 6000 ms | passed | shown |
  | `status 'loading'`; at 7000 ms `status 'ready'` with two rows, `busy false` | passed | not shown at 7000 ms |

- Reason: a control that does nothing misleads (PRD-B3), so Cancel shows only when someone acts on it (PRD-B23).
- Layer: component.
- Traces: PRD-B23, PRD-B3.

**STATE-18** One press on "Cancel" or on "Try again" MUST emit that button's callback once.
- Examples (the test runs every row; "emits once" as the Conventions define it):

  | Button, state | Input | Emits once |
  |---|---|---|
  | "Cancel", `status 'loading'` at 6000 ms | click; Enter on the focused button; Space on the focused button | `oncancel` |
  | "Try again", `status 'stopped'` | click; Enter on the focused button; Space on the focused button | `onretry` |
  | "Try again", `status 'failed'` | click | `onretry` |

- Reason: two emits are two requests whose answers can race (PRD-B2).
- Layer: component; the Enter and Space rows in a real browser (Chromium, Firefox, WebKit), since an engine makes that key's click itself.
- Traces: PRD-B23, PRD-B24, PRD-B2.

**STATE-19** A press on "Cancel" or on "Try again" MUST NOT change what the table shows until the consumer passes new
props.
- Examples (the test runs every row; the callback records its call and passes nothing back):

  | Button, state | After the press |
  |---|---|
  | "Cancel", `status 'loading'` at 6000 ms | "Loading data…", "Still loading" and "Cancel" are still shown |
  | "Try again", `status 'stopped'` | "Loading stopped" and "Try again" are still shown; "Loading data…" is not |
  | "Try again", `status 'failed'` | "The data could not be loaded." and "Try again" are still shown |

  Break that turns it red: the table switches itself to its loading look on a press.
- Reason: the component stops and starts nothing itself; the application may refuse (PRD-B2, PRD-B23).
- Layer: component.
- Traces: PRD-B2, PRD-B23, PRD-B24.

**STATE-20** With `status 'stopped'`, the table MUST show the stopped message in one body cell that spans every shown
column, and none of the rows it is given.
- Examples (the test runs every row; three columns; the stopped message is read within the `table` element):

  | `rows` | Shown |
  |---|---|
  | `[]` | one body cell with `colspan="3"` holding "Loading stopped"; the `table` element and its header row are present |
  | Beta, Gamma, Delta | the same, and no body cell holds "Beta", "Gamma" or "Delta" |

- Reason: `stopped` means the user ended the load before any answer, so no row on screen is an answer; the header
  stays so the user still sees what the table is (PRD-B24: "where the rows would be").
- Layer: component.
- Traces: PRD-B24, PRD-B15.

**STATE-21** With `status 'stopped'`, the table MUST NOT show the empty message.
- Examples (the test runs every row): `status 'stopped'` with `rows []`, and with the rows Beta and Gamma: "No data."
  is nowhere in the component.
- Reason: a stopped load is not an empty result; "no data" would be a false statement about the data.
- Layer: component.
- Traces: PRD-B15, PRD-B24.

**STATE-22** With `status 'stopped'`, the table MUST show the stopped message, and not the alert, when `rows` is not an
array (as STATE-08, for the stopped state).
- Examples (the test runs every row; columns Name and Code; no element has `role="alert"`): `rows` `undefined`;
  `rows` `null`: "Loading stopped" is shown.
- Reason: a load cancelled before any answer often leaves the caller with no rows to pass; the state already says what
  the user sees.
- Layer: component.
- Traces: PRD-B24, PRD-B16.

**STATE-23** While the input is valid, "Try again" MUST be shown exactly while `onretry` is passed and `status` is
`stopped` or `failed`, whatever `busy` is.
- Examples (the test runs every row; valid input):

  | `status` | `busy` | `onretry` | "Try again" |
  |---|---|---|---|
  | `stopped` | false | passed | shown |
  | `failed` | false | passed | shown |
  | `stopped` | true | passed | shown |
  | `failed` | true | passed | shown |
  | `stopped` | false | not passed | not shown |
  | `failed` | false | not passed | not shown |
  | `loading` | false | passed | not shown |
  | `ready` | false | passed | not shown |
  | `ready` | true | passed | not shown |

- Reason: a control that does nothing misleads (PRD-B3), so the button shows only when someone acts on it (PRD-B24).
- Layer: component.
- Traces: PRD-B24, PRD-B3.

**STATE-24** While the input is invalid, "Try again" MUST NOT be shown.
- Examples (the test runs every row, each with `columns []` and `onretry` passed; the alert holds "This table
  cannot be shown."): `status 'stopped'`; `status 'failed'`: no button "Try again" exists.
- Reason: a retry beside the alert would offer to reload a table that cannot be shown (PRD-B24, PRD-B16).
- Layer: component.
- Traces: PRD-B24, PRD-B16.

**STATE-25** "Try again" MUST sit outside the region and after it in document order.
- Examples (the test runs every row; `onretry` passed): `status 'stopped'`; `status 'failed'`: "Try again" is not a
  descendant of the region and follows it in document order.
- Reason: outside the region the button is never scrolled sideways out of view with a wide table, and it has one
  place in both states, after the table and its message (PRD-B24, PRD-A3).
- Layer: component.
- Traces: PRD-B24, PRD-A3.

**STATE-26** The still-loading text, the stopped message and the names of "Cancel" and "Try again" MUST come from
`messages`, with English defaults (as RND-06, for this group).
- Examples (the test runs every row; it passes a full `messages` object of non-English words, then checks that each
  replacement appears where the row says and that none of these English defaults is left on the page, in an
  accessible name or in a description):

  | Message | English default | Shown by |
  |---|---|---|
  | `stillLoading` | "Still loading" | STATE-12 |
  | `cancel` | "Cancel" | STATE-17 |
  | `stopped` | "Loading stopped" | STATE-20 |
  | `retry` | "Try again" | STATE-23 |

  For example `messages={{ retry: 'Erneut versuchen' }}` names the button "Erneut versuchen".
- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: component.
- Traces: PRD-I1, PRD-B22, PRD-B23, PRD-B24.

**STATE-27** The still-loading text, the stopped message and the names of "Cancel" and "Try again" MUST render as text,
never as markup (as RND-03, for this group).
- Examples (the test runs every row, once with the value `<img src=x onerror=alert(1)>` and once with `<none>`): the
  `stillLoading` and `cancel` messages at 6000 ms with `status 'loading'` and `oncancel` passed; the `stopped` and
  `retry` messages with `status 'stopped'` and `onretry` passed. In every row the literal text appears on the page or
  in an accessible name, and the component holds no `img` and no `none` element.
- Reason: the words may come from a translation file the consumer does not review; any markup path is a cross-site
  scripting path (PRD-S2).
- Layer: component.
- Traces: PRD-S2.

**STATE-28** While the input is valid, the stopped message MUST be in the component exactly while `status` is
`stopped`.
- Examples (the test runs every row; columns Name and Code; mounted with the first step, then rerendered step by step;
  after each step it reads the component's text content, which includes hidden text):

  | Steps | "Loading stopped" after each step |
  |---|---|
  | `stopped`, `loading`, `stopped` | in the table; nowhere in the component; in the table |
  | `stopped`, `ready` with two rows, `failed`, `stopped` | in the table; nowhere; nowhere; in the table |

  Break that turns it red: the message rendered whatever `status` is.
- Reason: a message about a stopped load shown during a load, after a failure or beside rows would state something
  false about the data (PRD-B15, PRD-B24).
- Layer: component.
- Traces: PRD-B24, PRD-B15.

## 3. Keyboard and screen reader: the APG table pattern (A11Y)

**A11Y-01** The table MUST be a native `table` element named by a `caption` element holding the `caption` prop.
- Example: `caption="Orders"` gives `getByRole('table', { name: 'Orders' })`, and that table's first child is a
  `caption` holding "Orders". While the table shows a sort button, the name is the caption text, a space and the
  sentence of SORT-28: "Orders Column names that are buttons sort the table."
- Reason: a native table keeps the screen reader's own table commands, and the caption names it.
- Layer: component.
- Traces: PRD-A2.

**A11Y-13** The caption MUST be hidden visually and stay in the accessibility tree.
- Example: `caption="Orders"`: the caption's bounding box is at most 1 by 1 CSS px, and the table's accessible name
  is still "Orders".
- Reason: the consumer's `heading` snippet is the visible title; a second visible title would repeat it.
- Decided at spec review (2026-11-17): the caption is hidden visually. The consumer's heading is the visible title,
  and a visually hidden caption is the standard way to name a table that already has a visible heading.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A2.

**A11Y-09** The table MUST sit inside a `role="region"` named by `regionLabel`.
- Example: `regionLabel="Orders table"` gives `getByRole('region', { name: 'Orders table' })`, which contains the
  table.
- Reason: the region names the part of the page that scrolls sideways and is the place a keyboard user scrolls it
  from (A11Y-12).
- Layer: component.
- Traces: PRD-A2.

**A11Y-12** The region MUST be in the Tab order exactly while it is a scroll container whose content overflows.
- Examples (the test runs every row; "in the Tab order" means Tab from the focusable element just before the table
  lands on the region):

  | Page | Region in the Tab order |
  |---|---|
  | 3 short columns in a 1280 px wide viewport (the table fits) | no |
  | 30 columns at least 120 px wide in a 600 px wide viewport (the table overflows) | yes |
  | the 30-column table, then the viewport widened to 4000 px without a remount | no |
  | the 3-column table in a 600 px viewport, then rerendered with 30 columns | yes |
  | the 30-column table with an `actions` snippet holding "Export" and a cell link "Open Beta" in its first column | yes: Tab from "Export" lands on the region, the next Tab on "Open Beta" |

  (The sticky group states `stickyHeader` in its own statement: the region is then no scroll container and so never a
  stop.)
- Reason: a keyboard user needs a focus stop to scroll a wide table, and a stop that scrolls nothing is noise.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A2, PRD-A3.

**A11Y-08** While the region is in the Tab order and has focus, the arrow keys MUST scroll it horizontally.
- Example: the 30-column table of A11Y-12 in a 600 px viewport: Tab to the region, press ArrowRight three times, and
  the region's `scrollLeft` grows; press ArrowLeft and it shrinks.
- Reason: a keyboard user can reach the columns that do not fit (WCAG 2.1.1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3, PRD-A2.

**A11Y-02** Every column header MUST be a `th` with `scope="col"`.
- Example: three columns give three `th` elements in the header row, each with `scope="col"`. (The selection group
  states the selection column's header in its own statement.)
- Reason: the screen reader reads each cell with its column header.
- Layer: component.
- Traces: PRD-A2.

**A11Y-04** The table MUST follow the APG table pattern and not the grid pattern: no element of the component has the
role `grid`, `treegrid` or `gridcell`, and no row, header cell or cell is focusable.
- Example: 25 rows with a `cell` snippet holding a link: no element has one of those roles, and no `tr`, `th` or
  `td` has a `tabindex`. The links in the cells are the consumer's and stay in the Tab order.
- Reason: the data is read-only, so the table pattern fits; the grid pattern would take over the arrow keys a screen
  reader uses to move through a table.
- Layer: component.
- Traces: PRD-A2.

**A11Y-10** The Tab order MUST follow the reading order: the `heading` snippet's controls, then the `actions`
snippet's controls, then the region while it is a stop, then the controls in the cells row by row, each row from its first column to its last.
- Example: a table that fits its viewport, an `actions` snippet holding "Export", and a `cell` snippet holding a link
  "Open <name>" in the first of two columns and "Edit <name>" in the second, for rows Beta and Gamma: Tab from the
  start reaches "Skip past table" (A11Y-36), "Export", "Open Beta", "Edit Beta", "Open Gamma", "Edit Gamma". (Later
  groups state the order of their own controls in their own statements.) Second example: the same with a `heading`
  snippet holding a link "All orders": Tab reaches "Skip past table", "All orders", "Export", "Open Beta", "Edit Beta",
  "Open Gamma", "Edit Gamma". Where the region is a stop needs layout,
  so A11Y-12 proves its place between the actions and the cells.
- Reason: keyboard users meet the controls in the order they see them (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-05** A polite live region MUST state the row count exactly when `status` is `ready`, `busy` is false and,
after mount, 400 ms have passed since the last change of the query or the end of a load.
- Examples (the test runs every row; in every row the live region is in the document, so a later count is
  announced; a `failed` row is also the "no count" of PRD-B15):

  | `status` | `busy` | Rows | Live count |
  |---|---|---|---|
  | `ready` | false | 2 | "2 rows displayed" |
  | `ready` | false | 0 | "0 rows displayed" |
  | `ready` | true | 2 | empty |
  | `ready` | true | 0 | empty |
  | `loading` | false | 2 | empty |
  | `failed` | false | 0 | empty |

  At mount, and in the server render, the count is there at once and no timer runs, so nothing is spoken on a page
  load. After mount, each of these empties it at once and restarts a 400 ms delay, after which it shows the count of
  the rows then given: `sort`, `filters` or `search` changing in value (a new object with the same values is no
  change), `busy` turning false, `status` turning `ready`, and the count's own text changing while no delay runs (rows
  given with another count; inside a delay the end of that delay shows it; where `pageInfo` is given, A11Y-53 holds
  the count empty instead). Examples, from `status 'ready'` and two
  rows: a sort change empties the count, which is still empty at 399 ms and "2 rows displayed" at 400 ms; a sort,
  a filter and a search change 100 ms apart are spoken once, 400 ms after the search; `sort` rerendered as a new
  object with the same entries changes nothing in the region; rows replaced by three empty it and show "3 rows
  displayed" 400 ms later; after a sort, three rows given 300 ms later show 100 ms after that; a sort and `busy` true
  together, then three rows and `busy` false at 700 ms: "3 rows displayed" at 1100 ms and no other text in between;
  `busy` true again inside the delay keeps it empty and restarts the delay when it ends; an unmount inside the delay
  leaves no timer; the new count is never written to the region before its delay ends. A fault that clears (invalid
  input made valid) shows the count again at once, with no timer, even when the query or the rows changed meanwhile.
  Stated limits: a consumer that loads without setting `busy` changes the query props at the press, so the delay may
  end before the answer: the old count is spoken and the new one, if its number is the same, never is (the `busy`
  doc says to set it while an answer is on its way). Rows that arrive later without `status 'loading'` are a change
  of the count's text, spoken only when the number changes (where `pageInfo` is given, not spoken: A11Y-53).
- Reason: a count announced while the next answer is on its way, or after a failure, would be wrong. A change the
  user asked for is answered by the count again, even when the number stays the same (emptying the region, then
  filling it, makes the same text a new announcement), while a page load says nothing. 400 ms is the table's own
  `searchDelay` default, so an answer from a local source is spoken as late as one from a server at no latency, and
  quick steps (typing, a sort pressed twice) are spoken once.
- Layer: component.
- Traces: PRD-A4, PRD-B15.

**A11Y-53** Where `pageInfo` is given, the live count of A11Y-05 MUST say the pager's information line for its four
numbers (PAGE-37, PAGE-38) in place of the row count, a change of `pageInfo.offset` or `pageInfo.limit` in value
MUST be a change of the query as A11Y-05 counts one, and a change of the line's text while no delay runs MUST empty
the count until the next change of the query or end of a load, with no delay of its own.
- Examples (the test runs every row; `status 'ready'`, ten rows unless named):

  | `pageInfo` (offset, limit, total, unfilteredTotal) | Rows | Live count |
  |---|---|---|
  | 0, 10, 57, and 57 or not given | 10 | "Showing 1 to 10 of 57 rows" |
  | 0, 10, 57, 100 | 10 | "Showing 1 to 10 of 57 rows (filtered from 100 total rows)" |
  | 0, 10, 0 | 0 | "Showing 0 to 0 of 0 rows" |
  | 0, 10, 0, 25 | 0 | "Showing 0 to 0 of 0 rows (filtered from 25 total rows)" |
  | 60, 10, 57 (past the end, PAGE-25) | 0 | "Showing 0 to 0 of 57 rows" |
  | null or not given | 10 | "10 rows displayed" |
  | 10, 10, 57, with the pager's other keys (`onpage`, `onsize`, `sizes` [25], `label` "") | 10 | "Showing 11 to 20 of 57 rows", no fault |

  At mount the line is there at once, with no timer. The offset going from 60 to 70 (past the end, the same line)
  empties it until 400 ms, then "Showing 0 to 0 of 57 rows" again; the limit going from 10 to 25 with total 5
  likewise; the offset changing 300 ms into a sort's delay restarts it; while `status` is `loading` or `busy` is true
  the region is empty, and the line comes 400 ms after the answer; a new `pageInfo` object with the same values
  changes nothing; a sort that keeps the line says it again. For the rows past the end and the empty filtered one, the line
  equals the one a `Pagination` with the default words shows for the same numbers. The total going from 57 to 58 with
  no change of the query empties the count, which is still empty 2 seconds later; a sort then says "Showing 1 to 10 of
  58 rows" 400 ms after it; a filter, a search, a page change, `busy` true then false, or `status` `loading` then
  `ready` ends that hold the same way, `pageInfo` taken away gives "10 rows displayed" 400 ms later, and the hold
  runs no timer, so an unmount inside it leaves none. Twelve rows given in place of ten, then the total 58, start no timer. A fault that clears
  after such a change says the line at once, with no timer. The total going to 58 300 ms into a sort's delay is said
  at the delay's end, "Showing 1 to 10 of 58 rows" at 400 ms.
  Stated limits: a control the application keeps outside the table's query (a category select, a date range that
  narrows the rows before the source) changes the total with no change of the query, so nothing is spoken; writing it
  through the table's search or filters, or setting `busy` while its answer loads, makes it a change A11Y-05 counts.
  A consumer that answers a query change later than 400 ms without setting `busy` has the old line spoken and the new
  one held empty, as the `busy` doc warns: a sort, then the total 58 at 700 ms, says "Showing 1 to 10 of 57 rows" at
  400 ms and then nothing. `messages` that change the line's words with no change of the query hold it empty too.
- Reason: PRD-A4 asks for the answer to the user's change: on a paged table, where the rows stand, as the pager's line
  shows it (one function builds both). Sources build a new `pageInfo` on each read, so values are compared. A total
  that changes by itself (rows pushed or polled) is no answer to the user, and speaking each tick would make the count
  a feed; emptying it keeps an outdated line from being read back.
- Layer: component.
- Traces: PRD-A4, PRD-B26.

**A11Y-14** The loading message MUST be inside a polite live region that was in the document before `status` became
`loading`.
- Example: rerender from `status 'ready'` to `status 'loading'`: "Loading data…" appears inside an element with
  `role="status"` (a polite live region), and that element was in the document before the rerender. Mounted with
  `status 'loading'`: the same element holds "Loading data…".
- Reason: a live region only announces changes to content it already held, so the user hears that loading started.
- Layer: component.
- Traces: PRD-A4.

**A11Y-15** The failed message MUST be inside an element with `role="alert"` (the failed notice).
- Example: rerender from `status 'loading'` to `status 'failed'`: `getByRole('alert')` holds "The data could not be
  loaded.".
- Reason: a failure must be announced at once, not only when the user reaches the table.
- Layer: component.
- Traces: PRD-A4, PRD-B15.

**A11Y-22** While the input is valid, the failed message MUST be in the component exactly while `status` is `failed`.
- Examples (the test runs every row; columns Name and Code; mounted with `status 'failed'`, then rerendered step by
  step; after each step it reads the component's text content, which includes hidden text, and the failed notice of
  A11Y-15, found as the element with `role="alert"` that holds the failed message):

  | Steps | "The data could not be loaded." after each step |
  |---|---|
  | `failed`, `loading`, `failed` | in the failed notice; nowhere in the component; in the failed notice |
  | `failed`, `ready` with two rows, `loading`, `failed` | in the failed notice; nowhere; nowhere; in the failed notice |

  Breaks that turn it red: the message rendered whatever `status` is; the message kept and only hidden (CSS or the
  `hidden` attribute) while `status` is not `failed`.
- Reason: each new failure is announced, a failure after a retry included (PRD-A4), and assistive technology "will
  generally only announce dynamic changes in the content of a live region" (MDN, ARIA live regions, FETCHED
  2026-11-18), so the text leaves when the failure is over and returns with the next one. With invalid input the
  alert of RND-05 is the only state shown (RND-13).
- Layer: component.
- Traces: PRD-A4.

**A11Y-21** The stopped message MUST NOT be inside an element with `role="alert"`.
- Examples (the test runs every row): mounted with `status 'stopped'`; a rerender from `status 'loading'` to
  `status 'stopped'`; a rerender from `status 'failed'` to `status 'stopped'`: after each, no element with
  `role="alert"` holds "Loading stopped".
- Reason: the user chose to stop; an alert would interrupt as if something went wrong (PRD-B15, PRD-B24: "not as an
  alert").
- Layer: component.
- Traces: PRD-B24, PRD-B15.

**A11Y-23** With `status 'failed'`, "Try again" MUST sit outside the failed notice and after it in document order.
- Example: `status 'failed'` with `onretry`: "Try again" is not a descendant of the failed notice and follows it in
  document order.
- Reason: the alert holds only the failed text, so the button is not read as part of the alert; reading order puts
  the cause before the way out (PRD-B24).
- Layer: component.
- Traces: PRD-B24, PRD-A3.

**A11Y-24** The Tab order MUST reach "Try again" after the `actions` snippet's controls (as A11Y-10, for this group).
- Examples (the test runs every row; a table that fits its viewport, an `actions` snippet holding "Export", a
  `heading` snippet holding a link "All orders", `onretry` passed; Tab from the start):

  | `status` | Tab reaches |
  |---|---|
  | `stopped` | "All orders", "Export", "Try again" |
  | `failed` | "All orders", "Export", "Try again" |

  Where the region is a Tab stop (A11Y-12), it comes before "Try again", since the button follows the region in
  document order (STATE-25).
- Reason: keyboard users meet the controls in the order they see them (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-25** axe MUST find no serious or critical violation in the slow-load states (as A11Y-06, for this group).
- Examples (the test runs every row, at scroll 0; axe *incomplete* items as in A11Y-06):

  | State |
  |---|
  | `status 'loading'`, `oncancel` passed, at 6000 ms (the indicator, "Still loading" and "Cancel") |
  | `status 'ready'`, 25 rows, `busy true`, `oncancel` passed, at 6000 ms |
  | `status 'stopped'`, `onretry` passed |
  | `status 'failed'`, `onretry` passed |

- Reason: an automated check catches regressions in names, roles and contrast that the statements above do not name.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1, PRD-B22, PRD-B23, PRD-B24.

### Slow loads: announcements and focus (milestone 3)

Times as in the slow-load statements of section 2 (counted from mount, moved by fake timers). "Added" counts the
mutation records, from a `MutationObserver` on the status region with `childList`, `characterData`,
`characterDataOldValue` and `subtree`, that put the words in: an added node whose text holds them, or a text change
from a value without them to one with them. A text rewritten to the same words counts 0; a node removed and added
again with the same words counts 1, since a screen reader announces the added node again. The stopped message is
then in two places, the body cell of STATE-20 and the status region: a statement that says it is shown reads it
within the `table` element.

**A11Y-20** The still-loading text MUST be in the status region exactly while it is shown, and be added to it once each
time it appears.
- Examples (the test runs every row; the status region is read after the last step):

  | Steps | "Still loading" in the status region | Added |
  |---|---|---|
  | `status 'loading'`; at 6000 ms `busy true` too; at 8000 ms | yes | 1 |
  | `status 'ready'` with two rows, `busy true`; at 6000 ms the same rows as new objects | yes | 1 |
  | `status 'loading'`; at 7000 ms `status 'ready'` with two rows, `busy false` | no | 1 |
  | `status 'loading'`; at 7000 ms `status 'ready'`, `busy false`; at 7100 ms `status 'loading'`; at 13100 ms | yes | 2 |

- Reason: a screen-reader user must hear once what a sighted user reads, not on every rerender while the load goes on
  (PRD-A4, PRD-B22).
- Layer: component.
- Traces: PRD-A4, PRD-B22.

**A11Y-26** The stopped message MUST be in the status region exactly while `status` is `stopped`, and be added to it
once each time `status` becomes `stopped`.
- Examples (the test runs every row; the status region is read after the last step):

  | Steps | "Loading stopped" in the status region | Added |
  |---|---|---|
  | `status 'loading'`; `status 'stopped'` | yes | 1 |
  | `status 'loading'`; `status 'stopped'`; `status 'stopped'` with `onretry` passed and new `rows` | yes | 1 |
  | `status 'loading'`; `status 'stopped'`; `status 'loading'` | no | 1 |
  | `status 'loading'`; `status 'stopped'`; `status 'loading'`; `status 'stopped'` | yes | 2 |

- Reason: the user chose to stop, so the news is polite, said once, and not an alert (PRD-B24, PRD-A4).
- Layer: component.
- Traces: PRD-A4, PRD-B24.

**A11Y-27** "Cancel" MUST NOT take focus when it appears.
- Examples (the test runs every row; `status 'loading'`, `oncancel` passed, an `actions` snippet holding "Export"; at
  6000 ms "Cancel" appears): "Export" focused at 5000 ms: it is still the focused element at 6000 ms; nothing focused: `document.body`
  is still the focused element at 6000 ms.
- Reason: a control that grabs focus as it appears interrupts the user, who may be reading or working elsewhere
  (WCAG 3.2.1, PRD-B23).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B23, PRD-A3.

**A11Y-28** While the input stays valid, when "Cancel" goes while it has focus, focus MUST move to the `table` element
without scrolling.
- Examples (the test runs every row; `status 'loading'`, `oncancel` passed, the page sets `overflow-anchor: none`; at 6000 ms the test focuses "Cancel" with
  `focus({ preventScroll: true })`, scrolls the window so the whole table lies above the viewport, reads the window's
  and the region's scroll positions, then passes the props of the row; after it the `table` element is the focused
  element and both scroll positions are the ones read):

  | Consumer passes |
  |---|
  | `status 'ready'` with 25 rows |
  | `status 'ready'` with 25 rows, `stickyHeader` on (the focus scroll of STK-08 leaves the `table` element alone; the test also asserts that the table matches `:focus-visible`, a focus that scroll would judge) |
  | `status 'stopped'` |
  | `status 'failed'` |

- Reason: focus that falls to the page body sends a keyboard user back to the top of the page (WCAG 2.4.3); a scroll
  would move the content the user was reading (PRD-B23). With invalid input there is no `table` element (RND-13);
  where focus goes then is not stated here.
- Layer: real browser (Chromium, Firefox, WebKit), on the test site's Svelte; on the Svelte peer floor CON-49 of
  `spec/package.md` runs these rows in the consumer's production build. Under Svelte's `experimental.async` compile
  option, which an adopter's own compiler options may turn on, the rows run in the simulated DOM only (the gate's
  async unit run, #616).
- Traces: PRD-B23, PRD-A3.

**A11Y-29** "Try again" MUST NOT take focus when it appears or returns.
- Examples (the test runs every row; `onretry` passed, an `actions` snippet holding "Export", focused before the first
  step; after each step "Export" is the focused element): `status 'loading'`, then `status 'stopped'`; `status
  'stopped'`, then `status 'loading'`, then `status 'failed'`.
- Reason: as A11Y-27: the button is offered, never forced on the user (WCAG 3.2.1, PRD-B24).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B24, PRD-A3.

**A11Y-30** While the input stays valid, when "Try again" goes while it has focus, focus MUST move to the `table`
element without scrolling.
- Examples (the test runs every row; `onretry` passed, the page sets `overflow-anchor: none`; the test focuses "Try again" with `focus({ preventScroll:
  true })`, scrolls the window so the whole table lies above the viewport, presses Enter, reads the window's and the
  region's scroll positions, then passes the props of the row; after it the `table` element is the focused element and
  both scroll positions are the ones read):

  | State before | Consumer passes |
  |---|---|
  | `status 'stopped'` | `status 'loading'` |
  | `status 'failed'` | `status 'loading'` |
  | `status 'stopped'` | `status 'ready'` with 25 rows |

- Reason: PRD-B24 names the retry that turns `status` to `loading`; any other way the button goes would drop focus to
  the page body the same way (WCAG 2.4.3). With invalid input there is no `table` element (RND-13); where focus goes
  then is not stated here.
- Layer: real browser (Chromium, Firefox, WebKit). Under Svelte's `experimental.async` compile option the rows run in
  the simulated DOM only (the gate's async unit run, #616).
- Traces: PRD-B24, PRD-A3.

**A11Y-31** The Tab order MUST reach "Cancel" after the `actions` snippet's controls and before the region and the
controls in the cells (as A11Y-10, for this group).
- Example: a table that fits its viewport, `status 'ready'` with rows Beta and Gamma, `busy true`, `oncancel` passed,
  a `heading` snippet holding a link "All orders", an `actions` snippet holding "Export", a `cell` snippet holding a
  link "Open <name>"; at 6000 ms, Tab from the start reaches "All orders", "Export", "Cancel", "Open Beta",
  "Open Gamma".
- Reason: a keyboard user reaches the way out of a long load before the rows, not after every control in them
  (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3, PRD-B23.

**A11Y-32** The still-loading text and the stopped message MUST each be visible in exactly one place.
- Examples (the test runs every row; "visible" means an element whose own text holds the words and whose box is wider
  and higher than 1 px, not clipped to less): `status 'loading'` at 6000 ms: "Still loading" once; `status 'ready'`
  with two rows, `busy true`, at 6000 ms: "Still loading" once; `status 'stopped'`: "Loading stopped" once, in the
  `table` element.
- Reason: the status region of A11Y-20 and A11Y-26 may hold a second copy for assistive technology; a sighted user
  must not read the same words twice (PRD-B22, PRD-B24).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B22, PRD-B24.

**A11Y-16** Hovering or focusing any part of the table MUST NOT make content appear, other than the focused element's
own focus indicator.
- Example: the 30-column, 25-row table with a link in one column: hover every header cell and every body cell in turn,
  and focus the region and each link; after each step the page's visible text and the set of visible elements equal
  those before the step. Visible means rendered and not hidden by CSS (`display`, `visibility`, `opacity`, `hidden`),
  whatever the scroll position, so a region that scrolls a focused link into view changes nothing.
- Reason: content that appears on hover or focus can cover what the user reads and must be dismissable; showing none
  meets WCAG 1.4.13 by design.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A10, PRD-A1.

**A11Y-07** The region MUST show a visible focus indicator when it is focused by keyboard.
- Example: the region of the 30-column table of A11Y-12: Tab to it; its computed outline, or at least one entry of its
  computed box shadow, has a width (outline) or a spread or blur (shadow) of at least 1 CSS px with a colour whose
  alpha is above 0, and differs from its unfocused style; a transparent outline fails. Its colour and contrast
  are THEME-70's (PRD-A12).
- Reason: keyboard users must see where they are (WCAG 2.4.7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**A11Y-06** axe MUST find no serious or critical violation in any state of the table.
- Examples (the test runs every row, at scroll 0, with the light, the dark and the no-token sets, the contrast rule
  passing (the compact view: THEME-44); an axe *incomplete* item is listed for the maintainer's manual "contrast review
  of the listed nodes" and never counts as a pass):

  | State |
  |---|
  | `status 'loading'` |
  | `status 'failed'` |
  | `status 'ready'`, no rows |
  | `status 'ready'`, 25 rows with a link in one column |
  | `status 'ready'`, 25 rows, `busy true` |
  | the 30-column table of A11Y-12, region focused |
  | the alert of RND-05, with a `heading` and an `actions` snippet |

  Later groups state their own states in their own statements.
- Reason: an automated check catches regressions in names, roles and contrast that the statements above do not name;
  with each set, WCAG 1.4.3 is checked on the table's surfaces in the states that draw them and on the page's colours
  around the status line and the alerts (PRD section 4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**A11Y-17** A sort press or a pager intent MUST NOT scroll the window.
- Examples (the test runs every row, in the scenario of PRD-A3: the window starts mid-page, the site's test switch
  keeps the row count constant across the intent, the page sets `overflow-anchor: none`; the window's scroll
  position is read before the press and after the consumer's new rows are painted):

  | Intent |
  |---|
  | press "Name" |
  | Shift+press "Code" |
  | press each of "First page", "Previous page", "Next page", "Last page" and a page number |
  | choose another page size |

  Later groups state their own intents in their own statements. Breaks that turn it red: the table calls `scrollIntoView` on its first row when
  new rows arrive, the pager scrolls itself into view after a press, or the focus call of A11Y-19 lacks `preventScroll`
  (the test also presses "Name" and "Next page" half below the window's edge on the page of A11Y-19).
- Reason: users keep their place; a jump after a sort or a page change loses it.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-18** A sort button and a pager button MUST act on release: a pointer pressed on it and released off it
MUST emit nothing.
- Examples (the test runs every row, with Name sortable at order `[]` and a pager at `offset 20, limit 10,
  total 95`: pointer down on the button, move off it, pointer up elsewhere; no callback is called; then a full press
  on it emits as its statement says):

  | Button |
  |---|
  | "Name" (SORT-01) |
  | "Next page" (PAGE-01) |
  | "Page 5" (PAGE-01) |

  Break that turns it red: the button acts on pointer down.
- Reason: a user who presses the wrong button can slide off it to cancel (WCAG 2.5.2).
- Layer: component.
- Traces: PRD-A1.

**A11Y-19** After a pointer press on a sort button or a pager button, focus MUST be on that button, also in an engine
that does not focus a button on a click.
- Examples (the test runs every row on a test-site page that stops the browser's own focus-on-click with a capturing
  `mousedown` listener that prevents the default; focus starts on the body; Name sortable at order `[]`, a pager at
  `offset 20, limit 10, total 95`; after the click, and after the consumer passes the new props, the focused element
  is the button named):

  | Click on | Focused afterwards |
  |---|---|
  | "Name" | "Name" |
  | "Next page" | "Next page" |
  | "Page 5" | "Page 5" |

  Break that turns it red: the component leaves focus to the browser.
- Reason: WebKit on macOS (Safari) does not focus a clicked button, so without this focus would stay on the page body
  after an intent (PRD-A3); the test page makes every engine behave that way, so the row can fail in CI.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

## 4. Actions snippet and export (EXP)

**EXP-02** The `actions` snippet MUST render in every state.
- Examples (the test runs every row; the snippet holds an "Export" button):

  | State |
  |---|
  | `status 'loading'` |
  | `status 'failed'` |
  | `status 'ready'`, no rows |
  | `status 'ready'`, with rows |
  | the alert of RND-05 |

- Reason: export and batch menus live there, and they must stay reachable, also as the way back from a bad state.
- Layer: component.
- Traces: PRD-B17, PRD-B16.

**EXP-01** The component MUST offer no export control of its own.
- Example: in every state of EXP-02, with an `actions` snippet that holds no control, no button, link or menu item
  whose accessible name contains "export" or "download" (any case) exists.
- Reason: file formats, formula-injection guards and file names are the consumer's policy; the consumer already holds
  the rows it needs.
- Layer: component.
- Traces: PRD-B17.

**EXP-07** The library's source (`src/lib` outside its test files: the table, the local data source and the
connection helper) MUST start no request, set no cookie, use no web storage and start no download; data comes in
through the props and goes out only through the application's `send`.
- Examples (the lint finds each name of each row in each form below, in a `.ts` file or a component of `src/lib`. Its
  test plants each name of the first three rows as a global and in brackets, `fetch` in each other form, the names
  excepted next in the forms given for them, each name of the URL and element rows in each form its row names, and each
  script and markup form of the CSS row with at least one of its names. Each name of the first three rows but
  `addModule`, `import()`, `navigator.storage`, `history`, `open`, `submit()` and `requestSubmit()` is caught as a
  global, as a member of `window`, `globalThis`, `self`, `navigator` or `document`, destructured, and in brackets as a
  string or a template without substitutions, but not as a key of an object literal, a class or an interface, which is
  the library's own name. A window or a document is the name `window`, `globalThis`, `self`, `top`, `parent`, `opener`,
  `frames` or `document`, a member named `window`, `defaultView`, `document` or `ownerDocument`
  (`el.ownerDocument.defaultView`), or one of those eight names as a member of either (`window.top`,
  `el.ownerDocument.defaultView!.parent`, not a tree's own `row.parent`); the window as a whole and the inner window of
  such a member each behind up to three casts or `!`. `open` is caught as the global, called on a window or a document,
  destructured from one in a declaration and in brackets; `history` as the global, as a member of a window and
  destructured from one in a declaration; `navigator.storage` on `navigator` or a member named so, each behind up to
  three casts or `!`; `addModule` on a name or a member that ends in `Worklet`, likewise; `submit()` and
  `requestSubmit()` called and in brackets; `import()` in its one form):

  | Kind | Banned |
  |---|---|
  | a request | `fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection`, `sendBeacon`, `Worker`, `SharedWorker`, `serviceWorker`, `importScripts`, `Image`, `Audio`, `fetchLater`, `WebSocketStream`, a worklet's `addModule`, and any dynamic `import()` |
  | a cookie or web storage | `cookie`, `cookieStore`, `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `navigator.storage` |
  | a download or a navigation | `createObjectURL`, `showSaveFilePicker`, `showOpenFilePicker`, `showDirectoryPicker`, `location`, `navigation`, `history`, `open` on a window or a document (`window.open`, `(window as Window).open`, `document.open`), `submit()`, `requestSubmit()`; in markup a `button` with no `type` (the lint rule `svelte/button-has-type`) and a `button` or `input` of type `submit` or `image`, each of which submits a form the application puts around the table |
  | a URL the browser loads, follows or submits to | on an element in markup (not a component's prop) the attributes `src`, `srcset`, `href`, `xlink:href`, `action`, `formaction`, `poster`, `ping`, `download`, `data`, `background` and `manifest`, an `href` or `xlink:href` whose value starts with `#` (a place in the page) excepted; in a script `setAttribute` or `setAttributeNS` of one of them, or an assignment (not to a field of `this`) or a key in `Object.assign` of the properties `src`, `srcset`, `href`, `action`, `formAction`, `poster`, `ping` and `download` |
  | an element that loads, submits or navigates by itself | `form`, `iframe`, `frame`, `object`, `embed`, `portal`, `base` and `meta`, written out or as `svelte:element` with a fixed name |
  | a CSS resource | in the package's stylesheet `url()`, `src()`, `image-set()` and `-webkit-image-set()` in a declaration or an at-rule's prelude (the stylesheet check; an `@import` is THEME-04's); in a string or template of a script and an attribute value in markup (an inline style set from a script, an SVG paint) `url(`, `src(` or `image-set(` not followed by `#`, bare or quoted |

  A near miss of each stays clean: a local `open`, a dialog's `open` read, the library's own `open()` method, `open`
  destructured from the props, `send`, `title`, `data-*` and `datatype` attributes, reading `src`, components named
  `Form`, `Meta` and `Base`, a component's `data`, `href` and `src` props, `location`, `action`, `src` and `fetch` as
  object, class (abstract and accessor too) and interface keys and methods, `this.action` assigned, `storage` and
  `addModule` on other objects, an `href` or `url()` to `#` a place in the page, `sdturl(1)`, a `button` of type
  `button`, a local `history`, `svelte:element` with another or a variable name, a CSS name that only ends in `url`, a
  `local()` font, and an `@import url()`, which is THEME-04's alone. Every tracked source file of `src/lib` is linted
  with these bans; the library's tests, the site and the scripts are not. A name reached through a variable, built from
  strings or reached indirectly, and an API the list does not name, are left to review, and the lint reads the library's
  own source, not Svelte's runtime or the code of a dependency.
- Reason: data and its destinations are the consumer's (PRD-S3); downloads and their file formats are the consumer's
  too, so the table has no built-in export (PRD-B17). A static ban reads every path of the source, where a runtime spy
  sees only the paths a test drives, and it names what to write instead.
- Layer: static check.
- Traces: PRD-S3, PRD-B17.

### The panels snippet (milestone 4)

These statements add the snippet `panels` (PRD-B31): the application's own panels, such as an advanced search or
batch actions that a button of its `actions` snippet opens. The table adds no behaviour to it: no open state, no
toggle. Every control of the toolbar (the controls of FILT-31 and those a later group adds to the toolbar) comes
before it, and the status line of STATE-15, "Cancel" included, after it; a later group that adds a control to the
toolbar states its place before the `panels` snippet in its own statement.

**EXP-04** The `panels` snippet MUST render in every state, after the `actions` snippet and the controls of FILT-31
and before the status region, in document order.
- Examples (the test runs every row; the `actions` snippet holds "Export", the `criteria` snippet "Clear my criteria"
  and the `panels` snippet a block holding the button "Apply search"; Name has a text filter and `onreset` is given;
  each row lists the buttons before the status region in document order, then the status region):

  | State | In document order |
  |---|---|
  | `status 'ready'` with rows, Name's text "Beta" applied | "Export", the badge of Name, "Clear my criteria", "Clear column filters", "Reset table", "Apply search", the status region |
  | `status 'ready'`, no rows, `filters` `{}` | "Export", "Clear my criteria", "Reset table", "Apply search", the status region |
  | `status 'ready'` with rows, `busy true`, Name's text "Beta" applied | as the first row |
  | `status 'loading'`, Name's text "Beta" applied | as the first row |
  | `status 'failed'`, `onretry` passed, Name's text "Beta" applied | as the first row |
  | `status 'stopped'`, `onretry` passed, Name's text "Beta" applied | as the first row |
  | `filters` names a column that is not configured (the alert of RND-05) | "Export", "Clear my criteria", "Reset table", "Apply search", the status region |

- Reason: a panel opened from the toolbar shows below it and above the status line, which stays next to the rows it
  reports on (PRD-B22); it stays in every state, the alert's included, because the `actions` snippet that opens it
  does (EXP-02) and a button whose panel the table removed would do nothing, as PRD-B3's reason does, as the `criteria`
  snippet stays (FILT-31). Material React Table draws its progress bar under its toolbar's banner, and ProTable its
  loading over the table under its batch-action alert (FETCHED 2026-11-25).
- Layer: component.
- Traces: PRD-B31, PRD-B16, PRD-A3.

**EXP-06** After the table's state changes, the content of the `panels` snippet MUST be rendered by the same elements
as before.
- Example: the `panels` snippet holds a block with the button "Apply search"; Name's text "Beta" is applied and
  `onreset` is given. The table is rerendered, each time from those props, with `filters` naming a column that is not
  configured (the alert of RND-05), then `status 'loading'`, then `status 'failed'` with `onretry`, then `busy true`,
  then `status 'stopped'` with `onretry`, then `status 'ready'`; after each change the button "Apply search" is the
  same element (`===`) as at mount. Breaks that turn it red: the slot rendered in each branch of the root's `{#if}` on
  the alert; the slot inside a `{#key}` on `status`.
- Reason: a panel holds the focus and the values of the application's own inputs; a panel made anew when the table
  enters or leaves a state would drop the focus to the page and lose what was typed but not applied, just when it is
  the way back from a refused filter (RND-05). RND-15 keeps the rows' elements for the same reason.
- Layer: component.
- Traces: PRD-B31.

**EXP-05** A block that the `panels` snippet holds MUST be as wide as the region and lie between the `actions`
snippet's controls and the region, whatever the table's width.
- Examples (the test runs every row; the `actions` snippet holds "Export" and the `panels` snippet a `div` holding the
  button "Apply search"; the panel's box is that `div`'s `getBoundingClientRect()`):

  | Viewport and columns | The panel's box |
  |---|---|
  | 1280 px wide, 3 columns | its x and width equal the region's; its top is at or below the bottom of "Export" and its bottom at or above the top of the region |
  | 600 px wide, 30 columns, the region scrolled to its right end | the same, and it lies within the viewport's width |

- Reason: a panel takes the table's width on lines of its own, not a place among the toolbar's buttons, and a wide
  table scrolls inside the region without carrying the panel out of view (PRD-B31; as STATE-16 for the status line).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B31.

## 5. No global footprint (FOOT)

**FOOT-01** Mounting, rerendering and unmounting the table MUST leave the root element's attributes and inline style
unchanged.
- Example: snapshot the attributes and the inline style of `document.documentElement`; mount the table, rerender it
  through `loading`, `failed`, `ready` with rows, `ready` with `busy true` and the alert, then unmount it: after mount,
  after each rerender and after unmount, both equal the snapshot.
- Reason: the root element belongs to the app; a component that writes there fights the app's own layout and other
  components.
- Layer: component.
- Traces: PRD-B19.

**FOOT-02** While mounted and after unmount, the table MUST hold no event listener on `document` or `window` beyond
those Svelte adds for any component, and after unmount none on a media query list it watched (STK-04), and no
`ResizeObserver` it made may still observe (STK-03).
- Example: before the first mount, wrap `addEventListener` and `removeEventListener` on `document` and `window`; mount
  and unmount a control component that handles every event type the table's own elements handle to measure the listeners Svelte itself
  delegates to the document, which are excluded. Then mount the table through the states of FOOT-01: while it is
  mounted, the listeners added minus those removed, per target and event type, are none; after unmount, likewise none.
  Then, with `matchMedia` replaced by one that records the lists it returns, mount the table with `stickyHeader`, turn
  it off and on, and unmount it: some list got a `change` listener, and after unmount every list holds none. With
  `ResizeObserver` replaced likewise, by one that reports when it observes, mount the table with Name `sticky`, turn
  Name's `sticky` off and on, and unmount it: while it is sticky, Name's header cell holds its offset, an observer having
  reported; while it is not, the cell holds none; after unmount no observer observes.
- Reason: a global listener outlives the component or fights the app's own handlers.
- Layer: component.
- Traces: PRD-B19.

**FOOT-03** Mounting the table, giving it new rows, changing its state and unmounting it MUST NOT scroll the window.
- Example: a test page whose table sits in a wrapper of fixed height between two 2000 px spacers, with
  `overflow-anchor: none`; the window starts scrolled to 1200 px. Mount the table, give it a new set of 20 rows (the
  row count stays 20), rerender it through `loading`, `ready` and `busy true` to `busy false`, then unmount it: after
  each step the window's `scrollX` and `scrollY` are unchanged.
- Reason: users keep their place; a table that scrolls the page to itself on every new page takes the reader away
  from what they were reading.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B19, PRD-A3.

**FOOT-04** The component source MUST NOT add a style, link or script element or a style sheet to the page, nor
anything to the document head.
- Examples (each row, placed in a canary file, is a finding of the ban that names it; that the component source,
  holding none of them, is not a finding is checked from the pull request that adds `src/lib`):

  | Injection in a canary file |
  |---|
  | `<svelte:head><title>x</title></svelte:head>` |
  | `<link rel="stylesheet" href={x} />` |
  | `<div><script src={x}></script></div>` |
  | `<div><style></style></div>` |
  | `<svelte:element this="style"></svelte:element>` |
  | `<svelte:element this={"script"}></svelte:element>` |
  | `document.createElement("style")` |
  | `document.createElement("link")` |
  | `document.createElement("script")` |
  | `new CSSStyleSheet()` |
  | `document.adoptedStyleSheets = [sheet]` |
  | `sheet.insertRule(rule)` |

  A static check sees literal names and plain string literals only: a name built at run time, a template literal, a
  cast, an alias (`const make = document.createElement.bind(document); make("style")`), `Reflect.set`, `setAttributeNS` or a computed `svelte:element`
  `this` is not seen, and such code is left to review.
- Reason: PRD-S1 asks that the component inject no style, link or script, and PRD-T3 and PRD-T15 that the one shipped
  stylesheet is the only CSS: an injected inline style or script is refused under the strict policy, so a consumer would
  have to loosen its policy, and a sheet the component adds is not the one the application imports; the document head
  belongs to the app (PRD-B19).
- Layer: static check.
- Traces: PRD-S1, PRD-T3, PRD-T15, PRD-B19.

**FOOT-05** After unmount, the table MUST leave no timer pending.
- Examples (the test runs every row; fake timers; mounted with `status 'loading'`, `oncancel` passed; after the
  unmount the count of pending fake timers is 0): unmounted at 500 ms (before the indicator); at 1200 ms, 100 ms after
  `status 'ready'` (inside the indicator's 500 ms); at 5999 ms (the still-loading text and "Cancel" not yet shown); at
  6000 ms with "Cancel" focused (the still-loading text and "Cancel" shown).
- Reason: a timer that outlives the component runs code for a table that is gone (PRD-B19); the slow-load group is the
  first to time anything (PRD-B22).
- Layer: component.
- Traces: PRD-B19, PRD-B22.

---

## 6. Theming (THEME)

The component's look comes from prefixed custom properties the consumer may define. Without them it falls back to
the browser's system colours and stays usable.

**THEME-01** Every colour value in a declaration of the package's stylesheet MUST read a `--sdt-*` custom property whose
fallback is a CSS system colour or a `color-mix()` in a colour space of CSS Color 5 of two operands that are each a
system colour or `transparent` with at most one percentage, before or after it, or is itself a `--sdt-*` property read
with such a fallback, to any depth (the rule THEME-21 follows for sizes), except the keywords `inherit`,
`currentColor` and `transparent`, a zero-width border, and declarations inside `@media (forced-colors: active)`.
- Examples (the scan runs every row against a canary stylesheet holding it; only the last eight rows pass):

  | Declaration in a canary stylesheet | Result |
  |---|---|
  | `.sdt-x { color: #333 }` | finding |
  | `.sdt-x { border: 1px solid blue }` (a shorthand with a named colour) | finding |
  | `.sdt-x { background-image: linear-gradient(red, var(--sdt-a, Canvas)) }` (a gradient with one raw colour) | finding |
  | `.sdt-x { color: var(--sdt-text, #333) }` (fallback is not a system colour) | finding |
  | `.sdt-x { color: var(--sdt-text) }` (no fallback) | finding |
  | `.sdt-x { color: var(--sdt-a, var(--sdt-b, #333)) }` (a nested fallback that ends in a raw colour) | finding |
  | `.sdt-x { color: var(--sdt-a, var(--app-b, CanvasText)) }` (a nested property without the prefix) | finding |
  | `.sdt-x { color: var(--sdt-a, var(--app-b, var(--sdt-c, Canvas))) }` (the same, an `--sdt-*` property after it) | finding |
  | `.sdt-x { color: var(--sdt-a, var(--sdt-b)) }` (a nested property without a fallback) | finding |
  | `.sdt-x { border: var(--sdt-a, var(--sdt-b, Canvas) #333) }` (a raw colour after the nested property) | finding |
  | `.sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, var(--sdt-b, Canvas))) }` (a mix with a raw operand) | finding |
  | `.sdt-x { color: var(--app-text, CanvasText) }` (not the `--sdt-` prefix) | finding |
  | `.sdt-x { color: Canvas }` (a system colour outside `forced-colors` and outside a fallback) | finding |
  | `.sdt-x { color: var(--sdt-a, color-mix(in srgb, #333 30%, Canvas)) }` (a mix with a raw operand) | finding |
  | `.sdt-x { color: color-mix(in srgb, CanvasText 30%, Canvas) }` (a mix that is no fallback) | finding |
  | `.sdt-x { color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas, GrayText)) }` (three operands) | finding |
  | `.sdt-x { color: var(--sdt-text, CanvasText) }` | pass |
  | `.sdt-x { border-color: var(--sdt-a, color-mix(in srgb, CanvasText 30%, Canvas)) }` | pass |
  | `.sdt-x { background: var(--sdt-a, color-mix(in oklab, CanvasText 4%, transparent)) }` | pass |
  | `.sdt-x { color: var(--sdt-a, var(--sdt-b, CanvasText)) }` | pass |
  | `.sdt-x { border: 2px dashed var(--sdt-a, var(--sdt-b, var(--sdt-c, color-mix(in srgb, CanvasText 55%, Canvas)))) }` | pass |
  | `.sdt-x { color: currentColor; border: 0 solid red }` (a keyword; a zero-width border) | pass |
  | `@media (forced-colors: active) { .sdt-x { outline-color: Highlight } }` | pass |
  | `.sdt-x { background: transparent }` | pass |

  A colour value is a CSS Color 4 colour anywhere in a property's value: a named colour, a hex colour or a colour
  function (`rgb()`, `hsl()`, `oklch()`, `color-mix()` and the others of CSS Color 4 and 5), or a system colour
  anywhere but as the fallback of a `--sdt-*` property. A system colour is one of
  the system-colour keywords of CSS Color 4 (for example `Canvas`, `CanvasText`, `ButtonText`, `Highlight`). The scan
  reads the package's stylesheet (THEME-04) in the source and, once the package is built (PRD-K2), in the tarball; it
  reports how many declarations it read, and with no stylesheet or 0 declarations it reports "could not check", which
  blocks like a finding.
- Reason: prefixed names cannot collide with an application's tokens, and a raw colour would ignore the consumer's
  theme; the system-colour fallback keeps the table usable without tokens (PRD-T2). A mix of system colours gives the
  light rules and surfaces of the default look (PRD-T17) and still follows the user's colour scheme and forced colours
  (PRD-T1).
- Layer: static check.
- Traces: PRD-T1.

**THEME-02** The token table in the documentation MUST list exactly the `--sdt-*` names the package's stylesheet
reads.
- Example: a declaration reading `var(--sdt-border, CanvasText)` with no `--sdt-border` row in the table is a
  finding; a table row `--sdt-unused` that no declaration reads is a finding. The stylesheet is read as in THEME-01;
  with no token table, or 0 names read from the stylesheet, the check reports "could not check".
- Reason: the token names are public interface (PRD-K3); a list kept by hand drifts from the stylesheet unless a
  check compares them.
- Layer: static check.
- Traces: PRD-T1.

**THEME-03** With no `--sdt-*` property defined, axe MUST find no serious or critical violation in any state of the
table.
- Example: a site page with the package's stylesheet and no token definitions, in each state of A11Y-06: axe reports
  0 serious or critical violations (its colour-contrast rule included).
- Reason: the system-colour fallbacks are what make "usable without tokens" true; a consumer who themes nothing must
  get a plain table, not a broken one.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**THEME-06** With no `--sdt-*` property defined, the keyboard-focused region MUST show a visible focus indicator.
- Example: the same page, measured as A11Y-07 measures, on the region of A11Y-07: Tab to it; its
  outline, or at least one entry of its box shadow, has a width (outline) or a spread or blur (shadow) of at least
  1 CSS px with a colour whose alpha is above 0, and differs from its unfocused style.
- Reason: the focus indicator must not depend on a token the consumer may not define.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**THEME-04** The package MUST ship exactly one stylesheet, which holds no `@layer` and no `@import` rule, and no
`.svelte` file of the component may hold a `<style>` block.
- Examples (the first row is the real source; every other row is a canary planted in a copy of it, which must be
  found):

  | Source | Result |
  |---|---|
  | the real source: one `.css` file under `src/lib`, no `<style>` block | passes |
  | a second `.css` file under `src/lib` | finding: two stylesheets |
  | no `.css` file under `src/lib` | finding: no stylesheet |
  | `@layer sdt { .sdt-x { color: inherit } }` in the stylesheet | finding: a layer |
  | `@import "./more.css";` in the stylesheet | finding: an import |
  | `<style>.x { color: inherit }</style>` at the top level of a `.svelte` file under `src/lib` | finding: a style block |

  Once the package is built (PRD-K2), the same holds for the tarball: exactly one `.css` file, the target of the
  `./styles.css` export (PKG-01 of `spec/package.md`). An added `<style>` element is FOOT-04's.
- Reason: PRD-T3 asks for one static, unlayered file: an unlayered file held under Bootstrap 5.3's unlayered reboot
  where a layered copy failed (MEASURED 2026-11-18, PRD-T3), the application chooses the layer when it imports the
  file, and an `@import` would make the consumer's bundler fetch a second file (INFERRED); a `<style>` block is
  compiled by the application's Svelte settings (PRD-T15, INFERRED).
- Layer: static check.
- Traces: PRD-T3, PRD-T15.

**THEME-08** Every class the component writes MUST be `sdt` or start with `sdt-`, or come from a hook prop.
- Examples (the scan runs every row as a canary planted in a copy of the source, which must be found unless the row
  says it passes; the real source passes):

  | Canary | Result |
  |---|---|
  | `<td class="app-x">` in a `.svelte` file | finding |
  | ``<td class={`x-${kind}`}>`` in a `.svelte` file (a form not in the list) | finding |
  | `<td class={["sdt-cell", "app-x"]}>` in a `.svelte` file | finding |
  | `<td class={{ "app-x": on }}>` in a `.svelte` file (a form not in the list) | finding |
  | `export const stripe = "app-x";` in `src/lib/classes.ts` | finding |
  | `const c = rowClass({ row });` then `<tr class={c}>` (a form not in the list) | finding |
  | `<td class={["sdt-cell", end && "sdt-end", column.class]}>` | passes |
  | `<tr class={["sdt-row", rowClass?.({ row })]}>` | passes |

  The scan reads every `class` attribute of the `.svelte` files under `src/lib`. It knows these forms: a quoted literal
  (`class="sdt-x sdt-y"`); and an expression that is a string literal or an array whose elements are each a string
  literal, `condition && "literal"`, a member `class` or `headerClass` of a column value (PRD-T7, PRD-T14), a call of
  `rowClass` or `cellClass`, optional call included (PRD-T8), or a name imported from `src/lib/classes.ts`. Every
  literal must consist of class names that are `sdt` or start with `sdt-`, and so must every string in
  `src/lib/classes.ts`, the one `.ts` file that holds class strings (a `.ts` file elsewhere holds none: review, PRD-G2
  (e)). A class attribute in any other form is a finding; a form joins this list when a statement needs it. The scan
  reports how many class attributes it read; with 0 it reports "could not check". Stated limit: no step reads the
  classes of the packed tarball. `svelte-package` copies the scanned `.svelte` files and compiles `classes.ts` with the
  same strings, so the scan of the source stands for it.

  The scan reads markup only, so the source under `src/lib` (its tests aside) handles no class from a script: ESLint
  bans any use of `classList` (with a dot, in brackets or destructured), an assignment to `className` (with a dot or
  in brackets), and `setAttribute` or `setAttributeNS` with the name `class` in any case. A name in brackets or a
  call's argument counts as a string or a template without substitutions. `scripts/lint-bans.test.ts` plants each
  form in a `.ts`, a `.svelte.ts` and a `.svelte` file. A name reached through a variable, `Object.assign`, or a
  destructuring assignment to `className` is left to review.
- Reason: one prefix keeps the component's classes from colliding with an application's or a framework's (PRD-T15),
  and the application's own classes enter only where it put them.
- Layer: static check.
- Traces: PRD-T15.

**THEME-09** The public classes MUST sit exactly on these elements: `sdt` on the one element that holds everything
the table component renders (the `heading` and `actions` snippets, the region, and the alert of RND-13),
`sdt-table` on the `table`, `sdt-head-row` on the header row, `sdt-th` on every header cell, `sdt-row` on every body
data row, `sdt-cell` on every body cell, and `sdt-pager` on the pager's `nav`.
- Examples (the test counts the elements carrying each class, and checks each sits on the element named):

  | Props | `sdt` | `sdt-table` | `sdt-head-row` | `sdt-th` | `sdt-row` | `sdt-cell` |
  |---|---|---|---|---|---|---|
  | `status 'ready'`, 3 rows, 2 columns | 1 | 1 | 1 | 2 | 3 | 6 |
  | `status 'ready'`, 0 rows, 2 columns (the empty text in its body row) | 1 | 1 | 1 | 2 | 0 | 1 |
  | `status 'ready'`, 2 rows, 2 columns, a `heading` and an `actions` snippet | 1 | 1 | 1 | 2 | 2 | 4 |
  | `columns []` (the alert of RND-13), a `heading` snippet | 1 | 0 | 0 | 0 | 0 | 0 |

  In every row the element with `sdt` contains the heading, the actions, the region and the alert where they are
  rendered. A `Pagination` with `offset 0, limit 10, total 25` has exactly one element with `sdt-pager`, its `nav`. No
  other element carries one of the seven classes.
- Reason: the seven classes are public interface, and removing one or moving it to another element is a breaking
  change (PRD-K3); an application's selectors rely on where they sit.
- Layer: component.
- Traces: PRD-K3.

**THEME-48** The component MUST put `sdt-region` on the region of A11Y-09, `sdt-caption` on the `caption`,
`sdt-sr-only` on the live count of A11Y-05 and `sdt-empty` on the cell of the empty message (STATE-03).
- Example: `status 'ready'`, 2 rows, 2 columns: the one element with `sdt-region` is the element with
  `role="region"`, the one with `sdt-caption` is the `caption`, the one with `sdt-sr-only` is the element with
  `aria-live="polite"` and no role. The same props with 0 rows: the one element with `sdt-empty` is the `td` of the
  empty message, and with 2 rows no element has `sdt-empty`. No other element carries one of the four classes.
- Reason: a selector of the stylesheet has one class at most (THEME-12), so the region, the caption, the live count and
  the empty cell need a class of their own. Unlike the seven of THEME-09 they are internal: PRD-K3 names seven public
  classes and calls every other `sdt-*` class internal, so moving one of the four is no breaking change.
- Layer: component.
- Traces: PRD-K3.

**THEME-49** With `status 'stopped'`, the one body cell that holds the stopped message MUST carry `sdt-cell`, as
THEME-09 requires of every body cell; this pins the stopped state's counts.
- Example: `status 'stopped'`, 2 rows, 2 columns; the test counts the elements carrying each class:

  | Props | `sdt` | `sdt-table` | `sdt-head-row` | `sdt-th` | `sdt-row` | `sdt-cell` | `sdt-pager` |
  |---|---|---|---|---|---|---|---|
  | `status 'stopped'`, 2 rows, 2 columns | 1 | 1 | 1 | 2 | 0 | 1 | 0 |

- Reason: an application's rule for the cell class must style the stopped message's cell like any other body cell
  (PRD-K3).
- Layer: component.
- Traces: PRD-K3.

**THEME-50** Every `button` that the table or a `Pagination` renders MUST carry exactly one of the internal classes
`sdt-button` and `sdt-sort`, the sort button (SORT-10) `sdt-sort` and every other `sdt-button`; every `input` of type
`search` and the page-size `select` MUST carry `sdt-field`, and the `label` around that `select`, the pager's or
`PageSize`'s, `sdt-size`; each filter dialog (FILT-02) MUST carry `sdt-dialog`, and
each option's `label` inside it (FILT-04) `sdt-option`; the `label` around each row box and around the header box
(SEL-01, A11Y-39) MUST carry `sdt-box`; the element that holds the global search's label and field (FILT-01) MUST
carry `sdt-search`, and no other element (a text filter's field in a dialog included).
- Examples (the test runs every row and counts the elements carrying each class; it also checks that each element with
  `sdt-sort` is a sort button, that no element carries both button classes, and that the count of `button` elements
  equals the sum of the two; each element with `sdt-dialog` is a filter dialog, and each option's `label` inside one
  carries `sdt-option`):

  | Props | `sdt-button` | `sdt-sort` | `sdt-field` | `sdt-dialog` | `sdt-option` |
  |---|---|---|---|---|---|
  | `status 'ready'`, 2 rows, two sortable columns, a text filter on the first and a categorical one of 11 options on the second, both applied, with `onfilters`, `onreset`, `onsort` and `onsearch` (2 badges, "Clear column filters", "Reset table", 2 filter buttons; the search field; the two closed dialogs, which exist while closed) | 6 | 2 | 1 | 2 | 0 |
  | the row above with both filter dialogs open (the text filter's field and the find field of FILT-52; the 11 option labels) | 6 | 2 | 3 | 2 | 11 |
  | `status 'failed'`, 2 columns, `onretry` ("Try again") | 1 | 0 | 0 | 0 | 0 |
  | `status 'loading'`, 2 columns, `oncancel`, at 6000 ms ("Cancel", STATE-17) | 1 | 0 | 0 | 0 | 0 |
  | a `Pagination` with `offset 0, limit 10, total 25`, `sizes [10, 25]` (first, previous, 3 pages, next, last; the size `select`) | 7 | 0 | 1 | 0 | 0 |
  | a `PageSize` with `limit 10, sizes [10, 25]` (the size `select`) | 0 | 0 | 1 | 0 | 0 |

  In the last two rows the select's `label` is the one element with `sdt-size`; in the others no element has it.
  With `selection` and 2 rows, the three box labels are the elements with `sdt-box`; in the rows above, which have no
  `selection`, no element has it.

- Reason: a selector of the stylesheet has one class at most (THEME-12), so the controls need a class to be styled
  (THEME-51, THEME-52, SORT-25, PAGE-36, FILT-69, THEME-60, whose `sdt-size` rule places `PageSize` at the start of
  the line above the table); one class per kind keeps the stylesheet short. The classes
  are internal (PRD-K3): an application restyles the controls with a rule of a public class and an element, which beats
  a one-class rule in any load order (`docs/styling.md`).
- Layer: component.
- Traces: PRD-T11, PRD-K3.

**THEME-51** On each host page of THEME-10, the table's controls MUST have, for each property listed for them below,
the computed value that the literal table of its test states.
- Example (as THEME-10, for the controls: its host pages, its order check and its rule for the expected values; the
  table has the controls of THEME-50's first row, and on pages of their own `status 'failed'` with `onretry` and
  `status 'loading'` with `oncancel` at 6000 ms, the test's clock installed before the page loads):

  | Element | Properties |
  |---|---|
  | each badge, "Clear column filters", "Reset table", "Try again", "Cancel" and each filter button | THEME-10's properties of the region, `appearance`, `border-*-color`, `border-*-radius`, `background-color` |
  | the search field | the same |
  | every element above | `font-family`, `font-size`, `line-height` and `color` equal those of its parent element |
  | each badge and the search field, with `--sdt-control-border` and another colour as `--sdt-control-muted` set on the root element | `border-*-color` is `--sdt-control-border`'s value |

  "Cancel" is an item of the status line's flex box, and the badges, "Clear column filters", "Reset table" and "Try
  again" items of the root's (THEME-60), so their `display` computes to `block`; these, without "Cancel", also have
  THEME-60's block margin and a fill (`--sdt-button-background`) with its own text colour (`--sdt-button-text`): on a
  page whose own rule gives `body` a dark background and white text, with no `color-scheme`, each such button's text
  has a contrast of at least 4.5 against its fill. A filter button follows its
  column's label, so its `margin-inline-start` is THEME-58's gap, 0.375em of its font size, not the region's 0. A
  filter button shows its icon without a border (PRD-T17): its `border-*-color` is `transparent`, and the control
  border (the fallback, or `--sdt-control-border` where it is set) while the pointer is over it, on a device that can
  hover, while it has focus and while its dialog is open (`aria-expanded="true"`), when focus has moved into the
  dialog; the test hovers one filter button and focuses the other, opens a dialog with the pointer moved away, and on a
  device that cannot hover (`hasTouch`) points at one and finds no border. The
  pager's controls are PAGE-36's, the sort buttons SORT-25's; the filter dialog and its fields are THEME-52's. Bootstrap
  5.3 styles `[type=button]` and `[type=search]` with the same specificity as the stylesheet's one class (THEME-12), so
  in the reverse load order (the stylesheet first) their `appearance` is Bootstrap's, for these controls, the sort
  buttons and the pager's buttons alike: a stated limit, as PRD-D9 advises the order of THEME-10; the tests of THEME-51,
  SORT-25 and PAGE-36 load the stylesheet last. The Tailwind 4 host of PRD-T11 measures the table only (CON-12): a
  stated limit for the controls.
- Reason: the controls must look the same whatever the application loaded first, as THEME-10 states for the table
  (PRD-T11 (a)); an unstyled button kept the engine's 11 px `system-ui` font on the "none" host and took the page's
  font under Bootstrap 5.3 (MEASURED 2026-12-02, WebKit).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11.

**THEME-52** On each host page of THEME-10, the open filter dialog, its option labels and its fields MUST have, for
each property listed for them below, the computed value that the literal table of its test states.
- Example (as THEME-51, on its page with the controls; each of the two filter dialogs opened in turn):

  | Element | Properties |
  |---|---|
  | the open dialog | `box-sizing`, `padding-*` (0.75em), `border-*-width`, `border-*-style`, `border-*-radius`, `border-*-color` (the control border's fallback), `background-color` (`Canvas`), `color` (`CanvasText`), `box-shadow` (`0 4px 16px`, coloured `color-mix(in srgb, CanvasText 18%, transparent)`, the fallback of `--sdt-dialog-shadow`) |
  | each option label | `display` (`flex`), `align-items`, `min-height` (24px); its text starts 8px (0.5rem) after its box's inline end |
  | each option's checkbox | THEME-10's properties of the region (`margin-*` 0) and `appearance`; `font-family`, `font-size` and `line-height` equal those of its parent element (THEME-16's reset) |
  | the text filter's field | THEME-51's values for the search field |
  | the text filter's field and its label, at viewports 320 and 1280 px wide | the field's border-box width is the dialog's `clientWidth` less its inline padding (within 0.5 px), its top at or below the label's bottom; the dialog's `scrollWidth` equals its `clientWidth` |
  | the open dialog, with `--sdt-dialog-background`, `--sdt-dialog-text`, `--sdt-control-border`, another colour as `--sdt-control-muted` and `--sdt-dialog-shadow` set on the root element | `background-color`, `color`, `border-*-color` and the colour of `box-shadow` are the tokens' values |

  A system colour's expected value is the computed value of an element the test gives that colour through the CSSOM
  on the same page: the engines and platforms differ (`GrayText` MEASURED 2026-12-03 on macOS: rgb(128, 128, 128)
  Chromium, rgb(109, 109, 109) Firefox, rgba(0, 0, 0, 0.247) WebKit); the rule still fails without its declaration
  wherever the reference differs from the value the element would inherit. The browser's own popover style already
  gives the dialog `Canvas` and `CanvasText`, so only the tokens' row proves the colour declarations; the fallbacks
  restate that default. The shadow's expected value is the computed `box-shadow` of a reference element given the same
  value through the CSSOM, as a system colour's, in the page's scheme and again with `color-scheme: dark` set on the
  root element, where it differs. The field fills the dialog's width with its label above it, so the
  dialog never scrolls sideways at the default font size.
- Reason: the dialog must look the same whatever the application loaded first (PRD-T11 (a)); under Tailwind 4's base
  styles it had no border or padding (MEASURED 2026-12-03). The two colour tokens come as a pair, so a dark
  background never meets the light scheme's `CanvasText`. The padding, the shadow and the full-width field are the
  look the owner approved on the mock of PRD-T17 (#452); the shadow is mixed from the system text colour, so it follows
  the colour scheme (PRD-T1), and forced colours drop it like any shadow (A11Y-11 relies on none).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11, PRD-T17.

**THEME-10** On each host page, every element of the table MUST have, for each property of PRD-T11's named set
listed for it below, the computed value that the literal table of its test states.
- Examples (the test loads each host page in its own browser context and first asserts the order of
  `document.styleSheets`; then it runs every row on both hosts, with a table of `caption` "Orders", `regionLabel`
  "Orders table", 2 columns, none sortable, and 2 rows, `status 'ready'`, then again with 0 rows; the page holds no
  `Pagination`):

  | Host page | Its stylesheets, in this order, each a static file linked unbundled |
  |---|---|
  | none | the package's stylesheet |
  | Bootstrap 5.3 | Bootstrap 5.3's compiled CSS (unlayered), then the package's stylesheet |

  | Element | Properties |
  |---|---|
  | the region of A11Y-09 | `display`, `position`, `box-sizing`, `margin-*`, `padding-*`, `border-*-width`, `border-*-style` |
  | `table` | the region's, and `border-collapse` |
  | `caption` | the region's, `caption-side`, `text-align`, `clip`, `clip-path`, `overflow`, `white-space`, `width`, `height` |
  | the header row and each body row (the empty message's row included) | the region's |
  | each header cell, each body cell, the empty message's cell (STATE-03) | the region's, and `text-align` and `font-weight` |
  | every element above | `font-family`, `font-size` and `line-height` equal those of its parent element |

  The builder writes each expected value literally: the computed form of the stylesheet's declaration for that element
  and property (lengths in CSS px at a 16 px root), or, where the stylesheet sets nothing for it, the value computed on
  the "none" page in each engine; where the engines differ, the row gives one value per engine. The default row divider
  (no `row-border` variant, `docs/departures.md`) is in these rows: each body row but the last, an open detail row
  included (CHILD-19), has a block-end border on its cells, and the header cells, the last row's cells and the empty
  message's cell have the rule of THEME-59. The header cells are bold and the body cells not, on every host, and the
  header cells also under an element rule `th { font-weight: inherit }`, as a reset such as Eric Meyer's gives
  (THEME-11's application file holds it: an element rule loses to the stylesheet's one class in any load order). The
  caption also measures at most 1 by 1 CSS px on both hosts, as A11Y-13 measures. The test lands with the first
  stylesheet commit (PRD-T11), so that commit comes with or after the first commit after which the CI `browser` job
  (`docs/engineering/gates.md`) runs a test; until then this statement is not yet tested.
- Reason: the table must look the same whatever the application loaded first (PRD-T11 (a)); a literal table makes the
  "none" host able to fail, where a comparison with it could not. Bootstrap's reboot changed caption padding, `th`
  alignment and the dividers of a seed table (MEASURED 2026-11-18 in an earlier probe). Loaded in the reverse order (the
  stylesheet before Bootstrap 5.3.9), a stub of the stylesheet whose selectors are at most one class, on that seed table
  (a caption, a header row and 20 body rows), gave computed values with 0 differences from the advised order in 22
  properties of the table, caption, header cell, body cell and first and last body rows (MEASURED 2026-11-18, headless
  Chrome 157 only); the properties the stub set nowhere took Bootstrap's values in both orders (among them the caption's
  and rows' `box-sizing` and the inherited `caption-side`, font and colour), which is why every named property is a row.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11.

**THEME-59** With the package's stylesheet and no `--sdt-*` defined, the table MUST fill its region's width, and the
rule below the header cells and below the last body row MUST have more contrast against the surface than the divider
between two data rows.
- Examples (the test runs every row on each host page of THEME-10, at a viewport 1024 px wide, in the light and the
  dark `color-scheme`, except the row on the sticky page, run once on that page in the light scheme; a colour named as
  a mix is its computed value on a reference element of the same page, as THEME-52 computes a system colour):

  | Table | Measure | Value |
  |---|---|---|
  | THEME-10's, 2 rows | the table's border-box width | the region's `clientWidth` |
  | THEME-10's, 2 rows, with 12 columns whose labels are 30 characters long, at a viewport 320 px wide | the region's `scrollWidth` | more than its `clientWidth` (the region scrolls, section 5.1) |
  | THEME-10's, 2 rows | each header cell's and the last row's cells' `border-bottom-color` | `color-mix(in srgb, CanvasText 30%, Canvas)` |
  | THEME-10's, 0 rows | the empty message's cell's `border-bottom-color` | the same |
  | the sticky page of section 14 with selection and child rows, no `stickyHeader`, no column `sticky`, its 3 columns | each header cell's `border-bottom-color`, the box and details columns' included | the header's rule |
  | THEME-10's, 2 rows | the first row's cells' `border-bottom-color` | `color-mix(in srgb, CanvasText 15%, Canvas)` |
  | THEME-10's, 1 row | the row's cells' `border-bottom-color` | the header's rule |
  | THEME-10's, 2 rows | contrast of the header cells' measured rule against `Canvas`, and of the first row's measured divider against `Canvas` | the first is the larger; `Canvas` is white in the light scheme and has a contrast above 10 against white in the dark one |
  | THEME-10's, 2 rows, `--sdt-header-border` and `--sdt-border` set on the root element | the same three colours | the tokens' values |

  Contrast is WCAG's contrast ratio. The rules are not claimed under 1.4.11: they divide rows for the eye, and a row
  reads as a row without them (PRD section 4.3, as cell borders).
- Reason: PRD-T17: DataTables' default stylesheet sets `width: 100%` on the table, a header rule at
  `rgba(0,0,0,0.3)` and body dividers at `rgba(0,0,0,0.15)` (FETCHED 2026-12-05, DataTables 3.1.5); the mixes are the
  same weights of the system text colour on the surface, which follow the user's colour scheme (PRD-T1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T17, PRD-T1.

**THEME-60** The table's root MUST lay out its children in lines: the search field, the table's buttons before the
region and the inline-level elements of the application's snippets (`a`, `button`, `input`, `label`, `select`, `span`)
share the line above the region, at its end, in document order, with 1em between two of them and 0.375em above and below
each, of its own font, and wrap to a further line where the width runs out, except that `PageSize`'s label, first on
its line, sits at the line's start (PRD-B9); every other child takes a line of its own;
"Try again", after the region, sits at the end of its line, 0.75em below the region.
- Examples (the test runs every row on each host page of THEME-10; positions in CSS px, each within 1 px; "the
  controls" are the search field's element and the buttons "Clear filter Id: contains “r”", "Clear filter Name:
  Active", "Clear column filters" and "Reset table" of THEME-51's page, with a `heading` snippet holding an `h2`
  "Orders" and an `actions` snippet holding, in this order, a button "Export", a link "Help", a `span` "Hint", a
  `label` "Size" around a `select` and an `input` named "Note"; "the application's items" are these five):

  | Viewport width | Measure | Value |
  |---|---|---|
  | 1440 | the application's items and the controls | one line: their vertical centres equal; each starts 16 px after the previous one ends; the last one ends at the root's end |
  | 1440 | the `h2` | its own line above them, as wide as the root |
  | 1440 | the region | starts at least 6 px below the line's lowest box and is as wide as the root |
  | 320 | the application's items and the controls | more than one line, each at least 0.75em of the smallest item font below the one before (an application's control may keep the engine's own font); no box ends past the root's end, and the root's `scrollWidth` is at most its `clientWidth` |
  | 1024, `status 'failed'` with `onretry` | "Try again" | ends at the root's end, at least 12 px below the region |
  | 1440, the controls and, in place of the snippets above, an `actions` snippet holding only a `PageSize` (`sizes [10, 25, 50]`) | its label and the controls | one line: their vertical centres equal; the label starts at the root's start, and the first control more than 16 px after it ends; each control after the first starts 16 px after the previous one ends; the last one ends at the root's end |
  | 320, the same | the same | more than one line; the label starts at the root's start; no box ends past the root's end, and the root's `scrollWidth` is at most its `clientWidth` |

- Reason: PRD-T17's line above the table, after DataTables' layout rows (FETCHED 2026-12-05, DataTables 3.1.5: flex
  rows, `justify-content: space-between`, 1em between controls, `margin: 0.75em 0`). The controls render without a
  wrapper (Toolbar), so the root lays them out. A selector cannot ask whether an element is inline-level, so the
  inline-level elements are named; an application that wants its own line wraps its snippet in a `div`. The search
  field's element carries the internal class `sdt-search` because a shipped selector may not use `:has()` (THEME-57).
  `PageSize` stands where DataTables' zero-configuration example shows its length menu, at the start of that line
  (PRD-B9); its auto end margin takes the line's free space, so the items after it keep their place at the end.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T17, PRD-T11.

**THEME-11** On each host, an application rule of a class and an element on a body cell MUST override the
stylesheet's padding and the cell's surface, the hover surface included.
- Example: each host page of THEME-10 with, after the package's stylesheet, one application file holding
  `.app td { padding: 4px }`, and the table of THEME-10 inside an element with class `app`: every body cell's
  `padding-top`, `padding-right`, `padding-bottom` and `padding-left` compute to `4px`. A second table outside
  `.app`, `regionLabel` "Other table", on the same page keeps the stylesheet's padding. The same file's
  `.app td { background-color }` gives every body cell of the first table its colour, over the stripe (r1) and the
  surface (r2), while the second table's cells keep the stripe and the surface (THEME-62). A rule of one class that
  `rowClass` gives r1 and `cellClass` gives r2's Name cell wins over the stripe and the surface even in a file loaded
  before the package's stylesheet: those cells show its colour, and r2's other cell the surface; with the pointer over
  r1 its cells keep that colour, and with it over r2's Name cell that cell keeps it while r2's other cell shows the
  hover surface (THEME-63). These are their own pages: THEME-10's pages hold no application file. Not yet tested until
  then, as THEME-10.
- Reason: an application restyles the table with an ordinary rule, without `!important` (PRD-T11 (b), PRD-D9); the
  stylesheet's one-class selectors (THEME-12) make that hold in this load order.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11, PRD-D9.

**THEME-12** A selector of the package's stylesheet MUST NOT have a specificity above one class (0,1,0), counted
without its pseudo-elements, and a declaration MUST NOT carry `!important`.
- Examples (the check runs every row against a canary stylesheet holding it):

  | Rule in a canary stylesheet | Result |
  |---|---|
  | `.sdt-a .sdt-b { color: inherit }` (0,2,0) | finding |
  | `.sdt-row:not(:last-child) { color: inherit }` (0,2,0) | finding |
  | `#x { color: inherit }` (1,0,0) | finding |
  | `:is(.sdt-a, .sdt-b .sdt-c) { color: inherit }` (0,2,0, the most specific argument) | finding |
  | `.sdt-a:has(.sdt-b) { color: inherit }` (0,2,0) | finding |
  | `.sdt-a { & .sdt-b { color: inherit } }` (nested: 0,2,0) | finding |
  | `.sdt-x { color: inherit !important }` | finding |
  | `.sdt-x { color: inherit }` (0,1,0) | passes |
  | `.sdt-x::after { content: "" }` (0,1,0 without the pseudo-element) | passes |
  | `.sdt-row:where(:not(:last-child)) { color: inherit }` (0,1,0) | passes |

  Specificity follows Selectors Level 4 (`:is()`, `:not()` and `:has()` take their most specific argument, `:where()`
  counts 0), a nested rule counts with its parents, and the pseudo-elements are left out. The check reads the
  stylesheet of THEME-04, reports how many selectors it read, and with 0 reports "could not check".
- Reason: an application's unlayered rule of a class and an element (0,1,1) then wins in any load order, and an
  `!important` in the shipped sheet would beat every override (PRD-T16, PRD-D9).
- Layer: static check.
- Traces: PRD-T16.

**THEME-57** The package's stylesheet MUST NOT hold a nested rule (a rule or an at-rule inside a rule), and outside an
`@supports` block MUST NOT use a feature that is not Baseline 2022, as ESLint's `@eslint/css` rule `use-baseline`
with `available: 2022` reads it, except the features of the check's allow-list, each inside the PRD-E1 floor by its
versions recorded in docs/decisions/001-quality-tooling.md (today `clip`). Inside an `@supports` block whose condition
contains the word `not` anywhere (the operator, or `selector(:not(...))`), and inside any block it encloses, the
`@supports` exemption does not apply; the allow-list still does.
- Examples (the check runs every row against a canary stylesheet holding it; a finding row must give the finding
  named, so a parse error does not stand for it):

  | Rule in a canary stylesheet | Result |
  |---|---|
  | `.sdt-x { field-sizing: content }` | finding: Property 'field-sizing' |
  | `.sdt-x { display: ruby }` | finding: Value 'ruby' of property 'display' |
  | `.sdt-x { inline-size: round(10.5px, 1px) }` | finding: Function 'round' |
  | `@starting-style { .sdt-x { opacity: 0 } }` | finding: At-rule '@starting-style' |
  | `.sdt-x:user-invalid { color: inherit }` | finding: Selector 'user-invalid' |
  | `@media (scripting: enabled) { .sdt-x { color: inherit } }` | finding: Media condition 'scripting' |
  | `.sdt-x { inline-size: 1rcap }` | finding: Unit 'rcap' |
  | `.sdt-a { & .sdt-b { color: inherit } }` | finding: a nested rule |
  | `.sdt-a { .sdt-b { color: inherit } }` | finding: a nested rule |
  | `.sdt-a { @media (min-width: 1px) { color: inherit } }` | finding: a nested rule |
  | `@supports (anchor-name: --a) { .sdt-a { & .sdt-b { color: inherit } } }` | finding: a nested rule |
  | `/* eslint-disable */ .sdt-x { field-sizing: content }` | finding: Property 'field-sizing' |
  | `@supports not (position-area: block-end) { .sdt-x { field-sizing: content } }` | finding: Property 'field-sizing' |
  | `@supports not (position-area: block-end) { @supports (anchor-name: --a) { .sdt-x { field-sizing: content } } }` | finding: Property 'field-sizing' |
  | `@supports (anchor-name: --a) { @supports not (position-area: block-end) { .sdt-x { field-sizing: content } } }` | finding: Property 'field-sizing' |
  | `@supports (anchor-name: --a) { .sdt-x { color: inherit } } .sdt-y { field-sizing: content }` | finding: Property 'field-sizing' |
  | `.sdt-y { field-sizing: content } @supports (anchor-name: --a) { .sdt-x { color: inherit } }` | finding: Property 'field-sizing' |
  | `.sdt-x { inline-size: round(` | finding: the parse error |
  | `@supports (anchor-name: --a) { .sdt-x { field-sizing: content } }` | passes |
  | `@supports (position-area: block-end) { .sdt-x { position-try-fallbacks: flip-block } }` | passes |
  | `.sdt-x { clip: rect(0, 0, 0, 0) }` | passes (allow-list) |
  | `.sdt-x { inset-inline: 0; max-block-size: 100dvh }` | passes |

  The check reads the stylesheet of THEME-04 and reports every message of the rule; one without a rule (a parse error,
  an inline configuration comment, which the check does not obey) is a finding too. Limits: only a declaration's
  top-level value is read, so a function, unit or word inside `calc()`, `min()` or a `var()` fallback, and the
  descriptors inside an at-rule (such as those of `@font-face`) pass unread, though the at-rule's own name is read
  (`@property` is a finding); a selector is looked up by its name only, so the syntax of its argument passes unread
  (`:nth-child(odd of S)` passes, `:has()` is a finding); a feature web-features does not map passes unseen; a parse
  error is a finding even inside `@supports`; any condition without the word `not` exempts its block, whose rules
  answer to the real-browser statement their markers name (THEME-13). The year is stricter than the floor: Baseline 2022 is what Chrome 108, Edge 108,
  Firefox 108 and Safari 16.2 shipped (the last releases of 2022), all below the floor, so a feature inside the floor
  that became Baseline later (such as `:has()`) is a finding until the allow-list names it.
- Reason: PRD-E1's stylesheet half, checked statically; a browser below the floor is not run. The exception is for
  features above the floor whose block a browser below it skips, which a `not` condition reverses; nesting is never
  exempt, and also counts against THEME-12's specificity.
- Layer: static check.
- Traces: PRD-E1.

**THEME-07** The component source MUST NOT give an element a `style` attribute, in markup or through
`setAttribute`, nor a `style:` directive.
- Examples (each row, placed in a canary file, is a finding of the ban that names it; that the component source,
  holding none of them, is not a finding is checked from the pull request that adds `src/lib`):

  | Inline style in a canary file |
  |---|
  | `<p style="color: red"></p>` |
  | `<p style={x}></p>` |
  | `<svelte:element this="p" style="color: red"></svelte:element>` |
  | `<p {style}></p>` |
  | `<p style:color="red"></p>` |
  | `el.setAttribute("style", x)` |

  Setting one property of an element's `style` object (`el.style.width = w`, `el.style.setProperty("width", w)`)
  stays allowed: the policy does not refuse it.
  A static check sees literal names and plain string literals only: a name built at run time, a template literal, a
  cast, an alias (`const set = el.setAttribute.bind(el); set("style", x)`), `Reflect.set`, `setAttributeNS` or a computed `svelte:element`
  `this` is not seen, and such code is left to review.
- Reason: server rendering writes each markup form as a `style="..."` attribute (MEASURED 2026-11-18, Svelte 5.57.3), which the
  strict policy refuses (PRD-S1), and `setAttribute("style", ...)` is refused in the browser; a `style:` directive is
  also a form the mutation tool does not mutate (PRD-G2).
- Layer: static check.
- Traces: PRD-S1, PRD-G2.

**THEME-13** Each rule of the package's stylesheet MUST be directly preceded by a marker comment naming a
real-browser statement.
- Examples (the check runs every row against a canary stylesheet holding it; the marker is `/* @spec("<id>") */`, the
  id form of the test markers):

  | Canary stylesheet | Result |
  |---|---|
  | `/* @spec("THEME-10") */ .sdt-x { color: inherit }` | passes |
  | `.sdt-x { color: inherit }` | finding: no marker |
  | `/* @spec("THEME-99") */ .sdt-x { color: inherit }` | finding: no spec holds the id |
  | `/* @spec("THEME-12") */ .sdt-x { color: inherit }` | finding: THEME-12 is not a real-browser statement |
  | `@media (min-width: 40rem) { /* @spec("THEME-10") */ .sdt-x { color: inherit } }` | passes |
  | `/* @spec("THEME-10") */ @media (min-width: 40rem) { .sdt-x { color: inherit } }` | finding: the rule inside has no marker |
  | `/* @spec("THEME-10") */ @keyframes sdt-spin { from { opacity: 0 } to { opacity: 1 } }` | passes: one rule |
  | `/* @spec("THEME-10") */ .sdt-x { color: inherit } .sdt-y { color: inherit }` | finding: `.sdt-y` has no marker |
  | `/* @spec("THEME-10") */ /* note */ .sdt-x { color: inherit }` | finding: no marker directly before the rule |
  | `@font-face { font-family: sdt-x; src: local(sdt-x) }` | finding: no marker |
  | `@charset "utf-8";` and nothing else | could not check: content and 0 rules |

  A rule is a style rule (also inside `@media`, `@supports` or `@container`), a `@keyframes` block (its keyframe
  selectors are not rules), a `@font-face` or a `@property` rule. The check reads the stylesheet of THEME-04 and
  reports how many rules it read; while that stylesheet does not exist it reports "not applicable: no stylesheet".
  It lands in the walking-skeleton milestone, once the stylesheet and the gate's trace check exist, and is not yet
  tested until then.
- Reason: the gate's other checks cannot see the stylesheet (PRD-G4); a rule that names the statement whose test
  proves it is what THEME-14 deletes and checks, and only a real-browser test can turn red when a rule goes.
- Layer: static check.
- Traces: PRD-G4.

**THEME-14** At each step boundary, deleting a rule of the package's stylesheet that the step changed MUST turn the
tests of the statement its marker names red by a failed assertion.
- Examples (the wrapper runs every row on a canary step that changes one rule marked `@spec("THEME-10")`; the
  wrapper's own tests plant the outcome of THEME-10's tests in each engine):

  | Tests of THEME-10 with the rule deleted | Run | Result |
  |---|---|---|
  | red by a failed assertion in Chromium, Firefox and WebKit | CI | passes |
  | red by a failed assertion in Firefox, green in Chromium and WebKit | CI | passes |
  | green in all three engines | CI | finding: the rule is not proven by THEME-10's tests |
  | red in Chromium and Firefox, not run in WebKit | CI | could not check |
  | red in Chromium, a time-out in WebKit | CI | could not check |
  | a crash, a time-out or no test run | local | could not check |
  | green in Chromium | local (Chromium only) | not applicable: "CI decides: not red in Chromium", naming the rule and THEME-10 |
  | red by a failed assertion in Chromium | local | passes |

  In CI any engine that crashed, timed out or ran no test makes the result "could not check", whatever the others
  show. A rule is changed when its at-rule context, its prelude (the selector, or the at-rule's name and
  parameters), its body and its marker, white space normalised, have no equal at the base. A stylesheet with content
  in which 0 rules are read, at the base or at the head, is "could not check". Otherwise a step with no changed rule
  is "not applicable", naming why:

  | Stylesheet diff of the canary step | Result |
  |---|---|
  | only white space and a comment that is not a marker change | not applicable: "format only" |
  | one marked rule deleted, nothing else | not applicable: "rules deleted or moved only", naming the rule |
  | the head stylesheet holds `@charset "utf-8";` and nothing else, the base one marked rule | could not check |

  It lands in the walking-skeleton milestone, once the gate's step-boundary harness and the three engines of the
  real-browser tests exist, and is not yet tested until then. Limits: a rule its tests do not prove shows red only in
  CI; a step that only moves rules is not probed.
- Reason: a rule no test needs is dead or unproven (PRD-G4); no established practice for deleting CSS rules was found
  (searched 2026-11-18), so this is the stylesheet's analogue of mutation at step boundaries.
- Layer: gate wrapper at step boundaries.
- Traces: PRD-G4.

**THEME-15** With no `--sdt-*` property defined, axe MUST find no serious or critical violation in the slow-load states
(as THEME-03, for this group).
- Example: a site page with the package's stylesheet and no token definitions, in each state of A11Y-25: axe reports
  0 serious or critical violations (its colour-contrast rule included).
- Reason: the system-colour fallbacks must hold for the indicator, its text and the two buttons as for the rest.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

## 7. Server-driven sort (SORT)

**SORT-10** A sortable column MUST show exactly one sort button, in its header cell.
- Example: of the columns Name (`sortable: ['asc', 'desc']`) and Note (not sortable), the Name header cell holds one
  button "Name" and the Note header cell holds none. (RND-07 is the negative half.)
- Reason: the header is where a user looks to change the order of a column.
- Layer: component.
- Traces: PRD-B3, PRD-B4.

**SORT-01** A press on a sort button without Shift MUST emit `onsort` once with the next whole order from this table.
- Examples (the test runs every row):

  | Order before | Press | `onsort` receives |
  |---|---|---|
  | `[]` | Name | `[name asc]` |
  | `null` (counts as `[]`, SORT-15) | Name | `[name asc]` |
  | `[name asc]` | Name | `[name desc]` |
  | `[name desc]` | Name | `[]` |
  | `[code asc]` | Name | `[name asc]` |
  | `[code asc, name desc]` | Name | `[name asc]` |
  | `[name asc, code desc]` | Name | `[name desc]` |
  | `[]` | Date (lists `['desc', 'asc']`) | `[date desc]` |
  | `[date desc]` | Date (lists `['desc', 'asc']`) | `[date asc]` |
  | `[date asc]` | Date (lists `['desc', 'asc']`) | `[]` |

  The rule: if the column leads the order, it moves on to the next direction in the order its `sortable` lists them
  and the other columns are dropped; after its last listed direction it leaves the order. Otherwise it becomes the only
  sorted column, in the first direction its `sortable` lists. SORT-04 holds the single-direction rows.
- Reason: emitting the whole order means the consumer sends it as is and never merges partial changes.
- Layer: component.
- Traces: PRD-B4, PRD-B2.

**SORT-02** A press on a sort button with Shift MUST emit `onsort` once with an order in which only that column has
moved on one step and every other column keeps its relative order and direction.
- Examples (the test runs every row by Shift+click, Shift+Enter and Shift+Space, and counts one call each):

  | Order before | Shift+press | `onsort` receives |
  |---|---|---|
  | `[code asc]` | Name | `[code asc, name asc]` |
  | `[code asc, name asc]` | Name | `[code asc, name desc]` |
  | `[code asc, name desc]` | Name | `[code asc]` |
  | `[name asc, code asc]` | Name | `[name desc, code asc]` |
  | `[name desc, code asc]` | Name | `[code asc]` |
  | `[]` | Name | `[name asc]` |
  | `[code asc]` | Date (lists `['desc', 'asc']`) | `[code asc, date desc]` |

  A column not yet in the order joins at the end, in the first direction its `sortable` lists; it moves on in that
  order, and after its last listed direction it leaves the order.
  Also: after a Shift+Enter whose click was taken, a scripted click (`click()`, no key) emits as without Shift.
  Also: Shift held at the Enter or Space keydown decides, also when Shift is released before the key comes up.
- Reason: a user adds or removes a tie-breaker without losing the primary order.
- Layer: component; the Enter and Space rows in a real browser (Chromium, Firefox, WebKit), since an engine makes that key's click itself.
- Traces: PRD-B4.

**SORT-03** One press on a sort button without Shift MUST emit exactly one `onsort`.
- Examples (the test runs every row, on Name with order `[]`; the Shift inputs are counted in SORT-02):

  | Input | `onsort` calls |
  |---|---|
  | click | 1 |
  | Enter on the focused button | 1 |
  | Space on the focused button | 1 |

- Reason: two emits are two server requests whose answers can arrive in either order.
- Layer: component; the Enter and Space rows in a real browser (Chromium, Firefox, WebKit), since an engine makes that key's click itself.
- Traces: PRD-B2, PRD-B4.

**SORT-04** A press on a column that allows only one direction MUST NOT emit the direction it does not allow.
- Examples (the test runs every row):

  | Date allows | Order before | Press | `onsort` receives |
  |---|---|---|---|
  | `['desc']` | `[]` | Date | `[date desc]` |
  | `['desc']` | `[date desc]` | Date | `[]` |
  | `['desc']` | `[code asc]` | Shift+Date | `[code asc, date desc]` |
  | `['asc']` | `[date asc]` | Date | `[]` |
  | `['asc']` | `[code asc, date asc]` | Shift+Date | `[code asc]` |

  Break that turns it red: a press steps through both directions whatever the column lists.
- Reason: the other direction is one the server would refuse.
- Layer: component.
- Traces: PRD-B4.

**SORT-12** A sort press MUST NOT change what the table shows until the consumer passes a new `sort`.
- Examples (the test runs every row; `onsort` records its call and passes nothing back; Name and Code sortable):

  | Order | Press | Still shown after the press |
  |---|---|---|
  | `[]` | Name | no `aria-sort` on any header; Name's description "H" (SORT-06); Name's mark (SORT-13) as before the press |
  | `[name asc]` | Shift+Code | `aria-sort="ascending"` on Name only; Code's description "H"; no rank marks |

  Break that turns it red: the table keeps its own copy of the order and updates it on a press.
- Reason: the table shows only what its props say (PRD-B2); if the server refuses or fails, an order the user did
  not get must not be announced.
- Layer: component.
- Traces: PRD-B2, PRD-B4.

**SORT-11** After a sort button is pressed with Enter, focus MUST stay on that button while the consumer loads and
after it passes the new order and rows, or a failure.
- Examples (the test runs every row; focus "Name" with order `[]`, press Enter, then the consumer passes the
  props of each step in turn; after every step the focused element is "Name"):

  | Steps the consumer takes |
  |---|
  | `busy true`; then `sort [name asc]` with 25 new rows and `busy false` |
  | `status 'loading'`; then `sort [name asc]`, 25 new rows and `status 'ready'` |
  | `status 'loading'`; then `status 'failed'` |
  | `sort [name asc]`, then 25 new rows |

  While loading or failed the table with its header and sort buttons stays (the `table` element is present in both
  states, STATE-04); STATE-06 and STATE-07 hide the rows, not the header.

- Reason: a keyboard user who sorts twice in a row must not have to find the button again, and focus must never fall
  to the page body (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-03** Only the header of the column leading the order MUST carry `aria-sort`.
- Examples (the test runs every row; Code and Name are both sortable):

  | Order | Code header | Name header |
  |---|---|---|
  | `[code asc, name desc]` | `aria-sort="ascending"` | no `aria-sort` |
  | `[name desc]` | no `aria-sort` | `aria-sort="descending"` |
  | `[]` | no `aria-sort` | no `aria-sort` |

  The column group states the case where the lead column is hidden in its own statement.
- Reason: the APG sortable table puts `aria-sort` on one header at a time; several would announce conflicting orders.
  `aria-sort` on the lead header is also a documented state selector (PRD-K3): an application's style rules select
  the sorted column's header by it.
- Layer: component.
- Traces: PRD-A2, PRD-K3.

**SORT-09** A sort button's accessible name MUST be its visible label alone, in every sort state, and the button MUST
carry no `aria-label` attribute.
- Examples (the test runs every row; the Name button):

  | Order | Accessible name | `aria-label` attribute |
  |---|---|---|
  | `[]` | "Name" | none |
  | `[name asc]` | "Name" | none |
  | `[code asc, name desc]` | "Name" (not "Name 2") | none |

  The header cell keeps its `aria-sort` (A11Y-03).
- Reason: a header cell's accessible name is computed from its content, so a button named "Sort by Name" made "Sort
  by Name" the column name that screen readers repeat for every body cell; the visible label as the name also meets
  WCAG 2.5.3, and the description (SORT-06) and `aria-sort` carry the state. SORT-28 tells that the headers are
  buttons.
- Layer: component.
- Traces: PRD-B5, PRD-A1.

**SORT-28** While the table shows at least one sort button, its caption MUST hold one visually hidden sentence, the
message `sortableHint`, in its own element after the caption text; with no sort button shown it MUST NOT.
- Examples (the test runs every row; the caption text is "Orders", `sortableHint` has its English default "Column
  names that are buttons sort the table."):

  | Columns | The caption's text content | The table's accessible name |
  |---|---|---|
  | Name sortable, Note not | "Orders Column names that are buttons sort the table." | the same |
  | Name and Note, neither sortable | "Orders" | "Orders" |

  The sentence sits in a `span` with no class, after a space; the caption is itself visually hidden (A11Y-13).
  `messages={{ sortableHint: 'Spaltenköpfe mit Schaltflächen sind sortierbar.' }}` shows that text instead.
- Reason: the WAI-ARIA Authoring Practices sortable table says to tell users, in the table's description or caption,
  that the headers are buttons; without it a screen-reader user has no word that a header can be pressed.
- Layer: component.
- Traces: PRD-B5, PRD-A2.

**SORT-13** The header cell of each sortable column MUST hold one mark inside its sort button, after the label, hidden
from assistive technology, which states the column's direction: `data-sdt-direction` is `asc` or `desc` while the column is
in the order and absent while it is not, and `data-sdt-ranked` is present exactly while the mark shows a rank (SORT-05).
- Examples (the test runs every row on one mount whose `sort` prop changes; Name and Code sortable, Date not; "the
  mark" is the sort button's one element child, after its label's text (THEME-30), and the header cell holds no other
  `aria-hidden="true"` element):

  | Order | Name's mark |
  |---|---|
  | `[]` | `aria-hidden="true"`, no `data-sdt-direction`, no `data-sdt-ranked`, no text |
  | `[name asc]` | `data-sdt-direction="asc"`, no `data-sdt-ranked`, no text |
  | `[name desc]` | `data-sdt-direction="desc"`, no `data-sdt-ranked`, no text |
  | `[code asc, name desc]` | `data-sdt-direction="desc"`, `data-sdt-ranked`, the text "2" |
  | `[code asc, name asc]` | `data-sdt-direction="asc"`, `data-sdt-ranked`, the text "2" |

  Date's header cell holds no mark in any row. The stylesheet draws the mark from these attributes (SORT-29); the
  mark holds no glyph of its own, so without the stylesheet it shows only the rank, as the grip (COL-13) shows nothing.
- Reason: sighted users read the direction at a glance; assistive technology gets it from `aria-sort` and the
  description (SORT-06), so the mark is hidden. The state sits in the markup, so a test without a rendering engine
  reads it and the stylesheet draws it with one class (PRD-T16). An unsorted column shows a mark as well (PRD-T17).
- Layer: component.
- Traces: PRD-B5, PRD-A1, PRD-T17.

**SORT-29** With the stylesheet and no `--sdt-*` defined, each sort mark MUST show DataTables' two stacked triangles,
each a border box of 8 by 5 CSS px clipped to a triangle: both muted while its column is not in the order; in an order
of one column, its direction's triangle full and the other muted; in an order of more than one column, only its
direction's triangle, full, with the rank below the upward triangle or above the downward one. A muted triangle MUST
have a contrast of at least 3 against the header.
- Examples (site/sort-plain.html; the test runs every row in Chromium, Firefox and WebKit; the up triangle is the mark's
  `::before`, the down one its `::after`; "shown" means its computed `display` is not `none`, its `visibility` is
  `visible`, and its border on the side away from its point (`border-block-end` up, `border-block-start` down) is
  `solid` and wider than 0; "full" means
  its `color` equals its header cell's; "muted" means its `color` is
  the controls' muted colour: `--sdt-control-muted` where it is set, else `--sdt-control-border` where it is set,
  else `color-mix(in srgb, CanvasText 55%, Canvas)` computed on a reference element as THEME-52 computes a system
  colour; the pointer is outside the table):

  | Order | Name's mark |
  |---|---|
  | `[]` | up and down shown, both muted |
  | `[name asc]` | up shown and full, down shown and muted; no text |
  | `[name desc]` | down shown and full, up shown and muted; no text |
  | `[code asc, name asc]` | up shown and full, down `display: none`; the rank's text box starts at least the up triangle's height (its `border-block-end-width`) below the mark's top |
  | `[code asc, name desc]` | down shown and full, up `display: none`; the rank's text box ends at least the down triangle's height above the mark's bottom |
  | `[]`, in the light and the dark `color-scheme` | the up triangle's contrast against the header's background (the first opaque `background-color` from the header cell up, `Canvas` where none is) is at least 3 |
  | `[]`, `--sdt-control-border` set on the root element | each triangle's `color` is the token's value |
  | `[]`, `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element | each triangle's `color` is `--sdt-control-muted`'s value |
  | `[name asc]`, `[code asc, name asc]` | the mark and both triangles show no background image and the triangles' `content` is the empty string, so forced colours, which drop a background image, keep the mark; each shown triangle is a triangle |
  | `[name asc]` and `[name desc]`; `[code asc, name asc]` and `[code asc, name desc]`, under the bundled Chromium's forced-colours emulation (`forcedColors: 'active'`) | Name's mark is drawn, and the two orders of each pair differ, as A11Y-11 defines both; in each order each shown triangle is a triangle |

  "A triangle" means that in a screenshot the pixels at the two corners of its box away from its base (the up one's
  top, the down one's bottom) are alike and differ from the pixel at the middle of its base; the box is centred in the
  mark's width, the up one at the mark's top and the down one at its bottom. Forced colours paint a muted and a full
  triangle alike, so there the muted one is hidden (`visibility: hidden`) and the direction's triangle shows alone;
  they also paint a transparent border opaque, so the usual border triangle, whose side borders are transparent, shows
  as a block there (MEASURED 2026-12-05, Chromium's emulation), and a clip path makes the triangle instead. The rank
  is an element of its own, at 0.75 of the label's size, so the mark keeps the cell's font size and THEME-58's gap.
- Reason: the owner approved DataTables' triangles as the sort mark on the mock of PRD-T17 (#452), the rank above or
  below the direction in his words. DataTables mutes the other triangle to an opacity of 0.125 (FETCHED 2026-12-05,
  DataTables 3.1.5); ours takes the controls' border colour, which keeps 3:1 (WCAG 1.4.11, section 4.3), as the grip's
  mark does (COL-13). A border survives forced colours, where a glyph in CSS `content` or a background image would not
  (PRD-A8).
- Layer: real browser (Chromium, Firefox, WebKit). The rendered forced-colours check runs in the bundled Chromium only
  (A11Y-11's stated limits).
- Traces: PRD-T17, PRD-B5, PRD-A1, PRD-A8.

**SORT-05** While two or more columns are sorted, each sorted header MUST show its rank (1 for the lead) as a
visual mark that is hidden from assistive technology.
- Examples (the test runs every row):

  | Order | Mark on Code | Mark on Name | Mark on Date |
  |---|---|---|---|
  | `[code asc, name desc]` | "1" | "2" | none |
  | `[name desc]` | none | none | none |
  | `[date asc, code asc, name asc]` | "2" | "3" | "1" |

  Each rank is the text of its column's mark (SORT-13), which is hidden.
- Reason: the rank is needed to read a multi-column order at a glance, and the description (SORT-06) already says it
  in words.
- Layer: component.
- Traces: PRD-B5.

**SORT-06** Each sort button MUST be described by its direction, its rank while two or more columns are sorted, and
how to add a column.
- Examples (the test runs every row; H is "Shift+click, Shift+Enter or Shift+Space adds this column to the sort."):

  | Order | Button | Accessible description |
  |---|---|---|
  | `[name asc]` | "Name" | "sorted ascending. H" |
  | `[name desc, code asc]` | "Name" | "sorted descending, priority 1. H" |
  | `[code asc, date asc, name desc]` | "Name" | "sorted descending, priority 3. H" |
  | `[code asc]` | "Name" | "H" |

  The whole description is one message, `sortDescription({ direction, rank })`, so a translation can order and
  punctuate it freely (SORT-17). `direction` is `'asc'`, `'desc'` or `null` (unsorted); `rank` is the column's place
  in the order while two or more columns are sorted, else `null`. The four rows above call it with
  `{ direction: 'asc', rank: null }`, `{ direction: 'desc', rank: 1 }`, `{ direction: 'desc', rank: 3 }` and
  `{ direction: null, rank: null }`.

  When the order changes Name's description, the button's `aria-describedby` names a new id, the old id is gone, and
  the element of the new id holds the new text (the test runs `[]` to `[name asc]`, `[name asc]` to `[name desc]`,
  `[name asc, code asc]` to `[code asc, name asc]` and `[name asc, code asc]` to `[name asc]`). Not covered: new
  words through `messages` while the order stays the same keep the id (a stated limit).
- Reason: `aria-sort` is on one header only (A11Y-03), so the other sorted columns need words. NVDA in Chrome and Edge
  kept the description from before a sort while only the referenced element's text changed (row N7 of
  `docs/screen-reader-tasks.md`, #477), so a change of the order also changes the reference.
- Layer: component.
- Traces: PRD-B5, PRD-A2.

**SORT-14** The table MUST render the rows in exactly the order given also while a `sort` prop names an order.
- Example (as RND-01, for the sort props): rows r3 "Gamma", r1 "Alpha", r2 "Beta", Name sortable, `sort` `[name asc]`,
  `onsort` given: the body shows r3, r1, r2.
- Reason: `sort` describes the order the server applied; the table showing another order would contradict the server.
- Layer: component.
- Traces: PRD-B1.

**SORT-15** For invalid sort input the table MUST render the alert of RND-05 and write the console line of RND-17 for
the code the examples below list.
- Examples (as RND-05, for the sort props; the test runs every row: one element with `role="alert"` holding
  `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | a column's `sortable` is not a list, lists no direction, or a direction other than `asc` and `desc` (`true`, `[]`, `['up']`, `['asc', 'up']`) | `sortableInvalid` | "A column's sortable must be a list of directions such as ['asc', 'desc']: columns[i]." |
  | a column's `sortable` names a direction twice (`['asc', 'asc']`) | `sortableInvalid` | "A column's sortable must be a list of directions such as ['asc', 'desc']: columns[i]." |
  | a column is sortable and `onsort` is not given | `sortHandlerMissing` | "A sortable column has no onsort handler: columns[i]." |
  | `sort` is given, is neither `undefined` nor `null`, and is not an array (the text "name", `{ id: 'name', direction: 'asc' }`) | `sortInvalid` | "The sort is not valid." |
  | an entry of `sort` is `null`, an array or not an object (`[null]`, `[['name']]`, `["name"]`, a function holding an `id` and a `direction`) | `sortInvalid` | "The sort is not valid." |
  | an entry's `id` is left out or is not a string (`[{ direction: 'asc' }]`, `[{ id: 5, direction: 'asc' }]`, `[{ id: null, direction: 'asc' }]`) | `sortInvalid` | "The sort is not valid." |
  | an entry's `direction` is left out or is neither `'asc'` nor `'desc'` (`[{ id: 'name' }]`, `[{ id: 'name', direction: undefined }]`, `[{ id: 'name', direction: null }]`, `[{ id: 'name', direction: 'up' }]`, `[{ id: 'name', direction: 'ASC' }]`, `[{ id: 'name', desc: false }]`) | `sortInvalid` | "The sort is not valid." |
  | `sort` names a column that is not configured | `sortColumnUnknown` | "The sort names an unknown column." |
  | `sort` names a column that is not sortable | `sortColumnNotSortable` | "The sort names a column that cannot be sorted." |
  | `sort` gives a column a direction it does not allow | `sortDirectionNotAllowed` | "The sort uses a direction a column does not allow." |
  | `sort` names a column twice | `sortColumnDuplicate` | "The sort names a column twice." |

  With several faults at once, a fault of RND-05's table wins over one of the table above, and within the table above
  the first row that applies is the one the console line names (for example an empty caption and an unknown sort
  column: `captionEmpty`).

  `i` is the place of RND-05: the first column whose `sortable` is invalid, or for `sortHandlerMissing` the first
  sortable column. `sortable: true`, which plain JavaScript can pass, gets the first row's text, which shows the form
  expected.

  `sort` left out, given as `undefined` or `null`, or given as an empty list means no order and is no fault; a press
  then emits as from `[]`.

  A column's `sortable` given as `null` means the column is not sortable, as when it is left out, and is no fault.
- Reason: a sort the table cannot show is a wrong table; the user would believe an order the rows do not have.
- Layer: component.
- Traces: PRD-B16, PRD-B3, PRD-B4.

**SORT-16** The alert and the console line MUST hold no value taken from the `sort` prop or from the definitions of
the columns it names.
- Examples (as RND-09, for the sort props; the test runs every row, and in each it first finds the alert and the
  console line SORT-15 gives that input):

  | Invalid input | Text that must not appear in the alert or the console line |
  |---|---|
  | `sort` `[col-z3 asc]`, no column `col-z3` | "col-z3" |
  | `sort` names the column `col-w4`, labelled "Secret-5", twice | "col-w4", "Secret-5" |

- Reason: alerts and console lines are often logged or screenshotted, and column ids and labels can name confidential
  things.
- Layer: component.
- Traces: PRD-S4, PRD-B16.

**SORT-17** Every fixed word of sort MUST come from a prop with an English default.
- Examples (as RND-06, for the sort words; the test runs every row in the set-up of its "Shown by" statement; it
  passes a full `messages` object of non-English words, then checks that each replacement appears where the row
  says and that no English default is left on the page, in an accessible name or in a description):

  | Message | English default | Shown by |
  |---|---|---|
  | `sortableHint` | "Column names that are buttons sort the table." | SORT-28 |
  | `sortRank` (a function of the rank) | "2" for rank 2 | SORT-05, I18N-01 |
  | `sortDescription` (a function of `{ direction, rank }`, SORT-06) | the four descriptions of SORT-06 | SORT-06, I18N-01 |

- Reason: consumers translate and reword without forking the component.
- Layer: component.
- Traces: PRD-I1, PRD-I2.

**SORT-18** Hovering or focusing a sort button MUST NOT make content appear, other than its own focus indicator.
- Example (as A11Y-16, for the sort buttons): three sortable columns and the order `[code asc, name desc]`: hover and
  focus each sort button in turn; after each step the page's visible text and the set of visible elements equal those
  before the step (visible as A11Y-16 defines it).
- Reason: content that appears on hover or focus can cover what the user reads (WCAG 1.4.13).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A10, PRD-A1.

**SORT-19** A sort button MUST show a visible focus indicator when it is focused by keyboard.
- Example (as A11Y-07, for the sort buttons): Tab to "Name"; its computed outline, or at least one entry of
  its computed box shadow, has a width (outline) or a spread or blur (shadow) of at least 1 CSS px with a colour
  whose alpha is above 0, and differs from its unfocused style; a transparent outline fails. Its colour and contrast
  are THEME-70's (PRD-A12).
- Reason: keyboard users must see where they are (WCAG 2.4.7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**SORT-20** axe MUST find no serious or critical violation in a table with sortable columns.
- Examples (as A11Y-06, for the sort controls; the test runs every row, at scroll 0; an axe *incomplete* item is
  listed for the maintainer's manual "contrast review of the listed nodes" and never counts as a pass):

  | State |
  |---|
  | three sortable columns, order `[]` |
  | three sortable columns, order `[code asc, name desc]` |

- Reason: an automated check catches regressions in names, roles and contrast that the statements above do not name.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**SORT-21** With no `--sdt-*` property defined, axe MUST find no serious or critical violation in the states of
SORT-20.
- Example (as THEME-03, for the sort controls): a site page with the package's stylesheet and no token definitions, in
  each state of SORT-20: axe reports 0 serious or critical violations (its colour-contrast rule included).
- Reason: the system-colour fallbacks are what make "usable without tokens" true for the sort controls too.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**SORT-22** With no `--sdt-*` property defined, a keyboard-focused sort button MUST show a visible focus indicator.
- Example (as THEME-06, for the sort buttons): the page of SORT-21, measured as SORT-19 measures.
- Reason: the focus indicator must not depend on a token the consumer may not define.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**SORT-23** Every text of sort MUST render as text, never as markup.
- Examples (as RND-03, for the sort words; the test runs every row, once with the value `<img src=x onerror=alert(1)>`
  and once with `<none>`, in the set-up of the statement the row names):

  | Prop that carries the text | Set-up |
  |---|---|
  | `sortableHint`, and the returned text of `sortRank` and `sortDescription` | SORT-17 |

  In every row the literal text appears on the page, in an accessible name or in an accessible description, and the
  component holds no `img` and no `none` element.
- Reason: a translation can come from anywhere, and any markup path is a cross-site scripting path.
- Layer: component.
- Traces: PRD-S2.

**SORT-24** While mounted and after unmount, a table with sortable columns MUST hold no event listener on `document`
or `window` beyond those Svelte adds for any component.
- Example (as FOOT-02, for the sort buttons): before the first mount, wrap `addEventListener` and
  `removeEventListener` on `document` and `window`; mount and unmount a control component that handles every event
  type the sort buttons handle to measure the listeners Svelte itself delegates to the
  document, which are excluded. Then mount a table with three sortable columns and the order `[code asc, name desc]`,
  press "Name" with and without Shift, rerender it with a new order, and unmount it: while it is mounted, the
  listeners added minus those removed, per target and event type, are none; after unmount, likewise none.
- Reason: a global listener (for example one that tracks the Shift key) outlives the component or fights the app's own
  handlers.
- Layer: component.
- Traces: PRD-B19.

**SORT-25** On each host page of THEME-10, each sort button MUST have, for each property listed for it below, the
computed value that the literal table of its test states.
- Example (as THEME-10, for the sort buttons: its host pages, its order check and its rule for the expected values;
  the table's first column sortable with an `onsort`):

  | Element | Properties |
  |---|---|
  | each sort button (SORT-10) | THEME-10's properties of the region, `appearance`, `text-align`, `min-width`, `min-height` and `background-color` |
  | each sort button | `font-family`, `font-size`, `line-height` and `color` equal those of its parent element |

- Reason: the sort controls must look the same whatever the application loaded first, as THEME-10 states for the
  table (PRD-T11 (a)). The sort button has no padding, so its minimum size keeps a short label's button at A11Y-39's
  24 by 24 px.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11.

## 8. The pager (PAGE)

`Pagination` is a separate component, so a consumer can place it anywhere or leave it out. The current page is
`offset / limit` rounded down, plus 1, except while `offset` is above 0 and at or past `total`, when no page is
current (PAGE-25); the number of pages is `total / limit` rounded up, and at least 1. "First page" and "Previous page"
can move unless `offset` is 0; "Next page" and "Last page" can move while the page that holds `offset` ends
before `total` (its number, `offset / limit` rounded down plus 1, times `limit` is below `total`). "Previous page"
moves to the page before the current one, or to offset 0 from page 1; past `total` it moves as PAGE-26 says.

`PageSize` is the pager's page-size select on its own (PRD-B9): the same `label` around the same `select`, with the
same words and `onsize`, for the application to place at the start of the line above the table, as the first item of
`DataTable`'s `actions` snippet (THEME-60). `Pagination` with `sizes` renders its select through `PageSize`, so a
statement below about "the page-size select" holds for both, and the pager's rows prove the select's markup and
choice. `PageSize`'s own rows prove what it does alone: PAGE-07's (its props reach the select without a pager),
PAGE-15's, PAGE-22's, PAGE-19's of `sizeLabel`, `sizeOption` and `invalidInput` (its own default, below), PAGE-20's of
its alert, PAGE-41's and PAGE-43.

**PAGE-09** The pager MUST be a `nav` element named by its `label` prop.
- Example: `label="Pages of orders"` gives exactly one element found by role `navigation` and name "Pages of orders".
- Reason: a landmark lets screen-reader users jump to the pager.
- Layer: component.
- Traces: PRD-B9, PRD-A1.

**PAGE-10** The pager's controls MUST come in this order: the page-size select when there is one, then "First page",
"Previous page", the page numbers, "Next page", "Last page".
- Example: `offset 100, limit 10, total 200, sizes [10, 25]`: in document order, the select comes before "First page",
  and every page number button lies after "Previous page" and before "Next page".
- Reason: reading order and Tab order match the visual order (WCAG 1.3.2, 2.4.3).
- Layer: component.
- Traces: PRD-B9, PRD-A3.

**PAGE-01** A press on an enabled step button, or on a page number other than the current page, MUST emit `onpage`
once with that page's offset.
- Examples (the test runs every row; `offset 20, limit 10, total 95`: page 3 of 10, places `1 2 3 4 5 … 10`):

  | Press | `onpage` receives |
  |---|---|
  | First page | 0 |
  | Previous page | 10 |
  | Next page | 30 |
  | Last page | 90 |
  | Page 5 | 40 |
  | Page 10 | 90 |

- Reason: the server pages by offset, and the consumer owns the request.
- Layer: component.
- Traces: PRD-B9, PRD-B2.

**PAGE-02** The page numbers MUST fill at most seven places, by this rule.
- Examples (the test runs every row):

  | Pages | Current | Places shown |
  |---|---|---|
  | 1 | 1 | 1 |
  | 7 | 1 | 1 2 3 4 5 6 7 |
  | 7 | 4 | 1 2 3 4 5 6 7 |
  | 7 | 7 | 1 2 3 4 5 6 7 |
  | 8 | 1 | 1 2 3 4 5 … 8 |
  | 8 | 4 | 1 2 3 4 5 … 8 |
  | 8 | 5 | 1 … 4 5 6 7 8 |
  | 8 | 8 | 1 … 4 5 6 7 8 |
  | 20 | 11 | 1 … 10 11 12 … 20 |

  The rule: all pages while there are seven or fewer. Otherwise the first five pages, a gap and the last page while
  the current page is among the first four; the first page, a gap and the last five pages while it is among the last
  four; and otherwise the first page, a gap, the current page with one page on each side, a gap and the last page.
- Reason: the pager keeps a fixed width at any table size.
- Layer: component.
- Traces: PRD-B9.

**PAGE-11** A gap MUST be an `aria-hidden` "…" and not a button.
- Example: 20 pages, current 11: two "…" marks, each inside an `aria-hidden="true"` element, neither inside a button.
- Reason: a screen reader skips the gaps, and there is nothing to press.
- Layer: component.
- Traces: PRD-B9, PRD-A1.

**PAGE-03** The pager MUST show its places within one second for any safe total.
- Example: on a test-site page, `offset 0, limit 1, total 9007199254740991` (2^53 - 1 pages): the test mounts the
  pager and waits at most one second from the mount call for the last place "9,007,199,254,740,991"; a pager that
  visits every page never shows it, and the bounded wait fails.
- Reason: row counts of large stores reach the billions, and a list of every page would not fit in memory.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B9, PRD-P2.

**PAGE-17** The pager MUST show the right places at the edges of the row count.
- Examples (the test runs every row; `offset 0, limit 25`; `total 0` is PAGE-08):

  | `total` | Places shown |
  |---|---|
  | 1 | 1 |
  | 25 | 1 |
  | 26 | 1 2 |
  | 9007199254740991 | 1 2 3 4 5 … 360,287,970,189,640 |

  In every row the pager's text and accessible names hold no "NaN", no "Infinity" and no "Page 0".
- Reason: a wrong pager is worse than none, and these are the totals where arithmetic slips (PRD-B9).
- Layer: component.
- Traces: PRD-B9.

**PAGE-18** A press on an enabled "Last page" MUST emit the offset of the last page at the edges of the row count.
- Examples (the test runs every row; `offset 0, limit 25`):

  | `total` | `onpage` receives |
  |---|---|
  | 26 | 25 |
  | 50 | 25 |
  | 51 | 50 |
  | 9007199254740991 | 9007199254740975 |

- Reason: an off-by-one here asks for an empty page or skips the last rows.
- Layer: component.
- Traces: PRD-B9.

**PAGE-25** With an `offset` above 0 at or past `total`, the pager MUST show the places of its last page with no
current page.
- Examples (the test runs every row; `limit 10`; no element in the pager has `aria-current`, and no alert is shown):

  | `offset` | `total` | Places shown |
  |---|---|---|
  | 100 | 95 | `1 … 6 7 8 9 10` |
  | 90 | 90 | `1 … 5 6 7 8 9` |
  | 95 | 95 | `1 … 6 7 8 9 10` |
  | 25 | 0 | `1` |

- Reason: rows deleted between two requests leave an offset past the end; the pager shows where the data ends
  instead of marking a page that does not exist, and keeps the way back.
- Layer: component.
- Traces: PRD-B9.

**PAGE-26** With an `offset` above 0 at or past `total`, "Previous page" MUST emit the last page's offset.
- Examples (the test runs every row; `limit 10`; "Next page" and "Last page" are `aria-disabled` here, PAGE-05):

  | `offset` | `total` | "Previous page" emits |
  |---|---|---|
  | 100 | 95 | 90 |
  | 200 | 95 | 90 |
  | 25 | 0 | 0 |

  The second row tells the last page's offset from `offset` minus `limit` (190).
- Reason: the user's step back lands on real rows.
- Layer: component.
- Traces: PRD-B9.

**PAGE-27** With an `offset` that is not a multiple of `limit`, the step buttons and the page numbers MUST emit
offsets on the page grid.
- Examples (the test runs every row; an enabled button only, PAGE-05):

  | `offset`, `limit`, `total` | Current page, places | Press | `onpage` receives |
  |---|---|---|---|
  | 25, 10, 95 | 3, `1 2 3 4 5 … 10` | First page | 0 |
  | 25, 10, 95 | 3 | Previous page | 10 |
  | 25, 10, 95 | 3 | Next page | 30 |
  | 25, 10, 95 | 3 | Last page | 90 |
  | 25, 10, 95 | 3 | Page 5 | 40 |
  | 25, 10, 95 | 3 | Page 3 (the current page) | 20 |
  | 25, 50, 95 | 1, `1 2` | First page | 0 |
  | 25, 50, 95 | 1 | Previous page | 0 |
  | 25, 50, 95 | 1 | Next page | 50 |
  | 25, 50, 95 | 1 | Last page | 50 |
  | 91, 10, 95 | 10, `1 … 6 7 8 9 10` | Previous page | 80 |
  | 85, 10, 95 | 9, `1 … 6 7 8 9 10` | Next page | 90 |
  | 91, 10, 95 | 10 | Page 10 (the current page) | 90 |

- Reason: a consumer that keeps its offset after a size change still gets whole pages back, and the rows it skipped
  stay reachable.
- Layer: component.
- Traces: PRD-B9.

**PAGE-04** The current page's button MUST carry `aria-current="page"`, and no other control of the pager does.
- Example: `offset 25, limit 25, total 130`: "Page 2" has `aria-current="page"`; no other element in the pager has
  `aria-current`.
- Reason: assistive technology announces which page is shown, and colour alone would not (WCAG 1.4.1).
  `aria-current="page"` is also a documented state selector (PRD-K3): an application's style rules select the current
  page's button by it.
- Layer: component.
- Traces: PRD-B9, PRD-A1, PRD-K3.

**PAGE-12** A press on the current page's button MUST emit nothing while `offset` is that page's own offset.
- Example: `offset 25, limit 25, total 130`: pressing "Page 2" calls neither `onpage` nor `onsize`.
- Reason: asking again for the page on screen is a wasted query.
- Layer: component.
- Traces: PRD-B9, PRD-B2.

**PAGE-05** A step button that cannot move MUST be `aria-disabled="true"` and MUST NOT carry the `disabled` attribute.
- Examples (the test runs every row; `limit 10`):

  | Position | `aria-disabled="true"` on |
  |---|---|
  | `offset 0, total 95` (first of several pages) | First page, Previous page |
  | `offset 90, total 95` (last of several pages) | Next page, Last page |
  | `offset 80, total 90` (last page, `total` a multiple of `limit`) | Next page, Last page |
  | `offset 40, total 95` (a middle page) | none |
  | `offset 0, total 7` (the only page) | all four |
  | `offset 0, total 0` | all four |
  | `offset 100, total 95` (past the last page) | Next page, Last page |
  | `offset 25, limit 50, total 95` (off the grid, on page 1 of 2) | none |
  | `offset 91, total 95` (off the grid, on the last page) | Next page, Last page |
  | `offset 85, total 95` (off the grid, on page 9 of 10) | none |

  In every row no step button has the `disabled` attribute (PAGE-21 shows that focus stays on one). Break that
  turns it red: the button gets `disabled` instead.
- Reason: a natively disabled button drops focus to the page body at the moment the user reaches the end.
- Layer: component.
- Traces: PRD-B9, PRD-A3.

**PAGE-13** A press on an `aria-disabled` step button MUST emit nothing.
- Examples (the test runs every row; `limit 10, total 95`; neither `onpage` nor `onsize` is called; focus staying on
  the button is PAGE-21):

  | Offset | Pressed |
  |---|---|
  | 0 | "First page", "Previous page" |
  | 90 | "Next page", "Last page" |

- Reason: the press has nowhere to go.
- Layer: component.
- Traces: PRD-B9, PRD-B2.

**PAGE-22** A pager intent MUST NOT change what the pager shows until the consumer passes new props.
- Examples (the test runs every row; `offset 20, limit 10, total 95, sizes [10, 25, 50]`; `onpage` and `onsize`
  record their calls and pass nothing back):

  | Intent | Still shown after the intent |
  |---|---|
  | press "Next page" | "Page 3" has `aria-current="page"`; places `1 2 3 4 5 … 10` |
  | press "Page 5" | "Page 3" has `aria-current="page"` |
  | choose 50 in the select | the select shows 10 |
  | `PageSize` alone (`limit 10, sizes [10, 25, 50]`), choose 50 | the select shows 10, in the component test and in a real browser (Chromium, Firefox, WebKit) |

  Break that turns it red: the pager keeps its own offset or size and updates it on an intent.
- Reason: the pager shows only what its props say (PRD-B2); a page the server did not send must not be marked current.
  A visible effect: the select shows the old size again until the consumer passes the new `limit`.
- Layer: component; `PageSize`'s row also real browser (Chromium, Firefox, WebKit), as a native select's shown value
  is the engine's.
- Traces: PRD-B2, PRD-B9.

**PAGE-21** After a step button is pressed with Enter, focus MUST stay on that button once the consumer has passed
the new offset, or when the button could not move.
- Examples (the test runs every row; `limit 10, total 95`):

  | Offset before | Enter on | New offset | Focus after |
  |---|---|---|---|
  | 30 | Next page | 40 | "Next page" |
  | 80 | Next page | 90 | "Next page", now `aria-disabled` |
  | 30 | First page | 0 | "First page", now `aria-disabled` |
  | 90 | Next page (`aria-disabled`) | none | "Next page" |

- Reason: a new page moves no focus (PRD-A3), also when the pressed button cannot move again (PRD-B2 lists that
  pending focus).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3, PRD-B9, PRD-B2.

**PAGE-06** When a new offset moves a focused page number to another place, focus MUST stay on the button for that
same page number.
- Example: `offset 30, limit 10, total 200` shows `1 2 3 4 5 … 20`; focus "Page 5" and press Enter; the offset
  becomes 40, the pager shows `1 … 4 5 6 … 20`, and "Page 5" still has focus.
- Reason: a keyboard user keeps their place while paging.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3, PRD-B9.

**PAGE-08** With `total 0` and `offset 0` the pager MUST show exactly one page button, "Page 1", as the current page.
- Example: `offset 0, limit 25, total 0` shows one page number button, "Page 1", with `aria-current="page"`; the
  pager's text and accessible names hold no "NaN", no "Infinity" and no "Page 0".
- Reason: an empty result is normal, and the pager keeps its layout instead of vanishing.
- Layer: component.
- Traces: PRD-B9.

**PAGE-07** With a non-empty `sizes`, the page-size select MUST offer exactly those page sizes, in the given order,
named "rows per page", with `limit` selected.
- Example: `limit 25, sizes [10, 25, 50, 100, 250, 500, 1000]` gives one select whose accessible name is "rows per
  page", with those seven options in that order and 25 selected: in the pager's `nav`, and from `PageSize` alone, in no
  `nav`.
- Reason: the allowed sizes are a server limit that the consumer knows and the component does not.
- Layer: component.
- Traces: PRD-B9.

**PAGE-24** The page-size select's name MUST be text that is visible on the page.
- Example: `limit 25, sizes [10, 25, 50]`: the element holding "rows per page" lies inside the viewport and inside
  the pager's box, is at least as wide as its text, has neither `clip` nor `clip-path` set, and its text colour has an
  alpha above 0; that text is the select's accessible name. With `messages.sizeLabel` "Zeilen" the visible text and the
  name are both "Zeilen". A visually hidden label (clipped to 1 by 1 CSS px) or one moved off-screen fails.
- Reason: a sighted user must see what the bare number means (WCAG 3.3.2, 2.5.3); a label hidden by CSS passes in a
  simulated DOM, so this needs an engine.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1, PRD-B9.

**PAGE-14** A change of the page-size select MUST emit `onsize` once with the chosen size.
- Example: `limit 25, sizes [10, 25, 50]`, choose 50: `onsize(50)` once, and `onpage` is not called.
- Reason: the consumer re-queries with the new size and decides the new offset.
- Layer: component.
- Traces: PRD-B9, PRD-B2.

**PAGE-23** After a change of the page-size select, focus MUST stay on the select once the consumer has passed the
new `limit` and offset.
- Example: `offset 50, limit 25, total 300, sizes [10, 25, 50]`: focus the select, set it to 50 with Playwright's
  `selectOption` (engines differ in how keys open a native select); the consumer passes `limit 50, offset 0`; the
  select still has focus and shows 50.
- Reason: a new page moves no focus (PRD-A3), and a rebuilt select would drop it to the page body.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3, PRD-B9.

**PAGE-15** Without `sizes`, or with `sizes []`, the pager MUST show no page-size select, and `PageSize` with
`sizes []` MUST render nothing.
- Examples (the test runs every row): the pager with no `sizes` prop, `sizes []` or `sizes null` (as left out): no
  element with role `combobox` or `listbox` is in the pager; `PageSize` with `limit 10` and `sizes []` or `sizes null`:
  no element at all, and no console line.
- Reason: a fixed page size needs no control.
- Layer: component.
- Traces: PRD-B9.

**PAGE-16** For invalid input the pager MUST render one alert holding the fixed text `invalidInput` ("Page navigation
cannot be shown.") instead of its controls.
- Examples (the test runs every row and every value in it: one element with `role="alert"` holding that text, no
  `nav` element, and the console line of PAGE-41 for the row's code):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `total` is -1, 1.5, `NaN`, `Infinity` or 2^53 | `totalInvalid` | "The row total is not a valid number." |
  | `offset` is -25, 2.5, `NaN`, `Infinity` or 2^53 | `offsetInvalid` | "The page offset is not a valid number." |
  | `limit` is 0, -10, 2.5, `NaN`, `Infinity` or 2^53 | `limitInvalid` | "The page size is not a valid number." |
  | `label` is empty or blank | `labelEmpty` | "Pager label must not be empty." |
  | `sizes` is not a list (a string, a number), or holds 0, 2.5, the same size twice or a hole (`[10, , 25]`) | `sizesInvalid` | "The page sizes are not valid." |
  | `sizes` is not empty and does not hold `limit` | `limitNotInSizes` | "The page size is not one of the offered sizes." |
  | `onpage` is not given | `pageHandlerMissing` | "The pager has no onpage handler." |
  | `sizes` is not empty and `onsize` is not given | `sizeHandlerMissing` | "The page-size select has no onsize handler." |
  | `unfilteredTotal` is given and is -1, 1.5, `NaN`, `Infinity` or 2^53 | `unfilteredTotalInvalid` | "The unfiltered row total is not a valid number." |

  A valid number here is a safe non-negative integer (`limit`: a safe positive integer). `unfilteredTotal` sends no
  request; it is refused because the information line (PAGE-38) would show a count that is none. An `unfilteredTotal`
  below `total` is no fault: a server's unfiltered count can be an estimate, and PAGE-38 shows it as given. `sizes`
  given as `null` means no sizes, as when it is left out, and is no fault (PAGE-15). `unfilteredTotal` given as `null`
  means not given, and is no fault: a JSON answer has no other way to leave the count out.
- Reason: a wrong pager is worse than none; a stray NaN or a page 0 would send a wrong request, and a control with
  no handler does nothing.
- Layer: component.
- Traces: PRD-B9, PRD-S4, PRD-B26.

**PAGE-19** Every fixed word the pager shows or announces MUST come from its `messages` prop with an English default.
- Examples (the test runs every row but the last through a full `messages` object of non-English words, then checks
  that each replacement appears where the row says and that no English default is left in the pager's text or
  accessible names; the last row is run apart, below):

  | Message | English default | Shown by |
  |---|---|---|
  | `firstPage` | "First page" | PAGE-01 |
  | `previousPage` | "Previous page" | PAGE-01 |
  | `nextPage` | "Next page" | PAGE-01 |
  | `lastPage` | "Last page" | PAGE-01 |
  | `pageLabel` (a function of the page number) | "Page 6" for page 6 | PAGE-01, I18N-01 |
  | `pageNumber` (a function of the page number) | "6" for page 6 | PAGE-02, I18N-01 |
  | `sizeLabel` | "rows per page" | PAGE-07, PAGE-24 |
  | `sizeOption` (a function of the size) | "1,000" for 1000 | PAGE-07, I18N-01 |
  | `info` (a function of `{ first, last, total }`) | "Showing 1 to 10 of 57 rows" | PAGE-37, I18N-01 |
  | `infoFiltered` (a function of the unfiltered total) | "(filtered from 1,000 total rows)" for 1000 | PAGE-38, I18N-01 |
  | `invalidInput` | "Page navigation cannot be shown."; `PageSize`'s: "Rows per page cannot be shown." | PAGE-16, PAGE-43, for each code |
  | any entry given as `undefined` or `null`, or not of its type (the number 5 for a word; a text for `pageLabel`), or an empty or blank text | that entry's English default | the statement that shows the entry |

  The last row is run apart from the full object: one entry of each kind given alone (`undefined`, `null`, a number
  for a word, a text for a function, an empty and a blank text) shows that entry's English default.
  The gap mark "…" is a symbol hidden from assistive technology (PAGE-11), not a word. The keys are the pager's own:
  `invalidInput` is also a key of the table's `messages` (RND-05), and each component reads only its own prop.
  `PageSize`'s `messages` holds `sizeLabel`, `sizeOption` and `invalidInput` only, so the pager's full object passed
  to it shows its label and options, and its `invalidInput` replaces `PageSize`'s own default, as one object passed
  to the table and the pager shows one alert text in both. An entry of `PageSize`'s left out, or given as the last
  row says, keeps `PageSize`'s default.
- Reason: consumers translate and reword without forking the component.
- Layer: component.
- Traces: PRD-I1, PRD-B26.

**PAGE-20** Every text the pager is given MUST render as text, never as markup.
- Examples (the test runs every row, once with the value `<img src=x onerror=alert(1)>` and once with `<none>`):

  | Prop that carries the text |
  |---|
  | each entry of `messages`, the returned text of every function included |

  In every row the literal text appears in the pager's text or accessible names, and the pager holds no `img` and
  no `none` element. (`label` has no row: an attribute value has no markup path.)
- Reason: a translation can come from anywhere, and any markup path is a cross-site scripting path.
- Layer: component.
- Traces: PRD-S2.

**PAGE-28** Hovering or focusing any control of the pager MUST NOT make content appear, other than the focused
control's own focus indicator.
- Example (as A11Y-16, for the pager): a `Pagination` of 20 pages on page 11, with `sizes`: hover and focus each of its
  controls in turn; after each step the page's visible text and the set of visible elements equal those before the
  step (visible as A11Y-16 defines it).
- Reason: content that appears on hover or focus can cover what the user reads (WCAG 1.4.13).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A10, PRD-A1.

**PAGE-29** Every control of the pager MUST show a visible focus indicator when it is focused by keyboard.
- Examples (as A11Y-07, for the pager; the test runs every row; Tab to the element; its computed outline, or at least
  one entry of its computed box shadow, has a width (outline) or a spread or blur (shadow) of at least 1 CSS px with a
  colour whose alpha is above 0, and differs from its unfocused style; a transparent outline fails; its colour and
  contrast are THEME-70's, PRD-A12):

  | Element |
  |---|
  | each step button and a page number button of a `Pagination` of 20 pages on page 11, with `sizes` |
  | "First page" and "Previous page", both `aria-disabled`, of the same pager on page 1 (`offset 0`) |
  | the page-size select |

- Reason: keyboard users must see where they are (WCAG 2.4.7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**PAGE-30** axe MUST find no serious or critical violation in any state of the pager.
- Examples (as A11Y-06, for the pager; the test runs every row, at scroll 0; an axe *incomplete* item is listed for the
  maintainer's manual "contrast review of the listed nodes" and never counts as a pass):

  | State |
  |---|
  | a `Pagination` of 20 pages on page 11, with `sizes` |
  | a `Pagination` with `total 0` |
  | the alert of PAGE-16 |

- Reason: an automated check catches regressions in names, roles and contrast that the statements above do not name.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**PAGE-31** Mounting, rerendering and unmounting the pager MUST leave the root element's attributes and inline style
unchanged.
- Example (as FOOT-01, for the pager): snapshot the attributes and the inline style of `document.documentElement`;
  mount a `Pagination` with `sizes`, rerender it to another offset, then unmount it: after mount, after the rerender
  and after unmount, both equal the snapshot.
- Reason: the root element belongs to the app; a component that writes there fights the app's own layout.
- Layer: component.
- Traces: PRD-B19.

**PAGE-32** While mounted and after unmount, the pager MUST hold no event listener on `document` or `window` beyond
those Svelte adds for any component.
- Example (as FOOT-02, for the pager): before the first mount, wrap `addEventListener` and `removeEventListener` on
  `document` and `window`; mount and unmount a control component that handles every event type the pager's own
  elements handle (`click` and `change`) to measure the listeners Svelte itself delegates to the document,
  which are excluded. Then take a `Pagination` with `sizes` through the steps of PAGE-31: while it is mounted, the
  listeners added minus those removed, per target and event type, are none; after unmount, likewise none.
- Reason: a global listener outlives the component or fights the app's own handlers.
- Layer: component.
- Traces: PRD-B19.

**PAGE-33** Mounting the pager, giving it a new offset and unmounting it MUST NOT scroll the window.
- Example (as FOOT-03, for the pager): the test page of FOOT-03 with a `Pagination` in place of the table, the window
  scrolled to 1200 px: mount it, give it a new offset, unmount it: after each step the window's `scrollX` and
  `scrollY` are unchanged.
- Reason: users keep their place; a pager that scrolls the page to itself takes the reader away from what they read.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B19, PRD-A3.

**PAGE-34** With no `--sdt-*` property defined, axe MUST find no serious or critical violation in any state of the
pager.
- Example (as THEME-03, for the pager): a site page with the package's stylesheet and no token definitions, in
  each state of PAGE-30:
  axe reports 0 serious or critical violations (its colour-contrast rule included).
- Reason: the system-colour fallbacks are what make "usable without tokens" true for the pager too.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**PAGE-35** With no `--sdt-*` property defined, a keyboard-focused control of the pager MUST show a visible focus
indicator.
- Example (as THEME-06, for the pager): the page of PAGE-34, measured as PAGE-29 measures, on each row of PAGE-29.
- Reason: the focus indicator must not depend on a token the consumer may not define.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-A1.

**PAGE-36** On each host page of THEME-10, the pager's elements MUST have, for each property listed for them below,
the computed value that the literal table of its test states.
- Example (as THEME-10, for the pager: its host pages, its order check and its rule for the expected values; beside
  the table each page holds a `Pagination` with `label` "Pages", `offset 0, limit 10, total 25` and `sizes [10, 25]`):

  | Element | Properties |
  |---|---|
  | the pager's `nav` | THEME-10's properties of the region |
  | each button of the pager and its page-size `select` | THEME-10's properties of the region, `appearance`, `border-*-color`, `border-*-radius` and `background-color` |
  | the current page's button (`aria-current="page"`) | the same, and `font-weight` |
  | every element above but the page-size `select`, and the element that holds the information line (PAGE-37) | `font-family`, `font-size`, `line-height` and `color` equal those of its parent element |
  | the page-size `select` | `font-family`, `font-size` and `color` equal those of its parent element; `line-height` is `normal`; in WebKit on macOS, padding 0 and `border-*-radius` 5px |
  | each step button with `aria-disabled="true"` (first and previous) | `color` is `GrayText`, by THEME-52's reference element, and `border-*-color` transparent (PAGE-42); with `--sdt-control-disabled` set on the root element, `color` is the token's value |

  The page-size `select` keeps the engine's own look (`appearance: auto`, its arrow), and every engine then holds its
  `line-height` at `normal`, and WebKit on macOS its padding at 0 and its corners at 5px, whatever a stylesheet says
  (MEASURED 2026-12-03; WebKit on Linux, which CI runs, keeps the stylesheet's); the select's row states this.
- Reason: the pager must look the same whatever the application loaded first, as THEME-10 states for the table
  (PRD-T11 (a)).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11.

**PAGE-42** The pager MUST lay out its parts on one line that wraps: the page-size `select` and the information line
at its start, the page and step buttons at its end with 2 px between two of them, every button at least 2.5em wide,
and only the current page's button with a visible border.
- Examples (the test runs every row on each host page of THEME-10, with PAGE-36's `Pagination`; positions in CSS px,
  each within 1 px; "visible" is a computed `border-*-color` whose alpha is above 0 and whose width is above 0):

  | Viewport width | Measure | Value |
  |---|---|---|
  | 1024 | the `select`'s label, the information line and the seven buttons | one line: their vertical centres equal; the label starts at the pager's start; the information line starts 14 px after the label ends (0.75em and the 2 px gap); the last button ends at its end; each button starts 2 px after the previous one ends |
  | 1024 | each button's border-box width | at least 40 px (2.5em of 16 px) |
  | 1024 | the current page's (page 1) border | visible, `--sdt-control-border`'s fallback, its background `--sdt-button-background`'s and its text `--sdt-button-text`'s |
  | 1024 | every other button's border | not visible |
  | 1024, the pointer over page 2 | page 2's border | visible, `--sdt-control-border`'s fallback |
  | 1024, the pointer over "First page" (`aria-disabled="true"`) | its border | not visible |
  | 1024, a device without hover (`(hover: none)`; the test's touch context), the pointer over page 2 | page 2's border | not visible |
  | 320 | the pager's parts | more than one line, each at least 12 px below the one before; the pager's `scrollWidth` is at most its `clientWidth` |

  The current page keeps a mark that is more than colour: the only border on the line (PRD-A8). The 0.75em above the
  pager sets it apart from the table it follows. The border under the pointer shows only where the pointer can hover:
  on a touch screen a tap would leave it on the tapped button.
- Reason: PRD-T17's pager line, after DataTables' paging buttons (FETCHED 2026-12-05, DataTables 3.1.5: a transparent
  border, `min-width: 1.5em`, padding `0.5em 1em`, a visible border and a light surface on the current page only).
  With `sizes` given, the pager's own select leads this line; the docs place `PageSize` above the table instead (PRD-B9).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T17, PRD-T11.

**PAGE-37** The pager MUST show the information line "Showing <first> to <last> of <total> rows", worked out from
`offset`, `limit` and `total`.
- Examples (the test runs every row; `limit 10`; the line is visible text within the pager):

  | `offset` | `total` | Line |
  |---|---|---|
  | 0 | 57 | "Showing 1 to 10 of 57 rows" |
  | 50 | 57 | "Showing 51 to 57 of 57 rows" |
  | 0 | 1 | "Showing 1 to 1 of 1 row" |
  | 0 | 0 | "Showing 0 to 0 of 0 rows" |
  | 90 | 90 | "Showing 0 to 0 of 90 rows" |
  | 100 | 95 | "Showing 0 to 0 of 95 rows" |
  | 1000 | 12345 | "Showing 1,001 to 1,010 of 12,345 rows" |

  First is `offset` plus 1; last is the smaller of `offset` plus `limit` and `total`: the pager is given no rows,
  and an answer that matches its query holds that many (PRD-B26's "number of rows given"). With no row on the page,
  a total of 0 or an `offset` at or past `total` (PAGE-25), first and last are 0. The default words say "row" when
  the total is 1, "rows" otherwise.
- Reason: a user reads where they are and how many rows matched, as in DataTables' `info`, whose server-side end is
  the same smaller value (FETCHED 2026-11-19, DataTables 3.1.5 source); past the end DataTables shows a range that
  runs backwards ("Showing 101 to 95 of 95 entries", INFERRED from that source), while 0 to 0 says the page is empty
  and keeps the total (`docs/departures.md`).
- Layer: component.
- Traces: PRD-B26, PRD-I1, PRD-I2.

**PAGE-38** With `unfilteredTotal` given and different from `total`, the information line MUST end with "(filtered
from <unfilteredTotal> total rows)", after one space.
- Examples (the test runs every row; `offset 0, limit 10`):

  | `total` | `unfilteredTotal` | Line |
  |---|---|---|
  | 57 | 1000 | "Showing 1 to 10 of 57 rows (filtered from 1,000 total rows)" |
  | 57 | 57 | "Showing 1 to 10 of 57 rows" |
  | 57 | not given | "Showing 1 to 10 of 57 rows" |
  | 0 | 1 | "Showing 0 to 0 of 0 rows (filtered from 1 total row)" |
  | 57 | 50 | "Showing 1 to 10 of 57 rows (filtered from 50 total rows)" |

  The default words say "row" when the unfiltered total is 1, "rows" otherwise.
- Reason: the user learns that filters narrowed the rows, and from how many, as in DataTables' `infoFiltered`; the
  same number twice tells nothing.
- Layer: component.
- Traces: PRD-B26, PRD-I1, PRD-I2.

**PAGE-39** The information line MUST NOT be announced: neither the element that holds it nor any of its ancestors
within the pager has `aria-live` or the role `status`, `alert` or `log`.
- Example: `offset 0, limit 10, total 57`, then `offset 10`: the line reads "Showing 11 to 20 of 57 rows", and the
  element holding it and its ancestors up to the pager's `nav` have none of those attributes or roles.
- Reason: the table's live count (A11Y-05) is the one announcement of a new page; the line would say it a second
  time (PRD-B26, PRD-A4). A table given `pageInfo`, as both data sources give it (LOCAL-57, CONN-55), says this
  same line after each change of the page or the page size (A11Y-53).
- Layer: component.
- Traces: PRD-B26, PRD-A4.

**PAGE-40** The information line MUST come after the page-size select, when there is one, and before "First page" in
document order.
- Examples (the test runs every row; `offset 100, limit 10, total 200`; the element holding "Showing 101 to 110 of
  200 rows"):

  | `sizes` | Comes after | Comes before |
  |---|---|---|
  | `[10, 25]` | the page-size select | "First page" |
  | `[]` | nothing in the pager | "First page" |

- Reason: DataTables' default layout reads page length (`topStart`), then the information (`bottomStart`), then the
  paging controls (`bottomEnd`) (FETCHED 2026-11-19, datatables.net/reference/option/layout); the pager keeps that
  reading order (WCAG 1.3.2).
- Layer: component.
- Traces: PRD-B26, PRD-A3.

**PAGE-41** For invalid input the pager and `PageSize` MUST write one `console.error` line naming the fault, once for
each change of the fault, in the browser only (as RND-17, for the pager).
- Examples (the test runs every row with a spy on `console.error` for the pager, and for `PageSize` the rows of a change
  of the fault, production and the server; "development" and "production" as in RND-17; the codes and texts are those
  of PAGE-16's table):

  | Case | `console.error` calls |
  |---|---|
  | each code of PAGE-16's table, in development | one: `SvelteDT: <code>: <console text>` |
  | each code, in production | one: `SvelteDT: <code>` |
  | valid input | none |
  | the same fault, props rerendered | still one |
  | a fault, then another fault | two, one per code |
  | a fault, then valid input, then the same fault | two |
  | two mounted pagers with a fault each | one each |
  | several faults at once (each pair of codes adjacent in PAGE-16's table) | one, naming the first row that applies |
  | the pager, or `PageSize`, rendered on the server | none |

  The line is for the developer, not a word the pager shows: English only, no entry of `messages`, and it holds no
  value from the input.
- Reason: the alert tells the user only that page navigation is missing; the developer needs the cause, and the code
  is what they search for (RND-17).
- Layer: component; the server row is a component test in a Node environment.
- Traces: PRD-B9, PRD-S4.

**PAGE-43** For invalid input `PageSize` MUST render one alert holding the fixed text `invalidInput` ("Rows per page
cannot be shown.") instead of its select.
- Examples (the test runs every row: one element with `role="alert"` holding that text, no `select`, and PAGE-41's
  console line naming the code; `limit 10, sizes [10, 25, 50]` and an `onsize` unless the row says otherwise):

  | Code (PAGE-16's text) | Input |
  |---|---|
  | `limitInvalid` | `limit 0`; `limit 0` with `sizes []` |
  | `sizesInvalid` | `sizes [10, 10]`; `sizes [10, , 25]` (a hole) |
  | `limitNotInSizes` | `limit 30` |
  | `sizeHandlerMissing` | no `onsize` |

  The other invalid forms of each prop are PAGE-16's rows: the pager runs the same checks.

  The codes are checked in this order; with several faults at once (each pair adjacent above: `limit 0` with
  `sizes [10, 10]`; `sizes [10, 10]` with `limit 30`; `limit 30` with no `onsize`) the console line names the first.
  A valid `limit` passed after a fault shows the select again and no alert. `sizes []` with a valid `limit` and no
  `onsize` is no fault (PAGE-15). The pager does not render its own select through a faulty `PageSize`: it checks the
  same props first (PAGE-16), so an invalid `limit` given to both shows two alerts, one for each component.
- Reason: as PAGE-16; the own default names what is missing, as the pager's own select may work beside it (a `limit`
  outside the sizes the select offers).
- Layer: component.
- Traces: PRD-B9, PRD-S4.

## 9. Ids across instances and server rendering (ID)

The examples of this section use four instances: two `DataTable`s with the same sortable columns, both sorted
`[code asc, name desc]`, and two `Pagination`s with `sizes`, mounted side by side. Each table holds ids and id
references (its sort descriptions); the tests assert that each table's counts are above 0, so a table with nothing
to check fails instead of passing. A pager may hold no id at all; whatever ids and references it holds are checked
the same way.

**ID-01** Two tables, and two pagers, on one page MUST share no `id`.
- Example: the four instances: the set of `id` values of each instance is disjoint from the others', and no `id`
  occurs twice in the document.
- Reason: a duplicated id makes the second table's descriptions point at the first table's words.
- Layer: component.
- Traces: PRD-B18.

**ID-02** Every id reference of a table or a pager MUST name an element inside that same instance.
- Example: the four instances: every `aria-describedby`, `aria-labelledby`, `aria-controls` and `for` value of each
  instance names only ids found inside that instance.
- Reason: a reference that resolves into a neighbour reads the neighbour's words, and no check of one instance alone
  finds it.
- Layer: component.
- Traces: PRD-B18.

**ID-03** The ids of a server-rendered table and pager MUST equal their ids after hydration.
- Example: the four instances, rendered with Svelte's server renderer, put into the simulated DOM and hydrated in
  Svelte's development mode: every `id` and every id reference is the same before and after hydration, and Svelte
  reports no hydration mismatch. A planted mismatch, a server render in which one description id differs, must be
  reported by the id comparison itself, which proves that comparison can fail.
- Reason: a description id that changes on hydration leaves the server-rendered references dangling. The consumer
  project proves it again in three engines (site spec).
- Layer: component.
- Traces: PRD-B18, PRD-K4.

## 10. Numbers (I18N)

**I18N-01** Every number the table or the pager shows or announces MUST come from a `messages` function that
receives that number.
- Examples (the test runs every row; the test then passes functions that return Eastern Arabic digits and checks
  that each replacement appears and that no Western digit is left where the row reads, which for the page numbers,
  the page labels and the size options is every page button and every option):

  | Function | Called with | English default | Shown by |
  |---|---|---|---|
  | `rowCount` | 1000 | "1,000 rows displayed" | A11Y-05 |
  | `sortRank` | 2 | "2" | SORT-05 |
  | `sortDescription` | `{ direction: 'desc', rank: 3 }` | "sorted descending, priority 3. H" (H as in SORT-06) | SORT-06 |
  | `pageNumber` | 1234 | "1,234" | PAGE-02 |
  | `pageLabel` | 1234 | "Page 1,234" | PAGE-01 |
  | `sizeOption` | 1000 | "1,000" | PAGE-07 |
  | `info` | `{ first: 1001, last: 1010, total: 12345 }` | "Showing 1,001 to 1,010 of 12,345 rows" | PAGE-37 |
  | `info` | `{ first: 1, last: 1, total: 1 }` | "Showing 1 to 1 of 1 row" | PAGE-37 |
  | `infoFiltered` | 1000 | "(filtered from 1,000 total rows)" | PAGE-38 |
  | `infoFiltered` | 1 | "(filtered from 1 total row)" | PAGE-38 |
  | `info` | `{ first: 1001, last: 1010, total: 12345 }` | "Showing 1,001 to 1,010 of 12,345 rows" | A11Y-53 (the table) |
  | `infoFiltered` | 1000 | "(filtered from 1,000 total rows)" | A11Y-53 (the table) |

  The defaults group digits the English way whatever the runtime's default locale: the test calls each row's default
  function once more, directly and without mounting, in a process started with a German default locale (`LANG` and
  `LC_ALL` `de_DE.UTF-8`) and expects the English column; that run first asserts that the runtime's own default
  formatting gives "1.000" and that `navigator.language` and `navigator.languages` are German, so a locale that did
  not take effect fails instead of passing.
- Reason: digits, grouping and plural forms differ by language (PRD-I2).
- Layer: component.
- Traces: PRD-I2, PRD-I1, PRD-B26.

**I18N-04** The table's live count MUST build the pager's line of A11Y-53 from its own `messages.info` and
`messages.infoFiltered`, the keys and English defaults of the pager's, so one `messages` object given to both
components says the same line in both.
- Examples: `messages` with `info` giving "Zeilen 11 bis 20 von 57" and `infoFiltered` giving "(gefiltert aus 100)",
  `pageInfo` 10, 10, 57, 100: the live count says "Zeilen 11 bis 20 von 57 (gefiltert aus 100)", and a `Pagination`
  given the same `messages` and numbers shows the same text.
- Reason: the table speaks what the pager shows (A11Y-53), so a translated pager needs the same words in the table;
  the shared keys let one object serve both (PRD-I1). Nothing checks that both are given: a table without them says
  the English line beside a translated pager.
- Layer: component.
- Traces: PRD-I1, PRD-A4.

## 11. Filters: the fields and what they emit (FILT, milestone 4)

These statements add a column's `filter`, either `{ kind: 'text' }` or `{ kind: 'categorical', options }` with
`options` a list of `{ value, label }` and an optional `emptyOption`, a boolean (default `false`, FILT-53);
`filters`, the applied filter of each column id, `{ kind: 'text', text }` or
`{ kind: 'categorical', selected }` with `selected` a list of option values; `onfilters(next)`, called with the
whole next `filters` record (FILT-70), written in the examples as its entries; `searchDelay` (milliseconds, default
400), `searchOnEnter` (default `false`) and `maxLength` (default 255) (PRD-B6, PRD-B7). A column's filter is edited in
its filter dialog, opened by the filter button of FILT-29. The dialog is a popover in the top layer (the dialog
statements state how it opens and closes); the simulated DOM has no popover (jsdom 31.0.1 implements neither
`showPopover` nor `popovertarget`, MEASURED), so every statement here that opens the dialog is tested in a real browser,
in Chromium, Firefox and WebKit, with time moved by fake timers as in the slow-load statements. In the examples, column
Name (id `name`) has a text filter and column Status (id `status`) a categorical filter with the options `active`
"Active" and `inactive` "Inactive", in that order. "Type" means key presses into the open dialog's field, which take no
time; a text that holds a control character, which no key types, is put in by one paste from the clipboard. Times are
counted from the first key of the example. "Filter Name text" is the text field of Name's dialog. `maxLength` counts
characters as code points (an emoji such as U+1F600 counts 1). The real-browser tests of these statements run on the
filter dialog test page, `site/filter-dialog.html`, whose columns are those of the examples.

**FILT-29** A column with a `filter` MUST show the button "Filter <label>" in its header cell.
- Examples (the test runs every row; columns Name with a text filter and Note without one):

  | Column | Button in its header cell |
  |---|---|
  | Name | one button named "Filter Name" |
  | Note | none whose name starts with "Filter" (RND-11) |

- Reason: the filter is reached from the column it narrows (RND-11 is the negative half).
- Layer: component.
- Traces: PRD-B6, PRD-B7, PRD-B3.

**FILT-56** A column header cell MUST be named by its column label alone, whatever buttons it holds.
- Examples (the test runs every row on the filter test page, `site/filters.html`, which has a filter on Link and on
  Region; the name is matched exactly, `getByRole('columnheader', { name, exact: true })`):

  | Column | Header cell holds | Its name |
  |---|---|---|
  | Link, with a text filter | the filter button | "Link" |
  | Region, sortable, with a text filter | the sort button and the filter button | "Region" |
  | Name, sortable | the sort button | "Name" |

- Reason: a header cell's accessible name is computed from its content, and screen readers repeat it for every body
  cell; a button named "Filter Link" in the cell would make the column "Link Filter Link" (the reason of SORT-09).
  The author's `aria-label` on the cell wins over its content (Accessible Name and Description Computation 1.2).
  The simulated DOM does not fold a nested button's name into a header's name as a browser does (MEASURED: a
  header with a filter button keeps the name "Name" there), so only a browser proves it. Stated limit: whether NVDA
  and JAWS read the cell's `aria-label` for body cells is checked with the harness of PRD-A5, not here.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A2, PRD-A1.

**FILT-01** A text filter MUST emit `onfilters` once typing pauses for `searchDelay` milliseconds, with the field's
text, and not while typing goes on.
- Examples (the test runs every row; `filters` holds no filter for Name):

  | Steps | `onfilters` calls |
  |---|---|
  | type "beta"; at 399 ms | none |
  | type "beta"; at 400 ms | one: `({ name: { kind: 'text', text: 'beta' } })` |
  | type "be"; at 300 ms type "ta"; at 699 ms | none |
  | type "be"; at 300 ms type "ta"; at 700 ms | one, with "beta" |
  | `searchDelay={1000}`; type "beta"; at 999 ms, then at 1000 ms | none, then one with "beta" |
  | `searchDelay={0}`; type "beta", with no time moved | four, each at its key, with "b", "be", "bet", "beta" in that order |
  | `filters` holds `name: { kind: 'text', text: 'beta' }`, so the field holds "beta" (FILT-37); type "x", then Backspace; at 400 ms | none: the text equals the applied one |

- Reason: the owner's default, as DataTables' `searchDelay` under server-side processing: one query per pause, not
  one per key, and no query for a text already applied (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-27** Enter in a text filter's field MUST emit `onfilters` at once, and the pause then emits nothing more.
- Examples (the test runs every row):

  | Steps | `onfilters` calls |
  |---|---|
  | type "beta"; at 100 ms press Enter | one with "beta" at 100 ms, and still one at 600 ms |
  | `filters` holds `name: { kind: 'text', text: 'beta' }`; press Enter in the field | none: the text equals the applied one |

- Reason: a user who knows the text is complete need not wait (PRD-B6); an unchanged text is no new query, as in
  DataTables, which searches only when the text differs from the applied one (READ, DataTables 3.1.5 source). On
  Enter DataTables waits for the pause unless `search.return` is set (`docs/departures.md`).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-28** With `searchOnEnter`, a text filter MUST emit `onfilters` only on Enter.
- Example: `searchOnEnter`; type "beta"; at 1000 ms no call; press Enter: one call with "beta".
- Reason: some servers are too slow for a query per pause; DataTables' `search.return` is the same setting (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-13** A text filter's field MUST be described by "Press Enter to apply." exactly while `searchOnEnter` is set.
- Examples (the test runs every row):

  | `searchOnEnter` | The accessible description of "Filter Name text" |
  |---|---|
  | `true` | contains "Press Enter to apply." |
  | `false` | does not contain it |

- Reason: under `searchOnEnter` nothing happens until Enter, and the user must learn that before typing; without
  it the text applies by itself and the hint would be false.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-A1.

**FILT-14** A text filter's field MUST have `autocomplete="off"`.
- Example: "Filter Name text" has `autocomplete="off"`.
- Reason: browser suggestions would cover the dialog and could show earlier queries to the next user of a shared
  machine.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-03** A text filter MUST NOT emit `onfilters` while its text, without leading and trailing white space, holds a
control character (Unicode category Cc) or is longer than `maxLength` characters (code points), neither after the
pause nor on Enter.
- Examples (the test runs every row: type, wait 400 ms, press Enter; no call):

  | Typed | Refused because |
  |---|---|
  | "a", U+0001, "b" (pasted) | a control character |
  | "a", U+007F (pasted) | a control character |
  | "a", U+0009, "b" (pasted) | a control character: a tab inside the text is not trimmed |
  | "a", U+0085 (pasted) | a control character: U+0085 is not white space for `trim` |
  | 256 times "x" | longer than `maxLength` |
  | 256 times U+1F600 (pasted) | longer than `maxLength` |
  | 11 times "x", with `maxLength={10}` | longer than `maxLength` |

  Not refused, at 400 ms one call with the text without its outer white space: 255 times U+1F600 (pasted); 10 times
  "x", with `maxLength={10}`; 255 times "x" followed by " " (pasted; the call holds the 255 "x"); "beta", U+0009
  (pasted; the call holds "beta").

  The field accepts the 256th character: it has no `maxlength` attribute, so the user sees the refusal of FILT-15
  instead of keys that do nothing.
- Reason: the server would refuse the query; the user learns at the field (PRD-B6). The text is trimmed first, so
  white space around it is never a reason to refuse it (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-15** While a text filter's field holds text it refuses (FILT-03), the field MUST be `aria-invalid="true"` and
described by one alert for each reason that holds.
- Examples (the test runs every row; the checks hold right after the key or paste that made the text refused, before
  any pause, or right after the dialog opens):

  | Steps | Alerts (default words), in this order |
  |---|---|
  | paste "a", U+0001 | "The text contains a hidden character, often from pasted text. Clear the field and type the text again." |
  | paste "a", U+0009, "b" | the same |
  | paste "a", U+0085 | the same |
  | type 11 times "x", with `maxLength={10}` | "Use at most 10 characters." |
  | paste "a", U+0001, then 300 times "x" | the hidden-character alert, then "Use at most 255 characters." |
  | `filters` holds `name: { kind: 'text', text: 'a' }` with U+0001 after the "a"; open the dialog | the hidden-character alert |
  | paste "beta", U+0009 | none, and the field is not `aria-invalid`: an outer tab is trimmed (FILT-59) |

- Reason: the user hears why the filter was not applied and what to do, at the field (PRD-B6, WCAG 3.3.1, 3.3.3);
  each reason has its own words (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-A1.

**FILT-16** A key that makes the field's text valid again MUST remove the field's invalid mark and its alerts.
- Examples (the test runs every row; after the key the field is not `aria-invalid`, no alert is in the dialog, and at
  400 ms one call is made with the text the row says):

  | Steps | Field reads | The call's text |
  |---|---|---|
  | paste "a", U+0001, then press Backspace | "a" | "a" |
  | paste "a", U+0009, "b", then press Backspace | "a", U+0009 | "a" (the tab left at the end is trimmed) |
  | type 11 times "x", with `maxLength={10}`, then press Backspace | 10 times "x" | 10 times "x" |

- Reason: a stale error misleads (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-17** A categorical filter MUST offer exactly its options (with `emptyOption: true`, also the option of
FILT-53), as checkboxes named by their labels, in the given order (all of them while no find text narrows them,
FILT-18), each checked exactly while its value is in `selected`, except as FILT-62 says.
- Examples (the test runs both):
  - `filters` holds `status: { kind: 'categorical', selected: ['inactive'] }`: Status's dialog holds the checkboxes
    "Active" (not checked) and "Inactive" (checked), in that order, and no other checkbox.
  - Then, with no press, `filters` becomes `status: { kind: 'categorical', selected: ['active', 'inactive'] }`:
    "Active" is checked.
- Reason: the server accepts only its own vocabulary, so the user picks from it (PRD-B7); the checkboxes show the
  applied selection, as every control of the table shows its props (PRD-B2), except while the dialog waits for
  `filters` to answer a press (FILT-62); FILT-04 and FILT-61 say what a press emits.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B7, PRD-B2.

**FILT-04** Each toggle of a categorical option MUST emit `onfilters` once, at once, with the next selection's values in
the options' order, or with no entry for the column when the next selection is empty (FILT-70).
- Examples (the test runs every row; one press each):

  | `selected` before | Press | `onfilters` call |
  |---|---|---|
  | `[]` | "Inactive" | `({ status: { kind: 'categorical', selected: ['inactive'] } })` |
  | `['inactive']` | "Active" | `({ status: { kind: 'categorical', selected: ['active', 'inactive'] } })` |
  | `['active', 'inactive']` | "Active" | `({ status: { kind: 'categorical', selected: ['inactive'] } })` |

- Reason: the server matches on values, labels are for people, and a click has no half-typed state to wait for
  (PRD-B7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B7.

**FILT-61** While a categorical filter's dialog waits for `filters` to answer its presses, a press MUST toggle the
pressed option within the selection the last waiting press emitted, not within `selected`. The dialog waits for each
press from the moment it is made; while the dialog is open, a change of the column's selection in `filters` to the
selection of an earlier press it waits for answers that press only, and any other change ends the wait for all of
them; closing the dialog ends it too.
- Examples (the test runs every row; Status's dialog is opened with `filters` holding
  `status: { kind: 'categorical', selected: ['inactive'] }`, which changes only where the row says; a call is shown by
  Status's `selected`, `[]` for a call with no entry for Status (FILT-70); "`filters` becomes `[]`" gives Status the
  selection `[]`, the same selection as no entry for Status; selections are compared by their values, in any order):

  | Steps | `onfilters` calls |
  |---|---|
  | press "Active"; press "Inactive" | `['active', 'inactive']`, then `['active']` |
  | press "Active"; press "Active" | `['active', 'inactive']`, then `['inactive']` |
  | press "Active"; press "Inactive"; `filters` becomes `['inactive', 'active']` (the first press's answer); press "Active" | `['active', 'inactive']`, `['active']`, then `[]` |
  | press "Active"; press "Inactive"; `filters` becomes `['active']` (the last press's answer: the wait ends); press "Active" | `['active', 'inactive']`, `['active']`, then `[]` |
  | press "Active"; press "Inactive"; `filters` becomes `[]` (no press emitted it); press "Inactive" | `['active', 'inactive']`, `['active']`, then `['inactive']` |
  | press "Active"; `filters` is given `['inactive']` again (a new object, an equal value: no change); press "Inactive" | `['active', 'inactive']`, then `['active']` |
  | press "Active"; press "Inactive"; `filters` becomes `['inactive', 'active']` (the first press's answer); press "Filter Status" twice (the dialog closes and opens again); press "Inactive" | `['active', 'inactive']`, `['active']`, then `['active']` |
  | press "Active"; press "Inactive"; press "Active"; `filters` becomes `['active']` (the second press's answer); press "Inactive" | `['active', 'inactive']`, `['active']`, `[]`, then `['inactive']` |

- Reason: a user who ticks two options before a slow server answers means both; a press built from the old
  `filters` would replace the first (PRD-B7). An answer to an earlier press says nothing about a later one; any other
  change is the application's word and wins (PRD-B2); closing the dialog leaves `filters` as it is, as for text
  (FILT-35).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B7, PRD-B2.

**FILT-62** While a categorical filter's dialog waits for `filters` to answer its presses (FILT-61), its checkboxes
MUST show the selection the last waiting press emitted.
- Examples (the test runs every row; Status's dialog opened as in FILT-61, "Inactive" checked; the checked boxes after
  the steps):

  | Steps | Checked |
  |---|---|
  | press "Active", `filters` unchanged | "Active" and "Inactive" |
  | press "Active"; press "Inactive"; `filters` becomes `['active', 'inactive']` (the first press's answer) | "Active" only |
  | press "Active"; press "Inactive"; `filters` becomes `['active']` (the last press's answer: the wait ends) | "Active" only |
  | press "Active"; `filters` becomes `[]` (no press emitted it) | none |
  | press "Active"; press "Inactive"; `filters` becomes `['inactive', 'active']` (the first press's answer); press "Filter Status" twice (the dialog closes and opens again) | "Active" and "Inactive", as `filters` says |
  | press "Active"; `filters` is given `['inactive']` again (the application refuses the press: an equal value, no change) | "Active" and "Inactive" |

- Reason: a checkbox shows its press at once (WAI-ARIA APG checkbox pattern: Space changes its state), and the next
  press acts on what the user sees (FILT-61); once `filters` answers, the boxes show it again (PRD-B2). An application
  that refuses a press, by giving the old selection back or by leaving `filters` as it is, gives no answer, so the
  press stays shown, while the badge shows `filters`, until the dialog closes, as a text filter's sent text stays while
  its answer is on the way (FILT-37).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B2, PRD-B7.

**FILT-37** A text filter's field MUST take the applied text of `filters` when its dialog opens, and when `filters`
changes while nothing has been typed in it since it last emitted or last took the applied text, except as FILT-60
says; otherwise it keeps its text.
- Examples (the test runs every row; "Filter Name text" after the steps):

  | Steps | Field reads |
  |---|---|
  | `filters` holds `name: { kind: 'text', text: 'beta' }`; open the dialog | "beta" |
  | `filters` holds no filter for Name; open the dialog | "" |
  | open the dialog with "beta" applied; with nothing typed, `filters` becomes `name: { kind: 'text', text: 'gamma' }` | "gamma" |
  | opened with "beta"; type "x"; at 400 ms one call with "betax"; at 450 ms, `filters` unchanged | "betax" |
  | opened with "beta"; type "x"; at 400 ms one call with "betax"; at 500 ms `filters` becomes `name: { kind: 'text', text: 'betax' }` | "betax" |
  | opened with "beta"; type "x"; at 400 ms one call with "betax"; at 500 ms `filters` becomes `name: { kind: 'text', text: 'gamma' }` | "gamma" |

- Reason: the field shows what narrows the rows, and the props are the one source of truth (PRD-B2); text the
  user typed after the last emit is theirs until it is sent (FILT-05), and sent text stays while its answer is on
  the way.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B2.

**FILT-05** When `filters` changes while the open field holds newer typing, the field MUST keep the newer typing.
- Example: type "mel"; at 400 ms one call with "mel"; at 450 ms type "anoma"; at 500 ms `filters` becomes
  `name: { kind: 'text', text: 'mel' }`: the field reads "melanoma"; 400 ms after the last key a second call with
  "melanoma".
- Reason: a slow answer to an earlier query must not erase what the user is typing (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-59** A text filter MUST emit its text without leading and trailing white space, or no entry for the column when
nothing is left (FILT-70).
- Examples (the test runs every row; `filters` holds no filter for Name unless the row says; white space as
  JavaScript's `String.prototype.trim` removes it):

  | Steps | `onfilters` calls |
  |---|---|
  | type " beta "; at 400 ms | one: `({ name: { kind: 'text', text: 'beta' } })` |
  | paste "beta", U+0009; at 400 ms | one with "beta" (an outer tab is white space, not a refused character) |
  | `filters` holds `name: { kind: 'text', text: 'beta' }`; type " "; at 400 ms | none: the trimmed text equals the applied one |
  | `filters` holds `name: { kind: 'text', text: 'beta' }`; the field is set to " "; at 400 ms | one: `({})`, no entry for Name (FILT-70) |
  | type " beta "; at 100 ms press Enter | one with "beta" |
  | paste `" beta "`, with its quotes; at 400 ms | one with `'" beta "'` (the spaces of a quoted phrase stay) |

- Reason: white space around filter text is accidental, as around search text (FILT-57); a quoted phrase is the
  deliberate form (PRD-B6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

**FILT-60** When `filters` becomes the open field's text without its leading and trailing white space, the field MUST
keep its text as typed.
- Example: type " beta "; at 400 ms one call with "beta"; at 500 ms `filters` becomes `name: { kind: 'text', text:
  'beta' }`: the field reads " beta ".
- Reason: the field keeps what the user typed (PRD-B6); the application echoes the trimmed text that FILT-59 emitted.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6.

### The filter dialog: opening, closing and focus (milestone 4)

The filter dialog is a popover in the top layer: it is drawn above the page and is not clipped by the region, so a
statement that places something "inside the region" means the filter button, never the dialog. It closes on a
press outside it and on Escape by the browser's own light dismiss, and when focus leaves it by Tab through a
`focusout` handler on the dialog itself; no listener on `document` or `window` is added (FOOT-02; the practice
check of 2026-11-19 chose this route). The examples use the columns of section 11 plus column Code (id `code`,
sortable, no filter) after Status; Name and Status are not sortable. The header cell of a column holds its sort
button, then its filter button, and a filter dialog's markup follows its own filter button in document order.

**FILT-02** A press on "Filter <label>" MUST open one dialog named "<label> filter".
- Examples (the test runs every row):

  | Press | Dialog open after it |
  |---|---|
  | "Filter Name" | one element with role `dialog` and name "Name filter" |
  | "Filter Status" | one element with role `dialog` and name "Status filter" |

- Reason: a screen reader says where the user is (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1, PRD-A10.

**FILT-34** The open filter dialog MUST be shown whole, also where the region clips its content.
- Example: a 1280 by 800 CSS px viewport; the table at the top of the page, its region 20 CSS px tall (lower than
  the dialog) and scrolling, with 20 rows; press "Filter Name": the dialog's box lies inside the viewport, and at the
  midpoint of each of its four edges, moved 2 px inwards, `document.elementFromPoint` returns the dialog or an
  element inside it. Break that turns it red: the dialog without `popover`, as an absolutely positioned child of
  Name's header cell, which the region clips.
- Reason: a dialog cut off by the region hides its own field (PRD-A1, WCAG 2.4.11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-A1.

**FILT-69** The open filter dialog MUST lie next to its button where the viewport has room for it, and centred in the
viewport where it has not or where the browser lacks anchor positioning; it MUST be shown whole in each case.
- Examples (the filter dialog page under Tailwind 4; the test runs every row at 320 by 700 and at 1280 by 800 CSS px;
  "whole" is FILT-34's check of the four edges; "next to" means the dialog's box overlaps the button's horizontal span):

  | Page | Press | The open dialog |
  |---|---|---|
  | the table at the top | "Filter Name", "Filter Kind" | its top edge at the button's bottom edge (within 1 px), next to it, whole |
  | the table moved down through the CSSOM until the button's bottom edge is 50 px above the viewport's | "Filter Kind" | its bottom edge at the button's top edge (within 1 px), next to it, whole |
  | `?many`: Kind with 40 options | "Filter Kind" | centred in the viewport (each pair of opposite gaps within 1 px), no taller than the viewport less 1rem (16 px at the default font size), whole; it scrolls (a `scrollTop` set reads back) |
  | the table at the top, the stylesheet's `@supports` rule deleted through the CSSOM | "Filter Kind" | centred, whole |

  The last row stands for a browser below anchor positioning (PRD-E1). Limits (stated, not tested): Chrome 129 to 132
  pass the `@supports` condition without the popover's implicit anchor, so the dialog takes its static position there;
  Firefox 159 keeps the dialog's place when the region scrolls sideways under the open dialog, so it can move past the
  viewport's edge (MEASURED 2026-12-03, 56 px at 320 wide).
- Reason: a dialog far from its button breaks the link between the two that a sighted user relies on; under Tailwind 4's
  base styles it opened at the window's top-left (MEASURED 2026-12-03, all three engines). Leading tables place the
  column filter under its button and flip or shift it to stay visible (MUI X, AG Grid, Mantine React Table, PrimeVue,
  DataTables ColumnControl, FETCHED 2026-12-03, all by script); CSS anchor positioning does the same without script.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-A1.

**FILT-11** A filter button's `aria-expanded` MUST be "true" exactly while its dialog is open.
- Examples (the test runs every row; "Filter Name" after each step):

  | Steps | `aria-expanded` |
  |---|---|
  | none | "false" |
  | press "Filter Name" | "true" |
  | press "Filter Name"; Escape | "false" |
  | press "Filter Name"; press "Filter Name" | "false" |
  | press "Filter Name"; press "Filter Status" | "false" |
  | press "Filter Name"; press the text of a body cell (FILT-19) | "false" |
  | press "Filter Name"; Tab (FILT-20) | "false" |

- Reason: assistive technology tells the user whether the dialog is open (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1.

**FILT-12** Opening a filter dialog MUST move focus to its first field.
- Examples (the test runs every row):

  | Press | Focused after it |
  |---|---|
  | "Filter Name" | "Filter Name text" |
  | "Filter Status" | the checkbox "Active", the first option |
  | "Filter Kind" (FILT-52) | "Find Kind options" |

- Reason: keyboard users land where they type (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1, PRD-B29.

**FILT-52** A categorical filter's dialog MUST show the find field "Find <label> options" above its options exactly
while the filter has more than 10 options, the option of FILT-53 included.
- Examples (the test runs every row; press the column's filter button):

  | Options | Find field |
  |---|---|
  | Status's 2 options | none |
  | Kind's 11 options | "Find Kind options", before the first checkbox in document order |
  | Kind's options `k1` to `k10` and `emptyOption: true` | "Find Kind options": the option of FILT-53 counts |

  Column Kind (id `kind`) has a categorical filter with the options `k1` "Alpha" to `k10` "Kappa" (the Greek letter
  names in order) and `k11` "Inactive".
- Reason: a long vocabulary needs a way to reach an option, and a short list needs none (PRD-B29).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B29, PRD-B7.

**FILT-53** A categorical filter with `emptyOption: true` MUST offer one more option after its given ones, the
checkbox named by the `emptyOption` message, whose value in `selected` and in `onfilters` is `''`.
- Examples (the test runs every row; Status with `emptyOption: true`; press its filter button, then the press):

  | `selected` before | Checkboxes, in order (checked) | Press | `onfilters` call |
  |---|---|---|---|
  | `[]` | "Active", "Inactive", "(empty)" (none) | "(empty)" | `({ status: { kind: 'categorical', selected: [''] } })` |
  | `['']` | "Active", "Inactive", "(empty)" ("(empty)") | "Active" | `({ status: { kind: 'categorical', selected: ['active', ''] } })` |
  | `['active', '']` | "Active", "Inactive", "(empty)" ("Active", "(empty)") | "(empty)" | `({ status: { kind: 'categorical', selected: ['active'] } })` |

  Without `emptyOption`, Status's dialog holds "Active" and "Inactive" only (FILT-17). FILT-18, FILT-22 and FILT-52
  each hold an example with the option.
- Reason: rows without a value are part of the data (PRD-B7, the owner's decision of 2026-11-20), and `''` is a value
  no given option can hold (FILT-32), so "no value" needs no word the server must know. The option is off by default
  because the table sees one page and cannot know whether any row is empty, while the libraries that list a blank
  entry derive it from the data they hold (FETCHED 2026-11-20: AG Grid's set filter lists "(Blanks)" when its values
  hold blanks and keeps it in its filter model as `null`; Excel's "(Blanks)" is "available only if the column that
  you want to filter contains a blank cell"; SearchPanes shows empty cells as "No Data"). It sits last because Excel's
  user scrolls down to "(Blanks)" (FETCHED; the bottom implied, not stated; AG Grid and SearchPanes name no place),
  and so the given vocabulary keeps its order.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B7.

**FILT-18** Typing in a find field MUST narrow the shown options to those whose label contains the text, ignoring
case, and MUST NOT emit anything or change the selection.
- Examples (the test runs every row; Kind of FILT-52 with `selected ['k1']`; "Find Kind options" after the steps):

  | Steps | Options shown | Also |
  |---|---|---|
  | type "inact"; at 1000 ms | "Inactive" only | no callback called |
  | type "ALP" | "Alpha" only | no callback called |
  | type "inact", then clear the field | all 11, "Alpha" still checked | no callback called |
  | type "inact", press Escape, press "Filter Kind" | all 11, and the find field is empty | no callback called |
  | type "xyz" | none; the text "No options match." in their place | no callback called |
  | with Kind's `emptyOption: true`, type "EMPT" | "(empty)" only, matched by its label | no callback called |

- Reason: the find field helps the user reach an option; it is not a filter of its own, and its text goes with the
  dialog (PRD-B29, PRD-B2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B29, PRD-B2, PRD-B7.

**FILT-64** While a find field matches no option, its dialog MUST say so in a status message: the text "No options
match." of FILT-18 inside an element with role `status` that is in the dialog whenever the find field is, and is empty
while an option is shown.
- Examples (the test runs every row; Kind of FILT-52; press "Filter Kind", then the steps):

  | Steps | The dialog's element with role `status` |
  |---|---|
  | none | there, empty |
  | type "a" | there, empty (options shown) |
  | type "xyz" | the same element, holding "No options match." |
  | type "xyz", then clear the field | the same element, empty |

  Status's dialog (2 options, no find field) holds no element with role `status`.
- Reason: a search that returns nothing is a status message (WCAG 2.2 SC 4.1.3; FETCHED 2026-12-01, W3C's
  Understanding page names "No results returned"), so a screen-reader user typing in the field learns the list is
  empty without leaving it. A live region announces changes to content it already held (A11Y-14's reason), so the
  element is there before the text; the visible text is the message, with no hidden copy. Practice: GOV.UK's
  accessible-autocomplete announces "No search results" from a `role="status"` region rendered before its text
  (FETCHED 2026-12-01, src/status.js). Limit: the test proves the role and that the element held no text before;
  whether a reader speaks it is not tested, and typing on while the text stays the same announces nothing again.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B29, PRD-A1, PRD-A4.

**FILT-06** Opening a filter dialog MUST close any other open filter dialog.
- Example: with "Name filter" open, press "Filter Status": exactly one element with role `dialog` is open, named
  "Status filter".
- Reason: two open dialogs overlap and split focus.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7.

**FILT-19** A press outside an open filter dialog MUST close it and act as a press on what it hits.
- Examples (the test runs every row; "Name filter" open, focus in "Filter Name text"; after the press no element
  with role `dialog` is open, and focus is neither in the dialog nor on "Filter Name"):

  | Press on | Also after it |
  |---|---|
  | the text of a body cell | no callback called |
  | "Code" | `onsort` called once |

  Where focus goes after the press is the engine's: Chromium and Firefox focus a pressed button, WebKit does not
  (MDN, the `button` element, "Clicking and focus", FETCHED 2026-11-19).
- Reason: the press means the user has moved on, and the press must still do what it does (PRD-B6, PRD-B7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-B19.

**FILT-07** Escape in an open filter dialog MUST close it and return focus to its filter button.
- Example: press "Filter Name", press Escape: no element with role `dialog` is open, and focus is on "Filter Name".
- Reason: the user returns to where they started (APG dialog pattern; PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1.

**FILT-36** An Escape that closes a filter dialog MUST NOT reach a `keydown` listener the application has on
`document`, and every other Escape MUST reach it.
- Examples (the test runs every row; the application's listener is added on `document` before mount and counts
  Escape key events):

  | Escape pressed | Dialog | Escapes the listener counts |
  |---|---|---|
  | in "Filter Name text", "Name filter" open | closes | 0 |
  | on "Filter Name" after Shift+Tab from "Filter Name text" (FILT-21), "Name filter" open | closes | 0 |
  | after a mouse press on the checkbox "Inactive" in "Status filter", which stays open | closes | 0 |
  | on "Code", no dialog open | - | 1 |
  | on "Filter Name", no dialog open | - | 1 |

- Reason: an application that closes its own modal on Escape must not close it too when the user only closed the
  filter dialog (PRD-B19's Escape rule). The browser closes a popover on Escape only after the `keydown` event has
  been dispatched through the document, unless it was cancelled (HTML, close requests, FETCHED 2026-11-19), so the
  dialog and its filter button stop that event themselves, and a press inside the open dialog must leave focus inside
  it: WebKit does not focus a pressed button (MDN, FETCHED) and, INFERRED, a pressed checkbox, so focus would
  otherwise fall to the body, where neither sees the key.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B19, PRD-B6, PRD-B7.

**FILT-20** Tab out of an open filter dialog MUST close it and leave focus where Tab put it.
- Examples (the test runs every row; after the keys no element with role `dialog` is open):

  | Keys | Focus after |
  |---|---|
  | press "Filter Name", Tab | "Filter Status", the next control after "Filter Name" |
  | press "Filter Status", Shift+Tab to "Filter Status" (FILT-21), Shift+Tab | "Filter Name", the control before it |

- Reason: a dialog left open after Tab can cover the newly focused control (WCAG 2.4.11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1.

**FILT-21** Shift+Tab from a dialog's first field to its own filter button MUST keep the dialog open.
- Example: press "Filter Name", press Shift+Tab: focus is on "Filter Name" and "Name filter" is still open.
- Reason: the button belongs to the dialog, so going back to it is not leaving.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1.

**FILT-63** A press on the filter button of its open dialog MUST close the dialog and keep focus on the button.
- Examples (the test runs every row; press "Filter Name", then press "Filter Name" again as the row says; after it
  no element with role `dialog` is open, focus is on "Filter Name", and its `aria-expanded` is "false"):

  | Second press by |
  |---|
  | pointer |
  | Enter, after Shift+Tab to "Filter Name" (FILT-21) |
  | Space, after Shift+Tab to "Filter Name" (FILT-21) |

- Reason: the button that opened the dialog is where the user expects to close it; the dialog has no close button of
  its own (owner, 2026-12-01).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B7, PRD-A1.

**FILT-35** Closing a filter dialog MUST emit nothing for text typed and not yet emitted.
- Examples (the test runs every row; type "be" in "Filter Name text" with `filters` holding no filter for Name,
  then close at 100 ms; at 1000 ms no `onfilters` call; pressing "Filter Name" again shows an empty field):

  | Closed by |
  |---|
  | Escape |
  | a press on the text of a body cell |
  | Tab |

- Reason: closing is the user's way to leave without a query; a query sent after the dialog has gone would change
  the rows with no field left to show why (PRD-B2: the unsent text is internal state and goes with the dialog).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B6, PRD-B2.

### Badges, clearing, "Reset table" and the application's criteria (milestone 4)

These statements add the calls of `onfilters` that clear, `onreset()` and the snippet `criteria` (PRD-B8, section
5.2 of the PRD). A filter applies when its entry in `filters` holds a non-empty text or a non-empty
selection. The examples use the columns of section 11 and Code (sortable), with every handler passed. Hidden columns
come with the column statements (milestone 5), which state the badges and focus for them.

**FILT-08** Each applied filter MUST show one badge, a button whose accessible name holds its visible words.
- Examples (the test runs every row):

  | `filters` | Badges |
  |---|---|
  | `name: { kind: 'text', text: 'Beta' }` | one button, text "Name: contains “Beta”", name "Clear filter Name: contains “Beta”" |
  | `name: { kind: 'text', text: '' }` | none |
  | `name: { kind: 'text', text: ' ' }` | none |
  | `name: { kind: 'text', text: 'Beta' }` and an entry for a column that is not configured (the alert of RND-05) | none |
  | `status: { kind: 'categorical', selected: [] }` | none |

- Reason: the user sees what narrows the rows, and the visible words stay in the accessible name (PRD-B8, WCAG
  2.5.3).
- Layer: component.
- Traces: PRD-B8, PRD-A1.

**FILT-22** A badge of a categorical filter MUST name the selected options by their labels, in the options' order.
- Examples: `status: { kind: 'categorical', selected: ['inactive', 'active'] }` gives the badge text "Status: Active,
  Inactive"; with Status's `emptyOption: true`, `selected: ['', 'active']` gives "Status: Active, (empty)".
- Reason: values are codes that mean nothing to the user (PRD-B7, PRD-B8).
- Layer: component.
- Traces: PRD-B7, PRD-B8.

**FILT-09** A press on a badge MUST emit `onfilters` once, with no entry for its column.
- Example: Name's text "Beta" and Status's `['active']` apply; press "Clear filter Name: contains “Beta”":
  `onfilters({ status: { kind: 'categorical', selected: ['active'] } })`, as "emits once" defines it.
- Reason: one press is one query (PRD-B2, PRD-B8).
- Layer: component.
- Traces: PRD-B8, PRD-B2.

**FILT-24** After a badge is pressed, focus MUST move to its column's filter button.
- Example: `filters` holds Name's text "Beta"; focus the badge and press Enter; then `filters` holds no filter: the
  badge is gone and focus is on "Filter Name".
- Reason: the pressed badge disappears, and focus must not fall to the page body (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B8, PRD-A3.

**FILT-10** "Clear column filters" MUST be shown exactly while at least one filter applies.
- Examples (the test runs every row):

  | `filters` | "Clear column filters" |
  |---|---|
  | `{}` | not shown |
  | `name: { kind: 'text', text: '' }` | not shown |
  | `name: { kind: 'text', text: 'Beta' }` | shown |
  | `name: { kind: 'text', text: 'Beta' }` and an entry for a column that is not configured (the alert of RND-05) | not shown |

- Reason: a control with nothing to clear misleads (PRD-B8), and the table cannot vouch for filters it could not
  validate.
- Layer: component.
- Traces: PRD-B8.

**FILT-25** A press on "Clear column filters" MUST emit `onfilters` once, with `{}`.
- Example: Name's text "Beta" and Status's `['active']` apply; one press: `onfilters({})`, as "emits once" defines
  it, not one call per filter.
- Reason: one press is one query, not one per filter (PRD-B2, PRD-B8).
- Layer: component.
- Traces: PRD-B8, PRD-B2.

**FILT-70** Each call of `onfilters` MUST receive the whole next `filters` record: a new object with every other
entry of `filters` as given, and the changed column's next state, or no key at all for that column when its next
state applies nothing (a text that is empty after trimming, an empty selection, a pressed badge); "Clear column
filters" gives `{}`. The `filters` object given is not changed.
- Examples (the test runs every row, with `searchDelay={0}`, so a typed text is emitted at its key; `filters` holds
  Name's text "beta" and Status's `['active']` unless the row says; a record is compared by its own keys and their
  entries, in any order, and "no key" means `Object.hasOwn` is false for it; after every row the given `filters` is
  unchanged and is not the record of the call):

  | Steps | `onfilters` call |
  |---|---|
  | `filters` holds Status's `['active']` only; type "g" in "Filter Name text" | `({ status: { kind: 'categorical', selected: ['active'] }, name: { kind: 'text', text: 'g' } })` |
  | empty "Filter Name text" at once (its text selected and deleted, one input) | `({ status: { kind: 'categorical', selected: ['active'] } })`, no key `name` |
  | press "Active" in Status's dialog | `({ name: { kind: 'text', text: 'beta' } })`, no key `status` |
  | press "Inactive" in Status's dialog | `({ name: { kind: 'text', text: 'beta' }, status: { kind: 'categorical', selected: ['active', 'inactive'] } })` |
  | press "Clear filter Name: contains “beta”" | `({ status: { kind: 'categorical', selected: ['active'] } })`, no key `name` |
  | press "Clear column filters" | `({})` |
  | `filters` holds Name's text `''` and Status's `['active']`; press "Inactive" in Status's dialog | `({ name: { kind: 'text', text: '' }, status: { kind: 'categorical', selected: ['active', 'inactive'] } })`: the entry the press did not change passes as given |
  | Name's column id is `__proto__`, `constructor`, `toString` or `valueOf` (a run each), `filters` holding that id's text "beta" and Status's `['active']`; press "Clear filter Status: Active" | a record whose own key of that id holds `{ kind: 'text', text: 'beta' }`, no key `status` |
  | as the row above; press "Clear filter Name: contains “beta”" | `({ status: { kind: 'categorical', selected: ['active'] } })`, no own key of that id |

- Reason: every state the table receives as one value comes back whole, as `onsort(next)` and `oncolumnstate(next)`
  do (the owner's decision of 2026-12-05): an application that holds its filters writes `filters = next`, one
  handler for every change. A filter that applies nothing has one form, no key, whether it was emptied in its dialog
  or cleared by its badge, so an application's equality check needs no normalising. As for `onsort`, the record is
  built on the `filters` the table holds at the press: an application sets `filters` to `next` at once, before any
  saving that takes time, or a second change made before `filters` answers builds on the record without the first
  (the presses in one categorical filter's open dialog excepted: each builds on the one before, FILT-61).
- Layer: component; the rows that type or press in a dialog in a real browser (Chromium, Firefox, WebKit), as the
  dialog statements are (section 11).
- Traces: PRD-B2, PRD-B6, PRD-B7, PRD-B8.

**FILT-30** "Reset table" MUST be shown exactly while `onreset` is given and a column is sortable or has a filter
(FILT-32 says when a categorical filter is none).
- Examples (the test runs every row):

  | Columns | `onreset` | "Reset table" |
  |---|---|---|
  | Code sortable, no filter | given | shown |
  | Code sortable and Note neither sortable nor with a filter | given | shown |
  | Name with a filter, none sortable | given | shown |
  | Code sortable | not given | not shown |
  | neither sortable nor with a filter | given | not shown (RND-12) |
  | Code sortable, and `filters` names a column that is not configured (the alert of RND-05) | given | shown |
  | Code sortable, and `sort` names a column that is not configured (the alert of RND-05) | given | shown |
  | Code sortable, and a column's value throws for a drawn row (`rowsUndrawn`, RND-05) | given | shown |

- Reason: the reset is the application's intent and does nothing without its handler; a table built before this
  group, with sort and no `onreset`, keeps its look (PRD-B8; RND-12 is the negative half). It stays while the alert
  shows a fault of `sort` or `filters` (SORT-15, FILT-32) or rows that cannot be drawn (RND-05), the application's
  way back from a server answer the table cannot show (RND-10); the columns have passed RND-05's checks there, so the
  rule reads them (their own sort or filter settings may be the fault).
- Layer: component.
- Traces: PRD-B8, PRD-B3.

**FILT-26** A press on "Reset table" MUST emit `onreset` once.
- Examples (the test runs every row; one press each: `onreset()`, as "emits once" defines it):

  | Applied | Not called |
  |---|---|
  | the order `[code asc]` and Name's text "Beta" | `onsort`, `onfilters` |

- Reason: the application restores sort and filters in one query (PRD-B2, PRD-B8).
- Layer: component.
- Traces: PRD-B8, PRD-B2.

**FILT-54** A press on "Reset table" MUST leave the search field's text as it is until `search` changes.
- Example: the order `[code asc]` and `search` "beta" apply, `onsearch` given; one press of "Reset table": `onsearch`
  is not called, and "Search" still reads "beta" until `search` changes (FILT-44).
- Reason: the application resets the search itself, with the rest of the state it returns (PRD-B8, PRD-B25).
- Layer: component.
- Traces: PRD-B8, PRD-B25.

**FILT-31** The badges, the `criteria` snippet, "Clear column filters" and "Reset table" MUST come in that order, all
before the region, in document order.
- Examples (the test runs every row; the snippet holds the button "Clear my criteria"):

  | `filters` | In document order |
  |---|---|
  | Name's text "Beta" and Status's `['active']` | the badge of Name, the badge of Status, "Clear my criteria", "Clear column filters", "Reset table", the region |
  | `{}` | "Clear my criteria", "Reset table", the region |
  | Status's entry first and Name's second in `filters` | the badge of Name, then the badge of Status |
  | `filters` names a column that is not configured (the alert of RND-05) | "Clear my criteria", "Reset table", with no badge and no "Clear column filters" |
  | `{}`, the columns one text-filter column "Odd" with the id `constructor`, `toString`, `valueOf` or `__proto__` | "Clear my criteria", "Reset table", the region |
  | an own entry for Odd's id with the text "Beta", the same columns | the badge "Odd: contains “Beta”", "Clear my criteria", "Clear column filters", "Reset table", the region |

- Reason: the application's own criteria sit beside the column filters they join, and the clearing controls follow
  what they clear (PRD section 5.2; WCAG 1.3.2). The badges follow the column order, not the key order of
  `filters`, which a JSON answer or an object spread can change, and read only its own keys, so a column id that names
  what every object inherits shows no badge it was not given; the `criteria` snippet shows in the alert state as
  `heading` and `actions` do (RND-10).
- Layer: component.
- Traces: PRD-B8, PRD-A3.

**FILT-32** For invalid filter input the table MUST render the alert of RND-05 and write the console line of RND-17
for the code the examples below list.
- Examples (as RND-05, for the filter props; the test runs every row and every value or alternative in it: one
  element with `role="alert"` holding `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | a column's `filter` has a `kind` other than `'text'` and `'categorical'` | `filterInvalid` | "A column filter is not valid: columns[i]." |
  | a categorical filter's `options` is not a list (the text "active", `''`, left out) | `filterInvalid` | "A column filter is not valid: columns[i]." |
  | an option's value or label in `options` is empty (the option of FILT-53 is not in `options`) | `filterInvalid` | "A column filter is not valid: columns[i]." |
  | a categorical filter's `emptyOption` is `'yes'` or `1`, or a text filter's is `true` (`undefined` and `null` are not given) | `filterInvalid` | "A column filter is not valid: columns[i]." |
  | two options share a value, or labels equal after trimming, the option of FILT-53 with its shown label included (Status with an option `none` "(empty)" and `emptyOption: true`) | `filterInvalid` | "A column filter is not valid: columns[i]." |
  | a column has a filter and `onfilters` is not given | `filterHandlerMissing` | "A filter has no onfilters handler: columns[i]." |
  | `filters`, one of its entries, or a categorical entry's `selected` is not of its type (`filters` a list or the text "name"; an entry `null`; `selected` the text "active") | `filterStateInvalid` | "An applied filter is not valid." |
  | `filters` names a column that is not configured or has no filter | `filterStateInvalid` | "An applied filter is not valid." |
  | `filters` names a column whose categorical filter's `options` is an empty list (Status with `emptyOption: true` and `selected: ['']`) | `filterStateInvalid` | "An applied filter is not valid." |
  | an entry of `filters` has another `kind` than its column's filter | `filterStateInvalid` | "An applied filter is not valid." |
  | `selected` holds a value that is no option (`''` without `emptyOption: true` included), or a value twice | `filterStateInvalid` | "An applied filter is not valid." |
  | a text entry's `text` is not a string | `filterStateInvalid` | "An applied filter is not valid." |
  | `search` is not a string | `searchInvalid` | "The applied search is not valid." |
  | `searchDelay` is -1, 1.5, `NaN` or `Infinity` | `searchDelayInvalid` | "The search delay is not a valid number." |
  | `maxLength` is 0, -1, 1.5, `NaN` or `Infinity` | `maxLengthInvalid` | "The text length limit is not a valid number." |

  With several faults at once, the console line names a fault of RND-05's table first, then SORT-15's, then the first
  row above that applies. `i` is the place of RND-05: the first column whose filter is invalid, or for
  `filterHandlerMissing` the first column with a filter. An applied text that the field would refuse (FILT-03) is no
  fault: the rows are already narrowed by it, its badge shows it, and the field marks it as FILT-15 says when the
  dialog opens.

  `filter` given as `null` means the column has no filter, as when it is left out (the rule of `sortable` in SORT-15),
  and is no fault. A categorical filter whose `options` is an empty list is no filter either, with or without
  `emptyOption`: the column shows no filter button, needs no handler and gives no "Reset table" (FILT-30); the test
  runs both (Status alone, with no filter handler and with `onreset`: the table, no button, no alert, no console
  line). A page that loads its options from the server starts with none. `filters` given as `null` is not given.
  `search` given as `null` is not given, like `sort`: it is state the server returns. `searchDelay` and `maxLength`
  given as `null` are faults, because the application sets them. A text filter's `emptyOption: false` is no fault.
  `searchDelay` 0 and `maxLength` 1 are valid.

  A text-filter column whose id is a name every object inherits (`constructor`, `toString`, `valueOf`, `__proto__`)
  with `filters` `{}` is no fault: only the own keys of `filters` are read (FILT-31).
- Reason: a filter the table cannot show is a wrong table: the user would believe a narrowing the rows do not have,
  or press a control that does nothing (PRD-B16).
- Layer: component.
- Traces: PRD-B16, PRD-B7, PRD-B6, PRD-B25.

**FILT-39** The alert and the console line MUST hold no value taken from the filter props.
- Examples (as RND-09, for the filter props; the test runs every row, and in each it first finds the alert and the
  console line FILT-32 gives that input):

  | Invalid input | Text that must not appear in the alert or the console line |
  |---|---|
  | two options of Status with the value `val-q8`, labelled "Secret-6" and "Other" | "val-q8", "Secret-6" |
  | Status's `selected` holds `val-p3`, which is no option | "val-p3" |

- Reason: alerts are often logged or screenshotted, and filter values can be confidential (PRD-S4).
- Layer: component.
- Traces: PRD-S4, PRD-B16.

**FILT-33** Every fixed word of the filters MUST come from a prop with an English default.
- Examples (as RND-06, for the filter words; the test runs every row in the set-up of its "Shown by" statement; it
  passes a full `messages` object of non-English words, then
  checks that each replacement appears where the row says and that no English default is left on the page, in an
  accessible name or in a description):

  | Message | English default | Shown by |
  |---|---|---|
  | `filterButton` (a function of the label) | "Filter Name" for "Name" | FILT-29 |
  | `badgeText` (a function of `{ label, text }`) | "Name: contains “Beta”" | FILT-08 |
  | `badgeOptions` (a function of `{ label, options }`, the option labels) | "Status: Active, Inactive" | FILT-22 |
  | `clearFilter` (a function of the badge's words) | "Clear filter Name: contains “Beta”" | FILT-08 |
  | `clearFilters` | "Clear column filters" | FILT-10 |
  | `reset` | "Reset table" | FILT-30 |

- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: component.
- Traces: PRD-I1.

**FILT-55** Every fixed word of the global search MUST come from a prop with an English default.
- Examples (as FILT-33, for the search words; the test runs every row in the set-up of its "Shown by" statement):

  | Message | English default | Shown by |
  |---|---|---|
  | `searchLabel` | "Search" | FILT-40 |
  | `pressEnter` | "Press Enter to apply." | FILT-43, with `searchOnEnter` |
  | `textHiddenCharacter` | "The text contains a hidden character, often from pasted text. Clear the field and type the text again." | FILT-48, with U+0001 pasted |
  | `textTooLong` (a function of `maxLength`) | "Use at most 255 characters." for 255 | FILT-48, with 256 characters pasted |
  | `searchPlaceholder` | none: no placeholder | FILT-71 |

- Reason: consumers translate and reword without forking the component (PRD-I1, PRD-B25).
- Layer: component.
- Traces: PRD-I1, PRD-B25.

**FILT-47** Every fixed word of the filter dialogs MUST come from a prop with an English default.
- Examples (as FILT-33, for the words inside a filter dialog, which the simulated DOM cannot open):

  | Message | English default | Shown by |
  |---|---|---|
  | `filterDialog` (a function of the label) | "Name filter" for "Name" | FILT-02 |
  | `filterText` (a function of the label) | "Filter Name text" | FILT-12 |
  | `findOptions` (a function of the label) | "Find Kind options" for "Kind" | FILT-52 |
  | `noOptions` | "No options match." | FILT-18, FILT-64 |
  | `emptyOption` | "(empty)" | FILT-53, with Status's `emptyOption: true` |
  | `pressEnter` | "Press Enter to apply." | FILT-13 |
  | `textHiddenCharacter` | "The text contains a hidden character, often from pasted text. Clear the field and type the text again." | FILT-15 |
  | `textTooLong` (a function of `maxLength`) | "Use at most 255 characters." for 255; "Use at most 1,000 characters." for 1000, grouped the English way whatever the runtime's locale, as I18N-01 states for its functions | FILT-15 |

  The 1000 case runs once more in a browser context with the locale `de-DE`: the test first asserts that
  `(1000).toLocaleString()` gives "1.000" there, and still expects "1,000".

- Reason: consumers translate and reword without forking the component (PRD-I1, PRD-I2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-I1, PRD-I2, PRD-B29, PRD-B7.

### The global search (milestone 4)

These statements add `search`, the applied search text (default `""`), and `onsearch(text)` (PRD-B25). The search
field follows the same rules as a text filter's field (PRD-B6), with `onsearch(text)` in place of `onfilters`; it is
not in a dialog, so its statements are tested in the simulated DOM, with time moved by fake timers, counted from the
first key, keys taking no time and a control character pasted, as in section 11, except FILT-65, FILT-67 and FILT-68,
which need an engine. "Search" is the field found by role
`searchbox` and that name. What matches the text is the data source's (PRD-B25).

Tested under FOOT-05 and FOOT-02, whose examples do not list the search field: a pending search pause leaves no
timer after unmount, and the search field adds no `keydown` listener on `window`.

**FILT-40** The table MUST show the search field "Search" exactly while `onsearch` is given and the alert does not
show.
- Examples (the test runs every row):

  | `onsearch` | Fields with role `searchbox` |
  |---|---|
  | given | one, named "Search", with `autocomplete="off"` |
  | not given | none |
  | given, with `columns: []` (the alert of RND-05) | none |

- Reason: the search box of DataTables' default layout, shown only where the application can answer it (PRD-B25);
  browser suggestions would show earlier searches to the next user of a shared machine (as FILT-14); the table cannot
  vouch for a search it could not validate, as for the badges (FILT-08).
- Layer: component.
- Traces: PRD-B25.

**FILT-71** The search field MUST carry `messages.searchPlaceholder` as its `placeholder` while that message is given
and not blank, and no `placeholder` otherwise; a text filter's field MUST NOT carry one.
- Examples (the test runs every row; `onsearch` given, and Name with a text filter, whose field is read with its
  dialog open, FILT-01):

  | `messages.searchPlaceholder` | The search field's `placeholder` | Name's field's `placeholder` |
  |---|---|---|
  | not given | none | none |
  | "Name, code or note" | "Name, code or note" | none |
  | "  " (blank: as not given, RND-06) | none | none |

  With "Name, code or note", the search field's accessible name stays "Search".
- Reason: DataTables' `language.searchPlaceholder` hints what the box searches; with no default, a table shows none
  unless its application words one. The label stays the field's name, since a placeholder vanishes as the user types
  (WCAG 3.3.2). A filter's field already names its column, so it gets none.
- Layer: component.
- Traces: PRD-B25, PRD-I1.

**FILT-41** The search field MUST emit `onsearch` by the rules of FILT-01, FILT-27 and FILT-28.
- Examples (the test runs every row; `search` is `""`):

  | Steps | `onsearch` calls |
  |---|---|
  | type "beta"; at 399 ms, then at 400 ms | none, then one: `('beta')` |
  | type "be"; at 300 ms type "ta"; at 699 ms, then at 700 ms | none, then one with "beta" |
  | type "beta"; at 100 ms press Enter | one at 100 ms, and still one at 600 ms |
  | `searchOnEnter`; type "beta"; at 1000 ms, then press Enter | none, then one |
  | `searchDelay={0}`; type "be", with no time moved | two, with "b" and "be" |
  | `search` is "beta"; type "x", then Backspace; at 400 ms | none: the text equals the applied one |
  | `search` is "beta"; press Enter in the field | none: the text equals the applied one |

- Reason: one setting governs both kinds of search box, as PRD-B6 asks; the user learns one behaviour.
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-42** The search field MUST NOT emit `onsearch` while its text, without leading and trailing white space, holds
a control character (Unicode category Cc) or is longer than `maxLength` characters (code points).
- Examples (the test runs every row: the steps, then at 400 ms press Enter; no call): paste "a", U+0001; paste "a",
  U+007F; paste "a", U+0009, "b" (an inner tab); paste "a", U+0085 (next line: a control character, not white
  space); paste 256 times "x"; paste 11 times "x", with `maxLength={10}`; paste 256 times U+1F600 (one code point
  each). At the limit the text is emitted, one call at 400 ms: 10 times "x" with `maxLength={10}`, 255 times U+1F600,
  and 255 times "x" followed by a space (the call holds the 255 "x").
- Reason: the server would refuse the query (PRD-B6).
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-48** The search field MUST be `aria-invalid="true"` and described by one message for each refusal of FILT-42
that holds, exactly while it holds.
- Examples (the test runs every row; the checks right after the last step; each message is an element with
  `role="alert"`, and the words are the defaults of FILT-55):

  | Steps | `aria-invalid` | Described by |
  |---|---|---|
  | paste "a", U+0001 | "true" | "The text contains a hidden character, often from pasted text. Clear the field and type the text again." |
  | paste "a", U+0085 | "true" | the same |
  | paste 11 times "x", with `maxLength={10}` | "true" | "Use at most 10 characters." |
  | paste 1001 times "x", with `maxLength={1000}` | "true" | "Use at most 1,000 characters." (the grouping proved) |
  | paste "a", U+0001, then 300 times "x" | "true" | both messages, the hidden-character one first |
  | paste "a", U+0001, then press Backspace | not "true" | no message |
  | paste "a", U+0009 | not "true" | no message (an outer tab is white space, FILT-57) |
  | mount with `search` "a" followed by U+0001 | "true" | the hidden-character message |

  An applied `search` the field would refuse is no fault (FILT-32): the field shows it and marks it.
- Reason: the user learns at the field why nothing is applied and what to do, and a stale error misleads (PRD-B6,
  WCAG 3.3.1); the English grouping of the number is the table's own (I18N-01), its locale independence left to the
  filter dialog's German check.
- Layer: component.
- Traces: PRD-B25, PRD-B6, PRD-A1.

**FILT-43** The search field MUST be described by "Press Enter to apply." exactly while `searchOnEnter` is set.
- Examples (the test runs every row): `searchOnEnter` true: the description of "Search" contains "Press Enter to
  apply."; false: it does not.
- Reason: as FILT-13, for the search field (PRD-B6).
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-44** The search field MUST take the applied text of `search` as FILT-37 says for a text filter's field, the
mount standing for the dialog's opening, except as FILT-58 says.
- Examples (the test runs every row; "Search" after the steps):

  | Steps | Field reads |
  |---|---|
  | mount with `search` "beta" | "beta" |
  | mount with `search` ""; with nothing typed, `search` becomes "gamma" | "gamma" |
  | type "x"; at 400 ms one call with "x"; at 450 ms, `search` unchanged | "x" |
  | type "x"; at 400 ms one call with "x"; at 500 ms `search` becomes "gamma" | "gamma" |
  | mount with `search` "beta"; type "x", then Backspace; at 400 ms, `search` becomes "gamma" | "gamma" |

- Reason: the field shows what narrows the rows; the props are the one source of truth (PRD-B2).
- Layer: component.
- Traces: PRD-B25, PRD-B6, PRD-B2.

**FILT-49** When `search` changes while the field holds newer typing, the field MUST keep the newer typing, as FILT-05
says for a text filter.
- Example: type "mel"; at 400 ms one call with "mel"; at 450 ms type "anoma"; at 500 ms `search` becomes "mel": the
  field reads "melanoma"; at 850 ms a second call with "melanoma".
  A text the field refused (FILT-42) is kept like any newer typing and keeps its message.
- Reason: a slow answer to an earlier query must not erase what the user is typing (PRD-B6).
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-57** The search field MUST emit its text without leading and trailing white space.
- Examples (the test runs every row; `search` is `""` unless the row says; white space as JavaScript's
  `String.prototype.trim` removes it):

  | Steps | `onsearch` calls |
  |---|---|
  | type " beta "; at 400 ms | one: `('beta')` |
  | paste "beta", U+0009; at 400 ms | one: `('beta')` (an outer tab is white space, not a refused character) |
  | `search` is "beta"; type " "; at 400 ms | none: the trimmed text equals the applied one |
  | `search` is "beta"; the field is set to " "; at 400 ms | one: `('')` |
  | type " beta "; at 100 ms press Enter | one: `('beta')` |
  | paste `" beta "`, with its quotes; at 400 ms | one: `('" beta "')` (the spaces of a quoted phrase stay) |

- Reason: white space around search text is accidental (PRD-B6); a quoted phrase is the deliberate form (PRD-B21).
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-58** When `search` becomes the field's text without its leading and trailing white space, the field MUST keep
its text as typed.
- Example: type " beta "; at 400 ms one call `('beta')`; at 500 ms `search` becomes "beta": the field reads " beta ".
- Reason: the field keeps what the user typed (PRD-B6); the application echoes the trimmed text that FILT-57 emitted.
- Layer: component.
- Traces: PRD-B25, PRD-B6.

**FILT-46** A press on "Clear column filters" MUST leave the search field's text as it is.
- Example: `search` "beta" and Name's text "Gamma" apply; press "Clear column filters": `onfilters({})` is called
  once, as "emits once" defines it, so `onsearch` is not; "Search" still reads "beta".
- Reason: "Clear column filters" leaves the search (PRD-B8); "Reset table", an `onreset` that emits nothing else
  (FILT-26), is the application's reset of the search too.
- Layer: component.
- Traces: PRD-B8, PRD-B25.

**FILT-45** The search field MUST come after the `actions` snippet, before the badges of FILT-31, before the `panels`
snippet and before the region, in document order.
- Example: `onsearch` given, an `actions` snippet holding "Export", Name's text "Beta" applies: "Export" comes before
  "Search", which comes before the badge "Clear filter Name: contains “Beta”", which comes before the `panels`
  snippet, which comes before the region.
- Reason: the search narrows every column, so it leads what narrows the rows (DataTables' default layout puts it at
  the top; WCAG 1.3.2).
- Layer: component.
- Traces: PRD-B25, PRD-A3.

**FILT-65** Enter in the search field or in a field of a filter dialog or of the column chooser MUST NOT submit a
form the table sits in (the Enter that ends a composition is the input method's, FILT-66).
- Examples (the test runs every row; the table sits in the application's `form`, which holds a submit button and
  whose `submit` handler counts calls; type "beta" in the field, where it is a text field, then press Enter; the
  counts right after):

  | Field | Submits | Emitted |
  |---|---|---|
  | "Search" | 0 | one `onsearch` call `('beta')` |
  | "Search", with `searchOnEnter` | 0 | one `onsearch` call `('beta')` |
  | "Filter Name text", in Name's open dialog | 0 | one `onfilters` call with "beta" |
  | "Find Kind options", in Kind's open dialog (FILT-52) | 0 | none |
  | the checkbox "Active", in Status's open dialog | 0 | none |
  | the checkbox "Name", in the open column chooser (section 12) | 0 | none |
  | "Find columns", in the open column chooser with `many` 8 (COL-44) | 0 | none |

  Enter in a text field of the application in the same form submits it once: the engine submits on Enter there.
- Reason: Enter in a search box applies the search (FILT-41), and in a filter dialog it acts on the dialog; submitting
  the application's form would send it or leave the page (each engine submits on Enter in a checkbox too, MEASURED
  2026-12-01). DataTables prevents it too (its search input's `keypress` handler; FETCHED DataTablesSrc 78b3c90,
  js/features/search.ts l.134-139, 2026-12-01).
- Layer: real browser (Chromium, Firefox, WebKit): only an engine submits a form on Enter.
- Traces: PRD-B25, PRD-B6.

**FILT-66** Enter that ends an input method's composition in the search field or in a text filter's field MUST NOT
apply the field's text.
- Examples (the test runs every row, each with both marks; an input method composes "ベータ" in the field, each
  change an input event, the last at 0 ms; then the marked Enter ends the composition: its `keydown` has `isComposing`
  true, as in Chromium and Firefox, or `keyCode` 229 with `isComposing` false, as an engine sends it when
  `compositionend` came first (FETCHED MDN, Element: keydown event, "keydown events with IME", 2026-12-01); "press
  Enter" in the steps is a plain Enter, the user's own):

  | Field and setting | Steps after the marked Enter | Calls |
  |---|---|---|
  | "Search", `searchOnEnter` | none | none |
  | "Search", `searchOnEnter` | press Enter | one: `('ベータ')` |
  | "Search" | at 100 ms the check; then at 400 ms | none at 100 ms; one `('ベータ')` at 400 ms: the pause still applies the text |
  | "Filter Name text", `searchOnEnter` | none, then press Enter | none, then one `onfilters` call with "ベータ" |

- Reason: that Enter confirms the characters, not the search; a search on it would query a word the user may still
  be writing, and under `searchOnEnter` the next Enter, the user's own, applies it (PRD-B6). DataTables applies on
  that Enter (DEP-69).
- Layer: component: no test driver composes text through an input method in the three engines, so the test sends the
  `keydown` each engine sends.
- Traces: PRD-B25, PRD-B6.

**FILT-67** While the result of a search arrives, focus MUST stay in the search field.
- Examples (the test runs every row; type "Item 1" in "Search"; at 400 ms one call `('Item 1')`; then the steps; after
  them focus is on "Search", which reads "Item 1"):

  | Steps |
  |---|
  | `busy` becomes true; then `search` becomes "Item 1", `rows` the one row "Item 1" and `busy` false |
  | `status` becomes `'loading'`; then `search` becomes "Item 1", `rows` the one row "Item 1" and `status` `'ready'` |

- Reason: the user may type on while the rows reload; focus that leaves the field would lose those keys (WCAG 2.4.3,
  3.2.2).
- Layer: real browser (Chromium, Firefox, WebKit): focus.
- Traces: PRD-B25, PRD-A1.

**FILT-68** axe MUST find no serious or critical violation with the search field shown.
- Examples (as A11Y-06, for the search field; the test runs every row, at scroll 0; an axe *incomplete* item is listed
  for the maintainer's manual contrast review and never counts as a pass):

  | State |
  |---|
  | "Search" empty |
  | `searchOnEnter`, with "Press Enter to apply." |
  | paste "a", U+0001 and 300 times "x", with `maxLength` 255: both messages, `aria-invalid="true"` |

- Reason: an automated check catches regressions in the field's name, description and contrast (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B25, PRD-A1.

## 12. Columns: hiding and the column chooser (COL, milestone 5)

These statements add `columnState`, the application's column state, `{ hidden }` with `hidden` a list of column ids
(later statements of this section add the order and the widths to it), and `oncolumnstate(next)`, called with the
whole next column state (PRD-B10). A column listed in `hidden` is hidden; every other given column is shown. The
column chooser is a dialog opened by the button "Columns"; like the filter dialog it is a popover in the top layer,
so every statement that opens it is tested in a real browser, in Chromium, Firefox and WebKit. The chooser's markup
follows the button "Columns" in document order. In the examples the columns are Name (id `name`), Code (id `code`)
and Date (id `date`), in that order, all three sortable, with no filter unless the example gives one, `onsort` and
`oncolumnstate` passed, and the table short enough that the region is not a Tab stop (A11Y-12).

**COL-01** The table MUST show exactly the given columns that are not in `columnState.hidden`, in the order of COL-09.
- Examples (the test runs every row; the header cells and the cells of each row):

  | `columnState.hidden` | Columns shown |
  |---|---|
  | none given | Name, Code, Date |
  | `['code']` | Name, Date |
  | `['name', 'date']` | Code |
  | `['name', 'code', 'date']` | Name, Code, Date (a list naming every given column hides none, COL-25) |

- Reason: the application owns the column choice and stores it as a preference (PRD-B10, PRD-B2).
- Layer: component.
- Traces: PRD-B10, PRD-B2.

**COL-24** The button "Columns" MUST be shown exactly while `oncolumnstate` is given and the alert does not show.
- Examples (the test runs every row):

  | `oncolumnstate` | Buttons "Columns" |
  |---|---|
  | given | one |
  | not given | none |
  | given, with `filters` naming a column that is not configured (the alert of RND-05) | none |

- Reason: the chooser is offered only where the application stores the choice (PRD-B10, PRD-B2); it lists the
  table's columns, which the alert replaces, as the search field goes with the alert (FILT-40).
- Layer: component.
- Traces: PRD-B10.

**COL-29** "Columns" MUST come after the controls of FILT-31 and before the `panels` snippet and the region, in
document order.
- Example: Code sortable, `onreset` given, the `panels` snippet a block holding the button "Apply search": in
  document order "Reset table", then "Columns", then "Apply search", then the region.
- Reason: the view control follows the controls that narrow and reset the rows, all before the table (WCAG 1.3.2).
- Layer: component.
- Traces: PRD-B10, PRD-A3.

**COL-26** A press on "Columns" MUST open one dialog named "Columns" and move focus to its first field.
- Examples (the test runs every row): press "Columns": one element with role `dialog` and name "Columns" is open,
  "Columns" has `aria-expanded="true"`, and focus is on the checkbox "Name"; with `many` 8 (COL-44), focus is on
  "Find columns", as FILT-12's on "Find Kind options".
- Reason: a screen reader says where the user is, and keyboard users land where they act (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-A1, PRD-A10.

**COL-27** The column chooser MUST close as a filter dialog closes (FILT-07, FILT-19, FILT-20, FILT-21, FILT-06,
FILT-63).
- Examples (the test runs every row; "Columns" pressed first; afterwards no dialog named "Columns" is open and
  "Columns" has `aria-expanded="false"`):

  | Then | Focus after it |
  |---|---|
  | press Escape | "Columns" |
  | press on the text of a body cell | not in the dialog and not on "Columns" |
  | press Tab from the last control in the dialog (the checkbox "Date"; with the move buttons of COL-08 "More actions Date") | "Name", the next control |
  | press "Filter Name" (Name with a text filter) | "Filter Name text", in the open "Name filter" |
  | press "Columns" again | "Columns" |
  | Shift+Tab from "Name" to "Columns", press Enter | "Columns" |
  | Shift+Tab from "Name" to "Columns", press Space | "Columns" |

  Shift+Tab from the checkbox "Name" moves focus to "Columns" and leaves the chooser open, as FILT-21 states for a
  filter dialog.

- Reason: the chooser behaves like the table's other dialogs, so the user learns one way to leave them (PRD-B10,
  PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-A1.

**COL-28** An Escape that closes the column chooser MUST NOT reach a `keydown` listener the application has on
`document`, and every other Escape MUST reach it, as FILT-36 states for a filter dialog.
- Examples (the test runs every row; the application's listener as in FILT-36):

  | Escape pressed | Chooser | Escapes the listener counts |
  |---|---|---|
  | on the checkbox "Name", the chooser open | closes | 0 |
  | after a mouse press on the checkbox "Date" in the open chooser | closes | 0 |
  | on "Columns" after Shift+Tab from the checkbox "Name", the chooser open | closes | 0 |
  | on "Columns", the chooser closed | - | 1 |

- Reason: PRD-B19's Escape rule, for the chooser.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B19, PRD-B10.

**COL-40** The open column chooser MUST lie under "Columns" with its inline-end edge at the button's where the viewport
has room for it, and be shown whole and next to the button where it has not, and it MUST have the filter dialog's look
(THEME-52). Its entries are laid out as COL-42 states.
- Examples (the columns page; the test runs every row; positions within 1 px; "whole" is FILT-34's check of the four
  edges and "next to" FILT-69's; "inset" means the page's `main` element given a padding of 100 px at its inline end
  through the CSSOM, so "Columns" ends 100 px before the viewport's edge):

  | Viewport | Page | The open chooser |
  |---|---|---|
  | 1280 by 800, 320 by 700 | as served | its top edge at the button's bottom edge, its right edge at the button's right edge, whole |
  | 1280 by 800 | inset | the same |
  | 1280 by 800 | inset, `dir="rtl"` on the page's `html` element | its top edge at the button's bottom edge, its left edge at the button's left edge, whole |
  | 320 by 700 | inset | next to the button, whole |
  | 1280 by 800 | as served | its `box-sizing`, `padding-*`, `border-*-width`, `border-*-style`, `border-*-color`, `border-*-radius`, `box-shadow`, `background-color` and `color` equal those of the open "Name filter" on the same page |
  | 320 by 700 | with `widths` `{}`, the page's 1000 columns (`?many`) | whole, its content scrolling inside it |

  The placement rows run also with `widths` `{}`. At 320 by 700 inset, the chooser is wider than the room before the
  button's end, so it takes FILT-69's fallbacks. A browser below anchor positioning centres it as FILT-69 states, with
  FILT-69's stated limits.
- Reason: "Columns" sits at the end of the line above the table (THEME-60), so a chooser that opens from the button's
  start runs past the viewport and its fallback leaves it at the viewport's edge, away from a button that is not
  (MEASURED 2026-12-05: 100 px apart at 1280 wide, inset, in all three engines). The look is the one the owner
  approved on the mock of PRD-T17 (#452): one dialog look for the table.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-T17, PRD-A1.

**COL-41** A chooser entry with a move or width button beyond "Move earlier" and "Move later" MUST hold the button
"More actions", named by its words and the column's label, with `aria-expanded`. A press on it MUST open the entry's
line holding those buttons (COL-08's "Move to start" and "Move to end", then COL-32's "Narrower" and "Wider"), set
`aria-expanded="true"` and `aria-controls` to that line's id, close any other entry's line, and leave focus on the
pressed button; a press on the open one closes its line. A closed "More actions" has `aria-expanded="false"` and no
`aria-controls`. The open line stays open on its column's entry across a move, focus on the pressed button (COL-11),
and a chooser opened again shows every line closed. An entry whose line can no longer hold a button (its column made
`sticky` while the columns are not resizable, or the columns made not resizable while it is `sticky`) has its line
closed, and focus that was on its buttons goes to the dialog.
- Examples (the test runs every row; the columns page unless named; "Columns" pressed first):

  | Page | Steps | Then |
  |---|---|---|
  | as served | none | "More actions Name", "More actions Code" and "More actions Date" each `aria-expanded="false"` with no `aria-controls`; no button "Move to start Code" |
  | as served | press "More actions Code" | its `aria-expanded="true"`; the element its `aria-controls` names holds "Move to start Code" and "Move to end Code", in that order; focus on "More actions Code" |
  | with `widths` `{}` | press "More actions Code" | that line holds "Move to start Code", "Move to end Code", "Narrower Code" and "Wider Code", in that order |
  | as served | press "More actions Code", then "More actions Date" | Code's line gone and its button `aria-expanded="false"`; Date's line open |
  | as served | press "More actions Code" twice | no line open; focus on "More actions Code" |
  | as served | press "More actions Code", then "Move to end Code" | Code's entry last, its line open, focus on "Move to end Code" |
  | as served | press "More actions Code", then Escape (the chooser closes), then "Columns" | no line open |
  | sticky (Name and Code `sticky`) | none | no button "More actions Name" or "More actions Code"; "More actions Date" there |
  | sticky (Name and Code `sticky`), its columns resizable | press "More actions Name" | that line holds only "Narrower Name" and "Wider Name" |
  | sticky (Name and Code `sticky`), not resizable | press "More actions Date", then make Date `sticky` | no "More actions Date" and no open line; focus on the dialog |
  | sticky (Name and Code `sticky`), its columns resizable | press "More actions Name", then make the columns not resizable | no "More actions Name" and no open line; focus on the dialog |

  Tab order (WCAG 2.4.3), with `widths` `{}`: from Code's box, Tab reaches "Move earlier Code", "Move later Code" and
  "More actions Code"; with Code's line open, then "Move to start Code", "Move to end Code", "Narrower Code" and
  "Wider Code".

- Reason: the rarer actions leave the entry's line, as the column panels of Material React Table, AG Grid, MUI X and
  shadcn-style tables show a column as one line of controls (the advisor's survey, #816), while the moves stay
  reachable by keyboard and a single pointer (WCAG 2.5.7, COL-08). A disclosure button, not a nested popover: an
  `aria-expanded` on a `popovertarget` button is being retired from HTML-AAM (#753). One line open keeps the list
  short; WebKit gives a pressed button no focus, so the press focuses it (as COL-10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-B11, PRD-B12, PRD-B32, PRD-A1.

**COL-42** In each entry of the open column chooser, its box, its label and those of "Move earlier", "Move later" and
"More actions" it holds (COL-08, COL-41) MUST lie on one line in that reading order, and the buttons of the line "More
actions" opens on a line below it in reading order, the last button of each line with its inline-end edge at the
inline-end edge of the dialog's content box, with every entry's line closed and with one open; opening an entry's line
MUST move nothing above that line.
- Examples (the columns page; the test runs every row; positions within 1 px; "on one line" means the box's, the
  label text's and each button's vertical centres within 1 px of each other; the content box is the dialog's border
  box less its border and padding):

  | Viewport | Page | Then |
  |---|---|---|
  | 1280 by 800, 320 by 700 | as served, every line closed | in each entry: the box, the label, "Move earlier", "Move later", "More actions" on one line, in reading order; each line's last button at the content box's inline end |
  | 1280 by 800, 320 by 700 | as served, Code's line open | the same, and Code's open line below "More actions Code", its last button at the content box's inline end |
  | 320 by 700 | with `widths` `{}`, Code's line open | the same, with the four buttons of Code's line |
  | 1280 by 800 | as served | press "More actions Code": every box, label and button above Code's open line at the place it had before |
  | 1280 by 800 | `dir="rtl"` on the page's `html` element | the rows above mirrored: reading order from the right, each line's last button at the content box's left edge |
  | 320 by 700 | Code's label made "Code of the item as the supplier writes it on the delivery note, SupplierItemCodeOnTheDeliveryNote" | Code's label text on more than one line, within its place between the box and "Move earlier Code", its long word broken; the box and the three buttons on one line, each button 24 by 24; the dialog's `scrollWidth` at most its `clientWidth` (WCAG 1.4.10) |

- Reason: the entry reads as the controls of its column in order, the step buttons and the rarer actions at the edge
  the eye returns to (the owner's call on #816, 2026-12-10); an opened line pushes down only what follows it, so the
  control under the pointer stays put. One line per entry keeps a long list short, as those panels do; icon buttons
  (COL-43) leave the label the room. A label longer than the room left wraps within its own place. The CSS values
  that draw it (gaps, glyph shapes) are left to the look, which the owner judges in the release preview; the
  targets' size is A11Y-39's and COL-43's.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-T17, PRD-A1.

**COL-43** Each button of a chooser entry and of the line its "More actions" opens (COL-08, COL-32, COL-41) MUST show
a glyph and no words, its words and the column's label being only its accessible name, and MUST have a `title` equal
to that name. Its box MUST be 24 by 24 CSS px with its glyph centred. While it can act, its glyph MUST be muted, at a
contrast of at least 3 against the dialog, and full while the pointer is over it (on a device that can hover) or it
has focus; its border MUST be transparent but then, and while it is "More actions" with `aria-expanded="true"`. A
button with `aria-disabled="true"` (COL-10, COL-32) MUST have the disabled colour, its glyph at half opacity and the
button at full, and a transparent border, under the pointer and with focus too.
- Examples (the columns page with `widths` `{}`, "Columns" pressed, then "More actions Code", so Code's entry shows
  seven buttons; the test runs every row; "muted" and "full" as COL-13 defines them, full being the dialog's text
  colour; "disabled colour" is `GrayText` by THEME-52's reference element, or `--sdt-control-disabled` where it is
  set; "control border" is `--sdt-control-border` where it is set, else the mix of SORT-29, as a `border-color`):

  | Case | Check |
  |---|---|
  | each of Code's seven buttons | it holds one `svg` with `aria-hidden="true"` and `focusable="false"`; each of its text nodes lies in an element clipped to at most 1 by 1 CSS px; its accessible name is its words and "Code" ("Move earlier Code"), and its `title` that same string |
  | each of Code's seven buttons | its box is 24 by 24 CSS px; its `svg`'s centre is within 1 px of the button's (THEME-16 checks the box on every host page) |
  | "Move later Code" and "Move to end Code", focus on the dialog, the pointer outside it, in the light and the dark `color-scheme` | the button's `color` is muted, its contrast against the dialog's `background-color` at least 3; its `border-color` transparent |
  | "More actions Code", focus on the dialog, the pointer outside it | its `color` is muted; its `border-color` is the control border |
  | the pointer over "Move later Code" | its `color` is full, its `border-color` the control border |
  | Tab moving focus to "Move later Code" | the same |
  | on a device that cannot hover (`hasTouch`), the pointer over "Move later Code", focus on the dialog | its `color` is muted |
  | Code moved first ("Move to start Code" pressed): "Move to start Code" focused and `aria-disabled="true"`, the pointer over it | its `color` is the disabled colour, its `svg`'s `opacity` 0.5 and its own 1, its `border-color` transparent; "Move earlier Code" at rest the same |
  | `--sdt-control-border` set on the root element, focus on the dialog | "Move later Code"'s `color` is the token's value |
  | `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element, focus on the dialog | "Move later Code"'s `color` is `--sdt-control-muted`'s value; "More actions Code"'s `border-color`, and "Move later Code"'s under the pointer, is `--sdt-control-border`'s |
  | forced colours, under the bundled Chromium's emulation (`forcedColors: 'active'`), Code moved first, focus on the dialog | "Move earlier Code"'s `color` is `GrayText` and "Move later Code"'s is not; every one of Code's buttons has a `border-color` that is not transparent (forced colours paint the transparent border in a system colour, so each button shows its edge there) |

- Reason: a glyph per button keeps the entry on one line (COL-42), as the column panels of the advisor's survey (#816)
  draw their actions; the words stay the name for screen readers and speech input, and the `title` shows them to a
  pointer user who hovers, so no custom tooltip adds an Escape that would collide with the dialog's. Muted as the grip
  (COL-13), the buttons recede behind the labels until in use; the glyph is a graphical object, so it keeps 3:1 (WCAG
  1.4.11) at rest (MEASURED 2026-12-10 against the dialog's `Canvas`: 4.74 light in all three engines; dark 6.18 in
  Chromium, 5.82 in Firefox, 5.92 in WebKit). A button that cannot act takes the disabled colour that every step button
  has (PAGE-36) and its glyph at half opacity, since the muted and the disabled colours are near each other; the button
  keeps full opacity, so its focus outline is not dimmed; WCAG 1.4.11 does not apply to it. Its border stays transparent
  with focus, so a button that cannot act never looks as one that can; the engine's focus outline still shows where
  focus is. The border shows as a filter button's does (THEME-51). The open "More actions" keeps its border as its state
  beyond `aria-expanded`. Stated limits: the engines show a `title` neither on touch nor on keyboard focus, so those
  users have the glyph and the screen reader the name; whether a screen reader skips a description equal to the name is
  INFERRED, its check deferred with NVDA's to PRD-A5's milestone. In forced colours the glyph is the button's text
  colour at rest and with focus alike (MEASURED 2026-12-10: Firefox under a Windows contrast theme mixed the muted
  colour into a grey that focus changed, which A11Y-11's focus row caught) and the disabled one keeps `GrayText`; every
  button shows its border there, which is the mode's own repaint and stays.
- Layer: real browser (Chromium, Firefox, WebKit). The forced-colours row runs in the bundled Chromium only (A11Y-11's
  stated limits, as COL-13's).
- Traces: PRD-B10, PRD-B11, PRD-T17, PRD-A1, PRD-A2, PRD-A8.

**COL-02** The column chooser MUST hold one checkbox per given column, named by its label, in the columns' order,
checked exactly while the column is shown.
- Example: `hidden: ['code']`: the dialog holds the checkboxes "Name" (checked), "Code" (not checked) and "Date"
  (checked), in that order, and no other checkbox.
- Reason: the user sees and changes the choice in one place (PRD-B10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10.

**COL-05** A press on a checkbox of the chooser MUST emit `oncolumnstate` once with the whole next column state.
- Examples (the test runs every row; one press, as "emits once" defines it):

  | `columnState` | Press | `oncolumnstate` receives |
  |---|---|---|
  | `{ hidden: [] }` | "Code" | `{ hidden: ['code'] }` |
  | `{ hidden: ['code'] }` | "Code" | `{ hidden: [] }` |
  | `{ hidden: ['code'] }` | "Date" | `{ hidden: ['code', 'date'] }` |
  | `{ hidden: ['name', 'code', 'date'] }` | "Code" | `{ hidden: ['code'] }` |

  Keys of `columnState` other than `hidden`, and ids in `hidden` that name no given column, are passed on as given.
  While `hidden` names every given column the table hides none (COL-25), and the next state builds on that: every
  column shown, keeping only the ids that name no given column, so `{ hidden: ['name', 'gone', 'code', 'date'] }` and a
  press on "Code" give `{ hidden: ['gone', 'code'] }`.
- Reason: the application stores the whole state as it is and never merges partial changes (PRD-B2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-B2.

**COL-06** A press on a checkbox of the chooser MUST change nothing on screen until `columnState` changes.
- Example: `hidden: []`, an `oncolumnstate` that changes nothing; press "Code": Code is still shown and the checkbox
  "Code" is checked again.
- Reason: the application's state is the only source of truth, so the screen never shows a choice not taken
  (PRD-B2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-B2.

**COL-03** The chooser MUST NOT let the last shown column be hidden.
- Example: `hidden: ['code', 'date']`: the checkbox "Name" is checked and has `aria-disabled="true"`; a press on it
  calls no callback, and it stays checked and focusable.
- Reason: a table with no column has nothing to show the rows by (PRD-B10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10.

**COL-04** Hiding or showing a column MUST keep the sort order and the filters, and emit nothing but the chooser's
`oncolumnstate`.
- Example: Code with a text filter; the order `[code asc]` and Code's text "x1" apply; `columnState` changes to
  `{ hidden: ['code'] }`:
  no callback is called; the summary of SORT-08 and the badge of FILT-23 show both.
- Reason: a view change must not cost a query or drop the user's criteria (PRD-B10).
- Layer: component.
- Traces: PRD-B10, PRD-B2.

**SORT-07** The ranks of the shown sorted columns MUST count the hidden sorted columns.
- Example: the order `[code asc, name asc]` with Code hidden: Name shows the rank mark "2", and the description of
  "Name" starts "sorted ascending, priority 2".
- Reason: hiding is a view change, not a sort change; renumbering would misstate the order the server applies
  (PRD-B5).
- Layer: component.
- Traces: PRD-B5, PRD-B10.

**SORT-26** A sort press with Shift MUST keep every hidden column at its place in the order.
- Examples (the test runs every row; Code hidden):

  | Order before | Press | `onsort` receives |
  |---|---|---|
  | `[code asc, name asc]` | Shift and "Name" | `[code asc, name desc]` |
  | `[code asc]` | Shift and "Date" | `[code asc, date asc]` |

- Reason: a hidden column keeps its place (PRD-B4), so the server keeps ordering by it.
- Layer: component.
- Traces: PRD-B4, PRD-B10.

**SORT-27** A sort press without Shift MUST emit the order of SORT-01 also while columns in the order are hidden.
- Example: the order `[code asc]` with Code hidden; press "Name": `onsort([name asc])`.
- Reason: a press without Shift starts a new order for every column alike (SORT-01); the summary of SORT-08 showed the
  hidden sort before the press, so the user saw what the press replaces (PRD-B4).
- Layer: component.
- Traces: PRD-B4, PRD-B10.

**SORT-08** While a column in the order is hidden, the table MUST state the whole order in words, marking each hidden
column, before the region.
- Examples (the test runs every row):

  | Order, hidden | Text before the region |
  |---|---|
  | `[code asc, name desc]`, Code hidden | "Sort: Code (hidden column) ascending, then Name descending" |
  | `[code asc, name desc]`, nothing hidden | no text starting "Sort:" |
  | `[code asc, name desc]`, Code hidden, `messages.hiddenColumn` giving "Code (ausgeblendet)" | "Sort: Code (ausgeblendet) ascending, then Name descending" |

  `sortSummary` is called with `{ entries }`: here `{ id: 'code', direction: 'asc', label: 'Code', displayLabel:
  'Code (hidden column)', hidden: true }`, then `{ id: 'name', direction: 'desc', label: 'Name', displayLabel: 'Name',
  hidden: false }`.

- Reason: with the lead hidden no header carries `aria-sort`, so nothing else says how the rows are ordered (PRD-B5).
- Layer: component.
- Traces: PRD-B5, PRD-A2.

**A11Y-35** While the column leading the order is hidden, no header MUST carry `aria-sort`.
- Example: the order `[code asc, name desc]` with Code hidden: neither Name's nor Date's header has `aria-sort`.
- Reason: `aria-sort` on Name would announce Name as the lead of the order, which is false; SORT-08 states the order
  instead (PRD-A2).
- Layer: component.
- Traces: PRD-A2, PRD-B5.

**FILT-23** The badges of hidden columns MUST come after all other badges, each marked "(hidden column)".
- Example: Name and Code with text filters; Name's text "Beta" and Code's text "x1" apply, Code hidden: the badges "Name: contains “Beta”", then "Code
  (hidden column): contains “x1”".
- Reason: a filter on a column the user cannot see still narrows the rows, so it must stay visible and removable
  (PRD-B8, PRD-B10).
- Layer: component.
- Traces: PRD-B8, PRD-B10.

**FILT-50** After the badge of a hidden column is pressed, focus MUST move to the region.
- Example: Code with a text filter, hidden, its text "x1" applies; focus its badge and press Enter; then `filters`
  holds no filter: focus is on the region. The region takes focus by script also while it is not a Tab stop, and
  Tab from it reaches the table's first control.
- Reason: the hidden column has no filter button to return to, and focus must not fall to the page body (WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B8, PRD-A3.

**FILT-51** "Clear column filters" MUST be shown while a filter applies only on a hidden column.
- Example: Code with a text filter, hidden, its text "x1" applies and no other filter: "Clear column filters" is
  shown.
- Reason: the hidden filter still narrows the rows (PRD-B8).
- Layer: component.
- Traces: PRD-B8, PRD-B10.

**COL-25** For invalid column state the table MUST render the alert of RND-05 and write the console line of RND-17 for
the code the examples below list.
- Examples (as RND-05, for the column state; the test runs every row and every value or alternative in it: one element
  with `role="alert"` holding `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `columnState.hidden` is not a list | `columnStateInvalid` | "The column state is not valid." |
  | `columnState` is given and is not an object | `columnStateInvalid` | "The column state is not valid." |
  | `columnState.order` is given and is not a list | `columnStateInvalid` | "The column state is not valid." |
  | `columnState.widths` is given and is not an object | `columnStateInvalid` | "The column state is not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15 and FILT-32 first, in that order,
  then this table's. Content that no longer fits the given columns is no fault: an id in `hidden` that names no given
  column, or a column named twice, hides nothing more, and a `hidden` that names every given column hides none, so
  the table shows every column, writes no console line, and the chooser starts from every column shown (COL-05).
- Reason: a wrong shape (not an object, not a list) is the developer's error, and a column state the table cannot
  read is a wrong table (PRD-B16). Content that no longer fits the given columns is normalised instead, because a
  stored preference outlives a release: an unknown id, a duplicate, every column hidden (a release removed the one
  column the user kept, and the alert would leave no way back, since "Columns" goes with it, COL-24), and by the same
  rule an `order` or `widths` entry for a column that is gone, or an `order` that misses a given column. `hidden` is a
  view preference, not access control: a column a user must not see is left out of `columns`.
- Layer: component.
- Traces: PRD-B16, PRD-B10, PRD-B11, PRD-B12.

**COL-23** Every fixed word of the columns MUST come from a prop with an English default.
- Examples (as RND-06, for the column words; the test runs every row in the set-up of its "Shown by" statement):

  | Message | English default | Shown by |
  |---|---|---|
  | `columns` | "Columns", the button and its dialog | COL-24, COL-26 |
  | `findColumns` | "Find columns" | COL-44 |
  | `noColumns` | "No columns match." | COL-46 |
  | `hiddenColumn` (a function of the label) | "Code (hidden column)" for "Code" | FILT-23, SORT-08 |
  | `sortSummary` (a function of `{ entries }`, the order's entries, the lead first, each `{ id, direction, label, displayLabel, hidden }`) | "Sort: Code (hidden column) ascending, then Name descending" | SORT-08 |

  An entry's `label` is the column's label as given and its `displayLabel` the label as the table writes the column,
  `hiddenColumn(label)` while it is hidden; the default `sortSummary` writes `displayLabel`, so a reworded
  `hiddenColumn` reads the same in the summary as in the badges. The badge words `badgeText` and `badgeOptions` receive
  a hidden column's label as `hiddenColumn` gives it (FILT-23).

- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: real browser (Chromium, Firefox, WebKit), since the dialog's name is among the words.
- Traces: PRD-I1.

### The chooser's find field (#827)

In these statements `many` is the number of columns "Extra 1", "Extra 2", ... (ids `extra-1`, `extra-2`, ...), with
no sort or filter, given after Date, so `many` 8 gives 11 columns: Name, Code, Date and Extra 1 to Extra 8.

**COL-44** The column chooser MUST show the find field "Find columns" above its first entry exactly while it lists
more than 10 entries, one per given column (COL-02), those of hidden columns included.
- Examples (the test runs every row; press "Columns"):

  | Columns | Find field |
  |---|---|
  | Name, Code and Date | none |
  | `many` 7: 10 columns | none |
  | `many` 8: 11 columns | "Find columns", before the checkbox "Name" in document order |
  | `many` 8, `hidden` `['code', 'date', 'extra-1']` | "Find columns": a hidden column's entry counts |

- Reason: a long list needs a way to reach an entry and a short one needs none, as for a filter's options (FILT-52);
  the count is FILT-52's (the owner's direction on #816, 2026-12-10: "a find field above the list from the same column
  count as FILT-52"). It counts the entries the chooser lists, so the field does not come and go as boxes are pressed
  (agreed with the advisor, 2026-12-10). Practice: MUI X's columns panel and AG Grid's columns tool panel offer a
  column search (FETCHED 2026-12-10); neither page states a count.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-A1.

**COL-45** Typing in the chooser's find field MUST narrow the entries shown to those whose column label contains the
text, ignoring case, an entry's open line (COL-41) shown with it, and MUST NOT emit anything, change a box, the order
or the open line; the text MUST be dropped when the chooser closes, and MUST hide no entry while the field is not
shown (the columns dropping to 10 with the chooser open). Every box, move and width button acts on all columns: a move
goes to the place of COL-08 in the whole order and is announced with the position among all of them (COL-12).
- Examples (the test runs every row; `many` 8; press "Columns", then the steps; "Find columns" holds the text):

  | Steps | Entries shown | Also |
  |---|---|---|
  | type "extra 1" | Extra 1 only | no callback called |
  | type "NAME" | Name only | no callback called |
  | type "a" | all but Code | no callback called |
  | press the checkbox "Code" (Code hidden, the state follows); type "a", then clear the field | all 11, Code's box unchecked | one `oncolumnstate` call, the press's |
  | press "More actions Code", type "name", then clear the field | Name only, Code's line gone with its entry; then all 11, Code's line open ("More actions Code" has `aria-expanded="true"`, "Move to start Code" shown) | no callback called after the press |
  | type "extra 1", press Escape, press "Columns" | all 11, and the field is empty | no callback called |
  | type "date", press the checkbox "Date" (the state follows) | Date only, its box unchecked | one `oncolumnstate` call: `{ hidden: ['date'] }` |
  | type "extra 1", press "Move earlier Extra 1" (the state follows) | Extra 1 only | one `oncolumnstate` call whose `order` begins `['name', 'code', 'extra-1', 'date', 'extra-2']`; the status region holds "Extra 1 moved to position 3 of 11"; focus is on "Move earlier Extra 1" |

  In the last row "Move earlier Extra 1" has no `aria-disabled` before the press: Extra 1 is the first entry shown but
  the fourth column.
- Reason: the field helps the user reach an entry; it is no view of its own, and its text goes with the chooser, as a
  filter's find field (FILT-18). A move among the shown entries only would jump several places in the real order, so
  moves keep the whole order; a step past an entry the text hides changes nothing on screen, which is not a defect: the
  announcement gives the real position, and focus stays on the button (COL-11) (agreed with the advisor, 2026-12-10).
- Layer: real browser (Chromium, Firefox, WebKit); the columns dropping to 10 with text typed by component test, as the
  test page cannot change its columns while the chooser is open.
- Traces: PRD-B10, PRD-B11, PRD-A1.

**COL-46** While the chooser's find field matches no entry, the chooser MUST say so in a status message: the text "No
columns match." inside an element with role `status` that is in the chooser whenever the field is, and is empty while
an entry is shown. axe MUST find no serious or critical violation in the chooser with the field shown.
- Examples (the test runs every row; `many` 8; press "Columns", then the steps):

  | Steps | The chooser's element with role `status` |
  |---|---|
  | none | there, empty |
  | type "a" | there, empty (entries shown) |
  | type "xyz" | the same element, holding "No columns match."; no entry shown |
  | type "xyz", then clear the field | the same element, empty |
  | type "xyz"; axe on the page (an *incomplete* item is listed for the maintainer's review, as A11Y-06) | no serious or critical violation |

  With Name, Code and Date the chooser holds no element with role `status`.
- Reason: as FILT-64: a search that returns nothing is a status message (WCAG 2.2 SC 4.1.3), in an element there before
  its text, so a screen-reader user typing in the field learns the list is empty without leaving it. No other
  statement opens the chooser under axe; the row checks the field's name and the status together. Limit: as FILT-64's.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B10, PRD-A1, PRD-A4.

### Column order: the chooser's move buttons and their announcement (milestone 5)

These statements add `order` to `columnState`: a list of column ids, the display order (PRD-B11 (a)). The drag grip
of PRD-B11 (b) states its own statements below. The examples are those of section 12.

**COL-09** The columns that are not `sticky` MUST appear in the order of `columnState.order`, after the sticky ones
(section 14), given columns it does not name following in their given order, and the chooser MUST list them in the
same order.
- Examples (the test runs every row; the header cells, the cells of each row and the chooser's checkboxes):

  | `columnState.order` | Order shown |
  |---|---|
  | not given | Name, Code, Date |
  | `['date', 'name', 'code']` | Date, Name, Code |
  | `['code']` | Code, Name, Date |
  | `['gone', 'date']` | Date, Name, Code |

  An id that names no given column, or a column named twice after its first place, is no fault and changes nothing
  (as for `hidden`, COL-25).
- Reason: the order is the application's state (PRD-B11); a stored order outlives a release that adds or removes a
  column.
- Layer: real browser (Chromium, Firefox, WebKit), since the chooser is among the checks.
- Traces: PRD-B11, PRD-B2.

**COL-08** The chooser entry of each column that is not `sticky` (section 14) MUST hold the buttons "Move earlier" and
"Move later", in that order, and in the line its "More actions" opens (COL-41) "Move to start" and "Move to end", in
that order, each named by its words and the column's label, and a press MUST emit `oncolumnstate` once with the whole
next state. "Move to start" puts the column first among the columns that are not `sticky` and "Move to end" last, the
others keeping their order.
- Examples (the test runs every row; `order` not given; one press, as "emits once" defines it):

  | Press | `oncolumnstate` receives |
  |---|---|
  | "Move later Name" | `{ hidden: [], order: ['code', 'name', 'date'] }` |
  | "Move earlier Date" | `{ hidden: [], order: ['name', 'date', 'code'] }` |
  | "Move to start Date" | `{ hidden: [], order: ['date', 'name', 'code'] }` |
  | "Move to end Name" | `{ hidden: [], order: ['code', 'date', 'name'] }` |
  | Code hidden; "Move to end Name" | `{ hidden: ['code'], order: ['code', 'date', 'name'] }` |

  `order` in the emitted state lists every given column once, in the order shown, and no other id: with `order`
  `['gone', 'date']`, "Move later Date" emits `order: ['name', 'date', 'code']`. The name of each button is its words
  followed by the label, so words that show stay in the name (WCAG 2.5.3).
- Reason: the keyboard and single-pointer way to reorder (PRD-B11 (a), WCAG 2.5.7), so the grip's drag (COL-14) has
  both (PRD-A7); one press is one change. "Move to start" and "Move to end" make a far move one press where the step
  buttons take one per position, 29 from the last place to the first in a 30-column table (PRD-B32); MUI X moves a
  column to the start or end with Alt+Home and Alt+End (FETCHED 2026-12-10, #460), which PRD-B11 rules out as a
  modifier key, so they are buttons of the chooser. They wait behind "More actions" with the widths (COL-41), so a
  movable entry has four Tab stops (box, "Move earlier", "Move later", "More actions") with or without resizable
  columns, where it had five and seven.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-B32, PRD-B2, PRD-A1, PRD-A7.

**COL-10** "Move to start" and "Move earlier" of the first column that is not `sticky`, and "Move later" and "Move to
end" of the last, MUST be `aria-disabled="true"`, and a press on any of them MUST emit nothing and leave focus on it.
- Example: `order` not given: "Move to start Name", "Move earlier Name", "Move later Date" and "Move to end Date" have
  `aria-disabled="true"`, and no other move button has; a press on each of the four calls no callback, and focus stays
  on the pressed button.
- Reason: a move that cannot happen does nothing, and a disabled control that dropped focus would lose the user's
  place (as PAGE-05 for the pager).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-A1.

**COL-11** After a move, focus MUST stay on the pressed button of the moved column.
- Example: focus "Move later Name" and press Enter; `columnState` becomes `{ hidden: [], order: ['code', 'name',
  'date'] }`: focus is on "Move later Name", now in the second entry; press Enter again and the next state: Name is
  last, and focus stays on "Move later Name", now `aria-disabled`. Second example: focus "Move to end Name" and press
  Enter; `columnState` becomes `{ hidden: [], order: ['code', 'date', 'name'] }`: focus is on "Move to end Name", now in
  the last entry, whose line stays open (COL-41), and `aria-disabled`.
- Reason: the keyboard user moves a column step by step without hunting for the button again (PRD-B2's pending focus
  target).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-A3.

**COL-12** A move MUST be announced once in the status region, with the column's label and its new position among
all given columns, when the first `columnState` after the press shows that move, and at no other time.
- Examples (the test runs every row; the status region of A11Y-14; "added" counts, as in the slow-load announcements
  of section 3, the records that put in the words of the last column):

  | Steps | Status region holds | Added |
  |---|---|---|
  | press "Move later Name"; `columnState` becomes the emitted state | "Name moved to position 2 of 3" | 1 |
  | press "Move later Name"; `columnState` stays as it was | no move words | 0 |
  | press "Move later Name", the state follows; press "Move later Name", the state follows | "Name moved to position 3 of 3", and not "position 2 of 3" | 1 |
  | press "Move to start Date"; `columnState` becomes the emitted state | "Date moved to position 1 of 3" | 1 |
  | no press; the application sets `order` to `['code', 'name', 'date']` | no move words | 0 |
  | `status 'loading'`, at 6000 ms press "Move later Name", the state follows | "Still loading" and "Name moved to position 2 of 3", each in its own element | 1 |

  The move words sit in their own element of the status region, beside the words of A11Y-20 and A11Y-26, and replace
  only the move words before them. That element takes no room on screen: its box is no wider and no higher than 1 px
  (as the caption's, A11Y-13), since the chooser's list shows the move and words left beside the table would describe
  a move long past.
- Reason: a screen-reader user hears the result of each move (PRD-A4: "each column move announced"); announcing
  before the state follows, or on a change the user did not make, would describe a move that did not happen.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A4, PRD-B11.

**COL-30** Every fixed word of the column order MUST come from a prop with an English default.
- Examples (as COL-23, for the order words):

  | Message | English default | Shown by |
  |---|---|---|
  | `moveEarlier` | "Move earlier" | COL-08 |
  | `moveLater` | "Move later" | COL-08 |
  | `moveToStart` | "Move to start" | COL-08 |
  | `moveToEnd` | "Move to end" | COL-08 |
  | `columnMore` | "More actions" | COL-41 |
  | `columnMoved` (a function of `{ label, position, count }`) | "Name moved to position 2 of 3"; "Name moved to position 2 of 1,000" for a count of 1000 | COL-12 |

  The numbers go through `columnMoved`, which receives them. The 1000 case runs once more in a browser context with
  the locale `de-DE`: the test first asserts that `(1000).toLocaleString()` gives "1.000" there, and still expects
  "1,000".
- Reason: consumers translate and reword without forking the component (PRD-I1, PRD-I2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-I1, PRD-I2, PRD-B11.

**COL-38** The badges MUST follow the order of COL-09, the badges of hidden columns last (FILT-23).
- Example: Name and Date with text filters, Name's text "Beta" and Date's text "x1" apply, `columnState.order`
  `['date', 'name', 'code']`: the badge of Date, then the badge of Name. With Date hidden too: the badge of Name, then
  the badge of Date (hidden column).
- Reason: the badges follow the column order the user sees (FILT-31); a badge row that disagrees with the header row
  would be anomalous (PRD-B8, PRD-B11).
- Layer: component.
- Traces: PRD-B8, PRD-B11.

### Column order: the drag grip (milestone 5)

These statements state PRD-B11 (b). "Drag" means a press with the mouse on a grip, moves, and a release, driven by
the test runner's mouse in Chromium, Firefox and WebKit; a touch drag is stated in COL-19. The application's
`document` listener of COL-16 is added with no options (the bubble phase), as in FILT-36. The examples are those of
section 12, with each column's grip found as the Conventions say.

**COL-13** While `oncolumnstate` is given, the header cell of each column that is not `sticky` MUST hold a grip that
is at least 24 by 24 CSS px, not in the Tab order, hidden from assistive technology, and drawn in forced colours. Its
mark MUST be muted, at a contrast of at least 3 against the header, except while the pointer is over its header cell
(on a device that can hover) and while it holds a drag.
- Examples (the test runs every row; "muted" means the grip's `color`, which paints its mark, is the controls' muted
  colour of SORT-29; "full" means the grip's `color` equals its header cell's):

  | Case | Check |
  |---|---|
  | each of Name, Code and Date | its header cell holds one grip; its box is at least 24 by 24 CSS px; it has `aria-hidden="true"` |
  | each header with a grip, at the `density` `'normal'` and `'compact'`, each label on one line: Name and Date aligned start and Code aligned end, all sortable; and Name and Code not sortable, without filter, aligned start and again aligned end | the grip's centre is within 2 px of its sort button's, or of its label's, along the block axis (THEME-30 floats the grip in a column aligned center or end; its stated limit for a line taller than 24 px applies) |
  | Tab from the element before the table through the header row | never lands on a grip |
  | `oncolumnstate` not given | no header cell holds a grip |
  | forced colours | in every engine, Name's grip's mark is a border and the grip shows no background image, which forced colours would drop; under the bundled Chromium's forced-colours emulation (`forcedColors: 'active'`) Name's grip is drawn, as A11Y-11 defines it |
  | the pointer outside the table, in the light and the dark `color-scheme` | Name's grip is muted; its contrast against the header's background (the first opaque `background-color` from the header cell up, `Canvas` where none is) is at least 3 |
  | the pointer over Name's label | Name's grip is full, Code's muted |
  | a press and release on Name's grip with no move, the pointer then outside the table (the grip keeps the focus the press gave it, COL-16) | Name's grip is muted |
  | on a device that cannot hover (`hasTouch`), the pointer over Name's label | Name's grip is muted |
  | on a device that cannot hover (`hasTouch`), a drag of Name's grip moved over Date's header cell | Name's grip is full (a held grip keeps the pointer, so where the device can hover its header cell stays `:hover` and the row would not tell the drag apart) |
  | `--sdt-control-border` set on the root element, the pointer outside the table | Name's grip's `color` is the token's value |
  | `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element, the pointer outside the table | Name's grip's `color` is `--sdt-control-muted`'s value |

- Reason: a pointer target of 24 by 24 meets WCAG 2.5.8; the chooser's buttons are the keyboard and screen-reader way
  (COL-08), so the grip adds no stop and no name (PRD-B11 (b)). With no `oncolumnstate` there is nothing to emit, so a
  grip would do nothing (as the button "Columns", COL-24). A grip drawn by a background alone would vanish for users of
  high-contrast modes (PRD-A8). Muted, the grip recedes behind the label until it is in use, as the owner approved on
  the mock of PRD-T17 (#452); its mark is a graphical object, so the controls' muted colour keeps 3:1 against the
  header (WCAG 1.4.11, section 4.3) and needs no exception. A device that cannot hover shows the grip muted. Focus does not
  make it full: the grip is no Tab stop, so it has focus only from a press, which leaves it focused after the release.
- Layer: real browser (Chromium, Firefox, WebKit). The rendered forced-colours check runs in the bundled Chromium only
  (A11Y-11's stated limits); headed branded Chrome and Edge leave the paint unchanged under emulation (record 012).
- Traces: PRD-B11, PRD-A1, PRD-T17.

**COL-14** A drag of a column's grip, released over another column that is neither `sticky` nor the box column (its
header cell or any of its cells), MUST emit
`oncolumnstate` once, on the release, with the dragged column in the place of the column it was released over.
- Examples (the test runs every row; `order` not given; no callback is called before the release):

  | Drag | `oncolumnstate` on release |
  |---|---|
  | Name's grip to Date's header cell | `{ hidden: [], order: ['code', 'date', 'name'] }`, once |
  | Date's grip to Name's header cell | `{ hidden: [], order: ['date', 'name', 'code'] }`, once |
  | Name's grip to a body cell of Date | `{ hidden: [], order: ['code', 'date', 'name'] }`, once |
  | Code hidden; Name's grip to Date's header cell | `{ hidden: ['code'], order: ['code', 'date', 'name'] }`, once |
  | Name's grip, released over Name's own header cell | no call |
  | Name's grip, released below the table; then the mouse moves over Date's header cell and clicks there | no `oncolumnstate` call |
  | `?many`, Name's grip, released past the region's inline end (COL-47) | no call |

  The pointer moves at least 40 CSS px between the press and the release, in steps of 10 px. The order of the other
  columns, hidden ones included, stays as it was. A release outside the table ends the drag: the pointer is captured
  by the grip, so the release is seen wherever it happens.
- Reason: one drop is one change; per-move emits would flood the application (PRD-B11 (b), PRD-B2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-B2.

**COL-20** The component MUST offer no control that resets the column order, the hidden columns or the widths.
- Example: `onreset` passed, the chooser open: its buttons "Move earlier Name" to "Move later Date" (COL-08) are found,
  and no button whose accessible name contains "reset column" (any case) is in the table or the chooser; a press on
  "Reset table" (FILT-30) calls `onreset` once, as "emits once" defines it, so `oncolumnstate` is not called.
- Reason: the column defaults are the application's; a reset is its intent, not the component's (PRD-B11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11.

**COL-15** A press on a header cell anywhere but its grip MUST keep its meaning, and a drag that starts there MUST NOT
reorder.
- Examples (the test runs every row):

  | Steps | Calls |
  |---|---|
  | press "Code" | `onsort([code asc])`, once |
  | press on "Code", move 40 px towards Date, release over Date's header cell | no `oncolumnstate` |

- Reason: a grip keeps sort and reorder apart, so a press on the header has one meaning (PRD-B11 (b)).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11.

**COL-16** Escape during a drag MUST end it with no emit, and MUST NOT reach a `keydown` listener the application has on
`document` or on an element around the table; an Escape with no drag MUST reach it.
- Examples (the test runs every row; the listener counts Escape key events; the listener around the table is added with
  `addEventListener` on the element that holds the table, as an application's own modal would listen):

  | Steps | `oncolumnstate` | Escapes the listener counts |
  |---|---|---|
  | press Name's grip, move over Date's header cell, press Escape, release there | no call | 0 |
  | as the row above, the listener on the element around the table | no call | 0 |
  | press Escape with focus on "Code", no drag | no call | 1 |
  | press Name's grip and release it with no move; focus is on Name's grip; press Escape | no call | 1 |

  A press on a grip leaves focus on that grip, which takes focus by script and is no Tab stop (COL-13), so the key
  goes to the grip during the drag; WebKit focuses an element from a pointer press handler too (MEASURED 2026-12-05,
  a probe page in the three engines). Stated limit: a listener added in the capture phase runs before the grip and
  sees the key; no handler on the grip can stop it.

- Reason: Escape is the way out of a drag (WCAG 2.5.2, PRD-B11 (b)), and an application that closes its own modal on
  Escape must not close it when the user only cancelled a drag (PRD-B19).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-B19.

**COL-17** A drag whose pointer is cancelled, or whose column goes during it, MUST end with no emit, and the next drag
MUST work.
- Examples (the test runs every row):

  | Steps | `oncolumnstate` |
  |---|---|
  | press Name's grip, move over Date's header cell; the pointer is cancelled (the test dispatches `pointercancel` on the grip for the pressed pointer's id); the mouse is released over Date | no call |
  | press Name's grip, move over Date's header cell; the application hides Name (`columnState` `{ hidden: ['name'] }`); the mouse is released over Date; then drag Date's grip to Code's header cell | once, `{ hidden: ['name'], order: ['name', 'date', 'code'] }`, on the second release |
  | press Name's grip, move over Date's header cell; the application hides Code (`columnState` `{ hidden: ['code'] }`); the mouse is moved over Date again, then released there | Name keeps its dragged mark (COL-39) after the move; once, `{ hidden: ['code'], order: ['code', 'date', 'name'] }` (another column going ends no drag) |

  A new `order` during the drag that moves the dragged column's header cell in the document ends the drag as a
  cancelled pointer does, and one that leaves the cell where it is keeps it (MEASURED 2026-12-05 in all three engines
  with the mouse; for a touch, INFERRED as in COL-31).
  The grip shares the separator's pointer drag: COL-31's reorder rows test that a moved cell loses its capture, and
  a component-layer row that a lost capture ends the grip's drag with no emit.
- Reason: a cancelled pointer is no drop (PRD-B11 (b)); a column the application removes mid-drag takes its grip and
  the grip's pointer capture with it, and a drag left open would refuse every later one.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11.

**COL-18** A drop MUST be announced as a move of the chooser is (COL-12).
- Examples (the test runs every row; `columnState` becomes the emitted state):

  | Drag | Status region holds, added once |
  |---|---|
  | Name's grip to Date's header cell | "Name moved to position 3 of 3" |
  | Date's grip to Name's header cell | "Date moved to position 1 of 3" |
- Reason: the drop is announced like a button move (PRD-B11 (b), PRD-A4).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A4, PRD-B11.

**COL-19** A drag MUST also work by touch: the grip MUST take touch drags for itself, and a touch drag MUST emit as
COL-14 says.
- Examples (the test runs every row):

  | Engine | Check |
  |---|---|
  | Chromium, Firefox, WebKit | the grip's computed `touch-action` is "none" |
  | the bundled Chromium | a trusted touch drag of Name's grip to Date's header cell, through the Chrome DevTools Protocol, emits `{ hidden: [], order: ['code', 'date', 'name'] }` once |

  Stated limit: a trusted touch drag is not tested in Firefox and WebKit, because no test runner drives one there
  (Playwright's touchscreen is "limited to emulating tap gestures", FETCHED 2026-11-19); the pointer path they share
  with the mouse is tested with the mouse (COL-14). The Chromium route through the Chrome DevTools Protocol drives
  one: `Input.dispatchTouchEvent` gives trusted pointer events of type "touch", the grip's pointer capture holds, and
  the release finds the element under it (MEASURED 2026-12-05, a probe page).
- Reason: PRD-B11 (b) asks that a drag works with pointer and touch; without `touch-action: none` the browser would
  scroll the page instead.
- Layer: real browser (Chromium, Firefox, WebKit; the drag row in the bundled Chromium only, for the reason above).
- Traces: PRD-B11.

**COL-39** During a drag of a grip, the dragged column's header cell MUST carry the source mark, and the header cell of
the column a release would place it at (COL-14) MUST carry the landing mark at the edge where it would land: its
inline-end edge when the column moves later, its inline-start edge when it moves earlier. While a header cell carries
the landing mark, the table MUST show the drop line: one line at that edge over the table's full height. The source
mark MUST frame its header cell with a dashed line in the controls' muted colour (SORT-29). Every end of the drag MUST
clear both marks and the line.
- Examples (the test runs every row; the marks are the classes `sdt-dragged`, `sdt-drop-end` and `sdt-drop-start` on a
  header cell and the line is the element `sdt-drop-line` in the table's region, all internal: not among PRD-K3's
  public classes, so a later drag image can replace them without a break; without the table's stylesheet no line is
  drawn, as no mark is; "drag" and the grips as in COL-14):

  | During the drag, before any release | Marks |
  |---|---|
  | Name's grip over Date's header cell | Name's header cell `sdt-dragged`; Date's `sdt-drop-end`; no other mark; no callback yet |
  | Date's grip over Name's header cell | Date's `sdt-dragged`; Name's `sdt-drop-start` |
  | Name's grip over a body cell of Date | as over Date's header cell |
  | Name's grip over Date's header cell, then back over its own | Name's `sdt-dragged`; no landing mark |
  | Name's grip below the table | Name's `sdt-dragged`; no landing mark |
  | `?many` (1000 columns, the region scrolls sideways), Name's grip over Extra 2's header cell, then the region scrolled by 400 px with the pointer still | the landing mark on the header cell now under the pointer, and not on Extra 2's |

  | The drag ends by | Marks and line after it |
  |---|---|
  | a release over Date's header cell | none |
  | a release below the table | none |
  | Escape (COL-16) | none |
  | a cancelled pointer (COL-17) | none |
  | Name hidden by the application during the drag (COL-17) | none |

  | Drawing, Name's grip over Date's header cell (`?footer`) | Check |
  |---|---|
  | the drop line | one line drawn by a 3 CSS px border, its centre within 1 px of Date's inline-end edge (its right edge, and its left edge under `dir="rtl"` on the page's `html` element), its top and height the table's within 1 px, the footer included |
  | Date's grip over Name's header cell | the line at Name's inline-start edge |
  | Name's grip over a body cell of Date, then over its footer cell | the line as over Date's header cell |
  | `?many`, Name's grip over Extra 2, then the region scrolled by 400 px with the pointer still | the line at the end edge of the header cell now under the pointer |
  | Date the last column, the table as wide as its region | the line's centre 1.5 px inside the table's end edge; the region's scroll size as before the drag |
  | the full page with a detail row open, Date's grip over Code | one line across the detail row, as tall as the table |
  | the full page (Name sticky), the region scrolled so Code's start edge lies under Name, Date's grip over Code's visible part | the line at Name's end edge, drawn |
  | `?stickyHeader`, the document scrolled so the header is stuck | the line spans the table and is drawn over the stuck header |
  | no colour token set | the line's colour is a body cell's text colour |
  | `--sdt-text`, `--sdt-control-muted` and `--sdt-control-border` set on the root element | the line's colour is `--sdt-text`'s value |
  | Name's header cell | its frame, the `::after` of `sdt-dragged`, is a 2 CSS px dashed border over the cell's box, its colour the controls' muted colour |
  | `--sdt-control-border` set on the root element | the frame's colour is the token's value |
  | `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element | the frame's colour is `--sdt-control-muted`'s value |
  | every header cell | its box equals its box before the drag, within 0.5 px |
  | the default colours, and the bundled Chromium's forced-colours emulation | the line is drawn, as A11Y-11 defines it |
  | Name's grip | its computed `cursor` is "grabbing" during the drag and "grab" after it |

  Stated limits: the scroll row covers the table's region; a scroll of the page under a still pointer moves the mark
  at the next pointer move, since the table holds no listener on the window (FOOT-02), unless COL-47 scrolls it. A
  landing edge out of view is brought into view by holding the pointer at the edge (COL-47). A layout change under a
  still pointer (a new state or new rows during the drag) moves the line at the next pointer move. A `transform: scale()` or `zoom` on an ancestor of the
  table places the line off by its factor. The cursor row reads the grip's computed value; the cursor a user sees
  over other cells while the grip holds the pointer is the engine's choice. In forced colours the line is the text
  colour, as every border there, so at the table's first or last edge it can read as the table's border: the system's
  `Highlight` is translucent in Chromium (alpha 0.8) and WebKit (0.6), so it gives no opaque line (MEASURED
  2026-12-12, the bundled engines' forced-colours emulation).
- Reason: a drag that shows nothing until the application applies the order looks broken, and a touch user has no
  cursor to see what moves (PRD-B11 (b)); the landing edge, not a box around the target, tells the user which side of
  it the column goes, since COL-14 places it after a column it moves past and before one it moves back over. Grids
  show the drag as it happens: AG Grid displays a drag image with the column's label while dragging ("this is what
  the grid will display while dragging", ag-grid.com column moving, FETCHED 2026-12-05). A line drawn by a border
  stays in forced colours, where a background or a shadow alone would vanish (PRD-A8), and it moves nothing, so the
  pointer stays over what it points at. The line runs the table's full height, as Handsontable's column-move guideline
  does (one element at the target edge, kept inside the table; `manualColumnMove.ts`, FETCHED 2026-12-11), so the
  drop shows where the eye is in a tall table (PRD-B32). It takes the body text's colour, `--sdt-text`, not the
  controls' grey: in that grey a line at the table's first or last edge reads as the table's own border (#870). It
  crosses the header row on the page and the row surfaces, so a theme's `--sdt-text` must hold 3:1 against the page
  and its selected-row surface; it holds 4.5:1 against the other surfaces already. It stops at the sticky columns'
  end, since no drop lands among them (STK-07).
- Layer: real browser (Chromium, Firefox, WebKit; the forced-colours row in the bundled Chromium only, as COL-13).
- Traces: PRD-B11, PRD-B32, PRD-A8.

**COL-47** During a drag of a grip, a pointer held in a zone at an inline edge of the table's scroller MUST scroll it
towards that edge, and the landing of COL-39 MUST follow the cells that pass under the pointer. The scroller is the
region, and the document with `stickyHeader` (STK-09), which scrolls only while the table reaches past the viewport
on that side. A zone is 50 CSS px wide, inside the scroller's visible box: the
start zone begins at the inline end of the last sticky header cell, the end zone ends at the scroller's inline end;
there are no zones where less than 100 px lie between those two lines, and none outside the table's visible block
extent; the scroller's box is cut to the viewport. A zone acts only after the pointer has been outside both zones since the press,
the press included. The speed grows with the
depth into the zone up to 900 CSS px a second at its outer line, and rises from nothing over the first 400 ms in it;
a pointer past the outer line (over the sticky columns, or beyond the scroller) scrolls at full speed and has no
landing, so a release there emits nothing (COL-14). The scroll MUST stop at the scroller's end and at every end of the
drag.
- Examples (the test runs every row; "held" is a still pointer 25 px inside the zone's outer line at the header row's
  middle, after a move through the middle of the scroller; waits are on the scroll position, never on time; "stays"
  is an equal position over 10 frames):

  | Page and drag | Then |
  |---|---|
  | `?many=20`, Name's grip held in the end zone | the region scrolls to its end; the landing mark on Extra 20's header cell; a release emits Name as the last column |
  | as above under `dir="rtl"` on `html` | the same, the region scrolled to its end on the left |
  | `?many=20`, the region at its end, Extra 20's grip held in the start zone | the region scrolls to its start; a release emits Extra 20 as the first column |
  | `?many=20&stickyHeader`, Name's grip held in the end zone of the viewport | the document scrolls to its end; a release emits Name as the last column |
  | the full page (Name sticky) at 400 px, the region at its end, Date's grip held 25 px after Name's end | the region scrolls to its start; Name never holds a mark |
  | the full page at 400 px, the region at its end, Date's grip held over Name | the region scrolls to its start; no landing mark, no line; a release emits nothing |
  | `?many`, Name's grip held past the region's end | the region scrolls; Name's dragged mark only, no line; moved back to the region's middle: a landing mark and the line; released past the end: nothing emitted |
  | `?many`, after a drag that scrolled and was released, a grip pressed in the end zone and moved 5 px within it | the region stays |
  | `?many`, Name's grip pressed outside the zones and moved in one step into the end zone | the region scrolls |
  | `?many=20`, Name's grip moved from the middle down below the table, then across to the end zone's x; then up to the header row | the region stays at 0; then it scrolls |
  | `?many`, the region 2000 px wide in a narrower viewport, Name's grip held 25 px before the viewport's end | the region scrolls |
  | `?stickyHeader`, the table 800 px wide on a page 3000 px wide, Name's grip held in the table's end zone | the document stays |
  | `?many`, Name's grip held in the end zone until the region scrolls, then released; or then Escape | the region stays |
  | `?many`, as above, the application hides Name during the scroll | the region stays |
  | the region narrowed so 99 px lie between the lines, Name's grip held 5 px inside the end | the region stays; at 120 px it scrolls (at 100 px the zones leave no middle to arm from; the 100 px line is a row of the step in numbers) |
  | the bundled Chromium, a touch drag of Name's grip held in the end zone of `?many=20` | the region scrolls to its end; the release emits Name as the last column |

  The step of one frame (`scrollStep` in drag.ts, tested in numbers): 0 in the middle, 11.52 px for a 16 ms frame 40 px
  into a zone after 400 ms there, 5.76 px after 200 ms, 14.4 px at the outer line and past it, 36 px for a frame of 200
  ms (counted as 50), 0 above or below the band. Stated limits: no vertical scroll (the document's own auto-scroll
  during a drag is the engine's); a landing under a still pointer in the document is recomputed only while it scrolls.
- Reason: a column cannot be dragged to a place out of view without it (PRD-B32: the landing edge of COL-39 was not
  brought into view). The figures are fetched practice: AG Grid scrolls in 50 px past the pinned columns at up to
  1000 px a second; Atlassian's pragmatic drag and drop caps at 900 px a second and dampens the first 400 ms, so a
  grip grabbed near an edge does not run off; dnd-kit uses 20 % of the box (FETCHED 2026-12-11). 50 px holds a 24 px
  grip or a finger.
  Over the sticky columns or past the edge the pointer means "further", so it scrolls at full speed; the landing stays
  COL-14's and COL-39's, so touch, which has no Escape, keeps a release outside as its cancel.
- Layer: real browser (Chromium, Firefox, WebKit; the touch row in the bundled Chromium only, as COL-19); the step in
  numbers at the component layer.
- Traces: PRD-B32, PRD-B11.

### Column order: the chooser's grip (#895)

These statements carry PRD-B11 (b) into the column chooser's list (PRD-B32). "Drag" is as in COL-14: the test
runner's mouse presses on an entry's grip (the element `[data-sdt-grip]` inside the entry), moves at least 40 CSS px
in steps of 10 px, and releases; "Name's entry" is the chooser's line that holds the box "Name". The chooser is open
on the columns page unless a row names the full page, whose Name is `sticky` (FULL-05).

**COL-49** While `oncolumnstate` is given, each entry of the column chooser whose column is not `sticky` MUST hold a
grip before its box that is at least 24 by 24 CSS px, not in the Tab order and hidden from assistive technology; an
entry of a `sticky` column MUST hold none. Its mark MUST be muted, at a contrast of at least 3 against the chooser's
background, except while the pointer is over its entry (on a device that can hover) and while it holds a drag.
- Examples (the test runs every row; "muted" and "full" as in COL-13, "full" being the entry's `color`):

  | Case | Check |
  |---|---|
  | each of Name, Code and Date | its entry holds one grip, before its box; the grip's box is at least 24 by 24 CSS px; it has `aria-hidden="true"` |
  | `?longlabel` | Code's grip is at least 24 by 24 CSS px |
  | Code and Date hidden, so Name is the last shown column (COL-03) | Name's entry holds a grip |
  | the full page | Name's entry holds no grip; Code's holds one; Name's box starts within 1 px of where Code's does |
  | Tab from the first control of the chooser through its last | never lands on a grip |
  | the pointer outside the chooser, in the light and the dark `color-scheme` | Name's grip is muted; its contrast against the chooser's background (the first opaque `background-color` from the grip up) is at least 3 |
  | the pointer over Name's label | Name's grip is full, Code's muted |
  | on a device that cannot hover (`hasTouch`), the pointer over Name's label | Name's grip is muted |
  | a drag of Name's grip held over Date's entry | Name's grip is full; its `cursor` is "grabbing", and "grab" after the release |

- Reason: the header's grip (COL-13) cannot reach a column that is hidden, and in a long list a move of a few places
  takes one drag instead of several presses; AG Grid's columns tool panel and Material React Table's column menu
  reorder by a drag in the list (FETCHED 2026-12-12, #460). The buttons stay the keyboard and single-pointer way
  (COL-08), so the grip adds no stop and no name. A sticky column does not move (STK-07); its box keeps the others'
  line. A long label cannot squeeze the grip, as it cannot squeeze the buttons (COL-42).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B32, PRD-B11, PRD-A1.

**COL-50** A drag of an entry's grip, released over another entry whose column is not `sticky`, MUST emit
`oncolumnstate` once, on the release, with the dragged column in the place of the column it was released over, the
place counted among all the columns.
- Examples (the test runs every row; `order` not given; no callback is called before the release):

  | Drag | `oncolumnstate` on release |
  |---|---|
  | Name's grip to Date's entry | `{ hidden: [], order: ['code', 'date', 'name'] }`, once |
  | Date's grip to Name's entry | `{ hidden: [], order: ['date', 'name', 'code'] }`, once |
  | Code hidden; Name's grip to Date's entry | `{ hidden: ['code'], order: ['code', 'date', 'name'] }`, once |
  | Name's grip, released over its own entry | no call |
  | Name's grip, released below the chooser, over the page | no call; the chooser stays open |
  | `?many=10`, Name's grip, released over the find field (COL-44) | no call |
  | `?many=10`, "Extra 1" typed in the find field (Extra 1 and Extra 10 shown, COL-45); Extra 1's grip held over Extra 10's entry, which carries `sdt-drop-end`, and released there | `{ hidden: [], order: ['name', 'code', 'date', 'extra-2', …, 'extra-10', 'extra-1'] }`, once |
  | Date's grip, released in the chooser below its last entry | no call |
  | the full page, Code's grip released over Name's entry | no call |

- Reason: one drop is one change, as the header's (COL-14). A release outside the list is no place, and the chooser
  stays open, since a press inside it is no light dismiss.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B32, PRD-B11, PRD-B2.

**COL-51** Escape during a drag of an entry's grip MUST end the drag with no emit, MUST leave the chooser open, and
MUST NOT reach a `keydown` listener the application has on `document`; a cancelled pointer, or a new `columnState` whose
redraw moves the dragged entry in the document, MUST end the drag with no emit; another column's change MUST NOT end it;
the next drag MUST work.
- Examples (the test runs every row; the listener counts Escape key events as COL-16's):

  | Steps | `oncolumnstate` | After |
  |---|---|---|
  | press Name's grip, move over Date's entry, press Escape, release there | no call | the chooser is open, focus is inside it, the listener counted 0 Escapes |
  | as the row above, then press Escape again | no call | the chooser is closed |
  | press Name's grip, move over Date's entry; the pointer is cancelled (`pointercancel` on the grip, as COL-17); release over Date | no call | |
  | press Name's grip, move over Date's entry; the application moves Name to the end (`columnState` `{ hidden: [], order: ['code', 'date', 'name'] }`); release over Date's entry; then drag Date's grip to Code's entry | once, `{ hidden: [], order: ['date', 'code', 'name'] }`, on the second release | |
  | press Name's grip, move over Date's entry; the application hides Code (`columnState` `{ hidden: ['code'] }`); move over Date's entry again and release there | once, `{ hidden: ['code'], order: ['code', 'date', 'name'] }` | |

  The chooser's own Escape closes it (COL-28); held back by the grip during a drag, it closes the chooser only when no
  drag runs (MEASURED 2026-12-12, a probe in the three engines: an Escape stopped on an element inside the chooser
  left it open, the same Escape not stopped closed it). A moved entry loses its pointer capture, as a moved header
  cell does (COL-17).
- Reason: Escape is the way out of a drag (WCAG 2.5.2), and the user who only cancelled a drag keeps the chooser.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B32, PRD-B11, PRD-B19.

**COL-52** During a drag of an entry's grip, the dragged entry MUST carry the source mark, and the entry of the column
a release would place it at (COL-50) MUST carry the landing mark and draw a line at the edge where it would land: its
block-end edge when the column moves later, its block-start edge when it moves earlier. A scroll of the chooser under a
still pointer MUST move the landing mark to the entry now under it. A drag's start MUST close an open line "More
actions" (COL-41). Every end of the drag MUST clear both marks.
- Examples (the test runs every row; the marks are COL-39's internal classes `sdt-dragged`, `sdt-drop-end` and
  `sdt-drop-start`, on the entry):

  | During the drag | Marks |
  |---|---|
  | Name's grip over Date's entry | Name's entry `sdt-dragged`; Date's `sdt-drop-end`; no other mark; no callback yet |
  | Date's grip over Name's entry | Date's entry `sdt-dragged`; Name's `sdt-drop-start` |
  | Name's grip over Date's entry, then back over its own | Name's `sdt-dragged`; no landing mark |
  | Name's grip below the chooser | Name's `sdt-dragged`; no landing mark |
  | the full page, Code's grip over Name's entry | Code's `sdt-dragged`; no landing mark |
  | `?many=30` (the chooser scrolls), Name's grip over Code's entry, then the chooser scrolls by 200 px with the pointer still (the test scrolls it by script; the component reacts to any scroll) | the landing mark on the entry now under the pointer, not on Code's |
  | Date's line "More actions" open, then a drag of Name's grip starts | Date's "More actions" has `aria-expanded="false"` and its line is gone |

  | The drag ends by | Marks after it |
  |---|---|
  | a release over Date's entry | none |
  | a release below the chooser | none |
  | Escape (COL-51) | none |
  | a cancelled pointer (COL-51) | none |

  | Drawing, Name's grip over Date's entry | Check |
  |---|---|
  | the line | the `::after` of Date's entry: a 3 CSS px solid border, its centre within 1 px of the entry's block-end edge, its inline extent the entry's within 1 px |
  | Date's grip over Name's entry | the line's centre within 1 px of Name's entry's block-start edge |
  | no colour token set | the line's colour is the chooser's text colour |
  | `--sdt-dialog-text` set on the root element | the line's colour is its value |
  | Name's entry | its frame, the `::after` of `sdt-dragged`, is COL-39's: a 2 CSS px dashed border in the controls' muted colour |
  | every entry | its box equals its box before the drag, within 0.5 px |
  | the bundled Chromium's forced-colours emulation (`forcedColors: 'active'`) | a screenshot of the 3 px band at Date's block-end edge differs between `sdt-drop-end` on Date's entry and the class removed by script (A11Y-11's "drawn" for a mark of the entry itself, which hiding the entry would not isolate) |

- Reason: the user sees where the column would land before letting go, as with the header's drop line (COL-39); the
  line is a border, so forced colours keep it (A11Y-11), and it takes no room, so the list does not shift.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B32, PRD-B11, PRD-A8.

**COL-53** A drop of an entry's grip MUST be announced as a move of the chooser is (COL-12), and after it focus MUST be
on the dragged entry's grip. The grip MUST take touch drags for itself, and the rest of the chooser MUST scroll by touch.
- Examples (the test runs every row; `columnState` becomes the emitted state):

  | Drag | Status region holds, added once | Focus after |
  |---|---|---|
  | Name's grip to Date's entry | "Name moved to position 3 of 3" | Name's grip, in the last entry |
  | Date's grip to Name's entry | "Date moved to position 1 of 3" | Date's grip, in the first entry |

  | Touch | Check |
  |---|---|
  | every engine | each grip's computed `touch-action` is `none`; Name's label, its entry and the dialog have `auto` (`touch-action` is not inherited, so each box on the way is read) |
  | the bundled Chromium, a trusted touch drag of Name's grip to Date's entry | `{ hidden: [], order: ['code', 'date', 'name'] }`, once |
  | the bundled Chromium, `?many=30`, a trusted touch swipe up from Code's label | the chooser scrolls |

  The press gives the grip focus, as the header's (COL-16); the list moves the entry by taking it out of the document,
  and focus returns to the grip as it returns to a pressed button (COL-11). Stated limits: a trusted touch runs in the
  bundled Chromium only, as COL-19's; a touch drag does not scroll the chooser, so in a list taller than the chooser
  a touch user reaches a far place with the buttons "Move earlier", "Move later", "Move to start" and "Move to end".
- Reason: the drop is announced like a button move (PRD-A4), and focus stays where the user acted.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B32, PRD-B11, PRD-A4.

### Column width: separators and the chooser's buttons (milestone 5)

These statements add `widths` to `columnState`: an object from column id to a width in CSS px (PRD-B12). Columns are
resizable exactly while `columnState.widths` is given (an empty object included; `null` counts as not given) and
`oncolumnstate` is given: the
widths are the application's state, so a table whose application holds none keeps the browser's layout from its
content and shows no separator and no width buttons. While resizable, each column's header cell ends with a focusable
separator, found by role `separator` and its name, whose pointer target is at least 24 by 24 CSS px and lies inside
the header cell at its end edge. The width model, from the practice check of 2026-11-19:

- While resizable, the table has a fixed layout and is exactly as wide as the sum of its shown columns' widths
  (TanStack Table's total, FETCHED), so no column takes spare space; the region scrolls when that sum is wider (A11Y-12).
- A shown column's width is its entry, or 150 CSS px where it has none (TanStack Table's default, FETCHED); an entry
  that is not a finite number counts as none; a width below 50 is drawn at 50 (MUI X's minimum, FETCHED), above 1000
  at 1000 (INFERRED: no fetched grid gives a usable maximum, and End needs one). Such a width is no fault.
- A step is 10 CSS px (INFERRED: no fetched grid states one).

The examples are those of section 12 with `widths` `{ name: 200, code: 120, date: 120 }` unless a row says otherwise.

**COL-21** While columns are resizable, each column's separator MUST have the name "<label> width",
`aria-orientation="vertical"`, the drawn width as `aria-valuenow`, 50 as `aria-valuemin` and 1000 as `aria-valuemax`.
- Examples (the test runs every row; the separator "Name width"):

  | `widths` | `aria-valuenow` |
  |---|---|
  | `{ name: 200, code: 120, date: 120 }` | "200" |
  | `{}` | "150" |
  | `{ code: 120 }` | "150" |
  | `{ name: 30 }` | "50" |
  | `{ name: 'wide', code: 120 }` | "150" |
  | not given, or `null` | no element with role `separator` in the table, and no "Narrower" or "Wider" in the chooser |

  Where it exists it has `aria-orientation="vertical"`, `aria-valuemin="50"` and `aria-valuemax="1000"`; Tab from
  Name's last header control reaches it next; its box is at least 24 by 24 CSS px and lies inside Name's header cell,
  ending at the cell's end edge, Date's included at the table's end.
- Reason: the APG window-splitter pattern; a screen-reader user hears which width they change and its bounds (PRD-B12,
  PRD-A1); a separator that changed nothing the application keeps would be a dead control.
- Layer: real browser (Chromium, Firefox, WebKit), since the Tab order and the box are among the checks.
- Traces: PRD-B12, PRD-A1.

**COL-48** A column's separator MUST draw its mark, a line along its header cell's end edge, muted, at a contrast of at
least 3 against the header, except while the pointer is over its header cell (on a device that can hover) and while
it has focus, when the mark MUST be full.
- Examples (the columns page with `widths` `{}`; the test runs every row in Chromium, Firefox and WebKit; the mark is
  the separator's `::before` and its colour that box's `border-inline-end-color`; "muted" is the controls' muted
  colour of SORT-29, "full" the header cell's `color`; the header's background as SORT-29 reads it):

  | Case | "Name width"'s mark |
  |---|---|
  | the pointer outside the table, in the light and the dark `color-scheme` | drawn: its border `solid` and wider than 0, its box taller than 0; muted, its contrast against the header's background at least 3 |
  | the pointer over Name's label | full; Code's muted |
  | Tab moving focus to "Name width", the pointer outside the table | full |
  | on a device that cannot hover (`hasTouch`), the pointer over Name's label | muted |
  | `--sdt-control-border` set on the root element, the pointer outside the table | its colour is the token's value |
  | `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element, the pointer outside the table | its colour is `--sdt-control-muted`'s value |

- Reason: muted as the grip (COL-13), the separator recedes behind the label until it is in use; its mark is a
  graphical object, so it keeps 3:1 (WCAG 1.4.11). It is a Tab stop (COL-21), so focus makes it full, as it makes the
  chooser's buttons (COL-43). A line drawn by a border stays in forced colours (A11Y-11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-A1, PRD-T17.

**COL-22** Left, Right, Home and End on a separator MUST emit `oncolumnstate` once with the column's next width, limited
to 50 and 1000, and nothing when the width would not change.
- Examples (the test runs every row; focus on "Name width"; one key each):

  | `widths.name` | Key | `oncolumnstate` receives `widths.name` |
  |---|---|---|
  | 200 | Right | 210 |
  | 200 | Left | 190 |
  | 55 | Left | 50 |
  | 50 | Left | no call |
  | 200 | Home | 50 |
  | 200 | End | 1000 |
  | 1000 | Right | no call |
  | 200 | Up, then Down | no call |
  | `widths` `{}`, so 150 | Right | 160 |
  | 200, the page's `html` element with `dir="rtl"` | Left | 210 |

  The rest of `columnState` is passed on as given. In a right-to-left table the column's end edge is on the left, so
  Left widens it. With Alt, Ctrl or Meta held, the key is the browser's (Alt+Left is Back in Chrome and Firefox on
  Windows and Linux): no call, its default not prevented.
- Reason: one key step is one change, never a flood (PRD-B12); arrows move the separator the way they point, and the
  APG pattern uses Left and Right for a vertical separator. The keys are the keyboard way of the separator's drag
  (PRD-A7); the chooser's buttons of COL-32 are its single-pointer way.
- Layer: component (the right-to-left row: real browser, Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-B2, PRD-I3, PRD-A7.

**COL-31** A pointer drag of a separator MUST emit `oncolumnstate` once, on the release, with the column's width at the
release, wherever the pointer is, and only when that width differs from the one the drag started at; Escape during the
drag or a cancelled pointer MUST emit nothing. One separator holds a drag at a time.
- Examples (the test runs every row; the mouse presses "Name width" and moves in steps of 10 px; the application's
  `document` listener as in COL-16; a row that expects no call first reads Name's `aria-valuenow` "260" after its
  60 px move, so a press that started no drag fails the row):

  | Steps | `oncolumnstate` | Escapes the listener counts |
  |---|---|---|
  | move 60 px towards the end, release (the drawn width keeps the separator under the pointer, COL-37) | once, `widths.name` 260 | - |
  | move 60 px towards the end, then down below the table, release | once, `widths.name` 260 | - |
  | move 160 px towards the start, release | once, `widths.name` 50 | - |
  | the page's `html` element with `dir="rtl"`, move 60 px towards the left, release | once, `widths.name` 260 | - |
  | move 60 px towards the end and 60 px back, release | no call | - |
  | release with no move; focus is on "Name width" | no call | - |
  | move 60 px, press Escape, release | no call | 0 |
  | move 60 px, `pointercancel` on the separator for that pointer, release | no call | - |
  | move 60 px, press Right, release | once, `widths.name` 260 | - |
  | move 60 px; the application hides Code (`hidden: ['code']`); release | once, `widths.name` 260, `hidden` `['code']` | - |
  | move 60 px; the application hides Name; release; then a drag of "Code width" 60 px towards the end | once, `widths.code` 180, on the second release | - |
  | move 60 px; the application reorders the columns to Code, Date, Name (`order`), which moves Name's header cell; release; then a drag of "Code width" 60 px towards the end | once, `widths.code` 180, on the second release | - |
  | move 60 px; the application reorders the columns to Name, Date, Code, which leaves Name's header cell where it is; release | once, `widths.name` 260, `order` `['name', 'date', 'code']` | - |
  | no drag, focus on "Name width", press Escape | no call | 1 |
  | (all three engines) read the separator's computed `touch-action` and `cursor` | "none" and "col-resize" | - |
  | (Chromium) a trusted touch drag of "Name width" 60 px towards the end, through the Chrome DevTools Protocol | once, `widths.name` 260 | - |

  At the component layer, where the pointers are dispatched: a press on "Code width" by a second pointer during a drag
  of "Name width" starts nothing, and the release of the first emits once, `widths.name` 260; a drag of Date's grip
  (COL-14) and a drag of "Name width" held at once each emit once, on their own release. Each emit builds on the
  `columnState` the table holds at that release, so where the application applies the first emit late, the second is
  built on the older state (a stated limit, as for any two changes faster than the application). A width at the
  release that is not a whole number of CSS px (a pointer on a high-density screen) is rounded to one.

  A press on the separator leaves focus on it, so a key during the drag goes to it, and the separator captures the
  pointer. A key that resizes (COL-22) does nothing during a drag, so one gesture emits once. A new `order` during the
  drag that moves the dragged column's header cell in the document makes the browser drop the separator's capture and
  tell the separator, which ends the drag as a cancelled pointer does (Chromium at once, Firefox and WebKit at the
  next pointer event, at the latest the release); one that leaves the cell where it is keeps the drag. Either way no
  drag is left held after the release. Both are MEASURED 2026-12-05 in all three engines with the mouse; for a touch
  in Firefox and WebKit, the release ending the drag is INFERRED from the same pointer-event path. The touch rows
  follow COL-19: the Chromium route is MEASURED (2026-12-05), and a trusted touch drag is not tested in Firefox and
  WebKit (COL-19's stated limit).
- Reason: per-pixel emits flood the application, a click that focuses the separator for the keys is no resize, and
  Escape is the way out (WCAG 2.5.2; PRD-B12, PRD-B19). One resize at a time is what TanStack Table (one resizing
  column), AG Grid and MUI X do, and a second touch on another separator is more often a palm than a second resize. The
  resize cursor is the one every grid shows over a column's edge (PRD-B19).
- Layer: real browser (Chromium, Firefox, WebKit); the second-pointer, the grip-at-once and the rounding rows at the
  component layer.
- Traces: PRD-B12, PRD-B19.

**COL-37** During a pointer drag of a separator, the column MUST be drawn at the dragged width, and after the release at
the width `columnState` gives.
- Example: an `oncolumnstate` that changes nothing; press "Name width", move 60 px towards the end: Name is drawn 260 px
  wide, the table 500 px, and the separator's `aria-valuenow` is "260"; release: Name is drawn 200 px wide and
  `aria-valuenow` is "200"; with an `oncolumnstate` that applies the emitted state, release: 260 px. Code and Date stay
  120 px wide throughout.
- Reason: the user sees where the edge goes while dragging; the application's state decides what stays (PRD-B2). The
  drawn width ends at the release, as TanStack Table's default resize mode ("onEnd") sets the size only when the drag
  ends: a preview kept until the next `columnState` would show a width the application may never give.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-B2.

**COL-32** Each column's entry in the chooser MUST hold, in the line its "More actions" opens (COL-41), the buttons
"Narrower" and "Wider", each named by its words and the column's label, and a press MUST emit `oncolumnstate` once
with the width one step narrower or wider, and nothing, with the button `aria-disabled="true"` and keeping focus, at
the bound it cannot pass.
- Examples (the test runs every row; one press, as "emits once" defines it):

  | `widths.name` | Press | Result |
  |---|---|---|
  | 200 | "Wider Name" | `widths.name` 210 |
  | 200 | "Narrower Name" | `widths.name` 190 |
  | 50 | "Narrower Name" | no call; the button has `aria-disabled="true"` and keeps focus |
  | 1000 | "Wider Name" | no call; the button has `aria-disabled="true"` and keeps focus |

- Reason: a single-pointer way that needs no drag (WCAG 2.5.7: keyboard operation alone does not meet it, FETCHED
  2026-11-19; PRD-B12), so the separator's drag (COL-31) has one (PRD-A7); a disabled control keeps the user's place
  (as COL-10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-A1, PRD-A7.

**COL-33** While columns are resizable, each shown column MUST be drawn at its width of the model above, the table as
wide as their sum, with every cell's text wrapping inside its cell.
- Examples (the test runs every row; widths measured on the header cells' border boxes, within 1 px; the cell text of
  Name in row 1 is "Supercalifragilisticexpialidocious", one word):

  | `widths` | Drawn |
  |---|---|
  | `{ name: 200, code: 120, date: 120 }` | 200, 120, 120; the table 440 wide in a 600 px wide region |
  | `{ name: 50 }` | Name 50, Code and Date 150 each; Name's long word wraps onto more lines inside the cell (the text range's box lies within the cell's border box) |
  | `{ name: 30, code: 2000 }` | Name 50, Code 1000, Date 150 |
  | `{ name: 200, code: 200, date: 200 }` in a region whose client width is 600 px | the table 600 wide; the region does not overflow, so it is no Tab stop (A11Y-12) |

  No cell shows an ellipsis, and at 50 px every control of a header cell, its grip and its separator included, keeps a
  target of at least 24 by 24 CSS px inside that cell, none overlapping another (they wrap onto more lines).
- Reason: a fixed layout keeps the widths the user chose; cut text would be lost data for every user (PRD-B12, PRD-A6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-A6.

**COL-34** The widths of hidden columns MUST be kept: passed on in every emitted state, and used again when the column
is shown.
- Examples (the test runs every row):

  | Steps | Result |
  |---|---|
  | `hidden ['code']`, `widths { code: 300 }`; press "Wider Name" | the emitted state holds `widths.code` 300 |
  | then `hidden []` | Code is drawn 300 px wide |

- Reason: a view change must not lose the user's widths (PRD-B12).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12.

**COL-35** After a key or a press on the chooser's buttons, the width MUST change nothing on screen until `columnState`
changes.
- Example: an `oncolumnstate` that changes nothing; press Right on "Name width": the separator's `aria-valuenow` stays
  "200" and Name is still 200 px wide; the same after "Wider Name".
- Reason: the application's state is the only source of truth (PRD-B2); the drag's preview is COL-37's.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B12, PRD-B2.

**COL-36** Every fixed word of the column widths MUST come from a prop with an English default.
- Examples (as COL-23, for the width words):

  | Message | English default | Shown by |
  |---|---|---|
  | `columnWidth` (a function of the label) | "Name width" for "Name" | COL-21 |
  | `narrower` | "Narrower" | COL-32 |
  | `wider` | "Wider" | COL-32 |

- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-I1, PRD-B12.

**THEME-16** On each host page of THEME-10, the elements of the column statements MUST have, for each property listed
for them below, the computed value that the literal table of its test states.
- Example (as THEME-10, for the column controls: its host pages, its order check and its rule for the expected values;
  the table has three sortable, resizable columns, `oncolumnstate` passed, and the chooser open with Name's line open
  (COL-41), so the header holds three grips and three separators and the chooser thirteen buttons, "Move earlier",
  "Move later" and "More actions" of each entry and "Move to start", "Move to end", "Narrower" and "Wider" of Name's):

  | Element | Properties |
  |---|---|
  | the button "Columns", the chooser's checkboxes and buttons | THEME-10's properties of the region, and `appearance` |
  | the chooser's dialog | THEME-10's properties of the region |
  | each grip and each separator | THEME-10's properties of the region |
  | the label of the chooser's checkbox with `aria-disabled="true"` (COL-03), Name and Code hidden | `color` is `GrayText`, by THEME-52's reference element, and the other labels' the dialog's text colour; with `--sdt-control-disabled` set on the root element, `color` is the token's value |
  | each label of the chooser | `display` (`flex`) and `align-items` (`center`); its text starts 8px (0.5rem) after its box's inline end, as a filter dialog's option's (THEME-52) |
  | every element above but the chooser's buttons, and each label of the chooser | `font-family`, `font-size` and `line-height` equal those of its parent element |
  | the chooser's buttons | `display` (`flex`, as a flex item's), `align-items` and `justify-content` (`center`), `box-sizing` (`border-box`), `width` and `height` (`24px`) and each `padding-*` (`0px`) (COL-43) |

  A checkbox keeps the engine's margin and font where no reset reaches it (MEASURED 2026-12-05: margin 3px 3px 3px
  4px in Chromium and Firefox, 3px 2px in WebKit, and the engine's font; Bootstrap 5.3's reboot gives 0 and the
  parent's), so the stylesheet sets both for the boxes of its dialogs, the filter dialog's options' included, and
  sets the space after a box itself: a space character in the host's font gave 4 to 4.5px (MEASURED 2026-12-05). The
  chooser's buttons show a glyph (COL-43): their box is set whole, so a host's padding or line height cannot grow it.
- Reason: the column controls must look the same whatever the application loaded first (PRD-T11 (a)); a box that
  cannot be cleared is greyed as a step button that cannot act is (PAGE-36).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T11.

## 13. Row selection (SEL, milestone 6)

These statements add `selection`, an object with `isSelected({ row })` (true or false), `name({ row })` (the accessible
name of that row's box) and, optionally, `isSelectable({ row })` (true or false; PRD-B34), and the callbacks
`onselectrow({ rowId, selected, range })`, with `range` present only on a range press, and `onselectpage(selected)`
(PRD-B13). The application owns the selected set and the range anchor; the table shows what `isSelected` says. A row is
"selectable" when `isSelectable` is not given or says true for it, and "refused" otherwise. A box is "mixed" when its
`indeterminate` property is true and its `checked` property false. In the examples the rows are r1 `{ id: 'r1', name:
'Beta' }` and r2 `{ id: 'r2', name: 'alpha' }`, in that order, with `name: ({ row }) => 'Select row ' + row.name` and
both callbacks passed.

**SEL-01** With `selection`, the table MUST show a first column of boxes whose header box is named "Select all rows on
this page" and whose header cell is a `th` with `scope="col"` that shows no visible text.
- Example: the first header cell is a `th` with `scope="col"` that holds one checkbox named "Select all rows on this
  page", and that cell's visible text is empty; each body row's first cell holds one checkbox. Without `selection`: no
  checkbox in the table.
- Reason: the box column is the first thing reached in each row, and the name says what the header box does (PRD-B13);
  its header is a column header as every other (A11Y-02).
- Layer: component.
- Traces: PRD-B13, PRD-A1, PRD-A2.

**SEL-13** With `selection`, the body cell that holds the empty message (STATE-03) or the stopped message (STATE-20)
MUST span the box column too.
- Examples (the test runs every row; three given columns):

  | Props | Body |
  |---|---|
  | `rows []` | one cell, with `colspan="4"`, holding "No data." |
  | `status 'stopped'`, rows r1 and r2 | one cell, with `colspan="4"`, holding "Loading stopped"; no checkbox in the body |

- Reason: a message squeezed beside an empty box column reads as a row's value, as STATE-03 and STATE-20 say for the
  data columns (PRD-B15).
- Layer: component.
- Traces: PRD-B13, PRD-B15.

**SEL-06** Each row's box MUST be named by `selection.name({ row })`.
- Example: the boxes "Select row Beta" and "Select row alpha", in row order.
- Reason: a screen-reader user must know which row a box belongs to, and only the application knows which column names
  a row (PRD-A1).
- Layer: component.
- Traces: PRD-B13, PRD-A1.

**SEL-02** The header box MUST show the state of the shown selectable rows only, by this table.
- Examples (the test runs every row):

  | Rows on the page | `isSelected` true for | Header box |
  |---|---|---|
  | r1, r2 | none | not checked, not mixed |
  | r1, r2 | r1 | mixed |
  | r1, r2 | r1, r2 | checked |
  | r1, r2 | only r9, which is not on the page | not checked, not mixed |
  | none | none | not checked, not mixed, `aria-disabled="true"` |
  | r1, r2; r1 refused | none | not checked, not mixed |
  | r1, r2; r1 refused | r2 | checked |
  | r1, r2; r1 refused | r1 | not checked, not mixed |
  | r1, r2; both refused | r1, r2 | not checked, not mixed, `aria-disabled="true"` |

- Reason: the header box speaks for this page, so rows selected elsewhere must not make it look full (PRD-B13); and
  for what a press on it can change, so a refused row, which the application leaves out of "select page", counts in
  neither state, and a page of refused rows is a page with nothing to select (PRD-B34).
- Layer: component.
- Traces: PRD-B13, PRD-B34.

**SEL-03** A press on a row's box MUST emit `onselectrow` once with the row's id and the box's next state.
- Examples (the test runs every row; one press, as "emits once" defines it):

  | `isSelected({ row: r1 })` | Press | `onselectrow` receives |
  |---|---|---|
  | false | "Select row Beta" | `{ rowId: 'r1', selected: true }` |
  | true | "Select row Beta" | `{ rowId: 'r1', selected: false }` |
  | false, with `getRowId` giving the number 7 for r1 | "Select row Beta" | `{ rowId: 7, selected: true }` |

- Reason: the application updates its selection from the event; the id is handed back as given (RND-05's numeric ids).
- Layer: component.
- Traces: PRD-B13, PRD-B2.

**SEL-07** A press on the header box MUST emit `onselectpage` once, with false only when every shown selectable row is
selected.
- Examples (the test runs every row):

  | Shown rows selected | `onselectpage` receives |
  |---|---|
  | none | true |
  | r1 | true |
  | r1, r2 | false |
  | no rows on the page | no call: the header box is `aria-disabled` (SEL-02) |
  | r2, with r1 refused | false |
  | none, with r1 refused | true |
  | r1 and r2, both refused | no call: the header box is `aria-disabled` (SEL-02) |

- Reason: a mixed page is filled first, which is what a "select all" box is expected to do (PRD-B13); the event
  carries no rows, so the application, which owns the set, adds no refused row to it; whether a clear drops a refused
  row it holds stays its call (PRD-B34).
- Layer: component.
- Traces: PRD-B13, PRD-B34, PRD-B2.

**SEL-08** A press on a row outside its box MUST emit nothing.
- Example: a press on the text "Beta" in r1 calls no callback.
- Reason: a press on a row is often meant for a link or for selecting text, not for the selection (PRD-B13).
- Layer: component.
- Traces: PRD-B13.

**SEL-04** A press with Shift on a row's box MUST add `range: true` to its one event.
- Examples (the test runs every row; `isSelected` false for both):

  | Input on "Select row alpha" | Calls |
  |---|---|
  | Shift and click | one: `onselectrow({ rowId: 'r2', selected: true, range: true })` |
  | Shift and Space, with focus on the box | one: `onselectrow({ rowId: 'r2', selected: true, range: true })` |
  | click | one: `onselectrow({ rowId: 'r2', selected: true })` |

- Reason: the range runs from an anchor the application keeps across server answers, which the table does not see, so the
  table emits the pressed row only (PRD-B13).
- Layer: component; the Shift and Space row in a real browser (Chromium, Firefox, WebKit), since an engine makes that
  key's click itself.
- Traces: PRD-B13.

**SEL-05** A box MUST show only what `isSelected` says: after a press it MUST NOT change until `isSelected` does.
- Examples (the test runs every row; one mouse press each):

  | Callbacks | Press | Box after it |
  |---|---|---|
  | change nothing | "Select row Beta" | not checked |
  | change nothing | "Select all rows on this page" | not checked, not mixed |
  | `onselectrow` selects r1 in the application's state | "Select row Beta" | checked |
  | `onselectpage` selects r1 and r2 | "Select all rows on this page" | checked, and both row boxes checked |
  | r1 selected; change nothing | "Select all rows on this page" | mixed |
  | no rows on the page; change nothing | "Select all rows on this page" | not checked, not mixed; still focusable |

- Reason: the application prunes and stores the selection; a box that changed by itself could show a row as selected
  that an export would leave out (PRD-B2), and a box that undid the application's change would hide a selection.
- Layer: real browser (Chromium, Firefox, WebKit): how a native box's own toggle and the component's update meet
  depends on the engine's event and task order, which the simulated DOM does not reproduce.
- Traces: PRD-B13, PRD-B2.

**SEL-15** A refused row's box MUST carry `aria-disabled="true"`, MUST NOT carry the `disabled` or a `tabindex`
attribute, and MUST show and be named as a selectable row's box (SEL-05, SEL-06).
- Examples (the test runs every row):

  | `isSelectable` | `isSelected` true for | "Select row Beta" | "Select row alpha" |
  |---|---|---|---|
  | not given | none | no `aria-disabled` | no `aria-disabled` |
  | true for r2 only | none | not checked, `aria-disabled="true"`, no `disabled`, no `tabindex` | no `aria-disabled` |
  | true for r2 only | r1 | checked, `aria-disabled="true"`; r1's row carries `sdt-selected` | not checked |
  | returns 1 for r1 and 0 for r2 | none | no `aria-disabled` | `aria-disabled="true"` |
  | returns `undefined` for r1 and true for r2 | none | `aria-disabled="true"` | no `aria-disabled` |
  | `null` (as not given) | none | no `aria-disabled` | no `aria-disabled` |

  The application's `name` can say why a box is refused: with a `name` giving "Beta cannot be selected: archived",
  the box has that name.
- Reason: a refused box that leaves the Tab order or is `disabled` cannot be found, and its name, which says why, is
  never read; a selected row the application keeps shows as selected (PRD-B34). Given, its value is read as true or
  false, `undefined` as false, as `isSelected`'s is, so a function with a path that returns nothing refuses there;
  not given, every row is selectable. That the box is a Tab stop is SEL-16's browser check.
- Layer: component.
- Traces: PRD-B34, PRD-A1.

**SEL-16** A press on a refused row's box MUST emit nothing, and the box MUST still show only what `isSelected` says.
- Examples (the test runs every row; r1 refused, callbacks applied as an application does):

  | `isSelected` true for | Input on "Select row Beta" | Calls | Box after it |
  |---|---|---|---|
  | none | click | none | not checked |
  | none | Space, with focus on the box | none | not checked |
  | none | Shift and click | none | not checked |
  | none | Shift and Space, with focus on the box | none | not checked |
  | r1 | click | none | checked |

  The box's label is its pointer target (A11Y-39): a press on the label emits nothing either. The box is a Tab stop:
  Shift and Tab from "Details for Beta" lands on it. After Shift and Space on it, a click on "Select row alpha" that
  moves no focus (`detail` 0, as a screen reader's) emits `{ rowId: 'r2', selected: true }`, with no `range`: the
  refused press leaves no Shift held for the next box (SEL-04).
- Reason: the application has refused the row, so a press that asked for it would ask for what it cannot give; the
  box is not toggled by the browser either, as SEL-05 holds for any box (PRD-B34).
- Layer: real browser (Chromium, Firefox, WebKit), for the browser's own toggle, as SEL-05.
- Traces: PRD-B34, PRD-B2.

**SEL-17** With the package's stylesheet, a box with `aria-disabled="true"` MUST be drawn at half opacity while it does
not match `:focus-visible`, and at full opacity while it does.
- Examples (the test runs every row):

  | State | Opacity |
  |---|---|
  | r1 refused: "Select row Beta" at rest; "Select row alpha" | 0.5; 1 |
  | r1 refused: "Select row Beta" reached by Shift and Tab | 1 |
  | r1 refused: the cell and the label of r1's box | 1 |
  | no rows on the page: the header box at rest | 0.5 |
  | r1 and r2 refused: the header box at rest | 0.5 |

- Reason: a sighted user must see that a box cannot be pressed before pressing it, and a native box with
  `aria-disabled` looks like an enabled one; half opacity is the dimming the column chooser gives what cannot act
  (COL-43), and as there the focus outline stays whole: with keyboard focus the box is drawn at full, and its name says
  why it is refused (PRD-B34). The header box with nothing to select is dimmed by the same rule, so a page of refused
  rows does not show an enabled-looking header over dimmed boxes; this dims the no-rows header box, which was drawn at
  full before.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B34.

**SEL-09** The box column MUST stay first: it is not in the column chooser, has no grip, and no move or drop places a
column before it.
- Examples (the test runs every row; `oncolumnstate` passed):

  | Steps | Result |
  |---|---|
  | press "Columns" | the chooser holds no checkbox for the box column |
  | drag Date's grip to the box column's header cell | no `oncolumnstate` call |
  | `columnState.order` `['date', 'name', 'code']` | the box column first, then Date, Name, Code |
  | press "Move earlier Date" twice, the state following each | `order` `['date', 'name', 'code']`; the box column still first |

- Reason: the box column is the selection, not data; it stays where every row starts (PRD-B11, PRD-B13).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-B13.

**SEL-12** While columns are resizable (section 12), the box column MUST be drawn 40 CSS px wide with no separator, and
the table's width MUST count it.
- Example: `selection` and `widths` `{ name: 200, code: 120, date: 120 }`: the box column's header cell is 40 px wide
  (within 1 px), it holds no element with role `separator`, and the table is 480 px wide.
- Reason: the box column is no data, so it has a fixed width the user does not change (INFERRED: 40 px leaves room for
  a box of at least 24 by 24 CSS px, the WCAG 2.5.8 minimum, and its focus indicator); the sum keeps COL-33's rule that
  nothing takes spare space (PRD-B12, PRD-B13).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B13, PRD-B12.

**SEL-14** While columns are not resizable, the box column MUST be as wide as its content and take no share of the
table's free width.
- Examples (the test runs every row; the selection page, selection and row details, no `widths`): row r1's box cell
  is as wide as its content, the box's label at its 24 px minimum, plus the cell's paddings and borders, within 1 px:
  at a 1280 px viewport, where the table has free width, 44 px (MEASURED before this statement: 110.75, 113.85 and
  107.7 px in Chromium, Firefox and WebKit, and 143.5 px with the 24 px label); in the 320 view; without the details
  column (`?nodetail`); and in the 320 view with Beta's detail row open holding one word wider than the page.
- Reason: the box column is no data, and a column of controls that takes a share of the free width narrows the data
  columns for nothing; a narrow control column is what a user of a data table expects (PRD-B13). SEL-12's 40 px
  stays while columns are resizable.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B13.

**SEL-10** For invalid selection input the table MUST render the alert of RND-05 and write the console line of RND-17
for the code below.
- Examples (as RND-05, for the selection props; the test runs every row and every alternative in it: one element with
  `role="alert"` holding `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `selection` is given and is not an object | `selectionInvalid` | "The row selection is not valid." |
  | `selection.isSelected` or `selection.name` is not a function | `selectionInvalid` | "The row selection is not valid." |
  | `selection.isSelectable` is given and is not a function | `selectionInvalid` | "The row selection is not valid." |
  | `selection` is given and `onselectrow` or `onselectpage` is not | `selectionInvalid` | "The row selection is not valid." |
  | `selection.name` returns an empty text, a value that is not a text, or throws, for r1 | `selectionInvalid` | "The row selection is not valid." |
  | `selection.isSelected` or `selection.isSelectable` throws for r1 | `selectionInvalid` | "The row selection is not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15, FILT-32 and COL-25 first, in that
  order. The alert and the console line hold no value taken from the rows or a thrown error (as RND-09): with a
  `selection.name` that throws an error saying "token-9", "token-9" is in neither.
- Reason: a box with no name or no state misleads, and a box that does nothing is a dead control (PRD-B16, PRD-B3).
- Layer: component.
- Traces: PRD-B16, PRD-B13, PRD-B34.

**SEL-11** Every fixed word of the selection MUST come from a prop with an English default.
- Examples (as RND-06, for the selection words):

  | Message | English default | Shown by |
  |---|---|---|
  | `selectPage` | "Select all rows on this page" | SEL-01 |

- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: component.
- Traces: PRD-I1.

## 14. Sticky header and sticky columns (STK, milestone 6)

These statements add `stickyHeader` (default `false`), `stickyTop` (CSS px, default 0: the height of the application's
fixed bar) and a column's `sticky` (default `false`) (PRD-B14, design D of PRD section 5.1: the document scrolls, the
header sticks to the viewport). A column is sticky while its `sticky` is `true`; any other value is not sticky, as for
`rowHeader`. Sticky columns come first, in their given order, before every other column whatever
`columnState.order` says, after the box column (selection on) and the details column (child rows on, section 15); the
box column and the details column are sticky whenever a column is, in that order, before the sticky data columns. The
component computes their inline-start offsets from the rendered widths. Without `stickyHeader` the region scrolls
sideways (A11Y-12) and sticky columns stick inside it (STK-13). All statements here are tested in a real browser, in
Chromium, Firefox and WebKit, on a page whose document scrolls, in a 1280 by 800 CSS px viewport unless a row names the
zoom or the 320 view of PRD section 4.3. In the examples the table has 200 rows and the columns Name (sortable), Code
and Date, each Date cell holding a link "Go <row>"; "the bar" is a fixed element of the page `stickyTop` px tall at the
viewport top. The header's paint order and opacity are STK-16's; that no listener on a media query outlives the table
is FOOT-02's; the status line is never under the stuck header because it sits above the table (PRD-B22), which needs no
statement. A sticky column's cells are its header cell, its body cells and its footer cell (section 20); the cells that
span a row (a detail row, the message row) are no column's.

**STK-01** With `stickyHeader`, the header row MUST stay at `stickyTop` below the viewport top while the document
scrolls its body rows under it. Without `stickyHeader`, the component MUST NOT set the header's offset.
- Examples (the test runs every row; the window scrolled down 3000 CSS px):

  | `stickyTop` | Top edge of the header cells |
  |---|---|
  | 0 | within 1 px of the viewport top |
  | 48, with the bar | within 1 px of 48 |

  The first body row visible below the header is not row 1. Without `stickyHeader`, the header row scrolls out of
  view with the table, and an application rule `.sdt thead { position: sticky; top: 64px }` gives the header a
  computed `top` of 64 px, also once `stickyHeader` was on at `stickyTop` 48 and off. The header's boxes are its cells'.
- Reason: column labels stay readable on long pages, below the application's bar (PRD-B14).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14.

**STK-04** The header MUST be sticky only while `stickyTop` plus the header row's height is at most 30 % of the
viewport's height; otherwise it scrolls with the table.
- Examples (the test runs every row; `stickyHeader` and the bar; the test first asserts that the header row is between
  29 and 191 CSS px high; the window scrolled down 3000 px after the view is set):

  | View | `stickyTop` | Header row |
  |---|---|---|
  | 1280 by 800 | 48 | sticks at 48 |
  | the zoom view (640 by 400; 30 % is 120) | 100 | scrolled out of view with the table |
  | the 320 view (320 by 256) | 48 | scrolled out of view with the table |
  | 1280 by 800, then the viewport resized to 1280 by 256 | 48 | scrolled out of view, after the resize |
  | 1280 by 256, then resized to 1280 by 800 | 48 | sticks at 48, after the resize |
  | 1280 by 800 | 48, then 250 (250 plus the header is over 240) | sticks at 48, then scrolled out of view with the table |

- Reason: on small or zoomed screens a sticky band would take the page (PRD-B14; Understanding Reflow advises static
  positioning there).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14, PRD-A11.

**STK-09** With `stickyHeader`, the region MUST NOT be a scroll container, and so MUST NOT be a Tab stop, also when the
table is wider than the viewport.
- Examples (the test runs every row; 30 columns of 150 px wide text; the region's computed `overflow-x` and
  `overflow-y` are "visible", the document scrolls sideways, and Tab from the element before the table lands on the
  sort button of Name, not on the region):

  | `stickyHeader` |
  |---|
  | on from the mount |
  | off at the mount (the region is then a Tab stop), turned on after it |

- Reason: design D, in which the header sticks to the viewport; a region that scrolled would hold the header instead
  (PRD section 5.1, PRD-A2).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14, PRD-A2.

**STK-10** With `stickyHeader`, in a development build, the component MUST write one console warning naming the nearest
ancestor of the table whose computed `overflow-x` or `overflow-y` is neither `visible` nor `clip`, `html` never and
`body` only while `html`'s computed `overflow-x` and `overflow-y` are not both `visible`; with no such ancestor, or
without `stickyHeader`, it MUST NOT warn.
- Examples (the test runs every row; the table inside `<div id="wrap" class="card">` inside `<main>`; a warning is a
  `console.warn` call; the name is the tag name, then `#` and the `id` if there is one, then `.` and each class):

  | `stickyHeader` | Styles | Warnings, and the text of the one |
  |---|---|---|
  | on | `#wrap { overflow: hidden }` | one: "SvelteDT: the sticky header cannot stick inside div#wrap.card, whose overflow is not visible or clip." |
  | on | `#wrap { overflow: auto }` | one, naming div#wrap.card |
  | on | `#wrap { overflow-x: hidden }` (its `overflow-y` then computes to `auto`) | one, naming div#wrap.card |
  | on | `main { overflow: hidden }` | one, naming main |
  | on | `#wrap` and `main` each `overflow: hidden` | one, naming div#wrap.card (the nearest) |
  | on | `#wrap { overflow: clip }` | none |
  | on | `#wrap { overflow-x: clip }` | none |
  | on | none | none |
  | on | `body { overflow: hidden }`, `html` left `visible` | none: `body`'s overflow applies to the viewport |
  | on | `html, body { overflow-x: hidden }` | one, naming body |
  | on | `html { overflow: clip }`, `body { overflow-x: hidden }` | one, naming body: `clip` on `html` keeps `body`'s overflow from the viewport |
  | off | `#wrap { overflow: hidden }` | none |
  | off, then on | `#wrap { overflow: hidden }` | one, after the change |
  | on, then off, then on | `#wrap { overflow: hidden }` | two: one at mount, one after it turns on again |
  | on, then a sort, the next page and new rows | `#wrap { overflow: hidden }` | one in all |
  | on, then `#wrap` given `overflow: hidden` after the mount | `#wrap { overflow: hidden }` from then on | none |

  The check runs when the table mounts with `stickyHeader` and when `stickyHeader` turns on, and at no other time: an
  ancestor whose style changes later is not seen, because the component adds no observer or listener for it
  (PRD-B19). It is one check with one output, the warning or none. In a production build there is no warning (the test
  runs `on`, `#wrap { overflow: hidden }` in the app's production server) and its text is absent (CON-14 of
  `spec/package.md`). The warning is for the developer, not a word the table shows: English only, no prop.
- Reason: the application must keep every ancestor's `overflow` at `visible` or `clip` (PRD-D3, design D); a warning
  naming the element finds the cause of a header that does not stick. `html`'s overflow always goes to the viewport,
  and `body`'s does while `html`'s is `visible`; otherwise `body` is a scroll container that holds the header (the
  common `html, body { overflow-x: hidden }`).
- Layer: consumer browser (Chromium, Firefox, WebKit): the consumer's Tailwind 4 app under its development server
  (`vite dev`, where `esm-env`'s `DEV` is true, as an adopter meets the warning), on its route `/sticky`, which mounts
  the table only when "Mount" is pressed, so the test's styles are in place before the check runs; the route offers
  "Toggle stickyHeader", a sortable Name, a pager and "New rows". The first row going green shows that `DEV` is true
  there. One row runs under the app's production server, where `DEV` is false.
- Traces: PRD-B14, PRD-D3.

**STK-16** With `stickyHeader`, while the header row is stuck, it MUST paint over the body rows that scroll under it,
and its bottom rule MUST stay drawn.
- Examples (the test runs every row; `stickyTop` 48 with the bar; each Date cell holds, after its link, a positioned
  element (`position: relative`) with the text "Due"; the window scrolled down 3000 px; the test first asserts that the
  header is stuck and that some links and "Due" elements lie under it):

  | Tokens | Check |
  |---|---|
  | none | at the centre of each "Go <row>" link and "Due" element whose centre lies inside the header row's box, the topmost element is the header row or inside it |
  | the example token set | the same |
  | none | the header row's bottom rule (THEME-10) is drawn: in a screenshot, the pixel row 1 px above the header row's bottom edge, under Code's header cell, has the rule's colour |

- Reason: a header that shows the rows through it cannot be read (PRD-T2: the header is opaque over rows); a stuck
  cell of a collapsed-border table leaves its border behind in all three engines (MEASURED 2026-12-08), so the rule
  that separates the labels from the values would vanish.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-B14.

**STK-03** Each column with `sticky` MUST stay at its inline-start offset while the document scrolls sideways, the
offset being the sum of the widths of the sticky columns before it.
- Examples (the test runs every row; `stickyHeader`; 30 columns as in STK-09, Name and Code `sticky`; the window
  scrolled right 2000 px; offsets measured from the viewport's left edge, within 1 px, on the column's header cell and
  on each of its body cells in view):

  | Selection, child rows | Left edge of the box column | of the details column | of Name | of Code |
  |---|---|---|---|---|
  | off, off | - | - | 0 | Name's width |
  | on, off | 0 | - | the box column's width | the box column's and Name's widths |
  | on, on | 0 | the box column's width | the box and details columns' widths | those and Name's width |

- Reason: the identifying columns stay in view beside the values being read; the component computes the offsets, so
  the application gives none (PRD-B14, section 5.1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14.

**STK-05** The offsets of sticky columns MUST follow a change of their widths, their visibility or their given order,
and reach every body cell drawn later.
- Examples (the test runs every row; as STK-03 without selection; after the change and a new sideways scroll; widths
  measured):

  | Change | Left edge of Code |
  |---|---|
  | `columnState.widths.name` from 200 to 250 (resizable) | 250 |
  | Name hidden | 0 |
  | the `sticky` of Name becomes false | 0, and Name scrolls with the rest |
  | `columns` given with Code before Name, both `sticky` | 0, and Name's left edge is Code's width |
  | the rows change so that a Name cell holds a longer text and Name grows wider (not resizable) | Name's new width |
  | the rows replaced by rows of other ids with the same texts, so no width changes | Name's width, on each body row in view |
  | Name's cells hold a text 20 % of the viewport's width wide (an application class), the viewport resized from 1280 to 640 by 800 | Name's new width, which the test first asserts is about half the old |

- Reason: offsets from stale widths would cover or uncover columns (PRD-B14: correct after resize, reorder and hide).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14.

**STK-06** Under `dir="rtl"`, sticky columns MUST stay at the inline start, the right edge, while the document scrolls
sideways.
- Example: as STK-03 without selection, the page's `html` element with `dir="rtl"`, the window scrolled 2000 px
  towards the inline end: Name's right edge is within 1 px of the viewport's right edge, and Code's right edge is
  Name's width to the left of it.
- Reason: logical properties mirror the layout in right-to-left (PRD-B14, PRD-I3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14, PRD-I3.

**STK-07** Sticky columns MUST stay first, in their given order, when columns move: no grip, no move buttons, and no
move or drop places a column before or between them (COL-08 to COL-14 apply to the other columns).
- Examples (the test runs every row; Name and Code `sticky`, `oncolumnstate` passed):

  | Steps | Result |
  |---|---|
  | Name's and Code's header cells | no grip |
  | press "Columns" | the entries of Name and Code hold no "Move earlier" or "Move later"; "Move earlier Date" has `aria-disabled="true"` |
  | drag Date's grip over Name's header cell, not released | no landing mark on Name's header cell (COL-39) |
  | drag Date's grip to Name's header cell | no `oncolumnstate` call |
  | `columnState.order` `['date', 'code', 'name']` | Name, Code, Date |
  | 30 columns, `columnState.order` `['date', 'code', 'name']`, press "Move later Date" | one `oncolumnstate` call, whose `order` starts `name`, `code`, Column 04's id, `date` |

- Reason: moving a sticky column would break the offsets the user reads by (PRD-B11, PRD-B14).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B11, PRD-B14.

**STK-08** A control inside the component that receives keyboard focus MUST NOT be left fully hidden by the bar, the
stuck header or a sticky column, and the component MUST scroll it clear of them itself, its outline's reach beyond its
box (the outline's width and offset, where it has one) counted as part of it (THEME-71): by the least whole number of
px that puts its block-start side below the bar (with `stickyHeader`) and, in a body or footer row while the header
is stuck, below the header row, and its inline-start side past the last sticky cell of its own row, while it stays in
the viewport; where the control is larger than the room left, or no whole number of px brings it in, its start
sides win. It MUST NOT scroll for the `table` element or the region of any SvelteDT table (a table nested in a detail
row too), for a control inside a sticky cell on the inline axis, for a control in a row without a sticky cell on the
inline axis, for a control in no row of the table (the skip link and its target) without `stickyHeader`, where only
the region would scroll, for a control inside a popover or a modal dialog that does not hold the table, or for focus
that does not match `:focus-visible`.
- Examples (the test runs every row; `stickyHeader`, `stickyTop` 48 with the bar, Name and Code `sticky`, 30 columns,
  selection on, 50 rows (12 for a walk; the test first asserts that a walk's page scrolls more than 300 px) and
  Column 30's cells holding a link "Far <row>", unless the row says otherwise; "the walk": Tab forward from
  "Before the table" through every control of the component, then Shift+Tab back from the last one,
  waiting two frames after each key; after each key of the walk the focused control's box intersects the viewport, its
  block-start side is not above the bar's block-end side nor, for a control in a body or footer row while the header
  is stuck, above the header row's, and, for a control in a non-sticky cell of a row that has a sticky cell, its
  inline-start side is not before the inline-end side of that row's last sticky cell; the links "Go <row>" and "Far
  <row>" are the body controls that pass under them; "a key press, then focused": the test presses Shift, focuses the
  control by script, asserts that it matches `:focus-visible` and waits two frames):

  | View | Then |
  |---|---|
  | 1280 by 800 (the test first asserts that the header is sticky) | the walk |
  | 1280 by 800, `dir="rtl"` on the page's `html` element | the walk |
  | 1280 by 800, `scroll-behavior: smooth` on the page's `html` element (the test first asserts that it is in effect: a scroll by script 300 px down has not ended two frames later) | the walk, each check read once the window's scroll position is the same in two frames in a row (a check still waiting after 300 frames fails) |
  | the zoom view, `stickyTop` 100 (the test first asserts that the header is not sticky) | the walk |
  | the 320 view (the test first asserts that the header is not sticky) | the walk |
  | the 320 view, no `stickyHeader`, no bar: the region scrolls sideways | the walk, its inline check only |
  | 1280 by 800, the window scrolled so that "Go Row 020" lies half under Code | a key press, then that link focused: its inline-start side lies its outline's reach, within 1 px, past Code's inline-end side |
  | 1280 by 800, the window scrolled so that "Go Row 020" starts 10 px above the stuck header row's block-end side; the same for a link "Foot link" in Date's footer cell | a key press, then that link focused: its block-start side lies its outline's reach, within 1 px, below the header row's block-end side |
  | the zoom view, `stickyTop` 100, the window scrolled so that "Go Row 005" starts 10 px above the bar's block-end side | a key press, then that link focused: its block-start side lies its outline's reach, within 1 px, below the bar's block-end side |
  | no `stickyHeader`, no bar, the table inside an application `dialog` opened with `showModal()`, the region scrolled so that "Go Row 001" lies half under Code | a key press, then that link focused: its inline-start side lies its outline's reach, within 1 px, past Code's inline-end side |
  | no `stickyHeader`, no bar, an 8 px border at the region's inline start, the viewport narrowed so that "Go Row 001" ends past the region's inner end (`clientLeft + clientWidth` from its left) by less than the room before it | a key press, then that link focused with `preventScroll`, so only the component's scroll moves it (WebKit's own focus scroll brings its focus ring in too, about 1.4 px past the least distance): its inline-end side lies its outline's reach, within 1 px, before the inner end |
  | 1280 by 800, a text field "Note Row 020" after the link in row 20's Date cell, the window scrolled so that it lies half under Code | a mouse click on its visible half: it is the focused element, and its inline-start side lies its outline's reach, within 1 px, past Code's inline-end side |
  | the same, the field's `outline: none` set by the application (the browsers still report its outline's width) | the same, with no reach: its inline-start side lies within 1 px of Code's inline-end side |
  | 1280 by 800, a button "Mark Row 020" 0 by 0 px with a ring 2 px wide and 1 px out, after the link in row 20's Date cell, the window scrolled by whole px so that it lies 1 px or more under Code | a key press, then that button focused: its inline-start side lies its outline's reach, within 1 px, past Code's inline-end side |
  | 1280 by 800, the window scrolled 600 px down and 100 px sideways | a key press, then Name's sort button focused, then the box of the row whose top is nearest the viewport's middle: the window's scroll position is unchanged after each |
  | no `stickyHeader`, no bar, the region scrolled 100 px sideways | Tab from "Before the table" onto the skip link, then Enter (focus moves to its target after the region): the region's scroll position is unchanged after each |
  | 1280 by 800, `detail` with row 1 expanded, its detail holding the link "Open Row 001" after a text; the window scrolled sideways 100 px | Tab from the control before "Open Row 001" onto it: the window's scroll position is unchanged |
  | 1280 by 800, `detail` with row 1 expanded, its detail holding a nested SvelteDT table (`status 'stopped'`, `onretry` passed, which passes `status 'loading'`); the window scrolled so that the nested table starts 10 px above the stuck header row's block-end side | a key press, then its "Try again" focused, then Enter (focus moves to the nested `table` element, A11Y-30): the window's scroll position is unchanged |
  | 1280 by 800, the window scrolled down and sideways so that a "Go <row>" link lies half under Code | a mouse click on it: the window's scroll position is unchanged (and in Chromium and Firefox, where a click focuses a link, it is the focused element) |
  | 1280 by 800, an application `popover` element in row 1's Date cell, shown at the viewport's top left, holding a button | a key press, then that button focused: the window's scroll position is unchanged |
  | 1280 by 800, an application `dialog` in row 1's Date cell opened with `showModal()` at the viewport's top left, holding a button | the same |
  | FILT-50's page, `stickyHeader`, `stickyTop` 48, 60 rows, `overflow-anchor: none` on the page's `html` element, Name hidden with its text filter applied; the window scrolled so that the region starts 20 px above the viewport | Enter on Name's badge, focused without a scroll (focus moves to the region, which matches `:focus-visible`): the window's scroll position is unchanged |
  | a simulated DOM without layout (jsdom, where an adopter's unit tests run), Name `sticky`, no `stickyHeader` | a key, then Name's sort button focused, then two frames: no error is reported and nothing scrolls |

  A control the mouse focused that gains its focus ring on a later key press gets no focus event, so nothing scrolls;
  it was clickable, so it is not fully hidden. A click into a text field matches `:focus-visible` and is scrolled
  clear: the caret would otherwise sit under a sticky column. An application element with `position: fixed` inside a
  cell is not exempt (a stated limit).
- Reason: WCAG 2.4.11 (PRD-A1, section 4.3, PRD section 5.1). `scroll-margin` alone does not do it: on Tab, Chromium
  and WebKit ignore its inline-start side (decision record 018). The focus scroll of the browser comes first, so the
  component measures a frame later; with `scroll-behavior: smooth` that frame comes before the animation moves, so it
  also keeps the far side in view, or its own scroll would end the animation short.
- Layer: real browser (Chromium, Firefox, WebKit); the jsdom row in the simulated DOM.
- Traces: PRD-B14, PRD-A1.

**STK-11** For invalid sticky input the table MUST render the alert of RND-05 and write the console line of RND-17 for
the code below.
- Examples (as RND-05; the test runs every value in the row: one element with `role="alert"` holding `invalidInput`'s
  text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `stickyTop` is -1, `NaN` or `Infinity` | `stickyTopInvalid` | "The sticky top offset is not a valid number." |
  | `stickyHeader` is `"true"` or 1 (null or undefined is the default, false) | `variantInvalid` | "A table variant setting is not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15, FILT-32, COL-25, SEL-10 and
  CHILD-09 first, in that order.
- Reason: a header stuck at a wrong place hides rows (PRD-B16).
- Layer: component.
- Traces: PRD-B16, PRD-B14.

**STK-13** Without `stickyHeader`, each column with `sticky` MUST stay at its inline-start offset inside the region while
the region scrolls sideways.
- Example: no `stickyHeader`, 30 columns as in STK-09, Name and Code `sticky`; the region scrolled to `scrollLeft` 2000:
  Name's left edge is within 1 px of the region's inner left edge, and Code's is Name's width to the right of it.
- Reason: sticky leading columns serve wide tables in either layout (PRD-B14); without the sticky header the region is
  the scroll container (A11Y-12).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14.

**STK-17** A sticky column's cells MUST paint over the cells that scroll under them, and the stuck header row over the
sticky columns' body cells. Without a sticky column, a cell MUST NOT be sticky.
- Examples (the test runs every row; in the first three rows, 30 columns, Name and Code `sticky`, Code given a class
  12rem wide so that Date's content fits inside it; each Date cell holds, after its link, the positioned element "Due"
  of STK-16; scrolled sideways until Date's left edge is at Code's; Code's inline extent is from its offset to its
  offset plus its width; the test first asserts that Date's header cell and some "Go <row>" links lie inside it; the
  last two rows set their own layout, with no scroll and no "Due"):

  | Layout | Check |
  |---|---|
  | `stickyHeader`, the window scrolled | at the centre of Date's header cell and of each "Go <row>" link and "Due" element inside Code's inline extent, the topmost element is Code's cell of that row or inside it |
  | no `stickyHeader`, the region scrolled | the same |
  | `stickyHeader`, `stickyTop` 48 with the bar, the window also scrolled down about 3000 px, to where a body row's centre lies inside the header row's box | at the centre of each Name and Code body cell whose centre lies inside the header row's box, the topmost element is the header row or inside it |
  | 30 columns, Name and Code `sticky`, no `stickyHeader`, a footer row | the computed `background-color` of Name's and Code's header and footer cells is opaque |
  | the 3 columns, none `sticky`, no `stickyHeader`, selection, child rows and a footer row | no cell's computed `position` is `sticky` |

- Reason: a sticky column that shows the values scrolling under it cannot be read (PRD-B14, PRD-T2: opaque over rows);
  a sticky cell is positioned, so without a sticky column and without `stickyHeader`, where the table is no stacking
  context, it would paint over an application's positioned content around the table.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14, PRD-T2.

**STK-18** A sticky column's body cells MUST show their row's surface: the stripe of THEME-62 and the hover colour of
THEME-63 as the row's other cells do (a sorted sticky column shows its rank's surface, THEME-25 and THEME-41).
- Examples (the test runs every row; `stickyHeader`, 30 columns, Name `sticky`, no token, the window scrolled right
  2000 px; the
  rows r1 to r4 are the page's first four; the test first asserts that the surface, the stripe and the hover colour
  differ):

  | Row | Name's cell's computed background |
  |---|---|
  | r1, r3 | the stripe |
  | r2, r4 | the surface, `Canvas` |
  | r2 under the pointer (where the pointer can hover) | the hover colour |
  | r2, its Name cell given by `cellClass` a class whose rule of one class sets a background, in a file loaded before the package's stylesheet (THEME-11) | that class's colour |

- Reason: a sticky cell needs a background of its own to cover what scrolls under it, which must still be its row's
  (PRD-T6); THEME-20 counts the stripe, this statement reaches the sticky cells.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6, PRD-B14.

**STK-19** With a footer row (section 20), the footer cells of the sticky columns, the box column's and the details
column's included, MUST stay at their columns' offsets and paint over the footer cells that scroll under them.
- Examples (the test runs every row; `stickyHeader`, 30 columns, Name and Code `sticky`, Code as in STK-17, Name
  `footer 'Total'`, Date `footer 'Last'`; the window scrolled down to the page's end; each footer cell's left edge is
  within 1 px of its column's header cell's, which is at its STK-03 offset):

  | Selection, child rows, scroll | Check |
  |---|---|
  | off, off, right 2000 px | Name's and Code's footer cells' left edges |
  | on, on, right 2000 px | the box column's, the details column's, Name's and Code's footer cells' left edges |
  | off, off, until Date's left edge is at Code's | at the centre of the text "Last", the topmost element is Code's footer cell |

- Reason: a footer row whose sticky cells scrolled away would set the totals beside the wrong columns (PRD-B28,
  PRD-B14).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B14, PRD-B28.

## 15. Child rows (CHILD, milestone 6)

These statements add the snippet `detail` (called with `{ row }`), `detailName({ row })` (the accessible name of that row's
disclosure button), `expanded` (a list of the row ids whose details are open; default empty) and the callback
`onexpand(next)`, called with the whole next `expanded` list (PRD-B27). The application owns which rows are open; the
table shows what `expanded` says. A row id is in `expanded` when an entry is the same row id (Conventions). The pattern is a disclosure button in a leading column of its own, as the practice check of 2026-11-19 found in
the accessible examples (Adrian Roselli's expandable rows, FETCHED); DataTables' row-details example uses an unnamed
cell (FETCHED; `docs/departures.md`). In the examples the rows are r1 `{ id: 'r1', name: 'Beta' }` and r2
`{ id: 'r2', name: 'alpha' }`, `detailName: ({ row }) => 'Details for ' + row.name`, a `detail` snippet holding the paragraph
"More about <name>" and a link "Open <name>", and `onexpand` passed. The columns are those of section 12.

**CHILD-01** With `detail`, the table MUST show a leading column whose header cell is a `th` with `scope="col"` that
holds the word `detailsColumn` ("Details") hidden visually, and whose body cells each hold one button named by
`detailName({ row })`.
- Examples (the test runs every row):

  | Props | Leading columns, in order |
  |---|---|
  | `detail` given | the details column, then Name |
  | `detail` and `selection` given | the box column, the details column, then Name |
  | `detailName` and `onexpand` given, no `detail` | none: three column headers, none named "Details", and no button whose name starts with "Details for" |
  | `detail` given, and a fourth given column labelled "Details" | the details column first; no alert; two column headers named "Details" |

  The header cell of the details column is a `th` with `scope="col"` whose accessible text is "Details" and whose
  visible text, its text outside the element with `sdt-sr-only`, is empty. A given column labelled "Details" is no
  fault: its header is a different cell.
- Reason: a disclosure button the user can reach in every row, named by its row (PRD-B27); a column header names what
  the column holds, and it is a column header as every other (A11Y-02).
- Layer: component.
- Traces: PRD-B27, PRD-A1, PRD-A2.

**CHILD-02** A row's button MUST have `aria-expanded="true"` exactly while its row id is in `expanded`.
- Examples (the test runs every row): `expanded` `['r1']`: "Details for Beta" has "true", "Details for alpha"
  "false"; `expanded` `[]`: both "false"; `expanded` `['r9']` (not on the page): both "false", and no fault;
  `getRowId` giving the number 7 for r1 and 'r2' for r2, and `expanded` `['7']`: "Details for Beta" has "true",
  "Details for alpha" "false".
- Reason: assistive technology says whether the details are open (APG disclosure, FETCHED; PRD-B27).
- Layer: component.
- Traces: PRD-B27.

**CHILD-03** A press on a row's button MUST emit `onexpand` once with the whole next `expanded` list: a new list
holding the entries of `expanded` in their order (none when `expanded` is left out), with the row's id, as `getRowId`
gave it, added at the end when its row is closed, or with every entry that is the same row id left out when it is
open. The `expanded` list given is not changed.
- Examples (the test runs every row; one press, as "emits once" defines it; after every row that gives `expanded`, the
  given list is unchanged and is not the list of the call):

  | `expanded` | Press | `onexpand` receives |
  |---|---|---|
  | `[]` | "Details for Beta" | `['r1']` |
  | `['r1']` | "Details for Beta" | `[]` |
  | `['r9', 'r2']` (r9 not on the page) | "Details for Beta" | `['r9', 'r2', 'r1']` |
  | `['r9', 'r1', 'r2']` | "Details for Beta" | `['r9', 'r2']` |
  | `[]`, with `getRowId` giving the number 7 for r1 and 'r2' for r2 | "Details for Beta" | `[7]` |
  | `['7', 7]`, with `getRowId` giving the number 7 for r1 and 'r2' for r2 | "Details for Beta" | `[]` |
  | left out | "Details for Beta" | `['r1']` |

- Reason: every state the table receives as one value comes back whole, as `onsort(next)` and `onfilters(next)` do
  (the owner's decision of 2026-12-05): an application writes `expanded = next`. Ids of rows on other pages stay, since
  rows come and go between pages; the row's id is handed back as given (RND-05's numeric ids). One press is one change
  (PRD-B27, PRD-B2).
- Layer: component.
- Traces: PRD-B27, PRD-B2.

**CHILD-04** A press MUST change nothing on screen until `expanded` changes.
- Example: an `onexpand` that changes nothing; press "Details for Beta": its `aria-expanded` stays "false" and no
  detail row appears.
- Reason: the application's state is the only source of truth (PRD-B2).
- Layer: component.
- Traces: PRD-B27, PRD-B2.

**CHILD-05** Each open row MUST be followed by exactly one detail row: one cell spanning every shown column, filled by
`detail`, called with `{ row }` of that row.
- Examples (the test runs every row; three data columns):

  | `expanded` | Rows of the body, in order |
  |---|---|
  | `['r1']` | r1, a detail row with "More about Beta", r2 |
  | `['r1', 'r2']` | r1, its detail row, r2, its detail row |
  | `[]` | r1, r2 |

  The detail row's one cell has `colspan` equal to the number of shown columns, the box and details columns included:

  | Columns | `colspan` |
  |---|---|
  | Name, Code, Date, details column | 4 |
  | Code hidden | 3 |
  | with `selection` | 5 |

- Reason: the details belong under their row, across the whole width (PRD-B27).
- Layer: component.
- Traces: PRD-B27.

**CHILD-17** With `detail`, the body cell that holds the empty message (STATE-03) or the stopped message (STATE-20)
MUST span the details column too.
- Examples (the test runs every row; `detail` and three given columns):

  | Props | Body |
  |---|---|
  | `rows []` | one cell, with `colspan="4"`, holding "No data." |
  | `status 'stopped'`, rows r1 and r2, `expanded` `['r1']` | one cell, with `colspan="4"`, holding "Loading stopped"; no button named "Details for Beta" and no detail row |
  | `selection` given too, `rows []` | one cell, with `colspan="5"`, holding "No data." |

- Reason: a message squeezed beside an empty details column reads as a row's value, as SEL-13 says for the box column
  (PRD-B15).
- Layer: component.
- Traces: PRD-B27, PRD-B15.

**CHILD-14** An open row's button MUST name its detail row in `aria-controls`, and a closed row's button MUST have no
`aria-controls`.
- Example: `expanded` `['r1']`: "Details for Beta" has `aria-controls` holding the detail row's id; "Details for alpha"
  has none.
- Reason: the APG disclosure's optional reference, and a reference never points at nothing (FETCHED, practice check of
  2026-11-19).
- Layer: component.
- Traces: PRD-B27.

**CHILD-15** The live count MUST count data rows only, not detail rows.
- Example: `expanded` `['r1']`, `status 'ready'`: the live count of A11Y-05 says "2 rows displayed".
- Reason: a detail row is part of its row, not a row of the data (PRD-A4).
- Layer: component.
- Traces: PRD-B27, PRD-A4.

**CHILD-11** Each detail row's id MUST meet ID-01 to ID-03 and be resolved from its row's button by `aria-controls`.
- Examples (the test runs every row):

  | Set-up | Check |
  |---|---|
  | two tables side by side, both with r1 open | their detail-row ids differ, and each `aria-controls` names a row inside its own table |
  | a row whose id is "a b", open | its detail row's id holds no white space, and the button's `aria-controls` resolves to it |
  | a server-rendered table with r1 open, hydrated as in ID-03 | the detail row's id and the reference are the same before and after |

- Reason: a reference that resolves into a neighbour, or one split at a space, reads the wrong thing (PRD-B18).
- Layer: component.
- Traces: PRD-B18, PRD-B27.

**CHILD-06** After `rows` changes to the same row ids in another order, each detail row MUST be rendered by the same
element as before, as RND-15 states for the rows.
- Example: `expanded` `['r1']`; the rows come again as new objects in the order r2, r1: r1's detail row is the same
  element (`===`), now after r1 in the new order. Break that turns it red: the detail rows keyed by index.
- Reason: a row keeps its detail row when rows come in another order (PRD-B27, PRD-B1); state inside the snippet stays
  with its row.
- Layer: component.
- Traces: PRD-B27, PRD-B1.

**CHILD-07** After a press on a row's button, focus MUST stay on that button.
- Example: focus "Details for Beta", press Enter; `expanded` becomes `['r1']`: focus is on "Details for Beta"; press
  Enter again, `expanded` becomes `[]`: still there.
- Reason: the user toggles the details from one place (PRD-A3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27, PRD-A3.

**CHILD-13** When `expanded` closes a detail while focus is inside it and its row stays, focus MUST move to that row's
button.
- Examples (the test runs every row):

  | Steps | Focus after |
  |---|---|
  | `expanded` `['r1']`; focus the link "Open Beta"; `expanded` becomes `[]` | "Details for Beta" |
  | `rows` [r1, r2], `expanded` `['r1']`; focus "Open Beta"; `rows` [r2, r1] and `expanded` `[]` at once (moved later) | "Details for Beta" |
  | `rows` [r2, r3, r1], `expanded` `['r1']`; focus "Open Beta"; `rows` [r1, r2, r3] and `expanded` `[]` at once (moved earlier) | "Details for Beta" |
  | `rows` [r1, r2], `expanded` `['r1']`; focus "Open Beta"; `rows` [r2, r4, r1] and `expanded` `[]` at once (moved, a row added) | "Details for Beta" |

- Reason: focus must never fall to the page body (PRD-A3); the button is where the user opened the details. Where the
  row moves, the window may follow focus to the button's new place: the change is the application's, and a keyboard
  user must still see where focus is.
- Layer: real browser (Chromium, Firefox, WebKit). Under Svelte's `experimental.async` compile option the example
  runs in the simulated DOM only (the gate's async unit run, #616).
- Traces: PRD-B27, PRD-A3.

**CHILD-08** The details column MUST stay in place as the box column does (SEL-09): directly after it, before every
data column.
- Examples (the test runs every row; `oncolumnstate` passed):

  | Steps | Result |
  |---|---|
  | press "Columns" | no checkbox for the details column |
  | its header cell | no grip |
  | `columnState.order` `['date', 'name', 'code']` | the details column, then Date, Name, Code |
  | drag Date's grip to the details column's header cell | no `oncolumnstate` call |
  | press "Move earlier Date" twice, the state following each | `order` `['date', 'name', 'code']`; the details column still directly before Date |

- Reason: the disclosure buttons are where every row starts, like the boxes (PRD-B27, PRD-B11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27, PRD-B11.

**CHILD-12** While columns are resizable (section 12), the details column MUST be drawn 40 CSS px wide with no separator,
and the table's width MUST count it, as SEL-12 states for the box column.
- Example: `detail`, `selection` and `widths` `{ name: 200, code: 120, date: 120 }`: the details column's header cell is
  40 px wide (within 1 px), holds no element with role `separator`, and the table is 520 px wide.
- Reason: the column holds one button and is no data (INFERRED: 40 px leaves room for a 24 by 24 target and its focus
  indicator); the sum keeps COL-33's rule (PRD-B12, PRD-B27).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27, PRD-B12.

**CHILD-20** While columns are not resizable, the details column MUST be as wide as its content and take no share of
the table's free width, as SEL-14 states for the box column.
- Examples (the test runs every row): SEL-14's views with the details column: row r1's details cell is as wide as its
  details button plus the cell's paddings and borders, within 1 px, 54 px at 1280 px (MEASURED before this statement:
  about 181 px).
- Reason: as SEL-14's (PRD-B27); CHILD-12's 40 px stays while columns are resizable.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27.

**CHILD-16** The Tab order MUST reach, in each row, its box, its details button and its cells' controls, then the
controls of its open detail row, before the next row.
- Example: `selection` given, the Name cells hold a link "Go <name>", `expanded` `['r1']`: Tab from "Select all rows on
  this page" through the header's controls reaches "Select row Beta", "Details for Beta", "Go Beta", "Open Beta",
  "Select row alpha", "Details for alpha", "Go alpha", in that order.
- Reason: reading order and Tab order match (WCAG 2.4.3; PRD-A3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27, PRD-A3.

**CHILD-18** A row's details button MUST show its icon a quarter turn clockwise from its closed position, pointing down
where it pointed right, exactly while the button has `aria-expanded="true"`, and the turn MUST take effect at once.
- Examples (the test runs every row; the icon is the button's `svg` element, read once as soon as the button's
  `aria-expanded` has its new value; "a quarter turn" is a computed `transform` whose matrix has a and d within 1e-6 of
  0, b within 1e-6 of 1 and c within 1e-6 of -1, and "no turn" is `none`):

  | Steps | "Details for Beta" | "Details for alpha" |
  |---|---|---|
  | the page loaded, `expanded` `[]` | no turn | no turn |
  | press "Details for Beta" | a quarter turn | no turn |
  | press "Details for Beta" again | no turn | no turn |

- Reason: the open state must show to the eye, not only to assistive technology (PRD-B27): DataTables' control turns
  its triangle from pointing right to pointing down while the row's child row is shown (FETCHED 2026-12-07, DataTables
  3.1.5's `dt-control`). At once, since an animated turn would need a reduced-motion variant and adds nothing
  (INFERRED). The icon is not mirrored under `dir="rtl"`, as DataTables' is not: a stated limit.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27.

**CHILD-19** An open detail row MUST be divided as a body row is: the divider of THEME-59 below its row's cells and
below its own cell, and, where the detail row is the body's last row, the rule below the last row on its cell instead.
- Examples (the test runs every row; "the divider" is a 1 px solid block-end border of
  `color-mix(in srgb, CanvasText 15%, Canvas)` and "the rule" one of `color-mix(in srgb, CanvasText 30%, Canvas)`, each
  colour computed on a reference element of the same page, as THEME-59 computes them):

  | `expanded` | Cells | Block-end border |
  |---|---|---|
  | `['r1']` | r1's cells | the divider |
  | `['r1']` | r1's detail row's cell | the divider |
  | `['r1']` | r2's cells | the rule |
  | `['r2']` | r2's cells | the divider |
  | `['r2']` | r2's detail row's cell | the rule |

- Reason: PRD-T17's light dividers between rows. DataTables draws its divider above every body row but the first, a
  child row included, so a line lies between a row and its child row and another above the next row, if any; with no
  footer it draws its header's rule below the body's last row, a child row included (FETCHED 2026-12-07, DataTables
  3.1.5's `row-border`, `display` and `dt-empty-footer`). THEME-59's rule below the last row is that rule.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B27, PRD-T17.

**CHILD-09** For invalid child-row input the table MUST render the alert of RND-05 and write the console line of RND-17
for the code below.
- Examples (as RND-05; the test runs every row and every alternative in it: one element with `role="alert"` holding
  `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `detail` is given and is not a function | `detailInvalid` | "The row details are not valid." |
  | `detail` is given, and `detailName` or `onexpand` is not given or is not a function | `detailInvalid` | "The row details are not valid." |
  | `expanded` is given and is not a list | `detailInvalid` | "The row details are not valid." |
  | `expanded` holds an entry that is neither a string nor a finite number (a row object, `null`, `NaN`) | `detailInvalid` | "The row details are not valid." |
  | `detail` is given, and `detailName` returns an empty text, a value that is not a text, or throws, for r1 | `detailInvalid` | "The row details are not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15, FILT-32, COL-25 and SEL-10 first,
  in that order. An id in `expanded` that is on no row of the page is no fault (rows come and go between pages). The
  alert and the console line hold no value taken from the rows or a thrown error (as RND-09): with a `detailName` that
  throws an error saying "token-9", "token-9" is in neither.
- Reason: a disclosure button with no name, or one that does nothing, misleads (PRD-B16, PRD-B3); an entry that can be
  no row id, such as the row object in place of its id, would open nothing and say nothing.
- Layer: component.
- Traces: PRD-B16, PRD-B27.

**CHILD-10** Every fixed word of the child rows MUST come from a prop with an English default.
- Example (as RND-06): `detailsColumn` "Details" (CHILD-01).
- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: component.
- Traces: PRD-I1.

## 16. Accessibility conformance: the skip link, focus, scroll, keys and names (A11Y, milestone 7)

These statements close PRD-A3 and PRD-A9 for every intent of sections 7 to 15, and state 2.1.4 and 2.4.6 of PRD
section 4.3. "Every intent" is the list of the intents' examples below, one row each; a table in these examples has
every feature on: sortable columns, a pager, a text and a categorical filter, the global search, `onreset`, the
chooser with resizable columns, selection and child rows, `oncancel` and `onretry`, and 30 rows: the site's full
page (`spec/site.md` FULL-01 and FULL-02).

**A11Y-36** The "Skip past table" link MUST be the component's first focusable element.
- Example: a `heading` snippet holding the link "All orders" and an `actions` snippet holding "Export": Tab from the
  element before the component lands first on "Skip past table", then on "All orders", then on "Export".
- Reason: a keyboard user meets the way past the table before its other stops (PRD-A9). A11Y-10's sequences start
  with it; A11Y-12's starts at "Export", after it.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A9.

**A11Y-48** Activating the skip link MUST move focus to a target at the end of the table that only script can focus.
- Example: Enter on "Skip past table": focus is on an element after the region, inside the component, with
  `tabindex="-1"` and no control in it; the next Tab reaches the first focusable element after the component (a
  `Pagination` the application places after the table included); `location.hash` and `history.length` are unchanged;
  in a viewport too short for the table, the target is in the viewport after the press. Second example: with
  `status="stopped"` and `onretry`, the next Tab after the press does not reach "Try again".
- Decided at plan review (2026-12-09): the link keeps its `href` to the target, so it works before hydration, and its
  press does not navigate: a fragment navigation would change the application's URL and history and reach a hash
  router as a route.
- Reason: with selection a 1000-row page has over a thousand Tab stops; the link lets a keyboard user pass the table in
  one step (PRD-A9).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A9, PRD-A3.

**A11Y-46** The skip link MUST be visible exactly while it has focus.
- Examples (the test runs every row, on the full page and on a page whose region starts the component): not focused:
  its box lies outside the viewport or measures at most 1 by 1 CSS px, and a shot of the viewport and the page's
  scroll width are the same with the link `display: none`; focused: its box lies inside the viewport, at least 24 by
  24 CSS px, its text is drawn (its computed `clip` is "auto", its `clip-path` "none", and its `opacity` not 0), the
  element at its centre is the link, and no other child of the component has moved.
- Reason: a sighted keyboard user sees where focus is; others are not shown a control they do not need (PRD-A9, PRD-A10,
  WCAG 2.4.7).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A9, PRD-A10.

**A11Y-37** After every intent, focus MUST be on the control that acted or elsewhere inside the component, never on the
page body.
- Examples (the test runs every row, by keyboard; `document.activeElement` after the application's state follows):

  | Intent |
  |---|
  | a sort press; a pager press; a page-size choice |
  | Enter in a text filter; a categorical option's toggle; a badge press; "Clear column filters"; "Reset table" |
  | Enter in the search field |
  | a chooser checkbox; "Move later Code" (Name is sticky, STK-07); "Wider Name"; Right on a separator |
  | a filter button (its dialog opens); Escape in an open filter dialog; "Columns"; "More actions Code"; Escape in the open chooser |
  | a row box; the header box; a details button |
  | "Cancel" while loading; "Try again" after a failure |

- Reason: a focus that falls to the body throws the keyboard user back to the start of the page (PRD-A3, WCAG 2.4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-38** The intents in the rows of A11Y-37 after its first MUST NOT scroll the window.
- Examples (the test runs every row of A11Y-37 but its first, which A11Y-17 states, as A11Y-17 does: the window starts
  mid-page, the row count stays the same, the page sets `overflow-anchor: none`, and the scroll position is read
  before the intent and after the new state is painted). Breaks that turn it red: the table calls `focus()` without
  `preventScroll` on a control it moves focus to, or `scrollIntoView` on a row.
- Reason: users keep their place; only the skip link may scroll (PRD-A3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-54** On the full page, the Tab order MUST reach the component's stops in their reading order: the `actions`
snippet's controls, the search field, the badges, the `criteria` snippet's controls, "Clear column filters", "Reset
table" and "Columns", the region while it is a stop, the header box, then for each shown column in its shown order its
sort button, its filter button where it has one and its separator, then each row's stops (CHILD-16), then "Try again"
where it shows (the stopped state has no rows).
- Examples (the test runs every row at 1280 by 800 CSS px, where the region is no stop (A11Y-12 places it); Tab from
  the page's heading reaches the skip link (A11Y-36) and then exactly these stops, and the next Tab leaves the
  component):

  | Page | Stops after "Skip past table" |
  |---|---|
  | three rows a page, Name's text "e" applied | "Clear selection", "Search", "Clear filter Name: contains “e”", "Dates", "Clear column filters", "Reset table", "Columns", "Select all rows on this page", "Name", "Filter Name", "Name width", "Code", "Filter Code", "Code width", "Date", "Date width", "Select r4", "Details for r4", "Select r5", "Details for r5", "Select r6", "Details for r6" |
  | three rows a page, nothing applied | the same without the badge and "Clear column filters", then for r1, r2 and r3 in turn "Select <id>", "Details for <id>", "Open <id>", "Actions for <id>" |
  | three rows a page, nothing applied, "Move later Code" pressed and r1's details open | the bar as in the row above, "Select all rows on this page", "Name", "Filter Name", "Name width", "Date", "Date width", "Code", "Filter Code", "Code width", then the rows as in the row above (r1's detail row holds no control) |
  | `status=stopped` (FULL-07) | "Clear selection", "Search", "Dates", "Reset table", "Columns", the header's stops as above, "Try again" |

- Reason: keyboard users meet the controls in the order they see them (WCAG 2.4.3). The source of the order is the
  document: the bar above the table holds its controls on one line in document order (FILT-45, FILT-31, COL-29), the
  header row and the rows follow it, and "Try again" follows the region (STATE-25); the component gives no element a
  positive `tabindex` and reorders nothing by CSS, so the Tab order is that order. A moved column moves its header
  cell and its cells in the document (COL-09), an open detail row follows its row (CHILD-16), and under `dir="rtl"`
  the reading order stays the document order (I18N-02). A11Y-10 states the order without the later groups' controls,
  and the place of the `heading` snippet's controls before the `actions` snippet's, which the full page does not
  have; this statement adds the later groups' controls, on the page that has them.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A3.

**A11Y-55** Hovering or focusing a control of the later groups MUST NOT make content appear, other than the focused
element's own focus indicator and the skip link (A11Y-46).
- Examples (as A11Y-16, for the controls of sections 11 to 15; the test runs every row, on the full page at three
  rows a page with Name's text "e" applied; it hovers every control, grip and separator of the part named, checking
  that the pointer is over it, then focuses each of its stops by keyboard in turn; after each step the page's visible
  text and set of visible elements, as A11Y-16 defines them, equal those before the first):

  | Part | Opened by |
  |---|---|
  | the component, no dialog open: the bar, the header and the rows | nothing |
  | Name's filter dialog | a press on "Filter Name" |
  | Code's filter dialog, its options | a press on "Filter Code" |
  | the column chooser | a press on "Columns" |
  | the column chooser, Code's line of more actions open | a press on "Columns", then on "More actions Code" |

  The read follows each step after two frames; an appearance delayed past them (a transition delay, a timer) is
  outside it, as in A11Y-16, and the component's stylesheet has no transition. Stated limit: the chooser's glyph
  buttons carry a `title` (COL-43), so the browser draws its own tooltip over a
  button the pointer rests on. That tooltip is the user agent's, not content the component adds, and is outside the
  test's reach (it is not in the document). WCAG 2.2's 1.4.13 excepts it: "The visual presentation of the additional
  content is controlled by the user agent and is not modified by the author", with the note "Examples of additional
  content controlled by the user agent include browser tooltips created through use of the HTML title attribute"
  (FETCHED 2026-12-14, w3.org/TR/WCAG22, Success Criterion 1.4.13).
- Reason: content that appears on hover or focus can cover what the user reads (WCAG 1.4.13); a dialog opens on a
  press, never on hover (FILT-02, COL-26).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A10, PRD-A1.

**A11Y-43** A printable character key other than Space MUST act only in a focused text field.
- Examples (the test runs every row; the keys "s", "1" and "?" pressed with focus on each):

  | Focus on | Result |
  |---|---|
  | a sort button, a pager button, a row box, a details button, a badge, the region, a separator | no callback, no scroll, no change on screen |
  | "Filter Name text", the search field | the character is typed into the field |
  | (Space instead) a sort button | it acts once, as a press does (SORT-01) |

- Reason: a single-key shortcut fires by accident under speech input (WCAG 2.1.4); the table defines none (PRD section
  4.3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**A11Y-44** The accessible names the component gives its own controls MUST be unique within the component.
- Example: the table of this section's set-up, every dialog opened in turn: the names of its buttons, fields,
  checkboxes, separators and links, except those named by the application (`selection.name`, `detailName`, snippets),
  hold no name twice within one role (a chooser checkbox shares its column's label with the sort button, COL-02).
- Reason: two controls with one name cannot be told apart in a screen reader's list of controls (WCAG 2.4.6).
- Layer: real browser (Chromium, Firefox, WebKit), since the dialogs are among them.
- Traces: PRD-A1.

**A11Y-47** Every fixed word of this section MUST come from a prop with an English default.
- Examples (as RND-06): `skipTable` "Skip past table" (A11Y-36).
- Reason: consumers translate and reword without forking the component (PRD-I1).
- Layer: component.
- Traces: PRD-I1.

### The views: target size, zoom, reflow, text spacing, forced colours, focus and right-to-left (milestone 7)

These statements run in the views of PRD section 4.3 on the test site's page with the table of section 16's set-up
(every feature on), with no dialog open unless a statement opens one: the default view (1280 by 800 CSS px), the zoom
view (640 by 400 at device scale factor 2, 200 % zoom), the 320 view (320 by 256 at factor 4) and the spacing view (a
same-origin stylesheet setting the WCAG text-spacing values with `!important`; the test first asserts that a body
cell's computed `line-height` and `letter-spacing` equal them). "The clipping check" is the algorithm of PRD section
4.3, in its words: (a) for every text-holding element and control in the component except the scroll region itself,
where computed overflow is not `visible`, `scrollWidth <= clientWidth + 1` and `scrollHeight <= clientHeight + 1`;
(b) for every header and body cell, the bounding box of a text range over its contents lies within the cell's border
box (+-1 px); (c) the bounding boxes of visible controls in the toolbar, header cells, badges and pager intersect by at
most 1 px; (d) at horizontal scroll 0, every element of the component and its pager outside the table lies within
the viewport width. This spec fixes four readings of what is clipped or covered by design. First, the visually hidden
parts: the caption, the live regions, every text of the class `sdt-sr-only` and the skip link while not focused hold
no visible text and are left out of (a), (b)'s text, (c) and (d), and the test asserts that each of them is hidden:
the skip link as A11Y-46 states, the others at most 1 by 1 CSS px with a computed `clip` of `rect(0px, 0px, 0px, 0px)`
or `clip-path` of `inset(50%)`, so the class cannot hide a visible element from the check. Second, (b) reads a cell's
text without an open dialog inside it; the dialog's own text is read against its own boxes (A11Y-49). Third, an open
dialog lies over the page on purpose: (c) compares the dialog's controls among themselves and the page's among
themselves, and asserts that the element at the centre of each dialog control it draws is that control or inside it.
Fourth, the cells of the other columns scroll under a sticky column (FULL-05): (c) does not compare a control in a
sticky column's cell with one in a cell that scrolls under it, and asserts that the element at the centre of each
such sticky control is that control or inside it, unless an open dialog covers that point. A centre outside the
viewport is not drawn and is not read; each check reads at least one centre inside the viewport. A reading of (a)
for a dialog that scrolls by design is A11Y-49's. "The dialogs" are the filter dialog of the text filter's column,
the filter dialog of the categorical filter's column and the column chooser. The views with density "compact" and the
variants are section 18's (THEME-22, THEME-42 to THEME-45). The spacing view has the default view's size.

**A11Y-39** Every pointer target of the component MUST be at least 24 by 24 CSS px while it is shown. A checkbox's
target is the `label` that wraps it, which every checkbox of the component has.
- Examples (the test runs every row; every button, link, checkbox, field, separator and grip the component renders
  itself, not the application's snippets; each measured with `getBoundingClientRect` while shown, a checkbox by its
  label: a dialog's controls while it is open, the skip link while focused):

  | View | Smallest width and height |
  |---|---|
  | default | at least 24 by 24 |
  | 320, no dialog open | at least 24 by 24 |
  | default, the column chooser open with Code's line open (COL-41: its far moves and width buttons) | at least 24 by 24 |

  Spacing between targets is not relied on, which is stricter than PRD-A6 allows. A press on a box's label away
  from the box is the box's: on a row box's label it emits one `onselectrow`, on the header box's one `onselectpage`,
  and it toggles a filter option or a chooser entry. The label of a row box and of the header box (class `sdt-box`,
  THEME-50) is a block across its cell's content width, at least 24 by 24 px, with no style a user sees (unfocused,
  under the pointer, focused and checked), and a press on one label and a Shift press on another select no text. On
  a line of 24 px or more, as the full page's, each box is where it is drawn without the label, within 1 px, and no
  row is taller; on a shorter line the box sits (24 - line) / 2 px higher (on the selection page with a 20 px line:
  2 px, and no row taller there). Without resizable columns the box column is as wide as its content, the label's 24 px
  and the cell's paddings (SEL-14).
  Stated limits: Firefox passes no press with a modifier from a label to its box, so a Shift press on a row box's
  label away from the box emits nothing there (Chromium and WebKit emit SEL-04's range event); a Shift press on the
  box itself is a range in every engine. A browser without the unprefixed `user-select` (the stylesheet sets it in an
  `@supports` block, THEME-57) may extend the text selection on a Shift press on a label, as a press beside the box
  always did.
- Reason: WCAG 2.5.8 (PRD-A6, section 4.3); its Understanding document defines a target as the "region of the display
  that will accept a pointer action", and a label passes its press to its box.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A6, PRD-A1.

**A11Y-40** In the zoom view, the clipping check MUST pass.
- Example: the zoom view with a text filter on Name and one option of Code's filter applied, so the badges show, then
  the progress indicator with "Still loading" and "Cancel" shown (`oncancel` passed, `status 'loading'` for 6 seconds,
  fake timers): the clipping check passes in both.
- Reason: WCAG 1.4.4 (PRD-A11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A11, PRD-A1.

**A11Y-41** In the 320 view, the clipping check MUST pass.
- Example: the 320 view, as A11Y-40: the clipping check passes in both; by its part (d) the toolbar, the badges,
  the pager, "Still loading" and "Cancel" lie within the viewport's width at a horizontal scroll of 0, while the table
  scrolls sideways inside the region.
- Reason: WCAG 1.4.10 exempts the table but not what surrounds it (PRD-A11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A11, PRD-A1.

**A11Y-42** In the spacing view, the clipping check MUST pass.
- Example: the spacing view, as A11Y-40, after the test has asserted the spacing values on a body cell, or, in the
  loading state, which shows no rows, on a header cell.
- Reason: WCAG 1.4.12 (PRD-A11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A11, PRD-A1.

**A11Y-52** The component MUST NOT widen the page: none of its elements outside the region, and none of its visually
hidden elements wherever they are, reaches past the viewport's right edge in a left-to-right page.
- Examples (the test runs every row, on the full page, the sort page and the full page stopped (`status=stopped`,
  FULL-07), in the default view and the 320 view, the page at a horizontal scroll of 0; each as served and again with
  `dir="rtl"` on the page's `main` element, a right-to-left table in a left-to-right page): the document's
  `scrollWidth` equals its `clientWidth`, and every element in the component's root that lies outside the region or
  is one of its visually hidden elements (the caption, the live count, the stopped words, the hidden skip link) has a
  box whose right edge is at most `clientWidth` (within 0.5 CSS px, for the engines' fractional layout). The test also
  runs the check on a planted break, on the live count and then on the skip link, which it must fail each time: as
  served, the element's inline-start and block-start insets set to `auto` through the CSSOM; right to left, its
  `margin-inline-start` set to -1px.
- Reason: a column of sideways scroll in the 320 view is a reflow failure (WCAG 1.4.10, PRD-A11), and an application's
  page takes it over from the component. A visually hidden element with no inset sits where the flow would put it; the
  root lays out its line at its end, so a 1 by 1 element there reached 1 px past the viewport (MEASURED 2026-12-10,
  #793: `scrollWidth` 1281 at 1280 px and 321 at 320 px in Chromium and WebKit; Firefox laid the box out at the same
  place but left it out of `scrollWidth`, so the box edges are read too). Right to left, the inline start is the right
  edge, where the hiding rule's -1 px margin alone would put the box 1 px outside. Stated limits: a right-to-left page
  scrolls sideways towards the left, which the check does not read; the column-move words are shown only after a move
  and are not read here.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A11, PRD-A1.

**A11Y-49** With each dialog open in turn, the clipping check MUST pass in the zoom, 320 and spacing views.
- Examples (the test runs every row with each of the dialogs; a dialog is opened by its trigger and left open while
  the check runs; the column chooser runs once more with Code's line open, COL-41):

  | View | Result |
  |---|---|
  | zoom | the clipping check passes, and the open dialog's box lies within the viewport |
  | 320 | the clipping check passes, and the open dialog's box lies within the viewport |
  | spacing | the clipping check passes, and the open dialog's box lies within the viewport |

  "Within the viewport": the dialog's `getBoundingClientRect()` has left and top at least 0 and right and bottom at
  most the viewport's width and height (+-1 px), as FILT-34 states. With a dialog open, part (b) also covers each
  text-holding element of the dialog (its text range within its own border box) and part (c) also covers the
  dialog's visible controls. One reading of (a): an open dialog whose computed `overflow-y` is `auto` or `scroll` is
  left out of (a)'s `scrollHeight` half only (a long chooser scrolls inside a 320 by 256 view by design, its box
  still within the viewport); its `scrollWidth` half, and every element inside it, are checked as usual.
- Reason: the dialogs are part of the component that surrounds the table, which WCAG 1.4.4, 1.4.10 and 1.4.12 do not
  exempt (PRD-A11); a dialog that scrolls vertically is a scroll region, as the region is.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A11, PRD-A1.

**A11Y-50** NVDA, driven by Guidepup, MUST say each phrase of every row of the screen-reader task script
(`docs/screen-reader-tasks.md`) in Chrome and Edge, and in Firefox when run (until the last milestone before 1.0.0 only
on a workflow dispatch with `firefox`, PRD-A5), in the one announcement that row's last key produced.
- Examples: the task table's rows N1 to N19 on the test site's `table-plain`, `sort-plain`, `pager-plain` and
  `filter-dialog` pages,
  for instance N10: from "Previous page", Down Arrow in browse mode says `Page 1` and `current page`. The test reads
  every expected phrase from the table, so the two cannot differ; a phrase matches on word boundaries only. A row
  whose reader fault has an issue is marked `not run: #N` and skipped, its phrase kept; each test ends by proving it
  handled exactly its rows, so a dropped check cannot pass unseen. Keys that reach another window check nothing: before
  the focus step each test lets go of any modifier key left down and puts its page in front, and it fails as "could
  not check" when its page is not the window in front, or a modifier key is held, before or after that step or after
  its last key (beside the rows it heard wrong, if the page was lost after the focus step). A table the reader of the
  task script cannot read (a row without a phrase, text outside the backticks, another cell count, a second row of an
  id, ids other than the driven ones, every row marked) fails before NVDA starts; those rules are tested on every
  machine (`scripts/screen-reader-tasks.test.ts`).
- Reason: automated accessibility checks cannot hear what is announced; a reader driven in CI can (PRD-A5). No retry:
  a phrase that does not repeat is a finding, not noise to hide.
- Layer: Windows runner (`windows/nvda-tasks.ts`, the Windows workflow's `nvda` job, one per browser; Firefox's only on
  a dispatch with `firefox` until the last milestone before 1.0.0). The trace step checks its markers and counts
  them as left to the Windows run; REL-13 of `spec/release.md` requires the release commit's NVDA jobs in Chrome and
  Edge green before a publish.
- Traces: PRD-A5.

**A11Y-45** Every control of the component but the region MUST show a visible focus indicator when it is focused by
keyboard.
- Examples (the test runs every row; the default view; Tab through every control, each dialog opened in turn; each
  control's computed outline, or a box-shadow entry, has a width, spread or blur of at least 1 CSS px with a colour
  whose alpha is above 0, and differs from its unfocused style, as A11Y-07 states for the region):

  | Rows |
  |---|
  | plain rows |
  | the first row selected (`isSelected` true for it only): its box and the controls in its cells |

  Striped and hovered rows are THEME-43's.
- Reason: WCAG 2.4.7 (PRD-A1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A1.

**A11Y-11** In forced-colours mode, focus indicators, box states, sort marks, separators, the progress indicator and
the "Cancel" and "Try again" buttons MUST stay visible.
- Examples (the test runs every row, the default view, in Chromium's forced-colours emulation (`forcedColors: 'active'`)
  in bundled headless Chromium; and, for the rows whose controls the test site serves (this file's coverage row of
  PRD-A8; #747 for the rest), in Firefox, Chrome and Edge under a real Windows contrast theme (the Windows workflow,
  decision 012). That run checks before each test that the theme is on and, in a test of its own, that two author
  backgrounds paint alike, and runs each row's check also on a planted break of the same element, which the check must
  fail: its own marks taken away (a focus row's outline and border; a drawn row's text, border, background and outline)
  and a mark drawn by `box-shadow` only; every screenshot is taken with animations disabled and the mouse outside the
  component; "drawn" means that a screenshot of the element's box differs from a screenshot of the same box with the
  element set to `visibility: hidden`; "differ" means that two screenshots of the same box differ; a focus row's box is
  the control's box grown by 8 CSS px on each side, so a ring drawn outside the control is in the shot):

  | Item | Check |
  |---|---|
  | every control A11Y-45 reaches by Tab, the column separators included, but the skip link | focused and unfocused differ |
  | the region, on A11Y-07's 30-column table in a 600 px viewport, once the test has asserted it is a Tab stop | focused and unfocused differ |
  | the skip link | focused, and focused with `outline-style: none` and `box-shadow: none` set through the CSSOM, differ (unfocused it is hidden, A11Y-46) |
  | "Cancel" (`oncancel`, `status 'loading'` for 6 seconds, fake timers) and "Try again" (`onretry`, `status 'stopped'`) | each: focused and unfocused differ |
  | a row box | unchecked, checked and, for the header box, mixed differ pairwise |
  | the mark of a sort of one column, and the mark of a sort with rank "2" | each: its header cell, ascending and descending, differ |
  | a column separator | drawn |
  | the progress indicator, "Still loading" and "Cancel" (`oncancel`, `status 'loading'` for 6 seconds, fake timers) | each drawn |
  | "Try again" (`onretry`, `status 'stopped'`) | drawn |

- Reason: users of high-contrast modes lose any state shown only by a background, a box-shadow or a custom colour
  (PRD-A8). Under the Windows theme Chrome and Edge also paint a focused field's or select's border in the theme's
  Highlight colour, so it shows its focus there without its outline (MEASURED, the shots of Windows run 47569150313).
  Stated limits (PRD section 4.3): Playwright's emulation does not paint forced colours in headed Chrome and Edge and
  paints stand-in colours in Playwright's Firefox, so their rendered proof is the real theme; WebKit has no rendered
  proof, a limit PRD-D3 states.
- Layer: real browser (Chromium's emulation; Firefox, Chrome and Edge under the Windows contrast theme).
- Traces: PRD-A8.

**I18N-02** Under `dir="rtl"`, the component's reading order MUST be its document order and its layout MUST mirror.
- Examples (the test runs every row; the default view, the page's `html` element with `dir="rtl"`):

  | Check | Result |
  |---|---|
  | Tab through the controls but the region; for each two in a row whose boxes overlap vertically | the later one's right edge is at or left of the earlier one's |
  | the box column's header cell | its right edge within 1 px of the region's inner right edge (`clientLeft + clientWidth` from the region's left) |
  | the pager | "First page" lies right of "Last page" |
  | the column chooser open: Tab through its controls; for each two in a row whose boxes overlap vertically | the later one's right edge is at or left of the earlier one's ("Move earlier" before "Move later"); at least one such pair exists in each entry, or the row fails |

- Reason: WCAG 1.3.2 in right-to-left, and logical properties mirror the layout (PRD-I3).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-I3, PRD-A1.

**I18N-03** Under `dir="rtl"`, the arrow keys on the focused region MUST scroll it the way they point.
- Example: the 30-column table of A11Y-12 in a 600 px viewport, `dir="rtl"`: Tab to the region; ArrowLeft three times
  reveals the columns at the inline end (the region's `scrollLeft` moves to more negative values); ArrowRight
  scrolls back.
- Reason: arrow keys follow the reading direction (PRD-I3), as A11Y-08 states left to right.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-I3, PRD-A3.

**A11Y-51** When `rows` changes while focus is on an element inside a row that stays drawn, or inside its open detail
row, focus MUST stay on that element, wherever the row moves.
- Examples (the test runs every row; `detail` and `selection` on, rows r1 "Beta", r2 "alpha", r3 "Gamma"):

  | Focus on | Change | Focus after |
  |---|---|---|
  | "Details for Beta" | `rows` [r1, r2, r3] becomes [r2, r3, r1] | "Details for Beta" |
  | the box "Select row Beta" | `rows` [r1, r2, r3] becomes [r2, r3, r1] | "Select row Beta" |
  | the link "Open Beta" in r1's open detail row | `rows` [r1, r2, r3] becomes [r2, r3, r1], `expanded` stays ['r1'] | "Open Beta" |

- Reason: a row is moved by taking its elements out of the document and putting them back, which drops focus to the
  page body (WCAG 2.4.3, PRD-A3); an application that refreshes or re-sorts its rows while a keyboard user is in one
  must not send them to the top of the page. Where the row moves out of view, the window may follow focus to it: the
  change is the application's, and a keyboard user must still see where focus is. Stated limit: an element that the
  application's snippet draws anew is not the same element, and focus on it falls as before; so does focus in a row
  that goes.
- Layer: real browser (Chromium, Firefox, WebKit). Under Svelte's `experimental.async` compile option the examples run
  in the simulated DOM only (the gate's async unit run, #616).
- Traces: PRD-A3, PRD-B27.

## 17. Class hooks and alignment (THEME, milestone 8)

These statements add a column's `class` and `headerClass` (strings), a column's `align` (`'start'`, the default,
`'center'` or `'end'`), and the functions `rowClass({ row })` and `cellClass({ row, column })`, `column` being the column definition given, with
its `id`, the same object a `cell` snippet gets, each returning a string, or
`undefined` or `null` for no class (PRD-T7, T8, T14; DataTables' `className`, `createdRow` and `createdCell`, FETCHED 2026-11-18 in the PRD; classes
only, DEP-36). A hook adds classes: the component's own classes (THEME-09) stay. "Data cells" are the body cells of
the given columns in data rows. A hook, class or alignment given as
`undefined` or `null` counts as not given. In the examples the rows are r1 `{ id: 'r1', name: 'Beta', code: 'B-2' }` and r2
`{ id: 'r2', name: 'alpha', code: 'A-1' }` and the columns Name and Code.

Out of milestone order, this group is built before the column, selection and child-row groups (COL, milestone 5; SEL
and CHILD, milestone 6). What it states about them is split into THEME-53 to THEME-55 and THEME-65, which the last
of those groups to be built tests.

FILT-30 covers this group's faults ("exactly while"): "Reset table" stays while the alert shows `classInvalid`
(THEME-31, THEME-56) or `alignInvalid` (THEME-31), since the columns have passed RND-05's checks there and the rule
reads them; this group's build adds that row to FILT-30's test.

**THEME-23** A column's `class` MUST appear, as given, on that column's header cell and on each of its data cells.
- Examples (the test runs every row; the class tokens read with `classList`):

  | Code's `class` | Code's header cell and both data cells | Name's cells |
  |---|---|---|
  | `'num wide'` | hold `num` and `wide`, and `sdt-th` or `sdt-cell` | hold neither |
  | `''` | hold no class but `sdt-th` or `sdt-cell` | as before |
  | not given, `undefined` or `null` | as for `''` | as before |

- Reason: DataTables users style columns by class (PRD-T7).
- Layer: component.
- Traces: PRD-T7.

**THEME-27** A column's `headerClass` MUST appear on that column's header cell only, after the tokens of its `class`.
- Example: Code's `class` `'num'` and `headerClass` `'head-num'`: the header cell's `classList` holds `num` before
  `head-num`; Code's data cells hold `num` and not `head-num`.
- Reason: DataTables' `dt-head-*` classes style a header apart from its body (PRD-T14).
- Layer: component.
- Traces: PRD-T14.

**THEME-24** `rowClass({ row })` MUST be called for each data row, and its result MUST appear on that row's `tr`.
- Examples (the test runs every row):

  | `rowClass` | r1's `tr` | r2's `tr` |
  |---|---|---|
  | `({ row }) => row.name === 'Beta' ? 'hot' : ''` | holds `hot` and `sdt-row` | holds `sdt-row` only |
  | `() => 'x  y'` | holds `x`, `y` and `sdt-row` | the same |
  | `({ row }) => row.name === 'Beta' ? 'hot' : undefined` | holds `hot` and `sdt-row` | holds `sdt-row` only; no alert |
  | `({ row }) => row.name === 'Beta' ? 'hot' : null` | holds `hot` and `sdt-row` | holds `sdt-row` only; no alert |

  With `status 'ready'` and no rows, `rowClass` is not called; with `status` `'loading'`, `'failed'` or `'stopped'`
  and rows given, no data row shows and `rowClass` is not called.
- Reason: DataTables' `createdRow` marks rows by their data (PRD-T8).
- Layer: component.
- Traces: PRD-T8.

**THEME-28** `cellClass({ row, column })` MUST be called for each data cell, with one object holding that cell's row and column, and its
result MUST appear on that cell's `td`, after the column's `class`.
- Example: Code's `class` `'num'`, `cellClass: ({ row, column }) => column.id === 'code' && row.code.startsWith('A') ? 'low' : ''`:
  r2's Code cell holds `num` before `low`, and `sdt-cell`; r1's Code cell holds `num` only besides `sdt-cell`; the
  Name cells hold neither, and every call of
  `cellClass` receives one object holding one of the 4 pairs (r1 or r2, Name or Code; compared by `row.id` and
  `column.id`), each pair at least once. With
  `cellClass: ({ row, column }) => column.id === 'code' && row.code.startsWith('A') ? 'low' : undefined` the cells hold
  the same classes, and no alert shows.
- Reason: DataTables' `createdCell` marks cells by their value (PRD-T8).
- Layer: component.
- Traces: PRD-T8.

**THEME-29** The classes from `rowClass` and `cellClass` MUST follow a change of the reactive state the functions read
and the replacement of a row by a new object, and an unchanged row MUST keep its classes.
- Examples (the test runs every row; `hot` a `$state` variable of the test's host starting at `'r1'`; `rows` held in
  `$state.raw`, so "r1 the same object" is the object given before):

  | Hook | Change | r1 | r2 |
  |---|---|---|---|
  | `rowClass: ({ row }) => hot === row.id ? 'hot' : ''` | `hot` becomes `'r2'` | its `tr` loses `hot` | its `tr` gains `hot` |
  | `cellClass: ({ row, column }) => column.id === 'code' && hot === row.id ? 'hot' : ''` | `hot` becomes `'r2'` | its Code cell loses `hot` | its Code cell gains `hot` |
  | `rowClass: ({ row }) => row.name === 'Beta' ? 'hot' : row.name === 'gamma' ? 'new' : ''` | `rows` given again with r1 the same object and r2 a new object `{ id: 'r2', name: 'gamma', code: 'A-1' }` | its `tr` keeps `hot` | its `tr` gains `new` |
  | `cellClass: ({ row, column }) => column.id === 'name' && row.name === 'gamma' ? 'new' : ''` | as the row above | its Name cell holds no `new` | its Name cell gains `new` |

- Reason: a changed row is a new row object, and a hook is called again when reactive state it reads changes
  (PRD-T8).
- Layer: component.
- Traces: PRD-T8, PRD-B1.

**THEME-26** A column's `align` MUST set the inline alignment of its header and data cells.
- Examples (the test runs every row; on the host page "none" of THEME-10; computed `text-align` of the header cell and
  data cells of Code, and of Name, whose `align` is not given):

  | Code's `align` | Code's `text-align` | Name's `text-align` |
  |---|---|---|
  | not given, `undefined` or `null` | `start` | `start` |
  | `'start'` | `start` | `start` |
  | `'center'` | `center` | `start` |
  | `'end'` | `end` | `start` |

  With `'center'` or `'end'` and a text filter on Code, Code's filter dialog, open, computes `start`: it sits inside the
  header cell and aligns its fields and words as every dialog does.
- Reason: DataTables' `dt-left`, `dt-center` and `dt-right`; logical values turn with right-to-left (PRD-T14, PRD-I3).
  The alignment is the column's data's, not its controls'.
- Layer: real browser (Chromium, Firefox, WebKit), since the computed style comes from the package's stylesheet.
- Traces: PRD-T14.

**THEME-67** A column whose `rowHeader` is `true` MUST render each of its data cells as `th` with `scope="row"`,
carrying the classes and attributes a data cell carries and never `sdt-th`; any other value renders `td`.
- Examples (the test runs every row; "a data cell's hooks" are `sdt-cell`, the column's `class`, `cellClass`'s
  classes, `sdt-center` or `sdt-end` for its `align`, and `data-sdt-column`; the cells found with `querySelectorAll`
  on the body rows):

  | Columns | Name's data cells | Code's data cells |
  |---|---|---|
  | Name `rowHeader: true` | `th`, `scope="row"`; role `rowheader`, named "Beta" and "alpha" | `td`; role `cell` |
  | Name and Code `rowHeader: true` | `th`, `scope="row"` | `th`, `scope="row"` |
  | Name `rowHeader` not given, `false`, `null` or `"yes"` | `td` | `td` |
  | Name `rowHeader: true`, `class: "lead"`, `align: "end"`, and `cellClass` giving `"c-x"` | `th` holding `sdt-cell`, `lead`, `sdt-end` and `c-x`, with `data-sdt-column="name"`, and not `sdt-th` | `td` |

  In the first row, Name's header cell stays `th` with `scope="col"`, and the empty message's cell with `rows []`
  stays one `td`.
- Reason: a row header lets a screen reader name the row as it moves across its cells (WCAG 1.3.1; DataTables'
  `columns.cellType`). It is a data cell in every other way, so the hooks an application styles body cells by reach
  it. More than one row header column is allowed, as HTML allows. The flag is independent of `selection.name` and
  `detailName`, which name the row in their own words; the styling guide advises that they agree.
- Layer: component.
- Traces: PRD-A2, PRD-T7.

**THEME-68** A row header cell (THEME-67) MUST look as a data cell does, not as the engine's own `th`.
- Examples (the test runs every row, on each host page of THEME-10, with `?rowheader`: the columns Name and Code, Name
  `rowHeader: true`; in Chromium, Firefox and WebKit):

  | Read | Then |
  |---|---|
  | the computed `font-weight`, `text-align`, `padding-*`, `background-color`, `color` and `border-*` of Name's first data cell | each equals that of Code's first data cell |
  | the same with Name's `align` `'end'` (`?rowheader&align=end`, which also aligns Code) | `text-align` is `end` for both |
  | the accessible tree of the first body row (Playwright's `ariaSnapshot`) | a `rowheader` "Beta" followed by a `cell` "B-2" |

- Reason: the engine's `th` is bold and centred; a row header is still one of the row's values, so only its markup
  changes (PRD-A2). The reset has the specificity of one element, so an application's rule wins (THEME-11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A2, PRD-T17.

**THEME-30** A sortable column's sort button, holding its text and its mark, MUST sit at the inline edge its `align`
names.
- Examples (the test runs every row; Code sortable, 300 CSS px wide while resizable (`columnState.widths`
  `{ code: 300 }` and `oncolumnstate` passed); `sort` `[code asc]`, so the mark shows; edges of the sort button's
  border box against "the free span", the part of the header cell's content box on the button's line not covered by
  the boxes of Code's grip (COL-13) and separator or by the gap after the grip (THEME-58), within 1 px; the test first
  asserts that the button is at least 100 px narrower than the free span, so the check cannot pass by a full-width
  button):

  | `align` | Direction | Edge |
  |---|---|---|
  | `'start'` | left to right | left edges equal |
  | `'end'` | left to right | right edges equal |
  | `'center'` | left to right | centres equal |
  | `'start'` | `dir="rtl"` on the page's `html` element | right edges equal |
  | `'end'` | `dir="rtl"` | left edges equal |

- Reason: the mark sits at the same inline edge as the header text (PRD-T14), so a right-aligned number column keeps
  its mark beside its label. In a column aligned center or end the grip floats at the cell's start edge, as the
  separator does at its end, so the free span is one span; a start column keeps its grip in the line. Stated limits: a
  float takes no `vertical-align`, so where such a header's line is taller than 24 px (a larger header font, a filter
  button taller than 24 px) the grip sits at the line's top, up to (line − 24 px) / 2 off its centre (MEASURED
  2026-12-10: 4 px beside the 32 px filter button of `site/host-none.html`); the label of such a column that is no
  sort button is one box of at least 24 px, as a sort button is, so a long label wraps inside its box and a filter
  button follows the box, not its last line (INFERRED from the stylesheet, not measured); and where the header cell's
  content box is narrower than the 24 px grip, Chromium sets the sort button beside the grip, outside the cell, where
  Firefox and WebKit set it below (MEASURED 2026-12-10); the minimum column width of 50 px leaves a content box of at
  least 30 px at the default padding, so only a cell padding above about 13 px a side at that width reaches it.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T14, PRD-I3.

**THEME-58** Each part of a header cell after its first (the grip, the label or sort button, the sort mark, the filter
button, in document order) MUST stand 0.375em of its own font size from the part before it along the line, and the gap
MUST NOT make the header cell taller.
- Examples (the test runs every row in each writing direction, `dir="rtl"` on the page's `html` element for the second,
  and at the page's font size and again with the header cell's `font-size` set to 24 px, where a gap is 9 px;
  a part is a rendered element child of the header cell or its label's text, the closed filter dialog and a column's
  separator (COL-21) not one, and the sort button's own label text and mark the parts in its place (THEME-30); the
  distance is the inline one between the border boxes of two neighbouring parts, 0.375 times the later part's computed
  `font-size`, within 0.5 px; "no taller": the header cell's height equals its height with every margin of every part
  of every header cell in its row set to 0, within 0.5 px; a part is the cell's child, so a wrapper around them fails
  the count of parts):

  | Header cell | Parts, in order | Distances |
  |---|---|---|
  | a sortable column with a grip, sorted, with a filter | grip, sort button, sort mark, filter button | 3 gaps of 0.375em |
  | a sortable column with a filter, no grip, not sorted | sort button, sort mark, filter button | 2 gaps |
  | a column not sortable, with a filter | label, filter button | 1 gap |
  | a column not sortable, no filter, no grip | label | none: the label starts at the cell's content edge |
  | a column with `align` `'end'`, not sortable, with a filter | label, filter button | 1 gap; the filter button ends at the cell's content end edge |

  In a column narrow enough to wrap its parts, a part that starts a line keeps the gap before it: a stated limit.

  While columns are resizable (COL-21), the separator takes no gap, and it shortens the line it ends:

  | Header cell, the table resizable | Result |
  |---|---|
  | each column's | the separator's computed `margin-inline-start` is `0px` |
  | a column with `align` `'end'`, not sortable, with a filter, 200 px wide | the filter button ends 14 px before the cell's content end edge (within 0.5 px) |

  The 14 px is the separator's 24 px box less the cell's end padding it lies over: a stated limit, so an end-aligned
  header sits 14 px (a centred one 7 px) off its data in a resizable table, as DataTables' orderable headers sit off
  theirs by the room their sort icons keep. The sort button's place at the aligned edge is THEME-30's.
- Reason: a label flush against its sort mark or filter button reads as one word. Margins keep the parts in the cell's
  inline flow, so its height, its wrapping and its `align` (THEME-26) stay as they were: with the gap the header
  measured 41.7 px as without, where an inline-flex wrapper with `gap` made it 46 px and kept a narrow column from
  wrapping (MEASURED 2026-12-05, Chromium, Firefox and WebKit, both writing directions). The gap is fixed, no token
  (PRD-T9 names none for it); an application changes it with a rule of a class and an element.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T2, PRD-I3.

**THEME-31** For an invalid column class or alignment the table MUST render the alert of RND-05 and write the console
line of RND-17 for the code below.
- Examples (as RND-05; the test runs every row and every value in it: one element with `role="alert"` holding
  `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | a column's `class` or `headerClass` is given and is not a text (5) | `classInvalid` | "A class setting is not valid." |
  | a column's `align` is given and is not one of `'start'`, `'center'`, `'end'` (`'left'`, 5) | `alignInvalid` | "A column alignment is not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15 and FILT-32 first, in that order,
  then the rows above in their order; a fault of THEME-56 counts as `classInvalid`, before `alignInvalid` (the order
  with the column, selection and child-row faults: THEME-55). The alert and the console line hold no value taken from
  the rows or the columns (as RND-09).
- Reason: a class the application meant to set and the table silently dropped hides a state from the user (PRD-B16).
- Layer: component.
- Traces: PRD-B16, PRD-T7, PRD-T14.

**THEME-53** `rowClass`'s classes MUST NOT appear on a detail row.
- Example: `rowClass: ({ row }) => row.name === 'Beta' ? 'hot' : ''`, `detail` given and `expanded` `['r1']`: r1's
  `tr` holds `hot`, its detail row (CHILD) holds no `hot`.
- Reason: a hook marks the data row it is called for (PRD-T8); a detail row is the row's expansion, not a data row.
  Split from THEME-24, whose other rows this group's build runs before child rows are built.
- Layer: component.
- Traces: PRD-T8.

**THEME-54** `cellClass`'s classes MUST NOT appear on the box cells of selection.
- Example: `cellClass: () => 'low'` and `selection` given: every data cell of Name and Code holds `low`; no box cell
  (SEL) holds it, and `cellClass` is never called with the box column.
- Reason: `cellClass` is called for the cells of the given columns (PRD-T8); the box column is the table's own. Split
  from THEME-28, whose other rows this group's build runs before selection is built.
- Layer: component.
- Traces: PRD-T8.

**THEME-66** The search field's placeholder MUST take the controls' muted colour at full opacity, and it MUST have a
contrast of at least 4.5 against the page with each set of the example token set, and with the fallbacks on a page
whose background follows its `color-scheme`.
- Examples (each host page of THEME-10 with the controls of THEME-51 and `messages.searchPlaceholder` "Name or id";
  the test runs every row in Chromium, Firefox and WebKit; the placeholder is read as the field's `::placeholder`;
  "the muted colour" is the controls' muted colour of SORT-29; "the page" is the first opaque `background-color` from
  the field up, `Canvas` where none is):

  | Case | The placeholder |
  |---|---|
  | no token: on the none host in the light and the dark `color-scheme`; on the Bootstrap host in the light one | its `color` is the muted colour, its `opacity` is "1", and its contrast against the page is at least 4.5 |
  | `--sdt-control-border` set on the root element | its `color` is the token's value |
  | `--sdt-control-muted` and another colour as `--sdt-control-border` set on the root element | its `color` is `--sdt-control-muted`'s value |
  | `--sdt-control-muted` alone set on the root element | its `color` is the token's value |
  | the light and the dark set of `site/src/example-tokens.css`: its `--sdt-control-muted` on the root element, its `--sdt-surface` as the body's background, as the example page gives it | its contrast against the page is at least 4.5 |

- Reason: a placeholder is text (WCAG 1.4.3). The field's background is transparent, so the placeholder stands on the
  page, as the field's border does; an engine's own placeholder colour is not the table's to vouch for, and Firefox
  gives `::placeholder` an `opacity` of 0.54 of its own, which would dim any colour the stylesheet sets. The rule is
  `:where(.sdt-field)::placeholder`, below one class (THEME-12), so an application's rule of a class or an element
  wins in any load order. A token set whose muted colour holds 3:1 alone fails here, and so does one that sets only
  `--sdt-control-border` at 3:1, since the muted colour falls back to it: the styling guide says so.
  The Bootstrap host keeps its white body under a dark `color-scheme`, where the fallback is a light grey (about 2.9:1
  on white, computed from the fallback Chromium gave on 2026-12-08), as it is for the field's border: a page that
  paints its own background checks the page pairs against it (`docs/styling.md`).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A12, PRD-B25, PRD-T4.

**THEME-65** `cellClass`'s classes MUST NOT appear on the details cells or on a detail row's cell.
- Example: `cellClass: () => 'low'`, `detail` given and `expanded` `['r1']`: every data cell of Name and Code holds
  `low`; no details cell and no cell of r1's detail row (CHILD) holds it, and `cellClass` is never called with the
  details column.
- Reason: `cellClass` is called for the cells of the given columns (PRD-T8); the details column and the detail row are
  the table's own, as THEME-54 says for the box column. Split from THEME-28, whose other rows this group's build runs
  before child rows are built.
- Layer: component.
- Traces: PRD-T8.

**THEME-55** With several faults at once, the console line MUST name the faults of RND-05, SORT-15, FILT-32, COL-25,
SEL-10 and CHILD-09 first, in that order, then `classInvalid` (THEME-31, THEME-56), `alignInvalid` (THEME-31) and
`variantInvalid` (THEME-61).
- Example: a column-chooser fault of COL-25, a selection fault of SEL-10 or a child-row fault of CHILD-09 given with a
  column `class` of 5: the console line names the COL-25, SEL-10 or CHILD-09 code, not `classInvalid`.
- Reason: as THEME-31's order; split from it, since this group is built before COL-25, SEL-10 and CHILD-09. The last of
  those groups to be built tests it.
- Layer: component.
- Traces: PRD-B16.

**THEME-56** For an invalid `rowClass` or `cellClass` the table MUST render the alert of RND-05 and write the console
line of RND-17 for `classInvalid`, as THEME-31.
- Examples (as THEME-31; the test runs every row and every value in it):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `rowClass` or `cellClass` is given and is not a function (the text "hot") | `classInvalid` | "A class setting is not valid." |
  | `rowClass` or `cellClass` returns a value that is not a text, `undefined` or `null` (5, `false`), or throws, for r1 | `classInvalid` | "A class setting is not valid." |

  With a column `align` of `'left'` as well, the console line names `classInvalid`. The alert and the console line
  hold no value taken from the rows, the columns or a thrown error (as RND-09).
- Reason: a class the application meant to set and the table silently dropped hides a state from the user (PRD-B16).
  Split from THEME-31: the column props and the function hooks are built apart.
- Layer: component.
- Traces: PRD-B16, PRD-T8.

## 18. Tokens, contrast and variants (THEME, milestone 8)

These statements add `density` (`'normal'`, the default, or `'compact'`) and the booleans `striped` and `hover`, each
`true` by default, and `cellBorders` and `orderColumn`, each `false` by default (PRD-T5, T6, T13; DataTables' `compact`,
`stripe`, `hover`, `cell-border` and `order-column`, FETCHED 2026-11-18 in the PRD; `striped` and `hover` on as in its
`display` class, PRD-T6 amended 2026-12-05), the example token set and the token-pair table
(PRD-T4, A12). "The example token set" is the stylesheet of `--sdt-*` values the site ships and the documentation shows,
in a light and a dark set. "The token-pair table" is a table in the documentation, beside the token table of THEME-02,
with one row per pair: each side's role as THEME-33 names it ("body text", "the stripe") and its token, and the ratio
its criterion asks (4.5 for text, 1.4.3; 3 for the rest, 1.4.11). Contrast is WCAG's contrast ratio of the two colours.
"The compact view" is the view of PRD section 4.3 with `density 'compact'` and every variant on, in a desktop context
without touch; "the light view", "the dark view" and "the no-token view" are the site's views with the light set, the
dark set and no `--sdt-*` property defined (PRD-W7, the views of `spec/site.md`); a view's density and variants are
given by its own parameters, so a view may set one prop alone. In the examples the table has 30 rows r1 to r30, sorted
by Name and then Code where a row says so, with the columns Name, Code and Date and selection on: the site's full page
(`spec/site.md` FULL-01 to FULL-06), whose list gives the rows, pages and sticky cell these examples name. A prop given
as `undefined` or `null` counts as not given. Cell borders are not claimed under 1.4.11 (PRD section 4.3). The time and
size budgets of the variants (PRD-T10 with P2, P3) are the performance group's. THEME-63 states when the hover surface
is painted, THEME-64 and THEME-41 its place in the paint order, and THEME-33 its pairs. "The surface" is the body rows'
own background; "the page" is whatever lies behind the table (the application's background, `Canvas` unless it sets
one).

**THEME-33** The token-pair table MUST hold a row for each of these pairs, in the light and in the dark set.
- Examples (the check reads this list and the token-pair table; each list row gives one pair per background, the
  backgrounds parted by ";"; a pair is held by a table row whose Foreground role and Background role are the pair's,
  each cell read without one trailing note in parentheses, and whose Ratio is at least the list's; a missing pair or
  a lower ratio is a finding, an extra row is not; no list, no table, or 0 rows in either is "could not check"; the
  test plants a table missing one pair and one with a lower ratio as canaries):

  | Foreground | Backgrounds | Ratio |
  |---|---|---|
  | body text | the surface; the stripe; the hover surface; the sorted column, rank 1; the sorted column, rank 2; the sorted column, rank 3 | 4.5 |
  | the selected text | the selected surface | 4.5 |
  | the focus ring | the page; the surface; the stripe; the hover surface; the selected surface; the filter dialog's background | 3 |
  | a row box's border and its checked mark | the surface; the stripe; the hover surface | 3 |
  | a checked row box's accent square | the selected surface | 3 |
  | a details button's border | the surface; the stripe; the hover surface; the selected surface | 3 |
  | a sort mark's muted triangle, a grip or a column separator at rest, or a drag's frame | the page; the surface | 3 |
  | a filter button's border under the pointer, on focus or while its dialog is open | the surface | 3 |
  | the progress indicator | the page | 3 |
  | the border of a button or a field | the page | 3 |
  | the filter dialog's text | the filter dialog's background | 4.5 |
  | the filter dialog's border | the filter dialog's background | 3 |
  | the search box's placeholder text | the page | 4.5 |
  | a column chooser's glyph at rest | the filter dialog's background | 3 |

  "The sorted column, rank 3" is also every later rank's surface (THEME-25). Only a data column is sorted and the
  component puts text alone in a data cell, so no focus ring, box or mark of the component's stands on a sorted-column
  surface: PRD section 4.3's ring, box borders and marks on the sorted-column surface hold with no pair to list (a
  correction, 2026-12-13, #922); a control an application renders there is the application's pair. The header row paints
  no surface of its own: its marks stand on the page, and on the surface under a sticky header or sticky columns
  (STK-16, STK-17), whose text is body text on the surface. A plain header's text is the page's, which the application
  sets, so no pair names it. On the page the filter button's border is a button's border. A checked row box is the
  browser's native box, a filled accent square with no border of its own: on the selected surface its pair is that
  square against the surface. The browser draws the box, so the check of this table reads its rows only; their ratios
  on each surface are measured by hand (stated limit). The focus ring is the component's (THEME-70), in `--sdt-focus`.

- Reason: the PRD names these pairs for 1.4.3 and 1.4.11 (section 4.3); a table that drops one leaves a pair no check
  reads (PRD-T4, PRD-A12). Each cell shows one opaque surface (THEME-41), so "selected over stripe" is the selected
  surface's pair. An earlier list paired header text and the header's marks with "the header surface"; no token
  paints one and PRD section 4.3 names no such pair, so the list names the surfaces the header stands on instead
  (a correction, 2026-12-12).
- Layer: static check.
- Traces: PRD-T4, PRD-A12.

**THEME-41** Each body cell of a data row MUST show exactly one opaque surface: the first that applies of the selected
surface, the hover surface, the sorted-column surface of its rank, the stripe and the surface; under forced colours,
`Canvas` with `CanvasText` text.
- Examples (the test runs every row in the light view with `striped`, `hover` and `orderColumn` on, sorted by Name; in a
  desktop context without touch; r1 is on a striped place; the test first asserts that the values of the surface, the
  stripe, rank 1, hover, the selected surface, body text and selected text colours differ pairwise; each cell's computed
  background has alpha 1 and equals the named token's value):

  | Cell | Selected | Pointer over its row | Surface shown | Text colour |
  |---|---|---|---|---|
  | r2, Code | no | no | the surface | body text |
  | r1, Code | no | no | the stripe | body text |
  | r1, Code | no | yes | the hover surface | body text |
  | r1, Name | no | no | the sorted-column surface of rank 1 | body text |
  | r1, Name | no | yes | the hover surface | body text |
  | r1, Name | yes | yes | the selected surface | the selected text |
  | r2, Code | yes | no | the selected surface | the selected text |

  THEME-64 states the order of the hover surface, the stripe and the surface alone; this statement adds the selected
  and the sorted-column surfaces (milestone 8).

  In the no-token view, under a light and a dark `color-scheme`, sorted by Name, then Code, then Date, with r1
  selected and the pointer away: the cells of r5 show the sorted-column surfaces of rank 1, 2 and 3 as `CanvasText`
  mixed into `Canvas` at 7 %, 6.5 % and 6 %, and r1's cells the selected surface at 10 %, with `CanvasText` text of
  at least 4.5 on each; the ranks, the stripe (4 %) and the hover surface (8 %) compute to five different colours.
  The ranks lie between the stripe and the hover surface, so the pointer never weakens a sorted cell's tint, the outcome
  DataTables' added shades have (DEP-48).

  Under forced colours every body cell shows `Canvas` with `CanvasText` text: in the no-token view, sorted by Name,
  with the second row selected and the pointer over the fourth, the first row's Code cell first shows the stripe, the
  second's the selected surface, the third's Name cell rank 1 and the fourth's Code cell the hover surface, and under
  forced colours each shows `Canvas` with `CanvasText`; the same with the example tokens and `forced-color-adjust:
  none` on the page, so no token's text is left on the system's `Canvas`. Stated limits: the emulation flips the
  media query in Chromium and Firefox, and WebKit has none. In the no-token view Chromium resets the surfaces without
  the rule, so there only Firefox's run fails without it, and the text is `CanvasText` either way; the page opted out
  of forced colours fails in both engines without the rule, on the surfaces and the text. Firefox's emulation proves
  the cascade, not the paint; the paint under a real Windows contrast theme is proved by windows/contrast.ts, whose
  row boxes' planted break sits on these surfaces.
- Reason: DataTables paints the selected surface over hover, the sorted column and stripes (FETCHED 2026-11-19, the
  DataTables 2.3.2 stylesheet; the PRD's class names are those of 3.1.5), but as translucent tints that add up; one opaque token per cell lets the token pairs
  decide contrast (PRD-A12, DEP-48). Under forced colours the engines differ without a rule (Firefox keeps the
  mixes of system colours, Chrome and Edge reset them), and a surface left behind a row's box tells its states apart
  where only the box should (A11Y-11, THEME-45).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6, PRD-T13, PRD-A12.

**THEME-69** In each theme view, a data row's details button MUST have a contrast of at least 3 between its border
and the surface its cell shows, and between its mark and that surface.
- Examples (the test runs each case, rows r1 and r2, on the full page with `striped` and `hover` on, in a desktop
  context without touch; in each view it first asserts that the four cells' backgrounds differ pairwise and each has
  alpha 1, and in a no-token view that the page's computed `color-scheme` is the one set; it reads the details cell's
  computed background, the button's computed border colour on each of its four sides, and the
  computed `fill` of its mark's path; a colour with alpha below 1 fails, as it cannot be decided; and so that each
  colour stands for its paint, that every border side has a style other than `none` and a width above 0 and that the
  button has opacity 1 and a transparent background):

  | Row | Selected | Pointer over its row | Surface shown |
  |---|---|---|---|
  | r2 | no | no | the surface |
  | r1 | no | no | the stripe |
  | r1 | no | yes | the hover surface |
  | r2 | yes | no | the selected surface |

  The views are the light view, the dark view and the no-token view under a light and a dark `color-scheme`. The
  mark is `currentColor`, the row's text (body text, or the selected text on the selected surface). A details cell is
  never sorted, so no sorted-column surface is read (THEME-33).
- Reason: PRD-A12 asks the browser check of computed colours in each theme view, and THEME-17 checks the example set's
  pairs only as written; a cascade that puts another surface or border colour on the cell is caught only where it is
  painted. The button's border is `--sdt-control-border`, and the selected surface is the darkest it stands on in the
  light set (PRD section 4.3, 1.4.11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A12.

**THEME-70** Each of the component's focusable elements MUST show, while it matches `:focus-visible`, a solid outline of
at least 2 CSS px in `--sdt-focus`, else `--sdt-text`, else `CanvasText`, 1 px outside its border box (a separator: 4 px
inside it, clear of its mark; the table: none of its own, the region draws its ring, THEME-71), with a contrast of at
least 3 against the colour beside it.
- Elements: the buttons (`sdt-button`: the details buttons, the line above the region, "Cancel", "Try again", a filter
  button, the column chooser's button and its steps, the pager's), the fields (`sdt-field`: the search box, the
  page-size select, the find fields), the sort buttons, the header and row boxes, a filter's and the chooser's option
  boxes, the separators, the grips, the skip link and its target, the filter dialogs and the column chooser, the region
  and the table (A11Y-28, A11Y-30). An application's own controls in cells, actions and panels are not among them.
- Examples (the test runs every row in Chromium, Firefox and WebKit; the stops of A11Y-45's Tab walk that are the
  component's, each dialog opened in turn, and the region, the table, the grips (a header cell's and the column
  chooser's), the skip target and the column chooser itself focused by script after a key press; for each it reads the
  computed `outline-style`, `outline-width`, `outline-offset` and `outline-color` (for the table: the region's, and that
  the table draws none), and "the colour beside it": the computed background of the nearest ancestor that paints an
  opaque one, else the page's; a colour with alpha below 1 fails):

  | View | The ring's colour | Beside it |
  |---|---|---|
  | the light view, the first row selected | `--sdt-focus` of the light set | each element's, at least 3 |
  | the dark view, the first row selected | `--sdt-focus` of the dark set | each element's, at least 3 |
  | the example page with the dark set, `--sdt-focus` removed, no `color-scheme` | `--sdt-text` of the dark set | each element's, at least 3 |
  | the no-token view under a light and under a dark `color-scheme` | `CanvasText` | each element's, at least 3 |
  | each host page of THEME-10 (the search box, whose framework may reset its offset; the host's reset is first read on a search field outside the component) | not read | the offset is 1 px |
  | the light view with a page rule `.app :focus-visible { outline-color: rgb(255, 0, 0) }` on an ancestor | `rgb(255, 0, 0)` | not read |

  Under Chromium's forced-colours emulation the ring's computed colour is a system colour (`Highlight`), not the token;
  Firefox's emulation flips only the media query and WebKit has none (A11Y-11's stated limits), and the paint under a
  real contrast theme is the Windows run's (A11Y-11). Stated limit: a page that splits its pairs, dark by its own
  colours without `color-scheme` and with no `--sdt-focus`, gets the light body text as the ring on its light page
  around the header and the toolbar (about 1.1:1); the styling guide says to set the token.
- Reason: PRD-A12 asks 3:1 for focus indicators with a browser check of computed colours, and the browsers' own rings
  are not readable that way and fall short: WebKit's is about 2:1 on every surface (MEASURED 2026-12-13, #922). One
  class's weight, so a framework's reset of the same weight loses by the load order and an application's rule of a
  class and an element wins (THEME-11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A12, PRD-A1.

**THEME-71** THEME-70's ring MUST be painted whole: neither cut by the region, a dialog or the viewport's scrolling,
nor covered by a sticky cell or the stuck header, while its element matches `:focus-visible`.
- Examples (the test runs every row in Chromium, Firefox and WebKit, in the light view; "painted whole": a screenshot of
  the element focused differs from one of it blurred, by more than 2 levels in a channel, in at least 90 % of the pixels
  of one of the two lines of pixels the ring covers on each of the four sides, the corners left out: 1 and 2 CSS px
  outside the border box for a ring drawn outside, 2 and 3 CSS px inside it for a separator; a side outside the viewport
  is "could not check"; a ring cut to 1 of its 2 px still passes, a stated limit of reading the better line where the
  engines snap the ring differently; focus comes by Tab, or by script after a key press where the element is no Tab
  stop):

  | Page and state | Element |
  |---|---|
  | the full page, nothing scrolled | the first body row's box, and the header box |
  | sticky columns, Name and Code `sticky`, the columns resizable | Name's separator, between two sticky header cells; the last column's separator |
  | sticky columns, nothing scrolled | the table (A11Y-28's hand-over) |
  | sticky columns, the region scrolled sideways by 200 px | the region |
  | the stuck header, the window scrolled 300 px | a body row's box, the first below the header |
  | the region narrower than the table (the 320 view) | the last column's sort button, reached by Tab, which scrolls the region to it |
  | the region narrower than the table (the 320 view) | the last column's sort button, focused by script with no scroll of the browser's own, so STK-08's scroll alone brings it in |
  | an open filter dialog whose options scroll (more than 10) | its last option's box, reached by Tab, which scrolls the dialog to it |
  | the table page, 30 columns, a viewport 600 px wide: the region taller than the viewport | the region, reached by Tab, which Chromium and WebKit scroll to the viewport's top: its top side |

  The table's ring is the region's: inside the region the cells would paint over a ring drawn inside the table, and the
  region would cut one drawn outside. A separator's ring is drawn inside its own box, which ends at its header cell's
  end edge. STK-08's scroll counts a control's outline (its width and offset) as part of the control, so the ring it
  brings clear of a sticky cell or the stuck header is clear too. The region's scroll margin of 3 px keeps its ring's
  side in view when the browsers' own focus scroll brings it to the viewport's edge. Stated limit: a region flush with
  the edge of the viewport, or of an ancestor that clips its overflow, has that side of its ring cut there (the test
  keeps 8 px around the region, as an application's layout does).
- Reason: a computed colour cannot see a ring the region or a dialog cuts, or one a sticky cell or the stuck header
  paints over (THEME-70 reads colours only); an outline is drawn outside its element's box, so the edge of a scroller,
  a stacking context or a scroll into view by the least distance takes it (#922).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-A12, PRD-A1.

**THEME-17** For each row of the token-pair table, the example token set's colours MUST have at least the row's
contrast, in the light and in the dark set.
- Examples (the check reads the example token set and the token-pair table and compares the ratio unrounded, for each
  row in each set; it reads a value written as hex (3, 4, 6 or 8 digits) or `rgb()`/`rgba()`, and any other value of a
  token a row names is "could not check". A Background token `none` is the page, which in the example set is
  `--sdt-surface`: the example page paints its body with it (site/src/example.css). A Foreground token `none` is the
  browser's own colour (a row box): the check skips the row and names how many rows it skipped (stated
  limit: measured by hand, THEME-33). A Ratio that is not a number of at least 1, no token-pair table, no set, or 0
  rows compared is "could not check"; a row that cannot be checked never hides another row's finding. The canaries
  hold every row of this table, and further rows for each colour syntax and each case named here):

  | Foreground value | Background value | Ratio asked | Result |
  |---|---|---|---|
  | `#333333` | `#ffffff` | 4.5 | passes (12.63) |
  | `#000000` | `#ffffff` | 21 | passes (21, the ratio exactly) |
  | `#999999` | `#ffffff` | 4.5 | finding (2.85) |
  | `#777777` | `#ffffff` | 4.5 | finding (4.48) |
  | `#807474` | `#ffffff` | 4.5 | finding (4.4985, unrounded) |
  | `#767676` | `#ffffff` | 3 | passes (4.54) |
  | `#aaaaaa` | `#ffffff` | 3 | finding (2.32) |
  | `rgb(0 0 0 / 0.5)` | `#ffffff` | 3 | finding: a colour with alpha below 1 cannot be decided here |
  | a token the set does not define | `#ffffff` | 4.5 | could not check |
  | `color-mix(in srgb, #000 50%, #fff)` | `#ffffff` | 3 | could not check |

- Reason: A1 is claimed with the example tokens (PRD-T4); a unit check over every pair catches a bad value before any
  page renders it (PRD-A12).
- Layer: static check.
- Traces: PRD-T4, PRD-A12.

**THEME-34** The example token set MUST define every name of THEME-02's token table, in the light and in the dark set.
- Example: a token table row `--sdt-stripe` with no `--sdt-stripe` in the dark set is a finding; the check reports
  how many names it read, and 0 is "could not check".
- Reason: a name the set leaves out falls back to the stylesheet's own value, which no pair or size check read
  (PRD-T4).
- Layer: static check.
- Traces: PRD-T4.

**THEME-47** The styling guide `docs/styling.md` MUST hold the token table and the token-pair table, each a Markdown
table under its own heading, and every row of the token table MUST have a Paints cell that is not blank.
- Example: under "Tokens", the columns Token, Paints and Fallback, one row per `--sdt-*` name (THEME-02); under "Token
  pairs", the columns Foreground role, Foreground token, Background role, Background token and Ratio (THEME-33). A
  missing heading or column is a finding of this check and "could not check" for THEME-02 and THEME-33; the headings
  are level 2 with exactly that text, and the test plants a guide missing "Token pairs" as a canary. A planted guide
  whose `--sdt-border` row has a blank Paints cell is a finding naming `--sdt-border`.
- Reason: the checks read the tables from one known place; PRD-D9 puts the token table in the styling guide, and the
  Paints cell is the token's description (PRD-D2).
- Layer: static check.
- Traces: PRD-D9, PRD-T4, PRD-D2.

**THEME-19** `density 'compact'` MUST lower the body and header cells' padding and MUST change no other property of
THEME-10's named set.
- Examples (the test runs every row; the light view with `density` as given and no variant on):

  | `density` | Body and header cells' padding (block and inline) | Every other property of THEME-10's set, on every element |
  |---|---|---|
  | `'normal'` | the normal padding | as THEME-10 states |
  | `'compact'` | less than the normal padding on each side, read from its own padding tokens | equal to the `'normal'` row |

  No height is fixed: in both densities, a body cell holding five lines of text makes its row taller than a row of
  one line (this guards against a cell taken out of table layout; a cell `height` acts as a minimum, THEME-37). Its targets keep 24 by 24 CSS px (THEME-22).
- Reason: compact tables show more rows without shrinking targets or fixing heights (PRD-T5).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T5.

**THEME-20** With `striped`, the stripe MUST be counted over data rows only, also where a data row has a child row
open.
- Example (on the selection page, which defines no token, so the surface is `Canvas` and the stripe its fallback; the
  test first asserts that the two differ):

  | Body rows, in order | Cells with the stripe surface |
  |---|---|
  | r1, r1's child row, r2, r3 | the cells of r1 and r3; the child row's cell keeps the surface |

  The stripe on a sticky cell is STK-18's.
- Reason: a child row is not a data row, so it must not shift the pattern (PRD-T6); DataTables' `stripe` counts it
  (DEP-71). Which surface wins on a striped cell is THEME-41's.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6.

**THEME-62** With `striped`, the first, third and every other odd data row MUST have the stripe surface on each of its
body cells, counted from the first row of the page; a message row MUST keep the surface, also under the pointer; and
every body cell's text MUST be `--sdt-text`'s value, or with no token `CanvasText`, whatever the page's own text
colour (a selected row's text is THEME-41's, a sorted cell's surface THEME-25's).
- Examples (the test runs every row; the message rows in the no-token view, the others in the light view; each cell's
  computed background equals the value of `--sdt-surface` or `--sdt-stripe`, or with no token `Canvas` for the
  surface; the test first asserts that the surface and the stripe differ):

  | Body rows, in order | Cells with the stripe surface |
  |---|---|
  | r1 to r4 | the cells of r1 and r3; r2 and r4 show the surface |
  | page 2 of `pageSize` 5: r6 to r10 | the cells of r6, r8 and r10 (the count starts on each page) |
  | the empty message (`rows []`) | none: its cell shows the surface, also with the pointer over it |
  | the stopped message (`status 'stopped'`) | none: its cell shows the surface, also with the pointer over it |
  | r1 to r4, `striped` not given | the cells of r1 and r3 (the default) |
  | r1 to r4, `striped false` | none |

- Reason: DataTables' `stripe` and its `display` class, whose first data row is striped (FETCHED 2026-12-05, the
  DataTables 3.1.5 stylesheet: `tbody tr:nth-child(odd)`); the table holds one page, so the count starts on each page;
  a message row is not a data row (PRD-T6, STATE-03).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6.

**THEME-63** With `hover`, where the device can hover, each body cell of the data row under the pointer MUST show the
hover surface; with `hover false`, or on a device that cannot hover, the row keeps the surface it shows without the
pointer.
- Examples (the test runs every row; the light view; "can hover" is the media feature `(hover: hover)`; the test first
  asserts that the row matches `:hover`):

  | Pointer over | `hover` | Device | Cells with the hover surface |
  |---|---|---|---|
  | r2 | not given (the default) | can hover | the cells of r2 only |
  | r1 (striped) | not given | can hover | the cells of r1 only (hover over the stripe) |
  | r2 | `false` | can hover | none: r2 shows the surface |
  | r1 | `false` | can hover | none: r1 shows the stripe |
  | r2 | not given | cannot hover (touch) | none: r2 shows the surface |
  | r2's last cell, on the table page (three columns, no token) | not given | can hover | every cell of r2 |
  | a header cell, on the table page | not given | can hover | none; the header cell keeps its background |

- Reason: DataTables' `hover` (PRD-T6); a tap on a touch screen would otherwise leave the surface on the tapped row
  (the hover rule of PAGE-42).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6.

**THEME-64** Each body cell of a data row MUST show exactly one opaque surface, the first that applies of the hover
surface, the stripe and the surface, and each MUST be its token's value, or with no token its fallback.
- Examples (the test runs every row, with `striped` and `hover` on, in a desktop context without touch; in each view it
  first asserts that the three values differ pairwise; each cell's computed background has alpha 1):

  | View | The surface, the stripe, the hover surface |
  |---|---|
  | the light view | `--sdt-surface`, `--sdt-stripe` and `--sdt-hover` of the light set |
  | the dark view | the same tokens of the dark set |
  | the no-token view, light `color-scheme` | `Canvas`, and `CanvasText` mixed into `Canvas` at 4% and at 8% |
  | the no-token view, dark `color-scheme` | the same expressions, which then compute to dark values |

  The text of a data row's cells is `--sdt-text`'s value, or with no token `CanvasText` (a selected row's: THEME-41);
  in the no-token view, under
  either `color-scheme`, and on a page that sets a dark background and light text of its own without `color-scheme`,
  the cells' text has a contrast of at least 4.5 on each of the three surfaces. The table, its region and caption and
  the controls get no background or text colour from these rules.
- Reason: one opaque token per cell lets the token pairs decide contrast (PRD-A12, DEP-48), and with no token the
  system-colour mixes follow the page's `color-scheme` and the user's forced colours (PRD-T1); a surface set without
  its text colour can leave dark text on a dark surface (WCAG F24).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6, PRD-T1, PRD-A12.

**THEME-36** With `cellBorders`, every body and header cell MUST have a border of at least 1 CSS px on each side it
shares with another cell.
- Example: the table page with its three columns and no token, the cells of r1 to r3 and the header cells above them:
  each edge two of them share has, on one of its two sides, a computed border width of at least 1 px and a border
  colour with alpha above 0 (17 edges: 8 between columns, 9 between rows); without `cellBorders`, the 8 edges between
  columns have none. The edges between rows are the row divider and the header's rule (THEME-59), which the borders
  meet.
- Reason: DataTables' `cell-border` (PRD-T6).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T6.

**THEME-25** With `orderColumn`, the body cells of each sorted column MUST have the sorted-column surface of its rank,
unless a surface of higher precedence applies (THEME-41).
- Examples (the test runs every row; the light view):

  | `sort` | Name's body cells | Code's body cells | Date's body cells |
  |---|---|---|---|
  | Name ascending | rank 1 surface | the surface | the surface |
  | Name, then Code, then Date | rank 1 surface | rank 2 surface | rank 3 or later surface |
  | `[]` | the surface | the surface | the surface |
  | Name ascending, `orderColumn` not given | the surface | the surface | the surface |

  Header cells are not painted. Which surface wins on a sorted cell is THEME-41's.
- Reason: DataTables' `order-column`, by rank because ranks are known (PRD-T13, PRD-B5).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T13.

**THEME-21** Each length token of the package's stylesheet MUST fall back to `0` or a `rem` value, and each font-size
token MUST fall back to `inherit`.
- Examples (the scan runs every row against a canary stylesheet holding it):

  | Declaration | Result |
  |---|---|
  | `padding-block: var(--sdt-cell-padding-block, 0.5rem)` | passes |
  | `padding-block: var(--sdt-cell-padding-block, 8px)` | finding |
  | `font-size: var(--sdt-body-font-size, inherit)` | passes |
  | `font-size: var(--sdt-body-font-size, 0.875rem)` | finding |
  | `vertical-align: var(--sdt-header-align, bottom)` (a keyword token) | passes |
  | `height: var(--sdt-row-min-height, 2.5rem)` on a body cell | passes |
  | `height: var(--sdt-row-min-height)` (no fallback) | finding |
  | `padding-inline: var(--sdt-cell-padding-inline, 0)` | passes |
  | `padding-inline: var(--sdt-cell-padding-inline, 1em)` | finding |
  | `border-radius: var(--sdt-radius, calc(0.25rem + 1px))` | finding |

  A length token is a `--sdt-*` property read in a `padding*`, `height`, `width` or `border*-radius` declaration; a
  fallback of `0` or in `rem` passes; any other unit, a `calc()` or a missing fallback is a finding. The scan reads the
  stylesheet as THEME-01 does; a keyword token (as `vertical-align`) is not read; 0 length or font-size declarations is
  "could not check".
- Reason: `rem` keeps 1.4.4, and font sizes inherit so the table takes the container's size (PRD-T9, PRD-T11).
- Layer: static check.
- Traces: PRD-T9.

**THEME-37** Each size token MUST set its property when the application defines it.
- Examples (the test runs every row; the no-token view, then the row's one token defined on the component's
  container through CSSOM `style.setProperty`, which the strict policy allows; for rows 2 on, the test first asserts
  that the value read without the token differs from the row's value, so a row cannot pass on the fallback; for row 1
  it first asserts that the container's 20px differs from the browser default 16px):

  | Token defined | Read on | Computed value |
  |---|---|---|
  | none, the container's `font-size` 20px | a body cell and a header cell | `font-size` 20px |
  | the body font size, `1.25rem` | a body cell | `font-size` 20px |
  | the header font size, `1.25rem` | a header cell | `font-size` 20px |
  | the cell padding (inline), `1rem` | a body cell and a header cell | `padding-inline-start` 16px |
  | the cell padding (block), `1rem` | a body cell and a header cell | `padding-block-start` 16px |
  | the compact cell padding (inline), `0.375rem`, with `density 'compact'` | a body cell | `padding-inline-start` 6px |
  | the compact cell padding (block), `0.125rem`, with `density 'compact'` | a body cell | `padding-block-start` 2px |
  | the minimum row height, `3rem` | a body cell of one line | border-box height (`getBoundingClientRect`) 48px (the minimum is the cells' `height`: browsers ignore `min-height` on table rows and cells; taller content still grows the row) |
  | the corner radius, `0.5rem` | the region, a button, a filter field | `border-top-left-radius` 8px |
  | the sort-mark size, `1rem` | a sort mark | `width` 16px |
  | the header vertical alignment, `top` | a header cell | `vertical-align` top |
  | none, the header row's `vertical-align` top (the default middle first asserted) | a header cell | `vertical-align` top (the row's, inherited as without the token) |
  | the input padding, `0.5rem` | a filter field | `padding-inline-start` 8px |

  The tokens' names are those of THEME-02's table.
- Reason: what grids expose beside colour; the application sizes the table without overriding its rules (PRD-T9).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T9.

**THEME-22** In the compact view, every pointer target of the component MUST be at least 24 by 24 CSS px.
- Example: as A11Y-39, in the compact view with the light, the dark and the no-token sets: every target at least 24
  by 24.
- Reason: compact lowers padding, never a target below WCAG 2.5.8 (PRD-T5, PRD-A6, PRD-T10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T10, PRD-A6, PRD-T5.

**THEME-42** In the compact view, the clipping check MUST pass in the zoom, 320 and spacing views, with and without
a dialog open.
- Example: as A11Y-40, A11Y-41, A11Y-42 and A11Y-49, in the compact view with the light, the dark and the no-token
  sets: the clipping check passes, and an open dialog's box lies within the viewport.
- Reason: every shipped variant meets A1's claims (PRD-T10, PRD-A11; PRD section 4.3's variant views).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T10, PRD-A11.

**THEME-43** In the compact view, every control but the region MUST show a visible focus indicator, also under the
pointer.
- Example: as A11Y-45, in the compact view with the light, the dark and the no-token sets, with the pointer over a
  striped row, a plain row, a selected row and a sticky cell in turn, and with one row both focused and hovered: each
  control's indicator is visible as A11Y-45 measures it.
- Reason: WCAG 2.4.7 on plain, striped, selected and hovered rows (PRD section 4.3, PRD-T10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T10, PRD-A1.

**THEME-44** In the compact view, axe MUST find no serious or critical violation in any state of the table.
- Example: as A11Y-06's states, on A11Y-06's page (the table page, `spec/site.md` VIEW-06), in the compact view with
  the light, the dark and the no-token sets: 0 serious or critical violations, the contrast rule passing. The
  invalid-input alert draws no table, so the density shows nowhere there; on that page no column sorts and the
  pointer rests outside, so `orderColumn` and `hover` paint nothing.
- Reason: 1.4.3 with the variants' surfaces, which axe decides on the rendered page (PRD section 4.3, PRD-T10).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-T10, PRD-A1.

**THEME-45** In the compact view under forced colours, the marks inside the table MUST stay visible: focus
indicators, box states, sort marks and column separators.
- Examples (the test runs every row, on the full page in the compact view of this section with the light set, in
  Chromium's forced-colours emulation with A11Y-11's checks and their planted breaks):

  | Item | Check |
  |---|---|
  | every control inside the table that A11Y-45 reaches by Tab, the column separators included | focused and unfocused differ |
  | the header box, and the box of the striped first row, sorted by Name | unchecked, checked and, for the header box, mixed differ pairwise |
  | the mark of a sort of one column, and the mark with rank "2" | ascending and descending differ |
  | a column separator, `cellBorders` on | drawn |

  A11Y-11's other items are not repeated: the skip link, the 30-column region, "Cancel", "Try again", the progress
  indicator and "Still loading" stand outside the table's rows and cells, the only parts the compact view and the
  variants restyle (their selectors name only rows, cells and the header's column separator), and A11Y-11 proves
  them. THEME-41 shows the striped, selected, sorted and hovered cells as `Canvas` under forced colours.
- Reason: stripes, hover and the sorted-column surface may vanish under forced colours; states keep their own marks
  (PRD-A8, PRD-T6); the compact padding draws the marks closer to the cell edges and the borders.
- Layer: real browser (Chromium's emulation, as A11Y-11's).
- Traces: PRD-A8, PRD-T10.

**THEME-46** The package's stylesheet MUST NOT define a `--sdt-*` custom property.
- Examples (the scan reads the stylesheet as THEME-01 does and reports how many declarations it read; with no
  stylesheet or 0 declarations it reports "could not check"; the test runs every row against a canary stylesheet):

  | Declaration | Result |
  |---|---|
  | `.sdt { --sdt-cell-padding-block: 0.25rem }` | finding |
  | `@property --sdt-x { syntax: '*'; inherits: true; initial-value: 1px }` | finding |
  | `.sdt-compact td { padding-block: var(--sdt-compact-cell-padding-block, 0.25rem) }` | passes |

- Reason: the tokens are the application's (PRD-T1); a value the package defined would hide a missing token and break
  the no-token view, where no `--sdt-*` property is defined (PRD section 4.3).
- Layer: static check.
- Traces: PRD-T1.

**THEME-38** For invalid variant input the table MUST render the alert of RND-05 and write the console line of RND-17
for the code below.
- Examples (as RND-05; the test runs every row and every value in it: one element with `role="alert"` holding
  `invalidInput`'s text, no `table` element, and the console line of the row):

  | Invalid input | Code | Console text (development) |
  |---|---|---|
  | `density` is given and is not `'normal'` or `'compact'` (`'dense'`, 5) | `densityInvalid` | "The density is not valid." |
  | `cellBorders` or `orderColumn` is given and is not `true` or `false` (`'yes'`, 1) | `variantInvalid` | "A table variant setting is not valid." |
  | `density 'dense'` and `cellBorders 'yes'` | `densityInvalid` | "The density is not valid." |
  | a column's `align 'left'` and `density 'dense'` | `alignInvalid` | "A column alignment is not valid." |

  With several faults at once, the console line names the faults of RND-05, SORT-15, FILT-32, COL-25, SEL-10, CHILD-09,
  THEME-31 and THEME-56 first, in THEME-55's order, then the first two rows of this table in their order.
  `density null` with `cellBorders null` renders no alert, the normal density and no cell borders (as not given).
  THEME-61 states the same fault for `striped` and `hover`. `cellBorders` is tested with `0` beside `'yes'` and 1.
- Reason: a variant the application meant to set and the table silently dropped changes what users see (PRD-B16).
- Layer: component.
- Traces: PRD-B16, PRD-T5, PRD-T6, PRD-T13.

**THEME-61** For a `striped` or `hover` that is given and is not `true` or `false`, the table MUST render the alert of
RND-05 and write the console line of RND-17 for `variantInvalid`; given as `undefined` or `null`, each MUST take its
default, `true`.
- Examples (as RND-05; the test runs every row: for an alert, one element with `role="alert"` holding
  `invalidInput`'s text, no `table` element, and the console line of the row):

  | Input | The table shows | Console text (development) |
  |---|---|---|
  | `striped 'yes'`, `striped 1`, `hover 'yes'`, `hover 1`, `hover 0` or `hover ''` | the alert | "SvelteDT: variantInvalid: A table variant setting is not valid." |
  | `striped` and `hover` each `undefined` or `null` | the table, striped and with the hover surface (the classes `sdt-striped` and `sdt-hover` on the table) | none |
  | `striped false` and `hover false` | the table, neither class | none |
  | a column's `align 'left'` and `striped 'yes'` | the alert | "SvelteDT: alignInvalid: A column alignment is not valid." |

  The fault comes after THEME-31's and THEME-56's (THEME-55), and before the other faults of THEME-38. Like those it
  keeps "Reset table" (FILT-30): the columns have passed RND-05's checks.
- Reason: a variant the application meant to set and the table silently dropped changes what users see (PRD-B16); a
  Svelte prop default applies to `undefined` only, and section 18 counts `null` as not given.
- Layer: component.
- Traces: PRD-B16, PRD-T6.

## 19. Large pages: every row, added in parts (ROWS, milestone 10)

These statements add no prop. A row is **drawn** when its `tr` is in the document. The **new rows** of a change are the
given rows whose ids no drawn row has; at a mount every given row is new. A **frame** is one update of the rendering,
read by a test in a `ResizeObserver` on the body, installed before the change: it runs after layout and before paint,
once per frame in which the body's size changed. More than 250 new rows (PRD-P6's threshold) are added **in parts**: a
first part of 100 rows, then parts of 250, so the rows drawn grow by 100, 350, 600, 850 and so on; the first frame that
shows any new row shows only some of them, the first 100 + k × 250 new rows in the given order, fewer than the number of
new rows, and later frames add more. The parts and the wait for a frame between them were chosen by probes in Chromium,
Firefox and WebKit, the first part's 100 by PRD-P2's page swap (decision record 015). The application's `rows` stays the
data throughout: the row count, the select-page box and the detail rows speak for every given row. ROWS-03 to ROWS-09
hold with Svelte's `experimental.async` compile option on or off, and their simulated-DOM rows run in both compiles (the
gate's async unit run, #688); ROWS-01, ROWS-02 and the browser row of ROWS-04 run without the option.

**ROWS-01** Once its rows are all added, a table MUST draw every given row, up to 1000, in the order given.
- Examples (the test runs every row; `table.html?cols=15`, each row's last frame read after the frames stop):

  | Change | Body rows drawn, in order |
  |---|---|
  | a mount with 1000 rows | the 1000 rows, the first given first, the last given last |
  | `rows` changes from 25 rows to 1000 rows with new ids | the 1000 new rows, in the given order, none of the 25 |

  Break that turns it red: the body drawing `rows.slice(0, 999)`.
- Reason: find-in-page and the table navigation of a screen reader need every row in the document; the table does
  not virtualise (PRD-P1).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-P1, PRD-B1.

**ROWS-02** More than 250 new rows that come at once in the browser MUST be added in parts, in the order given.
- Examples (the test runs every row; `table.html?cols=15`; each frame holds a leading run of the given rows):

  | Change | The first frame showing a new row | A later frame |
  |---|---|---|
  | a mount with 1000 rows (`?long`, then mounted) | the first 100 + k × 250 rows, 100 + k × 250 below 1000 | all 1000 |
  | `rows` changes from 25 rows to 1000 rows with new ids | the first 100 + k × 250 new rows, 100 + k × 250 below 1000 | all 1000 |

- Reason: 1000 rows at once take one long task before the first painted frame on a slow device; parts show the first
  rows sooner and keep the page responsive between them (PRD-P6). The test reads frames, not times: the first frame
  is expected to show the first part alone (k = 0), as the probes saw in every run, and on a loaded runner the timer
  that serves a hidden page, which has no frames, may add a second part before the first frame (decision record
  015). So this test checks that each frame holds a count parts can give; the exact sizes of the parts are ROWS-03's
  and ROWS-05's rows.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-P6.

**ROWS-03** 250 or fewer new rows MUST be drawn at once, and 251 or more MUST be drawn 100 at first, then 250 after
each frame.
- Examples (the test runs every row; the rows drawn read right after the props update, before any frame; a
  `MutationObserver` installed before the change records every `tr` added, and the only ones added are the new rows
  among those drawn, each once, read right after and again once the frames have run):

  | Rows drawn before | `rows` then | Drawn right after | Drawn once the frames have run |
  |---|---|---|---|
  | none (a mount) | 250 rows | 250 | 250 |
  | none (a mount) | 251 rows | the first 100 | 251 |
  | 100 rows | those 100 and 250 rows with new ids | 350 | 350 |
  | 350 rows | those 350 and 250 rows with new ids, in one order | 600 | 600 |
  | 350 rows | those 350 and 251 rows with new ids | the 350 and the first 100 new rows, in the given order | 601 |
  | 600 rows, then `status 'failed'` | the same 600 rows, `status 'ready'` | the first 100 | 600 |
  | none (a mount), in a page that gives no frame | 251 rows | the first 100 | 251 after 100 ms, and not before |

  The third row: rows drawn at once count as drawn, as the fourth row's 350 drawn in parts do. The sixth row: a table
  that left its ready state draws no row, so the same ids come back as new rows. The last row: a hidden page gets no
  frame (the HTML standard's rendering update skips it), so a timer adds the next part there. Each further part comes
  after a frame, well before that timer: a mount with 600 rows draws 100, then 350 after one frame, then 600 after the
  next. Each part is one step, and the 100 ms count from the last part: on a page whose frames come late, a mount with
  1000 rows draws 350 after a frame at 10 ms, and 600 at 110 ms with no further frame, not before; a frame and the
  timer that come at the same moment add one part, 350, and the next frame adds the next. Break that turns the
  `MutationObserver` half red: every new row drawn and all but the first part removed again in the same update (the
  order of Svelte's `experimental.async`, where blocks update before the table's pre-effect).
- Reason: below the threshold one frame is fast enough (PRD-P6: 250 rows at once took 53 ms at 4x CPU throttle). Above
  it the first part is smaller than the threshold, so the first frame of a page swap fits PRD-P2's budget (a first part
  of 100 drew a 1000-row swap's first frame in 39 ms against 62 ms with 250, on the maintainer's Mac), and the later
  parts are 250, since each part's cost grows with the rows already drawn (parts of 100 throughout took a quarter
  longer to draw all 1000; decision record 015).
- Layer: component.
- Traces: PRD-P6.

**ROWS-04** A table rendered on the server MUST hold every given row in its HTML, and hydration MUST keep each of
those row elements, adding and removing none.
- Examples (the test runs every row):

  | Set-up | Result |
  |---|---|
  | a table of 600 rows rendered on the server, put into the simulated DOM and hydrated in development mode | the HTML holds the 600 rows; after hydration and once every frame and timer has run, each `tr` is the same element (`===`) as before, none is added, and Svelte reports no hydration mismatch |
  | as above, and a second table of 600 rows that the page mounts after hydration | the first table as above; the second draws 100 rows right after its mount and 600 once the frames have run |
  | as the first row, then the first table's `rows` changes to 600 rows with new ids | 100 of them right after the change, and only those 100 added (as in ROWS-03), 600 once the frames have run |
  | a table of 600 rows rendered on the server by a build that resolves the `browser` export condition, with no `document` (as a Cloudflare Workers build) | the render throws nothing, and the HTML holds the 600 rows |
  | the consumer's `/theme?rows=1000`, loaded in a real browser | the server's HTML holds the 1000 rows; from before parsing until the frames stop no row is removed (a `MutationObserver` on the document), and 1000 rows are drawn at the end |

  Breaks that turn them red: hydration drawing the first 100 rows only (the first row), and a server known by esm-env's
  `BROWSER` alone, which is true in such a build (the fourth row: the render reads the missing `document`).
- Reason: a page rendered on the server already shows its rows; taking them away on hydration would remove rows the
  reader sees, and Svelte removes a server row the client's first render lacks without a warning (PRD-P6, PRD-K4).
- Layer: component; the last row in a real browser (Chromium, Firefox, WebKit).
- Traces: PRD-P6, PRD-K4.

**ROWS-05** A change of `rows` while rows are being added in parts MUST end with exactly the newest rows drawn.
- Examples (the test runs every row; a mount with 600 rows, then the change right after its first part; the only `tr`
  added are the new rows among those drawn, each once, as in ROWS-03):

  | `rows` then | Drawn right after | Drawn once the frames have run |
  |---|---|---|
  | 400 rows with other new ids | the first 100 of them | exactly those 400, in order, and no row of the 600 |
  | the first 300 of the 600 | those 300 | exactly those 300, in order |
  | the 600 and 300 rows with new ids after them | the first 200 of the 600 | the 900, in order |

  The second row: 200 of the 300 are new, few enough to draw at once. The third row: the 500 of the 600 not yet drawn
  are new rows of the change, as the 300 are.

- Reason: a page swap during population shows the page asked for last, as a page swap without it does (PRD-B1).
- Layer: component.
- Traces: PRD-P6, PRD-B1.

**ROWS-06** Unmounting a table while its rows are being added in parts MUST leave no timer or frame callback of the
table pending.
- Examples (the test runs every row): a mount with 600 rows, unmounted right after its first part, unmounted after
  its first frame came but before the part that frame starts, and unmounted after a second part the 100 ms timer
  added where no frame came: a callback is pending before the unmount; after it, and after the microtasks that follow,
  none is pending, and none runs later. Breaks that turn it red: the table not cancelling its next part on unmount, and
  a part the timer added not cancelling the frame asked for before it.
- Reason: a callback that outlives the component would run against a table that no longer exists (PRD-P6).
- Layer: component.
- Traces: PRD-P6.

**ROWS-07** While new rows are added in parts, each row drawn before the change MUST stay the same element in the
document, and the rows drawn MUST keep the given order.
- Examples (the test runs every row; a `MutationObserver` on the body records every removed node; "each step" is right
  after the change and after each frame until the frames stop):

  | Rows drawn before | `rows` then | At each step | Once the frames have run |
  |---|---|---|---|
  | 600 rows | those 600 and 400 rows with new ids, one new row after each of the first 400 of the 600 | each of the 600 is the same `tr` (`===`) as before and none is removed; the rows drawn are the given rows in the given order, some new ones left out | the 1000 in the given order |

  Right after the change the 600 and the first 100 new rows are drawn, so the 400 come in more than one part. Breaks
  that turn it red: the body keyed by its index (the stay half), and every new row drawn at once (the parts half).
- Reason: a row the reader sees, or one that holds focus, must not vanish or be rebuilt while others are added
  (PRD-B1). The test runs in the simulated DOM, not in three engines: the elements are kept by the table's keyed
  rendering, whatever the engine, and ROWS-02 reads the painted frames. Where new rows land between drawn rows, the
  stripes of the drawn rows and an open detail row's id may change from step to step (decision record 015).
- Layer: component.
- Traces: PRD-P6, PRD-B1.

**ROWS-08** While rows are added in parts, the row count, the header box and the detail rows MUST speak for every
given row, drawn or not.
- Examples (the test runs every row; the first four read right after a mount with 600 rows, while 100 are drawn):

  | Set-up | Result |
  |---|---|
  | none | the live region states "600 rows displayed" (A11Y-05) |
  | `selection`, `isSelected` true for all 600 | the header box is checked; a press emits `onselectpage(false)` (SEL-02, SEL-07) |
  | `selection`, `isSelected` true for all but the 600th row, which is not drawn yet | the header box is mixed; a press emits `onselectpage(true)` |
  | `selection`, `isSelected` true for the 500 rows not drawn yet only | the header box is mixed; a press emits `onselectpage(true)` |
  | `detail`, 600 rows drawn with `expanded` holding the 1st and the 600th row and the 300th new row, then `rows` changes as in ROWS-07 | at each step each open row drawn is followed by its detail row, whose id its button's `aria-controls` names, and no detail row stands without its row: the 300th new row, in the second part, has none right after the change |

  Breaks that turn it red: the count and the header box read from the rows drawn in place of the given rows, and a
  button's `aria-controls` taken from its row's place among the given rows.
- Reason: the rows are the application's data while the table adds their elements; a count, a header box or an open
  detail that followed the drawing would change while the data did not (PRD-P6, PRD-A4, PRD-B13, PRD-B27).
- Layer: component.
- Traces: PRD-P6, PRD-A4, PRD-B13, PRD-B27.

**ROWS-09** Once its rows are all drawn, at once or in parts, the table MUST leave no frame or timer callback of its
own pending, the live count's settle timer excepted, which ends 400 ms after its last change (A11Y-05).
- Examples (the test runs every row; pending read after the microtasks that follow the last row drawn):

  | Change | Drawn | Pending then |
  |---|---|---|
  | a mount with 250 rows | 250, at once | none |
  | 100 rows drawn, then `rows` changes to those 100 and 250 rows with new ids | 350, at once | the settle timer only; none 400 ms later |
  | a mount with 600 rows | 600, after two frames: the last part ends on the last row | none |

  Break that turns it red: the table asking for one more part after the last one.
- Reason: idle callbacks are work on the user's page with nothing left to draw (PRD-P6).
- Layer: component.
- Traces: PRD-P6.

## 20. Column footers (FTR, milestone 13)

These statements add a column's `footer`: text, or a snippet rendered with `{ column }` (PRD-B28). A column **has a
footer** when its `footer` is a snippet or a text that is not empty (Conventions: `" "` is empty); absent, `null`, `""`
and `" "` are none. The footer row is the one row of the table's `tfoot`; the table fills it with what the columns
give and computes nothing for it (no totals). A snippet that renders nothing still counts as a footer: the table cannot
see what a snippet renders (stated limit). A function that is not a snippet (a TanStack-style `() => 'Total'`) is not
refused: Svelte gives no way to tell the two apart at run time, as for `cell` (stated limit; the type refuses it). In the examples the columns are Name, Code and Date over the rows r1 and
r2; "the footers" lists each shown column's footer cell in display order, `·` standing for an empty cell. The footer
cells of a sticky column stick with it (STK-19).

Covered by earlier statements, rows added by this group's build (their words reach every state or the whole mounted
life): FILT-30 (`footerInvalid` with Code sortable and `onreset` given: "Reset table" is shown beside the alert);
RND-13 (a `footerInvalid` input with footers given: the alert is the only state, no `tfoot`, no `table`).

**FTR-01** While a shown column has a footer, the table MUST hold one `tfoot` with one row, holding one cell per
shown column in display order with that column's footer, an empty cell under a shown column without one, and one
empty cell each under the box column and the details column.
- Examples (the test runs every row, each also rendered with Svelte's server renderer and hydrated: the same `tfoot`
  before and after hydration, and no hydration mismatch):

  | Props | The `tfoot` row's cells, in order |
  |---|---|
  | Name `footer 'Total'` | `Total`, `·`, `·` |
  | Code `footer` a snippet rendering `<strong>2 codes</strong>` | `·`, a cell holding the `strong` "2 codes", `·` |
  | Name `footer 'Total'`, Code the snippet above, Date none | `Total`, the `strong`, `·` |
  | as the row above, `selection` and `detail` given | `·` (box), `·` (details), `Total`, the `strong`, `·` |
  | as the row above, `selection` only | `·` (box), `Total`, the `strong`, `·` |
  | as the row above, `detail` only | `·` (details), `Total`, the `strong`, `·` |
  | Name `footer 'Total'`, Code `footer ''` | `Total`, `·`, `·` |
  | Name `footer '<b>x</b>'` | the text `<b>x</b>`, no `b` element; `·`, `·` |

  In every row each footer cell is a `td` (role `cell`); the `tfoot` row carries no `sdt-row` and no cell of it
  carries `sdt-cell` (PRD-K3: those classes mark the body's data rows and cells). In the snippet rows the snippet
  receives one object whose `column` is the column object given (`===`).
- Reason: a footer is the application's text about the column, read with the column's header above it ("Code, 2
  codes"); a `th` would be a second column header. The box and details columns keep their places so each footer
  stays under its column.
- Layer: component.
- Traces: PRD-B28, PRD-K3.

**FTR-02** While no shown column has a footer, the table MUST NOT hold a `tfoot`, on the server render as in the
browser.
- Examples (the test runs every row, each also rendered with Svelte's server renderer):

  | Props |
  |---|
  | no column gives a `footer` |
  | every column `footer null` |
  | every column `footer ''` |
  | every column `footer ' '` |
  | Name `footer 'Total'`, `columnState { hidden: ['name'] }` |

- Reason: a row of empty cells reads as a fault and a screen reader reads it as a row of blanks; a footer is hidden
  with its column (PRD-B28). DataTables hides an empty footer too (`tfoot:empty`, FETCHED 2026-12-08).
- Layer: component.
- Traces: PRD-B28.

**FTR-03** The footer cells MUST follow a change of `columnState.hidden` and `columnState.order`, and the footer row
MUST appear and go as a shown column comes to have a footer and no longer has one.
- Examples (the test runs the rows in order on one mounted table; Name `footer 'N'`, Code `footer 'C'`, Date
  `footer 'D'`; after each change the footers in display order):

  | Change | The footers |
  |---|---|
  | (mount) | `N`, `C`, `D` |
  | `columnState { hidden: ['code'] }` | `N`, `D` |
  | `columnState { hidden: ['code'], order: ['date', 'name', 'code'] }` | `D`, `N` |
  | `columnState { hidden: [], order: ['date', 'name', 'code'] }` | `D`, `N`, `C` |
  | every column's `footer` changed to `null` | no `tfoot` |
  | Name's `footer` changed to `'N2'` | `·`, `N2`, `·` |

- Reason: PRD-B28 moves and hides a footer with its column.
- Layer: component.
- Traces: PRD-B28.

**FTR-04** Each footer cell MUST span its column horizontally: its left edge and width within 1 px of its column's
header cell.
- Examples (the test runs every row; the columns page with `?widths&footer`):

  | Case |
  |---|
  | `columnState.widths` given, `oncolumnstate` applying each next state |
  | after Right on Name's separator, once the next state is applied |

- Reason: PRD-B28 resizes a footer with its column. Without sizing the browser lays each column out over all its cells,
  the footer's included, which is the table model itself.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B28.

**FTR-05** A footer cell MUST be a `cell` to assistive technology, set apart in bold, with the body cells' padding and
no border of its own but the column edges of `cellBorders`, and aligned as its column.
- Examples (the test runs every row; the columns page with `?footer`, where Name's footer is "2 items", Date's a snippet,
  and Code has `align: 'end'` and `footer 'C'`):

  | Read | Expected |
  |---|---|
  | the accessibility tree: Name's footer cell | role `cell`, not `columnheader` |
  | axe over the page | no serious or critical violation |
  | Name's footer cell: computed `font-weight` | 700 or more |
  | Code's footer cell: computed padding (block, inline) | 8 px, 10 px |
  | Name's footer cell: computed border widths, all four sides | 0 |
  | `cellBorders` true: the inline-end border of Name's and Code's footer cells; Date's (last) | 1 px or more each; 0 |
  | Code's footer cell: computed `text-align` | `end` or `right` |

- Reason: a total in normal weight directly under the data reads as one more data row; bold under the rule of
  PRD-T17 marks a summary row, as DataTables' footer cells (`th`, bold) look. The padding and borders keep the
  footer on the body cells' grid. One declaration each, so a column's `class` or an application rule takes it back
  (THEME-11).
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B28, PRD-T17.

**FTR-06** For a `footer` that is neither a text, a snippet nor null, the table MUST render the alert of RND-05 and
write the console line of RND-17 for `footerInvalid`, which names no place.
- Examples (as RND-05; the test runs every row: one element with `role="alert"` holding `invalidInput`'s text, no
  `table` element, and the console line of the row):

  | Input | Console line |
  |---|---|
  | Name `footer 5` | `SvelteDT: footerInvalid: A column footer is not valid.` |
  | Name `footer true` | the same |
  | Name `footer {}` | the same |
  | Name `footer ['a']` | the same |
  | Name `align 'left'`, Code `footer 5` | `SvelteDT: alignInvalid: A column alignment is not valid.` |
  | Name `footer 5`, `striped 'yes'` | `SvelteDT: footerInvalid: A column footer is not valid.` |

- Reason: a footer the type refuses, from an untyped caller, would print `[object Object]` or `5` in the footer; the
  order puts it after the column's alignment and before the table's variants, as the column's own settings come
  first (THEME-61).
- Layer: component.
- Traces: PRD-B28, PRD-B16.

**FTR-07** The footer row MUST show in every status the table is drawn in.
- Examples (the test runs every row; Name `footer 'Total'`; the footers are `Total`, `·`, `·` in each):

  | Props |
  |---|
  | `status 'ready'`, 2 rows |
  | `status 'ready'`, no rows (the empty text in the body) |
  | `status 'loading'` |
  | `status 'failed'` |
  | `status 'stopped'` |
  | `status 'ready'`, `busy` |

- Reason: the footer is the application's text about the columns, not about the page shown; it keeps its place while
  the body changes, so the table does not jump.
- Layer: component.
- Traces: PRD-B28.

**FTR-08** A column's `class` and `align` MUST reach its footer cell as they reach its body cells, and its
`headerClass` and the table's `cellClass` MUST NOT.
- Examples (the test runs every row; Name `footer 'Total'`):

  | Name's props, the table's props | Name's footer cell's classes |
  |---|---|
  | `class 'w-32 tabular'` | `w-32` and `tabular` |
  | `align 'end'` | `sdt-end` |
  | `align 'center'` | `sdt-center` |
  | `headerClass 'hc'`, `cellClass` returning `'cc'` | neither `hc` nor `cc` |

- Reason: a total under an end-aligned number column must be end-aligned; DataTables adds `columns.className` to the
  header and footer cells alike (`dataTables.js`, FETCHED 2026-12-08). `cellClass` takes a row, which a footer has
  not.
- Layer: component.
- Traces: PRD-B28, PRD-T7.

**FTR-09** A grip drag moved over another column's footer cell MUST show that column's landing mark of COL-39, and
released there MUST move the dragged column to that column's place, as over its body cells (COL-14).
- Examples (the test runs every row; the columns page with `?footer`; Name's grip dragged by mouse):

  | Released over | `oncolumnstate`'s `order` | The landing mark during the move |
  |---|---|---|
  | Date's footer cell | `['code', 'date', 'name']` | on Date's header cell, at its end |
  | Code's footer cell | `['code', 'name', 'date']` | on Code's header cell, at its end |

- Reason: COL-14 drops over a column's header cell or one of its cells; the footer cell is one of them.
- Layer: real browser (Chromium, Firefox, WebKit).
- Traces: PRD-B28, PRD-B11.

## 21. Time budgets on the reference page (TIME, milestone 10)

These statements add no prop. The **reference page** is the test site's `budget.html` (PRD-P2): a table of 1000 rows
by 15 columns of the site's dataset, with `selection` applied by the page as an application applies it, the shipped
stylesheet and the example token set, and nothing else styled. Its two pages of 1000 rows have ids of their own, so a
**page swap** gives the table 1000 new rows. A run **ends** with a task posted from the first frame after its start,
in that frame's animation-frame callback: the task runs once the frame's style, layout and paint are done, and before
the table's next part (ROWS-02), whose callback comes after it. The figures are taken in Playwright's pinned Chromium,
in CI's `budget` job, on the runner class the budgets are calibrated on (`docs/engineering/gates.md`).

**TIME-01** On the reference page, the median of 30 runs of each action MUST be at most its budget.
- Examples (the test runs every row; each run checks that the frame it ends on shows 100 + k × 250 new rows, 100 + k ×
  250 below 1000, and none of the rows drawn before, and that no part was added before the run ended):

  | Action | A run starts | 30 runs | Budget (target) | Break that turns it red |
  |---|---|---|---|---|
  | mount | just before the state change that mounts the table, on a page just loaded with the table left out | one per page load | 150 ms (500 ms) | `?plant=mount`: the budget's time of busy work in the first cell read after the mount |
  | page swap | just before the table is given the other page | in one page, every swap after the last part of the one before | 200 ms (200 ms) | `?plant=swap`: the same in the first cell read after the swap |
  | selection change | at the press on a row's box (the click's time stamp) | on the first 15 rows' boxes, each selected, then each cleared | 70 ms (70 ms) | `?plant=select`: the same in the first `isSelected` call after the press |

  Each break is a test of its own, which asserts that the planted page's median is over the budget. The mount and the
  swap end on the frame with the first part, as PRD-P2 says for the swap; the time to the frame with all 1000 rows
  and Chromium's Element Timing of the first new cell are written beside the figures and asserted by no test.
- Reason: PRD-P2's three figures, on its reference, with a planted slowdown per action that must turn its test red.
  The budgets are decision record 020's, which recalibrated record 016's by its rule from CI's measured runs (the
  median × 1.5, rounded up to 50 ms for mount and swap and to 10 ms for a selection change); no budget is over its
  target.
- Layer: real browser (Chromium, in CI's `budget` job).
- Traces: PRD-P2.

**TIME-02** The `budget` job MUST run on the runner label, Chromium major and Svelte minor its budgets' decision records
name, and the budgets TIME-01 and LOCAL-47 (`spec/local.md`) assert and the tolerance LOCAL-49 asserts MUST be their
records'.
- Examples: record 020 (TIME-01, LOCAL-47 and LOCAL-49) names `ubuntu-24.04`, Chromium 159 and Svelte 5.60. A
  Playwright update that brings Chromium 160, a Svelte 5.61, or the job moved to `ubuntu-26.04` turns the test
  red until a new record measures the budgets again and names the new versions; so does a budget, tolerance, label or
  version edited in the test's figures without the record that names it.
- Reason: PRD-P2 recalibrates the budgets, through a record, when the runner image's major, Chromium's major or
  Svelte's minor changes, and PRD-P4 fixes its budgets as P2 does and its tolerance from a calibration run on the CI
  runner; this red is what asks for it.
- Layer: real browser (Chromium, in CI's `budget` job), which reads the job's `runs-on` in `.github/workflows/ci.yml`
  and the records' text.
- Traces: PRD-P2, PRD-P4.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| RND-01 | PRD-B1 |
| RND-02 | PRD-B3 |
| RND-08 | PRD-B3 |
| RND-03 | PRD-S2 |
| RND-04 | PRD-S2 |
| RND-05 | PRD-B16, PRD-B3 |
| RND-09 | PRD-S4, PRD-B16 |
| RND-10 | PRD-B16 |
| RND-13 | PRD-B16, PRD-B15 |
| RND-14 | PRD-A3, PRD-B16 |
| RND-15 | PRD-B1 |
| RND-16 | PRD-B1 |
| RND-17 | PRD-B16, PRD-S4 |
| RND-18 | PRD-K3 |
| RND-06 | PRD-I1, PRD-I2 |
| RND-07 | PRD-B3 |
| RND-11 | PRD-B3 |
| RND-12 | PRD-B3, PRD-B8 |
| STATE-01 | PRD-B15 |
| STATE-02 | PRD-B15 |
| STATE-03 | PRD-B15 |
| STATE-30 | PRD-B15, PRD-I1 |
| STATE-04 | PRD-B15, PRD-K3 |
| STATE-05 | PRD-B2, PRD-B1 |
| STATE-06 | PRD-B15 |
| STATE-07 | PRD-B15 |
| STATE-08 | PRD-B15, PRD-B16 |
| STATE-09 | PRD-B22 |
| STATE-10 | PRD-B22 |
| STATE-11 | PRD-B22, PRD-B23 |
| STATE-12 | PRD-B22 |
| STATE-13 | PRD-B22 |
| STATE-14 | PRD-B22 |
| STATE-15 | PRD-B22, PRD-B23 |
| STATE-29 | PRD-B22, PRD-B2 |
| STATE-16 | PRD-B22, PRD-B23 |
| STATE-17 | PRD-B23, PRD-B3 |
| STATE-18 | PRD-B23, PRD-B24, PRD-B2 |
| STATE-19 | PRD-B2, PRD-B23, PRD-B24 |
| STATE-20 | PRD-B24, PRD-B15 |
| STATE-21 | PRD-B15, PRD-B24 |
| STATE-22 | PRD-B24, PRD-B16 |
| STATE-23 | PRD-B24, PRD-B3 |
| STATE-24 | PRD-B24, PRD-B16 |
| STATE-25 | PRD-B24, PRD-A3 |
| STATE-26 | PRD-I1, PRD-B22, PRD-B23, PRD-B24 |
| STATE-27 | PRD-S2 |
| STATE-28 | PRD-B24, PRD-B15 |
| A11Y-01 | PRD-A2 |
| A11Y-13 | PRD-A2 |
| A11Y-09 | PRD-A2 |
| A11Y-12 | PRD-A2, PRD-A3 |
| A11Y-08 | PRD-A3, PRD-A2 |
| A11Y-02 | PRD-A2 |
| A11Y-04 | PRD-A2 |
| A11Y-10 | PRD-A3 |
| A11Y-05 | PRD-A4, PRD-B15 |
| A11Y-14 | PRD-A4 |
| A11Y-15 | PRD-A4, PRD-B15 |
| A11Y-22 | PRD-A4 |
| A11Y-21 | PRD-B24, PRD-B15 |
| A11Y-23 | PRD-B24, PRD-A3 |
| A11Y-24 | PRD-A3 |
| A11Y-25 | PRD-A1, PRD-B22, PRD-B23, PRD-B24 |
| A11Y-20 | PRD-A4, PRD-B22 |
| A11Y-26 | PRD-A4, PRD-B24 |
| A11Y-27 | PRD-B23, PRD-A3 |
| A11Y-28 | PRD-B23, PRD-A3 |
| A11Y-29 | PRD-B24, PRD-A3 |
| A11Y-30 | PRD-B24, PRD-A3 |
| A11Y-31 | PRD-A3, PRD-B23 |
| A11Y-32 | PRD-B22, PRD-B24 |
| A11Y-16 | PRD-A10, PRD-A1 |
| A11Y-07 | PRD-A1 |
| A11Y-06 | PRD-A1 |
| EXP-02 | PRD-B17, PRD-B16 |
| EXP-01 | PRD-B17 |
| EXP-07 | PRD-S3, PRD-B17 |
| EXP-04 | PRD-B31, PRD-B16, PRD-A3 |
| EXP-06 | PRD-B31 |
| EXP-05 | PRD-B31 |
| FOOT-01 | PRD-B19 |
| FOOT-02 | PRD-B19 |
| FOOT-03 | PRD-B19, PRD-A3 |
| FOOT-04 | PRD-S1, PRD-T3, PRD-T15, PRD-B19 |
| FOOT-05 | PRD-B19, PRD-B22 |
| THEME-01 | PRD-T1 |
| THEME-02 | PRD-T1 |
| THEME-03 | PRD-T2, PRD-A1 |
| THEME-06 | PRD-T2, PRD-A1 |
| THEME-04 | PRD-T3, PRD-T15 |
| THEME-08 | PRD-T15 |
| THEME-09 | PRD-K3 |
| THEME-10 | PRD-T11 |
| THEME-11 | PRD-T11, PRD-D9 |
| THEME-12 | PRD-T16 |
| THEME-13 | PRD-G4 |
| THEME-14 | PRD-G4 |
| THEME-15 | PRD-T2, PRD-A1 |
| THEME-07 | PRD-S1, PRD-G2 |
| SORT-10 | PRD-B3, PRD-B4 |
| SORT-01 | PRD-B4, PRD-B2 |
| SORT-02 | PRD-B4 |
| SORT-03 | PRD-B2, PRD-B4 |
| SORT-04 | PRD-B4 |
| SORT-12 | PRD-B2, PRD-B4 |
| SORT-11 | PRD-A3 |
| A11Y-03 | PRD-A2, PRD-K3 |
| SORT-09 | PRD-B5, PRD-A1 |
| SORT-13 | PRD-B5, PRD-A1, PRD-T17 |
| SORT-29 | PRD-T17, PRD-B5, PRD-A1, PRD-A8 |
| SORT-05 | PRD-B5 |
| SORT-06 | PRD-B5, PRD-A2 |
| SORT-14 | PRD-B1 |
| SORT-15 | PRD-B16, PRD-B3, PRD-B4 |
| SORT-16 | PRD-S4, PRD-B16 |
| SORT-17 | PRD-I1, PRD-I2 |
| SORT-18 | PRD-A10, PRD-A1 |
| SORT-19 | PRD-A1 |
| SORT-20 | PRD-A1 |
| SORT-21 | PRD-T2, PRD-A1 |
| SORT-22 | PRD-T2, PRD-A1 |
| SORT-23 | PRD-S2 |
| SORT-24 | PRD-B19 |
| SORT-25 | PRD-T11 |
| PAGE-09 | PRD-B9, PRD-A1 |
| PAGE-10 | PRD-B9, PRD-A3 |
| PAGE-01 | PRD-B9, PRD-B2 |
| PAGE-02 | PRD-B9 |
| PAGE-11 | PRD-B9, PRD-A1 |
| PAGE-03 | PRD-B9, PRD-P2 |
| PAGE-17 | PRD-B9 |
| PAGE-18 | PRD-B9 |
| PAGE-04 | PRD-B9, PRD-A1, PRD-K3 |
| PAGE-12 | PRD-B9, PRD-B2 |
| PAGE-05 | PRD-B9, PRD-A3 |
| PAGE-13 | PRD-B9, PRD-B2 |
| PAGE-22 | PRD-B2, PRD-B9 |
| PAGE-21 | PRD-A3, PRD-B9, PRD-B2 |
| PAGE-06 | PRD-A3, PRD-B9 |
| PAGE-08 | PRD-B9 |
| PAGE-07 | PRD-B9 |
| PAGE-14 | PRD-B9, PRD-B2 |
| PAGE-23 | PRD-A3, PRD-B9 |
| PAGE-24 | PRD-A1, PRD-B9 |
| PAGE-15 | PRD-B9 |
| PAGE-16 | PRD-B9, PRD-S4, PRD-B26 |
| PAGE-19 | PRD-I1, PRD-B26 |
| PAGE-20 | PRD-S2 |
| PAGE-28 | PRD-A10, PRD-A1 |
| PAGE-29 | PRD-A1 |
| PAGE-30 | PRD-A1 |
| PAGE-31 | PRD-B19 |
| PAGE-32 | PRD-B19 |
| PAGE-33 | PRD-B19, PRD-A3 |
| PAGE-34 | PRD-T2, PRD-A1 |
| PAGE-35 | PRD-T2, PRD-A1 |
| PAGE-36 | PRD-T11 |
| PAGE-37 | PRD-B26, PRD-I1, PRD-I2 |
| PAGE-38 | PRD-B26, PRD-I1, PRD-I2 |
| PAGE-39 | PRD-B26, PRD-A4 |
| PAGE-40 | PRD-B26, PRD-A3 |
| PAGE-41 | PRD-B9, PRD-S4 |
| PAGE-43 | PRD-B9, PRD-S4 |
| ID-01 | PRD-B18 |
| ID-02 | PRD-B18 |
| ID-03 | PRD-B18, PRD-K4 |
| I18N-01 | PRD-I2, PRD-I1, PRD-B26 |
| I18N-04 | PRD-I1, PRD-A4 |
| FILT-29 | PRD-B6, PRD-B7, PRD-B3 |
| FILT-56 | PRD-A2, PRD-A1 |
| FILT-01 | PRD-B6 |
| FILT-27 | PRD-B6 |
| FILT-28 | PRD-B6 |
| FILT-13 | PRD-B6, PRD-A1 |
| FILT-14 | PRD-B6 |
| FILT-03 | PRD-B6 |
| FILT-15 | PRD-B6, PRD-A1 |
| FILT-16 | PRD-B6 |
| FILT-17 | PRD-B7, PRD-B2 |
| FILT-04 | PRD-B7 |
| FILT-37 | PRD-B6, PRD-B2 |
| FILT-05 | PRD-B6 |
| FILT-02 | PRD-B6, PRD-B7, PRD-A1, PRD-A10 |
| FILT-34 | PRD-B6, PRD-A1 |
| FILT-69 | PRD-B6, PRD-A1 |
| FILT-11 | PRD-B6, PRD-B7, PRD-A1 |
| FILT-12 | PRD-B6, PRD-B7, PRD-A1, PRD-B29 |
| FILT-52 | PRD-B29, PRD-B7 |
| FILT-53 | PRD-B7 |
| FILT-18 | PRD-B29, PRD-B2, PRD-B7 |
| FILT-06 | PRD-B6, PRD-B7 |
| FILT-19 | PRD-B6, PRD-B7, PRD-B19 |
| FILT-07 | PRD-B6, PRD-B7, PRD-A1 |
| FILT-36 | PRD-B19, PRD-B6, PRD-B7 |
| FILT-20 | PRD-B6, PRD-B7, PRD-A1 |
| FILT-21 | PRD-B6, PRD-B7, PRD-A1 |
| FILT-63 | PRD-B6, PRD-B7, PRD-A1 |
| FILT-64 | PRD-B29, PRD-A1, PRD-A4 |
| FILT-35 | PRD-B6, PRD-B2 |
| FILT-08 | PRD-B8, PRD-A1 |
| FILT-22 | PRD-B7, PRD-B8 |
| FILT-09 | PRD-B8, PRD-B2 |
| FILT-24 | PRD-B8, PRD-A3 |
| FILT-10 | PRD-B8 |
| FILT-25 | PRD-B8, PRD-B2 |
| FILT-70 | PRD-B2, PRD-B6, PRD-B7, PRD-B8 |
| FILT-30 | PRD-B8, PRD-B3 |
| FILT-26 | PRD-B8, PRD-B2 |
| FILT-54 | PRD-B8, PRD-B25 |
| FILT-31 | PRD-B8, PRD-A3 |
| FILT-32 | PRD-B16, PRD-B7, PRD-B6, PRD-B25 |
| FILT-39 | PRD-S4, PRD-B16 |
| FILT-33 | PRD-I1 |
| FILT-55 | PRD-I1, PRD-B25 |
| FILT-47 | PRD-I1, PRD-I2, PRD-B29, PRD-B7 |
| FILT-40 | PRD-B25 |
| FILT-71 | PRD-B25, PRD-I1 |
| FILT-41 | PRD-B25, PRD-B6 |
| FILT-42 | PRD-B25, PRD-B6 |
| FILT-48 | PRD-B25, PRD-B6, PRD-A1 |
| FILT-43 | PRD-B25, PRD-B6 |
| FILT-44 | PRD-B25, PRD-B6, PRD-B2 |
| FILT-49 | PRD-B25, PRD-B6 |
| FILT-57 | PRD-B25, PRD-B6 |
| FILT-58 | PRD-B25, PRD-B6 |
| FILT-59 | PRD-B6 |
| FILT-60 | PRD-B6 |
| FILT-61 | PRD-B7, PRD-B2 |
| FILT-62 | PRD-B2, PRD-B7 |
| FILT-46 | PRD-B8, PRD-B25 |
| COL-01 | PRD-B10, PRD-B2 |
| COL-24 | PRD-B10 |
| COL-29 | PRD-B10, PRD-A3 |
| COL-26 | PRD-B10, PRD-A1, PRD-A10 |
| COL-27 | PRD-B10, PRD-A1 |
| COL-28 | PRD-B19, PRD-B10 |
| COL-40 | PRD-B10, PRD-T17, PRD-A1 |
| COL-02 | PRD-B10 |
| COL-05 | PRD-B10, PRD-B2 |
| COL-06 | PRD-B10, PRD-B2 |
| COL-03 | PRD-B10 |
| COL-04 | PRD-B10, PRD-B2 |
| SORT-07 | PRD-B5, PRD-B10 |
| SORT-26 | PRD-B4, PRD-B10 |
| SORT-27 | PRD-B4, PRD-B10 |
| SORT-28 | PRD-B5, PRD-A2 |
| SORT-08 | PRD-B5, PRD-A2 |
| A11Y-35 | PRD-A2, PRD-B5 |
| FILT-23 | PRD-B8, PRD-B10 |
| FILT-50 | PRD-B8, PRD-A3 |
| FILT-51 | PRD-B8, PRD-B10 |
| COL-25 | PRD-B16, PRD-B10, PRD-B11, PRD-B12 |
| COL-23 | PRD-I1 |
| COL-41 | PRD-B10, PRD-B11, PRD-B12, PRD-B32, PRD-A1 |
| COL-42 | PRD-B10, PRD-T17, PRD-A1 |
| COL-43 | PRD-B10, PRD-B11, PRD-T17, PRD-A1, PRD-A2, PRD-A8 |
| COL-44 | PRD-B10, PRD-A1 |
| COL-45 | PRD-B10, PRD-B11, PRD-A1 |
| COL-46 | PRD-B10, PRD-A1, PRD-A4 |
| COL-09 | PRD-B11, PRD-B2 |
| COL-08 | PRD-B11, PRD-B32, PRD-B2, PRD-A1, PRD-A7 |
| COL-10 | PRD-B11, PRD-A1 |
| COL-11 | PRD-B11, PRD-A3 |
| COL-12 | PRD-A4, PRD-B11 |
| COL-30 | PRD-I1, PRD-I2, PRD-B11 |
| COL-38 | PRD-B8, PRD-B11 |
| COL-13 | PRD-B11, PRD-A1, PRD-T17 |
| COL-14 | PRD-B11, PRD-B2 |
| COL-20 | PRD-B11 |
| COL-15 | PRD-B11 |
| COL-16 | PRD-B11, PRD-B19 |
| COL-17 | PRD-B11 |
| COL-18 | PRD-A4, PRD-B11 |
| COL-19 | PRD-B11 |
| COL-39 | PRD-B11, PRD-B32, PRD-A8 |
| COL-47 | PRD-B32, PRD-B11 |
| COL-49 | PRD-B32, PRD-B11, PRD-A1 |
| COL-50 | PRD-B32, PRD-B11, PRD-B2 |
| COL-51 | PRD-B32, PRD-B11, PRD-B19 |
| COL-52 | PRD-B32, PRD-B11, PRD-A8 |
| COL-53 | PRD-B32, PRD-B11, PRD-A4 |
| COL-21 | PRD-B12, PRD-A1 |
| COL-48 | PRD-B12, PRD-A1, PRD-T17 |
| COL-22 | PRD-B12, PRD-B2, PRD-I3, PRD-A7 |
| COL-31 | PRD-B12, PRD-B19 |
| COL-37 | PRD-B12, PRD-B2 |
| COL-32 | PRD-B12, PRD-A1, PRD-A7 |
| COL-33 | PRD-B12, PRD-A6 |
| COL-34 | PRD-B12 |
| COL-35 | PRD-B12, PRD-B2 |
| COL-36 | PRD-I1, PRD-B12 |
| THEME-16 | PRD-T11 |
| SEL-01 | PRD-B13, PRD-A1, PRD-A2 |
| SEL-06 | PRD-B13, PRD-A1 |
| SEL-02 | PRD-B13, PRD-B34 |
| SEL-03 | PRD-B13, PRD-B2 |
| SEL-07 | PRD-B13, PRD-B34, PRD-B2 |
| SEL-08 | PRD-B13 |
| SEL-04 | PRD-B13 |
| SEL-15 | PRD-B34, PRD-A1 |
| SEL-16 | PRD-B34, PRD-B2 |
| SEL-17 | PRD-B34 |
| SEL-05 | PRD-B13, PRD-B2 |
| SEL-09 | PRD-B11, PRD-B13 |
| SEL-12 | PRD-B13, PRD-B12 |
| SEL-14 | PRD-B13 |
| SEL-13 | PRD-B13, PRD-B15 |
| SEL-10 | PRD-B16, PRD-B13, PRD-B34 |
| SEL-11 | PRD-I1 |
| STK-01 | PRD-B14 |
| STK-04 | PRD-B14, PRD-A11 |
| STK-09 | PRD-B14, PRD-A2 |
| STK-10 | PRD-B14, PRD-D3 |
| STK-03 | PRD-B14 |
| STK-05 | PRD-B14 |
| STK-06 | PRD-B14, PRD-I3 |
| STK-07 | PRD-B11, PRD-B14 |
| STK-08 | PRD-B14, PRD-A1 |
| STK-11 | PRD-B16, PRD-B14 |
| STK-13 | PRD-B14 |
| STK-16 | PRD-T2, PRD-B14 |
| STK-17 | PRD-B14, PRD-T2 |
| STK-18 | PRD-T6, PRD-B14 |
| STK-19 | PRD-B14, PRD-B28 |
| CHILD-01 | PRD-B27, PRD-A1, PRD-A2 |
| CHILD-02 | PRD-B27 |
| CHILD-03 | PRD-B27, PRD-B2 |
| CHILD-04 | PRD-B27, PRD-B2 |
| CHILD-05 | PRD-B27 |
| CHILD-17 | PRD-B27, PRD-B15 |
| CHILD-14 | PRD-B27 |
| CHILD-15 | PRD-B27, PRD-A4 |
| CHILD-11 | PRD-B18, PRD-B27 |
| CHILD-06 | PRD-B27, PRD-B1 |
| CHILD-07 | PRD-B27, PRD-A3 |
| CHILD-13 | PRD-B27, PRD-A3 |
| CHILD-08 | PRD-B27, PRD-B11 |
| CHILD-12 | PRD-B27, PRD-B12 |
| CHILD-20 | PRD-B27 |
| CHILD-16 | PRD-B27, PRD-A3 |
| CHILD-18 | PRD-B27 |
| CHILD-19 | PRD-B27, PRD-T17 |
| CHILD-09 | PRD-B16, PRD-B27 |
| CHILD-10 | PRD-I1, PRD-B27 |
| A11Y-36 | PRD-A9 |
| A11Y-48 | PRD-A9, PRD-A3 |
| A11Y-39 | PRD-A6, PRD-A1 |
| A11Y-40 | PRD-A11, PRD-A1 |
| A11Y-41 | PRD-A11, PRD-A1 |
| A11Y-42 | PRD-A11, PRD-A1 |
| A11Y-49 | PRD-A11, PRD-A1 |
| A11Y-50 | PRD-A5 |
| A11Y-45 | PRD-A1 |
| A11Y-11 | PRD-A8 |
| I18N-02 | PRD-I3, PRD-A1 |
| I18N-03 | PRD-I3, PRD-A3 |
| A11Y-51 | PRD-A3, PRD-B27 |
| A11Y-52 | PRD-A11, PRD-A1 |
| A11Y-53 | PRD-A4, PRD-B26 |
| THEME-23 | PRD-T7 |
| THEME-27 | PRD-T14 |
| THEME-24 | PRD-T8 |
| THEME-28 | PRD-T8 |
| THEME-29 | PRD-T8, PRD-B1 |
| THEME-26 | PRD-T14 |
| THEME-67 | PRD-A2, PRD-T7 |
| THEME-68 | PRD-A2, PRD-T17 |
| THEME-69 | PRD-A12 |
| THEME-70 | PRD-A12, PRD-A1 |
| THEME-71 | PRD-A12, PRD-A1 |
| THEME-30 | PRD-T14, PRD-I3 |
| THEME-58 | PRD-T2, PRD-I3 |
| THEME-31 | PRD-B16, PRD-T7, PRD-T14 |
| THEME-53 | PRD-T8 |
| THEME-54 | PRD-T8 |
| THEME-65 | PRD-T8 |
| THEME-66 | PRD-A12, PRD-B25, PRD-T4 |
| THEME-55 | PRD-B16 |
| THEME-56 | PRD-B16, PRD-T8 |
| THEME-57 | PRD-E1 |
| THEME-33 | PRD-T4, PRD-A12 |
| THEME-17 | PRD-T4, PRD-A12 |
| THEME-34 | PRD-T4 |
| THEME-47 | PRD-D9, PRD-T4, PRD-D2 |
| THEME-41 | PRD-T6, PRD-T13, PRD-A12 |
| THEME-19 | PRD-T5 |
| THEME-20 | PRD-T6 |
| THEME-62 | PRD-T6 |
| THEME-63 | PRD-T6 |
| THEME-64 | PRD-T6, PRD-T1, PRD-A12 |
| THEME-36 | PRD-T6 |
| THEME-25 | PRD-T13 |
| THEME-21 | PRD-T9 |
| THEME-37 | PRD-T9 |
| THEME-22 | PRD-T10, PRD-A6, PRD-T5 |
| THEME-42 | PRD-T10, PRD-A11 |
| THEME-43 | PRD-T10, PRD-A1 |
| THEME-44 | PRD-T10, PRD-A1 |
| THEME-45 | PRD-A8, PRD-T10 |
| THEME-46 | PRD-T1 |
| THEME-48 | PRD-K3 |
| THEME-49 | PRD-K3 |
| THEME-50 | PRD-T11, PRD-K3 |
| THEME-51 | PRD-T11 |
| THEME-52 | PRD-T11, PRD-T17 |
| THEME-38 | PRD-B16, PRD-T5, PRD-T6, PRD-T13 |
| THEME-61 | PRD-B16, PRD-T6 |
| A11Y-46 | PRD-A9, PRD-A10 |
| A11Y-37 | PRD-A3 |
| A11Y-38 | PRD-A3 |
| A11Y-54 | PRD-A3 |
| A11Y-55 | PRD-A10, PRD-A1 |
| A11Y-43 | PRD-A1 |
| A11Y-44 | PRD-A1 |
| A11Y-47 | PRD-I1 |
| FILT-45 | PRD-B25, PRD-A3 |
| A11Y-17 | PRD-A3 |
| A11Y-18 | PRD-A1 |
| A11Y-19 | PRD-A3 |
| PAGE-25 | PRD-B9 |
| PAGE-26 | PRD-B9 |
| PAGE-27 | PRD-B9 |
| ROWS-01 | PRD-P1, PRD-B1 |
| ROWS-02 | PRD-P6 |
| ROWS-03 | PRD-P6 |
| ROWS-04 | PRD-P6, PRD-K4 |
| ROWS-05 | PRD-P6, PRD-B1 |
| ROWS-06 | PRD-P6 |
| ROWS-07 | PRD-P6, PRD-B1 |
| ROWS-08 | PRD-P6, PRD-A4, PRD-B13, PRD-B27 |
| ROWS-09 | PRD-P6 |
| FTR-01 | PRD-B28, PRD-K3 |
| FTR-02 | PRD-B28 |
| FTR-03 | PRD-B28 |
| FTR-04 | PRD-B28 |
| FTR-05 | PRD-B28, PRD-T17 |
| FTR-06 | PRD-B28, PRD-B16 |
| FTR-07 | PRD-B28 |
| FTR-08 | PRD-B28, PRD-T7 |
| FTR-09 | PRD-B28, PRD-B11 |
| TIME-01 | PRD-P2 |
| TIME-02 | PRD-P2, PRD-P4 |

### PRD must -> statements (the musts the statements so far touch)

"In full" means the statements so far are every statement the requirement needs; "in part" names what later groups
state in their own statements.

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-B1 | RND-01, STATE-05, SORT-14, RND-15, RND-16, CHILD-06, THEME-29, ROWS-01, ROWS-05, ROWS-07 | in part: the filter group states in its own statement that given filters still leave the rows unfiltered; an empty or duplicate row or column id is refused by RND-05 (PRD-B16) |
| PRD-B2 | STATE-05, SORT-01, SORT-03, SORT-12, PAGE-01, PAGE-12, PAGE-13, PAGE-14, PAGE-21, PAGE-22, STATE-18, STATE-19, STATE-29, FILT-37, FILT-35, FILT-09, FILT-25, FILT-70, FILT-26, FILT-44, FILT-18, FILT-17, FILT-61, FILT-62, COL-01, COL-05, COL-06, COL-04, COL-09, COL-08, COL-14, COL-22, COL-35, COL-37, SEL-03, SEL-07, SEL-05, CHILD-03, CHILD-04, COL-50 | in part: the filter, column and selection groups add their one-callback and props-only statements and the rest of the internal-state list |
| PRD-B3 | RND-02, RND-08, RND-05, RND-07, RND-11, RND-12, SORT-10, SORT-15, STATE-17, STATE-23, FILT-29, FILT-30 | in full |
| PRD-B4 | SORT-10, SORT-01, SORT-02, SORT-03, SORT-04, SORT-12, SORT-15, SORT-26, SORT-27 | in full |
| PRD-B5 | SORT-09, SORT-13, SORT-29, SORT-05, SORT-06, SORT-07, SORT-08, A11Y-35, SORT-28 | in full |
| PRD-B6 | FILT-01, FILT-27, FILT-28, FILT-13, FILT-14, FILT-03, FILT-15, FILT-16, FILT-05, FILT-29, FILT-37, FILT-02, FILT-34, FILT-69, FILT-11, FILT-12, FILT-06, FILT-19, FILT-07, FILT-20, FILT-21, FILT-63, FILT-35, FILT-36, FILT-32, FILT-41, FILT-42, FILT-43, FILT-44, FILT-48, FILT-49, FILT-57, FILT-58, FILT-59, FILT-60, FILT-70 | in full |
| PRD-B7 | FILT-17, FILT-04, FILT-29, FILT-02, FILT-11, FILT-12, FILT-06, FILT-19, FILT-07, FILT-20, FILT-21, FILT-63, FILT-36, FILT-22, FILT-32, FILT-52, FILT-53, FILT-47, FILT-18, FILT-61, FILT-62, FILT-70 | in full for the columns so far |
| PRD-B10 | COL-01, COL-24, COL-02, COL-05, COL-06, COL-03, COL-04, SORT-07, SORT-26, FILT-23, FILT-51, COL-25, COL-29, COL-26, COL-27, COL-28, COL-40, SORT-27, COL-41, COL-42, COL-43, COL-44, COL-45, COL-46 | in full |
| PRD-B11 | COL-09, COL-08, COL-10, COL-11, COL-12, COL-30, COL-38, COL-25, COL-13, COL-14, COL-15, COL-16, COL-17, COL-18, COL-19, COL-39, COL-20, SEL-09, STK-07, CHILD-08, FTR-09, COL-41, COL-43, COL-45, COL-47, COL-49, COL-50, COL-51, COL-52, COL-53 | in full |
| PRD-B12 | COL-21, COL-48, COL-22, COL-31, COL-32, COL-33, COL-34, COL-35, COL-36, COL-25, COL-37, SEL-12, CHILD-12 | in full |
| PRD-A6 | COL-33, A11Y-39, THEME-22 | in full |
| PRD-A7 | COL-08, COL-22, COL-32 | in full: the two drags are the grip's (COL-14) and the separator's (COL-31); the chooser's buttons (COL-08, COL-32) are their single-pointer ways and, as buttons, their keyboard ways, and the separator's keys (COL-22) a second keyboard way for widths |
| PRD-I3 | COL-22, I18N-02, I18N-03, THEME-30, STK-06 | in full |
| PRD-B13 | SEL-01, SEL-06, SEL-02, SEL-03, SEL-07, SEL-08, SEL-04, SEL-05, SEL-09, SEL-10, SEL-12, SEL-13, SEL-14, ROWS-08 | in full |
| PRD-B14 | STK-01, STK-04, STK-09, STK-10, STK-03, STK-05, STK-06, STK-07, STK-08, STK-11, STK-13, STK-16, STK-17, STK-18, STK-19 | in part: the warning's absence from a production build is CON-14 of `spec/package.md` |
| PRD-D3 | STK-10 | in part: the warning for design D's layout duty; the accessibility statement itself is `docs/accessibility.md` |
| PRD-A11 | STK-04, A11Y-40, A11Y-41, A11Y-42, A11Y-49, A11Y-52, THEME-42 | in full: the clipping check of PRD section 4.3, all four of its parts, in the zoom, 320 and spacing views, each dialog open in turn too (A11Y-40, A11Y-41, A11Y-42, A11Y-49) |
| PRD-B28 | FTR-01, FTR-02, FTR-03, FTR-04, FTR-05, FTR-06, FTR-07, FTR-08, FTR-09, STK-19 | in full |
| PRD-B27 | CHILD-01, CHILD-02, CHILD-03, CHILD-04, CHILD-05, CHILD-17, CHILD-14, CHILD-15, CHILD-11, CHILD-06, CHILD-07, CHILD-13, CHILD-08, CHILD-12, CHILD-20, CHILD-16, CHILD-18, CHILD-19, CHILD-09, CHILD-10, ROWS-08, A11Y-51 | in full |
| PRD-B25 | FILT-40, FILT-41, FILT-42, FILT-48, FILT-43, FILT-44, FILT-49, FILT-57, FILT-58, FILT-45, FILT-46, FILT-32, FILT-55, FILT-54, FILT-71, THEME-66 | in full |
| PRD-B29 | FILT-52, FILT-18, FILT-64, FILT-12, FILT-47 | in full |
| PRD-B8 | RND-12, FILT-08, FILT-22, FILT-09, FILT-24, FILT-10, FILT-25, FILT-70, FILT-30, FILT-26, FILT-54, FILT-31, FILT-46, FILT-23, FILT-50, FILT-51, COL-38 | in full |
| PRD-B9 | PAGE-41, and PAGE-01 to PAGE-27 except PAGE-19 and PAGE-20 | in full |
| PRD-B26 | PAGE-37, PAGE-38, PAGE-39, PAGE-40, PAGE-16, PAGE-19, I18N-01, A11Y-53 | in full |
| PRD-B15 | STATE-01, STATE-02, STATE-03, SEL-13, CHILD-17, STATE-04, STATE-06, STATE-07, STATE-08, A11Y-15, RND-13, A11Y-05, STATE-20, STATE-21, A11Y-21, STATE-28, STATE-30 | in full |
| PRD-B16 | RND-05, RND-09, RND-10, RND-13, RND-14, RND-17, STATE-08, EXP-02, EXP-04, SORT-15, SORT-16, STATE-22, STATE-24, FILT-32, FILT-39, COL-25, SEL-10, CHILD-09, THEME-31, THEME-55, THEME-56, THEME-38, THEME-61, STK-11, FTR-06 | in full for the props so far; later groups state the faults of their own props in their own statements |
| PRD-B17 | EXP-02, EXP-01, EXP-07 | in full |
| PRD-B31 | EXP-04, EXP-06, EXP-05 | in full |
| PRD-B32 | COL-08, COL-10, COL-11, COL-12, COL-30, COL-40, COL-39, COL-47, COL-49, COL-50, COL-51, COL-52, COL-53 | in full: a move to the start or the end in one press (#798), the drop line while dragging (COL-39, #799) and scrolling during a drag (COL-47, #800), a grip and drag inside the chooser's list (COL-49 to COL-53, #895) |
| PRD-B34 | SEL-02, SEL-07, SEL-10, SEL-15, SEL-16, SEL-17 | in full |
| PRD-B18 | ID-01, ID-02, ID-03, CHILD-11 | in part: each later group that adds an id reference states its instances in its own statement |
| PRD-B19 | FOOT-01, FOOT-02, FOOT-03, FOOT-04, SORT-24, PAGE-31, PAGE-32, PAGE-33, FOOT-05, FILT-19, FILT-36, COL-28, COL-16, COL-31, COL-51 | in part: the filter dialog adds no listener on `document` or `window` (FILT-19 by the browser's light dismiss) and states the Escape rule (FILT-36); B19's oracle allows "at most one passive outside-press listener" for the open dialog, and the filter dialog adds none; the column chooser states its own |
| PRD-B22 | STATE-09, STATE-10, STATE-11, STATE-12, STATE-13, STATE-14, STATE-15, STATE-29, STATE-16, STATE-26, FOOT-05, A11Y-25, A11Y-20, A11Y-32 | in part: never under the sticky header holds by the layout, the status line sitting above the table (section 14's set-up); colours from tokens: THEME-01, which reaches every colour of the stylesheet; hydration of a server-rendered loading or busy table: CON-17 of `spec/package.md` |
| PRD-B23 | STATE-11, STATE-15, STATE-16, STATE-17, STATE-18, STATE-19, STATE-26, A11Y-25, A11Y-27, A11Y-28, A11Y-31 | in full |
| PRD-B24 | STATE-18, STATE-19, STATE-20, STATE-21, STATE-22, STATE-23, STATE-24, STATE-25, STATE-26, STATE-28, A11Y-21, A11Y-23, A11Y-25, A11Y-26, A11Y-29, A11Y-30, A11Y-32 | in full |
| PRD-A1 | A11Y-06, A11Y-07, A11Y-16, A11Y-18, THEME-03, THEME-06, SORT-09, SORT-13, SORT-29, SORT-18, SORT-19, SORT-20, SORT-21, SORT-22, PAGE-09, PAGE-11, PAGE-04, PAGE-24, PAGE-28, PAGE-29, PAGE-30, PAGE-34, PAGE-35, A11Y-25, THEME-15, FILT-13, FILT-15, FILT-02, FILT-34, FILT-69, FILT-11, FILT-12, FILT-07, FILT-20, FILT-21, FILT-63, FILT-08, FILT-48, COL-26, COL-27, COL-40, COL-08, COL-10, COL-13, COL-21, COL-48, COL-32, SEL-01, SEL-06, CHILD-01, A11Y-43, A11Y-44, A11Y-39, A11Y-40, A11Y-41, A11Y-42, A11Y-45, A11Y-49, I18N-02, THEME-43, THEME-44, STK-08, FILT-56, FILT-64, A11Y-52, COL-44, COL-45, COL-46, COL-49, THEME-70, THEME-71 | in part: "with none" (no tokens) is THEME-03, THEME-06, SORT-21, SORT-22, PAGE-34 and PAGE-35; "with the example tokens" is THEME-17 and THEME-33, the browser check a later theming branch's; target size is A11Y-39; the remaining criteria of PRD section 4.3 arrive with the controls they concern |
| PRD-A2 | A11Y-01, A11Y-13, A11Y-09, A11Y-12, A11Y-08, A11Y-02, SEL-01, CHILD-01, A11Y-04, A11Y-03, SORT-06, SORT-08, A11Y-35, STK-09, SORT-28, FILT-56, THEME-67, THEME-68 | in full |
| PRD-A3 | A11Y-12, A11Y-08, A11Y-10, FOOT-03, RND-14, SORT-11, PAGE-10, PAGE-05, PAGE-21, PAGE-06, PAGE-23, A11Y-17, A11Y-19, PAGE-33, STATE-25, A11Y-23, A11Y-24, A11Y-27, A11Y-28, A11Y-29, A11Y-30, A11Y-31, FILT-24, FILT-31, EXP-04, FILT-45, FILT-50, COL-29, COL-11, PAGE-40, CHILD-07, CHILD-13, CHILD-16, A11Y-37, A11Y-38, A11Y-48, I18N-03, A11Y-51, A11Y-54 | in full: focus and the window's scroll after every intent are A11Y-37 and A11Y-38 (the skip link's scroll A11Y-48), the Tab order of the later groups' controls A11Y-54; a pointer-only way has a keyboard one (a grip's move: the move buttons, COL-08; a width: the separator's keys, COL-22); focus that A11Y-51 and CHILD-13 move after the application changes the rows follows no intent, so no statement holds its scroll |
| PRD-A4 | A11Y-05, A11Y-53, I18N-04, A11Y-14, A11Y-15, A11Y-22, A11Y-20, A11Y-26, COL-12, COL-18, PAGE-39, CHILD-15, FILT-64, ROWS-08, COL-46, COL-53 | in full |
| PRD-A5 | A11Y-50 | in part: NVDA in Chrome and Edge runs the task script, and in Firefox until the last milestone before 1.0.0 only on a workflow dispatch with `firefox` (#789) (A11Y-50; the Playwright, axe and accessibility-tree half of the release gate is PRD-A1's statements); loading, selection, moving a column, a sort's rank and `aria-sort` through table navigation, and a filter's alert, status, description, row count and "Clear column filters" are not in the script yet (#749 to #752, #754), the closed-dialog row N15 is not run while Firefox says "expanded" (#753), and VoiceOver is not driven in CI (decision 011); the release statement of the reader runs and the versions per release are REL-09 of `spec/release.md`; no reader is run by hand before 1.0 |
| PRD-A8 | A11Y-11, THEME-45, COL-39, SORT-29, COL-52 | in part: the Windows contrast-theme run holds A11Y-11's rows that the site's pages serve today (focus on the sort, pager, filter, local-data, slow-load and wide-table pages, the one-column and the rank-2 sort marks, the progress indicator, "Still loading", "Cancel" and "Try again", the row boxes' states on the selection page and the column chooser, the column separators, every Tab stop of the full page with its dialogs opened, and the skip link's focus row); Chromium's emulation holds every row on the full page (its loading and stopped states by FULL-07, the skip link's focus row too) and A11Y-07's 30-column table; WebKit's limit is stated in PRD-D3 |
| PRD-A10 | A11Y-16, SORT-18, PAGE-28, A11Y-46, FILT-02, COL-26, A11Y-55 | in full; stated limit: the browser's own tooltip of the `title` of COL-43's buttons, which WCAG 1.4.13 excepts (A11Y-55) |
| PRD-I1 | RND-06, SORT-17, PAGE-19, I18N-01, STATE-26, FILT-33, FILT-55, FILT-47, COL-23, COL-30, COL-36, PAGE-37, PAGE-38, SEL-11, CHILD-10, A11Y-47, STATE-30, FILT-71, I18N-04 | in part: later groups state their own words in their own statements |
| PRD-A9 | A11Y-36, A11Y-46, A11Y-48 | in full |
| PRD-I2 | RND-06, SORT-17, I18N-01, FILT-47, COL-30, PAGE-37, PAGE-38 | in part: later groups state the numbers they show in their own statements |
| PRD-S1 | FOOT-04, THEME-07 | in part: the client-rendered zero-violation half is `spec/site.md`'s (POL-01, POL-02, POL-04); the server-rendered half is `spec/package.md`'s (CON-03 to CON-05, its zero-violation check CON-07); no `eval`, `new Function` or string timers in the build comes with the built-package scans (PRD-K2) |
| PRD-S2 | RND-03, RND-04, SORT-23, PAGE-20, STATE-27 | in part: later groups state their own props in their own statements |
| PRD-S3 | EXP-07 | in full: EXP-07 bans by name the request, cookie, storage, download and navigation paths it lists, in the library's scripts, markup and stylesheet; a name reached through a variable, built from strings or reached indirectly, and an API the list does not name, are left to review |
| PRD-S4 | RND-09, RND-17, SORT-16, PAGE-16, PAGE-41, FILT-39 | in full for the props so far |
| PRD-P2 | PAGE-03, TIME-01, TIME-02 | in full |
| PRD-P1 | ROWS-01 | in full |
| PRD-P6 | ROWS-02, ROWS-03, ROWS-04, ROWS-05, ROWS-06, ROWS-07, ROWS-08, ROWS-09 | in full |
| PRD-K4 | ID-03, ROWS-04 | in part: the release and site specs prove it on the packed package and in three engines |
| PRD-T4 | THEME-33, THEME-17, THEME-34, THEME-47, THEME-66 | in full |
| PRD-D9 | THEME-11, THEME-47 | in part: the overrides (THEME-11) and the place and form of the token table and the token-pair table; the consumer project's hook tests are CON-41, CON-45 and CON-46 of `spec/package.md`; the rest of the guide comes with the docs |
| PRD-A12 | THEME-33, THEME-17, THEME-41, THEME-64, THEME-66, THEME-69, THEME-70, THEME-71 | in part: the unit check over the example sets' pairs is THEME-17's (over THEME-33's list, the focus ring's pairs among them); in the browser, THEME-64 and THEME-41 read that each surface and its text compute to the token's value (light and dark views; THEME-41 the light view) and the text's contrast in the no-token view, THEME-69 reads the details button's border and mark against each surface its cell shows, in every view, and THEME-70 the focus ring's colour and its contrast against what lies beside it, in every view; no ring, box or mark of the component's stands on a sorted-column surface (THEME-33); the row box is the browser's, measured by hand (stated limit, THEME-33); THEME-71 reads that the ring is painted whole at the region's and a dialog's edges and beside sticky cells; what stays out: the row box, measured by hand, and a ring cut by a clipping edge the region is flush with (stated limits of THEME-33 and THEME-71) |
| PRD-T10 | THEME-22, THEME-42, THEME-43, THEME-44, THEME-45 | in part: the P2 and P3 budgets of the variants are the performance group's |
| PRD-T13 | THEME-25, THEME-38, THEME-41 | in full |
| PRD-T1 | THEME-01, THEME-02, THEME-46, THEME-64 | in part: the built-package half of each scan runs once the package is built (PRD-K2) |
| PRD-T2 | THEME-03, THEME-06, SORT-21, SORT-22, PAGE-34, PAGE-35, THEME-15, STK-16, STK-17 | in full |
| PRD-T3 | THEME-04, FOOT-04 | in part: the export path is PKG-01 and the consumer's layered import CON-10, both of `spec/package.md`; the documented import lines arrive with PRD-D1; the built-package half runs once the package is built (PRD-K2) |
| PRD-T15 | THEME-04, THEME-08, FOOT-04 | in part: the built-package half runs once the package is built (PRD-K2); the hook props' own classes are stated with PRD-T7, PRD-T8 and PRD-T14 |
| PRD-T11 | THEME-10, THEME-11, THEME-50, THEME-51, THEME-52, SORT-25, PAGE-36, THEME-16 | in part: the Tailwind 4 host is CON-12 and CON-13 of `spec/package.md`, and the Bootstrap 5.3 host in a SvelteKit app CON-40 and CON-41, which measure the table only; the sort marks, the dialogs (the chooser, the grips and the separators: THEME-16) and the progress indicator add their own statements as THEME-10 for them; the owner's checkpoint at the end of the walking-skeleton milestone is the plan's |
| PRD-T16 | THEME-12 | in full |
| PRD-T6 | THEME-62, THEME-63, THEME-64, THEME-61, THEME-20, THEME-41, THEME-36, THEME-38, STK-18 | in full |
| PRD-E1 | THEME-57 | in part: the stylesheet's static check; the JavaScript floor is eslint-plugin-compat's (docs/decisions/001-quality-tooling.md), and the browser runs are CI's jobs, neither stated here |
| PRD-T7 | THEME-23, THEME-31, FTR-08, THEME-67 | in full |
| PRD-T8 | THEME-24, THEME-28, THEME-29, THEME-53, THEME-54, THEME-65, THEME-56 | in full |
| PRD-T14 | THEME-27, THEME-26, THEME-30, THEME-31 | in full |
| PRD-K3 | THEME-09, THEME-48, THEME-49, THEME-50, RND-18, STATE-04, A11Y-03, PAGE-04, FTR-01 | in full together with `spec/release.md` and `spec/package.md`: the public classes on their elements (THEME-09, THEME-49; THEME-48 and THEME-50 pin internal classes), the one-object argument of the functions and snippets in the props, and the three documented ARIA state selectors on their elements (`aria-busy` STATE-04, `aria-sort` A11Y-03, `aria-current="page"` PAGE-04); a consumer that passes its own words is untouched by a default-word change, as every fixed word is a prop with an English default (RND-06 and the word statements of each group: SORT-17, FILT-47, COL-23, COL-30, COL-36 and the rest PRD-I1 lists); the release notes, the mark of a breaking change, the deprecation rule and a token's fallback value are REL-09 and REL-11 of `spec/release.md`, the exports paths PKG-01 of `spec/package.md` |
| PRD-G2 | THEME-07 | in full with GATE-03 to GATE-08 of `spec/gate.md`: THEME-07 is rule (b) for `style:`, the gate spec states the other forms and rules (a), (c) to (e) |
| PRD-G4 | THEME-13, THEME-14 | in part: a rule that only the consumer project's tests can prove gets its marker statement with the consumer project |

EXP-03 (the component starts no download, proved by a spy on `URL.createObjectURL` and a look for `a[download]`
during mount, a rerender through the states of EXP-02 and a pass of the focus) is retired (#611): EXP-07's static
ban of `createObjectURL`, the `download` attribute and every other download path reaches each path of the source,
where the spy reached only the paths its test ran. Its id is not reused.

### PRD musts no statement traces

The `trace` step reads them from the PRD and the statements' `Traces:` lines and lists them on every run, under
*PRD musts no statement traces* (`docs/engineering/gates.md`, G6); no list is kept here by hand.
