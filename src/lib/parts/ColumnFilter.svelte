<script lang="ts">
  import type {
    DataTableFilter,
    DataTableFilterState,
    DataTableMessages,
    DataTableProps,
  } from "../types.js";
  import { untrack } from "svelte";
  import { findable, narrowed, offered, toggled } from "../filters.js";
  import { handOver } from "../hand-over.svelte.js";
  import { Picks } from "../picks.svelte.js";
  import { Popover } from "./popover.svelte.js";
  import Search from "./Search.svelte";

  type Props = Pick<
    DataTableProps<unknown>,
    "searchDelay" | "searchOnEnter" | "maxLength"
  > & {
    id: string;
    label: string;
    filter: DataTableFilter;
    // The filter the application applied to this column
    applied: DataTableFilterState | undefined;
    // Called as the dialog opens and closes
    onopen: (open: boolean) => void;
    // The table's side of a change of this column's filter: its id and next state
    onapply: (
      change: Readonly<{ id: string; state: DataTableFilterState }>,
    ) => void;
    words: Pick<
      DataTableMessages,
      | "filterButton"
      | "filterDialog"
      | "filterText"
      | "findOptions"
      | "noOptions"
      | "emptyOption"
      | "pressEnter"
      | "textHiddenCharacter"
      | "textTooLong"
    >;
  };

  const {
    id,
    label,
    filter,
    applied,
    onopen,
    words,
    searchDelay,
    searchOnEnter,
    maxLength,
    onapply,
  }: Props = $props();
  // Ties the button to its dialog, unique per part on the page
  const dialogId = $props.id();
  // The find field's text: it narrows the options shown, never the selection, and goes with the dialog (FILT-18)
  // Stryker disable next-line StringLiteral: equivalent, the popover clears it at every open, before the field renders
  let find = $state("");
  // The button and its dialog, and how they open and close; the find field's text goes with each change
  const pop = new Popover(() => {
    find = "";
    seen = [];
    onopen(pop.open);
  });
  // The options can change with each answer, so under the open dialog. A box that moves, or goes, drops focus to the
  // page body: it gets it back, or the dialog does, where Escape is heard (FILT-36).
  // Held in the browser, as the simulated DOM focuses nothing in a popover (filter-dialog-focus.spec.ts, "new options …")
  // Stryker disable LogicalOperator,ArrowFunction,BlockStatement,ConditionalExpression,BooleanLiteral,ObjectLiteral: see above
  let held: HTMLElement | null = null;
  const handed = handOver(
    () => filter,
    // Kept while the options change again before focus is back
    () => (held = pop.focused ?? held),
  );
  $effect(() => {
    void handed.drawn;
    untrack(() => {
      if (held && !pop.focused)
        (held.isConnected ? held : pop.dialog).focus({ preventScroll: true });
      held = null;
    });
  });
  // Stryker restore all
  // Escape and Enter on the button and in the dialog (FILT-07, FILT-36, FILT-65)
  $effect(() => pop.listen());
  // The browser does not tell that a dialog taken out of the page has closed
  $effect(() => () => onopen(false));
  // What the dialog shows and works from: the applied selection, or the last press `filters` has not answered (FILT-61)
  const picks = new Picks(
    () => (applied?.kind === "categorical" ? applied.selected : []),
    () => pop.open,
  );
  const selected = $derived(new Set(picks.selected));
  const isSelected = (value: string) => selected.has(value);
  // The values selected since the dialog opened: one that no option has stays a choice, unticked, until it closes, so
  // its box keeps focus and a slip can be undone (#1825). No state: the markup reads it anew at each change of `picks`
  let seen: readonly string[];
  const rememberAndOffer = (
    of: Extract<DataTableFilter, { kind: "categorical" }>,
  ) => {
    seen = [...new Set([...seen, ...picks.selected])];
    return offered(of, words.emptyOption, seen);
  };
</script>

<!-- Adapted from ontoprism, frontend/src/lib/components/data-table/DataTableFilterPopover.svelte (Apache License 2.0,
     the owner's own project): the dialog named "<label> filter" (FILT-02). The button and its dialog, which follows it
     in the document (the filter dialog statements' intro). The dialog is a popover: the browser
     opens it on a press of the button and holds whether it is open. The text filter's field is the search field's part
     and class, given this column's applied text (FILT-01). A categorical filter's options are one checkbox each,
     checked while its value is selected, or while a press `filters` has not answered selects it (FILT-17, FILT-62),
     with `emptyOption` one more for no value, last (FILT-53); a press emits the next selection, in the options' order
     (FILT-04); a press toggles within the selection a press `filters` has not answered (FILT-61). Over 10 options a
     find field narrows the ones shown (FILT-52, FILT-18); a press still builds on all of them -->
<button
  class="sdt-button"
  bind:this={pop.button}
  type="button"
  aria-label={words.filterButton(label)}
  popovertarget={dialogId}
  onfocusout={(event) => pop.closeOnLeave(event)}
  onclick={() => pop.keepFocusOnClose()}
>
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 16 16"
    width="12"
    height="12"
  >
    <path d="M1 2h14l-5.5 6.5V14l-3-1.5V8.5z" fill="currentColor" />
  </svg>
</button>
<!-- tabindex -1: a press inside the dialog that lands on no field keeps focus in it, where Escape is heard (FILT-36) -->
<div
  class="sdt-dialog"
  bind:this={pop.dialog}
  id={dialogId}
  popover="auto"
  tabindex="-1"
  role="dialog"
  aria-label={words.filterDialog(label)}
  onfocusout={(event) => pop.closeOnLeave(event)}
  onbeforetoggle={(event) => pop.beforeToggle(event)}
  ontoggle={(event) => pop.focusFirst(event)}
>
  {#if pop.open}
    {const filter = $derived(handed.current)}
    {#if filter.kind === "text"}
      <Search
        label={words.filterText(label)}
        {words}
        search={applied?.kind === "text" ? applied.text : ""}
        {searchDelay}
        {searchOnEnter}
        {maxLength}
        onsearch={(next: string) => {
          // A dialog that closed as its column moved applies nothing more: the text waits in its field
          if (!pop.gone) onapply({ id, state: { kind: "text", text: next } });
        }}
      />
    {:else}
      {const options = $derived(rememberAndOffer(filter))}
      <!-- A find field above the options while there are more than 10, the option for no value included (FILT-52) -->
      {const finds = $derived(findable(options.length))}
      {const shown = $derived(finds ? narrowed(options, find) : options)}
      {#if finds}
        <input
          class="sdt-field"
          type="search"
          aria-label={words.findOptions(label)}
          value={find}
          defaultValue={find}
          oninput={(event) => (find = event.currentTarget.value)}
        />
      {/if}
      {#each shown as option (option.value)}
        <label class="sdt-option">
          <input
            type="checkbox"
            checked={isSelected(option.value)}
            defaultChecked={isSelected(option.value)}
            onchange={(event) => {
              // The browser has already flipped the box; put it back to what the dialog showed, the value Svelte wrote
              // last: Svelte skips a write equal to that one, so the render after the press, or after an answer
              // `onapply` gives at once, sets the box (FILT-62)
              event.currentTarget.checked = isSelected(option.value);
              const next = toggled(options, isSelected, option.value);
              picks.press(next);
              onapply({
                id,
                state: {
                  kind: "categorical",
                  selected: next,
                },
              });
            }}
          />
          {option.label}
        </label>
      {/each}
      {#if finds}
        <!-- A status message while no option matches, in an element there before its text (FILT-64) -->
        <p role="status">{shown.length === 0 ? words.noOptions : ""}</p>
      {/if}
    {/if}
  {/if}
</div>
