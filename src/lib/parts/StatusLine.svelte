<script lang="ts">
  import type { DataTableMessages, DataTableProps } from "../types.js";
  import type { TableView } from "../view.svelte.js";

  type Props = Pick<DataTableProps<unknown>, "status"> & {
    // Whether the input has no fault
    valid: boolean;
    // Loading or busy, with valid input (STATE-09)
    pending: boolean;
    view: TableView;
    // The words of the last column move or resize, a new key per change
    changed: { text: string; key: number };
    words: DataTableMessages;
    // The callback of "Cancel" as drawn, and the table's hold of its button, which hands focus on before it goes
    cancel: (() => void) | null | undefined;
    button: HTMLButtonElement | null;
    keep: (button: HTMLButtonElement | null) => void;
  };

  const {
    status,
    valid,
    pending,
    view,
    changed,
    words,
    cancel,
    button,
    keep,
  }: Props = $props();
</script>

<!-- The status line: the status region, "Cancel" beside it and the progress indicator at its foot. It keeps its room
   from the first load or refetch until unmount (STATE-15, STATE-29; `started` is set in view.svelte.ts). The status
   region and the live count stay in the document in every state, the invalid-input alert's included, so a change of
   their text is announced. The indicator is not drawn beside the alert (RND-13): `shown` outlasts a fault for up to
   its 500 ms minimum -->
<div class={[(pending || view.started) && "sdt-status"]}>
  <div role="status" aria-atomic="false">
    {valid && status === "loading" ? words.loading : ""}
    {#if view.still}<span>{words.stillLoading}</span>{/if}
    <!-- Heard, not shown: the table shows the change, and the words stay until the next one (COL-12). A new key is
         a new element, by a list as elsewhere: `{#key}` would bring a helper of Svelte's for this one place -->
    {#each changed.text ? [changed] : [] as { key, text } (key)}<span
        class="sdt-sr-only"
      >
        {text}
      </span>{/each}
    {#if valid && status === "stopped"}<div class="sdt-stopped">
        {words.stopped}
      </div>{/if}
  </div>
  {#if cancel}<button
      class="sdt-button"
      bind:this={() => button, keep}
      type="button"
      onclick={() =>
        // Stryker disable next-line OptionalChaining: unreachable, the button is drawn only while there is a callback
        cancel?.()}
    >
      {words.cancel}
    </button>{/if}
  {#if view.shown && valid}<div
      class="sdt-progress"
      data-sdt-progress
      aria-hidden="true"
    ></div>{/if}
</div>
