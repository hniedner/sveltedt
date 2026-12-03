<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableSortEntry,
    type DataTableStatus,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser sort tests: three sortable columns over synthetic rows. It never sorts: a test
  // passes the consumer's steps (sort, rows, status, busy) through window.__table and reads every onsort call from
  // window.__sorts. ?long puts 2000 px above and below the table (A11Y-17); ?nofocus stops the browser's own
  // focus-on-click, as WebKit on macOS does not give it (A11Y-19)
  interface Item {
    id: string;
    code: string;
    name: string;
    region: string;
  }
  const params = new URLSearchParams(location.search);
  if (params.has("nofocus"))
    addEventListener("mousedown", (event) => event.preventDefault(), true);
  const regions = ["North", "South", "East", "West", "Central"];
  const initial: Item[] = Array.from({ length: 25 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id: `r${number}`,
      code: `C${number}`,
      name: `Item ${number}`,
      region: regions[index % regions.length] ?? "",
    };
  });
  const table = $state<{
    rows: Item[];
    sort: DataTableSortEntry[];
    status: DataTableStatus;
    busy: boolean;
  }>({ rows: initial, sort: [], status: "ready", busy: false });

  const sorts: DataTableSortEntry[][] = [];
  Object.assign(window, {
    __sorts: sorts,
    __table: {
      set: (next: Partial<typeof table>): void => {
        for (const key of Object.keys(next))
          if (!(key in table)) throw new Error(`unknown prop ${key}`);
        Object.assign(table, next);
      },
    },
  });

  const columns: DataTableColumn<Item>[] = [
    {
      id: "code",
      label: "Code",
      value: ({ row }) => row.code,
      sortable: ["asc", "desc"],
    },
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
    {
      id: "region",
      label: "Region",
      value: ({ row }) => row.region,
      sortable: ["asc", "desc"],
    },
    { id: "open", label: "Link", cell: open },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const onsort = (next: DataTableSortEntry[]): void => {
    sorts.push($state.snapshot(next));
  };
</script>

{#snippet open({ row }: { row: Item })}<a href={`#${row.id}`}>
    Open {row.code}
  </a>{/snippet}

{#snippet view()}
  <DataTable
    rows={table.rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    sort={table.sort}
    status={table.status}
    busy={table.busy}
    {onsort}
  />
{/snippet}

<main>
  <h1>Sort</h1>
  {#if params.has("long")}
    <div class="spacer"></div>
    {@render view()}
    <div class="spacer"></div>
  {:else}
    {@render view()}
  {/if}
</main>
