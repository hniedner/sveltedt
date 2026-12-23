<script lang="ts">
  // The second view of the linked views' pages: a plain list, where your application has its graph, map or chart. It
  // draws the records it is given, marks the selected ones and the one pointed at in the table, and reports what the
  // user selects and points at here. It knows no table
  interface Props {
    records: readonly { id: string; name: string }[];
    selected: ReadonlySet<string>;
    isSelectable: (id: string) => boolean;
    pointed: string | null;
    onselect: (ids: string[], selected: boolean) => void;
    onpoint: (id: string | null) => void;
    onreveal?: (id: string) => void;
  }
  const {
    records,
    selected,
    isSelectable,
    pointed,
    onselect,
    onpoint,
    onreveal,
  }: Props = $props();

  // The record pointed at here. An entry that goes away under a resting pointer sends no event, so the view looks
  let at: string | null = null;
  function point(id: string | null): void {
    at = id;
    onpoint(id);
  }
  $effect(() => {
    const held = records.some((record) => record.id === at);
    if (at !== null && !held) point(null);
  });

  // For "Find in the second view": moves the focus to the entry, which scrolls it into view; false when there is none
  let list: HTMLUListElement;
  export function find(id: string): boolean {
    const index = records.findIndex((record) => record.id === id);
    const entry = list.children[index];
    if (!(entry instanceof HTMLElement)) return false;
    entry.focus();
    return true;
  }
</script>

<button
  type="button"
  onclick={() =>
    onselect(
      records.map((record) => record.id),
      true,
    )}
>
  Select all shown
</button>
<button type="button" onclick={() => onselect([...selected], false)}>
  Select none
</button>
<ul class="linked-view" aria-label="Second view" bind:this={list}>
  {#each records as { id, name } (id)}
    <li
      tabindex="-1"
      class={{ pointed: id === pointed }}
      onpointerenter={(event) => {
        if (event.pointerType !== "touch") point(id);
      }}
      onpointerleave={() => point(null)}
      onfocusin={() => point(id)}
      onfocusout={() => point(null)}
    >
      <label>
        <input
          type="checkbox"
          checked={selected.has(id)}
          disabled={!isSelectable(id)}
          onchange={(event) => onselect([id], event.currentTarget.checked)}
        />
        {name}
      </label>
      {#if onreveal}
        <button type="button" onclick={() => onreveal(id)}>
          Show {name} in the table
        </button>
      {/if}
    </li>
  {/each}
</ul>
