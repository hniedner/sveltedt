<script lang="ts">
  // The staff example (spec/site.md, section 14): six columns of staff over the connection helper, which sends each
  // sort, search and page to a server speaking the DataTables server-side protocol. `send` carries a request there
  // and resolves with the answer's body; on the gallery it answers in the browser. With a real server it is:
  //
  //   async ({ request, signal }) => {
  //     const answer = await fetch(`/api/people?${request}`, { signal });
  //     if (!answer.ok) throw new Error(`The server answered ${answer.status}.`);
  //     return answer.json();
  //   }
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

  const salary = (row: Staff): string => `$${row.salary.toLocaleString("en")}`;
  const both = ["asc", "desc"] as const;
  const columns: DataTableColumn<Staff>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name, sortable: both },
    {
      id: "position",
      label: "Position",
      value: ({ row }) => row.position,
      sortable: both,
    },
    {
      id: "office",
      label: "Office",
      value: ({ row }) => row.office,
      sortable: both,
    },
    {
      id: "age",
      label: "Age",
      value: ({ row }) => String(row.age),
      sortable: both,
      align: "end",
    },
    {
      id: "start",
      label: "Start date",
      value: ({ row }) => row.start,
      sortable: both,
    },
    {
      id: "salary",
      label: "Salary",
      value: ({ row }) => salary(row),
      sortable: both,
      align: "end",
    },
  ];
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

<DataTable
  rows={connection.table.rows}
  {columns}
  {getRowId}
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
  <Pagination
    offset={connection.pager.offset}
    limit={connection.pager.limit}
    total={connection.pager.total}
    unfilteredTotal={connection.pager.unfilteredTotal}
    onpage={connection.pager.onpage}
    label="Staff pages"
  />
{/if}
