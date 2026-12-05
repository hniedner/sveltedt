<script lang="ts" generics="Row">
  import { nextColumnState } from "../columns.js";
  import type {
    DataTableColumn,
    DataTableColumnState,
    DataTableMessages,
  } from "../types.js";

  type Props = {
    columns: readonly DataTableColumn<Row>[];
    columnState: DataTableColumnState | null | undefined;
    words: Pick<DataTableMessages, "columns">;
    oncolumnstate: (next: DataTableColumnState) => void;
  };

  const { columns, columnState, words, oncolumnstate }: Props = $props();
  const dialogId = $props.id();
  let open = $state(false);
  const hidden = $derived(columnState?.hidden ?? []);
</script>

<!-- SKELETON for the failing tests of #90: the button, its dialog and the boxes, no behaviour yet -->
<button
  class="sdt-button"
  type="button"
  aria-expanded={open}
  popovertarget={dialogId}
>
  {words.columns}
</button>
<div
  class="sdt-dialog"
  id={dialogId}
  popover="auto"
  tabindex="-1"
  role="dialog"
  aria-label={words.columns}
  onbeforetoggle={(event) => {
    open = event.newState === "open";
  }}
>
  {#if open}
    {#each columns as column (column.id)}
      <label class="sdt-option">
        <input
          type="checkbox"
          checked={!hidden.includes(column.id)}
          onchange={() =>
            oncolumnstate(nextColumnState(columnState, column.id))}
        />
        {column.label}
      </label>
    {/each}
  {/if}
</div>
