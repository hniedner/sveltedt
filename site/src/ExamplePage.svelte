<script lang="ts">
  import {
    DataTable,
    PageSize,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { staff, type Staff } from "./staff.ts";

  // The table the README shows (spec/site.md, section 12), in the manner of DataTables' zero-configuration example:
  // six columns of staff, sorted, searched and paged in the browser by the local data source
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
  const source = createLocalSource<Staff>({
    rows: () => staff,
    columns: {
      name: {},
      position: {},
      office: {},
      age: {},
      start: { type: "date" },
      salary: { filterValue: ({ row }) => salary(row) },
    },
    locale: "en",
    query: { limit: 10, sort: [{ id: "name", direction: "asc" }] },
  });
  const getRowId = ({ row }: { row: Staff }): string => row.id;
</script>

{#snippet size()}{#if source.pager}<PageSize
      limit={source.pager.limit}
      sizes={[10, 25, 50]}
      onsize={source.pager.onsize}
    />{/if}{/snippet}

<main>
  <h1>Staff</h1>
  <DataTable
    rows={source.table.rows}
    {columns}
    {getRowId}
    caption="Staff"
    regionLabel="Staff table"
    status={source.table.status}
    busy={source.table.busy}
    searchDelay={source.table.searchDelay}
    sort={source.table.sort}
    onsort={source.table.onsort}
    search={source.table.search}
    onsearch={source.table.onsearch}
    actions={size}
  />
  {#if source.pager}
    <Pagination
      offset={source.pager.offset}
      limit={source.pager.limit}
      total={source.pager.total}
      unfilteredTotal={source.pager.unfilteredTotal}
      onpage={source.pager.onpage}
      label="Staff pages"
    />
  {/if}
</main>
