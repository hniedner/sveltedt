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
// matches the global search and the Order column's search as text that the name contains, ignoring case, sorts by the
// name when the first order entry names its column, and answers one page of the matching rows. Your route queries your
// own data store instead.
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
  if (query.get("order[0][column]") === "1") {
    const sign = query.get("order[0][dir]") === "desc" ? -1 : 1;
    matching.sort((a, b) => sign * a.name.localeCompare(b.name, "en"));
  }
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
with `createConnectionRequest` and passes it to `firstAnswer`, which sends it to the route and returns the answer's
fields the helper reads:

<!-- quick start: consumer/src/routes/first-page/+page.server.ts -->

```ts
// The first page, loaded on the server: the request the connection helper would send for the page's query, answered
// by the orders route; its answer goes to the page, which shows it without a request of its own. When the route
// fails, the page gets no answer and asks for the first page itself.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { firstAnswer } from "../../lib/first-answer.ts";
import { map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => ({
  answer: await firstAnswer(
    fetch,
    createConnectionRequest({ columns: map }, query),
  ),
});
```

`firstAnswer`, in `src/lib/first-answer.ts`, decides what reaches the page and what happens when the route fails:

<!-- quick start: consumer/src/lib/first-answer.ts -->

```ts
// The first page for a server load: the orders route's answer to the request, as the fields the connection helper
// reads. When the route fails, one line goes to the server's log and the load gets no answer, so the page asks for its
// first page in the browser and the table shows its own failed state, with "Try again", if that fails too. The line
// names the kind of failure, never the answer's body: a backend's error text can carry its internals.
export async function firstAnswer(
  fetch: typeof globalThis.fetch,
  request: URLSearchParams,
) {
  const fail = (why: string): undefined => {
    console.error(`The first page was not loaded: ${why}.`);
    return undefined;
  };
  let text: string;
  try {
    const answer = await fetch(`/connection/orders?${request}`);
    if (!answer.ok) return fail(`the orders route answered ${answer.status}`);
    text = await answer.text();
  } catch (e) {
    // The name and the system's code only: a fetch error's message can repeat the whole address, a token included
    const name = e instanceof Error ? e.name : typeof e;
    const code: unknown =
      e instanceof Error
        ? (e.cause as { code?: unknown } | undefined)?.code
        : undefined;
    return fail(
      `the request to the orders route failed (${name}${typeof code === "string" ? ` ${code}` : ""})`,
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // The parser's message quotes the body, so it is left out
    return fail("the orders route's answer is not JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return fail("the orders route's answer is not an object");
  const { data, recordsTotal, recordsFiltered, error, errorCode } =
    body as Record<string, unknown>;
  // An answer that reports an error is the backend's own failure: the page shows it, with "Try again"
  if (error)
    console.error("The first page is an error answer of the orders route.");
  // One that is no page (a list of rows and two counts) is malformed: the browser asks for the first page itself
  else if (
    !Array.isArray(data) ||
    !isCount(recordsTotal) ||
    !isCount(recordsFiltered)
  )
    return fail("the orders route's answer is not a page of rows");
  // What a load returns is written into the page's HTML: only the fields the helper reads, whether the answer
  // reports an error and its code, never the backend's text
  return {
    data,
    recordsTotal,
    recordsFiltered,
    error: Boolean(error),
    errorCode: typeof errorCode === "string" ? errorCode : undefined,
  };
}

// A count as the helper reads one: a whole number, 0 or more, or its digits as text
const isCount = (value: unknown): boolean => {
  const count =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
};
```

When the route answers an error status, a body that is not JSON, not an object or no page of rows, or the request
itself fails, `firstAnswer` writes one line to the server's log and the page gets no `answer`: the helper then asks for
the first page in the browser, so a passing fault still shows rows, and a lasting one shows the table's failed state
with "Try again", as any failed request does. An answer that reports an `error` is the backend's own failure: it goes
to the page, which starts failed with "Try again", and the log gets one line saying so. No line holds the body, an
error answer's text, or a fetch error's message, which can repeat the whole address, a token included.

`createConnectionRequest` takes the column map and `form` (the helper's whole options object will do) and returns the
request in that form, as `draw=1`; it throws, with the message `onerror` would get, when a field of the query breaks
its type or the query sorts or filters by a column id that no map entry serves, which SvelteKit answers as an error 500
unless your load catches it. When the query comes from the page's address, anyone with a link can cause that throw:
catch it and load the page without a first page, and the helper reports the same refusal in the browser. The request
is as untrusted as one from the browser: your backend checks it as the section above says. When your server reads its
own data store instead of a DataTables backend, give the page the same three fields, `data`, `recordsTotal` and
`recordsFiltered`.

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

## Keeping the query in the address

The consumer project's page `src/routes/url-query/+page.svelte` keeps the query in the page's address, so a link or a
reload shows the same page of rows, and Back and Forward step through the pages the reader saw. One module writes the
query as the address's parameters and reads it back:

<!-- quick start: consumer/src/lib/url-query.ts -->

```ts
// The address page's query in the page's address, and back: the column map its server load and page share, and
// `parse` and `format`. The address is text anyone can put in a link, so `parse` builds the query field by field and a
// value the page could not have written gives that field's default. `format` writes every field the page's table can
// change, so `parse(format(query))` is the same query: a field it dropped would be lost on the next page press.
import type {
  ConnectionColumn,
  ConnectionQuery,
} from "@coding_doc/sveltedt/connection";

export const map: ConnectionColumn[] = [
  { data: "id", name: "id" },
  { data: "name", name: "name", id: "name" },
];

// The page size; the page offers no other, so the address does not carry it
export const LIMIT = 5;

// What `parse` reads: the address's parameters, `page.url.searchParams` among them (read-only there)
type Params = Pick<URLSearchParams, "get">;

// The longest text the table's filter and search fields accept, in code points (its `maxLength` default)
const MAX = 255;

// The text at `key`, or "" when it is absent or longer than the table accepts
function text(params: Params, key: string): string {
  const value = params.get(key) ?? "";
  return [...value].length > MAX ? "" : value;
}

export function parse(params: Params): ConnectionQuery {
  const sort = params.get("sort");
  const name = text(params, "name");
  const offset = params.get("offset") ?? "";
  return {
    sort:
      sort === "name" || sort === "-name"
        ? [{ id: "name", direction: sort === "name" ? "asc" : "desc" }]
        : [],
    filters: name === "" ? {} : { name: { kind: "text", text: name } },
    search: text(params, "search"),
    offset: /^\d{1,9}$/.test(offset) ? Number(offset) : 0,
    limit: LIMIT,
  };
}

export function format(query: ConnectionQuery): string {
  const params = new URLSearchParams();
  const lead = query.sort?.[0];
  if (lead) params.set("sort", lead.direction === "desc" ? "-name" : "name");
  const name = query.filters?.name;
  if (name?.kind === "text" && name.text !== "") params.set("name", name.text);
  if (query.search) params.set("search", query.search);
  if (query.offset) params.set("offset", String(query.offset));
  return params.toString();
}
```

`format` must write every field the table can change: a field it drops is lost on the next page press, because the
page writes the address's query back to the helper. `parse` reads the address as untrusted text and builds the query
field by field, as the section above asks, so the query it gives is one the helper accepts.

The server load, `src/routes/url-query/+page.server.ts`, is the first-page load with one change: it takes `url` and
`untrack` from the load's event and builds the request for `untrack(() => parse(url.searchParams))` instead of a fixed
query, with the `map` of this module. Reading every field inside the callback matters: SvelteKit's `url` tracks each
read, so a read outside it would run the load again, with a request for the page's data, on each page press, and the
helper already asks for that page itself. The page:

<!-- quick start: consumer/src/routes/url-query/+page.svelte -->

```svelte
<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { format, map, parse } from "../../lib/url-query.ts";
  import type { Order } from "../../lib/orders.ts";
  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
  ];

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

  // The helper starts with the address's query and the first page the server loaded for it
  const connection = createConnection<Order>({
    send,
    columns: map,
    query: parse(page.url.searchParams),
    answer: data.answer,
    onerror: (error) => console.error(error),
  });

  // The address to the helper: on Back and Forward, the query of the address reached. After the page's own
  // navigation the query is the helper's own, and an equal query does nothing.
  $effect(() => {
    const query = parse(page.url.searchParams);
    untrack(() => (connection.query = query));
  });

  // The helper to the address: compared as `format` writes them, so an address written otherwise (`+` or `%20`,
  // other keys) is not rewritten while it holds the same query. A search replaces the history entry rather than
  // add one per word; `reset: false` keeps focus and scroll where they are.
  $effect(() => {
    const query = connection.query;
    untrack(() => {
      const shown = parse(page.url.searchParams);
      const next = format(query);
      if (next === format(shown)) return;
      void goto(next === "" ? page.url.pathname : `?${next}`, {
        reset: false,
        replace: query.search !== shown.search,
      });
    });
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

Two effects keep the two in step. The first writes the address's query to the helper, which on Back and Forward asks for
that page; after the page's own navigation the query is the helper's own, and an equal query does nothing. The second
writes the helper's query to the address with `goto`. It compares the two as `format` writes them, not as text: an
address that writes a space as `%20`, or carries a key of its own, is not rewritten while it holds the same query; the
page's next change of the query writes the address as `format` does, without those keys. `reset: false` keeps focus on
the control the reader pressed and the page where it was scrolled. A changed search replaces the history entry, so Back
does not step through each word typed; any other change adds one.
