<script lang="ts" generics="Row">
  import { nextColumnState } from "../columns.js";
  import type {
    DataTableColumn,
    DataTableColumnState,
    DataTableMessages,
  } from "../types.js";
  import { Popover } from "./popover.svelte.js";

  type Props = {
    columns: readonly DataTableColumn<Row>[];
    columnState: DataTableColumnState | null | undefined;
    // The ids of the hidden columns, as the table reads them from `columnState`
    hidden: readonly string[];
    words: Pick<DataTableMessages, "columns">;
    oncolumnstate: (next: DataTableColumnState) => void;
  };

  const { columns, columnState, hidden, words, oncolumnstate }: Props =
    $props();
  // Ties the button to its dialog, unique per table on the page
  const dialogId = $props.id();
  // The button and its dialog, and how they open and close, as a filter dialog's (COL-27, COL-28)
  const pop = new Popover();
  const isShown = (id: string) => !hidden.includes(id);
  // The one column left shown cannot be hidden (COL-03)
  const lastShown = $derived(
    columns.filter((column) => isShown(column.id)).length === 1,
  );
  const locked = (id: string) => lastShown && isShown(id);
  // The browser has already flipped the box; put it back to what the chooser showed, the value Svelte wrote last, so
  // nothing changes until `columnState` does (COL-06, as FILT-62); then emit the whole next state (COL-05), unless the
  // box is the last shown column's (COL-03)
  const press = (
    event: Event & { currentTarget: HTMLInputElement },
    id: string,
  ) => {
    event.currentTarget.checked = isShown(id);
    if (!locked(id)) oncolumnstate(nextColumnState(columnState, id));
  };
</script>

<!-- The button "Columns" and the column chooser, a popover dialog named "Columns" that follows it in the document
     (section 12 of spec/table.md): one box per given column, in the columns' order, checked while it is shown (COL-02).
     The boxes exist only while the dialog is open, as a filter dialog's fields. tabindex -1: a press inside the dialog
     that lands on no box keeps focus in it, where Escape is heard (COL-28, as FILT-36) -->
<button
  class="sdt-button"
  bind:this={pop.button}
  type="button"
  aria-expanded={pop.open}
  popovertarget={dialogId}
  onkeydown={pop.closeOnEscape}
  onfocusout={pop.closeOnLeave}
  onclick={pop.keepFocusOnClose}
>
  {words.columns}
</button>
<div
  class="sdt-dialog"
  bind:this={pop.dialog}
  id={dialogId}
  popover="auto"
  tabindex="-1"
  role="dialog"
  aria-label={words.columns}
  onkeydown={pop.dialogKey}
  onfocusout={pop.closeOnLeave}
  onbeforetoggle={pop.beforeToggle}
  ontoggle={pop.focusFirst}
>
  {#if pop.open}
    {#each columns as column (column.id)}
      <label class="sdt-option">
        <input
          type="checkbox"
          checked={isShown(column.id)}
          aria-disabled={locked(column.id) ? "true" : undefined}
          onchange={(event) => press(event, column.id)}
        />
        {column.label}
      </label>
    {/each}
  {/if}
</div>
