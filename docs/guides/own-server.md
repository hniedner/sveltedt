# Answer the table from your own server

`DataTable` never sorts, filters, searches or pages its rows: it shows the rows it is given and reports each change
the user asks for. The [connection helper](connect-a-server.md) answers those requests with DataTables' server-side
protocol, and the [local data source](local-rows.md) answers them in the browser. This guide is for a page that
answers them itself: a server of your own with its own request format, or a transport the helper does not speak (a
WebSocket, a GraphQL client, a worker). It covers what each change asks of the server, how answers that arrive late
are dropped, and how "Cancel" and "Try again" work with your own transport.

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

## The query each change sets

A change the user makes is a call of one of the table's or the pager's callbacks. Hold one query of the
`DataTableQuery` shape, set it at once from the callback, and ask your server for it:

- `sort`: the order, the lead column first; each entry is `{ id, direction }`, the column's id and `"asc"` or
  `"desc"`. `[]` is no order: the server's own. `onsort` gives the whole next order.
- `filters`: the applied filter of each column, by column id. A text filter is `{ kind: "text", text }`, the text
  typed without leading and trailing white space (what it matches, such as "contains, ignoring case", is your
  server's choice); a categorical filter is
  `{ kind: "categorical", selected }`, the values of the selected options, where `""` stands for the option for "no
  value" (`emptyOption`). A column with nothing applied has no key. `onfilters` gives the whole next record.
- `search`: the global search text, without leading and trailing white space; `""` is none. `onsearch` gives it.
- `offset`: where the page starts, a zero-based row index: the third page of 10 rows starts at 20. `onpage` of
  `Pagination` gives it.
- `limit`: the page size. `onsize` gives it, when `Pagination` offers `sizes`.

A sort, a filter or a search goes back to the first page (offset 0): the page shown may not exist after it. A new page
size keeps the first row shown on its page: the offset becomes `Math.floor(offset / limit) * limit` with the new
`limit`. "Reset table" (`onreset`) restores the initial order, no filters, an empty search and offset 0, and keeps the
page size: the user's reading preference is no narrowing. Pass `sort`, `filters` and `search` back to `DataTable`,
and `offset` and `limit` to `Pagination`, from the query you set, so the marks and boxes show what was asked even
before the answer.

The answer gives the rows of the page, which go to `rows`, and two counts for the pager: `total`, the rows that match
the filters and the search, and `unfilteredTotal`, all rows, which the information line names while they differ.

The connection helper sends the same query in DataTables' request: `start` and `length` for the offset and the
limit, `order[i]` for each sort entry, `columns[i][search][value]` for each column's filter (a categorical one as an
anchored pattern of the selected values) and `search[value]` for the search. Its guide states
[each pair and the answers it takes](connect-a-server.md#the-request-and-the-answer).

## The page

This page of the consumer project, `src/routes/transport/+page.svelte`, wires the table and the pager to a route of
its own with no helper. It posts the whole query as JSON:

<!-- quick start: consumer/src/routes/transport/+page.svelte -->

```svelte
<script lang="ts">
  import { onMount } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableQuery,
    DataTableStatus,
  } from "@coding_doc/sveltedt";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  // What "Reset table" restores; it keeps the page size
  const initial = { sort: [], filters: {}, search: "", offset: 0 };

  // The query the table and the pager show: set at once by each intent
  let query: Required<DataTableQuery> = $state.raw({ ...initial, limit: 5 });
  // The query of the answer on screen; undefined before the first answer and after a failure
  let answered: Required<DataTableQuery> | undefined;
  let page = $state.raw({ rows: [] as Order[], total: 0, unfilteredTotal: 0 });
  let status: DataTableStatus = $state("loading");
  let busy = $state(false);
  // The request that runs, if one does
  let running: AbortController | undefined;

  // An answer the table and the pager can show: a list of rows and the two counts
  function isPage(answer: unknown): answer is typeof page {
    const { rows, total, unfilteredTotal } = (answer ?? {}) as Partial<
      typeof page
    >;
    return (
      Array.isArray(rows) &&
      Number.isSafeInteger(total) &&
      Number.isSafeInteger(unfilteredTotal)
    );
  }

  // Sets the query and asks the route for its page. A request a later one supersedes, or that is cancelled, is
  // aborted; its answer or its rejection, whenever it comes, changes nothing.
  async function load(next: Required<DataTableQuery>): Promise<void> {
    running?.abort();
    const request = new AbortController();
    running = request;
    query = next;
    // Rows on screen stay while the next page loads; with none, the table shows that it is loading
    if (answered) busy = true;
    else status = "loading";
    try {
      const response = await fetch("/transport/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
        signal: request.signal,
      });
      if (!response.ok)
        throw new Error(`The route answered ${response.status}.`);
      const answer: unknown = await response.json();
      if (request.signal.aborted) return;
      if (!isPage(answer)) throw new Error("The route's answer is no page.");
      page = answer;
      answered = next;
      status = "ready";
    } catch (error) {
      if (request.signal.aborted) return;
      // A refusal, an answer that is no page or a network error: the table shows its failed state and "Try again"
      console.error(error);
      answered = undefined;
      status = "failed";
    }
    running = undefined;
    busy = false;
  }

  // "Cancel": stop the request; with rows on screen, return to the query they answer, else show the stopped state
  function cancel(): void {
    if (!running) return;
    running.abort();
    running = undefined;
    busy = false;
    if (answered) query = answered;
    else status = "stopped";
  }

  onMount(() => {
    void load(query);
    return () => running?.abort();
  });
</script>

<DataTable
  rows={page.rows}
  {columns}
  getRowId={({ row }) => row.id}
  {status}
  {busy}
  sort={query.sort}
  onsort={(sort) => load({ ...query, sort, offset: 0 })}
  search={query.search}
  onsearch={(search) => load({ ...query, search, offset: 0 })}
  onreset={() => load({ ...initial, limit: query.limit })}
  oncancel={cancel}
  onretry={() => load(query)}
  caption="Orders"
  regionLabel="Orders"
/>
{#if status === "ready"}
  <Pagination
    offset={query.offset}
    limit={query.limit}
    total={page.total}
    unfilteredTotal={page.unfilteredTotal}
    onpage={(offset) => load({ ...query, offset })}
    label="Orders pages"
  />
{/if}
```

**Answers out of order.** A request can be answered after a later one: a slow sort answered after the search the user
typed next would show rows that match neither the marks nor the boxes on screen. Each request has its own
`AbortController`: a new request aborts the one that runs, and an answer or a rejection is dropped once its signal is
aborted, wherever it arrives. A transport that cannot abort (a message over a socket) numbers its requests and drops
an answer whose number is not the latest.

**`status` and `busy`.** While rows are on screen, the next request runs as `busy` true with those rows kept, so they
stay readable; with none (the first load, or after a failure, whose rows the failed state does not show), as `status`
`"loading"`. An answer sets `"ready"` and clears `busy`. After a second of either, the table shows a progress
indicator, and after 6 seconds it adds that the load is still running.

**A refusal.** A request your server refuses (here an HTTP error), an answer that is no page (the page checks for the
rows and the two counts before it shows them) and a network error show the failed state: `status` `"failed"` and
`busy` false. The table shows its failed message and no text from the server; for
words of your own, pass `messages.failed`. The page logs the error, as an application would report it.

**Cancel.** "Cancel" shows beside the still-loading text, so after 6 seconds of a load or of a `busy` refresh, while
`oncancel` is passed. On a press, abort the request that runs; its late answer is then dropped, as above. With an
answer on screen (an answer of 0 rows included), clear `busy` and return the query to the one that answer was asked
with, sending nothing: the marks, the boxes and the pager then match the rows again. With none (a first load, or
after a failure), set `status` to `"stopped"`, which shows "Loading stopped", and keep the query. A press after the
answer has arrived changes nothing.

**Try again.** "Try again" shows in the stopped and the failed state while `onretry` is passed; send the current query
again. Pass `onretry` only if you act on it, as a button that does nothing misleads. The connection helper's
`table.onretry` always sends the query again; to hide "Try again" with the helper, pass `onretry={undefined}` after
the spread: a prop after `{...connection.table}` overrides it.

The helper does all of this itself; its tests named CONN-22, CONN-30 and CONN-33 to CONN-35 hold these rules (search
the repository for an id to find them; the sentence each id stood for is in the retired spec files, [as they were last
held](https://github.com/hniedner/sveltedt/tree/2d664e77e093aa25ce6dd16c38570898d83987a0/spec)).

## The route

The page's route, `src/routes/transport/orders/+server.ts`, answers the query with the local data source's query
function, `createLocalQuery` from `@coding_doc/sveltedt/query`, the same function that answers the test site's
`/api/orders`. It stands in for your data store; a route over a database translates the same query into its query
language:

<!-- quick start: consumer/src/routes/transport/orders/+server.ts -->

```ts
// The route the transport page posts its query to: it answers with the local data source's query function over the
// 20 example orders, the function the test site's server answers with. Your route queries your own data store
// instead, from the same query.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import type { DataTableQuery } from "@coding_doc/sveltedt";
import { createLocalQuery, isQueryRefusal } from "@coding_doc/sveltedt/query";
import { orders } from "../../../lib/orders.ts";

const answer = createLocalQuery({
  rows: orders,
  columns: { name: {} },
  locale: "en",
});

// The body as JSON; undefined for a body that is not
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const POST: RequestHandler = async ({ request }) => {
  // Cap first what a query's cost grows with. The body's declared length, before it is read: a browser sends it,
  // the server reads no more, and 2,000 bytes hold any query this page sends. Then the page size.
  const length = request.headers.get("content-length");
  if (length === null || !(Number(length) <= 2000))
    error(400, "Invalid query.");
  const query = parse(await request.text());
  const limit = (query as { limit?: unknown } | null | undefined)?.limit;
  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    error(400, "Invalid query.");
  // The query function checks the rest of the query (its shape, the directions, the column ids) and throws a
  // QueryRefusal on what it cannot answer: HTTP 400. Anything else it throws is a fault of the server's own rows, map
  // or host: rethrown, so SvelteKit logs it and answers HTTP 500. A route over a database checks the query itself.
  try {
    return json(answer(query as DataTableQuery));
  } catch (thrown) {
    if (isQueryRefusal(thrown)) error(400, "Invalid query.");
    throw thrown;
  }
};
```

Everything in the request comes from the browser, and anyone can send it by hand:

- Cap first what a query's cost grows with: the page size, the length of the search and filter texts and the number
  of selected values. This route refuses a body whose declared length is over 2,000 bytes before reading it, and a
  `limit` that is not a whole number from 1 to 100. The table's own fields send at most 255 characters by default
  (`maxLength`). A body sent without a declared length is refused too; how much your server reads at all is its
  own limit (adapter-node's `BODY_SIZE_LIMIT`, 512 KB by default).
- Check the query's shape. The query function refuses what it cannot answer: a direction other than `"asc"` and
  `"desc"`, an unknown column id, an offset or a filter of the wrong kind. A route over a database checks these itself:
  it writes a direction as the fixed keyword `ASC` or `DESC`, and it looks each column id up in a map of the
  columns it holds (`Object.hasOwn` or a `Map`, so `"constructor"` is no column) and writes the map's column name,
  never the id.
- Pass the texts, the selected values, the offset and the limit as bound parameters, never as part of the query's
  text, even where a type says they are numbers; in a `LIKE` pattern, escape `%`, `_` and the escape character first.
- Answer only the rows the user may see, and only the fields the page shows: the query function returns the row
  objects it was given whole. Check access as on every other route of your app.

A query the route cannot answer is refused with HTTP 400, and the page shows the failed state. The query function throws
an `Error` named `QueryRefusal` for it, which `isQueryRefusal` recognises; tell the two kinds apart by that, never by
the message, whose wording may change. Anything else it throws is a fault of the server's own rows, map or host: the
route rethrows it, so it is logged and answered with HTTP 500, which the page shows the same way. A refusal's message
may go back to the client; a fault's names your map and must not. What the query function costs on a server, and how it
reads values, is in the guide [Rows the application holds](local-rows.md), under "On a server".

## A server that already answers DataTables

A server that answers DataTables' server-side protocol needs none of this guide: connect it with the connection
helper. [Connect a server](connect-a-server.md#a-datatables-backend) says what each recorded DataTables backend reads
and answers.
