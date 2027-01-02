# @coding_doc/sveltedt

## 1.7.0

This release repairs faults and adds one small option. Nothing in your code needs to change, with one rare exception:
[search settings](#what-you-may-notice-first) given as a `Map` or as an instance of a class are now refused. A search
over rows that your page holds is faster again, and one row without a value no longer stops it.

**Did you copy a page from our guides?** Updating the package does not change your copy, and some have a repair: see
[Examples to take over](#examples-to-take-over).

### What you may notice first

- **One row without a value no longer stops the search.** With the local data source (`createLocalSource`), a
  `filterValue` that returned null or undefined for a single row refused every search, and every filter on that column.
  The table went on showing the rows from before, as if they matched. Or, when such a row came with a new list during a
  search, it said "The data could not be loaded." Now null and undefined count as no text, as they already did for a
  column's plain value, and TypeScript accepts a function that returns them.
- **A search over rows your page holds takes about half the time it took in 1.6.0.** Typing a word of six letters over
  10,000 rows of 8 columns took 102 ms of processor time in Chromium and takes 57. 1.6.0 looked at the clock for each
  value, for its time limit, also in a browser, where there is none by default. The rows found are the same.
- **A filter's dialog whose column moves while it is open** closes, and starts anew when it is opened again. A text
  typed there and not applied yet could still be applied afterwards.
- **Keyboard focus stays in view.** It could end outside the visible part of a wide or scrolled table: on a filter button
  whose badge was cleared, on a column's separator after the column became wider, and on "Move to end" in a long list of
  columns.
- **On a phone, a filter's dialog stands at its button** where the table and the page run in different directions, as
  with a right-to-left table in a left-to-right page. In 1.6.0 it could stand in the middle of the window.
- **New rows and a change in one step.** Where your code gives `createLocalSource` a new list and changes the page, the
  sort or the search right after, the answer comes from the new list. Before, a sort could be refused for a row that had
  just gone, and the table could open at the first page.
- **A page past the end of a local list.** Where your code turns to one through `pager.onpage`, the last page comes, in
  place of an empty one. A query that your code writes past the end still starts at the first page, as before.
- **A build that shows the warnings of installed packages** no longer shows 20 of them for SvelteDT. From Svelte 5.62.0
  on, the compiler calls a template tag deprecated that the table used. Svelte 5.59.2 is still the oldest version you can
  use.
- **Search settings have to be a plain object.** As a `Map`, or with an entry that is no text, they never worked. An
  instance of a class of your own did work, and is refused now: give `{ ...settings }` instead. This holds for the table's
  `searchSettings` and for the connection helper.
- **The package is a little larger.** If your pages have a limit for the script they load, check it before you update.
  Compressed with gzip, and without Svelte's own code, which your application has already:

  | What your page loads               | 1.4.2   | 1.6.0   | 1.7.0   |
  | ---------------------------------- | ------- | ------- | ------- |
  | Table and pager                    | 23.5 kB | 24.2 kB | 24.6 kB |
  | Table, pager and connection helper | 27.0 kB | 27.9 kB | 28.4 kB |
  | Table, pager and local data source | 29.2 kB | 30.9 kB | 31.4 kB |
  | Stylesheet                         | 3.2 kB  | 3.5 kB  | 3.5 kB  |

  Since 1.6.0 it is the repairs below. From 1.4.2 on it is also the code that keeps keyboard focus and sticky columns in
  their place, the faster search and sort over local rows, and their time limit.

### New

- **`emptyPage`**, an optional property of the pager. Where a server counts more rows than it can give, as a search
  engine does past its first 10,000, the last pages are empty. The line below the table, and the text a screen reader
  speaks, said "Showing 10,001 to 10,010" there. They now say "Showing 0 to 0". The connection helper sets the property
  by itself. If you fill the pager yourself, set it for such a page too, or the line keeps its old numbers while the
  screen reader hears "0 to 0".

### Repaired

In the table:

- **A table whose only control is the search field** shows "Reset table" beside the message "This table cannot be
  shown.", where you give `onreset`. Before, an answer the table refuses, such as one with the same row id twice, took
  the search field away, and nothing brought it back.
- **A cleared search that had found nothing.** The table said "No data." until the rows came, which was untrue. It now
  keeps "No matching rows." until the answer is there. The same held for a cleared column filter.
- **A table inside a detail row** of a table with resizable columns keeps the padding of its own box and details columns.
- **A form's reset button.** Where a form around the table was reset, the boxes and the search field looked empty while
  the rows stayed selected and the search applied. They, and the fields of an open dialog, now keep what they showed.
- **The line that shows where a column will land** in the column chooser is drawn at its full 3 pixels again. Since 1.4.1
  only half of it was visible.
- **"Reset table" ends a search that was typed and not sent yet.** Before, it could still send the applied search once
  more.
- **The description of a sorted column's button** no longer says that Shift+Enter adds the column to the sort, as it is
  in it already. It says that this changes only this column in the sort.
- **A wide sticky column in a table that CSS `zoom` enlarges** lets go when it leaves the other columns too little room,
  also with `stickyHeader`.
- **In Safari's engine**, after a row was removed while Shift and Space were held on its box, the next box could select a
  range.
- **Focus after a change of the columns or the scroll** stays in view in three rarer cases too: beside a sticky column too
  wide to stick, on a separator whose width your application sets, and in a column chooser that is scaled or zoomed.

In the pager:

- **"Previous" leaves no rows out.** On a page that starts between two page borders, as from a link with `offset=25` and
  ten rows a page, it went to row 11 and skipped rows 21 to 25. It now goes to row 21.
- **When the page number that holds keyboard focus goes**, focus moves to the current page's number, also where your
  label for the first or the previous page reads the same, such as "Page 1".
- **A total given as a `bigint`** shows the pager's alert, where it threw an error.

In the local data source:

- **Dates without hyphens.** A column of `type: "date"` read `20240105`, as many exports write a date, as no date and
  sorted it first. It now sorts as 5 January 2024.
- **When a column with a `type` cannot sort a value**, the error names only what that type can sort.

In the connection helper:

- **An old answer never stands under a newer request.** The answer to a page is dropped when a later page change is
  refused, and only the request sent last counts, also where an `abort` listener or a getter of the answer starts another.
- **A search that your code starts as "Cancel" ends a request** is kept, and a query that `onerror` writes as the table
  appears is sent once.
- **"Reset table" works** after an initial sort that named a column twice.

### Known limits

- **In Safari, the page can jump** when a filter is removed far down a long page, in a table with `stickyHeader={true}`.
  Safari keeps a row in its place that the filter had hidden, so the reader lands further down and has to scroll back. No
  row is lost or wrong. Every earlier version has this too. It does not happen in Chrome or Firefox, nor with
  `stickyHeader="region"`, where the table scrolls in a pane of its own.
- **If one of your own functions throws for a row** (`filterValue` or `sortValue`), the local data source still refuses
  the search or the sort. The table shows the rows from before, and only `onerror` or the console says so. Return null
  for a value you cannot read.
- **The limits named under 1.6.0** still hold.

### Examples to take over

If you copied one of these, take its new version:

- **[The page that keeps the query in the address](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-query-in-the-address):**
  "Reset table" clears the sort too. Before, it brought back the sort of the address that the page began with. And it
  asks the server again where the address holds no query, as after an answer the table could not show.
- **[The ranked search](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#ranked-search-results):**
  the example now has its pager. Where a server load gives the first page, write the mode into the query, or matches by
  words can stand there as matches by meaning.
- **The column state saved on a server** keeps the last 100 widths. Before, it dropped all of them once there were more.
- **[Linked views](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md):** the local example
  follows a list that comes later. The server example shows an error that the server reports, and says so when "Show all"
  fails. When too many records are selected, it says that nothing changed.
- **The README's first example** gives the table its `pageInfo`, so a screen reader hears that the page turned.
- **[The transport of your own](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md)** gives the
  pager `emptyPage`, so the line below an empty page names no rows.
- **If you change a row's own object** and pass a new list, give that row a new object too. The guides did not say so, and
  the table went on showing the old text.

[The guide on local rows](https://github.com/hniedner/sveltedt/blob/main/docs/guides/local-rows.md) has a new example,
under "Rows that come in pieces", for a long list that takes many requests and can be sorted and searched meanwhile.

## 1.6.0

> **This release limits a security fault that every version since 0.3.0 has** (denial of service, medium):
> [GHSA-vfwm-r32p-cj2g](https://github.com/hniedner/sveltedt/security/advisories/GHSA-vfwm-r32p-cj2g). Update if a Node
> server of yours answers the table with `createLocalQuery` over texts or JSON that others can write. It does not end the
> fault: see the first point below.

The table can be used on a phone where it could not: a filter's dialog stays wide enough to read. On a Node server, a
query over texts that someone stored to be slow ends with an error after some seconds, where it held the server for
minutes. No prop goes away. One thing can stop what worked before: read the first point below.

**Did you copy the page that keeps the query in the address from our guide of 1.5.0?** Updating the package does not
change your copy, and it has a repair: see [Repaired](#repaired-1).

### What changes for you

#### 1. On a server, a query that takes very long is stopped

- **Before:** `createLocalQuery` worked until it was done. Over texts someone stored for the purpose, one sort took more
  than 2 minutes, and nobody else got an answer in that time.
- **Now:** where there is no `window`, a query ends with an `Error` once it has taken 10 s and 0.1 ms for each row, 11 s
  for 10,000 rows. So does `createLocalSource` as it renders the first page on a server. In a browser nothing changes, as
  a slow phone may need long for a large table; a web worker, which has no `window`, gets a server's limit.
- **Who notices:** a server whose own rows need longer than that. The heaviest ordinary tables we tried, up to 200,000
  rows or 100 MB of articles, took at most 43 % of it with a quarter of one processor, and at most 78 % with an eighth
  on a busy machine.
- **What to do:** if yours need longer, set the new option: `maxTime: 60_000`, in milliseconds, or `Infinity`. On a fast
  server set a lower one, such as `maxTime: 2_000`.

**It limits the harm and does not end it.** Each such request can hold the server for that long again. So where strangers
can store what your table shows, keep the limits on requests, and let the sort and the search read only the beginning of
their texts: [what a request may
cost](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#what-a-request-may-cost). The error names
the column at work when the time ran out; the cause can be another one the query reads.

### New

- **`maxTime`**, an option of `createLocalQuery` and `createLocalSource`: how long one query may take, in milliseconds.

### Repaired

- **A filter's dialog near the edge of the window** keeps its width. After a swipe over a wide table on a phone it could
  shrink to 60 px: options broke letter by letter, and a typed text could not be seen. It now opens across the window, or
  centred.
- **A filter's dialog and the column chooser in Firefox, where the table runs in another direction than the page**
  (`dir="rtl"` on an element around it, or `dir="ltr"` in a right-to-left page), open next to their button. They could
  open outside the window.
- **A filter's dialog under column names that do not wrap** (`white-space: nowrap` on the header cells) wraps its own
  texts. Its text field ran past the dialog's end.
- **A swipe up or down the page that starts on a column's grip or separator** scrolls the page on a touch screen. It
  moved or resized the column where the finger drifted sideways. A sideways drag moves and resizes as before.
- **Texts in which marks pile up**, as some write for effect, are searched and filtered quicker: 16 words over 10,000 rows
  of 20 columns took 31 s and take 4 s in Node 24, 12 s and 3 s in Node 26. Texts with ordinary accents take about the
  same time. (Corrected with 1.7.0: these notes said 4 to 14 times quicker for all texts with many accents.)
- **The guide's page that keeps the query in the address:** Back from another page now starts it with the query of the
  address reached. 1.5.0's version showed the first rows under that page's number until its own rows came, and Cancel
  then lost the reader's place. If you copied that page, take over `start`, `loaded` and `known` from
  [Keeping the query in the
  address](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-query-in-the-address).
- **Size:** the local data source and the query function are 0.4 kB larger.

### The guides say more

- **[A route over PostgreSQL](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#a-route-over-postgresql):**
  a small tested module for a page and its counts from one state of the data. Without its advice one cut connection ended
  the Node server, and a query went on after Cancel, until one user's typing took all connections.
- **[One application on several servers](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#one-application-on-several-servers):**
  the same Node version on each, or a database that sorts: between Node 22 and 26 the order of Chinese texts differs, and
  a row stood on two pages and another on none. Also the counts, and a new version that goes out server by server.
- **[A sticky header on a phone](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md#a-table-in-a-pane):**
  Chrome on Android widens the page to a table wider than the screen, so `stickyHeader={true}` sticks out of view, as in
  a plain HTML table. A line in your page's head prevents it.

### Known limits

- **A sort that was stopped is not kept,** so each repeat of it takes the full time again.
- **In today's WebKit, with `stickyHeader={true}`,** the page can jump when a filter is removed while the page is
  scrolled far down, as in every version before. The browser keeps a row in place that the filter had left. In a pane it
  does not happen.
- **Before Safari 26** a filter's dialog opens in the middle of the window and does not show its column's name. Tried in
  WebKit 17.0, 17.4 and 18.0 on Linux, where all else worked as today; not in a real old Safari.
- **By touch** there is no second sort column and no range of rows, as both need Shift.
- **Touch was tried on emulated phones and tablets only**, not on real ones.
- **On Cloudflare Workers `maxTime` stops nothing,** as the clock stands still there while code computes.

## 1.5.0

> **This release repairs two security faults** (denial of service, medium):
> [GHSA-vc24-7f76-cfrp](https://github.com/hniedner/sveltedt/security/advisories/GHSA-vc24-7f76-cfrp). Update if a Node
> server of yours answers the table with `createLocalQuery` over long texts or JSON that others can write.

The table can scroll in a pane of its own, keyboard focus stays in the table where it used to fall to the page, and your
server's mistakes are easier to find. No prop goes away. Four things behave differently: read them before you update.

**Did you copy `readQuery`, `tooMuch`, `firstAnswer`, `saver` or `plainRows` from our guides?** Updating the package does not change
your copy, and each has a repair: see [Examples to take over](#examples-to-take-over-1).

**Does a Node server of yours answer the table with `createLocalQuery`, over texts or JSON that strangers can write?** Someone
can store texts that hold it for minutes, in every version. Two short functions cut that to seconds: see
[Known limits](#known-limits-2).

**Does your server send DATE columns to the table, through our guide's `plainRows` or straight as JSON? Then check the
days it shows.** They can be the day before, without a word: PostgreSQL's driver `pg` gives a DATE as midnight in the
time zone of your server, and both write it in UTC. Where the server's clock is ahead of UTC, as in Europe or Asia, 1
March becomes 28 February, 23:00. A server in UTC shows the right day. Updating the package does not change this. Let
the table's own query give the day as its text, and filter and sort by the column itself (`t.due`), not by the text:

```sql
SELECT t.id, t.title, to_char(t.due, 'YYYY-MM-DD') AS due
FROM tasks AS t
WHERE t.owner_id = $1
ORDER BY t.due, t.id
LIMIT $2 OFFSET $3
```

`$1` is the signed-in user from the session, never from the request: where users may see different rows, this limit
stands in the query for the counts too. Check `$2` and `$3` first: with a `LIMIT` of null PostgreSQL gives every row. To
filter by the day, compare the column, as in `t.due >= $4`, with the day as text, `2026-03-01`, not with a `Date`, which
can be a day off too. An empty day or `infinity` comes as null, an empty cell; a day before the year 1 loses its "BC".

Do not change how the driver reads every DATE instead, with `pg.types.setTypeParser`: that holds for the whole server
process, and a check elsewhere such as `user.validUntil < new Date()` then lets an expired account in.

We tried the query with `pg` in four time zones, over both changes of the clock; other drivers were not tried. The guide
says it now too:
[the first page from the server](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#the-first-page-from-the-server).

### What changes for you

#### 1. Filters that cannot be read are refused everywhere

- **Before:** `createLocalSource`, `createConnection` and `createConnectionRequest` took `filters: null` as "none", and
  all helpers took a `Map`, a promise you forgot to await, `URLSearchParams` or an instance of a class as "no filter".
  The table then showed more rows than it should, without a word.
- **Now:** all four helpers refuse them, as `createLocalQuery` already refused `null`. A table given such `filters`
  shows its alert.
- **Who notices:** plain JavaScript, or code behind a cast. TypeScript refused all of these already.
- **What to do:** leave the field out, or write `filters: value ?? {}`. The table's own `filters` prop still takes
  `null` as "none", and so do the first three for `sort`, `search` and `offset`; `createLocalQuery` refuses `null` there,
  as before.

#### 2. Some searches in the local data source find other rows

- **The capitals ẞ and ϴ and those of Adlam, Osage, Deseret and the like** count as their small letters: "straße" finds
  "STRAẞE", in the search, a text filter and a selection. Before, each spelling found only itself.
- **`!` with one symbol**, such as `!%` or `!#`, leaves out the rows that hold it. Before, some symbols did (`!$`, `!+`)
  and others did nothing. `!` with one letter or digit is still ignored, as in DataTables.
- **A column's text filter of marks alone**, such as `"`, keeps the rows that hold them. Before, every row stayed while
  the badge said that the filter applied.
- **Who notices:** users who type these, and stored searches that hold them. **What to do:** nothing.

#### 3. Keyboard focus stays in the table

- **Before:** when the row with the focused control went away, or a filter's badge or a column did, focus fell to the
  page and the next Tab began at its top.
- **Now:** the row that takes the old one's place has focus, else the last row, else the table. It is the row itself and
  no control in it, so a held key does nothing to the next record; the next Tab goes to its first control. Where a badge
  or a column's control goes, or your application gives the columns another order, the table takes focus.
- **Who notices:** a row can have focus now. It shows the focus ring in `--sdt-focus`, a style of yours for `tr:focus`
  applies to it, and `onpointrow` reports that row where it reported null.
- **What to do:** nothing, unless your own code moved focus after a delete: it still can.

#### 4. In development, one more request after a short page

- **Now:** when a page has fewer rows than asked for although the count says that more follow, the connection helper
  asks for the one row after it. If the page does not show that row, the console names the numbers, once for each table:
  your server probably caps the page length by itself. It is a hint, as a sort with equal values can cause it too; end
  each sort with a unique column. The console also names a `recordsFiltered` below the number of the last row that came.
  And it names an answer with more rows than asked for, which is drawn whole, as before.
- **Who notices:** your `send` gets a request with a `query` of `limit` 1, and a unit test that counts requests can see
  one more, as a test runs as development. In production there is no such request.
- **What to do:** let `send` only send.

#### Smaller changes

- **Long texts with numbers** are ordered by the number's value too where it stands across the 1,000th character:
  `createLocalSource` and `createLocalQuery` put "item 2" before "item 10" there as well.
- **A column object without `cell` that is given one later**, as for an inline edit, draws that column's `<td>` elements
  anew. Does your page keep such an element? Write `cell: undefined` from the start.
- **`onfilters(null)`** of `createConnection` or `createLocalSource` clears the filters as before, and the console says so
  in development: `null` there is often a slip.
- **A value with more than 100 lists in one another has no text any more**, in the cell, the search, a filter, the sort and
  the guide's `plainRows`. From some thousand on that was so before. Do lists of your own go deeper? Write them as JSON:
  `value: ({ row }) => JSON.stringify(row.data)`. For what strangers store, let your database query give it as text:
  `JSON.stringify` throws in Node 20 to 24 for a list some thousand deep.
- **`source.query` of a local source**, read in the same handler as a new list, already has the offset that list allows;
  before, it had it after the update.

### New

- **A table in a pane:** with `stickyHeader="region"` the rows scroll inside the table's region, under a header row that
  sticks to its top, while the search field and the buttons above stay in place. Give the table's root a height in your
  stylesheet: [A table in a pane](https://github.com/hniedner/sveltedt/blob/main/docs/styling.md#a-table-in-a-pane). A
  new page, page size, sort, filter or search goes back to the top, unless focus is in a row: that row then comes into view. The page still
  scrolls by default.

### Quicker

- **A large page takes less memory and time:** 1,000 rows of 15 text columns hold 57 MB in Chromium where they held 81. The
  first table, a sort and the first letter typed in the search take about 12 % less time, a new page 7 to 12 %. The
  elements, their classes and their texts are the same. The styling guide says why a long, wide table is quicker in a
  pane.

### Repaired

- **A table your script mounts into an iframe or a popup** goes by that window: whether header and columns stick, the
  scroll while a column is dragged, and keyboard focus, which it leaves to the page around it where the user goes there.
- **Sticky cells** keep their place when your page changes `rowHeader` in place in `$state` columns.
- **Inside an element your CSS scales**, by `zoom` or `transform: scale`, a dragged column's width follows the pointer,
  sticky columns stand side by side, and the line of a dragged column stands at the column's edge.
- **A wide table with a sticky header inside `dir="rtl"`**, in a page that reads from left to right, can now reach its
  last columns: use `stickyHeader="region"`. `dir="rtl"` on `html` helps as before.
- **In a table of `createLocalSource`**, focus stays on a control in a row that moves as your rows change, as it did in
  other tables, and rows of a new list have their sticky columns in place at once.
- **A selected value over a column of very long texts:** on a Node server that answers with `createLocalQuery`, such a
  filter could take seconds where many rows hold texts of 16,384 letters or more. From this version on it does not:
  2,000 rows of 17,000 letters take less than 0.1 s. Until you update, limit the texts you store in such a column to
  2,000 characters, or leave the column out of `columns` and `tableColumns` on the server. What the filter finds is the
  same. In early versions of Node 20, 22 and 24, whole numbers chosen for it slowed the filter too, 40,000 rows by 1.7
  s; now 0.03 s. Node 20.20.2, 22.24.0, 24.24.0 and 26 did not have that: update Node, as a limit on the texts does not
  help there.
- **A column of JSON that strangers can write**, on a Node server that answers with `createLocalQuery`: the time to read
  lists within lists grew with the square of their depth. A search of 1,000 rows took 2 to 3 s with lists of 4 KB, 2,000
  deep, and up to 11 s with 8 KB, in 1.4.1 and 1.4.2; now less than 0.1 s. Until you update, let your database query
  give such a column as text, in PostgreSQL `data::text`, and read its beginning alone, as under Known limits.
- **Size:** the table and the pager are 0.7 kB larger, 24.5 kB gzipped; the connection helper 0.3 kB, the local data
  source 0.7 kB. The limits we hold ourselves to are 39 kB for table, pager and Svelte's runtime, and 45.5 kB with
  `./local`: 0.75 and 0.5 kB more than in 1.4.2.

### Known limits

- **A server that caps the page length by itself:** the pager reads "1 to 25" over fewer rows, and "Next" begins at
  row 26. In production nothing says so. Offer no page size above your server's cap. (1.4.1's notes announced an error
  for this; it is the line in the development console instead, as a short page can be right.)
- **A ticked value finds its other spellings too:** the local data source ignores case and accents in a column's ticked
  values, as in its search, so "us" finds "US" and "ús" as well. A server decides for itself and can answer differently:
  datatables-backend, for one, does not ignore case by itself. Where two values differ only by case or accents, the
  local filter cannot tell them apart.
- **A sort or a search of texts that a stranger stored to make it slow** can hold a Node server that answers with
  `createLocalQuery`, for longer than the guide said and whatever limits the request has: a sort of 10,000 texts of 250
  characters took more than 2 minutes, a search of 16 words 10 to 20 s, in Node 20 to 24 up to 40 s over letters with
  many marks. One long word that almost matches takes
  long too: over 1,000 texts of 10,000 letters 0.34 s with 255 letters, 1.2 s with 1,000, and 5 s in Korean. The
  length limit of the guide's `readQuery`, 255, stops the longer ones. Let both read only the beginning of such a column:
  with `const text = (value: unknown) => (typeof value === "string" ? value : "")`,
  `sortValue: ({ row }) => text(row.note).slice(0, 20).replace(/\p{M}/gu, "")` takes about half a second at worst.
  Marks of their
  own, as the vowel signs of Hindi and Thai are, then do not count in the order.
  `filterValue: ({ row }) => text(row.note).slice(0, 50)` 2 to 4 s, in Node 20 to 24 up to 8 s:
  [what a request may cost](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#what-a-request-may-cost).
- **Large JSON columns that strangers can write**, held as lists by the rows of a Node server that answers with
  `createLocalQuery`: one search or sort can still hold the server, and with it every visitor. Over 10,000 rows of 8 KB (80
  MB), each of 40 lists 98 deep, it took 6.6 to 11.5 s, up to a third longer than in 1.4.2, as the depth is looked at
  first; of lists only one deep 4 s (Node 20). The time grows with the number of lists, no longer with the square of
  their depth. Let your database query give such a column
  as text, in PostgreSQL `data::text`, and read its beginning alone with the two functions above: less than 0.5 s.
- **A long text without a space**, such as a web address, does not break by itself and makes its column as wide as
  itself. Give the column a class:
  [what a cell does with any value](https://github.com/hniedner/sveltedt/blob/main/docs/guides/cells-and-filters.md#what-a-cell-does-with-any-value).
- **A button you disable while its request runs** loses focus at once, in every browser. Keep it enabled, or give it
  `aria-disabled`. A control that goes while its row stays, as an inline "Save", or that you hide with `hidden`, leaves
  focus on the page too: focus the row's next control yourself.
- **Editing in a row that moves:** the caret of an element with `contenteditable` jumps to the start of its text, in every
  browser, so the next letters land there; fields and text areas keep theirs. And Chromium sends `change` for an edited
  field as its row moves, so an edit that you end on `change` ends there. Sort such a list when the edit has ended, not
  while someone types. Both are as in 1.4.2.
- **Inside `transform: scale`, with `stickyHeader={true}`**, a control that Tab or Shift+Tab reaches can be hidden, outside the
  window or under the header, in every browser; the header and a sticky column stand off their edges as in any HTML table
  there. Use `zoom` or `stickyHeader="region"`: with neither did we find a hidden control in that walk. As in 1.4.2.
- **WebKit, `stickyHeader="region"` inside an element enlarged by `zoom`:** Shift+Tab can leave a part of a control under the
  header.
- **An application compiled with Svelte's `experimental.async`:** a field that goes in the same change as its row moves or
  leaves, as at the end of an edit, leaves focus on the page.
- **Very long texts are slow to draw**, as in any table: Chromium takes seconds for tens of thousands of characters of a
  script without spaces. Show such texts shortened.

### Examples to take over

If you copied one of these, take its new version; the package alone does not change your copy:

- **`plainRows`**: a whole number beyond JavaScript's own (a bigint, as a driver gives a large id) becomes its text;
  before, one such id could take the page from every reader. The bytes of a
  binary column come out in hexadecimal, as two ids could look the same as text; more than 64 bytes, a stored file, come
  out empty. And lists more than 100 deep come out empty, as in the table. For days, see the top of these notes.
- **`readQuery` and `tooMuch`**, which limit what a client may ask of your server. **Copy them again.** They refused
  normal use, such as five full names in quotes. Words are counted as the search reads them, and a request may have
  32,000 bytes, where it had 4,000. Three limits are new or stricter, so that no request takes longer than before: 16
  words in the search and all text filters together, 255 characters for a selected value, and filters on 8 columns at
  once. `readQuery` has its numbers in one place, `MOST`, and a refusal names the one it went over:
  [What a request may cost](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#what-a-request-may-cost).
- **`firstAnswer` and `saver`** have a time limit, `WAIT`. Without one, a backend that never answers holds the first page,
  so the visitor sees no page at all, and a save of the column state that is never answered holds back every later one.
  Copied them, also from an earlier version? Take the new `firstAnswer` whole: the signal alone does not end the wait
  where a route of your own begins its answer and then stalls. In `saver` it is enough to add
  `signal: AbortSignal.timeout(WAIT)`, 30 seconds, to the options of its `fetch`:
  [connect a server](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md).
- **The page that keeps the query in the address** no longer loses a press made during Back, or a history entry of a
  page turned right after a search. It writes the address with a shallow navigation, so `page.url` stays the address the
  page was loaded with; the guide says what that means for a layout and for a `beforeNavigate` guard.

## 1.4.2

> **This release repairs a security fault** (denial of service, high):
> [GHSA-q2pf-mmvp-2gj9](https://github.com/hniedner/sveltedt/security/advisories/GHSA-q2pf-mmvp-2gj9). Update now if a
> route of yours answers the table with `createLocalQuery`.

A security repair for servers, and no new prop. If a route of yours answers the table with `createLocalQuery`, update
now: two kinds of small requests could hold it for seconds. What a query finds is the same as before; a few filters take
longer (below).

**The update alone does not protect such a route.** It needs the guides' limits too, among them at most 16 words in a
search or a text filter, which is new, and a request of at most 4,000 bytes. **If you copied `readQuery` from the guide
of 1.4.1 or before, copy
[it](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#what-a-request-may-cost) again:** the old
one has no limit on the words, and lets a search of 278 bytes pass that takes about 1 s with 1.4.2 too (85 words that
every row holds, 10,000 rows of 20 columns).

### What changes for you

- **A search or a text filter of more than 255 words is refused.** Before, it could have any number of words. Now
  `createLocalQuery` throws the error `QueryRefusal`, which a route answers with HTTP 400, and a local source in the
  browser reports it to `onerror` and keeps the rows it has, or shows that the data could not be loaded when it has none
  yet. Who notices: only a page that sets `maxLength` above 510, or code of yours that writes such a query. The table's
  own fields send at most 255 characters, so at most 128 words. What to do: send fewer words. The same word twice in one text counts once, `Lung` and `lung` as two.

### Repaired

- **Many selected values** in a categorical filter are looked up, where each was compared with each text of the column.
  With 10,000 rows, 6,000 values took 4.2 s and take 0.02 s.
- **Many excluded words** (`!word`) are looked for together, where each was looked for in every cell. With 10,000 rows of 3
  columns, 255 of them took 0.4 s and take 0.02 s. What a filter and a search find is the same.
- **A filter by a selected value is slower where many texts have its length and its first 16 letters.** Few tables
  notice: with 10,000 rows of such texts, 100 characters of German take 0.02 s instead of 0.01 s, 100 of Russian 0.03 s
  instead of 0.02 s, and 2,000 plain letters 0.02 s instead of 0.01 s. The worst case is texts that mix plain letters
  with ones like `ß` throughout: 10,000 of 1,900 characters took 0.06 s and take 1.4 s.
- **The guide on [rows you already
  have](https://github.com/hniedner/sveltedt/blob/main/docs/guides/local-rows.md)** names four limits it left out: 100
  selected values in a filter, a page of 100 rows, 16 words in a search or a text filter and 4,000 bytes for the
  request. It has a function to copy, and says what still takes long: many words that every row holds, and a sort of long
  texts that start alike. Give a route of yours all the limits it names, with this version too.

## 1.4.1

> **This release repairs a security fault** (denial of service, medium):
> [GHSA-f36v-pwfq-g9h8](https://github.com/hniedner/sveltedt/security/advisories/GHSA-f36v-pwfq-g9h8). Update if your
> users can store what the table shows.

Repairs, and no new prop. No code has to change, unless your own code builds a query that sorts by one column twice. But
**some tables look or behave differently**: read the six changes below before you update. We advise every application
to update.

### What changes for you

#### 1. Wide sticky columns scroll along

- **Before:** columns with `sticky: true` stuck however wide they were, and could cover all the others.
- **Now:** they stick only while together, with the box and details columns, they take at most 70 % of the table
  region's width, or with `stickyHeader` of the browser window's. Past that they scroll with the others: they keep the
  class `sdt-sticky` and lose their inline offset.
- **Who notices:** tables with sticky columns on a phone, at a high zoom, or with several of them or a long value in
  one; also a user who drags a sticky column wider than that. An example: with resizable columns, where the box and
  details columns take 80 px, a sticky column of 150 px sticks at 330 px and lets go at 320 px.
- **What to do:** to keep them stuck, use fewer or narrower ones. `columnState.widths` sets widths, together with
  `oncolumnstate`: the columns are then resizable, and one without a width of its own is 150 px wide.

#### 2. Any kind of value is read as text

- **Before:** a list or an object in a column stopped the local search, filter and sort. In an option, or as a class, a
  value of the wrong kind showed "This table cannot be shown."
- **Now:** a number, a list or an object counts as the text a cell shows, and a null as none. In a `number` or `date`
  column a list, an object or a true/false counts as empty, and a number in a `date` column is a time in milliseconds.
- **Who notices:** tables whose data holds mixed or missing values.
- **What to do:** nothing. The types still ask for a text, so TypeScript code converts as before. If that message was
  how you found wrong data, check the data where it arrives.

#### 3. A selected value that no option has is shown

- **Before:** "This table cannot be shown."
- **Now:** the filter's dialog offers it as a choice of its own, and its badge shows the value.
- **Who notices:** filters that come from the page's address, and options that change.
- **What to do:** nothing, or take values you do not know out of `filters` first.

#### 4. Two options may have the same label

- **Before:** "This table cannot be shown."
- **Now:** they are two choices that look alike. "Sales" and "Sales " with a space at its end count as the same label
  too.
- **Who notices:** option lists made from data.
- **What to do:** give each its own label.

#### 5. A blank label or row name gets a stand-in

- **Before:** "This table cannot be shown."
- **Now:** the option shows its value, or "(empty)" where that is empty too, and a row's box or details button is named
  by the row's id.
- **Who notices:** data with empty names.
- **What to do:** give a label or a name.

#### 6. One value given twice counts once

- **Before:** "This table cannot be shown", for a value twice among the options or the selected ones.
- **Now:** one choice, in the first one's place and with the last one's label.
- **Who notices:** option lists made from data.
- **What to do:** nothing.

Where changes 2 to 6 now show the table, the console says nothing either: the errors that came with the message are
gone.

#### Smaller changes

- **`onpointrow`** reports the row of whichever moved last, the mouse or the keyboard. It was always the mouse's while
  the mouse lay on a row. When the one that moved last leaves, the other's row is reported again. So there can be more
  calls than before: with a mouse resting on one row, a press on another row's box by keyboard now calls `onpointrow`
  and then `onselectrow`. A call comes just after the table has drawn a change, no longer during it.
- **"Reset table"** also drops a search text that waits for its pause. With rows from a server that search was sent
  after the reset.
- **A search typed into a server-rendered page before its scripts have come** stays in the field and is searched for. It was cut or lost, and the table then searched for the rest of it.
- **White space alone** is no search and no filter: tabs, line breaks and no-break spaces find every row, as ordinary
  spaces already did, where they could find none.
- **A query that sorts by one column twice** is refused by the connection helper, as the local data source already did.
  The table itself never makes one; a query read from an address or a store can.
- **Accents piled on a letter**, four or more, no longer paint over the rows around them. Such a cell cuts what reaches
  out of it above or below, a tooltip of your own CSS included, and has the class `sdt-piled`. No other cell cuts
  anything. Every option in a filter's dialog and in the "Columns" dialog cuts above and below too, whatever its text.
- **A long filter badge**, or another button of the table with a long text, wraps inside the table's width, where it
  could reach out of it.
- **Size:** the table and the pager are 0.7 kB larger, 23.8 kB gzipped.

### Known limits

- **Keyboard focus** falls back to the page in three cases: the row that holds it goes away, your application changes
  the order of the columns (an open filter dialog goes then too), or a filter's badge goes as the user presses Back. To
  be repaired in 1.5.0.
- **The example page that keeps the query in the address** can, for a moment, show an older address or lose a press made
  while a slow or cancelled navigation is still on its way. To be repaired in 1.5.0.
- **A server that returns fewer rows than asked for**, because it caps the page length itself, leaves out rows without a
  word: with 25 asked for and 10 returned, "Next" starts at row 26. Offer no page size above your server's cap. 1.5.0
  will show an error.
- **A sticky header under `dir="rtl"`**: where that is on an element around the table instead of the `html` element,
  columns beyond the window's start cannot be scrolled to. Set `dir="rtl"` on `html`.
- **A column's width dragged inside an element your CSS scales**, by `zoom` or `transform: scale`, does not follow the
  pointer exactly. The browser's own zoom is not meant.
- **Before a server-rendered page has loaded its scripts**, only what is typed in the search field is kept. A box ticked or a page size chosen that early goes back.
- **Very long texts are slow to draw** in any table, this one included: Chromium takes seconds for tens of thousands of
  characters of Thai or another script without spaces, and WebKit for as many in which left-to-right and right-to-left
  letters alternate. Show such texts shortened.
- **A long text without a space**, such as a web address or a key, still makes its column as wide as itself and can move
  the other columns out of sight. Where users can store such texts, give the column a `class` of yours with `overflow-wrap: anywhere` and `min-width: 10rem`. The guide on [what a cell does with any
  value](https://github.com/hniedner/sveltedt/blob/main/docs/guides/cells-and-filters.md#what-a-cell-does-with-any-value)
  has the styles for a `cell` snippet too.

### Examples to take over

If you copied one of these, take its new version; the package alone does not change your copy:

- **An application whose users sign in:** after a change of user, Back could show the page of the user before, with
  their rows, from the browser's own cache. Add the hook and the two steps of [When the user changes on an open
  page](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#when-the-user-changes-on-an-open-page).
- **Rows that differ from user to user:** the guide [Answer the table from your own
  server](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md#when-users-may-see-different-rows)
  now shows first how to limit each user's rows. The filters of a query are no access control.
- **The route and page with [a server of your
  own](https://github.com/hniedner/sveltedt/blob/main/docs/guides/own-server.md):** the route limits what a request may
  cost; the page keeps focus after a failure and asks for the last page when the one asked for is gone.
- **[The query in the
  address](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-query-in-the-address):**
  a press made while a slow navigation was on its way could be undone, and Back could leave out the list before a
  filter.
- **[The first page from the
  server](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#the-first-page-from-the-server)**
  and **[the column state on your
  server](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-column-state-on-your-server):**
  the page takes only the fields it shows, and a save that waits ends with the page.

### Patch Changes

- 26fe981: Keyboard focus is kept in more cases: when the options of an open filter dialog change or its filter goes, and, in Chromium, when a row that holds focus moves while its columns change too; and, in an application compiled with Svelte's `experimental.async`, in the pager as its page numbers change. `onpointrow` reports nothing for a row that only moves, and is called just after the table has drawn a change. The box of a row or a page goes back to what is selected also when your `onselectrow` or `onselectpage` throws.
- 26fe981: The local search and sort take less time for long texts with many accents: of a letter's accents they read the first 30, and texts over 1,000 characters are sorted a piece at a time. White space alone, for example from a link, is no search and no filter. A query that sorts by one column twice is refused by the connection helper too, as it already was by the local data source.
- 1eb7cee: `onpointrow` reports the row of whichever moved last, the pointer or visible keyboard focus. Until now the row under a mouse or a pen always came first, so a mouse left resting on the table hid the row the user reached by keyboard. When the one that moved last ends, the other's row is reported if it still holds. Rows that move under a resting pointer no longer take over from the keyboard.
- 26fe981: The search field keeps what the user types while the application sets `search` later than the field reports it, as with each answer or in an application compiled with Svelte's `experimental.async`: letters could go missing. A text typed into a server-rendered page before its scripts have come stays in the field and is searched for; it was cut or lost. "Reset table" also ends a search that still waits for its pause, and clears a refused text; until now the search was sent after the reset. Dragging a column shows its landing place also while a detail row holds a table with sticky columns. A blank musical note or hieroglyph counts as a blank label.
- 79c54e3: A selected value of a categorical filter that is no longer among its options no longer replaces the table by "This table cannot be shown." The table shows it as a choice of its own, with the value as its label and its badge, until it is not selected. The alert showed without a mistake of the application, for example when options come with each answer and the last row of a selected value was changed, or when an address selects a value before the options are loaded. A long badge now wraps instead of leaving the table. A list that holds something other than texts still shows the alert.
- 26fe981: Sticky columns stick only while together, with the box and details columns, they take at most 70 % of the width that scrolls. Wider ones could cover all the other columns. Past the limit they keep their place and width and scroll with the others.
- 26fe981: What a text of your data holds no longer replaces the table by "This table cannot be shown." Two options with the same label are two choices, two with the same value are one; an option without a visible label, a value selected twice, and a row whose name for its box or its details button is blank are now shown: the option by its value, the row by its id. The alert still shows for a prop of the wrong shape, and where two things cannot be told apart: two rows with one id, two columns with one id or label. Any kind of value your data holds, a null, a number, a list or an object, is read as text in a cell, in an option's value or label, in a row's name and as a row's or cell's class. The local source searches, filters and sorts by that text, where one list or object in a column refused all three. In a `number` or `date` column a value that is none counts as empty, and a number in a `date` column is a time in milliseconds.
- 26fe981: A cell with four accents or more on a letter paints nothing above or below itself, and neither does an option in a filter's dialog. An answer that cannot be shown, arriving just as a filter's dialog opens, leaves no error in the console besides its own, and a count of -0 reads as 0.

## 1.4.0

A table whose page has no rows, though the total says there are some, now says so in words of its own.
The linked-views guide has a new section for [a table whose rows are
relations](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md#a-table-whose-rows-are-relations),
such as the edges of a graph, and the README names [SvelteKG](https://github.com/hniedner/sveltekg), a graph view for
Svelte 5 that can be the second view.

### Upgrading from 1.3.1

Nothing to change in English. If you pass your own `messages`, add `emptyPage`, or this one text stays English. A complete
translation typed as `DataTableMessages` does not compile until it has the new key.

### Minor Changes

- c285355: A page without rows says "No rows on this page." while the `total` of `pageInfo` says there are some, as past the last page. It said "No matching rows." or "No data." beside "Showing 0 to 0 of 34 rows". The words are the new entry `emptyPage` of `messages`: translate it where you translate `noMatch` and `empty`.

## 1.3.1

One correction, for tables whose rows come from a server through the connection helper: a page past the last one no
longer says that no row matches.

### Upgrading from 1.3.0

Nothing to change. If you copied the page that [keeps the query in the
address](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-query-in-the-address),
take over its last `$effect`, or Back can return to a page that is no longer there and be sent forward again.

### Patch Changes

- 574657b: The connection helper asks for the last page when the page it asked for lies past it. Pressing "Last page" while a slower search was still loading, or opening a page whose rows were removed meanwhile, showed "No matching rows." although rows matched. An answer without rows whose `recordsFiltered` is above 0 and no more than `start` now sends one more request, for the last page of the new result, and the query follows it. A page that keeps the query in its address should replace the entry of such a page: the guide's example does.

## 1.3.0

The table can now be linked with a second view of the same records, such as a map, a chart or a graph. It reports the
row the user points at and draws the record pointed at in the other view. The new guide [Link the table with a second
view](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md) shows how to share that, the selection
and the filtering in both directions, for rows in the browser and from a server. The README now says what each import
adds to a page's download.

### Upgrading from 1.2.0

Nothing to change, unless your project sets TypeScript's `exactOptionalPropertyTypes`: the second entry below says
where your types may need a change.

### Minor Changes

- 082bbaf: Point at a row in the table and in a second view of the same records (a map, a chart, a graph) together. The new `onpointrow` prop is called with the id of the row under a mouse or a pen, else of the row that holds visible keyboard focus, once for each change and with `null` for none. The new `pointedRow` prop draws one row with the hover surface; a selected row keeps its own.
- b6db391: Under TypeScript's `exactOptionalPropertyTypes`, each optional field you only pass in takes an explicit `undefined`, which reads as the field left out: the props of the three components, column definitions, `messages` entries, and the options and column maps of both helpers. So `messages={{ empty: translate("empty") }}` compiles when `translate` may return `undefined`. The types the library also hands back (`DataTableQuery`, `DataTableColumnState`, `DataTablePageInfo` and the search settings) stay as they were. The new type `MessageOverrides` names what a `messages` prop takes. Nothing changes at run time.

  Only with that setting, code that reads such a field back from a type of ours now sees its `undefined`: type a variable that holds a `messages` prop as `MessageOverrides<DataTableMessages>` in place of `Partial<DataTableMessages>`, and wrap a field picked with `Required<Pick<...>>` in `NonNullable`.

### Patch Changes

- a1b12aa: A change of application state that only `rowClass` reads no longer calls `cellClass` for every drawn cell, and the other way round: marking a row of a large page from your own state costs far fewer calls.

## 1.2.0

Column widths for screen readers, and faster filtering of large local lists. A press on "Narrower" or "Wider" in the
column chooser is now announced with the column's new width, as a move already was. With 100,000 local rows of 20
columns, a categorical filter with most of 500 values selected answers in about 75 ms instead of 840, and a search in
about 660 ms instead of 1,050 (measured in Node 26). The table and the pager also hold under Svelte's
`experimental.async`: the library's whole unit suite now runs in that compile mode too.

### Upgrading from 1.1.1

Nothing to change for most applications. If you translate the table's words, add the new message `columnResized`,
called with the column's `label` and its new `width` in CSS px; without it the announcement is in English ("Name width
210 pixels"). An object you typed as the whole `DataTableMessages`, not as a part of it, needs the new entry to compile.

### Minor Changes

- 28c96e5: A press on "Narrower" or "Wider" in the column chooser is announced to screen readers with the column's new width ("Name width 210 pixels"), as a move already is. The new `columnResized` message replaces the words. An application that changes one entry of `columnState.order` or `columnState.widths` in place, in its own `$state` object, now gets the announcement of a move and of a new width; before, a move applied that way was not announced.

### Patch Changes

- b17da91: Compiled with Svelte's `experimental.async`, the table no longer throws when `rows` change together with a `getRowId`, a column's `cell`, a `detail` or a `selection` that cannot read the rows given before, and the pager no longer drops keyboard focus when its next props remove the focused page number.
- cd9742b: The descriptions your editor shows for the public types no longer name the project's internal requirement ids.
- 3bc9fcf: The local data source filters large lists faster: a categorical filter tries its selected values once for each distinct text of the column instead of once for each row, the global search looks only at the rows the column filters keep, and plain ASCII text is searched in about 40 % less time.

## 1.1.1

Fixes for both helpers, the pager and the filter dialogs, found in a review of the whole code base. The one to upgrade
for: an application that called the connection helper's `reload()` or an intent such as `table.onsearch` inside an
`$effect` sent its requests twice, and asked a failing server again without end. Links to a later page now work with
local rows that arrive after the page has loaded. The package also describes itself fully on npm, and the README starts
with the two short examples most applications need.

### Upgrading from 1.1.0

Nothing to change for most applications. Four things behave differently:

- An `$effect` that calls `reload()` or an intent of either helper follows only what the effect itself reads: not the
  helper's state, and not what your `send` or `onerror` reads. Read in the effect what it should follow.
- `connection.table.onsearch`, called from plain JavaScript with a value that is neither text nor `null` or `undefined`,
  is refused through `onerror`; before, the value was sent as text.
- `createLocalSource` keeps a starting or written offset until `rows` first gives a row. Until then, and for good if the
  list stays empty, `source.query.offset` and `source.pager.offset` read that offset, where they read 0 before, and the
  pager shows no current page. While your rows are on their way, leave the pager out, as the local-rows guide shows.
- The text of a filter dialog has normal weight, where it took the column header's bold.

### Patch Changes

- 9a6435d: `createConnection`: `reload()` and the intents (`table.onsearch`, `table.onretry`, `pager.onpage` and the others) can be called in an `$effect` without making it depend on the helper's own state. Before, the answer ran the effect again, which sent the request twice, and a failing server was asked again without end. `table.onsearchsettings` with settings equal to the current ones now sends nothing on a later page too, and keeps the page. `table.onsearch` reads `null` and `undefined` as no search and refuses any other value that is no text, as `table.onsort` and `table.onfilters` do.
- a64bc61: `createLocalSource` keeps a starting offset while the row list is still empty, so a link to a later page opens there when the rows arrive after creation; before, it opened the first page. An offset written to `query` in the meantime is kept the same way. An intent such as `table.onsearch` called in an `$effect` no longer makes the effect depend on the source, which undid a later page change.
- cdf0004: The package's description, keywords, home page and issue address are complete, it declares its stylesheet as its only side effect, and it ships `CHANGELOG.md`. The README starts with the two helpers, lists every feature, says when another library fits better, and states the version promise that holds since 1.0.0: only a major release may break.
- f89e998: Inside a shadow root the pager now keeps keyboard focus when the focused page button disappears: it moves to the current page's button, as it does elsewhere. In a filter dialog a long option without spaces, such as an e-mail address, wraps instead of making the dialog scroll sideways, and the dialog's text is no longer bold like the column header it belongs to.

## 1.1.0

Search options, and a recipe for ranked search. A table can now let its users choose how the search matches, for
example by the words or by their meaning: give `createConnection` (or `DataTable`) a list of `searchOptions`, and the
table shows one labelled select per option beside its search field. Declare an option only where your server supports
it, so the select appears only when there is something to choose. The connection helper keeps the choice in its query:
"Reset table" restores the starting choice, "Cancel" during a slow search restores the choice of the rows on screen,
and a saved query whose option or choice you later remove still loads, at the first choice. The helper hands the
choice to your `send` and adds nothing to the request itself, so the DataTables wire protocol is unchanged; your
`send` adds your server's own parameter.

The server guide's "Ranked search results" recipe shows it end to end: rows a semantic search ranks best first, a
"Match" select between meaning and words shown only where the server has search by meaning, the caption naming the
best-first order only while it applies, and the datatables-backend calls that answer it (`ranked=` from 1.6.0,
`query_vector=` from 2.1.0). The test site's ranked page proves each step in Chromium, Firefox and WebKit.

### Upgrading from 1.0.0

Nothing to change. Without `searchOptions` the table, the connection helper and the requests they send are as they
were. TypeScript: `DataTableQuery` is unchanged; `ConnectionQuery` is now `DataTableQuery & ConnectionSearchSettings`
and `connection.query` is typed `ConnectionHeldQuery`, which is still a `Required<DataTableQuery>`, so code that reads
or writes the query compiles as before. The table and pager's bundle grows by about 0.66 kB gzipped (its size budget is now
38 kB).

### Minor Changes

- b240b1f: `DataTable` shows search options beside its search field: with `searchOptions`, one labelled select per option, one
  entry per choice, showing `searchSettings`; a choice calls `onsearchsettings` with the whole next record. Give an
  option only where your server supports it, such as matching by meaning where the server has search by meaning: the
  table shows no control for an option it is not given. A change of a setting is spoken by the live count as a search
  is, and text typed in the search field but not applied yet stays. Options or settings that break their type, and
  options without `onsearchsettings`, show the invalid-input alert (`searchOptionsInvalid`, `searchSettingsInvalid`,
  `searchSettingsHandlerMissing`), with "Reset table" kept. The connection helper's `table` passes all three on.
  Without `searchOptions` the table looks and behaves as before (a server render holds two more of Svelte's empty
  block markers).
- 71448c6: The connection helper takes search options: `createConnection({ searchOptions })`, each a `DataTableSearchOption`
  with an `id`, a `label` and two choices or more, such as matching the words or the meaning. Declare an option only
  where your server supports it. The query then holds `searchSettings`: every option at one of its choices, the first
  for one given none, or given a value that is no choice of it, while an entry that names no option is dropped, so a
  stored query outlives an option or a choice you remove later. A change goes to the first page with the order kept.
  "Reset table" restores the initial settings, and "Cancel" restores the settings of the rows on screen. `send`
  receives the request's `query` in its context: add the setting to your request there, as the helper writes nothing
  new into it. `table` passes `searchOptions`, `searchSettings` and `onsearchsettings` on. Without `searchOptions`
  nothing changes. `DataTableQuery` is unchanged; `ConnectionQuery` is now `DataTableQuery & ConnectionSearchSettings`,
  and `connection.query` is typed `ConnectionHeldQuery`, which is still a `Required<DataTableQuery>`.

## 1.0.0

The stable release. Every must of SvelteDT's product requirements is met and proved by tests that pass in CI in each
browser engine it applies to; the 1.0.0 audit closed the last gaps (#1722). 1.0.0 adds no feature: since 0.20.0 the
tests and the documentation changed. The local-rows guide's example of rows that arrive later is now a tested page;
the styling guide now covers Tailwind class names in hook classes, cascade layers, the properties the table sets
inline and the tokens a hook class reaches; and the accessibility statement marks five more WCAG criteria as proved
(1.3.1, 1.4.3, 3.3.1, 4.1.2 and 4.1.3), with NVDA passing in Firefox, Chrome and Edge.

From this release on the interface is stable under semantic versioning. A breaking change comes only in a major
release: removing an `exports` path or condition; removing or renaming a prop, callback, snippet, message key or token;
changing a payload shape, a default role or a default English accessible name; raising the Svelte or browser floor;
removing or renaming one of the nine public classes or moving it to another element; removing a documented ARIA state
selector; changing a variant's default or the element a hook lands on. A change to a token's fallback value comes in a
minor release, named in its notes. A deprecation comes in a minor release, with a documented replacement and a warning
in development builds, and the removal only in the next major. Every other `sdt-*` class is internal and can change in
any release.

### Upgrading from 0.20.0

Nothing to change. Between v0.20.0 and 1.0.0 the package's source changed only in comments and in one internal rewrite
with the same output (the column separator's value text); the API reference, the stylesheet, the `exports` of
`package.json` and the Svelte peer range are as they were.

### Major Changes

- eb8407b: 1.0.0, the stable release. Nothing changes for an application on 0.20.0: since 0.20.0 the package's
  behaviour, types, stylesheet and exports are as they were. From this release on, a breaking change comes only in a
  major release.

## 0.20.0

A minor release with one accessibility change. A filter button no longer carries `aria-expanded`; its `popovertarget`
and the dialog it opens give the state. A screen reader hears the button collapsed once its dialog is closed; NVDA with
Firefox, which said "expanded" there, said "collapsed" in 7 of 8 test runs, and may still say "expanded" just after
the dialog closes, as Firefox can report the focus before the state change (#1714). An open dialog's button keeps its
marked border, so nothing changes on screen. A rule of yours that selects `[aria-expanded="true"]` on the filter button
should select `:has(+ [popover]:popover-open)` instead, which is why this is a minor release.

### Minor Changes

- d6b18a5: A filter button no longer carries `aria-expanded`: its `popovertarget` and its dialog give the open or closed state,
  which Firefox with NVDA then mostly reads as "collapsed" once the dialog is closed, where it read "expanded" (#1714). An application
  that styles `[aria-expanded="true"]` on the filter button selects `:has(+ [popover]:popover-open)` instead. The look
  is unchanged.

## 0.19.0

A minor release with two new public classes and one keyboard change. `sdt-control` (the cells of the selection column
and the details column) and `sdt-box` (the label around each selection box) are public classes now, nine in all: a rule
of yours may size those columns or style the box, and removing either class or moving it to another element is from
now on a breaking change. The table's scroll region is a Tab stop whenever the user can scroll it, on either axis: if
your application caps the region's height, Safari users now reach it with Tab, as Chromium and Firefox users already
did, and a region that scrolls nothing (as without the package stylesheet) is no longer a Tab stop. Under a reset such
as Tailwind's Preflight, four parts of the table now compute the same border style as without one; nothing changes on
screen.

### Minor Changes

- b580afb: `sdt-control` and `sdt-box` are public classes now, nine in all. `sdt-control` is on the header and body cells of the
  selection column and the details column, so `td.sdt-control, th.sdt-control { inline-size: 4rem }` sets their width
  while the columns are not resizable (with resizable columns the component pins both to its own width). `sdt-box` is the
  label around each selection box, the box's pointer target of at least 24 by 24 px; `.sdt-box > input` reaches the box.
  Removing either class or moving it to another element is now a breaking change. Nothing an application has written
  changes: both classes were already on those elements.

### Patch Changes

- 6ef4cbd: Some parts of the table now compute the same border style whether or not the page has a reset that gives every
  element a solid zero border, such as Tailwind's Preflight. Under such a reset, the column grips, the resize separators,
  the pager and the filter dialog's option boxes now compute `border-style: none`, as they already did without one, so
  they match the other parts of the table. Nothing changes on screen.
- b97dbbd: The table's scroll region is a Tab stop exactly while the user can scroll it, on either axis. If an application caps
  the region's height, its rows scroll vertically and the region is now a Tab stop, so keyboard users can reach and
  scroll it in Safari too. Before, it was a stop only while the table was wider than the region. A region that is no
  scroll container, as without the package stylesheet, is no longer a Tab stop when the table is wider than it.
- deef4f5: The reference for `createLocalSource`'s `rows` option no longer claims that the list is read again "before the page
  updates": Svelte runs the source's effects and the page's update in one flush, so no application can observe an order
  between them. The behaviour is unchanged: `rows` is read again whenever what it reads changes.

## 0.18.1

A patch release of fixes and corrections from a full review of the code base. The pager's page-size select is now at
least 24 px high in every engine (Safari drew it 23 px high, under the 24 px target size); a rule of yours that changes
its padding or border now sets `block-size` too, as its entry below says. The local data source reads a time after a
year or a year and month as a date; a starting `query` given to `createConnection` that is not an object now gets the
message "The query is not an object.", as `createConnectionRequest` gives; and the reference and the guides now say
exactly when requests are sent and values read again, with the connect-a-server guide's server load no longer passing an
error answer's rows and counts to the page.

### Patch Changes

- a045ee1: The local data source's `type: 'date'` now reads a time after a year or a year and month, as ECMAScript's date format
  allows (`'2024-02T10:00Z'` orders as 1 February 2024, 10:00 UTC); such text was ordered as empty before.
- 5128a7f: `createConnection` refuses an initial `query` that is not an object (such as `null`) with the same message
  `createConnectionRequest` throws for it, "The query is not an object.", instead of a message about its limit.
- 77e8726: The pager's page-size select is now at least 24 px high. In Safari it was drawn 23 px high, under the 24 px minimum of
  WCAG 2.5.8 (target size). Its height is the line, the padding and the border, or 24 px; a rule of yours that changes the
  select's padding or border sets `block-size` too (`block-size: auto` lets it grow), as docs/styling.md says.
- a60600c: Reference and guide corrections: `createConnection` names a write to `query` (one that changes it) among the calls that
  send a request and `answer` among the options read once; the `query` setter says that after unmount only a query that
  breaks its type is refused; `heading` renders after the "Skip past table" link; `cellBorders` draws its borders between
  the footer's cells too. The connect-a-server guide's `firstAnswer` no longer passes an error answer's rows and counts to
  the page, and the styling guide asks to check the muted marks against a surface your page paints on the header row.
- a045ee1: The reference and the local-rows guide now say when a table column's `value` is read again: at every change of the
  filters or the search while the global search or a text filter on that column reads it, once per row for each of the
  two; they said "at the next search" and "once per row".

## Earlier releases

The notes of 0.1.0 to 0.18.0 are on [the GitHub releases page](https://github.com/hniedner/sveltedt/releases).
