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
<ul class="linked-view" aria-label="Second view">
  {#each records as { id, name } (id)}
    <li
      class={{ pointed: id === pointed }}
      onpointerenter={(event) => {
        if (event.pointerType !== "touch") onpoint(id);
      }}
      onpointerleave={() => onpoint(null)}
      onfocusin={() => onpoint(id)}
      onfocusout={() => onpoint(null)}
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
