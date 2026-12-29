<script lang="ts" generics="Row">
  import { pointerDrag } from "../drag.js";
  import { appliedFilter, filterOf } from "../filters.js";
  import { handOver } from "../hand-over.svelte.js";
  import { sortState } from "../sort.js";
  import {
    MAX_WIDTH,
    MIN_WIDTH,
    pinPx,
    resizeKeys,
    scaleOf,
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
    "searchDelay" | "searchOnEnter" | "maxLength"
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
    // The table's side of a change of this column's filter: its id and next state
    onapply: (
      change: Readonly<{ id: string; state: DataTableFilterState }>,
    ) => void;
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
    // While the columns are resizable, the table's side of a pointer drag of the separator (COL-31)
    resizer:
      | {
          start: (id: string, x: number, rtl: boolean) => boolean;
          move: (x: number) => void;
          drop: (x: number) => void;
          cancel: () => void;
        }
      | undefined;
    // The width that drag draws the column at, null with no drag of this column's separator (COL-37)
    preview: number | null;
    filters: DataTableProps<Row>["filters"];
    // Hands the focus of a button that is about to go to the table
    keep: (button: HTMLElement | null | undefined) => void;
  };

  const {
    column,
    order,
    describedBy,
    words,
    onkeydown,
    onblur,
    onpress,
    grip,
    mark,
    width,
    resizer,
    preview,
    searchDelay,
    searchOnEnter,
    maxLength,
    onapply,
    filters,
    keep,
  }: Props = $props();
  // The sort mark holds the direction and the rank as attributes, which the stylesheet draws as DataTables' two
  // triangles, and the rank as its text (SORT-13, SORT-29, SORT-05)
  const sorting = $derived(sortState(order, column.id));
  let cellElement = $state<HTMLTableCellElement | null>(null);
  // An empty categorical options list is no filter (FILT-32) while nothing is selected and the dialog is closed (#1825)
  let open = $state(false);
  const filtered = handOver(
    () => (open ? column.filter : filterOf(column, filters)) ?? null,
    // As the filter goes: its button, or what holds focus in its dialog
    (next) => {
      if (next === null)
        keep(
          cellElement?.querySelector<HTMLElement>(
            ":is([popovertarget], [popover], [popover] *):focus",
          ),
        );
    },
  );
  // The grip, while it is shown, which a pointer drags to move its column (COL-14)
  let gripElement = $state<HTMLSpanElement | null>(null);
  $effect(() => {
    const element = gripElement;
    const table = grip;
    // Stryker disable next-line LogicalOperator: equivalent, the grip is rendered exactly while `grip` is given
    if (element && table)
      return pointerDrag(element, {
        ...table,
        start: (x, y) => table.start(column.id, x, y),
        drop: (x, y) => table.drop(column.id, x, y),
      });
  });
  // The header cell, and the separator while the columns are resizable: the cell is drawn at the column's width, or
  // the dragged one during a drag, and the separator takes the resize keys and a pointer drag (COL-33, COL-22, COL-31,
  // COL-37). The direction is read at the press, as at a key, so a `dir` on any element around the table counts
  let separatorElement = $state<HTMLSpanElement | null>(null);
  const drawn = $derived(preview ?? width?.now ?? null);
  // The separator's value text. The check made false is unreachable there: the separator shows only while `width` is
  // set, whose `now` is a number (drawnWidth)
  const valueText = $derived(
    // Stryker disable next-line ConditionalExpression: see above
    drawn === null ? undefined : words.columnWidthValue(drawn),
  );
  $effect(() => pinPx(cellElement, "width", drawn));
  $effect(() => {
    const element = separatorElement;
    const table = resizer;
    // Stryker disable next-line LogicalOperator: equivalent, the separator is rendered exactly while `resizer` is given
    if (element && table) {
      // An element around the table may be scaled by the application (`zoom`, a transform)
      let scale = 1;
      return pointerDrag(element, {
        ...table,
        start: (x) => {
          const rtl = getComputedStyle(element).direction === "rtl";
          scale = scaleOf(element.closest("table"));
          return table.start(column.id, x / scale, rtl);
        },
        move: (x) => table.move(x / scale),
        drop: (x) => table.drop(x / scale),
      });
    }
  });
  $effect(() => {
    const element = separatorElement;
    const size = width;
    // Stryker disable next-line LogicalOperator: equivalent, the separator is rendered exactly while `width` is given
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
    column.sticky === true && "sdt-sticky",
  ]}
  scope="col"
  data-sdt-column={column.id}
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
      bind:this={gripElement}
    ></span>{/if}{#if column.sortable}
    <!-- The table emits the next order and shows only the one it is given (SORT-12). The mark is inside the button, so
    the button holds both and sits at the edge the column's align names (THEME-30) -->
    <button
      class="sdt-sort"
      type="button"
      aria-describedby={describedBy}
      onkeydown={(event) => onkeydown(event)}
      onblur={() => onblur()}
      onclick={(event) => onpress(event)}
    >
      {column.label}<span
        class="sdt-order"
        aria-hidden="true"
        data-sdt-direction={sorting.direction ?? undefined}
        data-sdt-ranked={sorting.rank === null
          ? undefined
          : // Stryker disable next-line StringLiteral: equivalent, SORT-05 and the stylesheet read only that it is present
            ""}
      >
        {#if sorting.rank !== null}<span class="sdt-rank">
            {words.sortRank(sorting.rank)}
          </span>{/if}
      </span>
    </button>
  {:else}
    <!-- An element, so the stylesheet's gap reaches the part after it (THEME-58) -->
    <span>{column.label}</span>
  {/if}{#if filtered.current}<ColumnFilter
      id={column.id}
      label={column.label}
      filter={filtered.current}
      onopen={(next: boolean) => (open = next)}
      applied={appliedFilter(filters, column.id)}
      {words}
      {searchDelay}
      {searchOnEnter}
      {maxLength}
      {onapply}
    />{/if}{#if width}<span
      class="sdt-separator"
      role="separator"
      aria-label={words.columnWidth(column.label)}
      aria-orientation="vertical"
      aria-valuenow={drawn}
      aria-valuetext={valueText}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      bind:this={separatorElement}
    ></span>{/if}
</th>
