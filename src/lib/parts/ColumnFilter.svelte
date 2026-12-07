<script lang="ts">
  import type {
    DataTableFilter,
    DataTableFilterState,
    DataTableMessages,
    DataTableProps,
  } from "../types.js";
  import { narrowed, offered, toggled } from "../filters.js";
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
    // The table's side of a change of this column's filter: its id and next state
    onapply?: (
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
  const pop = new Popover(() => (find = ""));
  // What the dialog shows and works from: the applied selection, or the last press `filters` has not answered (FILT-61)
  const picks = new Picks(
    // Stryker disable next-line ArrayDeclaration: a value that is no option is never shown or emitted (toggled keeps option values)
    () => (applied?.kind === "categorical" ? applied.selected : []),
    () => pop.open,
  );
  const isSelected = (value: string) => picks.selected.includes(value);
</script>

<!-- Adapted from ontoprism, frontend/src/lib/components/data-table/DataTableFilterPopover.svelte (Apache License 2.0,
     the owner's own project): the dialog named "<label> filter" (FILT-02). The button and its dialog, which follows it
     in the document (the intro of the filter dialog section of spec/table.md). The dialog is a popover: the browser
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
  aria-expanded={pop.open}
  popovertarget={dialogId}
  onkeydown={pop.closeOnEscape}
  onfocusout={pop.closeOnLeave}
  onclick={pop.keepFocusOnClose}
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
  onkeydown={pop.dialogKey}
  onfocusout={pop.closeOnLeave}
  onbeforetoggle={pop.beforeToggle}
  ontoggle={pop.focusFirst}
>
  {#if pop.open}
    {#if filter.kind === "text"}
      <Search
        label={words.filterText(label)}
        {words}
        search={applied?.kind === "text" ? applied.text : ""}
        {searchDelay}
        {searchOnEnter}
        {maxLength}
        onsearch={(next: string) =>
          // Stryker disable next-line OptionalChaining: unreachable fallback, a filter exists only with an onfilter (FILT-32)
          onapply?.({ id, state: { kind: "text", text: next } })}
      />
    {:else}
      {@const options = offered(filter, words.emptyOption)}
      <!-- A find field above the options while there are more than 10, the option for no value included (FILT-52) -->
      {@const findable = options.length > 10}
      {@const shown = findable ? narrowed(options, find) : options}
      {#if findable}
        <input
          class="sdt-field"
          type="search"
          aria-label={words.findOptions(label)}
          value={find}
          oninput={(event) => (find = event.currentTarget.value)}
        />
      {/if}
      {#each shown as option (option.value)}
        <label class="sdt-option">
          <input
            type="checkbox"
            checked={isSelected(option.value)}
            onchange={(event) => {
              // The browser has already flipped the box; put it back to what the dialog showed, the value Svelte wrote
              // last: Svelte skips a write equal to that one, so the render after the press, or after an answer
              // `onapply` gives at once, sets the box (FILT-62)
              event.currentTarget.checked = isSelected(option.value);
              const next = toggled(options, isSelected, option.value);
              picks.press(next);
              // Stryker disable next-line OptionalChaining: unreachable fallback, a filter exists only with an onfilter (FILT-32)
              onapply?.({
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
      {#if findable}
        <!-- A status message while no option matches, in an element there before its text (FILT-64) -->
        <p role="status">{shown.length === 0 ? words.noOptions : ""}</p>
      {/if}
    {/if}
  {/if}
</div>
