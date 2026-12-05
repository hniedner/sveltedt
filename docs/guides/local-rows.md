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
    locale: "en",
    query: { limit: 5 },
  });
</script>

<DataTable
  rows={source.table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={source.table.status}
  busy={source.table.busy}
  searchDelay={source.table.searchDelay}
  sort={source.table.sort}
  onsort={source.table.onsort}
  search={source.table.search}
  onsearch={source.table.onsearch}
  filters={source.table.filters}
  onfilter={source.table.onfilter}
  onclearfilter={source.table.onclearfilter}
  onclearfilters={source.table.onclearfilters}
  onreset={source.table.onreset}
/>
{#if source.pager}
  <Pagination
    offset={source.pager.offset}
    limit={source.pager.limit}
    total={source.pager.total}
    unfilteredTotal={source.pager.unfilteredTotal}
    onpage={source.pager.onpage}
    onsize={source.pager.onsize}
    label="Orders pages"
  />
{/if}
```

`createLocalSource`, from `@coding_doc/sveltedt/local`, takes:

- `rows`, a function that returns the list: it is called again whenever what it reads changes, so rows from a `load`
  function or a prop (`rows: () => data.rows`) update the table. A list changed in place is not seen: give a new list.
  The function must only read; setting state in it is reported as a failure to read the rows.
- `columns`, the column map: an entry for each column id that a sort, a filter or the search reads, each field
  optional. `value` gives the value to sort and search by (default: the row's property of that id; unlike the table
  column's `value`, it is the value, not the text the cell shows); `type` (`"number"`, `"date"` or `"string"`) reads
  values held as text; `sortValue` sorts by another value; `filterValue` gives the text that filters and the search
  match; `searchable: false` keeps the column out of the search.
- `locale`, the language whose collation orders text ("item2" before "item10", case ignored).
- `query`, the initial sort, filters, search, offset and page size (`limit`, required); `onerror`, optional.

The search follows DataTables' smart search: words in any order, quoted phrases, `!` to exclude a word, case and accents
ignored. The order and the search depart from DataTables where [departures](../departures.md) DEP-18 to DEP-21 say,
and the page that new rows leave where DEP-70 says. Every option is in the API reference: [the
wrapper](../api/local.md) and [the query function](../api/query.md).

A value is searched by its own text, not by the text its cell shows. A number shown formatted needs a `filterValue`
that gives the shown text, as the test site's local page does (`/local.html`):

```ts
const amount = (row: Item): string => row.amount.toFixed(2);
// The cell shows "12.50"; the number's own text is "12.5", so only with this a search for "12.50" finds the row
const columns = {
  amount: { filterValue: ({ row }: { row: Item }) => amount(row) },
};
```

Likewise a boolean shown as an icon or as "Yes" and "No" is found by "true" and "false" unless it gets a
`filterValue` or `searchable: false`, and a date is searched as `String(date)`, which depends on the time zone, so a
server and a browser in different zones can match different rows; a `filterValue` gives a fixed text.

**Rows that arrive later.** The source answers the rows it is given at once, so an empty list shows as an empty, ready
table. While your rows are on their way, pass `DataTable` the `status` `"loading"` in place of the source's, and leave
the pager out (until then it would read "Showing 0 to 0 of 0 rows"); when the rows never arrive, pass `"failed"`
(proved by LOCAL-43 of the [local data source's spec](../../spec/local.md)):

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
  rows={source.table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={fetched === "done" ? source.table.status : fetched}
  searchDelay={source.table.searchDelay}
  search={source.table.search}
  onsearch={source.table.onsearch}
/>
{#if fetched === "done" && source.pager}
  <Pagination
    offset={source.pager.offset}
    limit={source.pager.limit}
    total={source.pager.total}
    unfilteredTotal={source.pager.unfilteredTotal}
    onpage={source.pager.onpage}
    label="Orders pages"
  />
{/if}
```

Rows from a SvelteKit `load` function need none of this: the server-rendered page already holds them.

**Failures.** A sort the values cannot order, a filter on a column the map lacks, a `rows` function that throws or new
rows that fail go to `onerror`, or to the console without it. `onerror` is optional here and required in the connection
helper: a failure here comes from your page's own rows, column map or query, which the console shows while you develop
it, while the helper's come at run time from a network and a server your application must handle. A refused change (a
sort or a filter) leaves the table as it was and shows nothing, so give `onerror` when the page must tell the user. With
no page to show (a failure at creation, or new rows that fail), `status` is `"failed"` and the table shows its failed
notice, and `pager` is `undefined`, at any time; the connection helper's `pager` is `undefined` only before its first
answer, so a page that switches from one to the other keeps the `{#if source.pager}` around `Pagination`. The table
offers no "Try again": the source answers again when new rows arrive or a later change is answered.

**On a server.** The query function, `createLocalQuery` from `@coding_doc/sveltedt/query`, runs in plain Node with no
bundler and no Svelte: it takes the rows, the column map and the locale, and answers a query with one page and the
two counts the pager shows. The test site's route `/api/orders` answers the connection page with it. A search's cost
grows with the rows times the searchable cells times the words of the search text, and on a server the client chooses
that text. Measured in Node 26 on a laptop, with every word found in every row: 10,000 rows of 3 columns took 217 ms
for a search of 1,000 one-letter words (2 KB) and 828 ms for 4,000 (8 KB), and 100,000 rows took 16 seconds for
8,000 (16 KB), about 7 ns per row, cell and word. A server
route that passes a client's query to `createLocalQuery` caps the length of its search and filter texts first; the
table's own fields send at most 255 characters (`maxLength`). Reading those texts into words, and a text as a number,
takes time linear in their length; a sort that names a column twice, or a word too long to match (about 32,000
characters), is refused with an `Error` that holds none of the text.
