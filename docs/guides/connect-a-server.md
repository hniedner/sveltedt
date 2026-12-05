# Connect a server

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

The connection helper sends the table's requests in the form of DataTables' server-side processing, so a backend
that already answers DataTables keeps working. This page of the consumer project, `src/routes/connection/+page.svelte`,
loads its rows from a route of its own, five to a page, with the global search and a text filter on the Order column:

<!-- quick start: consumer/src/routes/connection/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      filter: { kind: "text" },
    },
  ];

  // The transport: the request goes to the route beside this page; a non-2xx answer or a body that is not JSON
  // rejects, and the table then shows its failed state.
  async function send({
    request,
    signal,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
  }): Promise<unknown> {
    const answer = await fetch(`/connection/orders?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  // Entry i of this list is the server's column i; `id` names the table column it serves.
  const connection = createConnection<Order>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "name", name: "name", id: "name" },
    ],
    query: { limit: 5 },
    onerror: (error) => console.error(error),
  });
</script>

<DataTable
  rows={connection.table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={connection.table.status}
  busy={connection.table.busy}
  search={connection.table.search}
  onsearch={connection.table.onsearch}
  filters={connection.table.filters}
  onfilter={connection.table.onfilter}
  onclearfilter={connection.table.onclearfilter}
  onclearfilters={connection.table.onclearfilters}
  onreset={connection.table.onreset}
  oncancel={connection.table.oncancel}
  onretry={connection.table.onretry}
/>
{#if connection.pager}
  <Pagination
    offset={connection.pager.offset}
    limit={connection.pager.limit}
    total={connection.pager.total}
    unfilteredTotal={connection.pager.unfilteredTotal}
    onpage={connection.pager.onpage}
    onsize={connection.pager.onsize}
    label="Orders pages"
  />
{/if}
```

The route, `src/routes/connection/orders/+server.ts`, stands in for your backend:

<!-- quick start: consumer/src/routes/connection/orders/+server.ts -->

```ts
// A DataTables server-side route over the 20 example orders: it reads the request the connection helper sends,
// matches the global search and the Order column's search as text that the name contains, ignoring case, and answers
// one page of the matching rows. Your route queries your own data store instead.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { orders } from "../../../lib/orders.ts";

// A whole number written in one to nine digits, as a number; undefined for anything else
function whole(text: string | null): number | undefined {
  return text !== null && /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

export const GET: RequestHandler = ({ url }) => {
  const query = url.searchParams;
  const draw = whole(query.get("draw"));
  const start = whole(query.get("start"));
  const length = whole(query.get("length"));
  // Refuse what the page never sends, a page of more than 100 rows included
  if (draw === undefined || start === undefined || !length || length > 100)
    error(400, "Invalid paging.");
  const search = (query.get("search[value]") ?? "").toLowerCase();
  const name = (query.get("columns[1][search][value]") ?? "").toLowerCase();
  const matching = orders.filter((order) => {
    const text = order.name.toLowerCase();
    return text.includes(search) && text.includes(name);
  });
  return json({
    draw,
    recordsTotal: orders.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
  });
};
```

The search goes out as `search[value]`, the Order column's filter as `columns[1][search][value]`, each as the text
the user applied; the page as `start` and `length`. The answer holds `draw` as sent, `recordsTotal` (all rows),
`recordsFiltered` (the rows that match) and `data` (the rows of the page).

Everything in the request comes from the browser, and anyone can send it by hand. When your route reads a database,
pass the search texts as bound parameters, never as part of the query's text; take a sort column by its index from a
list of columns your server holds, never by the name the request sends; never run a pattern the request sends (a
categorical filter sends one with `regex=true`) without a limit on its cost; cap the page size, as this route does at
100; and check access as on every other route of your app.

A server refuses what it cannot answer, such as an invalid page or a filter it does not accept, in one of two ways: with
an HTTP error status, as this route does, or with HTTP 200 and an answer whose `error` is set. The helper reports either
once to `onerror`, and the table shows its failed state with "Try again"; no text from the server is shown. For words of
your own, pass the text you choose as `messages.failed` of `DataTable`. To choose by the kind of failure, read it in
`onerror`: an answer with `error` arrives as an error whose `code` is the answer's `errorCode` when that is a string,
else `null`; an HTTP error arrives as what your `send` throws, so give that error what you need (this page's `send`
throws a plain `Error` that names the status). The full guide for server implementers is not written yet ([what SvelteDT
does not do yet](../not-yet.md)).
