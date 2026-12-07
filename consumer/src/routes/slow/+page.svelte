<script lang="ts">
  // CON-49 of spec/package.md: A11Y-28 at the Svelte peer floor. The table mounts loading with `oncancel`, so "Cancel"
  // shows from 6 seconds of loading; once mounted, a test passes the next props through window.__table, as on the
  // test site's slow page
  import { onMount } from "svelte";
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableColumn, DataTableStatus } from "@coding_doc/sveltedt";
  import type { Order } from "../../lib/orders.ts";

  const table = $state<{ rows: Order[]; status: DataTableStatus }>({
    rows: [],
    status: "loading",
  });
  onMount(() => {
    Object.assign(window, {
      __table: {
        set: (next: Partial<typeof table>): void => {
          for (const key of Object.keys(next))
            if (!(key in table)) throw new Error(`unknown prop ${key}`);
          Object.assign(table, next);
        },
      },
    });
  });
  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", value: ({ row }) => row.name },
  ];
</script>

<DataTable
  rows={table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  status={table.status}
  oncancel={() => {}}
  caption="Orders"
  regionLabel="Orders"
/>
<div class="tall"></div>

<style>
  /* The window's scroll position changes only by what the test does: no scroll anchoring */
  :global(*) {
    overflow-anchor: none;
  }

  /* Taller than any viewport, after the table: the window can scroll the whole table out of view */
  .tall {
    block-size: 200vh;
  }
</style>
