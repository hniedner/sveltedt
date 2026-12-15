<!--
@component
The data table. Its props are {@link DataTableProps}.
-->
<script lang="ts" generics="Row">
  import { BROWSER, DEV } from "esm-env";
  import { untrack } from "svelte";
  import { columnOfCell, headerCellOf } from "./cells.js";
  import { isEmpty, rowKey } from "./checks.js";
  import { columnOrder, movedColumnState, stickyFirst } from "./columns.js";
  import { placeLine, scrollStep, type Band } from "./drag.js";
  import { clearFocus, clipper, offsetsOf, placeSticky } from "./sticky.js";
  import { detailRows } from "./detail-rows.js";
  import { stickyWarning } from "./faults.js";
  import { handOver } from "./hand-over.svelte.js";
  import { appliedFilter, applies } from "./filters.js";
  import { nextExpanded, nextFilters, queryKey } from "./intents.js";
  import { infoLine } from "./pager.js";
  import { defaultMessages, mergeMessages } from "./messages.js";
  import ColumnChooser from "./parts/ColumnChooser.svelte";
  import HeaderCell from "./parts/HeaderCell.svelte";
  import Search from "./parts/Search.svelte";
  import Toolbar from "./parts/Toolbar.svelte";
  import { nextOrder, sortedRank, sortState } from "./sort.js";
  import type {
    DataTableColumn,
    DataTableFilterState,
    DataTableProps,
  } from "./types.js";
  import { tableFaultLine, validateTable } from "./validate.js";
  import { LiveCount, TableView } from "./view.svelte.js";
  import {
    CONTROL_WIDTH,
    draggedWidth,
    drawnWidth,
    pinWidth,
    resizedColumnState,
    type Resize,
  } from "./widths.js";

  const {
    rows,
    columns,
    getRowId,
    caption,
    regionLabel,
    status = "ready",
    busy = false,
    pageInfo,
    messages,
    sort,
    onsort,
    oncancel,
    onretry,
    filters,
    onfilters,
    onreset,
    criteria,
    onsearch,
    search,
    searchDelay,
    searchOnEnter,
    maxLength,
    heading,
    actions,
    panels,
    rowClass,
    cellClass,
    columnState,
    oncolumnstate,
    selection,
    onselectrow,
    onselectpage,
    detail,
    detailName,
    expanded,
    onexpand,
    striped,
    hover,
    cellBorders,
    orderColumn,
    stickyHeader,
    stickyTop,
    density,
  }: DataTableProps<Row> = $props();
  // The caption text and the hint (SORT-28) are one name: Svelte trims a bare space beside a tag, so it is a value
  const SPACE = " ";
  // Ties each sort button to its description, unique per table on the page
  const uid = $props.id();
  // The id of a sort button's description names the state it describes, so a new order gives the button a new
  // reference: NVDA in Chrome and Edge keeps a description whose element changed only its text (SORT-06, #477)
  const sortHintId = (column: DataTableColumn<Row>): string => {
    const { direction, rank } = sortState(order, column.id);
    // The text for no direction only has to differ from the directions' names, so an empty text would do as well. The
    // directive also disables the line's other string mutants, which SORT-06's and ID-01's rows kill
    // Stryker disable next-line StringLiteral: equivalent, see above
    return `${uid}-sort-${columns.indexOf(column)}-${direction ?? "none"}${rank ?? ""}`;
  };
  // Shift held at the Enter or Space keydown (null: no such key pending) decides the next click with no pointer,
  // whatever Shift that click carries or another key changes; the click or a blur clears it. A row box records Space
  // only (SEL-04): Enter presses no box, and a Shift+Enter left pending would make a later click with no key, as a
  // screen reader's, a range
  let keyShift: boolean | null = null;
  function holdShift(event: KeyboardEvent): void {
    if (event.key === "Enter" || event.key === " ") keyShift = event.shiftKey;
  }
  function holdBoxShift(event: KeyboardEvent): void {
    if (event.key === " ") keyShift = event.shiftKey;
  }
  function shiftOf(event: MouseEvent): boolean {
    const shift =
      event.detail === 0 && keyShift !== null ? keyShift : event.shiftKey;
    keyShift = null;
    return shift;
  }
  // A sort button's press focuses it, without scrolling, also where a click does not (A11Y-19, A11Y-17), before the
  // callback so an application that moves focus itself keeps its choice; then it emits the next order (SORT-12). A sort
  // button exists only for a sortable column, and the table has an onsort whenever a column is sortable (RND-05), so
  // neither fallback below can be reached
  function press(column: DataTableColumn<Row>, event: MouseEvent): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    // Stryker disable OptionalChaining,ArrayDeclaration: unreachable fallbacks, see above
    onsort?.(
      nextOrder(order, column.id, column.sortable ?? [], shiftOf(event)),
    );
  }
  // Stryker restore OptionalChaining,ArrayDeclaration
  // A press on a row's box asks for the opposite of what the box shows, the `isSelected` of its render, so a box the
  // browser toggled itself does not decide it (SEL-03), with `range` while Shift was held (SEL-04). Then the box is set
  // back to what `shown` says now: the browser toggled it before this listener, and Svelte writes `checked` only when
  // `shown` changes, so a press the application refuses or answers later would leave the toggle (SEL-05). The click is
  // not cancelled, as a cancelled one is restored after Svelte's update and would undo an answer given at once. The
  // callback's fallback cannot be reached: a box shows only with a valid selection, which has both callbacks (SEL-10).
  // A refused row's box emits nothing, and its press still takes the Shift held for it, which no later box may read
  // (SEL-16)
  function selectRow(
    row: Row,
    shown: () => boolean,
    selectable: boolean,
    event: MouseEvent,
  ): void {
    const rowId = getRowId({ row });
    const selected = !shown();
    const range = shiftOf(event);
    if (selectable)
      // Stryker disable next-line OptionalChaining: unreachable, see above
      onselectrow?.(
        range ? { rowId, selected, range: true } : { rowId, selected },
      );
    (event.currentTarget as HTMLInputElement).checked = shown();
  }
  // A press on a row's details button emits the whole next `expanded` list and changes nothing itself (CHILD-03,
  // CHILD-04). The fallback cannot be reached: a details button shows only with valid child rows, which have
  // `onexpand` (CHILD-09)
  function expand(rowId: string | number): void {
    // Stryker disable next-line OptionalChaining: unreachable, see above
    onexpand?.(nextExpanded(expanded ?? [], rowId));
  }
  // The name of a row's details button; the fallback cannot be reached, as `expand`'s: the button shows only with
  // valid child rows, which have `detailName`
  // Stryker disable next-line OptionalChaining: unreachable, see above
  const detailNameOf = (row: Row) => detailName?.({ row });
  // The text of a cell without a snippet; RND-05 refuses a column with neither, so its value is there
  // Stryker disable OptionalChaining: unreachable, see above
  const textOf = (column: DataTableColumn<Row>, row: Row) =>
    column.value?.({ row });
  // Stryker restore OptionalChaining
  // The given words over the English defaults (RND-06)
  const words = $derived(mergeMessages(defaultMessages, messages));
  // null is no order (SORT-15)
  const order = $derived(sort ?? []);
  // The ids of the hidden columns (COL-01); read only while the input is valid.
  // A given list that names every column hides none, since a stored preference outlives a release that removed the one
  // column a user kept: only its ids that name no column stay, passed on by the chooser as always (COL-25, COL-05)
  const givenHidden = $derived(columnState?.hidden ?? []);
  const hidden = $derived(
    columns.every((column) => givenHidden.includes(column.id))
      ? givenHidden.filter((id) => !columns.some((column) => column.id === id))
      : givenHidden,
  );
  // The order in words while a column of it is hidden, since no header then says how the rows are ordered (SORT-08);
  // empty otherwise. Every id of a valid order names a given column (SORT-15)
  const sortSummary = $derived.by(() => {
    if (!order.some((entry) => hidden.includes(entry.id))) return "";
    return words.sortSummary({
      entries: order.map((entry) => {
        // Stryker disable next-line OptionalChaining,LogicalOperator,StringLiteral: unreachable fallback, see above
        const label = columns.find(({ id }) => id === entry.id)?.label ?? "";
        const isHidden = hidden.includes(entry.id);
        return {
          id: entry.id,
          direction: entry.direction,
          label,
          displayLabel: isHidden ? words.hiddenColumn(label) : label,
          hidden: isHidden,
        };
      }),
    });
  });
  // The props validateTable checks, which faultPlace reads again in development (RND-17)
  const checked = $derived({
    rows,
    columns,
    getRowId,
    caption,
    regionLabel,
    status,
    sort,
    onsort,
    filters,
    onfilters,
    search,
    searchDelay,
    maxLength,
    rowClass,
    cellClass,
    columnState,
    selection,
    onselectrow,
    onselectpage,
    detail,
    detailName,
    expanded,
    onexpand,
    striped,
    hover,
    cellBorders,
    orderColumn,
    stickyHeader,
    stickyTop,
    density,
    pageInfo,
    emptyOption: words.emptyOption,
  });
  // RND-05's rows that cannot be drawn: what the boundary around the body rows caught, for the rows and columns given
  // when Svelte reports it (a microtask after the throw). Known only after a draw, so it comes after every fault of the
  // check; new rows or columns draw again, and the record is dropped then, so it holds no old page and a list given
  // again is drawn again
  let undrawn = $state.raw<{
    rows: unknown;
    columns: unknown;
    error: unknown;
  } | null>(null);
  const fault = $derived(
    validateTable(checked) ??
      (undrawn === null ? null : ("rowsUndrawn" as const)),
  );
  // Runs before the markup reads the fault, so new rows or columns are drawn in the same update: keep it above every
  // reader of `fault`. Svelte reports a throw a microtask after the draw, so for new rows that throw again the fault
  // is first none, then rowsUndrawn again, and RND-17 writes a second line
  $effect.pre(() => {
    if (
      undrawn !== null &&
      (undrawn.rows !== rows || undrawn.columns !== columns)
    )
      undrawn = null;
  });
  // The rows on the page, which only a ready table shows: `rows` may be left out or stale in the other states
  // (STATE-08), and the header box speaks for these rows only (SEL-02). None while there is a fault: selectPage reads
  // them again after `onselectpage`, which may have made the input invalid, and a throwing `isSelected` must not
  // escape the press (SEL-10)
  const pageRows = $derived(fault === null && status === "ready" ? rows : []);
  // Whether the application lets the row be selected: every row without `isSelectable`, else its answer, which each
  // reader reads by truthiness, undefined refusing (SEL-15). Read only on valid input (`pageRows` and the body are
  // empty under a fault), where a given `isSelectable` is a function
  const canSelect = (row: Row): boolean =>
    selection?.isSelectable ? selection.isSelectable({ row }) : true;
  // The header box speaks for the selectable rows only (SEL-02). Read only through the header box and selectPage.
  // Without `selection` it is reached only when `onselectpage` took the selection away, and then only sets the state
  // of a box the next update removes
  const selectableOnPage = $derived(pageRows.filter(canSelect));
  // Stryker disable ArrayDeclaration: equivalent, see above
  const selectedOnPage = $derived(
    selection
      ? selectableOnPage.filter((row) => selection.isSelected({ row }))
      : [],
  );
  // Stryker restore ArrayDeclaration
  const allSelected = $derived(
    selectableOnPage.length > 0 &&
      selectedOnPage.length === selectableOnPage.length,
  );
  const mixed = $derived(selectedOnPage.length > 0 && !allSelected);
  // The header box asks to clear the page only while every selectable row on it is selected, and with none asks
  // nothing (SEL-07). Then it is set back to what the selection says now, as a row's box is (SEL-05). The fallback is
  // unreachable, as selectRow's
  function selectPage(event: MouseEvent): void {
    // Stryker disable next-line OptionalChaining: unreachable, see above
    if (selectableOnPage.length > 0) onselectpage?.(!allSelected);
    const box = event.currentTarget as HTMLInputElement;
    box.checked = allSelected;
    box.indeterminate = mixed;
  }
  // The sticky columns' ids, in their given order (section 14): they come first and do not move (STK-07).
  // Read only while the input is valid: in the ordering below and by a grip, which shows only then
  const pinned = $derived(
    columns.filter((column) => column.sticky === true).map(({ id }) => id),
  );
  // The given columns in the display order (COL-09), and those shown (COL-01). Ordered only while the input is valid,
  // since an invalid `columns` or `order` cannot be ordered; with a fault the toolbar, where Reset table stays
  // (FILT-30), takes them as given
  // The move announcement reads the order under a fault too and relies on this guard alone: an invalid `columns` is
  // never ordered, and an empty order places no column, so a pending move is not announced. A placeholder entry in
  // place of the empty fallback names no column either
  const orderIds = $derived(
    fault === null
      ? stickyFirst(
          columnOrder(
            columns.map(({ id }) => id),
            columnState?.order,
          ),
          pinned,
        )
      : // Stryker disable next-line ArrayDeclaration: equivalent, see above
        [],
  );
  const orderedColumns = $derived(
    fault === null
      ? columns.toSorted(
          (a, b) => orderIds.indexOf(a.id) - orderIds.indexOf(b.id),
        )
      : columns,
  );
  const shownColumns = $derived(
    orderedColumns.filter((column) => !hidden.includes(column.id)),
  );
  // The number of the box and details columns given
  const controls = $derived((selection ? 1 : 0) + (detail ? 1 : 0));
  // The number of the shown sticky columns, which come first; the box and details columns stick before them whenever
  // one does (section 14). The leading cells of each header, body and footer row are the sticky ones. None with a
  // fault, where the columns may be no list and no table is drawn
  const shownPinned = $derived(
    fault === null
      ? shownColumns.filter((column) => column.sticky === true).length
      : 0,
  );
  const stickyCount = $derived(shownPinned > 0 ? controls + shownPinned : 0);
  // The number of cells in a row, the box and details columns' included (SEL-13, CHILD-17), which the cells that span
  // a row span (the stopped and empty rows, a detail row)
  const span = $derived(shownColumns.length + controls);
  // A footer: a snippet, or a text that is not empty (FTR-01, FTR-02); the footer row shows while a shown column has
  // one
  const hasFooter = (column: DataTableColumn<Row>): boolean =>
    typeof column.footer === "function" || !isEmpty(column.footer);
  const footed = $derived(shownColumns.some(hasFooter));
  // The empty body's message: no match while the table's own search or a column filter applies, as applies() reads a
  // filter; no data otherwise, the rows the application's own criteria emptied included (STATE-03, STATE-30). Read
  // only while the input is valid
  const emptyText = $derived(
    (search ?? "").trim() !== "" || Object.values(filters ?? {}).some(applies)
      ? words.noMatch
      : words.empty,
  );
  // The keys of the open rows' ids (CHILD-02); read only while the input is valid. A placeholder entry in place of
  // the empty fallback would open only a row whose id is that placeholder
  // Stryker disable next-line ArrayDeclaration: equivalent, see above
  const open = $derived(new Set((expanded ?? []).map(rowKey)));
  // A detail row's id: unique per table, free of white space whatever the row id, and the same on the server, as the
  // sort hints' ids are (CHILD-11, ID-01 to ID-03). It follows the row's place on the page
  const detailId = (index: number): string => `${uid}-detail-${index}`;
  // While `columnState.widths` and `oncolumnstate` are given and the input is valid, the columns are resizable
  // (COL-21): the state a resize builds on, the drawn width of each shown column, and the table as wide as their sum
  // (COL-33); null otherwise, which leaves the browser's layout. COL-25 refuses `widths` that are not an object
  const sizing = $derived(
    fault === null && oncolumnstate && columnState?.widths
      ? { state: columnState, widths: columnState.widths, emit: oncolumnstate }
      : null,
  );
  // The pointer drag of a separator (COL-31): its column, the width and the point at the press, the direction, and the
  // width it draws its column at (COL-37); null with no drag
  let resizing = $state<{
    id: string;
    from: number;
    x: number;
    rtl: boolean;
    width: number;
  } | null>(null);
  // The dragged width of column `id` during the drag, null otherwise
  const previewOf = (id: string): number | null =>
    resizing?.id === id ? resizing.width : null;
  // The table's width while the columns are resizable: the shown columns' widths and the box and details columns'
  // (SEL-12, CHILD-12)
  const tableWidth = $derived(
    sizing === null
      ? null
      : shownColumns.reduce(
          (sum, column) =>
            sum +
            (previewOf(column.id) ?? drawnWidth(sizing.widths, column.id)),
          controls * CONTROL_WIDTH,
        ),
  );
  $effect(() => pinWidth(table, tableWidth));
  $effect(() => pinWidth(boxHead, sizing ? CONTROL_WIDTH : null));
  $effect(() => pinWidth(detailsHead, sizing ? CONTROL_WIDTH : null));
  // What the header cells' separators report: a press, a move and a release at a point, and a drag ended with no
  // release (Escape, a cancelled pointer, the separator gone). One separator holds a drag at a time, so a second
  // pointer's press starts nothing (COL-31). The object stays the same while the columns are
  // resizable, so a header cell's listeners stay through a drag. The release emits through `widthOf`, on the state the
  // table holds then, and only when the width differs from the press's (COL-31)
  const resizer = {
    start(id: string, x: number, rtl: boolean): boolean {
      if (resizing !== null) return false;
      // Stryker disable next-line OptionalChaining: unreachable, a separator shows only while sizing is set
      const from = widthOf(id)?.now ?? 0;
      resizing = { id, from, x, rtl, width: from };
      return true;
    },
    // pointerDrag (drag.ts) calls `move` and `drop` only during the drag its `start` opened, which ends only there, so
    // the two guards below never return; they narrow the type. Each directive also disables its guard set to true,
    // which the separator drag rows of COL-31 and COL-37 kill
    move(x: number): void {
      // Stryker disable next-line ConditionalExpression: unreachable, see above
      if (resizing === null) return;
      resizing.width = draggedWidth(
        resizing.from,
        x - resizing.x,
        resizing.rtl,
      );
    },
    drop(x: number): void {
      const held = resizing;
      resizing = null;
      // Stryker disable next-line ConditionalExpression: unreachable, see `move`
      if (held === null) return;
      const width = draggedWidth(held.from, x - held.x, held.rtl);
      // Compared in whole px, as a release at the press's point gives it, so a stored 100.4 and a click emit nothing
      const unmoved = draggedWidth(held.from, 0, held.rtl);
      // Stryker disable next-line OptionalChaining: unreachable, sizing going removes the separator, which cancels
      if (width !== unmoved) widthOf(held.id)?.resize(width);
    },
    cancel(): void {
      resizing = null;
    },
  };
  // What a header cell's separator needs: the drawn width, and the emit of the whole next state, which the table
  // shows only once `columnState` changes (COL-35). A key that resizes does nothing during a pointer drag, so one
  // gesture emits once (COL-31); the drag's own release clears the drag before it resizes
  function widthOf(id: string): Resize | undefined {
    if (sizing === null) return undefined;
    const { state, widths, emit } = sizing;
    return {
      now: drawnWidth(widths, id),
      resize: (width) => {
        if (resizing === null) emit(resizedColumnState(state, id, width));
      },
    };
  }
  // A move the chooser or a grip emitted, with the position it gives the column, until the next `columnState`; and
  // the words of the last move that state showed, a new element per move, so each is added to the status region once
  // (COL-12, COL-18)
  let awaitedMove: { id: string; position: number } | null = null;
  let moved = $state({ text: "", key: 0 });
  function moveColumn(id: string, to: number): void {
    awaitedMove = { id, position: to + 1 };
    // Stryker disable next-line OptionalChaining: unreachable, the chooser and the grips show only while oncolumnstate
    // is given
    oncolumnstate?.(movedColumnState(columnState, orderIds, id, to));
  }
  // The column whose grip holds a drag, one at a time, so a second pointer cannot start another (COL-14), and the
  // column a release would place it at, for the marks (COL-39); with the drag's last point, from its press on, read
  // again when the region scrolls under a still pointer
  let drag = $state<{ id: string; over: string | null } | null>(null);
  // Read only during a drag, and a drag's start sets it first
  // Stryker disable next-line ObjectLiteral: equivalent, see above
  let last = { x: 0, y: 0 };
  // The column of the header cell, body cell or footer cell at a point of the viewport, null for anything else: outside
  // the table, the caption, the cell that spans the row when there are no rows, or a footer cell of the box or details
  // column, which names no column (FTR-09). The elements at the point include the cell's
  // ancestors, so a cell of another table that a cell's snippet holds is passed over for the cell that holds it. They
  // are read from the table's own root, which sees into a shadow root the table is in, where the document does not.
  // A grip shows only with the table, so the table is there. A sticky column is no place to land: no drop places a
  // column before or between the sticky ones, and none marks them (STK-07)
  function columnAt(x: number, y: number): string | null {
    const root = table?.getRootNode() as Document | ShadowRoot;
    const cell = root
      .elementsFromPoint(x, y)
      .find(
        (el) =>
          el.matches(".sdt-th, .sdt-row > .sdt-cell, tfoot > tr > td") &&
          el.closest("table") === table,
      );
    const id = cell instanceof HTMLTableCellElement ? columnOfCell(cell) : null;
    // A drop on a sticky column is held by STK-07's drag rows in the browser (sticky-columns.spec.ts), which Stryker
    // does not run; `id !== null` made true is equivalent, as `pinned` holds only ids
    // Stryker disable next-line ConditionalExpression,EqualityOperator: see above
    return id !== null && pinned.includes(id) ? null : id;
  }
  // What the header cells' grips report: a press, a move and a release at a point, and a drag ended with no drop
  // (Escape, a cancelled pointer, the grip gone). A release over another column moves the dragged one to its place
  // (COL-14); a move marks that column, as the release would place it (COL-39)
  const grip = {
    start(id: string, x: number, y: number): boolean {
      if (drag !== null) return false;
      drag = { id, over: null };
      last = { x, y };
      // A press outside the zones arms them at once, so a flick whose first move lands in one scrolls
      armed = !inZone();
      return true;
    },
    move(x: number, y: number): void {
      if (drag === null) return;
      last = { x, y };
      // Over the dragged column itself, its own mark shows and no landing mark (markOf)
      drag.over = columnAt(x, y);
      armScroll();
    },
    drop(id: string, x: number, y: number): void {
      stopScroll();
      drag = null;
      const target = columnAt(x, y);
      if (target !== null && target !== id)
        moveColumn(id, orderIds.indexOf(target));
    },
    cancel(): void {
      stopScroll();
      drag = null;
    },
  };
  // A scroll of the region, or of the document in flow, under the pointer: the landing is read again and the line
  // placed again (COL-39), as one held at the sticky columns' end does not scroll with the cells
  function follow(): void {
    grip.move(last.x, last.y);
    // `--` is equivalent: the count is only the line effect's dependency (`void scrolled`); any change reruns it
    // Stryker disable next-line UpdateOperator: see above
    scrolled++;
  }
  // The auto-scroll of a drag held at an inline edge (COL-47): one frame loop while the pointer is in a zone, which
  // arms once the pointer has been outside the zones since the press, so a grip grabbed near an edge does not run off.
  // The scroller is the region, or the document in flow (STK-09), whose scroll the region's onscroll does not see, so
  // the loop follows it itself. `entered` is the frame time the pointer came into the zone (the ramp), `carry` the
  // fraction of a pixel not yet scrolled
  // Equivalent as true: grip.start sets `armed` before anything reads it
  // Stryker disable next-line BooleanLiteral: see above
  let armed = false;
  let scrollFrame = 0;
  let entered: number | null = null;
  let previous = 0;
  let carry = 0;
  function stopScroll(): void {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    entered = null;
    carry = 0;
  }
  // The band of COL-47 in viewport pixels: the scroller's visible box from the inline end of the sticky header cells,
  // cut to the table's visible block extent. A grip shows only with the table and its region
  function band(): Band {
    const box = (table as HTMLTableElement).getBoundingClientRect();
    const scroller = region as HTMLDivElement;
    const view = flow
      ? {
          left: 0,
          right: document.documentElement.clientWidth,
          top: 0,
          bottom: innerHeight,
        }
      : (() => {
          // Cut to the viewport, so a region wider than it has its zones where the pointer can reach them
          const outer = scroller.getBoundingClientRect();
          const left = outer.left + scroller.clientLeft;
          return {
            left: Math.max(left, 0),
            right: Math.min(
              left + scroller.clientWidth,
              document.documentElement.clientWidth,
            ),
            top: Math.max(outer.top, 0),
            bottom: Math.min(outer.bottom, innerHeight),
          };
        })();
    let left = Math.max(view.left, box.left);
    let right = Math.min(view.right, box.right);
    const rtl = getComputedStyle(table as HTMLTableElement).direction === "rtl";
    for (const cell of (table as HTMLTableElement).querySelectorAll(
      "thead .sdt-sticky",
    )) {
      const edge = cell.getBoundingClientRect();
      if (rtl) right = Math.min(right, edge.left);
      else left = Math.max(left, edge.right);
    }
    return {
      left,
      right,
      top: Math.max(view.top, box.top),
      bottom: Math.min(view.bottom, box.bottom),
    };
  }
  // The pointer is in a zone or past its outer line: a step at full ramp would move
  const inZone = (at = band()) => scrollStep(last.x, last.y, at, 400, 50) !== 0;
  function position(): number {
    return flow ? scrollX : (region as HTMLDivElement).scrollLeft;
  }
  // A pointer move: outside the zones it arms them; in one, armed, it starts the loop unless it runs
  function armScroll(): void {
    const zoned = inZone();
    armed ||= !zoned;
    if (armed && zoned && scrollFrame === 0)
      scrollFrame = requestAnimationFrame(autoScroll);
  }
  // The next frame is asked for first, so a move the frame itself causes (follow) finds the loop running
  function autoScroll(now: number): void {
    if (drag === null) return stopScroll();
    const at = band();
    if (!inZone(at)) return stopScroll();
    scrollFrame = requestAnimationFrame(autoScroll);
    if (entered === null) entered = previous = now;
    carry += scrollStep(last.x, last.y, at, now - entered, now - previous);
    previous = now;
    const whole = Math.trunc(carry);
    carry -= whole;
    if (whole !== 0) scrollOn(whole);
  }
  // Scrolls by whole pixels; at the scroller's end the scroll stops, and the next pointer move starts it again. The
  // document scrolls only while the table reaches past the viewport on that side: a page wider for other content
  // does not move under a table that is all in view
  function scrollOn(by: number): void {
    const before = position();
    const step = { left: by, behavior: "instant" } as const;
    if (!flow) (region as HTMLDivElement).scrollBy(step);
    else if (beyond(by)) scrollBy(step);
    if (position() === before) stopScroll();
    else if (flow) follow();
  }
  function beyond(by: number): boolean {
    const box = (table as HTMLTableElement).getBoundingClientRect();
    // `>=` is equivalent: scrollOn is only called with `whole !== 0`, so `by` is never 0
    // Stryker disable next-line EqualityOperator: see above
    return by > 0
      ? box.right > document.documentElement.clientWidth
      : box.left < 0;
  }
  // Equivalent: the loop runs only during a drag, and a table that goes takes the dragged grip with it, whose
  // pointerDrag cleanup cancels the drag, which stops the loop; this cleanup stays as the loop's own guard
  // Stryker disable next-line ArrowFunction: see above
  $effect(() => () => cancelAnimationFrame(scrollFrame));
  // The mark of a header cell during a drag (COL-39): the dragged column's, and the landing edge of the column a release
  // would place it at, its end when the column moves later, its start when earlier
  function markOf(id: string): "dragged" | "start" | "end" | null {
    if (drag === null) return null;
    if (drag.id === id) return "dragged";
    if (drag.over !== id) return null;
    // Equal places are the dragged column's own, which returned above, so `>=` is equivalent. The directive also
    // disables `<=`, which swaps the marks and COL-39's rows kill
    // Stryker disable next-line EqualityOperator: equivalent, see above
    return orderIds.indexOf(id) > orderIds.indexOf(drag.id) ? "end" : "start";
  }
  // The first `columnState` after a move announces it if it shows it, and only then (COL-12); its `order` is read too,
  // so a state the application changes in place counts as well. "Shows it" is the column at the position the move gave
  // it, which is all the words say, whatever the application did with the other columns
  $effect(() => {
    void columnState;
    void columnState?.order;
    untrack(() => {
      const awaited = awaitedMove;
      awaitedMove = null;
      // With a fault the order is empty (orderIds), so the position check returns
      if (awaited === null) return;
      if (orderIds.indexOf(awaited.id) + 1 !== awaited.position) return;
      moved = {
        text: words.columnMoved({
          label: orderedColumns[awaited.position - 1].label,
          position: awaited.position,
          count: orderIds.length,
        }),
        // Any new key makes a new element
        // Stryker disable next-line ArithmeticOperator: equivalent, see above
        key: moved.key + 1,
      };
    });
  });
  // A fault ends the move words, so a fault that comes and goes does not add them again (COL-12)
  $effect(() => {
    if (fault !== null) moved.text = "";
  });
  // The cause of a fault goes to the developer (RND-17). The line is a derived text, so the effect runs again only when
  // it changes: once for each change of the code, or in development of the place too, and never on the server
  const faultText = $derived(
    fault === null ? null : tableFaultLine(fault, checked),
  );
  $effect(() => {
    if (faultText === null) return;
    console.error(faultText);
    // In development the error follows, as Svelte hands it to the boundary (after an app's transformError), so a stack
    // stays readable; never in production (RND-09)
    if (DEV && fault === "rowsUndrawn") console.error(undrawn?.error);
  });
  // More than AT_ONCE new rows (rows whose ids no drawn row has; PRD-P6's threshold) come in parts: FIRST, then PART
  // each after a frame showed the last, or after 100 ms where no frame comes, as in a hidden page (ROWS-02, ROWS-03;
  // decision record 015). The first part is the smaller, so a page swap's first frame is quick (PRD-P2), and the later
  // ones larger, as each part costs more with every row already drawn. A table rendered on the server holds every row,
  // and its first render in the browser keeps them: found by its root's id, equal after hydration (ID-03), as the
  // server's table is in the document before its script runs (ROWS-04). A server is known by esm-env's BROWSER or by no
  // document: a server bundle may resolve the `browser` condition (Cloudflare Workers), and a test's server render may
  // run beside a simulated document
  const AT_ONCE = 250;
  const FIRST = 100;
  const PART = 250;
  const keyOf = (row: Row): string => rowKey(getRowId({ row }));
  const rootId = `${uid}-table`;
  let whole =
    !BROWSER ||
    typeof document === "undefined" ||
    document.getElementById(rootId) !== null;
  // The list the effect below saw last, the keys drawn before its parts began (`had`), and how many of its new rows
  // are drawn (`admitted`). The first list is read only in a comparison by identity with the given lists and as drawn
  // before the first: so it only has to be none of them, and drawing none of its rows, it gives no key
  interface Progress {
    readonly list: readonly Row[];
    readonly had: ReadonlySet<string>;
    readonly admitted: number;
  }
  let progress = $state.raw<Progress>({
    // Stryker disable next-line ArrayDeclaration: equivalent, see above
    list: [],
    had: new Set(),
    admitted: 0,
  });
  // The rows of a list drawn under a progress: those drawn before its parts began and the first `admitted` new ones,
  // in the given order
  const drawnOf = (
    list: readonly Row[],
    had: ReadonlySet<string>,
    admitted: number,
  ): readonly Row[] => {
    let n = 0;
    return list.filter((row) => had.has(keyOf(row)) || n++ < admitted);
  };
  const keysDrawn = ({ list, had, admitted }: Progress): Set<string> =>
    new Set(drawnOf(list, had, admitted).map(keyOf));
  // Keyed by the given list: one the effect has not seen yet gets its first part here, as the effect then writes it,
  // so the first part is right whether the blocks update before the effect (Svelte's experimental.async) or after
  const drawnRows = $derived(
    progress.list === pageRows
      ? drawnOf(pageRows, progress.had, progress.admitted)
      : whole
        ? pageRows
        : drawnOf(pageRows, keysDrawn(progress), FIRST),
  );
  $effect.pre(() => {
    const list = pageRows;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout>;
    let fallback: ReturnType<typeof setTimeout>;
    let live = true;
    untrack(() => {
      const had = keysDrawn(progress);
      const fresh = list.filter((row) => !had.has(keyOf(row))).length;
      if (fresh <= AT_ONCE || whole) {
        whole = false;
        progress = { list, had, admitted: fresh };
        return;
      }
      let admitted = FIRST;
      progress = { list, had, admitted };
      // After the next frame, or a timer where no frame comes (a hidden document has none). The timer starts once the
      // part is written (a microtask after Svelte's update), so a slow part's own render never counts as a missing frame
      const next = (): void => {
        frame = requestAnimationFrame(() => (timer = setTimeout(step)));
        queueMicrotask(() => {
          if (live) fallback = setTimeout(step, 100);
        });
      };
      const step = (): void => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        clearTimeout(fallback);
        admitted += PART;
        progress = { list, had, admitted };
        if (admitted < fresh) next();
      };
      next();
    });
    // A new `rows` or an unmount cancels the next part (ROWS-05, ROWS-06)
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      clearTimeout(fallback);
    };
  });
  // Counted only while the rows shown are the answer (A11Y-05): the pager's line where the table is given its page
  // (A11Y-53), else the row count
  const count = $derived(
    fault !== null || status !== "ready" || busy
      ? ""
      : pageInfo == null
        ? words.rowCount(rows.length)
        : infoLine(words, pageInfo),
  );
  // The table's query by value, with the page's offset and limit where it is given its page (A11Y-53); read only with
  // valid input, which it needs
  const asked = $derived(
    queryKey({
      sort: sort ?? [],
      filters: filters ?? {},
      search: search ?? "",
      offset: pageInfo?.offset ?? 0,
      limit: pageInfo?.limit ?? 0,
    }),
  );
  // Spoken after the settle delay that follows a change of the query or the end of a load (A11Y-05): the query with
  // whether the table is ready, so a load's end is a change too
  const live = new LiveCount(
    () => (fault === null ? `${status === "ready" && !busy} ${asked}` : ""),
    () => count,
    () => pageInfo != null,
  );
  // Loading or busy, with valid input: what the slow-load feedback waits on (STATE-09)
  const pending = $derived(fault === null && (status === "loading" || busy));
  // With the sticky header and valid input the region scrolls nothing and the document scrolls the table (STK-09,
  // PRD section 5.1, design D)
  // `fault === null` made true is equivalent: with a fault there is no table, header or region for `flow` to act on
  // (a plant failed no vitest row and no sticky, sticky-focus or slow-load.spec.ts row); the `stickyHeader === true`
  // operand's mutants are killed by vitest rows (Stryker run on #801)
  // Stryker disable next-line ConditionalExpression: see above
  const flow = $derived(fault === null && stickyHeader === true);
  // The slow-load state of PRD-B2
  const view = new TableView(
    () => pending,
    () => region,
    // Held by STK-08 (sticky-focus.spec.ts) and STK-09 (sticky.spec.ts), which Stryker's runner does not run
    // Stryker disable next-line ArrowFunction: see above
    () => flow,
  );
  // The header sticks only while `stickyTop` plus its height is at most 30 % of the viewport's height (STK-04): an
  // observer of the header row reads its height, at once and on each change, and watches the viewport through a media
  // query list for that height and offset; the list's listener goes with the next list or the effect, so there is no
  // listener on `window` or `document` (FOOT-02). Without the two APIs (an adopter's jsdom test) the header does not
  // stick. A server render has neither, so a server-rendered header sticks from hydration on
  let headRow = $state<HTMLTableRowElement | null>(null);
  let thead = $state<HTMLTableSectionElement | null>(null);
  let fits = $state(false);
  // Held by STK-01, STK-04 and STK-16's rows (sticky.spec.ts), which Stryker's runner does not run
  // Stryker disable next-line LogicalOperator: see above
  const top = $derived(stickyTop ?? 0);
  $effect(() => {
    const row = headRow;
    const offset = top;
    // Made false, `!flow || !row` is held by STK-04 (sticky.spec.ts). Its `&&` is equivalent in output (`row` exists
    // whenever `flow` holds, `stuck` needs `flow`; a plant failed no sticky row in three engines) but not in work: a
    // table without `stickyHeader` would run the observer and media query for nothing. Vitest kills the line's others
    if (
      // Stryker disable next-line ConditionalExpression,LogicalOperator: see above
      !flow ||
      !row ||
      typeof ResizeObserver === "undefined" ||
      typeof matchMedia === "undefined"
    )
      return;
    let list: MediaQueryList | null = null;
    // Runs only once `watch` has set a list
    // Stryker's runner has no browser, so the mutants disabled in this effect survive there; the browser rows kill
    // them: the answer, its query and its first reading are held by STK-01 and STK-04's rows (sticky.spec.ts), and so
    // are the cleanup's disconnect, its `?.` and its `false` (the offset-change rows)
    // Stryker disable next-line BlockStatement: see above
    const update = (): void => {
      fits = (list as MediaQueryList).matches;
    };
    const watch = (): void => {
      list?.removeEventListener("change", update);
      const height = row.getBoundingClientRect().height;
      // Stryker disable next-line StringLiteral,ArithmeticOperator: see above
      list = matchMedia(`(min-height: ${String((offset + height) / 0.3)}px)`);
      list.addEventListener("change", update);
      // Stryker disable next-line CallExpression: see above
      update();
    };
    const observer = new ResizeObserver(watch);
    observer.observe(row);
    return () => {
      // Stryker disable next-line CallExpression: see above
      observer.disconnect();
      // Stryker disable next-line OptionalChaining: see above
      list?.removeEventListener("change", update);
      // The next list decides afresh, so a header turned off and on again shows no frame of the old answer
      // Stryker disable next-line BooleanLiteral: see above
      fits = false;
    };
  });
  // `false` is held by STK-01, STK-04, STK-16 (sticky.spec.ts), STK-08 (sticky-focus.spec.ts) and STK-17
  // (sticky-columns.spec.ts); `true` and `||` are killed by vitest
  // Stryker disable next-line ConditionalExpression: see above
  const stuck = $derived(flow && fits);
  // The offset goes through the CSSOM, as a strict policy refuses a style attribute; no custom property, which would be
  // a token of the stylesheet. Without `stuck` the header is not positioned, so the offset does nothing.
  //
  // Setting the offset is held by STK-01's rows (sticky.spec.ts); the mutant turning `!flow` into `flow` is killed by
  // vitest rows. Emptied, or with its guard made true, the effect is held by the rows that hold `stuck` above; the
  // guard's `&&` and the cleanup by STK-01's application-rule row (it turns `stickyHeader` on and off); the guard made
  // false is killed by vitest
  // Stryker disable next-line BlockStatement: see above
  $effect(() => {
    const head = thead;
    // Stryker disable next-line BooleanLiteral,ConditionalExpression,LogicalOperator: see above
    if (!flow || !head) return;
    // Stryker disable next-line StringLiteral,CallExpression: see above
    head.style.setProperty("top", `${String(top)}px`);
    // Stryker disable next-line ArrowFunction,StringLiteral: see above
    return () => head.style.removeProperty("top");
  });
  // The callback of "Cancel" while it is shown (STATE-17), nothing otherwise; the markup reads it through shownCancel
  const cancel = $derived(view.still ? oncancel : undefined);
  // The callback of "Try again" while it is shown (STATE-23), nothing otherwise
  const retry = $derived(
    status === "stopped" || status === "failed" ? onretry : undefined,
  );
  // For the focus hand-off and the region's Tab stop: bind:this sets them, and nulls them when their element goes.
  // State, because a variable that bind:this sets inside an {#if} must be declared with $state(...) (the compiler warns
  // otherwise)
  let region = $state<HTMLDivElement | null>(null);
  let table = $state<HTMLTableElement | null>(null);
  // The table holds keyboard focus (A11Y-28, A11Y-30): the region draws its ring, as the cells would cover one drawn
  // inside the table and the region would cut one drawn outside (THEME-71)
  // Stryker disable next-line BooleanLiteral: held in the browser by THEME-71's rows of the region focused while the
  // table never was (focus-ring-clip.spec.ts: the region scrolled sideways by 200 px; the 600 px view's 30 columns)
  let tableRing = $state(false);
  // Held in the browser by the rows that hold `sdt-table-ring` (the region's class in the markup below)
  // Stryker disable next-line BlockStatement: see above
  function ringOnFocus(event: FocusEvent): void {
    tableRing = (event.currentTarget as HTMLTableElement).matches(
      ":focus-visible",
    );
  }
  // The box and details columns' header cells, pinned at their width while the columns are resizable (SEL-12,
  // CHILD-12)
  let boxHead = $state<HTMLTableCellElement | null>(null);
  let detailsHead = $state<HTMLTableCellElement | null>(null);
  let cancelButton = $state<HTMLButtonElement | null>(null);
  // The column whose header cell holds the landing mark (markOf), while one does: the drop line shows exactly then
  // (COL-39). A column the application hides during the drag has no header cell, so no mark and no line
  const landing = $derived.by(() => {
    if (drag === null) return null;
    const { id, over } = drag;
    return (
      shownColumns.find((column) => column.id === over && over !== id)?.id ??
      null
    );
  });
  let line = $state<HTMLDivElement | null>(null);
  // A scroll of the region, counted: the line is placed again, as one held at the sticky columns' end does not scroll
  // with the cells
  let scrolled = $state(0);
  $effect(() => {
    void scrolled;
    // `line` is bound exactly while `landing` is set (the template's {#if landing !== null}; no COL-39 row, a drag's
    // end included, saw one without the other: run 48925427607 and the run on #868), so the mutants that drop either
    // check are equivalent. The directive also masks those of `table` and the && chain, which COL-39's rows kill
    // Stryker disable next-line ConditionalExpression,LogicalOperator: see above
    if (line && landing !== null && table)
      placeLine(line, table, markOf(landing) === "end");
  });
  let retryButton = $state<HTMLButtonElement | null>(null);
  // A focused button about to go hands focus to the table, which takes it without scrolling (A11Y-28, A11Y-30). The
  // tabindex is set only for this focus and goes with the table's `onblur`. With invalid
  // input there is no table. It must run before the button leaves the DOM.
  // `?.` never meets a null button: the hand-off runs while the going button is still drawn, and on its first run,
  // before any button is drawn, `table` is null and `table &&` stops first (a plant without `?.` failed no row)
  function keepFocus(button: HTMLElement | null): void {
    // Stryker disable next-line OptionalChaining: unreachable, see above
    if (table && button?.matches(":focus")) {
      table.tabIndex = -1;
      table.focus({ preventScroll: true });
    }
  }
  // A pressed badge goes, so focus moves to its column's filter button, not to the page body (FILT-24), or to the region
  // for a hidden column, which has no button (FILT-50). Before the callback, so an application that moves focus itself
  // keeps its choice. A badge shows only while no fault does (FILT-08), and FILT-32 refuses a filter on a column
  // without one, so the table and a shown column's button are there; a shown column's button that is not found would
  // also leave focus on the region, not on the page body
  function clearFilter(change: Readonly<{ id: string }>): void {
    const button =
      table &&
      headerCellOf(table, change.id)?.querySelector<HTMLElement>(
        "button[popovertarget]",
      );
    if (button) button.focus({ preventScroll: true });
    else view.focusRegion();
    emitFilters(nextFilters(filters ?? {}, change.id, null));
  }
  // Every filter change goes out whole, as the next record (FILT-70)
  // Stryker disable OptionalChaining: unreachable fallback, a filter exists only with an onfilters (FILT-32)
  const emitFilters = (next: Readonly<Record<string, DataTableFilterState>>) =>
    onfilters?.(next);
  // Stryker restore OptionalChaining
  // A column's next state: its entry set, or no key for the column while the state applies nothing (FILT-70)
  const applyFilter = (
    change: Readonly<{ id: string; state: DataTableFilterState }>,
  ): void =>
    emitFilters(
      nextFilters(
        filters ?? {},
        change.id,
        applies(change.state) ? change.state : null,
      ),
    );
  // A button that goes with the props hands focus to the table first (A11Y-28, A11Y-30), and so does a detail row that
  // closes while focus is inside it, to its row's button (CHILD-13). The markup reads the copies handOver keeps, which
  // follow `cancel`, `retry` and `open` only after the hand-off: in Svelte's default compile and under
  // experimental.async alike (#616; why: see hand-over.svelte.ts). A press reads the copy; the button is drawn only
  // while it holds a callback, so its `?.` never finds none
  const shownCancel = handOver(
    () => cancel,
    (next) => {
      if (!next) keepFocus(cancelButton);
    },
  );
  const shownRetry = handOver(
    () => retry,
    (next) => {
      if (!next) keepFocus(retryButton);
    },
  );
  // Stryker disable next-line OptionalChaining: unreachable, see above
  const pressCancel = (): void => shownCancel.current?.();
  // Stryker disable next-line OptionalChaining: unreachable, see above
  const pressRetry = (): void => shownRetry.current?.();
  // The drawn detail rows, which each detail row's bind:this keeps (CHILD-13)
  const drawnDetails = detailRows();
  // The open rows as drawn. A detail row that closes while focus is inside it and whose row stays hands focus to that
  // row's button, which is in the row directly before the detail row. With invalid input no row is drawn (and `open`
  // may not be readable), so none is open, one set for every such flush; with no `detail` the button goes too, so focus
  // is not moved
  const noneOpen: ReadonlySet<string> = new Set();
  const shownOpen = handOver(
    () => (fault === null ? open : noneOpen),
    (kept) => {
      if (!detail) return;
      const closing = drawnDetails.closing(kept);
      if (closing === null) return;
      const [key, element] = closing;
      if (pageRows.some((row) => rowKey(getRowId({ row })) === key))
        (
          (element.previousElementSibling as Element).querySelector(
            ":scope > td.sdt-control > button",
          ) as HTMLElement
        ).focus();
    },
  );
  // A row that moves is taken out of the document and put back, which drops focus inside it to the page body (A11Y-51).
  // The rows are drawn from a copy, so the element that holds focus in the body is found before the move, in Svelte's
  // default compile and under experimental.async alike (#616). Declared after `shownOpen`, so `shownOpen`'s hand-off
  // runs before this one, and where a closing detail row's row moves in the same change, the element found is the
  // button it handed focus to (CHILD-13). Found as the active element of the table's document or shadow root, which
  // stays while the window has lost system focus, where :focus matches nothing. Once the rows are drawn, focus goes
  // back to that element unless it has gone elsewhere in the meantime, as for a moved column's button (COL-11). Every
  // change of the rows finds it anew; focus() on an element that has gone does nothing
  let held: HTMLElement | null = null;
  const shownRows = handOver(
    () => drawnRows,
    () => {
      held = null;
      if (!table) return;
      const root = table.getRootNode() as Document | ShadowRoot;
      const active = root.activeElement as HTMLElement | null;
      // The body only, as A11Y-51 states. Without this check the table would differ only where the same change drops
      // focus from an element it moves outside the body (a header's button as columns reorder), which no statement
      // covers yet
      // Stryker disable next-line ConditionalExpression: see above
      if (table.tBodies[0].contains(active)) held = active;
    },
  );
  $effect(() => {
    void shownRows.current;
    untrack(() => {
      // Its mutant is killed only in the unit run compiled with experimental.async (focus-handoff.test.ts, an
      // application effect that moves focus), which Stryker does not run
      // Stryker disable next-line ConditionalExpression: see above
      if ([document.body, null].includes(document.activeElement as HTMLElement))
        held?.focus();
    });
  });
  // The sticky cells' inline-start offsets (STK-03, STK-05): the sum of the drawn widths of the sticky cells before
  // each, read from the header row's leading cells by an observer, at once and on each change of their size (a resize,
  // a wider content, a viewport change). The cells it watches follow the shown columns and the box and details
  // columns. Without a ResizeObserver (an adopter's jsdom test, a server render) no cell gets an offset
  // Another first value is equivalent, measured (#801): the CSSOM drops a non-length, the observer then replaces it
  // Stryker disable next-line ArrayDeclaration: see above
  let offsets = $state.raw<readonly number[]>([]);
  $effect(() => {
    const row = headRow;
    const count = stickyCount;
    if (!row || count === 0 || typeof ResizeObserver === "undefined") return;
    // Read after the check: with a fault the columns may be no list. The box and details columns are read too, as one
    // can replace the other in one change that keeps the count
    void shownColumns;
    void selection;
    void detail;
    // Watching every cell, or setting equal offsets again, places the same offsets, as the effect below reads only the
    // first `stickyCount` (equivalent). `every` in place of `some` is held by STK-05's rows in the browser
    // (sticky-columns.spec.ts); the condition made false sets no offset, which FOOT-02's row in listeners.test.ts
    // catches
    // Stryker disable next-line MethodExpression: see above
    const cells = [...row.cells].slice(0, count);
    // Equal offsets are not set again, so a resize that moves no sticky cell rewrites none
    const observer = new ResizeObserver(() => {
      const next = offsetsOf(cells);
      // Stryker disable next-line ConditionalExpression,MethodExpression: see above
      if (next.some((offset, index) => offset !== offsets[index]))
        offsets = next;
    });
    for (const cell of cells) observer.observe(cell);
    return () => observer.disconnect();
  });
  // The offsets go on every sticky cell (placeSticky), again when the drawn rows, the columns or the offsets change.
  // A table that has had no sticky column since its mount does nothing here; one whose last sticky column has gone
  // clears its cells' offsets once
  let hadSticky = false;
  $effect(() => {
    // Unsliced is equivalent, measured (#801): placeRow stops at a row's first cell that does not stick
    // Stryker disable next-line MethodExpression: see above
    const at = offsets.slice(0, stickyCount);
    const element = table;
    // The inner condition made false is equivalent, measured (#801): no sticky column, nothing to place or clear. The
    // line's other ConditionalExpression mutants: killed by FOOT-02 (listeners.test.ts), CONN-16 (connection.test.ts)
    // Stryker disable next-line ConditionalExpression: see above
    if (!element || (stickyCount === 0 && !hadSticky)) return;
    // Read after the check, as above
    void shownRows.current;
    void shownColumns;
    void selection;
    void detail;
    void footed;
    // Made always true, a table whose sticky columns went clears its offsets again on each change: equivalent. Made
    // false, it keeps them (FOOT-02's row in listeners.test.ts fails)
    // Stryker disable next-line ConditionalExpression,EqualityOperator: see above
    hadSticky = stickyCount > 0;
    placeSticky(element, at);
  });
  // A control that receives keyboard focus is scrolled clear of the bar, the stuck header and the sticky cells
  // (STK-08), while anything sticks: a frame later, as `focusin` comes before the browser's own focus scroll
  let focusFrame = 0;
  // The guard's cases with nothing sticky and with only the header sticky are held by STK-08's rows in the browser
  // (sticky-focus.spec.ts), and so is a frame whose check is made false (an empty frame, inferred, does the same).
  // `table` and `region` are bound in one branch and come and go together, so `||` for `&&` is equivalent
  function onfocusin(event: FocusEvent): void {
    // Stryker disable next-line ConditionalExpression,BooleanLiteral: see above
    if (!flow && stickyCount === 0) return;
    cancelAnimationFrame(focusFrame);
    const target = event.target as Element;
    // Stryker disable next-line BlockStatement: see above
    focusFrame = requestAnimationFrame(() => {
      // Stryker disable next-line ConditionalExpression,LogicalOperator: see above
      if (table && region)
        clearFocus(target, { table, region, flow, stuck, top });
    });
  }
  // Emptied is equivalent, measured (#801): a frame left at unmount finds `table` and `region` unbound
  // Stryker disable next-line ArrowFunction: see above
  $effect(() => () => cancelAnimationFrame(focusFrame));
  let skipTarget: HTMLDivElement | undefined = $state();
  // In development, a warning names the ancestor that keeps the sticky header from sticking (STK-10): checked when the
  // table mounts with `stickyHeader` and when it turns on, and at no other time (no observer, PRD-B19)
  $effect(() => {
    // Made false, a production build warns an empty text: STK-10's production row (consumer.spec.ts), not run by
    // Stryker; made true, it never warns: STK-10's rows in sticky.test.ts
    // Stryker disable next-line ConditionalExpression: see above
    if (!DEV) return;
    const element = table;
    if (!flow || !element) return;
    const name = clipper(element);
    if (name) console.warn(stickyWarning(name));
  });
</script>

<div class="sdt" id={rootId} {onfocusin}>
  <!-- The way past the table, its first stop (A11Y-36). The href works before hydration; a press focuses the target
       without a navigation, which would change the application's URL and history (A11Y-48) -->
  <a
    class="sdt-skip"
    href="#{rootId}-end"
    onclick={(event) => {
      event.preventDefault();
      // The target is bound at mount, before a press can run this handler; a press before hydration follows the href
      // Stryker disable next-line OptionalChaining: unreachable, see above
      skipTarget?.focus();
    }}
  >
    {words.skipTable}
  </a>
  {@render heading?.()}
  {@render actions?.()}
  {#if onsearch && fault === null}<Search
      global
      label={words.searchLabel}
      {words}
      {search}
      {searchDelay}
      {searchOnEnter}
      {maxLength}
      {onsearch}
    />{/if}
  <Toolbar
    {fault}
    columns={orderedColumns}
    {filters}
    {words}
    {criteria}
    onclear={clearFilter}
    onclearall={(button: HTMLButtonElement) => {
      // "Clear column filters" goes with the badges: while it has focus, it hands focus to the table first (A11Y-37),
      // as "Cancel" does (A11Y-28)
      keepFocus(button);
      emitFilters({});
    }}
    {onreset}
    {hidden}
  />
  <!-- The view control after the controls that narrow and reset the rows, before the panels (COL-29); it goes with
       the alert, which replaces the columns it lists (COL-24) -->
  {#if oncolumnstate && fault === null}<ColumnChooser
      columns={orderedColumns}
      {columnState}
      {hidden}
      {words}
      {oncolumnstate}
      onmove={moveColumn}
      {widthOf}
    />{/if}
  {#if panels !== undefined}{@render panels()}{/if}
  <!-- The status line: the status region, "Cancel" beside it and the progress indicator at its foot. It keeps its room
     from the first load or refetch until unmount (STATE-15, STATE-29; `started` is set in view.svelte.ts). The status
     region and the live count stay in the document in every state, the invalid-input alert's included, so a change of
     their text is announced. The indicator is not drawn beside the alert (RND-13): `shown` outlasts a fault for up to
     its 500 ms minimum -->
  <div class={[(pending || view.started) && "sdt-status"]}>
    <div role="status" aria-atomic="false">
      {fault === null && status === "loading" ? words.loading : ""}
      {#if view.still}<span>{words.stillLoading}</span>{/if}
      <!-- Heard, not shown: the chooser's list shows the move, and the words stay until the next one (COL-12) -->
      {#if moved.text}{#key moved.key}<span class="sdt-sr-only">
            {moved.text}
          </span>{/key}{/if}
      {#if fault === null && status === "stopped"}<div class="sdt-stopped">
          {words.stopped}
        </div>{/if}
    </div>
    {#if shownCancel.current}<button
        class="sdt-button"
        bind:this={cancelButton}
        type="button"
        onclick={pressCancel}
      >
        {words.cancel}
      </button>{/if}
    {#if view.shown && fault === null}<div
        class="sdt-progress"
        data-sdt-progress
        aria-hidden="true"
      ></div>{/if}
  </div>
  <div class="sdt-sr-only" aria-live="polite">{live.quiet ? "" : count}</div>
  {#if fault !== null}
    <div role="alert">{words.invalidInput}</div>
  {:else}
    {#if status === "failed"}
      <div role="alert">{words.failed}</div>
    {/if}
    {#if sortSummary}<div>{sortSummary}</div>{/if}
    <div
      bind:this={region}
      class={[
        "sdt-region",
        // Stryker disable next-line StringLiteral: held in the browser by STK-09's rows (sticky.spec.ts)
        flow && "sdt-flow",
        // Held in the browser by THEME-71's "the table" row (focus-ring-clip.spec.ts) and THEME-70's rows of the
        // region, the table and the skip link's target (focus-ring.spec.ts)
        // Stryker disable next-line StringLiteral: see above
        tableRing && "sdt-table-ring",
      ]}
      onscroll={follow}
      role="region"
      aria-label={regionLabel}
    >
      <table
        bind:this={table}
        class={[
          "sdt-table",
          sizing && "sdt-fixed",
          (striped ?? true) && "sdt-striped",
          (hover ?? true) && "sdt-hover",
          cellBorders && "sdt-cell-borders",
          // Stryker disable next-line StringLiteral: held in the browser by STK-04 and STK-16 (sticky.spec.ts)
          flow && "sdt-sticky-header",
          // Stryker disable next-line StringLiteral: held in the browser by STK-01 (sticky.spec.ts)
          stuck && "sdt-stuck",
          // Stryker disable next-line StringLiteral: held in the browser by STK-17 (sticky-columns.spec.ts)
          stickyCount > 0 && "sdt-sticky-columns",
          density === "compact" && "sdt-compact",
        ]}
        aria-busy={busy || status === "loading"}
        onfocus={ringOnFocus}
        onblur={(event) => {
          event.currentTarget.removeAttribute("tabindex");
          // Held in the browser by THEME-71's "the table" row (focus-ring-clip.spec.ts)
          // Stryker disable next-line BooleanLiteral: see above
          tableRing = false;
        }}
      >
        <caption class="sdt-caption">
          {caption}{#if shownColumns.some((column) => column.sortable)}{SPACE}<span>
              {words.sortableHint}
            </span>{/if}
        </caption>
        <thead bind:this={thead}>
          <tr class="sdt-head-row" bind:this={headRow}>
            {#if selection}<th
                class={[
                  // Stryker disable next-line StringLiteral: held by SEL-14 (select.spec.ts), THEME-59 (look.spec.ts)
                  "sdt-th sdt-control",
                  stickyCount > 0 && "sdt-sticky",
                ]}
                scope="col"
                bind:this={boxHead}
              >
                <!-- The box's label is its pointer target (A11Y-39): the browser passes a press on it to the box -->
                <label class="sdt-box">
                  <input
                    type="checkbox"
                    aria-label={words.selectPage}
                    aria-disabled={selectableOnPage.length === 0
                      ? "true"
                      : undefined}
                    checked={allSelected}
                    indeterminate={mixed}
                    onclick={selectPage}
                  />
                </label>
              </th>{/if}
            {#if detail}<th
                class={[
                  // Stryker disable next-line StringLiteral: held by THEME-59 (look.spec.ts)
                  "sdt-th sdt-control",
                  // Held by STK-03, STK-17 and STK-19 (sticky-columns.spec.ts); `all` names the ConditionalExpression,
                  // EqualityOperator, LogicalOperator and StringLiteral mutants measured on the line, too long to list
                  // Stryker disable next-line all: see above
                  stickyCount > 0 && "sdt-sticky",
                ]}
                scope="col"
                bind:this={detailsHead}
              >
                <span class="sdt-sr-only">{words.detailsColumn}</span>
              </th>{/if}
            {#each shownColumns as column (column.id)}
              <HeaderCell
                {column}
                {order}
                describedBy={sortHintId(column)}
                {words}
                onkeydown={holdShift}
                onblur={() => (keyShift = null)}
                onpress={(event: MouseEvent) => press(column, event)}
                grip={oncolumnstate &&
                // Held by STK-07 (sticky-columns.spec.ts)
                // Stryker disable next-line ConditionalExpression,BooleanLiteral: see above
                column.sticky !== true
                  ? grip
                  : undefined}
                mark={markOf(column.id)}
                width={widthOf(column.id)}
                resizer={sizing ? resizer : undefined}
                preview={previewOf(column.id)}
                applied={appliedFilter(filters, column.id)}
                {searchDelay}
                {searchOnEnter}
                {maxLength}
                onapply={applyFilter}
              />
            {/each}
          </tr>
        </thead>
        <tbody>
          <!-- STATE-20: stopped shows one spanning cell and no rows; loading and failed leave the body empty and
             show their message outside the table (STATE-01, STATE-02, STATE-06, STATE-07) -->
          {#if status === "stopped"}
            <tr>
              <td class="sdt-cell" colspan={span}>
                {words.stopped}
              </td>
            </tr>
          {:else if status === "ready"}
            <!-- Keyed by the id's key, so an id that comes as 7 and later as "7" keeps its elements (RND-15, CHILD-06).
                 A detail row is inside its row's item, so it moves with it. The rows drawn so far: all, unless a large
                 page is being added in parts (ROWS-02) -->
            <!-- RND-05: a value, cell or detail snippet that throws while the rows are drawn gives the alert, not a
                 broken page. No failed snippet: in a server render Svelte would write the error into the page -->
            <svelte:boundary
              onerror={(error) => (undrawn = { rows, columns, error })}
            >
              {#each shownRows.current as row, index (rowKey(getRowId( { row } )))}
                {@const rowId = getRowId({ row })}
                {@const isOpen = shownOpen.current.has(rowKey(rowId))}
                {@const shown = selection?.isSelected({ row }) ?? false}
                {@const selectable = canSelect(row)}
                <tr
                  class={[
                    "sdt-row",
                    // Stryker disable next-line StringLiteral: held by THEME-41 (order-column.spec.ts)
                    shown && "sdt-selected",
                    rowClass?.({ row }),
                  ]}
                >
                  {#if selection}<td
                      class={[
                        // Held by SEL-12, SEL-14, CHILD-19 and CHILD-20 (select.spec.ts)
                        // Stryker disable next-line StringLiteral: see above
                        "sdt-cell sdt-control",
                        stickyCount > 0 && "sdt-sticky",
                      ]}
                    >
                      <label class="sdt-box">
                        <input
                          type="checkbox"
                          aria-label={selection.name({ row })}
                          aria-disabled={selectable ? undefined : "true"}
                          checked={shown}
                          onkeydown={holdBoxShift}
                          onblur={() => (keyShift = null)}
                          onclick={(event) =>
                            selectRow(row, () => shown, selectable, event)}
                        />
                      </label>
                    </td>{/if}
                  {#if detail}<td
                      class={[
                        "sdt-cell sdt-control",
                        // Held by STK-03 and STK-17 (sticky-columns.spec.ts); `all` names the StringLiteral,
                        // ConditionalExpression, EqualityOperator and LogicalOperator mutants measured on the line, too
                        // long to list there
                        // Stryker disable next-line all: see above
                        stickyCount > 0 && "sdt-sticky",
                      ]}
                    >
                      <button
                        type="button"
                        class="sdt-button"
                        aria-label={detailNameOf(row)}
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? detailId(index) : undefined}
                        onclick={() => expand(rowId)}
                      >
                        <svg
                          aria-hidden="true"
                          focusable="false"
                          viewBox="0 0 16 16"
                          width="12"
                          height="12"
                        >
                          <path d="M5 2l6 6-6 6z" fill="currentColor" />
                        </svg>
                      </button>
                    </td>{/if}
                  {#each shownColumns as column (column.id)}
                    <!-- A row header is a th scope="row" with a body cell's hooks, never sdt-th (THEME-67). The th and
                       the td carry one class list, written twice for THEME-08's check. An if block, not the
                       svelte:element #671 had: that element's runtime costs every bundle 2.2 KB gzip (decision 021) -->
                    {@const rank =
                      orderColumn === true
                        ? sortedRank(order, column.id)
                        : null}
                    {#snippet content()}{#if typeof column.cell === "function"}{@render column.cell(
                          { row, column },
                        )}{:else}{textOf(column, row)}{/if}{/snippet}
                    {#if column.rowHeader === true}
                      <th
                        scope="row"
                        class={[
                          "sdt-cell",
                          column.class,
                          cellClass?.({ row, column }),
                          column.align === "center" && "sdt-center",
                          column.align === "end" && "sdt-end",
                          column.sticky === true && "sdt-sticky",
                          rank === 1 && "sdt-sorted-1",
                          rank === 2 && "sdt-sorted-2",
                          rank === 3 && "sdt-sorted-3",
                        ]}
                        data-sdt-column={column.id}
                      >
                        {@render content()}
                      </th>
                    {:else}
                      <td
                        class={[
                          "sdt-cell",
                          column.class,
                          cellClass?.({ row, column }),
                          column.align === "center" && "sdt-center",
                          column.align === "end" && "sdt-end",
                          column.sticky === true && "sdt-sticky",
                          rank === 1 && "sdt-sorted-1",
                          rank === 2 && "sdt-sorted-2",
                          rank === 3 && "sdt-sorted-3",
                        ]}
                        data-sdt-column={column.id}
                      >
                        {@render content()}
                      </td>
                    {/if}
                  {/each}
                </tr>
                <!-- No rowClass, no cellClass and no class of its own: the detail row is not a data row (THEME-53,
                   THEME-65) -->
                {#if detail && isOpen}<tr
                    id={detailId(index)}
                    bind:this={
                      () => drawnDetails.get(rowKey(rowId)),
                      (element: HTMLTableRowElement | null) =>
                        drawnDetails.keep(rowKey(rowId), element)
                    }
                  >
                    <td class="sdt-cell" colspan={span}>
                      {@render detail({ row })}
                    </td>
                  </tr>{/if}
              {:else}
                <tr>
                  <td class="sdt-cell sdt-empty" colspan={span}>
                    {emptyText}
                  </td>
                </tr>
              {/each}
            </svelte:boundary>
          {/if}
        </tbody>
        <!-- FTR-01: td, not th: a footer is the application's text about its column, read with the column's header; no
             sdt-row and no sdt-cell, which mark the body (PRD-K3). In every status (FTR-07) -->
        {#if footed}<tfoot>
            <tr>
              {#if selection}<td
                  class={[
                    // Held by STK-17 and STK-19 (sticky-columns.spec.ts); `all` names the ConditionalExpression,
                    // EqualityOperator, LogicalOperator and StringLiteral mutants on the line, too long to list
                    // Stryker disable next-line all: see above
                    stickyCount > 0 && "sdt-sticky",
                  ]}
                ></td>{/if}
              {#if detail}<td
                  class={[
                    // Held by STK-17 and STK-19 (sticky-columns.spec.ts), as the box column's footer cell above
                    // Stryker disable next-line all: see above
                    stickyCount > 0 && "sdt-sticky",
                  ]}
                ></td>{/if}
              {#each shownColumns as column (column.id)}
                <td
                  class={[
                    column.class,
                    column.align === "center" && "sdt-center",
                    column.align === "end" && "sdt-end",
                    column.sticky === true && "sdt-sticky",
                  ]}
                  data-sdt-column={column.id}
                >
                  {#if typeof column.footer === "function"}{@render column.footer(
                      { column },
                    )}{:else if hasFooter(column)}{column.footer}{/if}
                </td>
              {/each}
            </tr>
          </tfoot>{/if}
      </table>
      {#if landing !== null}<div
          class="sdt-drop-line"
          aria-hidden="true"
          bind:this={line}
        ></div>{/if}
    </div>
    {#if shownRetry.current}<button
        class="sdt-button"
        bind:this={retryButton}
        type="button"
        onclick={pressRetry}
      >
        {words.retry}
      </button>{/if}
    <!-- The sort buttons' descriptions, outside the table so they are no header text -->
    <div hidden>
      {#each columns as column (column.id)}
        {#if column.sortable}
          <span id={sortHintId(column)}>
            {words.sortDescription(sortState(order, column.id))}
          </span>
        {/if}
      {/each}
    </div>
  {/if}
  <!-- The skip link's target: focusable by script only, and empty -->
  <div
    id="{rootId}-end"
    class="sdt-skip-end"
    tabindex="-1"
    bind:this={skipTarget}
  ></div>
</div>
