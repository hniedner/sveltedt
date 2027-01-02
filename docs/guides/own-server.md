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
  // Where the rows stand among all, for the pager and the table's own words, once an answer has come. The pager then
  // stays, also after a failure, so a press in it keeps focus
  let paged = $state(false);
  const place = $derived(
    paged
      ? {
          offset: query.offset,
          limit: query.limit,
          total: page.total,
          unfilteredTotal: page.unfilteredTotal,
        }
      : null,
  );
  // The request that runs, if one does
  let running: AbortController | undefined;

  // An answer the table and the pager can show: a list of rows with ids and the two counts
  function isPage(answer: unknown): answer is typeof page {
    const { rows, total, unfilteredTotal } = (answer ?? {}) as Partial<
      typeof page
    >;
    return (
      Array.isArray(rows) &&
      rows.every((row) => ["string", "number"].includes(typeof row?.id)) &&
      [total, unfilteredTotal].every(
        (count) => Number.isSafeInteger(count) && Number(count) >= 0,
      )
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
      // A page past the end, as after a search that left fewer rows or after rows were deleted: ask for the last one
      const last = Math.floor((answer.total - 1) / next.limit) * next.limit;
      if (answer.rows.length === 0 && answer.total > 0 && next.offset > last)
        return await load({ ...next, offset: last });
      page = answer;
      paged = true;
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
  pageInfo={place}
  caption="Orders"
  regionLabel="Orders"
/>
{#if place}
  <Pagination
    {...place}
    emptyPage={status === "ready" && !busy && page.rows.length === 0}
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

**A page past the end.** A search answered after a press on "Last page", or rows deleted meanwhile, can leave no row
at the offset asked for. The page then asks again, for the last page there is. `pageInfo` gives the table the pager's
numbers, so its own words agree with them: "No rows on this page." where the total says there are some.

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

Both routes here answer with the local data source's query function, `createLocalQuery` from
`@coding_doc/sveltedt/query`, the same function that answers the test site's `/api/orders`. It stands in for your data
store; a route over a database translates the same query into its query language.

### When users may see different rows

**The query's filters are no access control.** They are what the user asks for, and anyone can send others by hand.
They are also made to be forgiving: an empty selection filters nothing, so every row comes back. Do not add a rule such as "only this user's region" to the query, and do not check that the query
holds one. Limit the rows first, by a comparison of your own, and run the query over the rows that are left:

<!-- quick start: consumer/src/routes/own-orders/+server.ts -->

```ts
// A route whose users each see their own rows only. The rows are limited to the user's first, by a comparison of the
// server's own; the client's query then runs over what is left, so nothing it asks, and no count, can tell of the rest.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { createLocalQuery, isQueryRefusal } from "@coding_doc/sveltedt/query";
import { records, regionsOf } from "../../lib/server/own-orders.ts";
import { readQuery } from "../../lib/server/read-query.ts";

export const POST: RequestHandler = async ({ cookies, request }) => {
  // Take the user from your own authentication (`locals.user` after your hook, for example): this cookie is a stand-in
  // that anyone can write
  const regions = regionsOf(cookies.get("example-user"));
  if (regions === undefined) error(401, "Sign in first.");
  const query = await readQuery(request);
  // The user's rows, with only the fields the page shows. A user with no region gets no row
  const rows = records
    .filter(({ region }) => regions.includes(region))
    .map(({ id, name, region }) => ({ id, name, region }));
  // Only the columns the page shows: a sort or a filter on another one, `margin` for example, is refused
  const answer = createLocalQuery({
    rows,
    columns: { name: {}, region: {} },
    locale: "en",
  });
  try {
    // One user's rows: no cache may keep them for another
    return json(answer(query), {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (thrown) {
    // What the query function cannot answer is the client's fault. Anything else it throws is one of the server's own
    // rows, map or host: rethrown, so SvelteKit logs it and answers HTTP 500
    if (isQueryRefusal(thrown)) error(400, "Invalid query.");
    throw thrown;
  }
};
```

Four things in it keep the other rows from the user:

- **The rows are limited before the query runs**, in your database best of all (`WHERE region = ANY($1)`, with the
  user's regions as the parameter). A user who may see nothing gets no row: an empty list of regions matches none.
  Never read an empty list as "no limit".
- **Both counts are of the user's rows.** `unfilteredTotal` counts the rows the function was given. A count over all
  rows would tell how many there are of the others.
- **Only the columns the page shows are declared.** A client can sort, filter and search by every column in `columns`,
  and can search every column of `tableColumns` if you pass it. The counts tell whether a guess is right, so the
  values can be found out even of a column that the answer leaves out. A sort or a filter on a column you do not
  declare is refused.
- **The answer holds only the fields the page shows**, as the function returns the row objects it was given whole, and
  no cache may keep it for another user: `private, no-store`.

The page must forget the user before as well: see [below](#when-the-user-changes-on-an-open-page). A server load that
wants the same rows calls the same code, not this route: a request made with the load's `fetch` declares no length,
which `readQuery` refuses.

The data here is a stand-in, `src/lib/server/own-orders.ts`:

<!-- quick start: consumer/src/lib/server/own-orders.ts -->

```ts
// The orders with their region and their margin, and which regions' orders each user may see: a stand-in for your
// database and its access rules.
import { orders } from "../orders.ts";

const REGIONS = ["north", "south"] as const;
export const records = orders.map((order, index) => ({
  ...order,
  region: REGIONS[index % 2] ?? "north",
  margin: index * 5,
}));

const MAY_SEE = new Map<string, readonly string[]>([
  ["ann", ["north"]],
  // May see no region yet
  ["bob", []],
]);

// The regions whose orders a user may see, an empty list for none; undefined for no such user
export const regionsOf = (
  user: string | undefined,
): readonly string[] | undefined =>
  user === undefined ? undefined : MAY_SEE.get(user);
```

### A route over PostgreSQL

What such a route writes into its SQL stands in the section below; what it needs around it is easy to miss, as all goes
well until a line is cut or a query is slow. This module, `src/lib/server/snapshot.ts`, reads a page and its counts from
one state of the data, and stops when the request is given up:

<!-- quick start: consumer/src/lib/server/snapshot.ts -->

```ts
// A page and its counts read from one state of a PostgreSQL database, for no longer than somebody waits for them. The
// types are what this uses of the pool and the client of the package `pg`.
export interface Client {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
  release(destroy?: boolean): void;
  on(event: "error", listener: (error: Error) => void): unknown;
  off(event: "error", listener: (error: Error) => void): unknown;
}
export interface Pool {
  connect(): Promise<Client>;
}

// For `new pg.Pool({ ...LIMITS, connectionString })`; without them a query waits as long as the database does
export const LIMITS = {
  // For a free connection, where all are at work
  connectionTimeoutMillis: 3_000,
  // For one statement: PostgreSQL ends it, and a little later `pg` gives up on a line that says nothing more
  statement_timeout: 10_000,
  query_timeout: 12_000,
  // PostgreSQL 14 and later: ends a query within a second once its connection is gone, where it would work on to the end
  options: "-c client_connection_check_interval=1000",
};

// Runs `read` in one read-only transaction. When `signal` aborts, or anything fails, the connection is closed, which
// ends its query, and the pool opens a new one when it needs it
export async function snapshot<T>(
  pool: Pool,
  signal: AbortSignal,
  read: (query: Client["query"]) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const client = await pool.connect();
  // The pool listens to its idle connections alone, and an error nobody listens to ends Node. The query fails as well
  const heard = () => {};
  client.on("error", heard);
  let held = true;
  const giveBack = (destroy: boolean) => {
    if (!held) return;
    held = false;
    client.release(destroy);
    // One that is closed can still report an error
    if (!destroy) client.off("error", heard);
  };
  const stop = () => giveBack(true);
  signal.addEventListener("abort", stop);
  try {
    signal.throwIfAborted();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const answer = await read((text, values) => client.query(text, values));
    await client.query("COMMIT");
    giveBack(false);
    return answer;
  } finally {
    signal.removeEventListener("abort", stop);
    giveBack(true);
  }
}
```

- **Make one pool, and listen to it:** `const pool = new pg.Pool({ ...LIMITS, connectionString })`, then
  `pool.on("error", (error) => console.error(error))`. Without that line, one cut connection or a restart of the
  database ends the whole Node server.
- **Call it with the request's signal:** `snapshot(pool, request.signal, async (query) => ...)`, and in it
  `await query(...)` once for the rows and once for each count. `pg` 8 takes no signal: with `pool.query` a query goes on
  after Cancel and after each letter typed, and four letters over a slow table took all ten connections, so that nobody
  got an answer. Closed like this, each query ended within a second. Such a request throws as well: catch it, and where
  `request.signal.aborted` answer `new Response(null, { status: 499 })`, or your log fills with them.
- **Give the counts as numbers:** `count(*)::int`. `pg` returns a bare `count(*)` as text, which the page above refuses.
- **Say where empty values stand:** `ASC NULLS FIRST` and `DESC NULLS LAST`, as `createLocalQuery` orders them, and the
  key last, so no two rows are equal. By itself PostgreSQL puts the empty ones first in a descending sort.
- **Let a half-typed day filter nothing.** A text filter sends what is typed so far, and PostgreSQL refuses `2026-0` and
  `2026-02-30` as days. From PostgreSQL 16 on:
  `CASE WHEN pg_input_is_valid($2, 'date') THEN t.due >= $2::date ELSE true END`.

Tried with `pg` 8 over PostgreSQL 18, with queries that slept or waited for a lock, connections cut at rest and in the
middle of a query, a restart and a pool used up. Not tried: other drivers, and a pooler between, such as PgBouncer.

### What a request may cost

Both routes read the query with `readQuery`, in `src/lib/server/read-query.ts`:

<!-- quick start: consumer/src/lib/server/read-query.ts -->

```ts
// The query a request's body holds, for the routes that answer with `createLocalQuery`. Everything in it comes from the
// browser, and anyone can send it by hand, so what a query's cost grows with is capped here, before a row is read.
import { error } from "@sveltejs/kit";
import type { DataTableQuery } from "@coding_doc/sveltedt";

// The most a query may ask for: set each to what your page offers. A refusal names the one it went over
const MOST = {
  // 100 options of 100 letters each in Latin, Cyrillic, Chinese, Korean and most other scripts
  bytes: 32_000,
  // The page size
  rows: 100,
  // The columns sorted by: each is a sort of all rows
  sorts: 2,
  // The columns filtered: each filter reads its column in all rows
  filters: 8,
  // The options selected in one filter
  options: 100,
  // The letters of a text, which the table's own fields hold to 255, and of a selected option: raise it for longer ones
  letters: 255,
  // The words of the search and all text filters together: each that a row holds is looked for in its cells
  words: 16,
};
const refuse = (most: keyof typeof MOST): never =>
  error(400, `Invalid query: more than MOST.${most} allows.`);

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

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function readQuery(request: Request): Promise<DataTableQuery> {
  // The body's declared length, before it is read: a browser sends it, and the server reads no more
  const length = request.headers.get("content-length");
  if (length === null) error(400, "Invalid query.");
  if (!(Number(length) <= MOST.bytes)) refuse("bytes");
  const query = (parse(await request.text()) ?? {}) as Record<string, unknown>;
  const { limit } = query;
  if (!Number.isInteger(limit) || Number(limit) < 1)
    error(400, "Invalid query.");
  if (Number(limit) > MOST.rows) refuse("rows");
  if (Array.isArray(query.sort) && query.sort.length > MOST.sorts)
    refuse("sorts");
  // What a filter does not have is undefined
  const filters = Object.values(query.filters ?? {}) as ({
    text?: unknown;
    selected?: unknown;
  } | null)[];
  const texts = [query.search, ...filters.map((filter) => filter?.text)].map(
    (text) => (typeof text === "string" ? text : ""),
  );
  const selected = filters.map((filter) =>
    Array.isArray(filter?.selected) ? (filter.selected as unknown[]) : [],
  );
  if (filters.length > MOST.filters) refuse("filters");
  if (selected.some((options) => options.length > MOST.options))
    refuse("options");
  if (
    [...texts, ...selected.flat()].some(
      (text) => typeof text === "string" && [...text].length > MOST.letters,
    )
  )
    refuse("letters");
  if (texts.reduce((sum, text) => sum + wordsIn(text), 0) > MOST.words)
    refuse("words");
  // The query function checks the rest: the shape, the directions, the column ids. A route over a database checks them
  // itself
  return query as unknown as DataTableQuery;
}
```

**If you copied `readQuery` before 1.5.0, copy it again.** The one of 1.4.2 refuses much normal use, such as five full
names in quotes or a long title. The ones before have no limit on the words, and the package cannot set it for
you: a search of 278 bytes, 85 words that every row holds, takes about 1 s over 10,000 rows of 20 columns.

Everything in the request comes from the browser, and anyone can send it by hand:

- Cap first what a query's cost grows with: the page size, the columns sorted by, the columns filtered, the length and
  the words of the search and filter texts, and the number and the length of the selected values. This function refuses
  a body whose declared length is over 32,000 bytes before reading it, a `limit` that is not a whole number from 1 to
  100, a sort by more than 2 columns, filters on more than 8, more than 100 selected values of a column, a text of more
  than 255 characters, the most the table's own fields send by default (`maxLength`), a selected value of more than 255,
  and more than 16 words in the search and the text filters together (a phrase in quotes is one word, and the same word
  again in a text none). A body sent
  without a declared length is refused too; how much your server reads at all is its own limit (adapter-node's
  `BODY_SIZE_LIMIT`, 512 KB by default).
- Set the numbers of `MOST` to what your page offers, such as the length of your longest option. The table itself has no
  limit on the words, the columns sorted by or the options selected: who goes past one of yours sees that the data could
  not be loaded, and "Try again" sends the same request; the answer names the number. A sort by a third column, added
  with Shift, takes `sorts: 3`; its cost is that of one more sort of all rows, 0.03 s for 10,000 short texts and seconds
  for long ones that start alike ([measured times](local-rows.md)). To keep two and let the third press do nothing, return
  from your `onsort` when it is given more than two entries, before it loads anything.
- The length of your cells counts as well: a search reads each searchable cell to its end for each word, a filter by
  selected values reads each text of its column, and a sort compares texts up to their first difference. Leave a column
  of long texts out of `columns` and `tableColumns`, or give its search to your database's text index:
  `searchable: false` keeps a column out of the search alone, and a client can still send a filter on it. [Rows the
  application holds](local-rows.md), under "On a server", has the measured times.
- Where strangers can store what the table shows, no limit on the request is enough: texts made for it can hold the
  server. Over 10,000 rows, the slowest we found were a sort by one column of 250 characters, more than 2 minutes, and a
  search of 16 words over 20 columns of 255 characters, 10 to 20 s. Since 1.6.0 `createLocalQuery` ends a query on a
  server that takes longer than 10 s and 0.1 ms for each row, 11 s here, with an `Error`: the route answers HTTP 500,
  and your log names the column at work then. Look first at that column, then at the others the query sorts or searches.
  Its option `maxTime`, in milliseconds, sets another limit: on a fast server a lower one, as `maxTime: 2_000` for
  10,000 rows of short texts, which take about a tenth of it; a higher one, or `Infinity`, where your own rows need
  longer. The clock is looked at while the query works, about 0.1 s apart at most with the slowest texts we know
  (10,000 rows of 20 columns, 255 characters each, or of one column of 8 KB), so the query ends that soon after its
  time; one text of many megabytes can take longer. On Cloudflare Workers the clock stands still while code computes, so
  the limit ends nothing there, only the platform's own limit on processor time does. It limits the harm and does not end it: each such request holds the
  server for as long again, and a sort by that column fails for everyone until you act. Let both read only the beginning
  of such a column, in its entry of `columns`, and through a function that gives "" for what is no text, as a stored
  null or number would else stop every sort and search: `const text = (value: unknown) => (typeof value === "string" ?
value : "")`. `sortValue: ({ row }) => text(row.note).slice(0, 20).replace(/\p{M}/gu, "")` leaves the slowest sort
  about half a second for each column (with its marks, the beginning alone still took 6 s): rows alike that far keep the
  order of your list, reversed in a descending sort, and what is written as a mark of its own, as the vowel signs of
  Hindi and Thai are, does not count in the order. `filterValue: ({ row }) => text(row.note).slice(0, 50)` leaves the
  slowest search 2 to 4 s: the search and the column's filters then read nothing that comes later in the text, so
  `!word` keeps a row that holds the word later, and a selected value of more than 50 characters finds none. The time
  adds up over the rows, so fewer rows, shorter texts and fewer requests at one time help too. Ordinary texts are not
  affected: 10,000 different ones of 256 letters are sorted in less than 0.1 s, or in 0.1 to 0.3 s where they differ
  only near the end. Where a table shows many rows that strangers write, let a database sort and search them.
- Can strangers write into a column of JSON, and do your rows hold what they wrote as lists? Then one search or sort can
  hold the server, and with it every visitor. Over 10,000 rows of 8 KB (80 MB), each of 40 lists 98 deep, it took up to
  12 s, and of lists only one deep 4 s (Node 20): the time grows with the number of lists, not with their depth alone.
  Small ones add up: 250 bytes in each of 20 columns took 4 s. Let your database query give such a column as text, in
  PostgreSQL `data::text`, and give it the two functions above, `sortValue` and `filterValue`, with `text(row.data)`: both
  took less than 0.5 s, where texts made to be slow and read whole took more than a minute. Is a part of the JSON enough?
  The same two functions read it, with `text(row.data?.title)`: a part can be a list or a slow text too. Limit the size of
  what users store there as well.
- Check the query's shape. The query function refuses what it cannot answer: a direction other than `"asc"` and
  `"desc"`, an unknown column id, an offset or a filter of the wrong kind. A route over a database checks these itself:
  it writes a direction as the fixed keyword `ASC` or `DESC`, and it looks each column id up in a map of the
  columns it holds (`Object.hasOwn` or a `Map`, so `"constructor"` is no column) and writes the map's column name,
  never the id.
- Refuse a text that holds the character U+0000 (`text.includes("\0")`): a browser can send it, and PostgreSQL has none
  and answers with an error, which the route would report as its own.
- Pass the texts, the selected values, the offset and the limit as bound parameters, never as part of the query's
  text, even where a type says they are numbers; in a `LIKE` pattern, escape `%`, `_` and the escape character first.

### When the user changes on an open page

A page that stays open through a sign-in, a sign-out or a change of user keeps what it holds: the rows and counts, the
search and the filters, a selection, the column state, a save that waits. Three things together make it forget:

1. **Before the sign-in or the sign-out is sent**, end what still saves for the user who leaves: the [column state's
   `saver`](connect-a-server.md#keeping-the-column-state-on-your-server) by its `stop`. A state that waited would else
   be sent once the next user is signed in, and saved for them.
2. **After it, load the page's bare address afresh:** `location.replace("/orders")`. The page starts anew, for the next
   user and without the search of the one before, which stands in the address.
3. **Let no cache keep a signed-in user's page**, or Back can bring it up again as it was, with that user's rows,
   though the server would not give them any more. This hook of the consumer project, `src/hooks.server.ts`, sees to it
   for every page and route. The sign-in and the sign-out must also set or delete the session's cookie: a browser may
   keep such a page all the same for as long as the cookies stay as they were. The hook:

<!-- quick start: consumer/src/hooks.server.ts -->

```ts
// A signed-in user's pages: no cache may keep one for another user, the browser's own for Back included. A page that
// fetches its rows in the browser needs this as much as one that is rendered with them
// In SvelteKit 2 the type comes from "@sveltejs/kit"
import type { Handle } from "@sveltejs/kit/hooks";

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  // With your own authentication: whether `locals.user` is set. This cookie is a stand-in that anyone can write
  if (event.cookies.get("example-user") === undefined) return response;
  // A copy: the headers of a redirect, and of an answer of another server passed on, cannot be written
  const kept = new Response(response.body, response);
  kept.headers.set("cache-control", "private, no-store");
  return kept;
};
```

Links and Back can still lead to an address the user before opened, with their search text in it; the rows then come from
the server, for the present user. Another tab that the user before left open keeps showing their rows, and what is
changed there is saved for the present user: tell the other tabs to load afresh too, for example by a message on a
`BroadcastChannel`.

There is no shorter way: a component made anew in a `{#key}` block still starts from the first page, and the address, of
the user before.

### Rows that every visitor may see

The transport page's route, `src/routes/transport/orders/+server.ts`, needs no user, as the 20 example orders are
public. It creates the query function once, for all requests:

<!-- quick start: consumer/src/routes/transport/orders/+server.ts -->

```ts
// The route the transport page posts its query to: it answers with the local data source's query function over the
// 20 example orders, which every visitor may see. Your route queries your own data store instead, from the same query.
import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import { createLocalQuery, isQueryRefusal } from "@coding_doc/sveltedt/query";
import { orders } from "../../../lib/orders.ts";
import { readQuery } from "../../../lib/server/read-query.ts";

const answer = createLocalQuery({
  rows: orders,
  columns: { name: {} },
  locale: "en",
});

export const POST: RequestHandler = async ({ request }) => {
  const query = await readQuery(request);
  try {
    return json(answer(query));
  } catch (thrown) {
    if (isQueryRefusal(thrown)) error(400, "Invalid query.");
    throw thrown;
  }
};
```

One query function keeps the order and the matches of its last call for the next one, so a repeated query is answered
faster, whoever sends it. Someone who measures the times could learn what was searched last. Where that matters,
create the function for each request, as the route above does. That costs the sort anew each time: measured in Node 26
on a laptop with 10,000 rows, 31 ms for a sort by a column of short texts, against less than 1 ms for the same order
again; long texts that start alike and hold many accents or vowel signs take far longer (250 Tibetan vowel signs: 4.5
s; 250 digits: 1 s), so limit the length of what users store in a column that can be sorted. If many users see the
same rows, as all users of one role do, keep one query function for each such set of rows; never one for all users.

### One application on several servers

The table and the query function keep nothing outside their page and their process, so any server can answer any
request. Four things are yours to see to; each was tried with three servers that took the requests by turns:

- **The same Node version on all of them, or let one database sort.** `createLocalQuery` orders text by Node's own ICU
  data, which changes with the version: in Chinese, Node 22 and 26 put some characters in other places, so with one
  server of each a row stood on two pages and another on none (24 of 152, English unaffected). That lasts as long as a
  Node update that goes from server to server.
- **The page and its counts from one state of the data.** Where rows change all the time, read them in one transaction
  that sees one snapshot (in PostgreSQL `REPEATABLE READ`): read one after the other, one answer in ten contradicted
  itself, such as 25 rows and a count of 24.
- **Both versions' files while a new one goes out.** A page rendered by a new server loads its script from `/_app`, and
  an old server does not have it: the page then shows its first rows, and no press does anything. Serve that folder
  from one place that keeps the files of both versions.
- **A new version of this package** can find other rows for the same search, as its changelog then says. Until every
  server has it, the count can change from page to page.

### A query the route cannot answer

It is refused with HTTP 400, and the page shows the failed state. The query function throws
an `Error` named `QueryRefusal` for it, which `isQueryRefusal` recognises; tell the two kinds apart by that, never by
the message, whose wording may change. Anything else it throws is a fault of the server's own rows, map or host: the
route rethrows it, so it is logged and answered with HTTP 500, which the page shows the same way. A refusal's message
may go back to the client; a fault's names your map and must not. How the query function reads values is in the guide
[Rows the application holds](local-rows.md).

## A server that already answers DataTables

A server that answers DataTables' server-side protocol needs none of this guide: connect it with the connection
helper. [Connect a server](connect-a-server.md#a-datatables-backend) says what each recorded DataTables backend reads
and answers.
