<script lang="ts" generics="Row">
  import type { TableFault } from "../faults.js";
  import { badges, resetShown } from "../filters.js";
  import { handOver } from "../hand-over.svelte.js";
  import type { DataTableMessages, DataTableProps } from "../types.js";

  type Props = {
    // The table's own props; `columns` are those in the order shown
    given: DataTableProps<Row>;
    columns: DataTableProps<Row>["columns"];
    fault: TableFault | null;
    words: DataTableMessages;
    // The ids of the hidden columns, whose badges come last (FILT-23)
    hidden: readonly string[];
    // The table's side of a badge press and of "Clear column filters", which gets the pressed button
    onclear: (change: Readonly<{ id: string }>) => void;
    onclearall: (button: HTMLButtonElement) => void;
    // Hands the focus of a button that is about to go to the table
    keep: (button: HTMLElement | null) => void;
    // The table's side of a press of "Reset table": the search field forgets a text that waits for its pause or is refused
    onpressreset: () => void;
  };

  const {
    given,
    fault,
    columns,
    words,
    onclear,
    onclearall,
    keep,
    onpressreset,
    hidden,
  }: Props = $props();
  // The applied filters as badges; none while the alert shows, as the table cannot vouch for filters it could not
  // validate (FILT-08)
  // Held one step behind, so a badge, or "Clear column filters", that goes without a press hands its focus on first
  // (#1828). A press has moved focus before
  let lastFocused: { id?: string; button: HTMLElement } | undefined;
  const badgeList = handOver(
    () => (fault === null ? badges(columns, given.filters, words, hidden) : []),
    (next) => {
      if (
        lastFocused &&
        (lastFocused.id === undefined
          ? next.length === 0
          : !next.some(({ id }) => id === lastFocused?.id))
      )
        keep(lastFocused.button);
    },
  );
  // "Reset table" can go with its own press, where the only filter is one that a selected value alone gives (#1825)
  let resetButton = $state<HTMLButtonElement | null>(null);
  const resets = handOver(
    () => resetShown(fault, columns, given),
    () => keep(resetButton),
  );
</script>

<!-- No element of its own: the controls render in place, in this order, as the table's direct children. A wrapper, a
     role="toolbar" included, would change the document and how it reads -->
{#each badgeList.current as badge (badge.id)}
  <button
    class="sdt-button"
    type="button"
    aria-label={words.clearFilter(badge.text)}
    onfocus={(event) => {
      lastFocused = { id: badge.id, button: event.currentTarget };
    }}
    onclick={() => onclear({ id: badge.id })}
  >
    {badge.text}
  </button>
{/each}
{@render given.criteria?.()}
{#if badgeList.current.length > 0}
  <button
    class="sdt-button"
    type="button"
    onfocus={(event) => {
      lastFocused = { button: event.currentTarget };
    }}
    onclick={(event) => onclearall(event.currentTarget)}
  >
    {words.clearFilters}
  </button>
{/if}
{#if resets.current}
  <button
    class="sdt-button"
    bind:this={resetButton}
    type="button"
    onclick={() => {
      onpressreset();
      // Stryker disable next-line OptionalChaining: unreachable fallback, the button shows only with an onreset (FILT-30)
      given.onreset?.();
    }}
  >
    {words.reset}
  </button>
{/if}
