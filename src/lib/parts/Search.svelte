<script lang="ts">
  import type { Snippet } from "svelte";
  import { SEARCH_DELAY_MS, SearchText } from "../search.svelte.js";
  import type { DataTableMessages, DataTableProps } from "../types.js";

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
    // The global search's options
    children?: Snippet;
  };

  const {
    label,
    words,
    search,
    searchDelay,
    searchOnEnter,
    maxLength,
    onsearch,
    global,
    children,
  }: Props = $props();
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
  // Text typed into the server's HTML before this runs: the field keeps it and searches for it, as for any typing.
  // Read here, before the markup writes the field; one that no server rendered is not in the document yet, and on the
  // server there is none
  const field = globalThis.document?.getElementById(id) as
    HTMLInputElement | null | undefined;
  if (field && field.value !== field.defaultValue) box.input(field.value);
  // "Reset table": the field shows the applied search again, so a pause that still runs finds nothing to emit
  export const clear = (): void => {
    box.own = null;
  };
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
    defaultValue={box.text}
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
  <!-- The search options come after the field, its hint and its alerts (#1737) -->
  {@render children?.()}
</div>
