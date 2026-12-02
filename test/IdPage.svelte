<script lang="ts">
  // The fixture of ID-01 to ID-03: the four instances of the ID section of spec/table.md side by side, two tables with
  // the same sortable columns sorted [code asc, name desc] and two pagers with sizes, each in its own wrapper marked
  // data-instance. Each table also shows the search field with its Enter hint and a column filter, so the ids of the
  // search field and of the filter dialog are checked as well as the sort descriptions.
  import DataTable from "../src/lib/DataTable.svelte";
  import Pagination from "../src/lib/Pagination.svelte";
  import type { DataTableColumn } from "../src/lib/types.ts";

  interface Item {
    code: string;
    name: string;
  }

  const rows: Item[] = [
    { code: "A1", name: "Alpha" },
    { code: "B2", name: "Beta" },
  ];
  const columns: DataTableColumn<Item>[] = [
    {
      id: "code",
      label: "Code",
      sortable: ["asc", "desc"],
      value: ({ row }) => row.code,
    },
    {
      id: "name",
      label: "Name",
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
      value: ({ row }) => row.name,
    },
  ];
  const sort = [
    { id: "code", direction: "asc" },
    { id: "name", direction: "desc" },
  ] as const;
  const ignore = (): void => {};
</script>

{#each ["table-1", "table-2"] as instance (instance)}
  <div data-instance={instance}>
    <DataTable
      {rows}
      {columns}
      getRowId={({ row }: { row: Item }) => row.code}
      caption="Orders"
      regionLabel="Orders table"
      {sort}
      onsort={ignore}
      onsearch={ignore}
      search=""
      searchOnEnter
      onfilter={ignore}
      onclearfilter={ignore}
      onclearfilters={ignore}
    />
  </div>
{/each}
{#each ["pager-1", "pager-2"] as instance (instance)}
  <div data-instance={instance}>
    <Pagination
      offset={0}
      limit={10}
      total={95}
      sizes={[10, 25]}
      label="Pages of orders"
      onpage={ignore}
      onsize={ignore}
    />
  </div>
{/each}
