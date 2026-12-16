<script lang="ts">
  // CON-58 of spec/package.md (PRD-D9 on the Tailwind 4 host): the table three times: as it stands, inside the
  // typography plugin's `prose` wrapper, and inside a `not-prose` block within it; the application's own unlayered
  // `th` rule is in the style block below
  import "./prose.css";
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";

  interface Item {
    id: string;
    name: string;
  }
  const rows: Item[] = [
    { id: "r1", name: "Item 1" },
    { id: "r2", name: "Item 2" },
  ];
  const columns: DataTableColumn<Item>[] = [
    { id: "id", label: "Id", value: ({ row }) => row.id },
    { id: "name", label: "Name", value: ({ row }) => row.name },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

{#snippet table(caption: string)}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    {caption}
    regionLabel="{caption} table"
  />
{/snippet}

{@render table("Plain")}
<div class="prose">
  {@render table("Prose")}
  <div class="not-prose">{@render table("Kept")}</div>
</div>

<style>
  /* The application's own rule, unlayered: it sits above every layer, the package's and Tailwind's */
  :global(th) {
    text-align: left;
  }
</style>
