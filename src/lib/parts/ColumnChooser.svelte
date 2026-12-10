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
      | "columnMore"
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
  // The entry whose line of rarer actions is open, by its column's id so the line follows a move; one at a time
  // (COL-41)
  let openId = $state<string | null>(null);
  // The button and its dialog, and how they open and close, as a filter dialog's (COL-27, COL-28); a chooser opened
  // again shows every line closed (COL-41)
  const pop = new Popover(() => (openId = null));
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
  // The step moves stay on the entry's line; the far ones wait in the line "More actions" opens (COL-08, COL-41)
  const STEP_MOVES = [MOVES[1], MOVES[2]];
  const FAR_MOVES = [MOVES[0], MOVES[3]];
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
  // The id of an entry's open line, which its "More actions" controls (COL-41)
  const lineId = (index: number) => `${dialogId}-line-${String(index)}`;
  // A press on "More actions" focuses it, as a move's does (WebKit focuses no pressed button), and opens its entry's
  // line, closing any other, or closes its own (COL-41)
  const toggleLine = (
    event: MouseEvent & { currentTarget: HTMLButtonElement },
    id: string,
  ) => {
    event.currentTarget.focus({ preventScroll: true });
    openId = openId === id ? null : id;
  };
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
  // is drawn, focus goes back to the pressed button, the moved column's (COL-11), unless it has gone elsewhere since.
  // Where the focused control itself is gone (its column's line can no longer exist), focus stays in the dialog
  // (COL-41)
  $effect(() => {
    void columns;
    untrack(() => {
      const lost = [document.body, null, pop.dialog].includes(
        document.activeElement as HTMLElement | null,
      );
      if (pop.open && lost)
        (pressed?.isConnected ? pressed : pop.dialog).focus({
          preventScroll: true,
        });
      pressed = null;
    });
  });
</script>

{#snippet moveButton(
  step: (typeof MOVES)[number],
  index: number,
  label: string,
)}
  {@const to = step.to(index)}
  <button
    class="sdt-button"
    type="button"
    aria-disabled={atEnd(index, to) ? "true" : undefined}
    onclick={(event) => move(event, index, to)}
  >
    {words[step.words]}{SPACE}<span class="sdt-sr-only">
      {label}
    </span>
  </button>
{/snippet}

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
      {@const movable = column.sticky !== true}
      <!-- Open only while the line can hold a button: a column made sticky with no widths leaves none (COL-41) -->
      {@const open = openId === column.id && (movable || size !== undefined)}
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
      <!-- The entry's line: a column that can move has its step buttons, and an entry with a far move or a width has
           "More actions" (COL-08, COL-41) -->
      {#if movable || size}
        <div class="sdt-option sdt-moves">
          {#if movable}
            {#each STEP_MOVES as step (step.words)}
              {@render moveButton(step, index, column.label)}
            {/each}
          {/if}
          <button
            class="sdt-button"
            type="button"
            aria-expanded={open}
            aria-controls={open ? lineId(index) : undefined}
            onclick={(event) => toggleLine(event, column.id)}
          >
            {words.columnMore}{SPACE}<span class="sdt-sr-only">
              {column.label}
            </span>
          </button>
        </div>
      {/if}
      <!-- The line "More actions" opened: the far moves, then the width buttons while the columns are resizable, at the
           dialog's inline end (COL-41, COL-32) -->
      {#if open}
        <div class="sdt-option sdt-sizes" id={lineId(index)}>
          {#if movable}
            {#each FAR_MOVES as step (step.words)}
              {@render moveButton(step, index, column.label)}
            {/each}
          {/if}
          {#if size}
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
          {/if}
        </div>
      {/if}
    {/each}
  {/if}
</div>
