<script
  lang="ts"
  generics="Row extends { readonly id: string; readonly name: string }"
>
  // SEL-10's fixture for an application whose `isSelected` reads its own $state and whose `onselectpage` changes that
  // state at once: after the header box's press, `isSelected` throws an error saying "token-9", so the selection turns
  // invalid while the table is still handling the press. Every other prop passes through to DataTable
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const props: DataTableProps<Row> = $props();
  let broken = $state(false);
  const selection = {
    isSelected: (): boolean => {
      if (broken) throw new Error("token-9");
      return false;
    },
    name: ({ row }: { row: Row }): string => "Select row " + row.name,
  };
</script>

<DataTable
  {...props}
  {selection}
  onselectrow={() => {}}
  onselectpage={() => (broken = true)}
/>
