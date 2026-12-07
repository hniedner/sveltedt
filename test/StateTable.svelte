<script lang="ts" generics="Row extends { readonly name: string }">
  // CHILD-13's fixture for an application that holds `rows` and `expanded` in its own $state: `onstate` gets that state
  // once, so a test changes it in place as the application does (a `splice`, an assignment), and `closing` true makes
  // the application's own $effect set `expanded` to []. Every other prop passes through to test/DetailTable.svelte
  import { untrack } from "svelte";
  import DetailTable from "./DetailTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  interface Own {
    rows: Row[];
    expanded: (string | number)[];
  }
  const {
    closing = false,
    onstate,
    ...props
  }: DataTableProps<Row> & {
    closing?: boolean;
    onstate?: (state: Own) => void;
  } = $props();
  const state = $state<Own>(
    untrack(() => ({
      rows: [...props.rows],
      expanded: [...(props.expanded ?? [])],
    })),
  );
  untrack(() => onstate?.(state));
  $effect(() => {
    if (closing) state.expanded = [];
  });
</script>

<DetailTable {...props} rows={state.rows} expanded={state.expanded} />
