<script lang="ts" generics="Row">
  import { on } from "svelte/events";
  import { filterOf } from "../filters.js";
  import { sortState } from "../sort.js";
  import {
    MAX_WIDTH,
    MIN_WIDTH,
    pinWidth,
    resizeKeys,
    type Resize,
  } from "../widths.js";
  import type {
    DataTableColumn,
    DataTableFilterState,
    DataTableMessages,
    DataTableProps,
    DataTableSortEntry,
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
          start: (id: string, x: number, y: number) => boolean;
          move: (x: number, y: number) => void;
          drop: (id: string, x: number, y: number) => void;
          cancel: () => void;
        }
      | undefined;
    // This cell's mark during a drag: the dragged column's, or the edge where it would land (COL-39)
    mark: "dragged" | "start" | "end" | null;
    // While the columns are resizable (COL-21): the column's drawn width and the table's side of a resize
    width: Resize | undefined;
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
    mark,
    width,
    searchDelay,
    searchOnEnter,
    maxLength,
    onfilter,
  }: Props = $props();
  // The sort mark holds the direction and the rank as attributes, which the stylesheet draws as DataTables' two
  // triangles, and the rank as its text (SORT-13, SORT-29, SORT-05)
  const sorting = $derived(sortState(order, column.id));
  // An empty categorical options list is no filter (FILT-32)
  const filter = $derived(filterOf(column));
  // The grip, while it is shown, and the pointer whose drag it holds, null with no drag
  let gripElement = $state<HTMLSpanElement | null>(null);
  let pointer: number | null = null;
  // A press of the main button, a touch or a pen starts a drag, unless another grip holds one. It captures the
  // pointer, so the release is seen wherever it happens (COL-14), before the table counts the drag, so a capture the
  // browser refuses starts nothing; it focuses the grip, so Escape reaches it (COL-16); the default is prevented, so
  // the drag selects no text
  function down(
    event: PointerEvent & { currentTarget: HTMLElement },
    table: NonNullable<Props["grip"]>,
  ): void {
    if (pointer !== null || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!table.start(column.id, event.clientX, event.clientY)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }
    pointer = event.pointerId;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
  }
  // The drag's moves, which mark the column a release would place it at (COL-39)
  function moved(event: PointerEvent, table: NonNullable<Props["grip"]>): void {
    if (event.pointerId === pointer) table.move(event.clientX, event.clientY);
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
  // Escape during a drag ends it with no drop and goes no further, so a `keydown` handler of the application on the
  // document or around the table does not see it (COL-16); with no drag Escape is left alone. The listener is the
  // grip's own: Svelte would hand an `onkeydown` the key only at the root it mounted in, after the elements between
  // have seen it
  function escape(
    event: KeyboardEvent,
    grip: HTMLElement,
    table: NonNullable<Props["grip"]>,
  ): void {
    if (event.key !== "Escape" || pointer === null) return;
    event.stopPropagation();
    event.preventDefault();
    const held = pointer;
    pointer = null;
    table.cancel();
    if (grip.hasPointerCapture(held)) grip.releasePointerCapture(held);
  }
  $effect(() => {
    const element = gripElement;
    const table = grip;
    if (element && table)
      return on(element, "keydown", (event) => escape(event, element, table));
  });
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
  // The header cell, and the separator while the columns are resizable: the cell is drawn at the column's width and
  // the separator takes the resize keys (COL-33, COL-22)
  let cellElement = $state<HTMLTableCellElement | null>(null);
  let separatorElement = $state<HTMLSpanElement | null>(null);
  $effect(() => pinWidth(cellElement, width?.now ?? null));
  $effect(() => {
    const element = separatorElement;
    const size = width;
    if (element && size) return resizeKeys(element, size);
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
    mark === "dragged" && "sdt-dragged",
    mark === "start" && "sdt-drop-start",
    mark === "end" && "sdt-drop-end",
  ]}
  scope="col"
  bind:this={cellElement}
  aria-label={column.label}
  aria-sort={order[0]?.id !== column.id
    ? undefined
    : sorting.direction === "asc"
      ? "ascending"
      : "descending"}
>
  <!-- Hidden from assistive technology and no Tab stop: the chooser's move buttons are the keyboard way (COL-13) -->
  {#if grip}<span
      class={["sdt-grip", mark === "dragged" && "sdt-grip-held"]}
      data-sdt-grip
      aria-hidden="true"
      tabindex="-1"
      onpointerdown={(event) => down(event, grip)}
      onpointermove={(event) => moved(event, grip)}
      onpointerup={(event) => up(event, grip)}
      onpointercancel={(event) => lost(event, grip)}
      onlostpointercapture={(event) => lost(event, grip)}
      bind:this={gripElement}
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
    </button><span
      class="sdt-order"
      aria-hidden="true"
      data-sdt-direction={sorting.direction ?? undefined}
      data-sdt-ranked={sorting.rank === null ? undefined : ""}
    >
      {#if sorting.rank !== null}<span class="sdt-rank">
          {words.sortRank(sorting.rank)}
        </span>{/if}
    </span>
  {:else}
    <!-- An element, so the stylesheet's gap reaches the part after it (THEME-58) -->
    <span>{column.label}</span>
  {/if}{#if filter}<ColumnFilter
      id={column.id}
      label={column.label}
      {filter}
      {applied}
      {words}
      {searchDelay}
      {searchOnEnter}
      {maxLength}
      {onfilter}
    />{/if}{#if width}<span
      class="sdt-separator"
      role="separator"
      aria-label={words.columnWidth(column.label)}
      aria-orientation="vertical"
      aria-valuenow={width.now}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      bind:this={separatorElement}
    ></span>{/if}
</th>
