<script lang="ts">
  import { keepFormOnEnter } from "./popover.svelte.js";
  import { SEARCH_DELAY_MS, SearchText } from "../search.svelte.js";
  import type {
    DataTableMessages,
    DataTableProps,
    DataTableSearchOption,
  } from "../types.js";

  type Props = Pick<
    DataTableProps<unknown>,
    "search" | "searchDelay" | "searchOnEnter" | "maxLength"
  > & {
    label: string;
    words: Pick<
      DataTableMessages,
      "pressEnter" | "textHiddenCharacter" | "textTooLong"
    > &
      Partial<Pick<DataTableMessages, "searchPlaceholder">>;
    onsearch: (text: string) => void;
    // The table's global search, whose element the stylesheet places on the line above the table (THEME-60)
    global?: boolean;
    // The global search's options and the settings each select shows, every option's id with a choice of it, and
    // where a choice goes (#1737); none in a filter dialog
    options?: readonly DataTableSearchOption[];
    settings?: Readonly<Record<string, string>>;
    onsettings?: (next: Readonly<Record<string, string>>) => void;
  };

  const {
    label,
    words,
    search,
    searchDelay,
    searchOnEnter,
    maxLength,
    onsearch,
    global = false,
    options = [],
    settings = {},
    // A filter dialog has no options, so no select calls it
    onsettings = () => {},
  }: Props = $props();
  // A choice sends the whole next record, then the select shows the applied setting again until it changes, so a
  // change the application ignores or refuses shows nothing it did not apply (as PageSize's choose, PAGE-22)
  function choose(
    option: DataTableSearchOption,
    event: Event & { currentTarget: HTMLSelectElement },
  ): void {
    const value = event.currentTarget.value;
    event.currentTarget.value = settings[option.id];
    onsettings({ ...settings, [option.id]: value });
  }
  // Ties the label and the messages to the field, unique per part on the page
  const id = $props.id();
  const limit = $derived(maxLength ?? 255);
  // The defaults are applied here, after the table validated the settings, so a null stays a fault
  const box = new SearchText(
    () => search ?? "",
    () => ({
      delay: searchDelay ?? SEARCH_DELAY_MS,
      onEnter: searchOnEnter ?? false,
      maxLength: limit,
    }),
    (text) => onsearch(text),
  );
</script>

<!-- Shown for the global search and, in a column's filter dialog, for a text filter's field (FILT-01). A plain
     element, no role: it holds the label and the field, and for the global search carries sdt-search (THEME-50). For
     the global search it comes after the `actions` snippet and before the toolbar, the `panels` snippet and the region
     (FILT-45); in a filter dialog it sits in the dialog -->
<div class={[global && "sdt-search"]}>
  <label for={id}>{label}</label>
  <input
    class="sdt-field"
    {id}
    type="search"
    autocomplete="off"
    placeholder={global ? words.searchPlaceholder || undefined : undefined}
    value={box.text}
    aria-invalid={box.hidden || box.tooLong ? "true" : undefined}
    aria-describedby={[
      searchOnEnter ? `${id}-hint` : null,
      box.hidden ? `${id}-hidden` : null,
      box.tooLong ? `${id}-long` : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined}
    oninput={(event) => box.input(event.currentTarget.value)}
    onkeydown={(event) => {
      // Enter that ends an input method's composition confirms the characters and is left to the page (FILT-66);
      // WebKit sends it after the composition ended, with keyCode 229 its only mark
      if (event.key !== "Enter" || event.isComposing || event.keyCode === 229)
        return;
      // Enter applies the text and does not submit a form the table sits in (FILT-65)
      event.preventDefault();
      box.apply();
    }}
  />
  {#if searchOnEnter}<div id="{id}-hint">{words.pressEnter}</div>{/if}
  {#if box.hidden}<div role="alert" id="{id}-hidden">
      {words.textHiddenCharacter}
    </div>{/if}
  {#if box.tooLong}<div role="alert" id="{id}-long">
      {words.textTooLong(limit)}
    </div>{/if}
  <!-- The search options after the field, its hint and its alerts, each a select named by its visible label (#1737) -->
  {#each options as option, i (option.id)}
    <label for="{id}-option-{i}">{option.label}</label>
    <select
      id="{id}-option-{i}"
      class="sdt-field"
      value={settings[option.id]}
      onchange={(event) => choose(option, event)}
      onkeydown={keepFormOnEnter}
    >
      {#each option.choices as choice (choice.value)}
        <option value={choice.value}>{choice.label}</option>
      {/each}
    </select>
  {/each}
</div>
