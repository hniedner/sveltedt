# Connect a server

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

The connection helper sends the table's requests in the form of DataTables' server-side processing, so a backend
that already answers DataTables keeps working. A Python application can answer with
[datatables-backend](https://github.com/hniedner/datatables-backend) (before its 1.0): it answers these requests from
SQL or OpenSearch, includes a FastAPI dependency, and its tests read the requests the helper sends.

This page of the consumer project, `src/routes/connection/+page.svelte`, loads its rows from a route of its own, five
to a page, with the global search and a text filter on the Order column:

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
  {...connection.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Orders pages" />
{/if}
```

`{...connection.table}` passes the table every prop the helper holds for it, and `{...connection.pager}` the pager's.
Write the spread first: a prop after it overrides the helper's value, and the spread overrides a prop before it.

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
throws a plain `Error` that names the status). What each change asks of the server, answers that arrive out of order,
and "Cancel" and "Try again" are in [Answer the table from your own server](own-server.md).

## The first page from the server

With server rendering, the server can load the first page, so its HTML already shows rows and the browser sends no
request for them. This is DataTables' `deferLoading`, with the rows themselves instead of the HTML. The consumer
project's page `src/routes/first-page/+page.svelte` does it in three files. The column map and the query live in one
module that both the server load and the page import:

<!-- quick start: consumer/src/lib/first-page.ts -->

```ts
// The column map and the query the first-page page and its server load share, so the server fetches the page the
// helper would ask for. Entry i is the server's column i; `id` names the table column it serves.
import type {
  ConnectionColumn,
  ConnectionQuery,
} from "@coding_doc/sveltedt/connection";

export const map: ConnectionColumn[] = [
  { data: "id", name: "id" },
  { data: "name", name: "name", id: "name" },
];
export const query: ConnectionQuery = { limit: 5 };
```

The server load, `src/routes/first-page/+page.server.ts`, builds the request the helper would send for that query
with `createConnectionRequest`, sends it to the route, and returns the answer's fields the helper reads:

<!-- quick start: consumer/src/routes/first-page/+page.server.ts -->

```ts
// The first page, loaded on the server: the request the connection helper would send for the page's query, sent to
// the orders route; its answer goes to the page, which shows it without a request of its own.
import { error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => {
  const request = createConnectionRequest({ columns: map }, query);
  const answer = await fetch(`/connection/orders?${request}`);
  if (!answer.ok) error(502, "The orders route did not answer.");
  // What a load returns is written into the page's HTML: only the fields the helper reads, whether the answer
  // reports an error and its code, never the backend's text
  const body = (await answer.json()) as Record<string, unknown>;
  const { data, recordsTotal, recordsFiltered, errorCode } = body;
  return {
    answer: {
      data,
      recordsTotal,
      recordsFiltered,
      error: Boolean(body.error),
      errorCode: typeof errorCode === "string" ? errorCode : undefined,
    },
  };
};
```

`createConnectionRequest` takes the column map and `form` (the helper's whole options object will do) and returns the
request in that form, as `draw=1`; it throws, with the message `onerror` would get, when a field of the query breaks
its type or the query sorts or filters by a column id that no map entry serves, which SvelteKit answers as an error 500
unless your load catches it. When the query comes from the page's address, anyone with a link can cause that throw:
catch it and load the page without a first page, and the helper reports the same refusal in the browser. The request
is as untrusted as one from the browser: your backend checks it as the section above says. When your server reads its own data store instead of a DataTables backend, give the page the
same three fields, `data`, `recordsTotal` and `recordsFiltered`.

Everything a load returns is written into the page's HTML, where anyone can read it: return only those fields and
whether the answer reports an `error`, never the backend's error text, and rows holding only what the page may show.

The page is the connection page above, with the map and query imported and one more option, `answer: data.answer`.
The helper shows that answer from the start, in the server's HTML too, and sends nothing on mount; its first request,
on a page, sort, filter or search change, sends `draw=2`, as DataTables does after `deferLoading`. An `answer` the
helper cannot read, such as one with `error` set, is a failure like any other: the table starts in its failed state
with "Try again", and `onerror` is called once, in the browser.

## Reading and writing the query

`connection.query` is the current query, with every field given: `sort`, `filters`, `search`, `offset` and `limit`.
It is the same object until the query changes, so an effect that copies it somewhere (the address bar, a store) runs
once per change. Read it from `connection`, never destructured: it is a getter.

Writing `connection.query = { ... }` replaces the whole query. A field you leave out takes its default, not its
current value: change one field with `connection.query = { ...connection.query, offset: 20 }`. The helper sends one
request for the new query, aborting one still running. A query equal to the current one does nothing; `reload()`
sends the same query again. A query whose fields break its type, or that sorts or filters by a column the map does
not serve, is refused: `onerror` is called once, and nothing changes. The helper keeps the lists and objects you
give it, so replace them rather than change them in place.

A query read from the page's address is text anyone can put in a link. Build it field by field from what you parsed:
sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds and options
each column's filter has; a limit from your page sizes. Never pass parsed JSON through. The helper refuses a query
whose fields break its type, written or given as its `query` option, and `createConnectionRequest` throws for one; a
query of the right type that the table cannot show still makes it show its invalid-input alert, and your backend
checks every request in any case, as the section above says.

A write in the component's script, before mount, only sets the query: the mount sends it. With `answer` given, a
different query written there drops that first page, because it no longer answers the query; the table starts loading
and the mount sends the new query. Write a query that only the browser knows, such as one saved in `localStorage`, in
an `$effect`, so the server's HTML and the hydrated page agree; that write comes after the mount's own request, which
it aborts. A write in an `$effect` never makes that effect depend on the helper; read `connection.query` inside
`untrack` when the effect spreads it, or the effect runs again on each change the user makes. "Reset table" still
restores the sort of the query you created the helper with.
