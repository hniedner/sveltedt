# What SvelteDT does

For an overview, read [the README's feature list](../README.md#features). This page is the full statement: what SvelteDT
does, part by part, with what proves it and its limits. An id such as FILT-07 names the tests that carry
it: search the repository for the id to find them. Since 1.0.0 only a major release may break. What it does not do yet
is in [What SvelteDT does not do yet](not-yet.md). SvelteDT holds:

- the read-only table: rows in the order given, text or snippet cells, a caption and a labelled region; every
  function and snippet it calls for a row or a cell takes one object (`value({ row })`, `getRowId({ row })`, a
  `cell` snippet's `{ row, column }`);
- the wide table: the region scrolls sideways when the table is wider than it, and only then is a Tab stop, so the arrow
  keys scroll it once it has focus; its focus indicator is the component's own ring (`--sdt-focus`), the caption is
  hidden visually and still names the table, hovering or focusing shows nothing new, and Tab follows the reading order
  (heading controls, actions, the region, then the cells row by row, after the skip link). Proved in Chromium, Firefox
  and WebKit on the test site's table page (`/table.html`). axe finds no serious or critical violation in the loading,
  failed, empty, ready, busy, focused-region and invalid-input states, there and on `/table-plain.html` (the package
  stylesheet, the site's layout rules and no token), whose focus ring also shows; axe's incomplete (undecidable) items
  are left to manual review. Mounting, new rows, state changes and unmounting leave the window where it was (observed
  for two frames). Limits: "loading" is read at whatever moment the real clock gives (A11Y-25 owns its sub-states); a
  focused region that stops overflowing loses its Tab stop and focus is not moved (tested in a simulated DOM, not in a
  real browser); without `ResizeObserver` (a jsdom test) the region is never a stop. A height cap the application sets
  on the region makes it a stop while its rows overflow it, and a region that is no scroll container (overflow
  visible, as without the package stylesheet) is none. A change of the region's overflow or maximum height that resizes
  neither the region nor the table is read at the next resize;
- the "Skip past table" link: the component's first Tab stop, hidden until it has focus and then shown over the
  table's first corner, at least 24 by 24 CSS px; a press moves focus to an element with no content at the component's
  end, named "End of table", that only script can focus, so the next Tab reaches the first control after the table (a
  `Pagination` placed there included), and leaves the URL and history alone. Its words come from `messages.skipTable`,
  and the end element's name from `messages.endOfTable`. Proved in Chromium, Firefox and WebKit on the test site's
  table and full pages; in forced colours (Chromium's emulation) its focus ring shows;
- the alert for invalid input (an empty caption, missing or duplicate column ids and labels, columns, or rows while
  ready, that are not a list, empty, duplicate or unreadable row ids), shown instead of a wrong table;
- row ids that are strings or finite numbers, as server JSON gives them;
- large pages: every row given is drawn, with no virtualisation, so find-in-page and a screen reader's table
  navigation reach every row (proved up to 1,000 rows). In the browser, more than 250 rows with ids not drawn yet (a
  mount or a new page) are added in parts: the first 100 at once, then 250 more after each frame, or after 100 ms in a
  hidden page, which gets no frames; rows already drawn keep their elements, and the row count, the header box and the
  detail rows speak for every given row throughout. A table rendered on the server holds every row in its HTML and
  keeps them on hydration. Proved in Chromium, Firefox and WebKit for 1,000 rows, the rest in the simulated DOM,
  compiled with Svelte's `experimental.async` option and without it. Limits: an application or test that reads every
  row right after a large page renders must wait for the parts; a server-rendered table inside a shadow root, or
  hydrated into an element not yet in the document, removes its rows after the first 100 on hydration and adds them
  again in parts;
- the loading, failed and busy states: the loading text in a status element, the failure in an alert, `aria-busy`
  on the table, the rows kept while busy, and the row count in a polite live region, its digits grouped the
  English way ("1,000") whatever the runtime's locale;
- the stopped state: `status="stopped"` shows "Loading stopped" in one cell where the rows would be, with the header
  kept and no empty message, as plain text and not as an alert;
- slow loads: after 1 second of loading or busy the table adds a progress indicator element, hidden from assistive
  technology and kept at least 500 ms, drawn as a bar along the foot of the status line that pulses (grows from its
  centre once a second) for 5 seconds and then rests full (it rests from the start under `prefers-reduced-motion`), and
  after 5 more seconds the status element also says "Still loading", added once for screen readers. From the first load
  or refetch until it unmounts the table keeps a status line above the region. Once that line has appeared, the
  indicator, "Still loading" and "Cancel" can appear and go, and a load that ends in a ready answer can take them away,
  without moving the table. A table that never loads has no status line; any other table moves down once, by at most the
  height of that line, when its first load or refetch starts (measured for a table mounted ready; for one mounted in
  another state the move is that line less what it replaces, not browser-proved). A load that ends in failure adds a
  line: the failed notice, an element with `role="alert"`, sits between the status line and the region. Limits: the
  words and "Cancel" sit on one line while they fit, and "Cancel" wraps in a line too narrow for both; an application
  style that makes "Cancel" taller than the line moves the table; a second press at the same spot, made right after the
  press that starts the first load or refetch, lands on what is now one line above the control it aimed at, because that
  control moved down. Proved in Chromium, Firefox and WebKit on the test site's slow-load page, except the last limit
  and the move of a table mounted in another state;
- the two buttons of a slow load: with `oncancel` a "Cancel" button after the status element while "Still loading"
  shows, and with `onretry` a "Try again" button after the stopped or failed table, never beside the invalid-input
  alert; a press calls its callback once with no argument, ignores what it returns, and changes nothing on screen
  by itself (a double press calls it twice); the status element also says "Loading stopped" once when `status` becomes
  `stopped`. When new props remove a focused "Cancel" or "Try again", focus moves to the table without scrolling
  (proved in Chromium, Firefox and WebKit on the test site's slow-load page), and the table can take focus only until
  focus leaves it. If the window loses focus right after the move, for example when the user switches window, the table
  gives up that focus while it is still the active element and focus lands on the page body. With invalid input there is
  no table, so a focused button that goes then leaves focus on the page body. The move holds in an application
  compiled with Svelte's `experimental.async` option too (proved in the simulated DOM). "Cancel" takes no focus when
  it appears and "Try again" none when it appears or returns; Tab reaches "Try again" after the actions, and "Cancel"
  after the actions and before the controls in the cells; axe finds no serious or critical violation in the
  long-loading, busy, stopped and failed states, on `/slow.html` and with no token defined on `/slow-plain.html`
  (proved in Chromium, Firefox and WebKit);
- the four words of a slow load ("Still loading", "Cancel", "Loading stopped", "Try again") as the `messages` keys
  `stillLoading`, `cancel`, `stopped` and `retry`, shown as plain text;
- every fixed word as a `messages` prop with an English default;
- sort by column header: a click emits the next whole order through `onsort`, Shift+click adds a column (not with
  `multiSort={false}`, where no text names Shift either), the
  table shows the order it is given (`aria-sort` on the lead column, a hidden direction mark and rank, a button named
  by its label and described, and a hidden sentence in the caption that says the headers are buttons), and invalid
  sort input gets the alert; the test site's list page sorts its Order column; a press past the lead column's last
  direction leaves the table unsorted: no header carries `aria-sort` and the rows stand in the order the source gives
  them, for a server its own order, such as a ranked search's best match first;
- sort by keyboard: Enter and Space press the focused sort button, Shift+Enter and Shift+Space add a column, and
  focus stays on the button while the new order loads, proved in Chromium, Firefox and WebKit on the test site's
  sort page (`/sort.html`) with an axe check of the sort controls; the focused sort button shows the component's focus
  ring, and with no token defined (`/sort-plain.html`, the package stylesheet alone) axe still finds no serious or
  critical violation and the ring still shows;
- the pager core, a separate `Pagination` component: a labelled `nav` with step buttons and at most seven page places
  (gaps hidden from assistive technology), `aria-current` on the current page, steps that cannot move marked
  `aria-disabled`, a press emitting the page's offset through `onpage`, an optional page-size select emitting through
  `onsize` (also a component of its own, `PageSize`, for the start of the line above the table, with the same words
  and `onsize` and its own default alert text, "Rows per page cannot be shown."), and for invalid input one fixed
  alert ("Page navigation cannot be shown.", the `messages` key `invalidInput`) with the cause written once to the
  console as a code, its English text in development builds only. The test site's list page pages its rows with it.
  Proved in Chromium, Firefox and WebKit on the test site's pager page (`/pager.html`): the places of 2^53 - 1 pages
  show; focus stays on the step button, the page number or the page-size select once the new offset or size arrives;
  the select's name is visible text; mounting, paging and unmounting leave the window where it was; hovering or
  focusing a control makes nothing appear; every control shows a visible focus indicator when focused by keyboard; axe
  finds no serious or critical violation with 20 pages, with none, and on the alert; with no token defined
  (`/pager-plain.html`, the package stylesheet alone) axe still finds none and the indicator still shows;
- the pager's information line ("Showing 1 to 10 of 57 rows", with "(filtered from 1,000 total rows)" when an
  unfiltered total is given and differs), plain text between the page-size select and the step buttons and not
  announced, and every fixed word of the pager as a `messages` prop with an English default;
- the global search field, shown while `onsearch` is given and the alert is not showing, after the `actions` snippet
  and before the filter badges and the `panels` snippet. It emits through `onsearch` after the `searchDelay` pause, at
  once on Enter, or on Enter only with `searchOnEnter`, and then says "Press Enter to apply."; the text emitted has no
  leading or trailing white space, while the field keeps what was typed. A text that, trimmed, holds a control
  character or is longer than `maxLength` (255 by default, counted in code points, not bytes) is not emitted: the
  field is marked invalid, with a message of its own for each condition. It shows the applied `search`, and keeps
  newer typing when `search` changes, and a text typed into a server-rendered page before it hydrates, which it then
  searches for. A press on another control before that does nothing, or is taken back. An application that wants
  another field leaves out `onsearch` and renders its own, and then has neither the pause, the trimming, the refusal
  nor the newer-typing rule. Enter in the field never submits a `<form>` the table sits in, and Enter that ends an
  input method's composition does not apply the search. Limit: an application that applies `search` only after the
  answer arrives should still pass the new text at once, as the connection helper does;
- the search options, such as matching the words or the meaning: with `searchOptions`, one labelled select per
  option after the search field, its hint and its alerts, one entry per choice, showing `searchSettings` (the first
  choice for an option given none or a value that is no choice of it; an entry naming no option is ignored). A choice
  calls `onsearchsettings` with the whole next record, and the select shows the applied setting again until it
  changes; text typed and not yet applied stays as it is, and the live count speaks after a change of a setting as
  after a search. Give an option only where the server supports it: the table shows no control for an option it is
  not given. Options or settings that break their type, or options without `onsearchsettings`, show the alert. The
  connection helper takes the options as `createConnection({ searchOptions })`, holds the settings in its query,
  restores them on "Reset table" and "Cancel", and hands the request's `query` to `send`, which adds the setting to
  its request;
- the filter controls, driven by the application's `filters`: a button "Filter <label>" in the header cell of each
  filtered column, which opens the column's filter dialog, a popover named "<label> filter". A text filter's field in
  it emits through `onfilters` by the search field's rules (the pause, at once on Enter, on Enter only with
  `searchOnEnter`, outer white space trimmed and the typed text kept; the field shows the applied text when its dialog
  opens and takes a newer one while nothing new is typed in it; under `searchOnEnter` it is described by "Press Enter
  to apply."; text that, trimmed, holds a control character or is longer than `maxLength` is marked invalid with one
  alert per reason and not emitted; proved in Chromium, Firefox and WebKit on the test site's filter dialog page). A
  categorical filter's dialog offers its options as checkboxes in the given order (with `emptyOption: true` one more,
  "(empty)", last, whose value is `''`), each ticked while `filters` selects it, or while a press `filters` has not
  yet answered selects it; a press emits the next selection's values in the options' order through `onfilters` and
  ticks or unticks its box at once. A selected value that no option has is a choice of its own, after the options,
  with the value as its label; unticked, it stays until the dialog closes, and a column without options has its filter
  while such a value is selected (proved by component tests and in the three engines on that page). With more than 10
  options, "(empty)" included, a find field "Find <label> options" above them narrows the ones shown to those whose
  label contains its text, ignoring case; it emits nothing, says "No options match." when none does (in a status
  region, for screen readers), and is empty again when the dialog reopens. A press made before `filters` answers the
  last one builds on it, so quick presses add up; the boxes show `filters` again once it changes to anything but an
  earlier press's selection, or when the dialog closes. An application that refuses a press, by giving the old
  selection back or by leaving `filters` as it is, leaves the press shown until the dialog closes. When an answer
  equals a selection pressed earlier than the last one (an application that answers only some presses, after three
  presses of one box), the boxes may keep showing the quick presses until the dialog closes, even after `filters`
  changes from outside to that earlier selection. Text typed and not yet sent (still within the pause, or not yet
  confirmed with Enter under `searchOnEnter`) is dropped when the dialog closes. The filter button's `popovertarget`
  names its dialog, which gives the button its expanded state (the button has no `aria-expanded`), and opening a
  dialog closes any other one and moves focus to its first field. Enter on a field of a dialog, other than one that
  ends an input method's composition, never submits a `<form>` the table sits in. Escape in the open dialog, or on its
  button, closes it, returns focus to the button and goes no further: an application's own Escape listener on the page
  never sees it (a listener in the capture phase hears it first). Tab out of the dialog, or a press outside it, closes
  it (the press still acts on what it hits); a press on its button closes it and keeps focus there; Shift+Tab back to
  its button keeps it open. Focus that goes to no element keeps the dialog open: a switch to another window, and a Tab
  that leaves the page (from the last control, or in Safari, whose Tab skips buttons by default). The dialog is a
  popover, so the region never clips it (all proved in Chromium, Firefox and WebKit on the filter dialog page). An
  Escape that cancels an input method's composition is left alone: the dialog stays open and the key reaches the page
  (proved by component tests). A clearable badge for each applied filter, whose press moves focus to the column's
  filter button (proved on that page too), or, for a hidden column, which has no filter button, to the table's region
  without scrolling the window (proved in Chromium, Firefox and WebKit), "Clear column filters", "Reset table" (while
  `onreset` is given and a column is sortable or has a filter; in a table with only a search, while an alert stands in
  place of its field) and the application's own `criteria` snippet, every header cell named by its column label alone
  (proved in Chromium, Firefox and WebKit on the test site's filter page), and an invalid filter, `search`,
  `searchDelay` or `maxLength` prop gets the alert. Every filter change, a badge press and "Clear column filters"
  included, calls `onfilters` once with the whole next `filters` record: the other entries as given, and no key for a
  column whose next state applies nothing (proved by component tests and in the three engines);
- state of its own, held only while it is mounted: besides its props, the table keeps only search and filter text
  not yet sent and its pause, an open filter dialog or column chooser, a categorical selection not yet answered, and
  the rows drawn so far while a long page is added in parts; all of it is dropped when the table unmounts, so the next
  mount starts from its props alone;
- the columns, driven by the application's `columnState` (`hidden`, `order`, `widths`), which it keeps and stores:
  with `oncolumnstate`, the button "Columns" opens the column chooser, a dialog with a checkbox per column (the last
  shown column cannot be hidden) and, on each entry's line, icon buttons named "Move earlier", "Move later" and "More
  actions", the last opening a line with "Move to start" and "Move to end" and, while the columns are resizable,
  "Narrower" and "Wider". With more than 10 columns, hidden ones included, a find field "Find columns" above the
  entries narrows the ones shown to those whose label contains its text, ignoring case; it emits nothing, says "No
  columns match." when none does (in a status region), and is empty again when the chooser reopens; a box or move
  pressed while it narrows acts on all columns, and a move is announced with the column's place among all of them.
  Each header cell of a column that is not sticky holds a grip that takes mouse, pen and touch drags to reorder (a swipe up
  or down the page that starts on it scrolls), and
  so does each chooser entry of a column that is not sticky, a hidden column's included, dropped on another such
  entry; a touch drag does not scroll the chooser, so in a list longer than the chooser a touch user reaches a far
  place with the move buttons. With `widths` the columns are resizable: each header cell ends with a separator, a Tab
  stop that Left and Right move in steps of 10 px, Home and End to the narrowest (50 px) and the widest (1000 px), and
  that takes a drag; the chooser's "Narrower" and "Wider" resize with one pointer and no drag. Every drag has a way
  with one press and a way by keyboard. Each change calls `oncolumnstate` once with the whole next column state and
  shows on screen only once `columnState` does; a move is announced, and so is the new width after a press on
  "Narrower" or "Wider". A hidden column keeps its place in the sort, which the table then states in words before the
  table, and its filter, whose badge is marked as a hidden column's. An invalid column state gets the alert. Proved by
  component tests, and in Chromium, Firefox and WebKit on the test site's columns page. The widths are set in the
  browser, as a strict content-security policy refuses them in the markup, so a server-rendered table that gives
  `widths` shows equal columns until it hydrates;
- row selection, driven by the application's `selection` (`isSelected({ row })` and `name({ row })`): a first column
  of boxes, its header cell a column header with no visible text. Each row's box is named by `name` and shows
  `isSelected`; the header box, "Select all rows on this page" (the `selectPage` message), is checked while every
  selectable row on the page is selected, mixed while some are, and `aria-disabled` with none, also while loading,
  stopped or failed. A press on the box of a row that `isSelectable` allows calls `onselectrow({ rowId, selected,
range })` once, with the opposite of what `isSelected` says, `rowId` as `getRowId` gave it, and `range: true` only
  while Shift is held; a press on the header box calls `onselectpage(false)` while every selectable row on the page is
  selected and `onselectpage(true)` otherwise, and nothing with no selectable rows; a press on the row outside its box
  calls nothing. Each box sits in a label (`sdt-box`) across its cell's width and at least 24 px tall, so a press
  anywhere on that band is the box's (WCAG 2.5.8); on a line of 24 px or more the box keeps its place and no row
  grows, on a shorter line the box sits (24 - line) / 2 px higher. In Firefox, Shift-click the box itself: Firefox
  does not forward a Shift-click on the area around it, so there it gives no range. The application keeps the selected
  set, across pages, and the range's anchor. An optional `isSelectable({ row })` refuses rows: a refused row's box
  stays a Tab stop, `aria-disabled` and at half opacity (full while it has keyboard focus), shows what `isSelected`
  says, and a press on it calls nothing; `name` can say why. The header box then counts only the selectable rows, and
  is `aria-disabled` and dimmed when there are none; the application adds no refused row to its set. The empty and
  stopped cells span the box column. A `selection` that is not an object with both functions, an `isSelectable` that
  is not a function, or a missing callback gets the alert, which keeps "Reset table"; a function that throws for a row costs only that row's box (disabled) or its name (the row's id). Proved by component tests,
  and in Chromium, Firefox and WebKit on the test site's selection page: a box shows only what `isSelected` says, also
  after a press the application refuses, Shift+Space, the box column staying first when columns move, and the box
  column 40 px wide, counted in the table's width, while columns are resizable; while they are not, the box and
  details columns as wide as their content;
- child rows, driven by the application's `expanded` (the ids of the open rows; 1 and "1" are one id): with the
  `detail` snippet, a column after the box column whose header cell is a column header that says "Details" (the
  `detailsColumn` message) to assistive technology and shows no text, and in each row a disclosure button named by
  `detailName({ row })`, with `aria-expanded` true while the row's id is in `expanded`. A press calls `onexpand(next)`
  once with the whole next list: the entries as given, with the row's id, as `getRowId` gave it, added at the end, or
  every entry that is the row's id left out; the table changes nothing until `expanded` does. Each open row is
  followed by a detail row whose one cell spans every shown column and holds `detail({ row })`, named by the open
  row's button in `aria-controls`; a detail row keeps its elements when the rows come again in another order, takes no
  `rowClass` or `cellClass`, and is not counted by the live count. The empty and stopped cells span the details
  column. A `detail` that is not a snippet, a `detail` without a `detailName` or an `onexpand`, an `expanded` that is
  not a list of row ids, or a `detailName` that is no function gets the alert, which keeps "Reset table".
  Proved by component tests, and in Chromium, Firefox and WebKit on the test site's selection page: focus staying on a
  pressed button, the details column 40 px wide, counted in the table's width, while columns are resizable, the
  details column staying directly after the box column when columns move, the Tab order through a row and its open
  detail row, the button's icon pointing right, and down while its row is open, and an open detail row divided as any
  body row: the row divider below its row and below it, or the rule below the last row where it is last, and focus
  moving to a row's button when `expanded` closes its detail row while focus is inside it, also where its row moves to
  another place in the same change. When `rows` changes while focus is on an element inside a row that stays, or
  inside its open detail row, focus stays on that element wherever the row moves. Limits: the icon is not mirrored
  under `dir="rtl"`, as DataTables' is not; focus on an element the application's snippet draws anew in a row that stays
  can fall to the page body. Since 1.5.0 focus stays in the table in more cases (proved in Chromium, Firefox and
  WebKit). Where a change of the rows, the selection or the open details takes a control in a row away while it has focus, its row
  takes focus, and where the row goes too, the row now in its place, else the last row, else the table: as when a press on its box takes it out of a list of selected rows, your own "Delete" removes it, or a new answer
  comes without it. The row and no control in it, so typing or a held Enter does nothing to the next record; it shows
  the focus ring after a key, a screen reader can read it, and the next Tab goes to its first control. A filter's badge,
  or "Clear column filters", that goes without a press on it, as when Back returns to an address without the filter,
  hands focus to the table, and so does a control in a header cell whose column goes, or which moves because your
  application, not a press, gives the columns another order; an open filter dialog in such a cell closes. None of this
  scrolls the page or the region, except to a control in a row that moves or whose columns do, and except that a region
  that scrolls the rows (`stickyHeader="region"`) keeps what holds focus in view as the rows of another query come.
  Since 1.5.0 this holds in a table your script mounts into another document, such as an iframe's, too, and focus that
  the user took to the page around the frame stays there. Nothing in the table takes focus from where the user goes as
  an edit in a row ends (proved in Chromium, Firefox and WebKit for edits that end by Enter, by Escape, on `change`,
  `blur` or `focusout`, or at a press outside them, left by Tab, by a press on a field, a button or text, while the
  row stays, goes or moves). Limits: a control that goes while its row stays as it is, as an inline "Save" or one
  hidden by the `hidden` attribute, leaves focus on the page body, so give the row's next control focus yourself; a
  button of yours that you disable while its request runs loses focus at once, in every browser, and nothing takes it
  as its row goes: give it `aria-disabled` instead, and the row in its place does; as a row moves while someone types
  in it, fields and text areas keep their caret, but that of an element with `contenteditable` jumps to the start of
  its text, in every browser, so sort such a list when the edit has ended; Chromium sends `change` for an edited field
  in a row that moves, so an edit that ends on `change` ends there; focus on a filter's badge falls to the page body
  where a new column order moves the badge; and where more than 250 other rows come at once, which are drawn in parts,
  the row that takes focus is one of the first part. The focus moves hold in an application compiled with Svelte's
  `experimental.async` option too (proved in the simulated DOM), but for the select-page box, a control in the
  footer, and a field that goes in the same change as its row moves, leaves or is replaced, as at the end of an edit:
  there focus falls to the page body;
- the `panels` snippet, for the application's own panels (an advanced search, batch actions) that a button in its
  `actions` snippet opens: rendered after the toolbar's controls and before the status line, in every state, the
  invalid-input alert's included, with its elements kept when the state changes (proved by component tests). A block
  in it is as wide as the region (proved in Chromium, Firefox and WebKit on the test site's table page). The table
  keeps no open state and adds no toggle: the application decides when a panel shows, and gives its button
  `aria-expanded` and `aria-controls` (the WAI-ARIA disclosure pattern). Limits: inline content sits on the toolbar's
  line, so wrap a panel in a block element; opening or closing a panel moves the status line and the table, as any
  content above them does; with a panel open, Tab reaches "Cancel" only after the panel's controls; the table moves no
  focus when a panel opens or closes (see [A button that opens a panel](guides/panels.md));
- the connection helper, exported as `@coding_doc/sveltedt/connection`: `createConnection` sends the first request
  through the application's `send({ request, signal })`, maps the answer to rows and totals, and changes page through
  `pager.onpage` with the rows kept while busy. An answer it cannot map (its message names the check that failed), an
  answer with a truthy `error` (the server's text counts), and a `send` that rejects, throws or returns no promise
  each show the failed state and reach `onerror` once, and no server text is shown. An answer's failure carries
  `code`, a string or `null` (the answer's `errorCode` when it is a string); a rejection is your `send`'s own error,
  passed as it is; if your transport's errors carry a string `code` (axios does), tell them apart in `send`. To show
  your own text for a code, pass it as `messages.failed` of `DataTable`. The answer or rejection of a superseded
  request, or of one running at unmount, is dropped, and its signal is aborted. Its sort intent (`table.onsort`) and
  page-size intent (`pager.onsize`) each set the query at once and send one request; so do its filter intent
  (`table.onfilters`, which takes the whole next record) and its search intent (`table.onsearch`), and each of these
  filter and search intents returns to the first page (the page-size intent keeps the page of the first row shown): a
  text filter and the search go out as given, a categorical filter as an anchored alternation of its escaped values
  with `regex=true` (a server that ignores `regex` and matches by substring finds no row), `query.filters` and
  `query.search` give the starting filters and search and are read back as `table.filters` and `table.search`, and
  `table.onsearch` is the `onsearch` of `DataTable`; `table.onreset`, the `onreset` of `DataTable`, sends one request
  with the starting sort, no filter, an empty search and the first page, keeping the page size; `reload()` sends the
  current query again, the page included; `table.oncancel` and `table.onretry` are the `oncancel` and `onretry` of
  `DataTable`: a cancel aborts the running request and drops its answer or rejection, then, with rows on screen,
  returns the query (sort, filters, search, page and page size) to the one those rows were asked with and sends
  nothing, and with none, shows the stopped state and keeps the query; `table.onretry` sends the current query again,
  as `reload()` does; each column map entry can say `searchable` and `orderable`; the request goes out in the
  bracketed form by default, dotted with `form: "dotted"`, or as the plain object with `form: "json"`; and a sort or
  filter on a column id no map entry serves sends nothing and is reported once through `onerror`. An answer without
  rows whose filtered total is above 0 and at or below the offset asked for (a page pressed while a search loads, rows
  removed meanwhile, an old address) is not shown: one more request asks for the last page. With `answer`, the answer
  body a server loaded for the starting query, it shows that page from the start, in the server's HTML too, sends
  nothing on mount, unless that page lies past the last one (in development also the question for the row after a short
  page), and counts on from
  `draw=2`; an `answer` it cannot read starts the failed state and reaches `onerror` once, in the browser. `createConnectionRequest` builds the request it
  sends for a query, as `draw=1`, for that server load, and throws when the query names a column id no map entry
  serves. Its tests use answers written by hand and the recorded answers of datatables-backend (CONN-38); the consumer
  project's first-page page loads its first page on the server. The test site's connection page (`/connection.html`)
  loads its orders through it from the site's own route `/api/orders`, pages them with `Pagination`, sorts them by the
  Order column and changes the page size, proved in Chromium, Firefox and WebKit ([Connect a
  server](guides/connect-a-server.md)). The test site's ranked page (`/ranked.html`) answers its search from
  datatables-backend 1.6.0's recorded answers to a ranked list of row keys: best match first while unsorted, by name
  after a press on Name, best first again after the next press or a new search text, by pointer and by keyboard; its
  "Match" select switches between search by meaning and by words, kept through "Cancel" and returned by "Reset table",
  and is absent where the server has no search by meaning; proved in Chromium, Firefox and WebKit ([Ranked search
  results](guides/connect-a-server.md#ranked-search-results));
- the local data source, for rows the application holds: `createLocalSource`, exported as
  `@coding_doc/sveltedt/local`, gives `DataTable` and `Pagination` the connection helper's props and answers each
  sort, filter, search and page change at once, in the browser and for the server-rendered first page; its query
  function, `createLocalQuery` from `@coding_doc/sveltedt/query`, answers the same query in plain Node. Text sorts by
  a collator for the given locale, and the search is DataTables' smart search. The test site's local page
  (`/local.html`) sorts, searches and filters its items with it, proved in Chromium, Firefox and WebKit. Its
  options, failures and server use are in [Rows the application holds](guides/local-rows.md);
- column footers: a column's `footer`, text (shown as text, never as HTML) or a snippet given `{ column }`; while a
  shown column has a non-empty one, the table ends with one footer row, a `tfoot` of `td` cells, each under its
  column, hidden, moved and resized with it, bold with the body cells' padding, and present in every status. The
  table computes nothing for it: totals are the application's. A grip drag may be released over a footer cell. A
  footer of the wrong kind gets the alert. Proved in Chromium, Firefox and WebKit for the cells' place, look and role,
  the rest in the simulated DOM and the server render. Limit: a snippet footer that renders nothing still makes the
  row show;
- column classes and alignment: a column's `class` on its header cell, body cells and footer cell, `headerClass` on
  its header cell only, after `class`, and `align` (`"start"`, the default, `"center"` or `"end"`, following the text
  direction) for its header, body and footer cells, while its filter dialog keeps its own alignment (the alignment
  proved in Chromium, Firefox and WebKit); a value of the wrong kind gets the alert ([styling guide](styling.md));
- row and cell classes from the data: `rowClass({ row })` adds classes to a body row's `tr` and `cellClass({ row,
column })` to a body cell's `td`, after the column's `class`, called again when a row is a new object or reactive
  state they read changes; a hook that is not a function gets the alert ([styling guide](styling.md));
- a record that cannot be read costs only itself: a cell whose `value` throws reads "Not readable", and a row that a search,
  filter or sort over rows in the browser could not read stays in the result, first, with a line under it that says so;
- a finished look with the stylesheet alone, after DataTables' default one (proved in Chromium, Firefox and WebKit
  on the host pages with no token defined): the table fills its region, with padded cells, light dividers between
  rows and a stronger rule below the header and below the last row; the header's parts stand apart, with DataTables'
  stacked triangles as the sort mark; the root lays out its controls on a line above the table, at its end, and
  `PageSize`, the rows-per-page select on its own, at its start; the pager's line holds the information at its start
  and the page buttons at its end, of which only the current page and, where the device can hover, the one under the
  pointer have a border; buttons, fields and the dialogs have padding, borders and a shadow from the system colours
  ([styling guide](styling.md));
- striped and hover rows, both on by default: `striped` shows a stripe on every other data row from the first, counted
  on each page, and `hover` a surface on the data row under the pointer where the device can hover; each surface and
  the rows' text read a token, with system-colour fallbacks whose body text keeps a contrast of 4.5 (proved in
  Chromium, Firefox and WebKit); `false` turns one off, and a value that is not a boolean gets the alert
  ([styling guide](styling.md)); an open detail row is not counted, so the rows after it keep their stripes. Limit: a
  row class's background replaces both on its row;
- a row pointed at, shared with a second view of the same records (a map, a chart, a graph): `onpointrow(rowId)` is
  called once for each change of the row under a mouse or a pen or the row that holds visible keyboard focus,
  whichever moved last, and with `null` for none, also when rows move under a pointer that rests and moved last or the
  row is no longer drawn (where it held focus, the row that takes focus is reported); `pointedRow` draws the row with
  that id with the hover surface, whatever `hover` says and the device can do, and scrolls to nothing (proved in
  Chromium, Firefox and WebKit). [Link the table with a second view](guides/linked-views.md) shares the selection and
  what is shown as well. Limits: a touch is no pointer (only the focus a tap gives a text field in a cell counts);
  content of a cell that stops the propagation of pointer or focus events hides them; when a focused control is
  removed from a row that stays, Firefox and WebKit report it only at the next pointer or focus event;
- cell borders, off by default: `cellBorders` draws a border between the columns in the divider's token, so that with
  the row dividers and the header's rule each side two cells share has one (proved in Chromium, Firefox and WebKit);
  a value that is not a boolean gets the alert;
- a sticky header: with `stickyHeader` the header row sticks `stickyTop` CSS px below the viewport's top (the height
  of the application's fixed bar) while the page scrolls the rows under it, opaque over them; it sticks only while
  `stickyTop` plus its height is at most 30 % of the viewport's height, so on a small or zoomed screen it scrolls with
  the table; the region then scrolls nothing itself, so a wide table scrolls the page sideways, toolbar and status
  line included (proved in Chromium, Firefox and WebKit). With `dir="rtl"` on an element around the table instead of
  the `html` element, the last columns of a table wider than the page cannot be scrolled to: set `dir="rtl"` on
  `html`, or use `stickyHeader="region"`, whose region scrolls to each column there too. The application keeps every
  ancestor's `overflow` at `visible` or `clip` and gives a wide table a container that can grow, as it overflows and
  paints over what lies beside it; the table becomes a stacking context. A `stickyTop` that is not a finite number of
  0 or more, or a `stickyHeader` that is neither a boolean nor `"region"`, gets the
  alert;
- a table that scrolls in a pane (since 1.5.0): with `stickyHeader="region"` the rows scroll in both directions inside
  the table's region, under the header row, which sticks to the region's top while it takes at most half of its height;
  the search field and the buttons above stay in place. Your stylesheet gives the table's root its height, a largest
  one or a fixed one ([a table in a pane](styling.md#a-table-in-a-pane)). Once the rows of a new page, page size, sort,
  filter or search are drawn, the region goes back to its top, unless focus is in a row; a page turn is seen only where
  the table is given `pageInfo`. `stickyTop` is ignored there (proved in Chromium, Firefox and WebKit);
- sticky columns: a column with `sticky: true` stays at the inline start while the page (with `stickyHeader`) or the
  region (without it) scrolls sideways, at the sum of the drawn widths of the sticky columns before it, which the
  table follows after a resize, a hidden column, a new order or a wider content, also right-to-left; the box and
  details columns stick before them. Since 1.4.1 they stick only while together they take at most 70 % of the region's
  width, or of the viewport's with `stickyHeader`, so on a small or zoomed screen, or with one long value in a cell,
  they scroll with the other columns; it is no limit of their width, and a table that fits scrolls nothing. Their
  header, body and footer cells paint over what scrolls under them, body cells keeping their row's stripe and hover
  (proved in Chromium, Firefox and WebKit). Sticky columns come first, in their given order, whatever
  `columnState.order` says, with no grip and no move buttons, and no move or drop places a column before them; with
  one, the table becomes a stacking context;
- a warning for a header that cannot stick: with `stickyHeader`, a development build warns in the console naming the
  nearest ancestor whose `overflow` keeps the header from sticking (proved in Chromium, Firefox and WebKit);
- focus clear of the sticky parts: a control inside the component that receives keyboard focus under the application's
  bar, the stuck header or a sticky column is scrolled just far enough to uncover it, also in a smooth-scrolling page
  (proved in Chromium, Firefox and WebKit). Limits: with `stickyHeader={true}` inside an element under
  `transform: scale` a control can stay hidden, outside the window or under the header; `zoom` or the region has none of
  that. With `stickyHeader="region"` inside an element your CSS enlarges by `zoom`, Safari's engine scrolls once more by
  itself, and Shift+Tab can leave a part of the control under the header.

What it does not do yet: [What SvelteDT does not do yet](not-yet.md).

The package supports Svelte 5.59.2 or a later Svelte 5 (its peer range in `package.json`). What each import adds to a
page's download is in the README's [Size](../README.md#size).

Trusted Types: in a browser that supports them, Svelte's client runtime creates a policy named `svelte-trusted-html`
when it loads, and passes the HTML of compiled templates through it. A page whose content-security policy has a
`trusted-types` directive must allow that name, or creating the policy throws as the runtime loads (read in Svelte's
source and the API's definition); with `trusted-types 'none'` the runtime stops and the table draws nothing (measured).
SvelteKit's build stops when `csp.directives` has `require-trusted-types-for: ['script']` and a `trusted-types` that
leaves the name out, unless every page has `csr: false`; a `trusted-types` directive without `require-trusted-types-for`
is not checked there. SvelteDT's own code has no `{@html}` and sets no `innerHTML`; its compiled templates do, through
that policy. Under `require-trusted-types-for 'script'; trusted-types svelte-trusted-html` the test site raises no
violation (measured with Svelte 5.60.0 in Chromium, Firefox, WebKit and Google Chrome): the tests load a gallery
example, sort the list page and open a filter dialog; every other page of the site was measured once, after it loaded
(PRD-S6). The three consumer apps raise no violation on every page the tests open (CON-57) either, after a first load
and a client-side navigation to another page and back, with those directives added to the header the app sends: in
Chromium, Firefox and WebKit on every CI run, with the versions `consumer/package.json` pins (Svelte 5.59.2 and
SvelteKit 3.5.3 today), and once in Google Chrome, on 2026-12-14 with SvelteKit 3.4.1 and Svelte 5.57.1 (not part of
CI). They register no service worker, so SvelteKit creates no `sveltekit-trusted-url` policy and the list does not need
its name (read in SvelteKit's source and in the apps' files, not measured). An app that sets the directives through the
`csp.directives` option of `sveltekit()` is subject to SvelteKit's build check above, which the tests do not run; an app
that registers a service worker must also allow `sveltekit-trusted-url`. Svelte's policy passes the HTML through
unchanged, so allowing it lets a page run under Trusted Types without checking that HTML (read in Svelte's source). A
page that loads Svelte's runtime twice creates the policy twice, so its `trusted-types` directive also needs
`'allow-duplicates'` (read in the API's definition, not measured).

Browsers: Chrome and Edge 114 or later, Firefox 128 or later, Safari 17 or later. The browser tests run in Playwright's
Chromium, Firefox and WebKit at the versions in the lockfile, and in WebKit on a macOS runner; Playwright's Chromium
stands for Chrome. Edge is not run on its own: it shares Chrome's engine. Real Safari is not run: Playwright
cannot drive it, so WebKit stands for it. The floor versions themselves are covered only by static checks, not by a test
run in them: one flags some JavaScript APIs above them (eslint-plugin-compat); the other flags CSS nesting in the
stylesheet, and CSS features newer than Baseline 2022 (the `use-baseline` rule of `@eslint/css`) except inside an
`@supports` block that tests them. It reads only a declaration's top-level value, so a feature inside `calc()`, `min()`
or a `var()` fallback is not seen, nor is a feature the rule's data does not list.

The accessibility statement names the limits of its proof ([Known limits](accessibility.md#known-limits) and its
2.1.1 row), among them three that this page does not: forced colours are not proved in WebKit, the row selection box's
contrast was measured by hand, and the keyboard test makes the page-size choice by script.
