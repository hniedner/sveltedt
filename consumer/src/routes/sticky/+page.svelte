<script lang="ts">
  // STK-10 of spec/table.md: the table sits in main > div#wrap.card and mounts only when "Mount" is pressed, so a test's
  // styles are in place before the check runs. `?sticky=off` mounts it without `stickyHeader`; "Toggle stickyHeader"
  // flips it; "New rows" gives the table another set of rows.
  import { page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableSortEntry,
  } from "@coding_doc/sveltedt";
  import { orders } from "../../lib/orders.ts";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  let mounted = $state(false);
  let stickyHeader = $state(page.url.searchParams.get("sticky") !== "off");
  let fresh = $state(false);
  let sort = $state<DataTableSortEntry[]>([]);
  let offset = $state(0);
  const limit = 5;

  const source = $derived(
    fresh ? orders.map((o) => ({ ...o, id: `n${o.id}` })) : orders,
  );
  const sorted = $derived(
    sort[0] === undefined
      ? source
      : source.toSorted(
          (a, b) =>
            a.name.localeCompare(b.name) *
            (sort[0]?.direction === "desc" ? -1 : 1),
        ),
  );
</script>

<main>
  <button onclick={() => (mounted = true)}>Mount</button>
  <button onclick={() => (stickyHeader = !stickyHeader)}>
    Toggle stickyHeader
  </button>
  <button onclick={() => (fresh = true)}>New rows</button>
  <div id="wrap" class="card">
    {#if mounted}
      <DataTable
        rows={sorted.slice(offset, offset + limit)}
        {columns}
        getRowId={({ row }) => row.id}
        caption="Orders"
        regionLabel="Orders"
        {stickyHeader}
        {sort}
        onsort={(next) => {
          sort = next;
          offset = 0;
        }}
      />
      <Pagination
        {offset}
        {limit}
        total={sorted.length}
        label="Orders pages"
        onpage={(next) => (offset = next)}
      />
    {/if}
  </div>
</main>
