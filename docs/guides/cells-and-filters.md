# Cells and filters

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows.

A column shows the text its `value` returns, or what its `cell` snippet renders: a link, a button, a formatted number.
This page of the consumer project, `src/routes/cells/+page.svelte`, shows the 20 example orders with a link in each
Order cell, an amount formatted in US dollars, a text filter on Order, a categorical filter on Category, and the
`heading` and `actions` snippets. Its rows come from the [local data source](local-rows.md); the table takes the same
props from the [connection helper](connect-a-server.md) or [your own server](own-server.md).

<!-- quick start: consumer/src/routes/cells/+page.svelte -->

```svelte
<script lang="ts">
  import { DataTable, PageSize, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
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
      amount: { filterValue: ({ row }) => money.format(row.amount) },
    },
    locale: "en",
    query: { limit: 5 },
  });
</script>

{#snippet orderLink({ row }: { readonly row: Sale })}
  <!-- The order's own page in your application -->
  <a href={`/orders/${row.id}`}>{row.name}</a>
{/snippet}

{#snippet amount({ row }: { readonly row: Sale })}
  <data value={row.amount}>{money.format(row.amount)}</data>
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
named in its script, so the column takes it as `cell: orderLink`. The table calls it with one argument,
`{ row, column }`; type it in the snippet's header, `{ row }: { readonly row: Sale }`, and the column list's type,
`DataTableColumn<Sale>[]`, checks that the snippet takes the rows the table shows. A column has `value`, `cell` or
both; the cell shows the snippet when there is one, else `value`'s text (RND-02 and RND-08 of
[the table's spec](../../spec/table.md)). What a sort, a filter and the search read is the data source's business:
here the local source's column map.

**Sort and search by the value, not the shown text.** The cell shows "$875.00" for the number 875. The local source's
column map sorts by the number, so "$1,000.00" comes after "$875.00", and gives the shown text as `filterValue`, so a
search for "$1,000.00" finds the row. Sorted as text, "$1,000.00" would come before "$125.00": the collation compares
digit groups by value, and the comma ends its first group, 1. The `data` element keeps the number in the page for
scripts and machines. A server makes the same choice on its side: it sorts the stored number and decides which text a
search matches.

**Filters.** `filter: { kind: "text" }` gives the column a filter button with one text field; `kind: "categorical"`
one with a list of options, each a `value` the filter state holds and a `label` it shows. The applied filters show as
badges above the table; a press of a badge removes its filter, and "Clear column filters" removes them all. The table
reports each change through `onfilters`, which `{...source.table}` answers here. A categorical filter whose `options`
list is empty shows no filter button, so a page can load its options from the server and start with none.

A selection restored from the page's address or from storage is checked against the current options before it is
passed as `filters`: a value that is no option of the column shows the table's invalid-input alert. This module of the
consumer project, `src/lib/restored-selection.ts`, keeps what the filter offers now:

<!-- quick start: consumer/src/lib/restored-selection.ts -->

```ts
import type {
  DataTableFilter,
  DataTableFilterState,
} from "@coding_doc/sveltedt";

type Categorical = Extract<DataTableFilter, { kind: "categorical" }>;

// A categorical filter's selection read back from the page's address or from storage, kept to what the filter offers
// now, each value once: a value that is no option, or a value twice, shows the table's invalid-input alert. `''`, the
// option for no value, is kept only while `emptyOption` is true. `undefined` when nothing is kept or the options are
// not loaded yet (an empty list is no filter): leave the column's entry out of `filters` then.
export function restoredSelection(
  restored: readonly string[],
  filter: Categorical,
): DataTableFilterState | undefined {
  if (filter.options.length === 0) return undefined;
  const selected = [...new Set(restored)].filter((value) =>
    value === ""
      ? filter.emptyOption === true
      : filter.options.some((option) => option.value === value),
  );
  return selected.length > 0 ? { kind: "categorical", selected } : undefined;
}
```

Pass its result as the Category column's entry of `filters`, and leave the entry out when it gives `undefined`.

**`heading` and `actions`.** `heading` renders first, above the search field and the toolbar: the page's heading for
the table. `actions` renders after it: here the rows-per-page select, which writes the new page size into
`source.query`. Every prop and snippet is in [the API reference](../api/sveltedt.md).
