# Rows the application holds

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

The local data source sorts, filters, searches and pages rows your page already holds, with the same
table and pager props as the connection helper and no request. This page of the consumer project,
`src/routes/local/+page.svelte`, shows the 20 example orders five to a page:

<!-- quick start: consumer/src/routes/local/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { orders } from "../../lib/orders.ts";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  // The rows the application holds, sorted, filtered, searched and paged in the browser, and on the server for the
  // first page. `rows` is read again when what it reads changes; here the list is fixed.
  const source = createLocalSource<Order>({
    rows: () => orders,
    columns: { name: {} },
    // The search matches each column's text as its `value` gives it for the cell
    tableColumns: columns,
    locale: "en",
    query: { limit: 5 },
  });
</script>

<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
{#if source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
```

`{...source.table}` passes the table every prop the source holds for it, and `{...source.pager}` the pager's. Write the
spread first: a prop after it overrides the source's value (as `status` does under "Rows that arrive later" below), and
the spread overrides a prop before it.

`createLocalSource`, from `@coding_doc/sveltedt/local`, takes:

- `rows`, a function that returns the list: it is called again whenever what it reads changes, so rows from a `load`
  function or a prop (`rows: () => data.rows`) update the table. A list changed in place is not seen: give a new list, with a new object for each row you changed
  (`rows.map((row) => (row.id === id ? { ...row, name } : row))`), as the table keeps the cells of a row object it has shown.
  The function must only read; setting state in it is reported as a failure to read the rows.
- `columns`, the column map: an entry for each column id that a sort, a filter or the search reads, each field
  optional. `value` gives the value to sort and search by (default: the row's property of that id; unlike the table
  column's `value`, it is the value, not the text the cell shows); `type` (`"number"`, `"date"` or `"string"`) reads
  values held as text; `sortValue` sorts by another value; `filterValue` gives the text that filters and the search
  match; `searchable: false` keeps the column out of the search.
- `tableColumns`, optional: the table's columns, passed as they are. The search and a text filter then match the
  text each column's `value` gives for the cell (see below).
- `maxTime`, optional: how long one query may take, in milliseconds. Past it the query ends with an `Error` that names
  the column at work, which goes to `onerror`, and the table shows that the data could not be loaded (see "Failures"
  below). Where that is the first sort, "Reset table" asks for the same sort again: give a higher limit, fewer rows or a
  start without the sort. By default a server, which renders
  the first page, has 10,000 and 0.1 for each row, and a browser no limit, as a slow phone may need long for a large
  table. Set one there too where strangers can store what the table shows, or their texts can hold each visitor's tab.
  What counts as a browser is a global `window`: a web worker has a server's limit, and a server that defines `window`
  has none, so set your own there.
- `locale`, the language whose collation orders text ("item2" before "item10", case ignored). Texts of more than
  1,000 characters are compared a piece at a time: where two are equal that far and a number with more than 40 digits, or
  a letter and its accent, stands across a cut, it can be ordered by its parts and not as one, and so can a number there
  where the two texts write an earlier part with another number of characters, as "007" and "7".
- `query`, the initial sort, filters, search, offset and page size (`limit`, required); `onerror`, optional.

The search follows DataTables' smart search: words in any order, quoted phrases, `!` to exclude a word of two or more
characters or of one symbol, such as `!$` (`!` with one letter or digit, such as `!5`, is ignored, as in DataTables),
case and accents ignored. A column's text filter reads its text the same way; one of marks alone, such as `"`, keeps the
rows that hold it. The filter's badge repeats the text as typed, even for `!draft`, which leaves rows out;
`messages.badgeText` words it otherwise. The
order and the search depart from DataTables where [departures](../departures.md) DEP-18 to DEP-21 say, and the page
that new rows leave where DEP-70 says. Every option is in the API reference: [the wrapper](../api/local.md) and [the
query function](../api/query.md).

With `tableColumns`, the search and a text filter match a column's text as its `value` gives it for the cell: its map
entry's `filterValue` if it has one, else the table column's `value`, else the value's own text; a `cell` snippet is not
read. A shown column with a `value` that the map does not name is searched too, but cannot be sorted or filtered; one
with only a `cell` is not searched. To keep a column the map does not name out of the search, leave it out of
`tableColumns`: a map entry `{ searchable: false }` for it would let a sort or a filter read it. A column filter with
options (categorical) still matches the value's own text, since its options hold your values. Give such a column no
`filterValue`, or options that hold the whole text it returns. Like the search it ignores
case and accents, so a ticked "us" also finds "US", and "straße" also "STRAẞE" (not "STRASSE"). A number shown "1,234.50" is then found by "1,234", not by "1234"; a
`filterValue` that returns both texts finds either. A table column's `value` must read only its row: one that reads
other state (a unit switch) is read again at the next change of the filters or the search, or at once if `rows` reads
that state too and returns a new list (`() => data.rows.slice()`).

Without `tableColumns`, a value is searched by its own text, not by the text its cell shows, and only the columns the
map names are searched (DEP-81). A list or an object, as JSON can hold one, is searched and sorted as `String(value)`
gives it, so an object as "[object Object]": where your rows hold them, let `value` or `filterValue` pick the part to
read. A list with more than 100 lists in one another has no text: its cell is empty, a search or a filter for a word
does not find it, and it is sorted as an empty list is. Do lists of your own go deeper? In this map,
`value: ({ row }) => JSON.stringify(row.data)` searches and sorts the column as JSON. Not for lists that strangers store:
in Node 20 to 24 `JSON.stringify` throws for one some thousand deep, and that row then [cannot be searched](#a-record-that-cannot-be-read). For those see
[what a request may cost](own-server.md#what-a-request-may-cost). In a column of `type: "number"` or `"date"` a value
that is none counts as empty, but a `bigint` in a column of dates cannot be read, as a function cannot, nor a `Date` in a column of numbers or strings; a number in a column of dates is a time in milliseconds, as `Date` reads one. A number shown formatted needs a `filterValue` that gives the shown text:

```ts
// Look at the value first: a row for which a `value` or `filterValue` throws cannot be searched
const amount = ({ amount }: Item): string =>
  typeof amount === "number" ? amount.toFixed(2) : "";
// The cell shows "12.50"; the number's own text is "12.5", so only with this a search for "12.50" finds the row
const columns = {
  amount: { filterValue: ({ row }: { row: Item }) => amount(row) },
};
```

Likewise a boolean shown as an icon or as "Yes" and "No" is found by "true" and "false" unless it gets a
`filterValue` or `searchable: false`, and a date is searched as `String(date)`, which depends on the time zone, so a
server and a browser in different zones can match different rows; a `filterValue` gives a fixed text.

**The same search on a server.** `createLocalQuery` takes `tableColumns` too, so a server that answers the table's
queries with it matches the rows the browser would. It needs only each column's `id` and `value`: keep those in a
plain module that both your page and your server import, and the `cell` snippets in the component. A client can
search, sort and filter by every column you declare there or in `columns`, and find out its values so, also where the
answer leaves the column out: declare only what the user may see ([When users may see different
rows](own-server.md#when-users-may-see-different-rows)).

**Rows that arrive later.** The source answers the rows it is given at once, so an empty list shows as an empty, ready
table. While your rows are on their way, pass `DataTable` the `status` `"loading"` in place of the source's, and leave
the pager out (until then it would read "Showing 0 to 0 of 0 rows"). An offset in the initial query, from a link to a
later page, is kept until the first rows arrive and starts the page there, or at the first page when they end before
it; an offset written meanwhile is kept the same way. When the rows never arrive, pass `"failed"`
(proved by LOCAL-43). The consumer project's page `src/routes/later/+page.svelte` fetches its rows from the
route `src/routes/orders.json/+server.ts`:

<!-- quick start: consumer/src/routes/later/+page.svelte -->

```svelte
<script lang="ts">
  import { onMount } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", value: ({ row }) => row.name },
  ];

  let orders = $state.raw<Order[]>([]);
  let fetched = $state<"loading" | "failed" | "done">("loading");
  onMount(() => {
    fetch("/orders.json")
      .then((answer) => {
        if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
        return answer.json();
      })
      .then((rows: Order[]) => {
        orders = rows;
        fetched = "done";
      })
      .catch((error: unknown) => {
        console.error(error);
        fetched = "failed";
      });
  });

  const source = createLocalSource<Order>({
    rows: () => orders,
    columns: { name: {} },
    locale: "en",
    query: { limit: 5 },
  });
</script>

<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={fetched === "done" ? source.table.status : fetched}
/>
{#if fetched === "done" && source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
```

Rows from a SvelteKit `load` function need none of this: the server-rendered page already holds them. It holds all of
them, with every field, also what the table does not show: return only the rows and fields this user may see, each
field a plain value ([`plainRows`](connect-a-server.md#the-first-page-from-the-server) does that), and, where users
may see different rows, call `setHeaders({ "cache-control": "private, no-store" })` in the load. New rows leave the
search, the filters and the sort as they are. If the user can change while the page stays, as with a sign-in form on
it, the next one would see what the one before searched and ticked: [load the page
afresh](own-server.md#when-the-user-changes-on-an-open-page).

**Rows that come in pieces.** A long list can take many requests, such as 3,000 rows in pieces of 100. You need not wait
for the last one: show the rows that are there, and let the user sort, search and page them meanwhile. The table
announces the first rows and each change the user makes, but not the pieces, as they change no query; leave `busy` out,
which would mark the usable table as busy. Three things are the page's to do. It says how many rows are there ("1,200 of
3,234 loaded"), and at the end, or where a piece fails, once more for a screen reader. It gives the table a text for a
search without a match, as only the rows that are there were searched. And it decides when later rows join: without a
sort they come at the end and move nothing; under a sort they can belong above the row somebody reads, so here the
pieces that come under a sort, but for the very first, wait until the user asks for them or all are there. At the end
the rows of a sorted table so move once, and the page says that all are loaded. This page of the consumer project,
`src/routes/pieces/+page.svelte`, does all three:

<!-- quick start: consumer/src/routes/pieces/+page.svelte -->

```svelte
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import type { LocalSource } from "@coding_doc/sveltedt/local";
  import type { Order } from "../../lib/orders.ts";
  import { Pieces, type Piece } from "../../lib/pieces.svelte.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  async function next(
    from: number,
    signal: AbortSignal,
  ): Promise<Piece<Order>> {
    const answer = await fetch(`/pieces/orders?from=${from}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  const pieces = new Pieces<Order>(next, () => source.query.sort.length > 0);
  const source: LocalSource<Order> = createLocalSource<Order>({
    rows: () => pieces.shown,
    columns: { name: {} },
    tableColumns: columns,
    locale: "en",
    query: { limit: 5 },
  });
  onMount(() => {
    void pieces.read();
    return () => pieces.stop();
  });

  const loaded = $derived(
    `${pieces.shown.length} of ${pieces.total} orders loaded`,
  );
  // Read out once, at the end or at a failure, and not for each piece. A failure of the first piece the table says itself
  const news = $derived(
    pieces.state === "done"
      ? `All ${pieces.shown.length} orders are loaded.`
      : pieces.state === "failed" && pieces.shown.length > 0
        ? `Loading stopped, ${loaded}.`
        : "",
  );
  // A button of the line can go while it has focus, by a press or as the last piece comes: focus then moves to the line
  let line: HTMLElement;
  $effect.pre(() => {
    void [pieces.waiting, pieces.state];
    const focused = document.activeElement;
    if (line?.contains(focused))
      void tick().then(() => {
        if (!focused?.isConnected) line?.focus();
      });
  });
</script>

<p bind:this={line} tabindex="-1">
  {#if pieces.shown.length > 0 && pieces.state !== "done"}
    {loaded}
    {#if pieces.waiting > 0}
      <button type="button" onclick={() => pieces.show()}>
        Show {pieces.waiting} more
      </button>
    {/if}
    {#if pieces.state === "failed"}
      <button type="button" onclick={() => void pieces.read()}>
        Load the rest
      </button>
    {/if}
  {/if}
</p>
<p role="status">{news}</p>
<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={pieces.shown.length > 0 || pieces.state === "done"
    ? source.table.status
    : pieces.state === "failed"
      ? "failed"
      : "loading"}
  onretry={pieces.state === "failed" ? () => void pieces.read() : undefined}
  messages={pieces.state === "done"
    ? {}
    : { noMatch: `No match in the ${loaded} so far.` }}
/>
{#if pieces.shown.length > 0 && source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
```

If your application is compiled with Svelte's `experimental.async`, the code that moves the focus to the line comes too
late: the button has gone by then, and a keyboard user starts again at the top of the page. Note the focused button in an
`onfocusin` of the line instead, and move the focus in an `$effect`, after `tick()`: only where that button has gone and
`document.activeElement` is the page's `body`, so that nobody who has moved on is called back.

The reading itself is a module to copy, `src/lib/pieces.svelte.ts`. It asks for one piece after the other, keeps what is
there when one fails and reads on from there, and drops a piece that is still on its way when the page is left or the
list begins anew (`restart`):

<!-- quick start: consumer/src/lib/pieces.svelte.ts -->

```ts
// A list of rows that comes in pieces until it is complete, for a table that sorts and searches it in the browser. The
// first rows show as soon as they are there. Without a sort, later ones join at the end and move none. While the table is
// sorted they can belong above the row being read, so they wait until the user asks for them, or until all are there:
// the rows then move once, instead of with every piece.
import { untrack } from "svelte";

export interface Piece<Row> {
  rows: Row[];
  // How many rows there are in all
  total: number;
}

export class Pieces<Row> {
  // The rows for the table, all that came, and how many there are in all: 0 before the first piece
  shown = $state.raw<Row[]>([]);
  #came = $state.raw<Row[]>([]);
  total = $state(0);
  state = $state<"reading" | "failed" | "done">("reading");
  readonly #next: (from: number, signal: AbortSignal) => Promise<Piece<Row>>;
  readonly #sorted: () => boolean;
  #running: AbortController | undefined;

  // `next` fetches the piece that starts at row `from`; `sorted` says whether the table is sorted
  constructor(
    next: (from: number, signal: AbortSignal) => Promise<Piece<Row>>,
    sorted: () => boolean,
  ) {
    this.#next = next;
    this.#sorted = sorted;
  }

  // How many rows came and wait
  get waiting(): number {
    return this.#came.length - this.shown.length;
  }

  show(): void {
    this.shown = this.#came;
  }

  // Reads on from the rows that are there: at the start, and after a failure. A piece still on its way is dropped
  read(): Promise<void> {
    // Untracked, so an effect that calls this does not run again with each piece
    return untrack(() => this.#read());
  }

  async #read(): Promise<void> {
    this.stop();
    const { signal } = (this.#running = new AbortController());
    this.state = "reading";
    try {
      do {
        const piece = await this.#next(this.#came.length, signal);
        if (signal.aborted) return;
        // Without rows before the end, or without the number of all, there would be no end to the asking
        if (!Number.isInteger(piece.total))
          throw new Error("A piece came without the number of all rows.");
        if (piece.rows.length === 0 && this.#came.length < piece.total)
          throw new Error("A piece came without rows.");
        this.#came = [...this.#came, ...piece.rows];
        this.total = piece.total;
        if (this.#came.length >= piece.total) this.state = "done";
        // The first rows show in any case: there is none yet that they could move
        if (this.state === "done" || this.shown.length === 0 || !this.#sorted())
          this.show();
      } while (this.state !== "done");
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.state = "failed";
    }
  }

  // Starts from nothing, for another list or a new one
  restart(): void {
    this.#came = [];
    this.shown = [];
    this.total = 0;
    void this.read();
  }

  // Ends the request that runs, as the page is left
  stop(): void {
    this.#running?.abort();
  }
}
```

Each request must give its rows in the same order and from the same state of the list, or a row can come twice and
another not at all; two rows with one id on one page show the table's alert. Can rows come or go while the pieces are
read? Then let each answer name the version of the list it was read from, and begin anew with `restart()` where it
differs from the last one: the number of rows alone does not show it. A selection keeps its rows by their ids, whichever
are there. If the list is so long that nobody waits for its end, let [a server](connect-a-server.md) sort and search it.

**How many rows.** 10,000 rows is the size the local source is budgeted for. With 10,000 rows of 16 columns in pages of
1000, on a standard 4-CPU GitHub runner in Chromium, CI's budget job holds the median of 30 presses, from the press to
the painted frame that shows the new rows, to 150 ms for a page change, 250 ms for a new sort and 200 ms for a new
filter; the measured medians were 87.65, 150.75 and 120.45 ms ([decision record
025](../decisions/025-recalibration-svelte-5-63.md)). 100,000 rows is beyond the recommended size: there the same
actions took 86.10, 344.15 and 168.30 ms, with no budget held. The sort is the first sort of a text column, which ranks
every row, and the filter the first filter of the page; a slower device takes longer.

**How much memory.** Beside your rows, the page and the query, the local source keeps only lists of 4-byte integers: one
rank per row for each column sorted so far, the sorted order and the positions of the rows that pass the filters. So
what it adds grows by at most 4 bytes per row times (the columns sorted so far + 2), however many sorts and filters have
run, beside a fixed part that does not grow with the rows (the page of 1,000, the query and the source's own objects;
about 0.35 MB for the test site's dataset below), and it keeps no copy of a row, a value or a text. CI's budget job
holds the growth per row between 10,000 and 100,000 rows to that in Chromium ([decision record
025](../decisions/025-recalibration-svelte-5-63.md)): in the table below, 0.52 MB at 10,000 rows and 2.09 MB at 100,000
rows are about 17 bytes more per row, under the limit of 20 (4 × (3 + 2)) for three sorted columns. For the test site's
dataset, 16 columns of short texts and numbers, after three sorted columns, two filters and twelve changes of them:

| Rows    | The rows' own memory | The rows as JSON | Cells     | Added by the source |
| ------- | -------------------- | ---------------- | --------- | ------------------- |
| 10,000  | 4.14 MB              | 3.24 MB          | 160,000   | 0.52 MB             |
| 100,000 | 40.63 MB             | 32.52 MB         | 1,600,000 | 2.09 MB             |

The first sort of a column at 100,000 rows allocates up to about 70 MB while it ranks the rows (53.4 MB for Name, 69.5
MB for Start, a date written as text), which the browser collects afterwards. That is in a page built with Vite 8.4.6;
built with Vite 8.4.4 it was up to about 13 MB, and the sort took as long. These figures are for that dataset: your own
rows' size as JSON is a guide to theirs, not a limit.

**Reading and writing the query.** `source.query` is the query held, with every field given: `sort`, `filters`,
`search`, `offset` and `limit`. It is the same object until the query changes, so an effect that copies it somewhere
(the address bar, a store) runs once per change. Read it from `source`, never destructured: it is a getter. Writing
`source.query = { ... }` replaces the whole query: a field you leave out takes its default, so change one field with
`source.query = { ...source.query, offset: 20 }`. The source answers it at once, also in the component's script and
during a server render. An offset at or past the total starts at the first page, as at creation; the connection helper
keeps a written offset as given, because only its server knows the total. A query equal to the one held does nothing.
A query the rows cannot answer (a column the map lacks, a function of yours that throws for every row) goes to `onerror` and is held: the table shows that the data could not be loaded, until a later query or new rows
can be answered. So look at `source.table.status` before you copy the query into the page's address. A query that breaks
its type goes to `onerror` too and changes nothing. A query read from the page's address is text anyone can put in a
link: build it field by field from the table's columns and page sizes, never pass parsed JSON through. A write in an
`$effect` never makes that effect depend on the source; read `source.query` inside `untrack` when the effect spreads it.
Nor does an intent such as `source.table.onsearch` called in one; `source.pager` is a value of the source, so read it
inside `untrack` too. "Reset table" restores the sort of the query you created the source with, or none if that sort
breaks its type; a sort of its type that the rows cannot answer (a column the map lacks, a column in which no value can be ordered) is restored and refused again.

### A record that cannot be read

One bad record does not stop a search, a filter or a sort. Your `filterValue`, `sortValue` or `value` may throw for a row,
or give a value that cannot be searched or ordered, such as a function. The other rows are then searched, filtered and
sorted as ever, and the row in question **stays in the result, because nobody can say whether it matches**:

- It stands before all others, in ascending and in descending order, so it is on the first page.
- A line right under it says "The row above could not be read for this search, filter or sort."
  (`messages.unreadableRow`). The table takes that from `isUnreadable`, which `{...source.table}` gives it.
- It leaves the result only where something else excludes it for certain: another filter, or an excluded word
  (`!withdrawn`) in one of its other cells. With every word of a search in its other cells it is an ordinary match.
- `onerror` gets one `Error` for each list of rows and column, which names the function and the row's place in the list
  (the first is 0), never its value. Without `onerror` the console gets that sentence.

Where a column can be read in no row at all, the function is at fault and not a record: the search, filter or sort is
refused, as below. `createLocalQuery`, which a server uses, refuses it for a single row already: a server should not
send a row without saying that nobody checked it.

**Failures.** A sort by a column in which no value can be ordered, a filter on a column the map lacks, a `rows` function that throws or new
rows that fail go to `onerror`, or to the console without it. `onerror` is optional here and required in the connection
helper: a failure here comes from your page's own rows, column map or query, which the console shows while you develop
it, while the helper's come at run time from a network and a server your application must handle. With any of them
`status` is `"failed"`: the table shows "The data could not be loaded." and no rows, as the rows from before would pass
for the result, and `pager` is `undefined`, at any time. The search field, the filters and the sort marks show what was
asked for, so the user can change it or press "Reset table" (give the table `onreset`, as `{...source.table}` does). The
sentence is `messages.failed`, which you can reword, for example "This search could not be done." Only a page or page
size that the pager's numbers do not allow, and a query of the wrong type that your code writes, leave the table as it
was. The connection helper's `pager` is `undefined` only before its first answer, so a page that switches from one to
the other keeps the `{#if source.pager}` around `Pagination`. The table offers no "Try again": the source answers again
when new rows arrive or a later change is answered.

**On a server.** The query function, `createLocalQuery` from `@coding_doc/sveltedt/query`, runs in plain Node with no
bundler and no Svelte: it takes the rows, the column map, the locale, `tableColumns` and `maxTime`, and answers a query with one
page and the two counts the pager shows. The test site's route `/api/orders` answers the connection page with it. A
search's cost grows with the rows times the searchable cells times the words of the search text, and on a server the
client chooses that text. Since 1.4.2 a search or a text filter has at most 255 words, or it is refused; excluded words
are looked for together, and selected values are looked up. A word that every row holds is still looked for in every
row: 85 such words (267 bytes), in the last of 20 columns of 100 characters, 10,000 rows, took about 1 to 2 s in Node 26
on a busy laptop, and 255 of them 4 s; 255 excluded words took less than 0.1 s (0.5 s over Korean cells of 100
characters). The time grows with the rows, the searchable columns and the length of the cells, and one such request
stops all others, as the function does not wait for anything. For more rows than a few thousand, let a database answer,
or run the function in a worker and limit how many requests a user has at once. In the worst case the time grows with
the length of a word as well (a word of 255 characters that almost fits everywhere in a cell of 2,000 times the same
letter: about 0.07 ms). Each cell with other letters than plain ASCII is first freed of its accents, once for each text
filter and once for the search: about 0.03 ms for 2,000 characters of French, 0.13 ms of Vietnamese and as much
with 30 marks on each letter. These add up: over 10,000 rows of 20 columns whose texts all have 30 marks on each letter,
a request of 718 bytes, a word in the search and in each of 20 text filters, took 1 to 2 s in Node 26 and up to 4 s in
Node 20 to 24, which are slower over marks. Limit the marks or the length of what users store in such columns. A sort takes a
time for each column sorted by, and longer where texts start alike: 10,000 rows that share their first 250 digits took
about 1 s, and texts of 250 characters that someone stored to fit, with marks of several scripts, more than 2 minutes.
So sort such a column by the beginning of its texts without their marks:
`sortValue: ({ row }) => text(row.note).slice(0, 20).replace(/\p{M}/gu, "")`, where `text` gives "" for what is no
string ([what a request may cost](own-server.md#what-a-request-may-cost)). The slowest such texts we found then took
about half a second; the beginning alone, with its marks, still took 6 s. Rows alike that far keep the order of your
list, reversed in a descending sort, and what is written as a mark of its own, as the vowel signs of Hindi and Thai are,
does not count in the order. In Firefox a text that holds a mark on every letter is slow to sort (1,000 rows of 1,000
such characters: about 2 s). A server route that passes a client's query to `createLocalQuery` first caps the size of
the request, the page size, the number of columns sorted by and of columns filtered, the length and the words of its
search and filter texts, and the number and the length of the selected values (the function below), and declares no
column of long texts (`searchable: false` keeps it out of the search alone, not out of a filter sent by hand); the
table's own fields send at most 255 characters by default (`maxLength`). Reading those texts into words, and a text as a number,
takes time linear in their length; a sort that names a column twice, or a word or selected value too long to match
(about 32,000 characters in V8, the engine of Node and Chrome), is refused with an `Error` that holds none of the text,
and a column id the map lacks is named by its length alone when it has more than 64 characters, else with its control,
format and separator characters escaped, so it cannot split a log line or reorder its text with a bidi control. The
connection helper names an id the same way. The message is plain text: a page that shows it escapes it as any text,
never as HTML. What the query alone makes the function refuse (its shape, a column id the map lacks, a filter of neither
kind, a text of more than 255 words, a word too long for the host to match) is an `Error` named `QueryRefusal`, which
`isQueryRefusal` from the same module recognises: a route answers it with HTTP 400. Anything else it throws (a value no
sort orders, a column function that throws, a query past `maxTime`, a bad option) is a fault of the server's own rows or map: let it reach the
log and answer HTTP 500, as the guide [Answer the table from your own server](own-server.md) does.

A route that anyone can call refuses such a query before it is answered, with HTTP 400. Set the numbers to what your page
offers:

```ts
// Whether a client's query asks for more work than a person at the page does. It takes a query whose shape is checked;
// `readQuery` of the guide on your own server takes any body
const tooMuch = ({ limit, sort, search, filters }: DataTableQuery): boolean => {
  const states = Object.values(filters ?? {});
  const texts = [
    search ?? "",
    ...states.map((state) => (state.kind === "text" ? state.text : "")),
  ];
  const selected = states.map((state) =>
    state.kind === "text" ? [] : state.selected,
  );
  return (
    limit > 100 ||
    (sort?.length ?? 0) > 2 ||
    states.length > 8 ||
    selected.some((values) => values.length > 100) ||
    [...texts, ...selected.flat()].some((text) => [...text].length > 255) ||
    texts.reduce((sum, text) => sum + wordsIn(text), 0) > 16
  );
};
// The words of a text as the search reads them: a phrase in quotes is one, a line break is a space, and the same word
// again is none
const wordsIn = (text: string): number =>
  new Set(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\r\n\u2028\u2029]/g, " ")
      .match(/!?["“][^"”]+["”]|[^ ]+/g),
  ).size;
```

The table's own field takes more than 16 words, up to 128 in 255 characters: who pastes that many sees that the data
could not be loaded. The words of the search and of all text filters count together; a phrase in quotes is one, and the
same word again in a text none. Allow more if your users do so and your rows are few.

It throws a `TypeError` for a query whose shape is not checked, such as a selected value that is a number: `readQuery`
of the guide [Answer the table from your own server](own-server.md) has the same limits for a request's body, whatever
it holds. Refuse a body over 32,000 bytes too, as that guide does.

**What these limits leave.** They end no long query, they bound it. The slowest we built within them, over 10,000 rows
of 20 columns, are a sort of texts stored to fit (below) and a search of 16 words that every row holds in its last
column. Over cells of 255 letters the search took 0.5 to 0.7 s of processor time with plain Latin letters and 2 s with
Cyrillic ones; with texts that someone stored to fit, full of words that almost match, 3 to 4.5 s in Cyrillic or Greek,
10 s in Korean and 14 s in musical signs, and with 30 marks on each letter 3 s, in Node 20 to 24 up to 5 s (Node 26 on a
laptop; on a busy machine the user waits several times as long). A selected value in each of 8 columns whose texts, 255 letters like `aßaß`, someone stored to
fit took 0.8 s (with many marks 1 s, in Node 20 to 24 2 s). A sort took 1 s for each column whose texts share their
first 250 digits, and more than 2 minutes for each whose texts of 250 characters were stored to fit, with marks of
several scripts: on a server `maxTime` stops it after 11 s. The size of a body costs next to nothing by itself: `readQuery` read 32,000 bytes in under 1 ms. So
limit the length of what users store in a column that can be sorted or searched, sort long texts by their beginning
without its marks (`sortValue`, as above), let the search read only theirs (`filterValue`; with the first 50 characters
of 19 of the 20 columns the slowest took 2 to 4 s), and limit how many requests one user or
address may have at once, in your server or the proxy before it.
