<script lang="ts" generics="Row">
  import { untrack } from "svelte";
  import { nextColumnState } from "../columns.js";
  import type { DragSide } from "../drag.js";
  import { findable, narrowed } from "../filters.js";
  import { clearance, innerBox } from "../sticky.js";
  import { scaleDown, steppedWidth, type Resize } from "../widths.js";
  import type {
    DataTableColumn,
    DataTableColumnState,
    DataTableMessages,
  } from "../types.js";
  import EntryGrip from "./EntryGrip.svelte";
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
      | "findColumns"
      | "noColumns"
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
  // A button's words and the label are one name: Svelte trims a bare space beside a tag, so it is a value
  const SPACE = " ";
  // Each button's glyph (COL-43), drawn in its colour on a 16 by 16 grid: a step move an arrow with a stem, a far move
  // an arrow to a bar, "More actions" three dots, the widths two arrows in or out; the dots take a thicker stroke
  type Glyph =
    (typeof MOVES)[number]["words"] | "columnMore" | "narrower" | "wider";
  const GLYPHS: Record<Glyph, string> = {
    moveEarlier: "M8 13V3M4 7l4-4 4 4",
    moveLater: "M8 3v10M4 9l4 4 4-4",
    moveToStart: "M3 2.5h10M8 14V6M4.5 9.5 8 6l3.5 3.5",
    moveToEnd: "M3 13.5h10M8 2v8M4.5 6.5 8 10l3.5-3.5",
    columnMore: "M3 8h.01M8 8h.01M13 8h.01",
    narrower: "M1 8h5M3.5 5.5 6 8l-2.5 2.5M15 8h-5M12.5 5.5 10 8l2.5 2.5",
    wider: "M6 8H1M3.5 5.5 1 8l2.5 2.5M10 8h5M12.5 5.5 15 8l-2.5 2.5",
  };
  // Ties the button to its dialog, unique per table on the page
  const dialogId = $props.id();
  // The entry whose line of rarer actions is open, by its column's id so the line follows a move; one at a time
  // (COL-41)
  let openId = $state<string | null>(null);
  // The find field's text: it narrows the entries shown, never the columns, and goes with the chooser (COL-45)
  // Stryker disable next-line StringLiteral: equivalent, the popover clears it at every open, before the field renders
  let find = $state("");
  // The button and its dialog, and how they open and close, as a filter dialog's (COL-27, COL-28); a chooser opened
  // again shows every line closed (COL-41) and an empty find field (COL-45)
  const pop = new Popover(() => {
    openId = null;
    find = "";
  });
  // Escape and Enter on the button and in the dialog (COL-27, COL-28, FILT-65)
  $effect(() => pop.listen());
  // A find field above the entries while there are more than 10 (COL-44). It hides the entries it does not match and
  // leaves the list whole, so every entry's index, its move's target and its line's id stay those of all the columns
  // (COL-45); with the field gone, its text hides nothing
  const finds = $derived(findable(columns.length));
  const matches = $derived(
    new Set(narrowed(columns, finds ? find : "").map((column) => column.id)),
  );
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
  const stickyCount = $derived(
    columns.filter((column) => column.sticky === true).length,
  );
  const MOVES = [
    { words: "moveToStart", to: () => stickyCount },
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
    to === index || to < stickyCount || to >= columns.length;
  // The move button whose move was emitted, or the grip whose drop was (COL-53), until the next columns, for the focus
  // of COL-11
  let pressed: HTMLElement | null = null;
  // Whether that press came from a key or a screen reader: the list then scrolls to the button's new place
  let keyed = false;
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
    keyed = event.detail === 0;
    onmove(columns[index].id, to);
  };
  // The column whose grip holds a drag, one at a time, and the column of the entry under the pointer (COL-50, COL-52)
  let drag = $state<{ id: string; over: string | null } | null>(null);
  // The drag's last point, read again when the chooser scrolls under a still pointer (COL-52). Read only during a drag,
  // and a drag's start sets it first
  // Stryker disable next-line ObjectLiteral: equivalent, see above
  let last = { x: 0, y: 0 };
  // The column of the entry at a point of the viewport, null for anything else: outside this chooser, its find field,
  // the line "More actions" opens, and a sticky column's entry, no place to land (COL-50).
  // Read from the dialog's own root, which sees into a shadow root the table is in
  function entryAt(x: number, y: number): string | null {
    const root = pop.dialog.getRootNode() as Document | ShadowRoot;
    const entry = root
      .elementsFromPoint(x, y)
      .find(
        (el) =>
          el.matches("[data-sdt-entry]") &&
          el.closest(".sdt-dialog") === pop.dialog,
      );
    const id = entry?.getAttribute("data-sdt-entry") ?? null;
    return columns.some((column) => column.id === id && column.sticky !== true)
      ? id
      : null;
  }
  // A grip's side of its drag (COL-50): the column is the entry's when the press comes, as the list may have moved it. A
  // release over another entry moves the dragged column to that entry's place among all the columns, as the header's
  // grip does (COL-14), and focus returns to the grip (COL-53)
  const dragSide = (grip: HTMLElement): DragSide => ({
    start(x, y) {
      if (drag !== null) return false;
      // A scroll before the first move reads the press's point, not the last drag's
      last = { x, y };
      drag = {
        id: (grip.parentElement as HTMLElement).dataset.sdtEntry as string,
        over: null,
      };
      // A drag's start closes an open line "More actions" (COL-52)
      openId = null;
      return true;
    },
    move(x, y) {
      last = { x, y };
      follow();
    },
    // pointerDrag calls `drop` only during the drag its `start` opened
    drop(x, y) {
      const { id } = drag as { id: string };
      drag = null;
      const target = entryAt(x, y);
      if (target === null || target === id) return;
      pressed = grip;
      keyed = false;
      onmove(
        id,
        columns.findIndex((column) => column.id === target),
      );
    },
    cancel() {
      drag = null;
    },
  });
  // The entry under the drag's last point, on a move and on a scroll of the chooser (COL-52)
  function follow() {
    if (drag !== null) drag.over = entryAt(last.x, last.y);
  }
  // The dragged column's index during a drag, -1 otherwise: an entry it would land on is marked before it where it
  // stands earlier, after it where it stands later (COL-52)
  const dragFrom = $derived(
    // Equivalent: with no drag, findIndex finds no column (`drag?.id` is undefined, and `?.` is for the types) and no
    // mark reads the index (a landing needs a drag); the condition made true is killed by the start mark's row
    // Stryker disable next-line ConditionalExpression,OptionalChaining,UnaryOperator: see above
    drag === null ? -1 : columns.findIndex((column) => column.id === drag?.id),
  );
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
  // Focus without a scroll of the window (A11Y-38); after a key the dialog alone scrolls to the button, also where the
  // move left it in the document, and so left it its focus
  function refocus(target: HTMLElement, lost: boolean): void {
    if (lost) target.focus({ preventScroll: true });
    if (keyed && target.matches(":focus"))
      pop.dialog.scrollTop +=
        clearance(target.getBoundingClientRect(), innerBox(pop.dialog), false)
          .y / scaleDown(pop.dialog);
  }
  // The list moves an entry by taking it out of the document, which drops focus from its button: after the new order
  // is drawn, focus goes back to the pressed button, the moved column's (COL-11), unless it has gone elsewhere since.
  // Where the focused control itself is gone (its column's line can no longer exist), focus stays in the dialog
  // (COL-41)
  $effect(() => {
    void columns;
    untrack(() => {
      const { body, activeElement } = pop.dialog.ownerDocument;
      const lost = [body, null, pop.dialog].includes(
        activeElement as HTMLElement | null,
      );
      if (pop.open) refocus(pressed?.isConnected ? pressed : pop.dialog, lost);
      pressed = null;
      keyed = false;
    });
  });
</script>

{#snippet moveButton(
  step: (typeof MOVES)[number],
  index: number,
  label: string,
)}
  {const to = $derived(step.to(index))}
  <button
    class="sdt-button"
    type="button"
    title={`${words[step.words]} ${label}`}
    aria-disabled={atEnd(index, to) ? "true" : undefined}
    onclick={(event) => move(event, index, to)}
  >
    {@render face(step.words, label)}
  </button>
{/snippet}

<!-- A button's glyph, and its words and the column's label as its name only, which its `title` repeats (COL-43) -->
{#snippet face(glyph: Glyph, label: string)}
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 16 16"
    width="16"
    height="16"
  >
    <path
      d={GLYPHS[glyph]}
      fill="none"
      stroke="currentColor"
      stroke-width={glyph === "columnMore" ? 2.5 : 1.5}
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
  <span class="sdt-sr-only">{words[glyph]}{SPACE}{label}</span>
{/snippet}

<!-- The button "Columns" and the column chooser, a popover dialog named "Columns" that follows it in the
     document. The dialog holds one box per given column, in the columns' order, checked while it is shown (COL-02),
     and over 10 columns a find field above them and a status line below (COL-44, COL-46). The boxes exist only while
     the dialog is open, as a filter dialog's fields. tabindex -1: a press inside the dialog
     that lands on no box keeps focus in it, where Escape is heard (COL-28, as FILT-36) -->
<button
  class="sdt-button"
  bind:this={pop.button}
  type="button"
  aria-expanded={pop.open}
  popovertarget={dialogId}
  onfocusout={(event) => pop.closeOnLeave(event)}
  onclick={() => pop.keepFocusOnClose()}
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
  onfocusout={(event) => pop.closeOnLeave(event)}
  onscroll={follow}
  onbeforetoggle={(event) => pop.beforeToggle(event)}
  ontoggle={(event) => pop.focusFirst(event)}
>
  {#if pop.open}
    {#if finds}
      <input
        class="sdt-field"
        type="search"
        aria-label={words.findColumns}
        value={find}
        defaultValue={find}
        oninput={(event) => (find = event.currentTarget.value)}
      />
    {/if}
    {#each columns as column, index (column.id)}
      {#if matches.has(column.id)}
        {const size = $derived(widthOf(column.id))}
        {const movable = $derived(column.sticky !== true)}
        <!-- Open only while the line can hold a button: a column made sticky with no widths leaves none (COL-41) -->
        {const open = $derived(
          openId === column.id && (movable || size !== undefined),
        )}
        <!-- The entry's line: a column that can move has its grip (COL-49), then the box and label, then its step
           buttons, and an entry with a far move or a width has "More actions" (COL-08, COL-41, COL-42) -->
        <!-- Its marks during a drag (COL-52): the dragged column's, or the edge where it would land -->
        {const dragged = $derived(drag?.id === column.id)}
        {const lands = $derived(!dragged && drag?.over === column.id)}
        <div
          class={[
            "sdt-option",
            !movable && "sdt-pinned",
            dragged && "sdt-dragged",
            // Equivalent with `<=` and `>=`: an entry it lands on is not the dragged one, so its index is never
            // dragFrom; the other comparison is killed by the mark rows (chooser-grip.test.ts)
            // Stryker disable next-line EqualityOperator: see above
            lands && index < dragFrom && "sdt-drop-start",
            // Stryker disable next-line EqualityOperator: see above
            lands && index > dragFrom && "sdt-drop-end",
          ]}
          data-sdt-entry={column.id}
        >
          {#if movable}
            <EntryGrip held={drag?.id === column.id} side={dragSide} />
          {/if}
          <label class={[locked(column.id) && "sdt-locked"]}>
            <input
              type="checkbox"
              checked={isShown(column.id)}
              defaultChecked={isShown(column.id)}
              aria-disabled={locked(column.id) ? "true" : undefined}
              onchange={(event) => press(event, column.id)}
            />
            {column.label}
          </label>
          {#if movable}
            {#each STEP_MOVES as step (step.words)}
              {@render moveButton(step, index, column.label)}
            {/each}
          {/if}
          {#if movable || size}
            <button
              class="sdt-button"
              type="button"
              title={`${words.columnMore} ${column.label}`}
              aria-expanded={open}
              aria-controls={open ? lineId(index) : undefined}
              onclick={(event) => toggleLine(event, column.id)}
            >
              {@render face("columnMore", column.label)}
            </button>
          {/if}
        </div>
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
                {const glyph = $derived(
                  // `<=` is equivalent: a step is -1 or 1, never 0 (STEPS). Stryker has no disable per operator, so this one
                  // also covers `>=`, already killed: it swaps the two buttons, which the COL-32 rows "200, Wider Name" and
                  // "200, Narrower Name" of column-chooser.test.ts catch
                  // Stryker disable next-line EqualityOperator: `<=` equivalent, see above
                  step < 0 ? "narrower" : "wider",
                )}
                <button
                  class="sdt-button"
                  type="button"
                  title={`${words[glyph]} ${column.label}`}
                  aria-disabled={steppedWidth(size.now, step) === size.now
                    ? "true"
                    : undefined}
                  onclick={(event) => resize(event, size, step)}
                >
                  {@render face(glyph, column.label)}
                </button>
              {/each}
            {/if}
          </div>
        {/if}
      {/if}
    {/each}
    {#if finds}
      <!-- A status message while no entry matches, in an element there before its text (COL-46, as FILT-64) -->
      <p role="status">{matches.size === 0 ? words.noColumns : ""}</p>
    {/if}
  {/if}
</div>
