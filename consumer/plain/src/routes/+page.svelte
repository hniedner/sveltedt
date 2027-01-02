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

  const byName = new Intl.Collator("en");
  const sorted = $derived(
    sort[0] === undefined
      ? orders
      : orders.toSorted(
          (a, b) =>
            byName.compare(a.name, b.name) *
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
  pageInfo={{ offset, limit, total: sorted.length }}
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
