# SvelteDT

[![CI](https://github.com/hniedner/sveltedt/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hniedner/sveltedt/actions/workflows/ci.yml?query=branch%3Amain)
[![CodeQL](https://github.com/hniedner/sveltedt/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/hniedner/sveltedt/actions/workflows/github-code-scanning/codeql)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/hniedner/sveltedt/badge)](https://scorecard.dev/viewer/?uri=github.com/hniedner/sveltedt)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17463/badge)](https://www.bestpractices.dev/projects/17463)
[![licence](https://img.shields.io/github/license/hniedner/sveltedt)](LICENSE)
[![tested with Svelte](https://img.shields.io/github/package-json/dependency-version/hniedner/sveltedt/dev/svelte?label=tested%20with%20Svelte)](package.json)
[![TypeScript](https://img.shields.io/github/package-json/dependency-version/hniedner/sveltedt/dev/typescript?label=TypeScript)](package.json)

A data table for Svelte 5 (5.57.1 or later), inspired by DataTables, built to be accessible and usable under a strict content-security
policy.

SvelteDT brings the utility of DataTables (datatables.net) to Svelte 5: a data table for server-side and client-side
data, built idiomatically for Svelte with components, props, callbacks and snippets rather than as an imitation of
DataTables' JavaScript API. It is styled by one stylesheet and prefixed tokens that work with any CSS approach, Tailwind
4 included. Two adoption paths are first-class: a new project, and a project migrating from DataTables, which keeps its
server-side backend working through a connection helper and maps its options with a migration guide. SvelteDT is an
independent project, not affiliated with or endorsed by DataTables.

## Quick start

The package is `@coding_doc/sveltedt` on npm, 0.1.0 the first release (npm refused the bare name `sveltedt` as too
similar to an existing package); if npm grants the bare name later, the package moves there and `@coding_doc/sveltedt`
is deprecated with a pointer to it. Every block below that is a file of the
[consumer project](consumer/), two SvelteKit apps (one without Tailwind, one with Tailwind 4) the tests install the
packed package into and run in Chromium, Firefox and WebKit, is checked to equal that file, so the code runs as shown.

Add the package to a SvelteKit app (SvelteKit bundles development dependencies into the app's server build):

```sh
pnpm add -D @coding_doc/sveltedt
```

Import the stylesheet once. In an application without Tailwind, import it in the root layout,
`src/routes/+layout.svelte`:

<!-- quick start: consumer/plain/src/routes/+layout.svelte -->

```svelte
<script lang="ts">
  import type { Snippet } from "svelte";
  import "@coding_doc/sveltedt/styles.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
```

In a Tailwind 4 application, import it into the components layer of the main CSS file, `src/app.css`, after Tailwind:

<!-- quick start: consumer/src/app.css -->

```css
@import "tailwindcss";
@import "@coding_doc/sveltedt/styles.css" layer(components);
```

and import that file in the root layout, `src/routes/+layout.svelte`:

<!-- quick start: consumer/src/routes/+layout.svelte -->

```svelte
<script lang="ts">
  import type { Snippet } from "svelte";
  import "../app.css";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
```

A first table, `src/routes/+page.svelte`, with a sortable column and a pager:

<!-- quick start: consumer/src/routes/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableSortEntry,
  } from "@coding_doc/sveltedt";
  import { orders } from "../lib/orders.ts";
  import type { Order } from "../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  // The table shows the rows it is given and reports what the user asks for; the page sorts and pages them.
  let sort = $state<DataTableSortEntry[]>([]);
  let offset = $state(0);
  let limit = $state(25);

  function onsort(next: DataTableSortEntry[]): void {
    sort = next;
    offset = 0;
  }
  function onpage(next: number): void {
    offset = next;
  }
  function onsize(next: number): void {
    offset -= offset % next;
    limit = next;
  }

  const sorted = $derived(
    sort[0] === undefined
      ? orders
      : orders.toSorted(
          (a, b) =>
            a.name.localeCompare(b.name) *
            (sort[0]?.direction === "desc" ? -1 : 1),
        ),
  );
  const visible = $derived(sorted.slice(offset, offset + limit));
</script>

<DataTable
  rows={visible}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  {sort}
  {onsort}
/>
<Pagination
  {offset}
  {limit}
  total={sorted.length}
  sizes={[10, 25]}
  label="Orders pages"
  {onpage}
  {onsize}
/>
```

Its rows, `src/lib/orders.ts`:

<!-- quick start: consumer/src/lib/orders.ts -->

```ts
// 20 example orders, in no particular order. Your rows come from your own data; each needs a unique, stable id.
export interface Order {
  id: string;
  name: string;
}

const NUMBERS = "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08";

export const orders: readonly Order[] = NUMBERS.split(" ").map((number) => ({
  id: `o${number}`,
  name: `Order ${number}`,
}));
```

The table keeps no copy of the data: it shows the rows, the sort and the page it is given, and reports what the user
asks for through `onsort`, `onpage` and `onsize`; the page answers. With a server, the server sorts and pages instead,
and the connection helper (`@coding_doc/sveltedt/connection`, below) turns those requests into DataTables server-side
requests and their answers back into rows, as the next section shows. Tokens, colours and classes are in
[the styling guide](docs/styling.md).

## Connect a server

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

A server refuses what it cannot answer, such as an invalid page or a filter it does not accept, in one of two ways:
with an HTTP error status, as this route does, or with HTTP 200 and an answer whose `error` is set. The helper reports
either once to `onerror`, and the table shows its failed state with "Try again"; no text from the server is shown.
For words of your own, pass the text you choose as `messages.failed` of `DataTable`. To choose by the kind of failure,
read it in `onerror`: an answer with `error` arrives as an error whose `code` is the answer's `errorCode` when that is
a string, else `null`; an HTTP error arrives as what your `send` throws, so give that error what you need (this page's
`send` throws a plain `Error` that names the status). The full guide for server implementers is not part of 0.1.0.

## Rows the application holds

New in 0.3.0: the local data source sorts, filters, searches and pages rows your page already holds, with the same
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

The search follows DataTables' smart search: words in any order, quoted phrases, `!` to exclude a word, case and
accents ignored. The order and the search depart from DataTables where [departures](docs/departures.md) DEP-18 to
DEP-21 say, and the page that new rows leave where DEP-70 says. Every option is in the API reference: [the wrapper](docs/api/local.md) and
[the query function](docs/api/query.md).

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
(proved by LOCAL-43 of the [local data source's spec](spec/local.md)):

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

**Failures.** A sort the values cannot order, a filter on a column the map lacks, a `rows` function that throws or
new rows that fail go to `onerror`, or to the console without it. `onerror` is optional here and required in the
connection helper: a failure here comes from your page's own rows, column map or query, which the console shows while
you develop it, while the helper's come at run time from a network and a server your application must handle. A
refused change (a sort or a filter) leaves the table as it was and shows nothing, so give `onerror` when the page must
tell the user. With no page to show (a failure at creation, or new rows that fail), `status` is `"failed"` and the
table shows its failed notice, and `pager` is `undefined`, at any time; the connection helper's `pager` is `undefined` only before its first answer, so a
page that switches from one to the other keeps the `{#if source.pager}` around `Pagination`. The table offers no "Try
again": the source answers again when new rows arrive or a later change is answered.

**On a server.** The query function, `createLocalQuery` from `@coding_doc/sveltedt/query`, runs in plain Node with no
bundler and no Svelte: it takes the rows, the column map and the locale, and answers a query with one page and the
two counts the pager shows. The test site's route `/api/orders` answers the connection page with it. A search's cost
grows with the rows times the searchable cells times the words of the search text, and on a server the client chooses
that text. Measured in Node 26 on a laptop, with every word found in every row: 10,000 rows of 3 columns took 217 ms
for a search of 1,000 one-letter words (2 KB) and 828 ms for 4,000 (8 KB), and 100,000 rows took 16 seconds for
8,000 (16 KB), about 7 ns per row, cell and word. A server
route that passes a client's query to `createLocalQuery` caps the length of its search and filter texts first; the
table's own fields send at most 255 characters (`maxLength`).

## Status: 0.1.0

0.1.0 is the first release, published to npm with provenance on 2026-12-04. Below 1.0 a minor version may break; the
release notes say when. What 0.1.0 does not do yet is listed in
[What 0.1.0 does not do yet](#what-010-does-not-do-yet). What 0.1.0 holds:

- the read-only table: rows in the order given, text or snippet cells, a caption and a labelled region; every
  function and snippet it calls for a row or a cell takes one object (`value({ row })`, `getRowId({ row })`, a
  `cell` snippet's `{ row, column }`);
- the wide table: the region scrolls sideways when the table is wider than it, and only then is a Tab stop, so the
  arrow keys scroll it once it has focus; its focus indicator is the browser's own ring, the caption is hidden visually
  and still names the table, hovering or focusing shows nothing new, and Tab follows the reading order (heading
  controls, actions, the region, then the cells row by row). Proved in Chromium, Firefox and WebKit on the test site's
  table page (`/table.html`). axe finds no serious or critical violation in the loading, failed, empty, ready, busy,
  focused-region and invalid-input states, there and on `/table-plain.html` (the package stylesheet, the site's layout
  rules and no token), whose focus ring also shows; axe's incomplete (undecidable) items are left to manual review.
  Mounting, new rows, state changes and unmounting leave the window where it was (observed for two frames).
  Limits: "loading" is read at whatever moment the real clock gives (A11Y-25 owns its sub-states); a focused region that
  stops overflowing loses its Tab stop and focus is not moved (not tested); the stop follows widths, not the
  stylesheet (without the package stylesheet the region is no scroll container, yet a table wider than it still makes
  it a stop); a height cap on the region is not supported (the region
  would scroll vertically without a stop); without `ResizeObserver` (a jsdom test) the region is never a stop;
- the alert for invalid input (an empty caption, missing or duplicate column ids and labels, columns, or rows while
  ready, that are not a list, empty, duplicate or unreadable row ids), shown instead of a wrong table;
- row ids that are strings or finite numbers, as server JSON gives them;
- the loading, failed and busy states: the loading text in a status element, the failure in an alert, `aria-busy`
  on the table, the rows kept while busy, and the row count in a polite live region, its digits grouped the
  English way ("1,000") whatever the runtime's locale;
- the stopped state: `status="stopped"` shows "Loading stopped" in one cell where the rows would be, with the header
  kept and no empty message, as plain text and not as an alert;
- slow loads: after 1 second of loading or busy the table adds a progress indicator element, hidden from assistive
  technology and kept at least 500 ms, drawn as a bar along the foot of the status line that pulses (grows from its
  centre once a second) for 5 seconds and then rests full (it rests from the start under `prefers-reduced-motion`), and
  after 5 more seconds the status element also says "Still loading", added once for screen readers. From the first load
  or refetch until it unmounts the table keeps a status line above the region. Once that line has appeared, the
  indicator, "Still loading" and "Cancel" can appear and go, and a load that ends in a ready answer can take them away,
  without moving the table. A table that never loads has no status line; any other table moves down once, by at most the
  height of that line, when its first load or refetch starts (measured for a table mounted ready; for one mounted in
  another state the move is that line less what it replaces, not browser-proved). A load that ends in failure adds a
  line: the failed notice, an element with `role="alert"`, sits between the status line and the region. Limits: the
  words and "Cancel" sit on one line while they fit, and "Cancel" wraps in a line too narrow for both; an application
  style that makes "Cancel" taller than the line moves the table; a second press at the same spot, made right after the
  press that starts the first load or refetch, lands on what is now one line above the control it aimed at, because that
  control moved down. Proved in Chromium, Firefox and WebKit on the test site's slow-load page, except the last limit
  and the move of a table mounted in another state;
- the two buttons of a slow load: with `oncancel` a "Cancel" button after the status element while "Still loading"
  shows, and with `onretry` a "Try again" button after the stopped or failed table, never beside the invalid-input
  alert; a press calls its callback once with no argument, ignores what it returns, and changes nothing on screen
  by itself (a double press calls it twice); the status element also says "Loading stopped" once when `status` becomes
  `stopped`. When new props remove a focused "Cancel" or "Try again", focus moves to the table without scrolling
  (proved in Chromium, Firefox and WebKit on the test site's slow-load page), and the table can take focus only until
  focus leaves it. If the window loses focus right after the move, for example when the user switches window, the table
  gives up that focus while it is still the active element and focus lands on the page body. With invalid input there is
  no table, so a focused button that goes then leaves focus on the page body. "Cancel" takes no focus when it appears
  and "Try again" none when it appears or returns; Tab reaches "Try again" after the actions, and "Cancel" after the
  actions and before the controls in the cells; axe finds no serious or critical violation in the long-loading, busy,
  stopped and failed states, on `/slow.html` and with no token defined on `/slow-plain.html` (proved in Chromium,
  Firefox and WebKit);
- the four words of a slow load ("Still loading", "Cancel", "Loading stopped", "Try again") as the `messages` keys
  `stillLoading`, `cancel`, `stopped` and `retry`, shown as plain text;
- every fixed word as a `messages` prop with an English default;
- sort by column header: a click emits the next whole order through `onsort`, Shift+click adds a column, the
  table shows the order it is given (`aria-sort` on the lead column, a hidden direction mark and rank, a button named
  by its label and described, and a hidden sentence in the caption that says the headers are buttons), and invalid
  sort input gets the alert; the test site's list page sorts its Order column;
- sort by keyboard: Enter and Space press the focused sort button, Shift+Enter and Shift+Space add a column, and
  focus stays on the button while the new order loads, proved in Chromium, Firefox and WebKit on the test site's
  sort page (`/sort.html`) with an axe check of the sort controls; the focused sort button shows the browser's focus
  ring, and with no token defined (`/sort-plain.html`, the package stylesheet alone) axe still finds no serious or
  critical violation and the ring still shows;
- the pager core, a separate `Pagination` component: a labelled `nav` with step buttons and at most seven page
  places (gaps hidden from assistive technology), `aria-current` on the current page, steps that cannot move
  marked `aria-disabled`, a press emitting the page's offset through `onpage`, an optional page-size select
  emitting through `onsize`, and for invalid input one fixed alert ("Page navigation cannot be shown.", the
  `messages` key `invalidInput`) with the cause written once to the console as a code, its English text in
  development builds only. The test site's list page pages its rows with it. Proved in Chromium, Firefox and
  WebKit on the test site's pager page (`/pager.html`): the places of 2^53 - 1 pages show within one second; focus
  stays on the step button, the page number or the page-size select once the new offset or size arrives; the
  select's name is visible text; mounting, paging and unmounting leave the window where it was; hovering or
  focusing a control makes nothing appear; every control shows a visible focus indicator when focused by keyboard;
  axe finds no serious or critical violation with 20 pages, with none, and on the alert; with no token defined
  (`/pager-plain.html`, the package stylesheet alone) axe still finds none and the indicator still shows;
- the pager's information line ("Showing 1 to 10 of 57 rows", with "(filtered from 1,000 total rows)" when an
  unfiltered total is given and differs), plain text between the page-size select and the step buttons and not
  announced, and every fixed word of the pager as a `messages` prop with an English default;
- the global search field, shown while `onsearch` is given and the alert is not showing, after the `actions` snippet
  and before the filter badges and the `panels` snippet. It emits through `onsearch` after the `searchDelay` pause, at
  once on Enter, or on Enter only with `searchOnEnter`, and then says "Press Enter to apply."; the text emitted has no
  leading or trailing white space, while the field keeps what was typed. A text that, trimmed, holds a control
  character or is longer than `maxLength` (255 by default, counted in code points, not bytes) is not emitted: the
  field is marked invalid, with a message of its own for each condition. It shows the applied `search`, and keeps newer typing when `search` changes.
  An application that wants another field leaves out `onsearch` and renders its own, and then has neither the pause,
  the trimming, the refusal nor the newer-typing rule. Enter in the field never submits a `<form>` the table sits in,
  and Enter that ends an input method's composition does not apply the search. Limit: an application that applies
  `search` only after the answer arrives should still pass the new text at once, as the connection helper does;
- the filter controls, driven by the application's `filters`: a button "Filter <label>" in the header cell of each
  filtered column, which opens the column's filter dialog, a popover named "<label> filter". A text filter's field in
  it emits through `onfilter` by the search field's rules (the pause, at once on Enter, on Enter only with
  `searchOnEnter`, outer white space trimmed and the typed text kept; the field shows the applied text when its
  dialog opens and takes a newer one while nothing new is typed in it; under `searchOnEnter` it is described by "Press
  Enter to apply."; text that, trimmed, holds a control character or is longer than `maxLength` is marked invalid with
  one alert per reason and not emitted; proved in Chromium, Firefox and WebKit on the test site's filter dialog
  page). A categorical filter's dialog offers its options as checkboxes in the given order (with `emptyOption: true` one
  more, "(empty)", last, whose value is `''`), each ticked while `filters` selects it, or while a press `filters` has
  not yet answered selects it; a press emits the next selection's values in the options' order through `onfilter` and
  ticks or unticks its box at once. With more than 10 options, "(empty)" included, a find field "Find <label> options"
  above them narrows the ones shown to those whose label contains its text, ignoring case; it emits nothing, says "No
  options match." when none does (in a status region, for screen readers), and is empty again when the dialog reopens. A
  press made before `filters` answers the last one builds on it, so quick presses add up; the boxes show `filters` again
  once it changes to anything but an earlier press's selection, or when the dialog closes. An application that refuses a
  press, by giving the old selection back or by leaving `filters` as it is, leaves the press shown until the dialog
  closes. When an answer equals a selection pressed earlier than the last one (an application that answers only some
  presses, after three presses of one box), the boxes may keep showing the quick presses until the dialog closes, even
  after `filters` changes from outside to that earlier selection. Text typed and not yet sent (still within the pause,
  or not yet confirmed with Enter under `searchOnEnter`) is dropped when the dialog closes. The filter button's
  `aria-expanded` follows its dialog, and opening a dialog closes any other one and moves focus to its first field.
  Enter on a field of a dialog, other than one that ends an input method's composition, never submits a `<form>`
  the table sits in.
  Escape in the open dialog, or on its button, closes it, returns focus to the button and goes no further: an
  application's own Escape listener on the page never sees it. Tab out of the dialog, or a press outside it, closes it
  (the press still acts on what it hits); a press on its button closes it and keeps focus there; Shift+Tab back to its
  button keeps it open. Focus that goes to no element keeps the dialog open: a switch to another window, and a Tab that
  leaves the page (from the last control, or in Safari, whose Tab skips buttons by default). The dialog is a popover, so
  the region never clips it (all proved in Chromium, Firefox and WebKit on the filter dialog page). A clearable badge
  for each applied filter, whose press moves focus to the column's filter button (proved there too), "Clear column
  filters", "Reset table" (while `onreset` is given) and the application's own `criteria` snippet, every header cell
  named by its column label alone (proved in Chromium, Firefox and WebKit on the test site's filter page), and an
  invalid filter, `search`, `searchDelay` or `maxLength` prop gets the alert;
- the `panels` snippet, for the application's own panels (an advanced search, batch actions) that a button in its
  `actions` snippet opens: rendered after the toolbar's controls and before the status line, in every state, the
  invalid-input alert's included, with its elements kept when the state changes (proved by component tests). A block
  in it is as wide as the region (proved in Chromium, Firefox and WebKit on the test site's table page). The table
  keeps no open state and adds no toggle: the application decides when a panel shows, and gives its button
  `aria-expanded` and `aria-controls` (the WAI-ARIA disclosure pattern). Limits: inline content sits on the toolbar's
  line, so wrap a panel in a block element; opening or closing a panel moves the status line and the table, as any
  content above them does; with a panel open, Tab reaches "Cancel" only after the panel's controls; the table moves no
  focus when a panel opens or closes (see "A button that opens a panel" below);
- the connection helper, exported as `@coding_doc/sveltedt/connection`: `createConnection` sends the first request through
  the application's `send({ request, signal })`, maps the answer to rows and totals, and changes page through
  `pager.onpage` with the rows kept while busy. An answer it cannot map (its message names the check that failed), an
  answer with a truthy `error` (the server's text counts), and a `send` that rejects, throws or returns no promise each
  show the failed state and reach `onerror` once, and no server text is shown. An answer's failure carries `code`, a
  string or `null` (the answer's `errorCode` when it is a string); a rejection is your `send`'s own error, passed as it
  is; if your transport's errors carry a string `code` (axios does), tell them apart in `send`. To show your own text
  for a code, pass it as `messages.failed` of `DataTable`. The answer or rejection of a superseded request, or of one
  running at unmount, is dropped, and its signal is aborted. Its sort intent (`table.onsort`) and page-size intent
  (`pager.onsize`) each set the query at once and send one request; so do its filter intents (`table.onfilter`,
  `onclearfilter`, `onclearfilters`) and its search intent (`table.onsearch`), and each of these filter and search
  intents returns to the first page (the page-size intent keeps the page of the first row shown): a text filter and
  the search go out as given, a categorical filter as an anchored alternation of its escaped values with `regex=true`
  (a server that ignores `regex` and matches by substring finds no row), `query.filters` and `query.search` give the
  starting filters and search and are read back as `table.filters` and `table.search`, and `table.onsearch` is the
  `onsearch` of `DataTable`; `table.onreset`, the `onreset` of `DataTable`, sends one request with the starting sort,
  no filter, an empty search and the first page, keeping the page size; `reload()` sends the current query again, the
  page included; `table.oncancel` and `table.onretry` are the `oncancel` and `onretry` of `DataTable`: a cancel aborts
  the running request and drops its answer or rejection, then, with rows on screen, returns the query (sort, filters,
  search, page and page size) to the one those rows were asked with and sends nothing, and with none, shows the
  stopped state and keeps the query; `table.onretry` sends the current query again, as `reload()` does; each column
  map entry can say `searchable` and `orderable`; the request goes out in the bracketed
  form by default, dotted with `form: "dotted"`, or as the plain object with `form: "json"`; and a sort or filter on a
  column id no map entry serves sends nothing and is reported once through `onerror`. Its tests use answers written by
  hand.
  The test site's connection page (`/connection.html`) loads its orders through it from the site's own route
  `/api/orders`, pages them with `Pagination`, sorts them by the Order column and changes the page size, proved in
  Chromium, Firefox and WebKit.

Not yet: column features and selection; see
[What 0.1.0 does not do yet](#what-010-does-not-do-yet).

The badges above show the Svelte and TypeScript versions the tests run with; the package supports Svelte 5.57.1 or a
later Svelte 5 (its peer range in `package.json`).

Browsers: Chrome and Edge 114 or later, Firefox 128 or later, Safari 17 or later. The browser tests run in
Playwright's Chromium, Firefox and WebKit at the versions in the lockfile, in the stable Google Chrome and Microsoft
Edge of CI's Linux runner, and in WebKit on a macOS runner. Real Safari is not run: Playwright cannot drive it, so
WebKit stands for it. The floor versions themselves are covered only by static checks, not by a test run in them: one
flags some JavaScript APIs above them (eslint-plugin-compat); the other flags CSS nesting in the stylesheet, and CSS
features newer than Baseline 2022 (the `use-baseline` rule of `@eslint/css`) except inside an `@supports` block whose
condition has no `not` (each rule in such a block names a real-browser statement). It reads only a declaration's
top-level value, so a feature inside `calc()`, `min()` or a `var()` fallback, or among an at-rule's descriptors, is not
seen, nor is a feature the rule's data does not list.

## What 0.1.0 does not do yet

0.1.0 is a first release: the server-driven table with sort, pager, search and filters, the connection helper and the
stylesheet. What it does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. After 0.1.0 each
0.x minor release adds one feature group. The ids name requirements of the [product requirements](docs/PRD.md); a check
fails when a required feature that no test names is missing from this list (a feature tested in part is listed by
hand).

Planned, in this order:

- **Columns** (PRD-B10, PRD-B11, PRD-B12, PRD-A7; [#89] to [#92]): the column chooser, hiding, reordering and
  resizing, each with a way that needs no drag. They come as one group, after the local data source of 0.3.0.
- **Row selection and child rows** (PRD-B13, PRD-B27; [#95], [#97], [#98]): the group after columns.
- **The sticky header and sticky columns** (PRD-B14; [#104], [#173]): they need the column and selection columns in
  place first.
- **Accessibility beyond the automated checks**: forced colours (PRD-A8), 200 % zoom, 320 px width and text spacing
  (PRD-A11), right-to-left (PRD-I3), the "Skip past table" link (PRD-A9), the contrast check over the token pairs
  (PRD-A12), the target size of every control (PRD-A6), and the criterion-by-criterion proof of PRD section 4.3
  ([#100], [#120], [#309]). 0.1.0 claims that axe finds no serious or critical violation in Chromium, Firefox and
  WebKit, not that every WCAG 2.2 AA criterion is proved.
- **Announcing a local page that keeps its row count** ([#414]): with the local data source, a page change, or a
  search, filter or sort that leaves the number of rows on the page unchanged, is not announced; the live count
  changes only with that number, as the source never sets `busy`.
- **Screen-reader runs** (PRD-A5, [#179]): 0.1.0 is verified by automated checks in Chromium, Firefox and WebKit;
  screen-reader runs are not yet done.
- **The browser floor and real Safari** (PRD-E1, [#181]): the tests run in the browsers' current versions, not in
  Chrome and Edge 114, Firefox 128 or Safari 17; those floor versions are covered only in part, by static checks of
  the JavaScript APIs and the stylesheet; WebKit stands for Safari, which Playwright cannot drive.
- **Styling variants, and the sort mark at an aligned edge** (PRD-T13, PRD-T10, PRD-T14 in part; [#118], [#400]):
  `orderColumn`, the striped, hover, bordered and compact variants, and the sort mark at the edge a column's `align`
  names. Until then the public classes and the class hooks of the [styling guide](docs/styling.md) style the table.
- **The test site's page with every feature** (PRD-W6, [#172]) and its check that the site imports SvelteDT only
  through the package's exports (PRD-W1): the page needs the features above, and the import check is not yet built.
- **Speed, size and memory budgets** (PRD-P1, PRD-P3, PRD-P4, PRD-P5, PRD-P6, and the 50,000-row dataset they run on,
  PRD-W3): 0.1.0 renders every row it is given, with no virtualisation, but its speed with 1,000 rows and its bundle
  size are not yet held to a budget.
- **Recorded exchanges with four DataTables backends, and the migration guide from DataTables** (PRD-W11, PRD-D8;
  [#248] to [#250], [#252]): the connection helper's tests use answers written by hand.

Not yet scheduled:

- **Column footers** (PRD-B28).
- **The connection helper's writable query and a first page loaded on the server** (PRD-B20): 0.1.0's helper reads the
  query once, when it is created, and loads the first page in the browser.
- **A zero-violation check of the strict policy on a server-rendered page** (PRD-S1): the consumer project's server
  HTML and policy header are checked, and the test site's pages are checked for zero violations; the check of the
  server-rendered page waits for a decision on the requirement's text.
- **The server implementer guide** (PRD-D6): until then the [connection spec](spec/connection.md) states the requests
  the helper sends and the answers it reads.
- **The default words and the CSS names in the API report** (PRD-K1): the [API reference](docs/api/README.md) is the
  report of the exported types and fails CI on an unreviewed change; the default-word map, the stylesheet's `--sdt-*`
  names and the public classes are not in it yet.
- **A public documentation site** (PRD-W10) on GitHub Pages; until then the documents live in this repository.
- **A `CHANGELOG.md` and upgrade notes** (PRD-D5): 0.1.0 is the first release, so there is nothing to upgrade from.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.

[#89]: https://github.com/hniedner/sveltedt/issues/89
[#92]: https://github.com/hniedner/sveltedt/issues/92
[#95]: https://github.com/hniedner/sveltedt/issues/95
[#97]: https://github.com/hniedner/sveltedt/issues/97
[#98]: https://github.com/hniedner/sveltedt/issues/98
[#100]: https://github.com/hniedner/sveltedt/issues/100
[#104]: https://github.com/hniedner/sveltedt/issues/104
[#118]: https://github.com/hniedner/sveltedt/issues/118
[#120]: https://github.com/hniedner/sveltedt/issues/120
[#172]: https://github.com/hniedner/sveltedt/issues/172
[#173]: https://github.com/hniedner/sveltedt/issues/173
[#179]: https://github.com/hniedner/sveltedt/issues/179
[#181]: https://github.com/hniedner/sveltedt/issues/181
[#248]: https://github.com/hniedner/sveltedt/issues/248
[#250]: https://github.com/hniedner/sveltedt/issues/250
[#252]: https://github.com/hniedner/sveltedt/issues/252
[#309]: https://github.com/hniedner/sveltedt/issues/309
[#400]: https://github.com/hniedner/sveltedt/issues/400
[#414]: https://github.com/hniedner/sveltedt/issues/414

## See it running

The test site shows the table on a list page of synthetic orders. With Node (the major version in `.node-version`)
and pnpm (the version in `package.json`'s `packageManager`):

```sh
pnpm install --frozen-lockfile
pnpm site:build
pnpm site:serve
```

Then open <http://127.0.0.1:4173>, or <http://127.0.0.1:4173/connection.html> for the page whose rows come from the
site's route `/api/orders` through the connection helper, or <http://127.0.0.1:4173/local.html> for the page whose
items the local data source sorts, filters, searches and pages in the browser, or
<http://127.0.0.1:4173/panels.html> for a button that opens a panel. The list page takes the example token set's
light set by default; add `?tokens=dark` for the dark set or `?tokens=none` for no token at all ([styling guide](docs/styling.md)). The site listens on that address only and
sends the strict content-security policy (`default-src 'self'; script-src 'self'; style-src 'self'`) with every
answer.

The browser tests open the built site in Chromium, Firefox and WebKit (stop `pnpm site:serve` first: they start the
server on that address themselves; on Linux, `pnpm exec playwright install --with-deps` also installs the system
libraries):

```sh
pnpm exec playwright install
pnpm site:build
node scripts/check-repo.ts browser
```

## A button that opens a panel

The table keeps no open state for its `panels` snippet and moves no focus for it: the application does both. The
test site's panels page (`/panels.html`, its source in [site/src/PanelsPage.svelte](site/src/PanelsPage.svelte)) shows
one way, proved by keyboard in Chromium, Firefox and WebKit (`spec/site.md`, section 9):

- the button in the `actions` snippet is a plain `<button type="button">` with `aria-expanded` (`"true"` while the
  panel shows) and `aria-controls` naming the panel's `id`, as the WAI-ARIA disclosure pattern describes; Enter and
  Space press it, and focus stays on it;
- the panel in the `panels` snippet is a block element, so it takes the table's width, and it stays in the document
  with the `hidden` attribute while closed, so `aria-controls` always names an element;
- a control inside the panel that closes it moves focus back to the button: without it, focus does not return to the
  button, and where it goes differs by browser.

## Documents

- What it must do: [the product requirements](docs/PRD.md), and where it departs from DataTables and why:
  [departures](docs/departures.md).
- What each part does, sentence by sentence: [the component spec](spec/table.md).
- Every export, prop and type: [the API reference](docs/api/README.md), generated from the package's types.
- How to import and theme it: [the styling guide](docs/styling.md) (the tokens, their contrast pairs and the public
  classes).
- How it is built: [the engineering method](docs/engineering/method.md) and
  [how each check works](docs/engineering/gates.md).

## Contributing and security

Report a bug or ask for a feature in [the issue tracker](https://github.com/hniedner/sveltedt/issues). Contributions
follow [CONTRIBUTING.md](CONTRIBUTING.md), which also sets up the checks (`pnpm gate`). Report a vulnerability
privately as [SECURITY.md](SECURITY.md) says.

## Licence

MIT: see [LICENSE](LICENSE); third-party notices are in [NOTICE](NOTICE).
