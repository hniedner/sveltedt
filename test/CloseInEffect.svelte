<script lang="ts" generics="Row extends { readonly name: string }">
  // CHILD-13's fixture for an application that closes a detail row from its own $effect, not from an event or new
  // props: section 15's table (test/DetailTable.svelte) with the row "r1" open; `closing` true makes the effect set
  // `expanded` to []. Every other prop passes through
  import DetailTable from "./DetailTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const {
    closing = false,
    ...props
  }: DataTableProps<Row> & { closing?: boolean } = $props();
  let expanded = $state<(string | number)[]>(["r1"]);
  $effect(() => {
    if (closing) expanded = [];
  });
</script>

<DetailTable {...props} {expanded} />
