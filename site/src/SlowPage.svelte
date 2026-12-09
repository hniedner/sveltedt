<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableStatus,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser slow-load tests: it mounts loading, or in the status `?status=` names, with both
  // callbacks passed (Cancel shows from 6 seconds of loading, Try again once `status` is stopped or failed), so the
  // clock of a test counts from the mount. A test passes the consumer's next props through window.__table and reads
  // every press of "Cancel" and "Try again" from window.__calls. With ?cols= the table has that many columns (at
  // least the two of "Name" and "Link"), each at least 120 px wide (slow.css), so it scrolls sideways (STATE-16). The
  // consumer's next props may also hold `stickyHeader` (A11Y-28's row with the sticky header on).
  interface Item {
    id: string;
    name: string;
  }
  const params = new URLSearchParams(location.search);
  const mounted = (params.get("status") ?? "loading") as DataTableStatus;
  const wide = params.has("cols");
  const table = $state<{
    rows: Item[];
    status: DataTableStatus;
    busy: boolean;
    cancel: boolean;
    retry: boolean;
    stickyHeader: boolean;
  }>({
    rows: [],
    status: mounted,
    busy: false,
    cancel: true,
    retry: true,
    stickyHeader: false,
  });

  const calls = { cancel: 0, retry: 0 };
  Object.assign(window, {
    __calls: calls,
    __table: {
      set: (next: Partial<typeof table>): void => {
        for (const key of Object.keys(next))
          if (!(key in table)) throw new Error(`unknown prop ${key}`);
        Object.assign(table, next);
      },
    },
  });

  const columns: DataTableColumn<Item>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name },
    { id: "open", label: "Link", cell: open },
    ...Array.from(
      { length: Number(params.get("cols") ?? 2) - 2 },
      (_, index): DataTableColumn<Item> => {
        const n = String(index + 3).padStart(2, "0");
        return {
          id: `c${n}`,
          label: `Column ${n}`,
          value: ({ row }) => `${row.name} ${n}`,
        };
      },
    ),
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const oncancel = (): void => {
    calls.cancel += 1;
  };
  const onretry = (): void => {
    calls.retry += 1;
  };
</script>

{#snippet open({ row }: { row: Item })}<a href={`#${row.id}`}>
    Open {row.name}
  </a>{/snippet}

{#snippet heading()}<h1><a href="#all">All orders</a></h1>{/snippet}
{#snippet actions()}<button type="button">Export</button>{/snippet}

<main class={[wide && "wide"]}>
  <DataTable
    rows={table.rows}
    {columns}
    {getRowId}
    caption="Orders"
    regionLabel="Orders table"
    status={table.status}
    busy={table.busy}
    stickyHeader={table.stickyHeader}
    oncancel={table.cancel ? oncancel : undefined}
    onretry={table.retry ? onretry : undefined}
    {heading}
    {actions}
  />
  <p>After the table.</p>
  <div class="tall"></div>
</main>
