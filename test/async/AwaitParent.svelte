<script lang="ts">
  // #616's fixture: a parent whose template awaits a value of the same state as the props it passes to the table.
  // `next` false passes `props` as they are, true passes them with `after` on top, and `wait(next)` is the awaited
  // value, so a change of `next` starts a pending await and changes the table's props in one change: Svelte holds the
  // batch until the await settles. Compiles only with `experimental.async`
  import DetailTable from "../DetailTable.svelte";
  import type { DataTableProps } from "../../src/lib/types.ts";

  interface Item {
    readonly id: string;
    readonly name: string;
  }
  const {
    next,
    wait,
    after,
    ...props
  }: DataTableProps<Item> & {
    next: boolean;
    wait: (next: boolean) => Promise<string>;
    after: Partial<DataTableProps<Item>>;
  } = $props();
</script>

<p data-testid="awaited">{await wait(next)}</p>
<DetailTable {...props} {...next ? after : {}} />
