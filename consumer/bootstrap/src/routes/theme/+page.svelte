<script lang="ts">
  // THEME-10's table in the Bootstrap app (CON-40 of spec/package.md): as many rows as ?rows= says (default 2); with
  // ?app it sits inside an element of class `app`, whose rule in src/app.css sets the body cells' padding, and a second
  // table follows outside it (THEME-11, CON-41)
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

{#snippet table(regionLabel: string)}
  <DataTable {rows} {columns} {getRowId} caption="Orders" {regionLabel} />
{/snippet}

{#if page.url.searchParams.has("app")}
  <div class="app">{@render table("Orders table")}</div>
  {@render table("Other table")}
{:else}
  {@render table("Orders table")}
{/if}
