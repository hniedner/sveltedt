<script lang="ts">
  import type {
    DataTableFilter,
    DataTableFilterState,
    DataTableMessages,
    DataTableProps,
  } from "../types.js";
  import { narrowed, offered, toggled } from "../filters.js";
  import { Picks } from "../picks.svelte.js";
  import Search from "./Search.svelte";

  type Props = Pick<
    DataTableProps<unknown>,
    "searchDelay" | "searchOnEnter" | "maxLength" | "onfilter"
  > & {
    id: string;
    label: string;
    filter: DataTableFilter;
    // The filter the application applied to this column
    applied: DataTableFilterState | undefined;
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
    onfilter,
  }: Props = $props();
  // Ties the button to its dialog, unique per part on the page
  const dialogId = $props.id();
  // The browser holds whether the dialog is open; this mirrors it from the event that precedes every change, so the
  // fields exist only while it is open and their unsent text and pause go with it, and the button's aria-expanded
  // follows it (FILT-11)
  let open = $state(false);
  // The find field's text: it narrows the options shown, never the selection, and goes with the dialog (FILT-18)
  let find = $state("");
  // What the dialog shows and works from: the applied selection, or the last press `filters` has not answered (FILT-61)
  const picks = new Picks(
    // Stryker disable next-line ArrayDeclaration: a value that is no option is never shown or emitted (toggled keeps option values)
    () => (applied?.kind === "categorical" ? applied.selected : []),
    () => open,
  );
  const isSelected = (value: string) => picks.selected.includes(value);
  let button: HTMLButtonElement;
  let dialog: HTMLElement;
  // Escape in the open dialog, or on its button, closes it and gives focus back to the button (FILT-07); the key goes
  // no further, so an application's Escape listener on `document` or `window` never acts on a press that only closed
  // the dialog (FILT-36). While the dialog is closed the key is left to the page, and so is an Escape that cancels
  // text an input method is composing (WebKit sends that keydown after the composition ended, with keyCode 229 its
  // only mark)
  const closeOnEscape = (event: KeyboardEvent) => {
    if (!open || event.key !== "Escape") return;
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.hidePopover();
    button.focus();
  };
  // Enter on a field of the dialog (the find field, a checkbox) does not submit a form the table sits in, as Enter in a
  // text filter's field does not (FILT-65); an Enter that ends a composition is the input method's (FILT-66)
  const keepFormOnEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229)
      return;
    if (event.target instanceof HTMLInputElement) event.preventDefault();
  };
  // Focus that moves from the dialog or its button to another element closes the dialog (FILT-20); between the two it
  // stays open (FILT-21). Focus that goes to no element, as on a switch to another window, leaves it open: it returns
  // where it was
  const closeOnLeave = (event: FocusEvent) => {
    const to = event.relatedTarget;
    if (!open || !(to instanceof Node)) return;
    if (dialog.contains(to) || button.contains(to)) return;
    dialog.hidePopover();
  };
  // A press on the button of the open dialog closes it and leaves focus on the button (FILT-63). WebKit does not focus
  // a pressed button, so focus would stay in the closing dialog and fall to the body; the press runs before the
  // browser closes the dialog, while focus moving to the button keeps it open (FILT-21)
  const keepFocusOnClose = () => {
    if (open) button.focus();
  };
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
  bind:this={button}
  type="button"
  aria-label={words.filterButton(label)}
  aria-expanded={open}
  popovertarget={dialogId}
  onkeydown={closeOnEscape}
  onfocusout={closeOnLeave}
  onclick={keepFocusOnClose}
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
  bind:this={dialog}
  id={dialogId}
  popover="auto"
  tabindex="-1"
  role="dialog"
  aria-label={words.filterDialog(label)}
  onkeydown={(event) => {
    closeOnEscape(event);
    keepFormOnEnter(event);
  }}
  onfocusout={closeOnLeave}
  onbeforetoggle={(event) => {
    open = event.newState === "open";
    find = "";
  }}
  ontoggle={(event) => {
    // The fields render after beforetoggle, so the browser's own focusing found none: focus goes to the first (FILT-12)
    if (event.newState !== "open") return;
    // Stryker disable next-line OptionalChaining: unreachable fallback, every dialog holds a field, as a categorical filter without options is a fault (FILT-32)
    event.currentTarget.querySelector("input")?.focus();
  }}
>
  {#if open}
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
          onfilter?.({ id, state: { kind: "text", text: next } })}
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
              // `onfilter` gives at once, sets the box (FILT-62)
              event.currentTarget.checked = isSelected(option.value);
              const next = toggled(options, isSelected, option.value);
              picks.press(next);
              // Stryker disable next-line OptionalChaining: unreachable fallback, a filter exists only with an onfilter (FILT-32)
              onfilter?.({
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
