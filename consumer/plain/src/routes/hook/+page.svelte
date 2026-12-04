<script lang="ts">
  // Class hooks styled in this page's own <style> block (CON-45, CON-46): the Global column's class by a rule written
  // with :global(...), one class, which ties with the stylesheet's cell padding; the Scoped column's class by an ordinary
  // rule, which Svelte scopes to this component and so reaches no cell the table renders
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
    {
      id: "scoped",
      label: "Scoped",
      value: ({ row }) => row.id,
      class: "scoped-hook",
    },
    {
      id: "global",
      label: "Global",
      value: ({ row }) => row.name,
      class: "global-hook",
    },
  ];
</script>

<DataTable
  {rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Hooks"
  regionLabel="Hooks"
/>

<style>
  /* The mistake CON-46 shows: Svelte finds no element of this component with the class, warns css_unused_selector in
     the build and drops the rule */
  .scoped-hook {
    padding: 4px;
  }
  :global(.global-hook) {
    padding: 4px;
  }
</style>
