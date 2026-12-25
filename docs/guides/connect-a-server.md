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
  // The table's own fields send at most 255 characters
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
100, and the length of each text (the table's own fields send at most 255 characters); and check access as on every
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
  many as are left: the table draws the rows it gets, and its counts and pages follow what it asked for. A server that
  caps the length below a size your page offers leaves out rows without a word, so refuse such a length, as the [route
  on your own server](own-server.md) does, and offer no such size. An answer without rows whose `recordsFiltered` is
  above 0 and no more than `start` means a page past the last one: the helper then asks once for the last page.
- `order[i][column]` is the index of the map entry that serves the sorted column (the first entry whose `id` is the
  column's id), `order[i][dir]` is `asc` or `desc`, and `order[i][name]` is that entry's `name`. No sort sends no
  `order` key.
- A text filter sends its text as the user applied it, with `regex=false`. A categorical filter with options selected
  sends `^(v1|v2|…)$`, the selected values in the order of `selected`, each of `/ . * + ? | ( ) [ ] { } \ $ ^ -`
  escaped by a backslash, with `regex=true`. A column with nothing applied sends `""` and `false`.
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

Other fields are ignored. Any other answer is a failure; so is an answer whose `error` is true, whatever its counts
and rows hold, and a `send` that rejects or throws: the table shows its failed state with "Try again", its rows stay
as they were, and `onerror` is called once. For an answer the error names the first check that failed and holds no
value from the answer but `code` (the answer's `errorCode` when that is a string, else `null`); for a rejection it is
the rejection itself. No text from the answer is shown.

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
// first page in the browser and the table shows its own failed state, with "Try again", if that fails too. The line
// names the kind of failure, never the answer's body: a backend's error text can carry its internals.
// `fields` are the fields of a row that the page shows.
import { plainRows } from "./plain-rows.ts";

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

When the route answers an error status, a body that is not JSON, not an object or no page of rows, or the request
itself fails, `firstAnswer` writes one line to the server's log and the page gets no `answer`: the helper then asks for
the first page in the browser, so a passing fault still shows rows, and a lasting one shows the table's failed state
with "Try again", as any failed request does. An answer that reports an `error` is the backend's own failure: it goes
to the page, which starts failed with "Try again", and the log gets one line saying so. No line holds the body, an
error answer's text, or a fetch error's message, which can repeat the whole address, a token included.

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
// its text, which is what a cell shows of it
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

function plain(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  try {
    // A date as a database driver gives one: the form a column of `type: "date"` reads, the same in every time zone
    if (value instanceof Date) return value.toISOString();
    return `${value as unknown as string}`;
  } catch {
    // Such as {"toString": 1}, a list nested too deep to be written out, or an invalid date
    return "";
  }
}
```

Where users may see different rows, the page is one user's too: call
`setHeaders({ "cache-control": "private, no-store" })` in the load, so that no cache keeps it for another.

The page is the connection page above, with the map and query imported and one more option, `answer: data.answer`.
The helper shows that answer from the start, in the server's HTML too, and sends nothing on mount; its first request,
on a page, sort, filter or search change, sends `draw=2`, as DataTables does after `deferLoading`. An `answer` the
helper cannot read, such as one with `error` set, is a failure like any other: the table starts in its failed state
with "Try again", and `onerror` is called once, in the browser.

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
first. From 1.6.0, datatables-backend's `fetch` takes that order as `ranked=`, a list of row keys, best first:
it filters to the listed rows, and while the request has no order the rows come in the list's order; a column order
from the client applies as always. From 2.1.0 the server can run the search itself: on PostgreSQL with pgvector,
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
  import { DataTable } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableSearchOption,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionHeldQuery,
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
  function addMode(request: URLSearchParams, query: ConnectionHeldQuery): void {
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

  // The rows stand best first only by meaning, with a text, and with no order
  const bestFirst = $derived(
    connection.query.searchSettings?.mode === "meaning" &&
      connection.query.search !== "" &&
      connection.query.sort.length === 0,
  );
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
  the first page under it.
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

  // The query of the address as this page last read or wrote it
  let known = untrack(() => format(parse(page.url.searchParams)));

  // The address to the helper: on Back and Forward, the query of the address reached. An address the page wrote itself
  // is known: it can arrive after the reader's next press, which it must not undo.
  $effect(() => {
    const query = parse(page.url.searchParams);
    const text = format(query);
    if (text === known) return;
    known = text;
    untrack(() => (connection.query = query));
  });

  // The helper to the address, once the page asked for is there: compared as `format` writes them, so an address
  // written otherwise (`+` or `%20`, other keys) is not rewritten while it holds the same query; and compared with the
  // address written last, which may still be on its way. A search replaces the history entry rather than add one per
  // word, and so does a page that takes the place of one past the last, which Back would only leave again, and a return
  // to the address still shown; `reset: false` keeps focus and scroll where they are.
  $effect(() => {
    const { query, table } = connection;
    if (table.busy || table.status === "loading") return;
    untrack(() => {
      const shown = parse(page.url.searchParams);
      const next = format(query);
      if (next === known) return;
      known = next;
      void goto(next === "" ? page.url.pathname : `?${next}`, {
        reset: false,
        replace:
          next === format(shown) ||
          query.search !== shown.search ||
          // Only the page differs, and the one shown is past the end
          (next === format({ ...shown, offset: query.offset }) &&
            (shown.offset ?? 0) >= (connection.pager?.total ?? Infinity)),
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

Two effects keep the two in step. The first writes the address's query to the helper, which on Back and Forward asks
for that page; an address the page wrote itself it leaves alone, as that can arrive after the reader's next press,
where a layout loads something for each address. The second writes the helper's query to the address with `goto`, also
while an earlier address is on its way. It compares the two as `format` writes them, not as text: an address that
writes a space as `%20`, or carries a key of its own, is not rewritten while it holds the same query; the page's next
change of the query writes the address as `format` does, without those keys. The address also outlives a change of
user, with the search in it: on sign-in and sign-out [load the page's bare
address](own-server.md#when-the-user-changes-on-an-open-page). `reset: false` keeps focus on the control the reader
pressed and the page where it was scrolled. `reset` and `replace` are SvelteKit 3's names; in SvelteKit 2 write
`keepFocus: true, noScroll: true` and `replaceState`. It waits until the page asked for is there, since the helper can
still change the query then: a page past the last one becomes the last one. A changed search replaces the history
entry, so Back does not step through each word typed, and so does the last page in place of one past it; any other
change adds one.

Limits, where a navigation takes a while, as with a layout that loads something for each address, or is cancelled:

- A press made while Back is on its way can be lost, and so can Back while a page asked for by a press is loading. The
  address and the table agree in the end.
- A page turned while a search's address is still on its way takes that address's place in the history.
- When a guard of yours (`beforeNavigate`) cancels the navigation, the table shows the page asked for and the address the
  one before, until the next change.

## Keeping the column state on your server

The table does not store which columns a user hid, how they ordered them or how wide they made them: it shows the
`columnState` it is given and calls `oncolumnstate` with the next one. To keep it across visits, your application
loads it with the first page and saves each change, the role of DataTables' `stateSave` with `stateLoadCallback` and
`stateSaveCallback`. The connection helper takes no part, and its requests are the same whatever the table shows. The
sort is not part of it: the helper holds the sort in its query, and "Reset table" restores the query's initial sort,
so a saved sort restored there would become the one Reset brings back. Keep it in the address instead, as the section
above shows.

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
  Array.isArray(value) &&
  value.length <= MAX &&
  value.every((id) => typeof id === "string")
    ? value
    : undefined;

export function read(stored: unknown): DataTableColumnState {
  const { hidden, order, widths } =
    typeof stored === "object" && stored !== null
      ? (stored as Record<string, unknown>)
      : {};
  return {
    hidden: ids(hidden) ?? [],
    order: ids(order) ?? null,
    // Always given, so the columns stay resizable for a first visit and for a state saved before they were
    widths:
      typeof widths === "object" &&
      widths !== null &&
      !Array.isArray(widths) &&
      Object.keys(widths).length <= MAX
        ? Object.fromEntries(
            Object.entries(widths).filter(
              ([id, width]) => id !== "__proto__" && Number.isFinite(width),
            ),
          )
        : {},
  };
}

// Posts each state it is given, one request at a time: a state given while one is on its way waits, and a later one
// replaces it, so a held key or a quick series of changes sends the first and the last. `keepalive` lets the post on
// its way finish when the user leaves the page; a state still waiting is lost. A failed post is logged; the page keeps
// showing the state. `stop` drops the state that waits and saves none after it, for when the page's user changes: call it
// before the sign-in or the sign-out is sent, or the state would be saved for the next.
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
- A failed save is logged, and the page keeps showing the state until it is reloaded.
- With the page open in two tabs, the last change saved wins.
- If the user can change while the page stays, [load the page
  afresh](own-server.md#when-the-user-changes-on-an-open-page): the state of the one before would else be shown to the
  next, and saved for them at their first change. The page's `onDestroy` drops a change that still waits as the page
  is left.
- `keepalive` lets the save on its way finish when the user leaves the page; a change still waiting behind it is lost.
