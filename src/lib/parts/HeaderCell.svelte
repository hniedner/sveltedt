<script lang="ts" generics="Row">
  import { sortState } from "../sort.js";
  import type {
    DataTableColumn,
    DataTableFilterState,
    DataTableMessages,
    DataTableProps,
    DataTableSortEntry,
    SortDirection,
  } from "../types.js";
  import ColumnFilter from "./ColumnFilter.svelte";

  type Props = Pick<
    DataTableProps<Row>,
    "searchDelay" | "searchOnEnter" | "maxLength" | "onfilter"
  > & {
    column: DataTableColumn<Row>;
    order: readonly DataTableSortEntry[];
    // The id of the hidden description of this column's sort button
    describedBy: string;
    words: DataTableMessages;
    // The table's handlers: the Shift state they share is the table's, one for all its sort buttons
    onkeydown: (event: KeyboardEvent) => void;
    onblur: () => void;
    onpress: (event: MouseEvent) => void;
    // The filter the application applied to this column
    applied: DataTableFilterState | undefined;
    // The table's side of a drag of this cell's grip, while columns can move (COL-13)
    grip:
      | {
          start: (id: string) => boolean;
          drop: (id: string, x: number, y: number) => void;
          cancel: () => void;
        }
      | undefined;
  };

  const {
    column,
    order,
    describedBy,
    words,
    onkeydown,
    onblur,
    onpress,
    applied,
    grip,
    searchDelay,
    searchOnEnter,
    maxLength,
    onfilter,
  }: Props = $props();
  // The direction mark of a sorted column (SORT-13)
  const arrow = (direction: SortDirection): string =>
    direction === "asc" ? "▲" : "▼";
  const state = $derived(sortState(order, column.id));
  // The pointer whose drag this cell's grip holds, null with no drag
  let pointer: number | null = null;
  // A press of the main button, a touch or a pen starts a drag, unless another grip holds one. It focuses the grip, so
  // Escape reaches it (COL-16), and captures the pointer, so the release is seen wherever it happens (COL-14); the
  // default is prevented, so the drag selects no text
  function down(
    event: PointerEvent & { currentTarget: HTMLElement },
    table: NonNullable<Props["grip"]>,
  ): void {
    if (pointer !== null || event.button !== 0) return;
    if (!table.start(column.id)) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
  }
  // The drag's release, at its point (COL-14)
  function up(event: PointerEvent, table: NonNullable<Props["grip"]>): void {
    if (event.pointerId !== pointer) return;
    pointer = null;
    table.drop(column.id, event.clientX, event.clientY);
  }
  // A cancelled pointer, or the capture lost by other means, ends the drag with no drop (COL-17); after a release
  // there is no drag left to end
  function lost(event: PointerEvent, table: NonNullable<Props["grip"]>): void {
    if (event.pointerId !== pointer) return;
    pointer = null;
    table.cancel();
  }
  // Escape during a drag ends it with no drop and goes no further, so an application's own Escape handler does not
  // see it (COL-16); with no drag Escape is left alone
  function escape(
    event: KeyboardEvent & { currentTarget: HTMLElement },
    table: NonNullable<Props["grip"]>,
  ): void {
    if (event.key !== "Escape" || pointer === null) return;
    event.stopPropagation();
    event.preventDefault();
    const held = pointer;
    pointer = null;
    if (event.currentTarget.hasPointerCapture(held))
      event.currentTarget.releasePointerCapture(held);
    table.cancel();
  }
  // A grip that goes during its drag (its column hidden or removed, or `oncolumnstate` no longer given) ends the drag:
  // its capture is then lost at the document, where the grip does not hear it
  $effect(() => {
    const table = grip;
    return () => {
      if (pointer === null) return;
      pointer = null;
      table?.cancel();
    };
  });
</script>

<!-- aria-sort on the lead column's header only (A11Y-03) -->
<th
  class={[
    "sdt-th",
    column.class,
    column.headerClass,
    column.align === "center" && "sdt-center",
    column.align === "end" && "sdt-end",
  ]}
  scope="col"
  aria-label={column.label}
  aria-sort={order[0]?.id !== column.id
    ? undefined
    : state.direction === "asc"
      ? "ascending"
      : "descending"}
>
  <!-- Hidden from assistive technology and no Tab stop: the chooser's move buttons are the keyboard way (COL-13) -->
  {#if grip}<span
      class="sdt-grip"
      data-sdt-grip
      aria-hidden="true"
      tabindex="-1"
      onpointerdown={(event) => down(event, grip)}
      onpointerup={(event) => up(event, grip)}
      onpointercancel={(event) => lost(event, grip)}
      onlostpointercapture={(event) => lost(event, grip)}
      onkeydown={(event) => escape(event, grip)}
    ></span>{/if}{#if column.sortable}
    <!-- The table emits the next order and shows only the one it is given (SORT-12) -->
    <button
      class="sdt-sort"
      type="button"
      aria-describedby={describedBy}
      {onkeydown}
      {onblur}
      onclick={onpress}
    >
      {column.label}
    </button>{#if state.direction}<span aria-hidden="true">
        {arrow(state.direction)}
      </span>{/if}{#if state.rank !== null}<span aria-hidden="true">
        {words.sortRank(state.rank)}
      </span>{/if}
  {:else}
    {column.label}
  {/if}{#if column.filter}<ColumnFilter
      id={column.id}
      label={column.label}
      filter={column.filter}
      {applied}
      {words}
      {searchDelay}
      {searchOnEnter}
      {maxLength}
      {onfilter}
    />{/if}
</th>
