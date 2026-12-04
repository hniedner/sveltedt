<script lang="ts">
  // THEME-10's table in the Tailwind 4 app (CON-12 of spec/package.md): as many rows as ?rows= says (default 2); with
  // ?wrap it sits inside a wrapper whose Tailwind utility sets the body cells' padding (CON-13)
  import { page } from "$app/state";
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";

  interface Item {
    id: string;
    name: string;
  }
  const count = Number(page.url.searchParams.get("rows") ?? 2);
  const rows: Item[] = Array.from({ length: count }, (_, index) => ({
    id: `r${index + 1}`,
    name: `Item ${index + 1}`,
  }));
  const columns: DataTableColumn<Item>[] = [
    { id: "id", label: "Id", value: ({ row }) => row.id },
    { id: "name", label: "Name", value: ({ row }) => row.name },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

{#snippet table()}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Orders"
    regionLabel="Orders table"
  />
{/snippet}

{#if page.url.searchParams.has("wrap")}
  <div class="[&_td]:p-2">{@render table()}</div>
{:else}
  {@render table()}
{/if}
