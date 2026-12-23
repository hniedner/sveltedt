<script lang="ts">
  import type { ColumnDrag } from "../column-drag.svelte.js";
  import { placeLine } from "../drag.js";

  type Props = {
    drag: ColumnDrag;
    table: HTMLTableElement | null;
    // The shown columns
    columns: readonly { readonly id: string }[];
  };

  const { drag, table, columns }: Props = $props();
  // The column whose header cell holds the landing mark (markOf), while one does: the drop line shows exactly then
  // (COL-39). A column the application hides during the drag has no header cell, so no mark and no line
  const landing = $derived.by(() => {
    if (drag.current === null) return null;
    const { id, over } = drag.current;
    return (
      columns.find((column) => column.id === over && over !== id)?.id ?? null
    );
  });
  let line = $state<HTMLDivElement | null>(null);
  // A scroll of the region (drag.scrolled): the line is placed again, as one held at the sticky columns' end does not
  // scroll with the cells
  $effect(() => {
    void drag.scrolled;
    // `line` is bound exactly while `landing` is set (the template's {#if landing !== null}; no COL-39 row, a drag's
    // end included, saw one without the other: run 48925427607 and the run on #868), so the mutants that drop either
    // check are equivalent. The directive also masks those of `table` and the && chain, which COL-39's rows kill
    // Stryker disable next-line ConditionalExpression,LogicalOperator: see above
    if (line && landing !== null && table)
      placeLine(line, table, drag.markOf(landing) === "end");
  });
</script>

{#if landing !== null}<div
    class="sdt-drop-line"
    aria-hidden="true"
    bind:this={line}
  ></div>{/if}
