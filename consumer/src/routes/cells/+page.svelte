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
  <a href={`/orders/${encodeURIComponent(row.id)}`}>{row.name}</a>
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
