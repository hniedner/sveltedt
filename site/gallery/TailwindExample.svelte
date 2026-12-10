<script lang="ts">
  // The staff example styled with Tailwind 4 (spec/site.md, section 14): the same six columns of staff over the
  // connection helper as the staff example, with the utilities given through the class hooks: each column's `class`
  // (its header and body cells) and `headerClass` (its header cell), and `cellClass` for the body cells. `send` carries
  // a request to a server speaking the DataTables server-side protocol; on the gallery it answers in the browser.
  import {
    DataTable,
    PageSize,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionParamsOptions,
  } from "@coding_doc/sveltedt/connection";

  interface Staff {
    id: string;
    name: string;
    position: string;
    office: string;
    age: number;
    start: string;
    salary: number;
  }

  const { send }: { send: ConnectionParamsOptions["send"] } = $props();

  const both = ["asc", "desc"] as const;
  // The header cells: small, spaced capitals on a quiet surface, the lead sorted column in the accent
  const header =
    "bg-zinc-50 text-xs font-semibold uppercase tracking-wider text-zinc-600 aria-[sort]:text-sky-700 " +
    "dark:bg-zinc-950 dark:text-zinc-400 dark:aria-[sort]:text-sky-300";
  const column = (
    id: keyof Staff,
    label: string,
    value: (row: Staff) => string,
    numeric = false,
  ): DataTableColumn<Staff> => ({
    id,
    label,
    value: ({ row }) => value(row),
    sortable: both,
    align: numeric ? "end" : undefined,
    class: numeric ? "tabular-nums" : undefined,
    headerClass: header,
  });
  const columns: DataTableColumn<Staff>[] = [
    column("name", "Name", (row) => row.name),
    column("position", "Position", (row) => row.position),
    column("office", "Office", (row) => row.office),
    column("age", "Age", (row) => String(row.age), true),
    column("start", "Start date", (row) => row.start),
    column(
      "salary",
      "Salary",
      (row) => `$${row.salary.toLocaleString("en")}`,
      true,
    ),
  ];
  // The name stands out: its cells in the text's strongest shade
  const cellClass = ({ column }: { column: DataTableColumn<Staff> }) =>
    column.id === "name"
      ? "font-medium text-zinc-950 dark:text-white"
      : undefined;

  // The server reads a column by its index in this list, so the list follows the handler's order
  const connection = createConnection<Staff>({
    // Read at each call, so the helper always uses the prop's current value
    send: (context) => send(context),
    columns: columns.map(({ id }) => ({ data: id, name: id, id })),
    query: { limit: 10, sort: [{ id: "name", direction: "asc" }] },
    onerror: (error) => console.error(error),
  });
  const getRowId = ({ row }: { row: Staff }): string => row.id;
</script>

{#snippet size()}{#if connection.pager}<PageSize
      limit={connection.pager.limit}
      sizes={[10, 100, 1000]}
      onsize={connection.pager.onsize}
    />{/if}{/snippet}

<div
  class="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
>
  <DataTable
    rows={connection.table.rows}
    {columns}
    {getRowId}
    {cellClass}
    caption="Staff"
    regionLabel="Staff table"
    status={connection.table.status}
    busy={connection.table.busy}
    sort={connection.table.sort}
    onsort={connection.table.onsort}
    search={connection.table.search}
    onsearch={connection.table.onsearch}
    oncancel={connection.table.oncancel}
    onretry={connection.table.onretry}
    actions={size}
  />
  {#if connection.pager}
    <div class="mt-4">
      <Pagination
        offset={connection.pager.offset}
        limit={connection.pager.limit}
        total={connection.pager.total}
        unfilteredTotal={connection.pager.unfilteredTotal}
        onpage={connection.pager.onpage}
        label="Staff pages"
      />
    </div>
  {/if}
</div>
