<script lang="ts" generics="Row">
  import type { RowBoxes } from "../row-boxes.svelte.js";
  import type { DataTableMessages, DataTableProps } from "../types.js";
  import { pinPx } from "../widths.js";
  import { keepFormOnEnter } from "./popover.svelte.js";

  type Props = Pick<DataTableProps<Row>, "selection" | "detail"> & {
    words: DataTableMessages;
    // Whether a sticky column shows
    sticks: boolean;
    boxes: RowBoxes<Row>;
    // The cells' width while the columns are resizable, null otherwise
    width: number | null;
  };

  const { selection, detail, words, sticks, boxes, width }: Props = $props();
  // The box and details columns' header cells, pinned at their width while the columns are resizable (SEL-12,
  // CHILD-12)
  let boxHead = $state<HTMLTableCellElement | null>(null);
  let detailsHead = $state<HTMLTableCellElement | null>(null);
  $effect(() => pinPx(boxHead, "width", width));
  $effect(() => pinPx(detailsHead, "width", width));
</script>

<!-- The header cells of the box and details columns, which come before the data columns' -->
{#if selection}<th
    class={[
      // Stryker disable next-line StringLiteral: held by SEL-14 (select.spec.ts), THEME-59 (look.spec.ts)
      "sdt-th sdt-control",
      sticks && "sdt-sticky",
    ]}
    scope="col"
    bind:this={boxHead}
  >
    <!-- The box's label is its pointer target (A11Y-39): the browser passes a press on it to the box -->
    <label class="sdt-box">
      <input
        type="checkbox"
        aria-label={words.selectPage}
        aria-disabled={boxes.selectable.length === 0 ? "true" : undefined}
        checked={boxes.all}
        defaultChecked={boxes.all}
        indeterminate={boxes.mixed}
        onkeydown={(event) => keepFormOnEnter(event)}
        onclick={(event) => boxes.pressPage(event)}
      />
    </label>
  </th>{/if}
{#if detail}<th
    class={[
      // Stryker disable next-line StringLiteral: held by THEME-59 (look.spec.ts)
      "sdt-th sdt-control",
      // Held by STK-03, STK-17 and STK-19 (sticky-columns.spec.ts); `all` names the ConditionalExpression,
      // EqualityOperator, LogicalOperator and StringLiteral mutants measured on the line, too long to list
      // Stryker disable next-line all: see above
      sticks && "sdt-sticky",
    ]}
    scope="col"
    bind:this={detailsHead}
  >
    <span class="sdt-sr-only">{words.detailsColumn}</span>
  </th>{/if}
