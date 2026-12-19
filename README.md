# SvelteDT

[![npm version](https://img.shields.io/npm/v/@coding_doc/sveltedt)](https://www.npmjs.com/package/@coding_doc/sveltedt)
[![CI](https://github.com/hniedner/sveltedt/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hniedner/sveltedt/actions/workflows/ci.yml?query=branch%3Amain)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/hniedner/sveltedt/badge)](https://scorecard.dev/viewer/?uri=github.com/hniedner/sveltedt)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17463/badge)](https://www.bestpractices.dev/projects/17463)
[![licence](https://img.shields.io/github/license/hniedner/sveltedt)](LICENSE)

A data table for Svelte 5, inspired by DataTables (datatables.net), built to be accessible and usable under a strict
content-security policy. It shows server-side or client-side data with components, props, callbacks and snippets, not an
imitation of DataTables' JavaScript API, and is styled by one stylesheet and prefixed tokens that work with any CSS
approach, Tailwind 4 included. A server that answers DataTables' server-side requests can feed it through the connection
helper, whose requests and answers are tested against the Python server
[datatables-backend](https://github.com/hniedner/datatables-backend). SvelteDT is an independent project, not
affiliated with or endorsed by DataTables.

![SvelteDT on the test site's example page: on the line above the table a rows-per-page select at its start and a
Search field at its end; a striped table of staff with the columns Name, Position, Office, Age, Start date and Salary,
each with its sort mark, sorted by name; below the table the line Showing 1 to 10 of 48 rows and page
buttons](docs/images/table.png)

[Live example](https://hniedner.github.io/sveltedt/), with its component code, server handler and the last request
and response.

The same table styled five ways, each page with its stylesheet: [plain CSS](https://hniedner.github.io/sveltedt/plain.html),
[Tailwind 4](https://hniedner.github.io/sveltedt/tailwind.html), [shadcn-svelte](https://hniedner.github.io/sveltedt/shadcn.html),
[daisyUI](https://hniedner.github.io/sveltedt/daisyui.html) and [Bootstrap 5.3](https://hniedner.github.io/sveltedt/bootstrap.html).

## Features

- Rows from a server that answers DataTables' server-side requests, through the connection helper (see
  [Servers](#servers)), or rows the application holds, through the local data source, whose query function also runs
  in plain Node.
- Sort by column header, by mouse or keyboard, with Shift to add a column.
- A global search and per-column text and categorical filters, with clearable badges and "Reset table".
- A pager with an information line, and a page-size select inside it or on its own above the table.
- Loading, failed, stopped and busy states, with "Cancel" and "Try again" for a slow load.
- Accessible: a captioned table in a labelled region, keyboard operation proved in Chromium, Firefox and WebKit, and
  no serious or critical axe violation in the states the tests open.
- No inline script or style of its own: the test site serves every page under
  `default-src 'self'; script-src 'self'; style-src 'self'`.
- One stylesheet, `--sdt-*` tokens and public classes; column, row and cell classes and column alignment.
- Every fixed word replaceable through `messages`, with an English default ([the default words](src/lib/messages.ts)).

It needs Svelte 5.59.2 or a later Svelte 5, and supports Chrome and Edge 114 or later, Firefox 128 or later and
Safari 17 or later. [What SvelteDT does](docs/features.md) lists each feature with what proves it and its limits, and
[what it does not do yet](docs/not-yet.md) lists what is missing and why.

## Servers

The connection helper sends the request of DataTables server-side processing (the fields of 2.x and 3.x, without the `fixed` lists
of both and the `groups` keys of 3.1.6) in the form its `form` option names,
so a server that answers those requests can feed the table. "Tested" means a test in this repository checks the helper
against that server; for `ssp.class.php`, laravel-datatables, django-rest-framework-datatables and
spring-data-jpa-datatables, it checks the helper against an exchange recorded from the real server.
ajax-datatables-rails, which reads the bracketed form, is expected to work but is not tested, and no test is planned.

| Server                                                          | Language and framework                              | `form`                              | Status                 |
| --------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------- | ---------------------- |
| [datatables-backend][dtb]                                       | Python: FastAPI or any framework; SQL or OpenSearch | any of the three                    | Tested, before its 1.0 |
| [`ssp.class.php`][ssp] of DataTables' examples                  | PHP                                                 | `bracketed` (default)               | Tested (recorded)      |
| [laravel-datatables][yajra] (`yajra/laravel-datatables-oracle`) | PHP: Laravel                                        | `bracketed` (default)               | Tested (recorded)      |
| [django-rest-framework-datatables][drf]                         | Python: Django REST framework                       | `bracketed` (default)               | Tested (recorded)      |
| [spring-data-jpa-datatables][spring]                            | Java: Spring                                        | `dotted`, or `json` for a JSON body | Tested (recorded)      |
| [ajax-datatables-rails][rails]                                  | Ruby: Rails                                         | `bracketed` (default)               | No test planned        |

datatables-backend is on PyPI as `datatables-backend`. Its tests read the requests the helper sends, and the
helper's tests read its answers. The guide [Connect a server](docs/guides/connect-a-server.md) shows the helper and a
route.

[dtb]: https://github.com/hniedner/datatables-backend
[ssp]: https://github.com/DataTables/DataTablesSrc/blob/master/examples/server_side/scripts/ssp.class.php
[yajra]: https://github.com/yajra/laravel-datatables
[drf]: https://github.com/izimobil/django-rest-framework-datatables
[spring]: https://github.com/darrachequesne/spring-data-jpa-datatables
[rails]: https://github.com/jbox-web/ajax-datatables-rails

## Install

The package is `@coding_doc/sveltedt` on npm (npm refused the bare name `sveltedt` as too similar to an existing
package). Add it to a SvelteKit app; SvelteKit bundles development dependencies into the app's server build:

```sh
pnpm add -D @coding_doc/sveltedt
```

## Quick start

Every block below is a file of the [consumer project](consumer/), whose SvelteKit apps the tests install the packed
package into and run in Chromium, Firefox and WebKit; a check holds each block equal to its file, so the code runs as
shown.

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

A first table, `src/routes/+page.svelte`, with a sortable column, a rows-per-page select above it and a pager:

<!-- quick start: consumer/src/routes/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, PageSize, Pagination } from "@coding_doc/sveltedt";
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
>
  <!-- The rows-per-page select, at the start of the line above the table -->
  {#snippet actions()}
    <PageSize {limit} sizes={[10, 25]} {onsize} />
  {/snippet}
</DataTable>
<Pagination
  {offset}
  {limit}
  total={sorted.length}
  label="Orders pages"
  {onpage}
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
asks for through `onsort`, `onpage` and `onsize`; the page answers. To let a server or the local data source answer
instead, follow the guides below.

`caption` names the table, and `regionLabel` names the scrolling region around it. Give `regionLabel` the caption's
text, as the examples above do, unless the page has a reason to name the region differently, and leave out the words
"table" and "region": a screen reader says the role itself. Entering the test site's table, NVDA 2026.3 with Firefox
159.0 said "Orders table, region, Orders, table, with 26 rows and 3 columns, caption, Orders". That site names the
region "Orders table" and the caption "Orders", two different texts so that its tests can tell the names apart. Only
"Orders table, region" comes from `regionLabel`; the rest is NVDA reading the captioned table (inferred from that one
page). Whether the region needs its role and name at all is still open. The source of this pattern, Adrian Roselli's
post [Under-Engineered Responsive Tables](https://adrianroselli.com/2020/11/under-engineered-responsive-tables.html),
names the region by its caption, and its update of 5 October 2026 says a focusable element does not need a role.

## Testing a page that holds the table

A unit test in a simulated DOM such as jsdom runs the table, with browser APIs missing: `ResizeObserver`, the Popover
API (`showPopover`, `hidePopover`) and, before jsdom 31.1, `matchMedia`. Without `ResizeObserver` the scrolling region
is never a Tab stop, and a sticky header does not stick without either `ResizeObserver` or `matchMedia`; a test that
needs one of them absent removes it itself. Without the Popover API a press on a filter button or on "Columns" opens
no dialog: open it as a browser does, by dispatching `Object.assign(new Event("beforetoggle"), { newState: "open" })`
on the `[popover]` element, and give that element a `hidePopover` first if the test then presses Escape or moves focus
away, which close it. Where focus goes, what lies in view and how the table looks need a real browser.

## Guides

- [Connect a server](docs/guides/connect-a-server.md): the connection helper and a DataTables server-side route.
- [Rows the application holds](docs/guides/local-rows.md): the local data source, in the browser and on a server.
- [Cells and filters](docs/guides/cells-and-filters.md): a link and a formatted number in a cell, a text and a
  categorical filter, and the `heading` and `actions` snippets.
- [Answer the table from your own server](docs/guides/own-server.md): the query each change sets, answers out of
  order, Cancel and Try again with your own transport.
- [A button that opens a panel](docs/guides/panels.md): the application's own panel in the `panels` snippet.
- [See it running](docs/guides/see-it-running.md): start the test site and run the browser tests.

## Documentation

- [The documentation site](https://hniedner.github.io/sveltedt/docs/index.html): this README, the guides and the API
  reference as web pages beside the examples, from the same release.
- [The API reference](docs/api/README.md): every export, prop and type, generated from the package's types.
- [The styling guide](docs/styling.md): import and theme it, with the tokens, their contrast pairs and the public
  classes.
- [What SvelteDT does](docs/features.md) and [what it does not do yet](docs/not-yet.md).
- [The accessibility statement](docs/accessibility.md): the claim and its conditions, each WCAG 2.2 AA criterion's
  proof, what your application supplies, the policy allowance for SvelteKit's route announcer and the known limits.
- [Where SvelteDT departs from DataTables](docs/departures.md). An id that begins with PRD- names a requirement of the
  product requirements, retired at 1.0.0 and kept [as last
  held](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md).
- [The engineering method](docs/engineering/method.md) and [how each check works](docs/engineering/gates.md).

## Status

[The release notes](https://github.com/hniedner/sveltedt/releases) are the changelog: each opens with what changed
for adopters, its upgrade impact and the vulnerabilities it fixes. Below 1.0 a minor release may break; one that does
says so in its upgrade impact. [The milestones](https://github.com/hniedner/sveltedt/milestones) say what comes next.

## Contributing and security

Report a bug or ask for a feature in [the issue tracker](https://github.com/hniedner/sveltedt/issues). Contributions
follow [the contributing guide](CONTRIBUTING.md), which also sets up the checks (`pnpm gate`). Report a vulnerability
privately as [the security policy](SECURITY.md) says. Everyone taking part follows
[the code of conduct](CODE_OF_CONDUCT.md).

## Licence

MIT: see [the licence](LICENSE); third-party notices are in [the notice file](NOTICE).
