# Cells and filters

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

A column shows the text its `value` returns, or what its `cell` snippet renders: a link, a button, a formatted number.
This page of the consumer project, `src/routes/cells/+page.svelte`, shows the 20 example orders with a link in each
Order cell, an amount formatted in US dollars, a text filter on Order, a categorical filter on Category, and the
`heading` and `actions` snippets. Its rows come from the [local data source](local-rows.md); the table takes the same
props from the [connection helper](connect-a-server.md) or [your own server](own-server.md).

The link holds the row's id as one part of a path, so it is made only from an id written as the application's own ids
are. When a whole address comes from row data, allow only `http:` and `https:` before you render it: Svelte escapes
the attribute but does not check the scheme. `src/lib/links.ts` does both:

<!-- quick start: consumer/src/lib/links.ts -->

```ts
// Addresses for links whose parts come from row data. `undefined` for a value that gives no address the page wants: an
// `<a>` without `href` is plain text.

// An order's own page in your application. An id that is not written as yours are gives no link: in a path, the id `..`
// would lead to another page even after `encodeURIComponent`, which throws for one half of a surrogate pair
export const orderHref = (id: string): string | undefined =>
  /^o\d+$/.test(id) ? `/orders/${id}` : undefined;

// A whole address kept in row data: only one of the web, never `javascript:` or `data:`. Svelte escapes the attribute
// but does not check the scheme
export function webHref(address: string): string | undefined {
  if (!URL.canParse(address)) return undefined;
  const { protocol, href } = new URL(address);
  return protocol === "https:" || protocol === "http:" ? href : undefined;
}
```

<!-- quick start: consumer/src/routes/cells/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, PageSize, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { orderHref } from "../../lib/links.ts";
  import { orders } from "../../lib/orders.ts";

  // The example orders with an amount and a category, made up from each order's number
  const CATEGORIES = ["Books", "Games", "Tools"] as const;
  type Sale = { id: string; name: string; amount: number; category: string };
  const sales: Sale[] = orders.map((order) => {
    const number = Number(order.id.slice(1));
    return {
      ...order,
      amount: number * 125,
      category: CATEGORIES[number % 3] ?? "",
    };
  });

  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });
  // The formatter reads null as 0 and a missing amount as "NaN", so a value that is no number shows nothing
  const shown = ({ amount }: Sale): string =>
    typeof amount === "number" ? money.format(amount) : "";

  const columns: DataTableColumn<Sale>[] = [
    // `cell` renders the cell in place of `value`'s text; the source's column map below says what sorts and searches
    {
      id: "name",
      label: "Order",
      cell: orderLink,
      filter: { kind: "text" },
    },
    {
      id: "category",
      label: "Category",
      value: ({ row }) => row.category,
      sortable: ["asc", "desc"],
      filter: {
        kind: "categorical",
        options: CATEGORIES.map((category) => ({
          value: category,
          label: category,
        })),
      },
    },
    {
      id: "amount",
      label: "Amount",
      align: "end",
      cell: amount,
      sortable: ["asc", "desc"],
    },
  ];

  const source = createLocalSource<Sale>({
    rows: () => sales,
    columns: {
      name: {},
      category: {},
      // Sorted by the number; searched by the text the cell shows, so a search for "$1,000.00" finds it
      amount: { type: "number", filterValue: ({ row }) => shown(row) },
    },
    locale: "en",
    query: { limit: 5 },
  });
</script>

{#snippet orderLink({ row }: { readonly row: Sale })}
  <a href={orderHref(row.id)}>
    {typeof row.name === "string" && row.name !== "" ? row.name : row.id}
  </a>
{/snippet}

{#snippet amount({ row }: { readonly row: Sale })}
  <data value={row.amount}>{shown(row)}</data>
{/snippet}

<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
>
  {#snippet heading()}<h1>Orders</h1>{/snippet}
  {#snippet actions()}
    <PageSize
      limit={source.query.limit}
      sizes={[5, 10]}
      onsize={(limit) => (source.query = { ...source.query, offset: 0, limit })}
    />
  {/snippet}
</DataTable>
{#if source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
```

**The `cell` snippet.** A snippet declared at the top level of the page's markup, outside any element or block, can be
named in its script, so the column takes it as `cell: orderLink`. The table calls it with one argument, `{ row, column
}`; type it in the snippet's header, `{ row }: { readonly row: Sale }`, and the column list's type,
`DataTableColumn<Sale>[]`, checks that the snippet takes the rows the table shows. A column has `value`, `cell` or
both; the cell shows the snippet when there is one, else `value`'s text (RND-02 and RND-08). What a sort, a filter and
the search read is the data source's business: here the local source's column map.

**Sort and search by the value, not the shown text.** The cell shows "$875.00" for the number 875. The local source's
column map sorts by the number, so "$1,000.00" comes after "$875.00", and gives the shown text as `filterValue`, so a
search for "$1,000.00" finds the row. Sorted as text, "$1,000.00" would come before "$125.00": the collation compares
digit groups by value, and the comma ends its first group, 1. The `data` element keeps the number in the page for
scripts and machines. A server makes the same choice on its side: it sorts the stored number and decides which text a
search matches.

**Filters.** `filter: { kind: "text" }` gives the column a filter button with one text field; `kind: "categorical"`
one with a list of options, each a `value` the filter state holds and a `label` it shows. The applied filters show as
badges above the table; a press of a badge removes its filter, and "Clear column filters" removes them all. The table
reports each change through `onfilters`, which `{...source.table}` answers here. To clear the filters from your own
code, call it with `{}`: null clears them too, but the console asks in development whether that was meant. A categorical filter whose `options`
list is empty shows no filter button while nothing is selected, so a page can load its options from the server and
start with none. Two options with the same value are one choice, at the place of the first and with the label of the
last; what the labels say is free. A number or a null in either, as a server's list can hold one, is read as text. An
option without a visible label shows its value.

Since 1.4.1, a selected value that is none of the options, because it came from the page's address or the options have
changed since, is a choice of its own: ticked in the dialog, after the options, and named by the badge, with the value
as its label. It goes once it is no longer selected and the dialog is closed. So the options may come later than the
filters, or change with each answer ([The choices of a filter from the
answers](connect-a-server.md#the-choices-of-a-filter-from-the-answers)). Where your values are ids, keep the options
that are selected in your list, or the badge shows the id. A list that you restore must hold texts: a number in it
shows the invalid-input alert. Read no more values from an address than your page could have written, and none longer
than your longest: anyone can put thousands in a link. A link can also hold a value that reads like one of your
options; it is then shown beside it, and the rows are those your source finds for the value itself.

**`heading` and `actions`.** `heading` renders first, above the search field and the toolbar: the page's heading for
the table. `actions` renders after it: here the rows-per-page select, which writes the new page size into
`source.query`. Every prop and snippet is in [the API reference](../api/sveltedt.md).

## What a cell does with any value

**A value that throws.** The types check your code, not what a server sends: `row.score.toFixed(2)` throws for a row
whose score is null or a text. Such a record costs only itself. Where a column's `value` throws, that cell reads
"Not readable" (`messages.unreadable`) and every other cell is as ever. Where `rowClass` or `cellClass` throws, the row
or the cell goes without that class; where `selection.name` or `detailName` throws, the row's id names the button; and
where `isSelected` or `isSelectable` throws, the row's box is disabled. The console says so once for each function and
list of rows, with the row's place in the list and the column, but without a value or the error's own text. Better still,
look at the value first, as [`scoreText`](connect-a-server.md#ranked-search-results) does: an empty cell says more than
"Not readable". Filters, the search and sorting have [a rule of their own](local-rows.md#a-record-that-cannot-be-read).

**A snippet that throws.** The table catches nothing a `cell` or a `detail` throws while a row is drawn: the error reaches
your application, and the rows drawn before can stay on screen. With the connection helper the pager then already names
the next page, and the table stays marked as busy. What `value` returns never throws: a cell shows a number, a list or an object as its text, and nothing for null. A snippet of
yours writes its own text, and Svelte throws for an object without one, such as `{"toString": 1}`: pass rows whose
fields can hold any JSON through [`plainRows`](connect-a-server.md#the-first-page-from-the-server) first, in `send` or
in the load. Show long texts shortened: a browser can take seconds to lay out one of ten thousand characters or more, in
any table's cell, as Chromium does in a language written without spaces, such as Thai, and WebKit where left-to-right
and right-to-left letters alternate.

**Long texts.** A text without a space, such as a web address or a key, makes its column as wide as itself, and one
long value moves the other columns out of sight. Where users can store such texts, give the column a `class` of yours,
here `class: "long-values"`, and the element around such a text in a `cell` snippet the second one:

```css
/* A column's class: the text breaks where the table runs out of room, and the column stays readable */
.long-values {
  overflow-wrap: anywhere;
  min-width: 10rem;
}

/* The same for an element of yours in a cell snippet, which cuts accents piled on a letter too */
.long-value {
  display: block;
  overflow-wrap: anywhere;
  min-width: 10rem;
  overflow-y: clip;
}
```

The column then takes the room the others leave, but never a few letters' width. Since 1.4.1 a cell with four accents
or more on a letter paints nothing above or below itself. For a column's `label` and `footer`, where users write them,
as for fields of their own, allow only short texts. And a mark that turns the reading direction, in the label of an
option, can turn the labels after it in the filter's badge: take such marks out where users write the labels.

**A cell that fails.** To show a fallback in its place, wrap the table in your own `<svelte:boundary>` with a `failed`
snippet. This component of the consumer project, `src/lib/GuardedTable.svelte`, holds the table alone; with the
connection helper put your pager inside the boundary too, as it can name a page whose rows are not there. The component
takes the table's props and shows a message and "Try again" while a draw has failed:

<!-- quick start: consumer/src/lib/GuardedTable.svelte -->

```svelte
<script lang="ts" generics="Row">
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableProps } from "@coding_doc/sveltedt";

  // The table, with the application's fallback in its place when a `cell` or a `detail` throws while a row is
  // drawn: the table catches nothing they throw.
  const props: DataTableProps<Row> = $props();
</script>

<svelte:boundary>
  <DataTable {...props} />
  <!-- `reset` draws the table again: useful once the rows that threw are replaced -->
  {#snippet failed(_error, reset)}
    <p role="alert">The orders cannot be shown.</p>
    <button type="button" onclick={reset}>Try again</button>
  {/snippet}
</svelte:boundary>
```

The error goes first to the `transformError` option of Svelte's `mount`, `hydrate` or `render` (without one, the
`failed` snippet receives the error as thrown); in SvelteKit, to the `handleError` hook, where you report it, and the
`failed` snippet receives the error object SvelteKit builds from what that hook returns (laid over
`{ status: 500, message: "Internal Error" }`), not the thrown error. SvelteKit also sets `page.error` and
`page.status` from it, so a layout that reads them reacts to the caught error too. "Try again" draws the table again,
so offer it once the rows that threw are replaced.

A server render is caught too when it is given a `transformError`, and SvelteKit gives one whenever a page renders on
the server: the `failed` snippet goes into the server's HTML, the page answers with the error's status (500 by default),
and what `handleError` returns is written into that HTML as well, for the browser to read back. Return from
`handleError` only what the user may see. Without a `transformError`, as with Svelte's own `render` by default, a throw
in a server render fails the render.
