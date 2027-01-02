# Connect a server

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

The connection helper sends the table's requests in the form of DataTables' server-side processing, so a backend
that already answers DataTables keeps working. A Python application can answer with
[datatables-backend](https://github.com/hniedner/datatables-backend): it answers these requests from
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
import { plainRows } from "../../../lib/plain-rows.ts";

const byName = new Intl.Collator("en");
// Each row with the fields the table shows, as text: a stored value of another kind must not fail every request
const rows = plainRows(orders, ["id", "name"]).map((row) => ({
  id: row?.id,
  name: `${(row?.name ?? "") as string}`,
}));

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
  const search = query.get("search[value]") ?? "";
  const name = query.get("columns[1][search][value]") ?? "";
  // The table's own fields send at most 255 characters by default
  if ([...search].length > 255 || [...name].length > 255)
    error(400, "Invalid search.");
  const matching = rows.filter(({ name: shown }) => {
    const text = shown.toLowerCase();
    return (
      text.includes(search.toLowerCase()) && text.includes(name.toLowerCase())
    );
  });
  if (query.get("order[0][column]") === "1") {
    const sign = query.get("order[0][dir]") === "desc" ? -1 : 1;
    matching.sort((a, b) => sign * byName.compare(a.name, b.name));
  }
  return json({
    draw,
    recordsTotal: rows.length,
    recordsFiltered: matching.length,
    data: matching.slice(start, start + length),
  });
};
```

An address has a limit, 16 KB with its headers in Node: it is reached at about 70 columns, or with some hundred
selected values. A table that can come near it sends the request in the body of a POST: `body: request` in place of
`?${request}`, if your server reads it there.

The search goes out as `search[value]`, the Order column's filter as `columns[1][search][value]`, each as the text
the user applied; the page as `start` and `length`. The answer holds `draw` as sent, `recordsTotal` (all rows),
`recordsFiltered` (the rows that match) and `data` (the rows of the page).

Everything in the request comes from the browser, and anyone can send it by hand. When your route reads a database,
pass the search texts as bound parameters, never as part of the query's text; take a sort column by its index from a
list of columns your server holds, never by the name the request sends; never run a pattern the request sends (a
categorical filter sends one with `regex=true`) without a limit on its cost; cap the page size, as this route does at
100, and the length of each text (the table's own fields send at most 255 characters by default); and check access as on every
other route of your app.

Where users may see different rows, limit the rows to the user's first and answer the request over those alone. A
filter of the request is no access control: it holds what the user asks for. Both counts are then of the user's rows,
`recordsTotal` too, or it tells how many others there are; no sort, no filter and no search reads a column that the
answer leaves out, as the counts would tell its values; and the answer has the header `Cache-Control: private,
no-store`, so that no cache keeps it for another user. [Answer the table from your own
server](own-server.md#when-users-may-see-different-rows) shows such a route.

The example's rows are its own. Where users write yours, cap the length of the texts you store, or sort them in your
database: JavaScript's collators and `normalize` can take seconds for one text of many thousand accents.

Two things a backend must do with that pattern. A server that ignores `regex` and matches by substring, as DataTables'
`ssp.class.php` does, finds no row for a categorical filter, because the pattern is not a substring of any value:
honour `regex=true` for the columns that have a categorical filter. A JavaScript backend that compiles the pattern with
the `u` or `v` flag rejects the escaped hyphen `\-` the helper writes (the escapes are those of DataTables' own
`escapeRegex`), so read the pattern into its listed values and match those exactly, rather than compiling it; if you
compile it, do so without those flags and behind a limit on its cost.

A server refuses what it cannot answer, such as an invalid page or a filter it does not accept, in one of two ways: with
an HTTP error status, as this route does, or with HTTP 200 and an answer whose `error` is set. The helper reports either
once to `onerror`, and the table shows its failed state with "Try again"; no text from the server is shown. For words of
your own, pass the text you choose as `messages.failed` of `DataTable`. To choose by the kind of failure, read it in
`onerror`: an answer with `error` arrives as an error whose `code` is the answer's `errorCode` when that is a string,
else `null`; an HTTP error arrives as what your `send` throws, so give that error what you need (this page's `send`
throws a plain `Error` that names the status). What each change asks of the server, answers that arrive out of order,
and "Cancel" and "Try again" are in [Answer the table from your own server](own-server.md).

## The request and the answer

This section states every pair the helper sends and every answer it accepts, so a backend can be written or checked
against it. `test/fixtures/connection-requests.json` holds the requests it sends for a set of table states, in each
form, and its tests check them.

**The request.** Each request holds `draw`, `start`, `length`, `search[value]` and `search[regex]`; for every entry `i`
of the column map, the hidden columns' entries included and in the map's order, `columns[i][data]`,
`columns[i][name]` (`""` when the entry has none), `columns[i][searchable]`, `columns[i][orderable]` (both `true`
unless the entry says `false`), `columns[i][search][value]` and `columns[i][search][regex]`; and for every sort entry
`i`, the lead first, `order[i][column]`, `order[i][dir]` and `order[i][name]`. Each key appears once.

- `draw` is 1 in the first request and one more in each later one.
- `start` is the query's offset and `length` its limit. Answer with the rows from `start` on, `length` of them or as
  many as are left: the table draws the rows it gets, and the pager counts `length` of them to a page. A server that
  ignores `length` so shows every row from `start` on; in development the console says it. And if your server caps
  the length below a size your page offers, the reader sees "1 to 25" over fewer rows, and "Next" goes on after the
  25th. So refuse such a length on the server, as the [route on your own server](own-server.md) does, and offer no
  such size. Take out the rows this user may not see before you cut the page, not after it, or pages come short.
  **End each sort with a unique column**, such as the id: with equal values a database may order two requests
  differently, so that a row stands on two pages and another on none. To help you find a server that caps, the
  helper sends one more request in development, which a unit test is too, never in production: after a page of two
  rows or more, but fewer than `recordsFiltered` says it holds, it asks for the one row after it (`length` 1), so
  `send` should only send, not keep `query` or show a failure itself. If the page does not show the row that comes,
  the console names the numbers, once for each table. It is a hint and no proof, as rows can change between two
  requests; and it is not given for a row that has the page's value in a field that differs in every row of the
  page, such as an id or a number counted on each page, nor where the rows have no such field, nor where the server
  also takes rows out after it cut the page, as the row that comes may be one shown. And ids made anew for each
  request can bring the line where no row is left out. The console also names a `recordsFiltered` below the
  number of the last row that came, as when the count is old or estimated, or the server ignores `start`: the pager
  ends there, and the reader cannot reach the rows after it.
  So send the exact count, or one that is never too low. An answer without rows whose `recordsFiltered` is above 0
  and no more than `start` means a page past the last one: the helper then asks once for the last page.
- `order[i][column]` is the index of the map entry that serves the sorted column (the first entry whose `id` is the
  column's id), `order[i][dir]` is `asc` or `desc`, and `order[i][name]` is that entry's `name`. No sort sends no
  `order` key; with `form: 'json'` it sends an empty list.
- A text filter sends its text as the user applied it, with `regex=false`. A categorical filter with options selected
  sends `^(v1|v2|…)$`, the selected values in the order of `selected`, each of `/ . * + ? | ( ) [ ] { } \ $ ^ -`
  escaped by a backslash, with `regex=true`. The option for no value (`emptyOption`) sends an empty alternative,
  `^()$` alone or `^(v1|)$` with others: match the empty text for it, and in a database `NULL`, which SQL finds with
  `IS NULL` alone. A column with nothing applied sends `""` and `false`.
- The global search sends its text in `search[value]`, with `search[regex]=false`.

`form` chooses how `send` receives it. `'bracketed'` (the default) gives a `URLSearchParams` with the keys above,
booleans as `true` and `false` and numbers as their digits. `'dotted'` gives the same values under keys that keep the
list indexes in brackets and join the rest with a dot (`columns[0].search.value`, `order[0].column`), the form
spring-data-jpa-datatables reads, since Spring MVC cannot bind the bracketed one. `'json'` gives the plain object a
DataTables 2.x or 3.x client builds, without its `fixed` and `groups` keys, with numbers and booleans as such; your
`send` stringifies it and sets its own content type.

**The answer.** `send` resolves with the parsed body. The helper takes it when it is an object with:

- `data`, a list: the rows of the page, passed to the table as they are;
- `recordsFiltered` and `recordsTotal`, each a whole number from 0 up to `Number.MAX_SAFE_INTEGER`, or its digits as
  text (`'57'`): the pager's `total` and `unfilteredTotal`;
- `draw`, when present, the number sent or its digits as text;
- no `error` that is true as a JavaScript condition (`""`, `null`, `false` and `0` are no error).

Other fields are ignored. Any other answer is a failure; so is an answer whose `error` is true, whatever its counts and
rows hold, and a `send` that rejects or throws: the table shows its failed state with "Try again" and no rows
(`table.rows` still holds the last ones), and `onerror` is called once. For an answer the error names the first check
that failed and holds no value from the answer but `code` (the answer's `errorCode` when that is a string, else `null`);
for a rejection it is the rejection itself. No text from the answer is shown.

A query on a column id that no map entry serves, in the sort or the filters, sends nothing: the query stays as it was
and `onerror` is called once with an error that names the id.

**Answers in time.** A new request aborts the `signal` of the one still running, and so do "Cancel" and unmounting the
component; the answer or rejection of an aborted or superseded request changes nothing and calls no `onerror`. While a
request runs, the table is busy and keeps the rows on screen, or shows its loading state when it has none yet. `pager`
is `undefined` until the first answer is mapped. `reload()` and "Try again" send the current query again with the
next `draw`.

When a request fails, the table is in its failed state before `onerror` is called, so a call from `onerror`, such as
`reload()`, takes effect. Bound a retry from `onerror`: a refused query is refused again until it changes, and a
`send` that throws at once, retried from `onerror`, repeats until the stack overflows.

## A DataTables backend

A project leaving DataTables keeps its server-side backend: the helper sends DataTables' request and reads its
answer. Four backends are recorded with the pinned DataTables client over the same synthetic rows, and the helper's
tests replay each recording: what the helper sends equals what the client sent, on every key the backend reads, and
each answer maps as below. Each recording names the backend's version, its licence and how it was run. What a
backend's source shows and no recording does is marked "not recorded".

- **The `ssp.class.php` helper of DataTables' server-side examples** ([ssp.json][ssp-set]): the bracketed form, the
  default, as a query string. It adds no answer field. Its error (recorded for a failed database connection) is HTTP
  200 with a body that holds only `error`; the helper shows the failed state and calls `onerror` with "The answer
  reports an error.". Its source does not read a column search's `regex`, so a categorical filter's `^(v1|v2)$` is
  matched as text and should find no row (not recorded): give such a column a filter of its own on the server that
  takes the listed values out of `^(v1|v2)$` and matches them exactly.
- **django-rest-framework-datatables** ([drf.json][drf-set]): the bracketed form, sent to the view's address with
  `?format=datatables`, so your `send` appends the pairs after it with `&`. It reads `columns[i][name]` and, when the
  name is empty, as in the recording, `columns[i][data]`; it honours `regex`. It adds no answer field; each row holds
  the fields of the requested columns and those the serializer keeps (`datatables_always_serialize`, for the row id).
  A page past the last row is HTTP 404: a `send` that rejects on a status other than 2xx, as the one at the top of
  this page does, passes that rejection to `onerror`.
- **yajra/laravel-datatables-oracle** ([yajra.json][yajra-set]): the bracketed form. It honours a column search's
  `regex` (on SQLite only with a `REGEXP` function the application registers). It adds `disableOrdering`, which the
  helper ignores. Its error (recorded for a failed query), with `datatables.error` set as its configuration advises
  for production, is HTTP 200 with the configured message in `error`, `recordsTotal` `null` and no rows; the helper
  shows the failed state and reads none of the counts. Without that setting, Laravel answers HTTP 500 (not recorded).
- **spring-data-jpa-datatables** ([spring.json][spring-set]): Spring MVC cannot bind the bracketed form. Use
  `form: 'json'` and post the object as a JSON body (its README's "POST requests"), or `'dotted'` for its GET binding
  (not recorded; the keys `'dotted'` writes, as above). Every answer carries `"searchPanes": null` and, unless it
  reports an error, `"error": null`; neither null is an error to the helper. Its error (recorded for a query on an
  attribute the rows do not have) is HTTP 200 with the exception's text in `error`, no rows, `recordsFiltered` 0 and
  `recordsTotal`; the helper shows the failed state, reads none of the counts and calls `onerror` with "The answer
  reports an error.". It does not read a column search's `regex`: a categorical filter's `^(v1|v2)$` is matched as
  text and finds no row (its own multi-value search, the values joined by `+`, is not recorded). With this backend,
  serve a categorical filter with a custom search on the server that reads the column's search value as the
  alternation the helper sends and matches its values.

With `form: "json"`, `send` receives the request as an object, of the type `ConnectionRequest` that
`@coding_doc/sveltedt/connection` exports, in place of `URLSearchParams`. In the connection page quoted at the top, add
`form: "json"` to `createConnection`'s options, give `request` that type, and post the object as the body in `send`,
to a route that reads it from a JSON body:

```ts
const answer = await fetch("/connection/orders", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(request),
  signal,
});
```

ajax-datatables-rails reads DataTables' 1.10 request in the bracketed form and is expected to work, but it is not
recorded.

[ssp-set]: https://github.com/hniedner/sveltedt/blob/main/test/fixtures/backends/ssp.json
[drf-set]: https://github.com/hniedner/sveltedt/blob/main/test/fixtures/backends/drf.json
[yajra-set]: https://github.com/hniedner/sveltedt/blob/main/test/fixtures/backends/yajra.json
[spring-set]: https://github.com/hniedner/sveltedt/blob/main/test/fixtures/backends/spring.json

### The choices of a filter from the answers

[datatables-backend](https://github.com/hniedner/datatables-backend) answers each request with the values a column
has, for each column declared with `options=True`. The helper reads only the fields of DataTables' own answer, so
`send` takes the list out before it returns the answer. This page of the consumer project does,
`src/routes/answer-options/+page.svelte`:

<!-- quick start: consumer/src/routes/answer-options/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableFilterOption,
  } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { answerOptions } from "../../lib/answer-options.ts";

  interface Order {
    id: string;
    name: string;
    category: string;
  }

  // The Category filter's choices, those of the last answer that had some; none before the first
  let categories = $state.raw<DataTableFilterOption[]>([]);
  const columns: DataTableColumn<Order>[] = $derived([
    { id: "name", label: "Order", value: ({ row }) => row.name },
    {
      id: "category",
      label: "Category",
      value: ({ row }) => row.category,
      filter: { kind: "categorical", options: categories },
    },
  ]);

  async function send({
    request,
    signal,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
  }): Promise<unknown> {
    const answer = await fetch(`/answer-options/orders?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    const body: unknown = await answer.json();
    categories = answerOptions(body, "category") ?? categories;
    return body;
  }

  const connection = createConnection<Order>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "name", name: "name", id: "name" },
      { data: "category", name: "category", id: "category" },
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

`src/lib/answer-options.ts` reads the list:

<!-- quick start: consumer/src/lib/answer-options.ts -->

```ts
// A column's choices from an answer of datatables-backend: its `columnControl` list, which holds an entry for each
// column declared with `options=True`, by the name the request gives the column. The value is the choice's label too, as
// the answer's own label is escaped for HTML and the table shows text. Each value is given once, as text: 1 and "1" are
// one choice. The entry for rows without a value is left out: give the column's filter `emptyOption: true` for it.
// `undefined` when the answer has no list for the column, as one over the backend's `max_options`
import type { DataTableFilterOption } from "@coding_doc/sveltedt";

export function answerOptions(
  answer: unknown,
  name: string,
): DataTableFilterOption[] | undefined {
  const lists = (answer as { columnControl?: Record<string, unknown> } | null)
    ?.columnControl;
  const list = lists?.[name];
  if (!Array.isArray(list)) return undefined;
  const values = (list as ({ value?: unknown } | null)[])
    .map((entry) => entry?.value)
    .filter((value) => ["string", "number", "boolean"].includes(typeof value))
    .map(String);
  return [...new Set(values)]
    .filter((value) => value !== "")
    .map((value) => ({ value, label: value }));
}
```

Before the first answer the column has no filter button, unless the query selects a value. A selected value that a
later answer no longer lists stays selected and is offered as a choice of its own, so the user sees why no row shows
and can remove it. The choices tell what the column holds: where users may see different rows, take them from the
user's own rows only. Send ids and other large numbers as text, as JSON reads two whole numbers above 2^53 as one.
Where the first page comes from the server ([below](#the-first-page-from-the-server)), have the load return the
choices beside the answer, as it keeps only the fields the helper reads, and start `categories` with them.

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
// The fields of a row that go into the page
export const fields = ["id", "name"];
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
import { fields, map, query } from "../../lib/first-page.ts";

export const load: PageServerLoad = async ({ fetch }) => ({
  answer: await firstAnswer(
    fetch,
    createConnectionRequest({ columns: map }, query),
    fields,
  ),
});
```

`firstAnswer`, in `src/lib/first-answer.ts`, decides what reaches the page and what happens when the route fails:

<!-- quick start: consumer/src/lib/first-answer.ts -->

```ts
// The first page for a server load: the orders route's answer to the request, as the fields the connection helper
// reads. When the route fails, one line goes to the server's log and the load gets no answer, so the page asks for its
// first page in the browser and the table shows its own failed state, with "Try again", if that fails too. A route that
// has not answered in full after `WAIT` counts as failed: until this load ends, the visitor does not get the page. The
// line names the kind of failure, never the answer's body: a backend's error text can carry its internals.
// `fields` are the fields of a row that the page shows.
import { plainRows } from "./plain-rows.ts";

// How long the page waits for its rows, in milliseconds; after that it comes without them, and the browser asks again.
// Yours to choose: more than the route takes on a busy day, or a slow backend is asked twice for each visit
const WAIT = 5_000;

export async function firstAnswer(
  fetch: typeof globalThis.fetch,
  request: URLSearchParams,
  fields: readonly string[],
) {
  const fail = (why: string): undefined => {
    console.error(`The first page was not loaded: ${why}.`);
    return undefined;
  };
  let text: string;
  try {
    // Waited for as well as passed on: SvelteKit's `fetch` of a route of your own heeds the signal only until the route
    // answers, not while the body is read
    const signal = AbortSignal.timeout(WAIT);
    const late = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason as Error));
    });
    const answer = await Promise.race([
      fetch(`/connection/orders?${request}`, { signal }),
      late,
    ]);
    if (!answer.ok) return fail(`the orders route answered ${answer.status}`);
    text = await Promise.race([answer.text(), late]);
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
  // An answer that reports an error is the backend's own failure: the page shows it, with "Try again"; its rows and
  // counts are not read, so none of what the backend put there reaches the page
  if (error) {
    console.error("The first page is an error answer of the orders route.");
    return {
      data: [],
      error: true,
      errorCode: typeof errorCode === "string" ? errorCode : undefined,
    };
  }
  // One that is no page (a list of rows and two counts) is malformed: the browser asks for the first page itself
  if (
    !Array.isArray(data) ||
    !isCount(recordsTotal) ||
    !isCount(recordsFiltered)
  )
    return fail("the orders route's answer is not a page of rows");
  // What a load returns is written into the page's HTML: only the fields the helper reads, never the backend's text, and
  // of the rows only the fields the page shows
  return {
    data: plainRows(data, fields),
    recordsTotal,
    recordsFiltered,
    error: false,
  };
}

// A count as the helper reads one: a whole number, 0 or more, or its digits as text
const isCount = (value: unknown): boolean => {
  const count =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
};
```

When the route answers an error status, a body that is not JSON, not an object or no page of rows, or the request itself
fails or has no full answer after five seconds (`WAIT`), `firstAnswer` writes one line to the server's log and the page
gets no `answer`: the helper then asks for the first page in the browser, so a passing fault still shows rows, and a
lasting one shows the table's failed state with "Try again", as any failed request does. An answer that reports an
`error` is the backend's own failure: it goes to the page, which starts failed with "Try again", and the log gets one
line saying so. No line holds the body, an error answer's text, or a fetch error's message, which can repeat the whole
address, a token included.

While a backend is silent, the visitor waits up to those five seconds without the page: a first visit shows nothing yet,
and after a press on a link the page before stays, with no sign of loading unless your layout shows one. Then the page
comes with its table loading, and "Cancel" as for any slow answer; the browser's request has no limit unless your `send`
sets one. `WAIT` is yours to choose: above what the route takes on a busy day, below what a visitor will wait for a
page. It ends the wait, not the backend's work: the browser's request then comes on top of the first. Pass the
`request.signal` of the route on to your backend's `fetch` or database driver, where it takes one, so that the first
stops.

`createConnectionRequest` takes the column map and `form` (the helper's whole options object will do) and returns the
request in that form, as `draw=1`; it throws, with the message `onerror` would get, when a field of the query breaks
its type or the query sorts or filters by a column id that no map entry serves, which SvelteKit answers as an error
500 unless your load catches it. That error is named `QueryRefusal`. When the query comes from the page's address,
anyone with a link can cause that throw: wrap only the `createConnectionRequest` call, catch an error that
`isQueryRefusal` (from `@coding_doc/sveltedt/connection`) recognises and load the page without a first page, and the
helper reports the same refusal in the browser; rethrow anything else, a fault of your own server, so that it is
logged. When the query is your server's own, a refusal is your mistake too (a map that lacks a column of its default
sort): write the refusal's message, which names only the field or the column id, to the log in one line. A route that
answers a client's query itself answers a refusal with HTTP 400 instead. The request is as untrusted as one from the
browser: your backend checks it as the section above says. When your server reads its own data store instead of a
DataTables backend, give the page the same three fields, `data`, `recordsTotal` and `recordsFiltered`, the rows
through `plainRows` as `firstAnswer` does.

Everything a load returns is written into the page's HTML, where anyone can read it: return only those fields, whether
the answer reports an `error` and its `errorCode` (a code your backend defines, never its error text), and rows
holding only what the page may show, each field a plain value: SvelteKit refuses to write an object with a key
`__proto__`, or one nested some thousand deep, and one stored value would then take the page from every reader.
`src/lib/plain-rows.ts` sees to both:

<!-- quick start: consumer/src/lib/plain-rows.ts -->

```ts
// The rows a load may return: each with only the fields the page shows, and each field a text, a number, a boolean or
// null. SvelteKit writes what a load returns into the page, and refuses an object that has a key `__proto__` or is
// nested some thousand deep: one stored value would then take the page from every reader. A list or an object becomes
// its text, which is what a cell shows of it: none for lists more than 100 deep
export function plainRows(
  rows: readonly unknown[],
  fields: readonly string[],
): (Record<string, unknown> | null)[] {
  return rows.map((row) =>
    typeof row === "object" && row !== null
      ? Object.fromEntries(
          fields.map((field) => [
            field,
            plain((row as Record<string, unknown>)[field]),
          ]),
        )
      : null,
  );
}

// Whether the list holds lists more than 100 deep, which are slow to read: 100 rows of 8 KB, 4,000 deep, took a second.
// `open` are the lists being read, as one can hold itself
function isDeep(list: readonly unknown[], open: unknown[] = []): boolean {
  open.push(list);
  const deep =
    open.length > 100 ||
    list.some(
      (item) =>
        Array.isArray(item) && !open.includes(item) && isDeep(item, open),
    );
  open.pop();
  return deep;
}

function plain(value: unknown): unknown {
  // A whole number beyond JavaScript's own, as a database driver gives a large id: JSON cannot hold one
  if (typeof value === "bigint") return String(value);
  if (typeof value !== "object" || value === null) return value;
  try {
    // Bytes, as a driver gives a binary column: an id or a checksum in hexadecimal, as text different ones can come out
    // the same. More than 64 are a file, which is no text for a cell and could take all of the server's memory
    if (value instanceof Uint8Array || value instanceof ArrayBuffer)
      return value.byteLength > 64
        ? ""
        : Array.from(new Uint8Array(value), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
    // A moment, in UTC. A day without a time (a DATE) must come from the query as its text: as a Date it is midnight in
    // the server's time zone, which can be the day before in UTC
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value) && isDeep(value)) return "";
    return `${value as unknown as string}`;
  } catch {
    // Such as {"toString": 1}, an invalid date, or bytes handed to another thread
    return "";
  }
}
```

**A binary column**, such as an id in a `BINARY(16)`, comes out of `plainRows` as its bytes in hexadecimal, and
empty beyond 64 bytes: leave a column of files out of the query. The route needs the same form, or a row has one id in
the load and another after it, so best let the query give it as text, for example `LOWER(HEX(id))` in MySQL.

**A DATE column must come as text**, in the load and in the route alike. PostgreSQL's driver `pg` gives a DATE as
midnight in the time zone of your server, and written in UTC, by `plainRows` or as JSON, that is the day before wherever
the server's clock is ahead of UTC: 1 March becomes 28 February, 23:00, in Berlin. Let the table's own query give the day
as its text, and filter and sort by the column itself, with the table's name before it (`t.due`), as a bare `due` in
`ORDER BY` means the text:

```sql
SELECT t.id, t.title, to_char(t.due, 'YYYY-MM-DD') AS due
FROM tasks AS t
WHERE t.owner_id = $1
ORDER BY t.due, t.id
LIMIT $2 OFFSET $3
```

`$1` is the signed-in user from the session, never from the request: where users may see different rows, this limit
stands in the query for the counts too. Check `$2` and `$3` first, as the [route on your own server](own-server.md)
does: with a `LIMIT` of null PostgreSQL gives every row. To filter by the day, compare the column, as in `t.due >= $4`,
with the day as text, `2026-03-01`, not with a `Date`, which can be a day off too. An empty day or `infinity` comes as
null, an empty cell.

Do not change how the driver reads every DATE instead, with `pg.types.setTypeParser`, as is often advised: that holds
for the whole server process, so a check elsewhere such as `user.validUntil < new Date()` then compares a text with a
date, is never true, and lets an expired account in. The query was tried with `pg` 8 on servers in Berlin's, Tokyo's,
Los Angeles' time and UTC; other drivers were not tried, so look at what yours gives for a day.

Where users may see different rows, the page is one user's too: call
`setHeaders({ "cache-control": "private, no-store" })` in the load, so that no cache keeps it for another.

The page is the connection page above, with the map and query imported and one more option,
`answer: untrack(() => data.answer)` (`untrack` from `svelte` tells its compiler that the answer is read once). The
helper shows that answer from the start, in the server's HTML too, and sends nothing on mount; its first request, on a
page, sort, filter or search change, sends `draw=2`, as DataTables does after `deferLoading`. (An answer without rows
whose page lies past the last one is not shown: there the helper asks for the last page on mount, as `draw=2`.) (In development a short page is followed by [the question for the row
after it](#the-request-and-the-answer), which then has `draw=2`.) An `answer` the helper cannot read, such as one with
`error` set, is a failure like any other: the table starts in its failed state with "Try again", and `onerror` is called once, in the browser.

The helper reads `answer` once, as it is created: a load that runs again gives a new `data.answer`, which changes
nothing in a table that is there already. If the user can change while the page stays, as with a sign-in form on it,
the table would keep the rows of the user before: [load the page
afresh](own-server.md#when-the-user-changes-on-an-open-page).

## Reading and writing the query

`connection.query` is the current query, with every field given: `sort`, `filters`, `search`, `offset` and `limit`.
It is the same object until the query changes, so an effect that copies it somewhere (the address bar, a store) runs
once per change. Read it from `connection`, never destructured: it is a getter.

Writing `connection.query = { ... }` replaces the whole query. A field you leave out takes its default, not its
current value: change one field with `connection.query = { ...connection.query, offset: 20 }`. The helper sends one
request for the new query, aborting one still running. A query equal to the current one does nothing; `reload()`
sends the same query again. A query whose fields break its type, or that sorts or filters by a column the map does
not serve, is refused: `onerror` is called once, and nothing changes. The helper copies the sort and filters you
give it, so a change you make to them afterwards reaches nothing: write a new query instead.

A query read from the page's address is text anyone can put in a link. Build it field by field from what you parsed:
sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds and options
each column's filter has; a limit from your page sizes. Never pass parsed JSON through. The helper refuses a query
whose fields break its type, written or given as its `query` option, and `createConnectionRequest` throws for one; a
query of the right type that the table cannot show still makes it show its invalid-input alert, and your backend
checks every request in any case, as the section above says. A saved sort can name a column that your page no longer
has, or that this user may not see: it gives the default order then, as `parse` in
[Keeping the query in the address](#keeping-the-query-in-the-address) does. The server refuses a sort by a column the
user may not see, too, as the order alone tells its values.

A write in the component's script, before mount, only sets the query: the mount sends it. With `answer` given, a
different query written there drops that first page, because it no longer answers the query; the table starts loading
and the mount sends the new query. Write a query that only the browser knows, such as one saved in `localStorage`, in
an `$effect`, so the server's HTML and the hydrated page agree; that write comes after the mount's own request, which
it aborts. A write in an `$effect` never makes that effect depend on the helper; read `connection.query` inside
`untrack` when the effect spreads it, or the effect runs again on each change the user makes. The same holds for
`reload()` and the intents (`table.onsearch`, `pager.onpage` and the others) called in an effect, for example to load
again when your own data changes: the effect runs again when the state you read in it changes, not when the answer
arrives or the request fails. `send` runs untracked there too, so read in the effect itself what it should follow; and
`connection.pager` is a value of the last answer, so read it inside `untrack`. "Reset table" still restores the sort of
the query you created the helper with.

## Ranked search results

A semantic search (pgvector, OpenSearch k-NN, a vector database) answers with rows in relevance order, best match
first. datatables-backend can do that; install `datatables-backend>=2.8.3,<3`, as earlier versions have known security
faults ([its advisories](https://github.com/hniedner/datatables-backend/security/advisories)). From 1.6.0, its `fetch`
takes that order as `ranked=`, a list of row keys, best first: it filters to the listed rows, and while the request
has no order the rows come in the list's order; a column order from the client applies as always. From 2.1.0 the server can run the search itself: on PostgreSQL with pgvector,
`fetch` takes `query_vector=`, the vector of the search text from your own model, and answers with at most `top_k`
rows (100 by default), nearest first while the request has no order. From 2.2.0 a table that declares
`full_text_search` also takes `query_text=`, the search text itself, and adds a ranking by words beside the vector.
From 2.4.0 `SQLTable` on SQLite with sqlite-vec takes `query_vector=` too, and `query_text=` alone keeps the `top_k`
rows the ranking by words puts first, so a search by words can be ranked as well. The recipe below holds for each.
Nothing changes on the wire, and the helper sends no order until the user sorts, so the table shows the best match first
with nothing set. A search option lets the user match by meaning or by words, shown only where the server has search
by meaning. This page of the consumer project, `src/routes/ranked/+page.svelte`, does so:

<!-- quick start: consumer/src/routes/ranked/+page.svelte -->

```svelte
<script lang="ts">
  import { untrack } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableSearchOption,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionHeldQuery,
    type ConnectionQuery,
  } from "@coding_doc/sveltedt/connection";
  import { scoreText, type Passage } from "../../lib/passages.ts";

  // What the page's load reports of your server: whether it has search by meaning, read once, at creation, as the
  // helper reads its options
  const { data }: { data: { semantic: boolean } } = $props();
  const semantic = untrack(() => data.semantic);

  const match: DataTableSearchOption = {
    id: "mode",
    label: "Match",
    // The first choice is the starting one, and the one a query given none, or a value no choice has, reads as
    choices: [
      { value: "meaning", label: "Meaning" },
      { value: "words", label: "Words" },
    ],
  };

  const columns: DataTableColumn<Passage>[] = [
    {
      id: "title",
      label: "Title",
      value: ({ row }) => row.title,
      sortable: ["asc"],
    },
    { id: "score", label: "Score", value: ({ row }) => scoreText(row) },
  ];

  // Your server's parameter for the mode, added from the query the request was built from; kept in a module of its
  // own, a server load adds it the same way to the request of `createConnectionRequest`
  function addMode(request: URLSearchParams, query: ConnectionQuery): void {
    if (query.searchSettings?.mode === "meaning")
      request.set("mode", "meaning");
  }

  async function send({
    request,
    signal,
    query,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
    query: ConnectionHeldQuery;
  }): Promise<unknown> {
    addMode(request, query);
    const answer = await fetch(`/ranked/passages?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  const connection = createConnection<Passage>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "title", name: "title", id: "title" },
    ],
    query: { limit: 10 },
    ...(semantic && { searchOptions: [match] }),
    onerror: (error) => console.error(error),
  });

  // A new search text returns to the best-first order, in one request
  const onsearch = (text: string): void => {
    connection.query = {
      ...connection.query,
      search: text,
      sort: [],
      offset: 0,
    };
  };

  // So does a new mode: its result is another list (settings equal to the current ones send nothing)
  const onsearchsettings = (next: Readonly<Record<string, string>>): void => {
    connection.query = {
      ...connection.query,
      searchSettings: next,
      sort: [],
      offset: 0,
    };
  };

  // The rows stand best first only by meaning, with a text, and with no order. While a new answer is on its way, the
  // caption keeps the words for the rows still on screen
  let said = false;
  const bestFirst = $derived.by(() => {
    if (!connection.table.busy)
      said =
        connection.query.searchSettings?.mode === "meaning" &&
        connection.query.search !== "" &&
        connection.query.sort.length === 0;
    return said;
  });
</script>

<DataTable
  {...connection.table}
  {onsearch}
  {onsearchsettings}
  searchOnEnter
  {columns}
  getRowId={({ row }) => row.id}
  caption={bestFirst ? "Passages, best match first" : "Passages"}
  regionLabel="Passages"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Passages pages" />
{/if}
```

- **One request per search.** `searchOnEnter` sends the text when the user presses Enter, so an embedding is
  computed once per search, not on every key. Without it, the search waits for `searchDelay` (400 ms by default)
  after the last key.
- **Unsorted is the best-first order.** With no sort in the query (the default; `sort: []` says the same), no header
  carries `aria-sort` and the rows stand in the server's order. Nothing in the table names that order, so say it
  where the user reads and hears the table's name, while it applies: in the caption, as above, which names it while
  the mode is by meaning, there is a search text and no sort (with no text your server passes no list).
- **Sorting by a column, and back.** A press on a header sorts by that column alone, and the next presses step it
  through its directions; the press past its last direction leaves the table unsorted, and the rows return to best
  first. `sortable: ["asc"]` makes that one press each way. Shift and a press add a column to the order or step one
  on, so from an order of several columns a plain press on the lead column's header steps it alone. An application
  control can clear the order in one step with `connection.table.onsort([])`; "Reset table" clears the search and the
  filters too, and returns the mode to the starting one.
- **A new search text, a new mode.** The helper's own `table.onsearch` and `table.onsearchsettings` keep the order,
  as a search does in DataTables. The `onsearch` and `onsearchsettings` above write the whole query at once (the
  order cleared, the first page) instead, so each new search or mode starts best first.
- **The search mode, only where the server has it.** `searchOptions` puts a labelled "Match" select beside the search
  field. Give it only when your server has search by meaning, as the page's load reports it: without the option the
  table shows no select and the requests are those of a plain search. The helper holds the mode in its query, so
  "Cancel" during a slow search by meaning returns the select to the mode of the rows on screen, and "Reset table" to
  the starting one. The wire has no name for the mode, so `send` adds your own parameter; the helper writes nothing of
  it into the request. Add a mode only when it is one of the option's choices: the helper reads a query that gives
  no mode, or a mode it does not know (from an old link or bookmark), as the first choice, "Meaning" here, and loads
  the first page under it. Where a server load gives the first page (`answer`), write the mode into the query that the
  load and the page share, `searchSettings: { mode: "meaning" }`: with none there, `addMode` sends no mode, and the
  page would show the matches by words as those by meaning.
- **A score column.** The rows are passed on as the server gives them, so a field your server adds, such as a
  similarity score or a matched passage, is a column like any other. Not every row need have it: a match by words can
  come without a score, and some databases send a decimal number as text. `src/lib/passages.ts` takes both:

<!-- quick start: consumer/src/lib/passages.ts -->

```ts
// A row of the ranked search: a passage with its score, as the server gives it. A match by words can come without a
// score, and some databases send a decimal number as text
export interface Passage {
  id: string;
  title: string;
  score?: number | string | null;
}

// The score with two decimals, or nothing for a value that is no number. A `value` that throws would leave the rows of
// the search before on screen
export function scoreText({ score }: Passage): string {
  const number =
    typeof score === "string" && score.trim() !== "" ? Number(score) : score;
  return typeof number === "number" && Number.isFinite(number)
    ? number.toFixed(2)
    : "";
}
```

The test site's ranked page (`/ranked.html`) answers its search by meaning from datatables-backend 1.6.0's recorded
answers to a ranked list of row keys, and its search by words from a stand-in over the rows those answers hold. Its
browser test, in Chromium, Firefox and WebKit, proves the points above but the score column:

- the first request, sent with no order, shows the rows best first, with no `aria-sort`;
- a press on Name, by pointer or by keyboard, shows them by name, with `aria-sort` on Name;
- the next press shows them best first again;
- a new search text sends nothing until Enter, even well past the search delay, and that search clears the order;
- "Match" by words sends no mode, and back by meaning `mode: "meaning"` beside the ranked request, as `addMode` adds
  it, with the select keeping focus and the caption naming the best-first order only by meaning;
- a change of mode clears a sort by name, and its count is spoken;
- text typed and not applied stays through a change of mode;
- "Reset table" returns the mode to meaning;
- "Cancel" during a slow change of mode returns the select to meaning, with the rows on screen;
- the select stays while the search field shows its text-too-long alert;
- with the page's load reporting no search by meaning (`?semantic=off`), there is no select, and the request is the
  ranked one as before.

The page's server reads the mode from the request and answers a search by meaning only when the rest of it equals a
recorded one, so each of these also proves the request sent. The select's return to the applied mode when an
application ignores a choice, and its absence from a column's filter dialog, are proved by the unit tests, in jsdom;
`scoreText` has a test of its own.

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

// The text at `key`, or "" when it is absent or one the table's fields never give: longer than they accept, with white
// space around it, or with a control character in it
function text(params: Params, key: string): string {
  const value = params.get(key) ?? "";
  return [...value].length > MAX ||
    value !== value.trim() ||
    /\p{Cc}/u.test(value)
    ? ""
    : value;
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
field by field, as the section above asks, so the query it gives is one the helper accepts. Use the same `parse`, with
the same input, in the server load and in the page: the helper takes the load's answer as the answer to the query the
page gives it, and cannot tell when the two differ.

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
  import { navigating, page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { format, LIMIT, map, parse } from "../../lib/url-query.ts";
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

  // The address shown. A shallow navigation, as this page makes, leaves `page.url` at the address the page was loaded
  // with
  const address = $derived(page.shallow?.url ?? page.url);
  // Not this page's to read or write: the address of a dialog your application opens over it by a shallow navigation, and
  // any while the reader's own link to another page is loading, which a new address would cancel
  const elsewhere = $derived(
    [address, navigating.to?.url].some(
      (url) => url && url.pathname !== page.url.pathname,
    ),
  );

  // The helper starts with the address's query, and with the first page the server loaded where it is that query's. It is
  // not after Back from another page to an address this page wrote: the server's load ran for `page.url`
  const start = untrack(() =>
    parse((elsewhere ? page.url : address).searchParams),
  );
  const loaded = untrack(
    () => format(parse(page.url.searchParams)) === format(start),
  );
  const connection = createConnection<Order>({
    send,
    columns: map,
    query: start,
    answer: untrack(() => (loaded ? data.answer : undefined)),
    onerror: (error) => console.error(error),
  });

  // The query of the address as this page last read or wrote it
  let known = format(start);

  // The address to the helper: on Back and Forward, the query of the address reached. An address the page wrote itself
  // is known: it can arrive after the reader's next press, which it must not undo.
  $effect(() => {
    if (elsewhere) return;
    const query = parse(address.searchParams);
    const text = format(query);
    if (text === known) return;
    known = text;
    untrack(() => (connection.query = query));
  });

  // The helper to the address, once the page asked for is there: compared as `format` writes them, so an address
  // written otherwise (`+` or `%20`, other keys) is not rewritten while it holds the same query; and compared with the
  // address written last. The navigation is shallow: it changes the address at once and loads nothing, as the helper
  // loads the rows, and it keeps focus and scroll where they are. A search replaces the history entry rather than add
  // one per word, and so does a page that takes the place of one past the last, which Back would only leave again.
  $effect(() => {
    const { query, table } = connection;
    if (elsewhere || table.busy || table.status === "loading") return;
    untrack(() => {
      const shown = parse(address.searchParams);
      const next = format(query);
      if (next === known) return;
      known = next;
      void goto(next === "" ? address.pathname : `?${next}`, {
        shallow: true,
        replace:
          query.search !== shown.search ||
          // Only the page differs, and the one shown is past the end
          (next === format({ ...shown, offset: query.offset }) &&
            (shown.offset ?? 0) >= (connection.pager?.total ?? Infinity)),
      });
    });
  });

  // "Reset table" clears the sort too: the helper's own `onreset` would bring back the one of the address it began with.
  // Where nothing is left to clear it asks again, as after an answer the table cannot show
  function reset(): void {
    if (format(connection.query) === "") connection.reload();
    else connection.query = { limit: LIMIT };
  }
</script>

<DataTable
  {...connection.table}
  onreset={reset}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Orders pages" />
{/if}
```

Two effects keep the two in step. The first writes the address's query to the helper, which on Back and Forward asks
for that page; an address the page wrote itself it leaves alone. The second writes the helper's query to the address
with `goto`. It compares the two as `format` writes them, not as text: an address that writes a space as `%20`, or
carries a key of its own, is not rewritten while it holds the same query; the page's next change of the query writes
the address as `format` does, without those keys. The address also outlives a change of user, with the search in it:
on sign-in and sign-out [load the page's bare address](own-server.md#when-the-user-changes-on-an-open-page). It waits
until the page asked for is there, since the helper can still change the query then: a page past the last one becomes
the last one. A changed search replaces the history entry, so Back does not step through each word typed, and so does
the last page in place of one past it; any other change adds one.

Changed in 1.5.0: the navigation is `shallow`, so the address changes at once and SvelteKit runs no `load` for it; the
helper loads the rows. A press during Back, or a page turned right after a search, has no navigation of the table to
wait for. While a link of yours to another page is loading, the page writes no address, as that would cancel the link;
and it leaves alone the address of a dialog that your application opens over it by a shallow navigation of its own, where
that address has another path. A dialog that only adds a key to this page's address, such as `?dialog=7`, needs a
condition of its own in `elsewhere`.
What that means for the rest of your application:

- `page.url` stays the address the page was loaded with. The address shown is `page.shallow?.url ?? page.url`, as in
  the page above. A layout that loads or shows something for each address does not see the table's changes; read the
  address the same way there.
- After Back from another page, too, the server's load runs for `page.url`. So the page starts with the query of the
  address shown, and leaves the load's answer out where it answers another query. (Since 1.6.0. Before, the first rows
  stood under the number of the page reached until its own rows came.)
- `beforeNavigate` is still called. In a guard for unsaved work, `if (navigation.shallow) return;` lets the table's
  changes pass. A guard that cancels them leaves the address at the page before, until the next change.
- `shallow`, `replace` and `page.shallow` are SvelteKit 3's; the page is tested with 3.5.3. In SvelteKit 2, read
  `page.url` and write with `goto` and `keepFocus: true, noScroll: true` and `replaceState`: there the navigation is a
  full one, and where a layout loads something for each address, a press made during it can be lost.

## Keeping the column state on your server

The table does not store which columns a user hid, how they ordered them or how wide they made them: it shows the
`columnState` it is given and calls `oncolumnstate` with the next one. To keep it across visits, your application
loads it with the first page and saves each change, the role of DataTables' `stateSave` with `stateLoadCallback` and
`stateSaveCallback`. The connection helper takes no part, and its requests are the same whatever the table shows. The
sort is not part of it: the helper holds the sort in its query, and "Reset table" restores the query's initial sort,
so a saved sort restored there would become the one Reset brings back. Give an `onreset` of your own there, as the page
in the section above does.

The consumer project's page `src/routes/column-state/+page.svelte` keeps each visitor's column state on its server.
One module reads a stored state and posts the changes:

<!-- quick start: consumer/src/lib/column-state.ts -->

```ts
// The column state the column-state page keeps on its server: `read` builds it from a stored value, and `saver` posts
// each change the user makes. A stored value outlives your releases and the table shows its invalid-input alert for a
// state of the wrong shape, so `read` takes each field only where it has its type; ids that name no column are kept,
// as the table ignores them, but for `__proto__`, which SvelteKit refuses to write into a page.
import type { DataTableColumnState } from "@coding_doc/sveltedt";

// At most as many ids as a table of yours has columns
const MAX = 100;
const ids = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((id) => typeof id === "string")
    ? value
    : undefined;

export function read(stored: unknown): DataTableColumnState {
  const { hidden, order, widths } =
    typeof stored === "object" && stored !== null
      ? (stored as Record<string, unknown>)
      : {};
  return {
    // The table adds a hidden column's id at the end, so the last ones are of today's columns
    hidden: ids(hidden)?.slice(-MAX) ?? [],
    order: ids(order)?.slice(0, MAX) ?? null,
    // Always given, so the columns stay resizable for a first visit and for a state saved before they were. The last
    // ones where there are more, as a table whose columns were replaced over time keeps the widths of the old ones
    widths:
      typeof widths === "object" && widths !== null && !Array.isArray(widths)
        ? Object.fromEntries(
            Object.entries(widths)
              .slice(-MAX)
              .filter(
                ([id, width]) => id !== "__proto__" && Number.isFinite(width),
              ),
          )
        : {},
  };
}

// How long a save may take, in milliseconds, before the next one is sent. Yours to choose: well above your slowest
// save. Giving up does not stop the server: a save it stores late can overwrite the newer one
const WAIT = 30_000;

// Posts each state it is given, one request at a time: a state given while one is on its way waits, and a later one
// replaces it, so a held key or a quick series of changes sends the first and the last. `keepalive` lets the post on
// its way finish when the user leaves the page; a state still waiting is lost. A failed post is logged; the page keeps
// showing the state. `stop` drops the state that waits and saves none after it, for when the page's user changes: call it
// before the sign-in or the sign-out is sent, or the state would be saved for the next. A post that has no answer after
// `WAIT` counts as failed, or it would hold back every later one.
export function saver(): {
  save: (state: DataTableColumnState) => void;
  stop: () => void;
} {
  let sending = false;
  let stopped = false;
  let waiting: DataTableColumnState | undefined;
  async function post(state: DataTableColumnState): Promise<void> {
    sending = true;
    try {
      const answer = await fetch("/column-state/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(state),
        keepalive: true,
        signal: AbortSignal.timeout(WAIT),
      });
      if (!answer.ok)
        console.error(`The column state was not saved: ${answer.status}.`);
    } catch (error) {
      console.error("The column state was not saved.", error);
    }
    sending = false;
    const next = waiting;
    waiting = undefined;
    if (next) void post(next);
  }
  return {
    save: (state) => {
      if (stopped) return;
      if (sending) waiting = state;
      else void post(state);
    },
    stop: () => {
      stopped = true;
      waiting = undefined;
    },
  };
}
```

The server load reads the visitor's saved state with the first page, so the server's HTML already shows the saved
order and hidden columns. It passes the state through `read` even though the route stores only what `read` gave: a
state your database holds from an earlier release, or that other code wrote, may no longer have the shape the table
takes, and the table would show its invalid-input alert in place of the rows. The widths are set in the browser, as a
strict content-security policy refuses them in the markup, so they apply once the page hydrates. The HTML is one
visitor's, so the load tells caches not to keep it:

<!-- quick start: consumer/src/routes/column-state/+page.server.ts -->

```ts
// The first page and the visitor's saved column state, both loaded on the server, so its HTML shows the saved order
// and hidden columns. The state goes through `read`, as anything stored does.
import type { PageServerLoad } from "./$types";
import { createConnectionRequest } from "@coding_doc/sveltedt/connection";
import { read } from "../../lib/column-state.ts";
import { firstAnswer } from "../../lib/first-answer.ts";
import { fields, map, query } from "../../lib/first-page.ts";
import { newVisitor, states, VISITOR } from "../../lib/server/column-states.ts";

export const load: PageServerLoad = async ({ cookies, fetch, setHeaders }) => {
  // One visitor's page: no cache may keep it for another
  setHeaders({ "cache-control": "private, no-store" });
  let visitor = cookies.get(VISITOR);
  if (visitor === undefined || !states.has(visitor)) {
    visitor = newVisitor();
    // A year. SvelteKit makes it `secure` unless the request is http://localhost (adapter-node takes every request
    // as https unless ORIGIN says otherwise: to try the build over plain http, set ORIGIN=http://localhost:<port>).
    // Over plain http elsewhere (http://127.0.0.1 too, in WebKit) the browser does not send it back: nothing is saved.
    cookies.set(VISITOR, visitor, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return {
    columnState: read(states.get(visitor)),
    answer: await firstAnswer(
      fetch,
      createConnectionRequest({ columns: map }, query),
      fields,
    ),
  };
};
```

This example keeps the states in a map in memory, by a visitor cookie the load gives out, at most 1,000 of them
([`src/lib/server/column-states.ts`](../../consumer/src/lib/server/column-states.ts)); your application keeps them in
its database, by its signed-in user.

The route the page posts each change to names the checks your own route makes:

<!-- quick start: consumer/src/routes/column-state/state/+server.ts -->

```ts
// The route the column-state page posts each change of its column state to. It changes data, so your application's
// own checks come first: the signed-in user from your authentication, where this example takes the visitor's cookie,
// and a defence against cross-site requests. A page of another site can post a form or plain text without asking,
// which SvelteKit's origin check (`csrf`, on by default) refuses; it can post JSON only after a CORS preflight, which
// this app does not answer, so the route takes JSON only. If your app allows credentialed CORS requests from other
// origins, add a CSRF token.
import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { read } from "../../../lib/column-state.ts";
import { states, VISITOR } from "../../../lib/server/column-states.ts";

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const POST: RequestHandler = async ({ cookies, request }) => {
  // The media type, before any parameter (`; charset=utf-8`), in any case: it is JSON all the same, and a page of
  // another site still needs the preflight for it
  const type = request.headers.get("content-type")?.split(";").at(0)?.trim();
  if (type?.toLowerCase() !== "application/json")
    error(415, "Send the column state as JSON.");
  // The body's declared length, before it is read: 16,000 bytes hold the state of 100 columns whose ids
  // have up to 40 characters. A body sent without
  // one (chunked) is refused too.
  const length = request.headers.get("content-length");
  if (length === null || !(Number(length) <= 16000))
    error(413, "The column state is too large.");
  // Only a visitor the page's load gave out
  const visitor = cookies.get(VISITOR);
  if (visitor === undefined || !states.has(visitor))
    error(401, "Open the page first.");
  // Stored as `read` gives it, so a body of the wrong shape stores the default
  states.set(visitor, read(parse(await request.text())));
  return new Response(null, { status: 204 });
};
```

The page ([`src/routes/column-state/+page.svelte`](../../consumer/src/routes/column-state/+page.svelte)) is the
first-page page with `columnState` from the load, held in `$state.raw`, and an `oncolumnstate` that sets it at once and
then gives it to `saver`. It has two columns, Order, sortable in both directions, and Code, with no filter: a second
column is what makes a column state visible.

Compared with DataTables' `stateSave`:

- The state is saved on each change the user makes, not on every draw, so paging and sorting send no saves.
- It is loaded with the page, not before the table draws in the browser, so nothing waits: the order and the hidden
  columns are in the server's HTML, and only the widths apply once the page hydrates.
- The widths are kept too; DataTables' own state keeps none.
- A state saved before you added or removed a column still applies: ids that name no column change nothing, and the
  columns it does not name follow the named ones, in their given order. Nothing expires; DataTables drops a state
  older than `stateDuration`.
- A failed save is logged and not sent again, and the page keeps showing the state until it is reloaded. One without an
  answer after 30 seconds (`WAIT`) counts as failed, and a change that waits behind it is then sent. If the server still
  stores the late one after the newer, the next visit shows the older state, so choose `WAIT` well above your slowest
  save. A proxy before several servers that gives up earlier has the same effect: let it wait as long.
- Reloaded while a save is on its way, the page can still show the state before it, and the next change then replaces
  the saved one with that state and the change.
- With the page open in two tabs, the last change saved wins.
- If the user can change while the page stays, [load the page
  afresh](own-server.md#when-the-user-changes-on-an-open-page): the state of the one before would else be shown to the
  next, and saved for them at their first change. The page's `onDestroy` drops a change that still waits as the page
  is left.
- `keepalive` lets the save on its way finish when the user leaves the page; a change still waiting behind it is lost.
