<script lang="ts" generics="Row">
  import { untrack } from "svelte";
  import { nextColumnState } from "../columns.js";
  import { steppedWidth, type Resize } from "../widths.js";
  import type {
    DataTableColumn,
    DataTableColumnState,
    DataTableMessages,
  } from "../types.js";
  import { Popover } from "./popover.svelte.js";

  type Props = {
    columns: readonly DataTableColumn<Row>[];
    columnState: DataTableColumnState | null | undefined;
    // The ids of the hidden columns, as the table applies them (COL-25)
    hidden: readonly string[];
    words: Pick<
      DataTableMessages,
      | "columns"
      | "moveToStart"
      | "moveEarlier"
      | "moveLater"
      | "moveToEnd"
      | "narrower"
      | "wider"
    >;
    oncolumnstate: (next: DataTableColumnState) => void;
    // Emits the move of column `id` to index `to` of the display order (COL-08)
    onmove: (id: string, to: number) => void;
    // A column's width and its resize while the columns are resizable, undefined otherwise (COL-21, COL-32)
    widthOf: (id: string) => Resize | undefined;
  };

  const {
    columns,
    columnState,
    hidden,
    words,
    oncolumnstate,
    onmove,
    widthOf,
  }: Props = $props();
  // A button's visible words and the label are one name: Svelte trims a bare space beside a tag, so it is a value
  const SPACE = " ";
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
    if (!locked(id)) oncolumnstate(nextColumnState(columnState, hidden, id));
  };
  // The sticky columns come first and have no move buttons (STK-07). The four moves of an entry, in their order
  // (COL-08): each gives the index its column goes to, among all the columns
  const pinned = $derived(
    columns.filter((column) => column.sticky === true).length,
  );
  const MOVES = [
    { words: "moveToStart", to: () => pinned },
    { words: "moveEarlier", to: (index: number) => index - 1 },
    { words: "moveLater", to: (index: number) => index + 1 },
    { words: "moveToEnd", to: () => columns.length - 1 },
  ] as const;
  // A move that leaves the column where it is, or puts it among the sticky ones or past the last, cannot happen: the
  // first entry after the sticky ones cannot move to the start or earlier, the last later or to the end (COL-10)
  const atEnd = (index: number, to: number) =>
    to === index || to < pinned || to >= columns.length;
  // The move button whose move was emitted, until the next columns, for the focus of COL-11
  let pressed: HTMLButtonElement | null = null;
  // A press focuses the button, also where a click does not (WebKit), so focus stays on it (COL-10); a move is
  // emitted unless the column is at that end
  const move = (
    event: MouseEvent & { currentTarget: HTMLButtonElement },
    index: number,
    to: number,
  ) => {
    event.currentTarget.focus({ preventScroll: true });
    if (atEnd(index, to)) return;
    pressed = event.currentTarget;
    onmove(columns[index].id, to);
  };
  // "Narrower", then "Wider"
  const STEPS = [-1, 1] as const;
  // A press on "Narrower" or "Wider" focuses the button, as a move's does, and emits the width one step on, unless the
  // column is at that bound (COL-32); the table shows it only once `columnState` does (COL-35)
  const resize = (
    event: MouseEvent & { currentTarget: HTMLButtonElement },
    size: Resize,
    step: -1 | 1,
  ) => {
    event.currentTarget.focus({ preventScroll: true });
    const next = steppedWidth(size.now, step);
    if (next !== size.now) size.resize(next);
  };
  // The list moves an entry by taking it out of the document, which drops focus from its button: after the new order
  // is drawn, focus goes back to the pressed button, the moved column's (COL-11), unless it has gone elsewhere since
  $effect(() => {
    void columns;
    untrack(() => {
      const lost = [document.body, null, pop.dialog].includes(
        document.activeElement as HTMLElement | null,
      );
      if (pressed?.isConnected && pop.open && lost)
        pressed.focus({ preventScroll: true });
      pressed = null;
    });
  });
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
    {#each columns as column, index (column.id)}
      {@const size = widthOf(column.id)}
      <div class="sdt-option">
        <label class={[locked(column.id) && "sdt-locked"]}>
          <input
            type="checkbox"
            checked={isShown(column.id)}
            aria-disabled={locked(column.id) ? "true" : undefined}
            onchange={(event) => press(event, column.id)}
          />
          {column.label}
        </label>
      </div>
      <!-- A column that can move: its four move buttons on a line of their own, two to a line (COL-40) -->
      {#if column.sticky !== true}
        <div class="sdt-option sdt-moves">
          {#each MOVES as step (step.words)}
            {@const to = step.to(index)}
            <button
              class="sdt-button"
              type="button"
              aria-disabled={atEnd(index, to) ? "true" : undefined}
              onclick={(event) => move(event, index, to)}
            >
              {words[step.words]}{SPACE}<span class="sdt-sr-only">
                {column.label}
              </span>
            </button>
          {/each}
        </div>
      {/if}
      <!-- While the columns are resizable, the entry's second line: its width buttons at the dialog's inline end, on
           every entry, so toggling a box never changes an entry's height (COL-40) -->
      {#if size}
        <div class="sdt-option sdt-sizes">
          {#each STEPS as step (step)}
            <button
              class="sdt-button"
              type="button"
              aria-disabled={steppedWidth(size.now, step) === size.now
                ? "true"
                : undefined}
              onclick={(event) => resize(event, size, step)}
            >
              {step < 0 ? words.narrower : words.wider}{SPACE}<span
                class="sdt-sr-only"
              >
                {column.label}
              </span>
            </button>
          {/each}
        </div>
      {/if}
    {/each}
  {/if}
</div>
