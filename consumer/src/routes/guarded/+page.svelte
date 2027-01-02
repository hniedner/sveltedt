<script lang="ts">
  // CON-56: the guide's GuardedTable over 1000 orders the browser gives at once, so the table adds
  // them in parts (ROWS-02). ?throwAt=<n> makes the Order cell's snippet throw for order n, which the
  // table does not catch (a column's `value` that throws costs that cell alone); ?fixAt=<n> does
  // the same until "Fix the orders" replaces the rows with ones that draw. Each throw adds one to the body's
  // data-throws, outside Svelte's state, so a test sees a draw that threw again
  import { onMount } from "svelte";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import GuardedTable from "../../lib/GuardedTable.svelte";
  import type { Order } from "../../lib/orders.ts";

  let rows = $state.raw<Order[]>([]);
  let throwAt = $state<string | null>(null);
  let fixAt = $state<string | null>(null);
  const all = (): Order[] =>
    Array.from({ length: 1000 }, (_, index) => ({
      id: `o${index + 1}`,
      name: `Order ${index + 1}`,
    }));
  onMount(() => {
    const params = new URLSearchParams(location.search);
    fixAt = params.get("fixAt");
    throwAt = params.get("throwAt") ?? fixAt;
    rows = all();
  });
  const nameOf = (row: Order): string => {
    if (row.id === `o${throwAt}`) {
      const { dataset } = document.body;
      dataset.throws = String(Number(dataset.throws ?? 0) + 1);
      throw new Error("unreadable order");
    }
    return row.name;
  };
  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", cell: order },
  ];
</script>

{#snippet order({ row }: { readonly row: Order })}{nameOf(row)}{/snippet}

{#if fixAt !== null}
  <button
    type="button"
    onclick={() => {
      throwAt = null;
      fixAt = null;
      rows = all();
    }}
  >
    Fix the orders
  </button>
{/if}
<GuardedTable
  {rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
