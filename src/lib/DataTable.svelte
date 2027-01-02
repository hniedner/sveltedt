<!--
@component
The data table. Its props are {@link DataTableProps}.
-->
<script lang="ts" generics="Row">
  import { filterButtonOf } from "./cells.js";
  import { rowKey } from "./checks.js";
  import {
    displayed,
    hasFooter,
    hiddenOf,
    movedColumnState,
  } from "./columns.js";
  import { ColumnDrag } from "./column-drag.svelte.js";
  import { ColumnResize, sizingOf } from "./column-resize.svelte.js";
  import { ColumnWords } from "./column-words.svelte.js";
  import { StickyCells, StickyHeader } from "./sticky.svelte.js";
  import { detailRows, focusClosing } from "./detail-rows.js";
  import { DrawnRows } from "./drawn-rows.svelte.js";
  import { handOver, handOverRows } from "./hand-over.svelte.js";
  import { changedFilters, emptyOf } from "./filters.js";
  import { settingsOf } from "./search-settings.js";
  import { nextExpanded, nextFilters, tableQueryKey } from "./intents.js";
  import { infoLine } from "./pager.js";
  import { defaultMessages, mergeMessages } from "./messages.js";
  import Body from "./parts/Body.svelte";
  import ColumnChooser from "./parts/ColumnChooser.svelte";
  import DropLine from "./parts/DropLine.svelte";
  import Footer from "./parts/Footer.svelte";
  import HeadControls from "./parts/HeadControls.svelte";
  import HeaderCell from "./parts/HeaderCell.svelte";
  import Search from "./parts/Search.svelte";
  import SearchOptions from "./parts/SearchOptions.svelte";
  import StatusLine from "./parts/StatusLine.svelte";
  import Toolbar from "./parts/Toolbar.svelte";
  import { PressShift } from "./press-shift.js";
  import { pointedKey, PointedRow } from "./pointed-row.svelte.js";
  import { RowBoxes } from "./row-boxes.svelte.js";
  import { hiddenSortSummary, nextOrder, sortState } from "./sort.js";
  import { TableFocus } from "./table-focus.svelte.js";
  import type { DataTableColumn, DataTableProps } from "./types.js";
  import {
    cellClassInvalid,
    rowClassInvalid,
    rowFault,
    tableFaultLine,
    validateTable,
  } from "./validate.js";
  import { LiveCount, TableView } from "./view.svelte.js";
  import { pinPx } from "./widths.js";

  const props: DataTableProps<Row> = $props();
  // Only an absent status is ready: null is a fault (RND-05)
  const status = $derived(props.status === undefined ? "ready" : props.status);
  const busy = $derived(props.busy ?? false);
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
    return `${uid}-sort-${props.columns.indexOf(column)}-${direction ?? "none"}${rank ?? ""}`;
  };
  // The Shift the next press of a sort button or a row's box counts with (SORT-02, SEL-04)
  const shift = new PressShift();
  // Only false turns it off: a sort press then counts as one without Shift
  const multiSort = $derived(props.multiSort !== false);
  // A sort button's press focuses it, without scrolling, also where a click does not (A11Y-19, A11Y-17), before the
  // callback so an application that moves focus itself keeps its choice; then it emits the next order (SORT-12). A sort
  // button exists only for a sortable column, and the table has an onsort whenever a column is sortable (RND-05), so
  // neither fallback below can be reached
  function press(column: DataTableColumn<Row>, event: MouseEvent): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    // Stryker disable OptionalChaining,ArrayDeclaration: unreachable fallbacks, see above
    props.onsort?.(
      nextOrder(
        order,
        column.id,
        column.sortable ?? [],
        shift.take(event) && multiSort,
      ),
    );
  }
  // Stryker restore OptionalChaining,ArrayDeclaration
  // A press on a row's details button emits the whole next `expanded` list and changes nothing itself (CHILD-03,
  // CHILD-04). The fallback cannot be reached: a details button shows only with valid child rows, which have
  // `onexpand` (CHILD-09)
  function expand(rowId: string | number): void {
    // Stryker disable next-line OptionalChaining: unreachable, see above
    props.onexpand?.(nextExpanded(props.expanded ?? [], rowId));
  }
  // The given words over the English defaults (RND-06)
  const words = $derived(mergeMessages(defaultMessages, props.messages));
  // null is no order (SORT-15)
  const order = $derived(props.sort ?? []);
  // The ids of the hidden columns (COL-01, COL-25); read only while the input is valid
  const hidden = $derived(hiddenOf(props.columns, props.columnState));
  // The order in words while a column of it is hidden (SORT-08)
  const sortSummary = $derived(
    hiddenSortSummary(order, props.columns, hidden, words),
  );
  // The row-wise checks, each in a $derived of its own, so a change only another check reads (a press on a row's box,
  // state that one class hook reads) calls neither `getRowId` for every row nor the other class hook again. A $derived
  // is computed when first read, so each still runs only once the checks before it pass
  const rowsFault = $derived(rowFault(props.rows, props.getRowId));
  const rowClassFault = $derived(
    rowClassInvalid({ rows: props.rows, status, rowClass: props.rowClass }),
  );
  const cellClassFault = $derived(
    cellClassInvalid({
      rows: props.rows,
      columns: props.columns,
      status,
      cellClass: props.cellClass,
      hidden,
    }),
  );
  const fault = $derived(
    validateTable(props, {
      status,
      rows: () => rowsFault,
      hooks: () => rowClassFault || cellClassFault,
    }),
  );
  // The rows on the page, which only a ready table shows: `rows` may be left out or stale in the other states
  // (STATE-08), and the header box speaks for these rows only (SEL-02). None while there is a fault: the header box
  // reads them again after `onselectpage`, which may have made the input invalid, and a throwing `isSelected` must not
  // escape the press (SEL-10)
  const pageRows = $derived(
    fault === null && status === "ready" ? props.rows : [],
  );
  // The selection boxes (SEL-02 to SEL-07)
  const boxes = new RowBoxes<Row>(
    () => props,
    () => pageRows,
    shift,
  );
  // The sticky columns' ids, in their given order: they come first and do not move (STK-07).
  // Read only while the input is valid: in the ordering below and by a grip, which shows only then
  const pinned = $derived(
    props.columns
      .filter((column) => column.sticky === true)
      .map(({ id }) => id),
  );
  // The given columns in the display order (COL-09), and those shown (COL-01). Ordered only while the input is valid,
  // since an invalid `columns` or `order` cannot be ordered; with a fault the toolbar, where Reset table stays
  // (FILT-30), takes them as given
  const orderedColumns = $derived(
    fault === null
      ? displayed(props.columns, pinned, props.columnState?.order)
      : props.columns,
  );
  // Read by a move only, so never while the input has a fault
  const orderIds = $derived(orderedColumns.map(({ id }) => id));
  const shownColumns = $derived(
    orderedColumns.filter((column) => !hidden.includes(column.id)),
  );
  // The number of the box and details columns given
  const controls = $derived((props.selection ? 1 : 0) + (props.detail ? 1 : 0));
  // The number of the shown sticky columns, which come first; the box and details columns stick before them whenever
  // one does. The leading cells of each header, body and footer row are the sticky ones. None with a
  // fault, where the columns may be no list and no table is drawn
  const shownPinned = $derived(
    fault === null
      ? shownColumns.filter((column) => column.sticky === true).length
      : 0,
  );
  const stickyCount = $derived(shownPinned > 0 ? controls + shownPinned : 0);
  const sticks = $derived(stickyCount > 0);
  // The number of cells in a row, the box and details columns' included (SEL-13, CHILD-17), which the cells that span
  // a row span (the stopped and empty rows, a detail row)
  const span = $derived(shownColumns.length + controls);
  // The footer row shows while a shown column has a footer (FTR-02)
  const footed = $derived(shownColumns.some(hasFooter));
  // The empty body's message (STATE-03). Read only while the input is valid
  const emptyText = $derived([busy, emptyOf(props, words)] as const);
  // The keys of the open rows' ids (CHILD-02); read only while the input is valid. A placeholder entry in place of
  // the empty fallback would open only a row whose id is that placeholder
  // Stryker disable next-line ArrayDeclaration: equivalent, see above
  const open = $derived(new Set((props.expanded ?? []).map(rowKey)));
  // The columns' widths and a separator's drag (COL-21, COL-31, COL-33, COL-37)
  const widths = new ColumnResize({
    sizing: () =>
      fault === null ? sizingOf(props.columnState, props.oncolumnstate) : null,
    shown: () => shownColumns,
    controls: () => controls,
  });
  $effect(() => pinPx(table, "width", widths.table));
  // The words of the last move or resize `columnState` showed (COL-12, COL-18, #1759)
  const changes = new ColumnWords({
    columnState: () => props.columnState,
    columns: () => orderedColumns,
    faulty: () => fault !== null,
    words: () => words,
    sizeOf: widths.of,
  });
  function moveColumn(id: string, to: number): void {
    changes.awaitMove(id, to);
    // Stryker disable next-line OptionalChaining: unreachable, the chooser and the grips show only while oncolumnstate
    // is given
    props.oncolumnstate?.(
      movedColumnState(props.columnState, orderIds, id, to),
    );
  }
  // The header grips' drag of a column, its marks and its auto-scroll at the inline edges (COL-14, COL-39, COL-47)
  const drag = new ColumnDrag({
    table: () => table,
    region: () => region,
    flow: () => flow,
    pinned: () => pinned,
    orderIds: () => orderIds,
    move: moveColumn,
  });
  // The cause of a fault goes to the developer (RND-17). The line is a derived text, so the effect runs again only when
  // it changes: once for each change of the code, or in development of the place too, and never on the server
  const faultText = $derived(
    fault === null ? null : tableFaultLine(fault, props),
  );
  $effect(() => {
    if (faultText !== null) console.error(faultText);
  });
  // The page's rows the table draws, all at once or in parts (ROWS-02 to ROWS-06, ROWS-10)
  const rootId = `${uid}-table`;
  const drawn = new DrawnRows(
    () => pageRows,
    (row: Row): string => rowKey(props.getRowId({ row })),
    rootId,
  );
  // The row the user points at (#1802)
  const pointed = new PointedRow(
    () => drawn.keys,
    (rowId) => props.onpointrow?.(rowId),
  );
  // The rows shown are the answer to the query
  const settled = $derived(fault === null && status === "ready" && !busy);
  // Counted only while they are (A11Y-05): the pager's line where the table is given its page
  // (A11Y-53), else the row count
  const count = $derived(
    !settled
      ? ""
      : props.pageInfo == null
        ? words.rowCount(props.rows.length)
        : infoLine(words, props.pageInfo, !props.rows.length),
  );
  // The search settings each select shows: every option's id with its entry, or its first choice (#1737); read only
  // with valid input
  const shownSettings = $derived(
    settingsOf(props.searchOptions ?? [], props.searchSettings),
  );
  // The table's query by value, with the page's offset and limit where it is given its page (A11Y-53) and the search
  // settings shown, so a change of a setting is a change of the query too (#1737); read only with valid input
  const asked = $derived(
    tableQueryKey(props, props.pageInfo) + JSON.stringify(shownSettings),
  );
  // Spoken after the settle delay that follows a change of the query or the end of a load (A11Y-05): the query with
  // whether the table is ready, so a load's end is a change too
  const live = new LiveCount(
    () => (fault === null ? `${settled} ${asked}` : ""),
    () => count,
    () => props.pageInfo != null,
  );
  // Loading or busy, with valid input: what the slow-load feedback waits on (STATE-09)
  const pending = $derived(fault === null && (status === "loading" || busy));
  // With the sticky header the region scrolls nothing and the document scrolls the table (STK-09, PRD section 5.1,
  // design D). With a fault there is no table, header or region for it to act on
  const flow = $derived(props.stickyHeader === true);
  // The region scrolls in both axes and the header sticks to its top (#1826). The elements around the region follow the
  // prop alone: with a fault they stay, and so do the application's controls in them
  const boxed = $derived(props.stickyHeader === "region");
  // The slow-load state of PRD-B2
  const view = new TableView(
    () => pending,
    () => region,
    // Held by STK-08 (sticky-focus.spec.ts, focus-walk-*.spec.ts) and STK-09 (sticky.spec.ts), which Stryker's
    // runner does not run
    // Stryker disable next-line ArrowFunction: see above
    () => flow,
  );
  // The sticky header: whether it fits, `stuck`, and its offset (STK-01, STK-04)
  const header = new StickyHeader({
    flow: () => flow,
    boxed: () => boxed,
    stickyTop: () => props.stickyTop,
    // Stryker disable next-line ArrowFunction: see `stickyCells` below
    table: () => table,
    // Stryker disable next-line ArrowFunction: see `stickyCells` below
    region: () => region,
  });
  // For the focus hand-off and the region's Tab stop: bind:this sets them, and nulls them when their element goes.
  // State, because a variable that bind:this sets inside an {#if} must be declared with $state(...) (the compiler warns
  // otherwise)
  let region = $state<HTMLDivElement | null>(null);
  let table = $state<HTMLTableElement | null>(null);
  // The focus the table takes and its ring (A11Y-28, A11Y-30, THEME-71)
  const focus = new TableFocus(() => table);
  let cancelButton = $state<HTMLButtonElement | null>(null);
  let retryButton = $state<HTMLButtonElement | null>(null);
  // A pressed badge goes, so focus moves to its column's filter button, not to the page body (FILT-24), or to the region
  // for a hidden column, which has no button (FILT-50). Before the callback, so an application that moves focus itself
  // keeps its choice. A badge shows only while no fault does (FILT-08), and FILT-32 refuses a filter on a column
  // without one, so the table and a shown column's button are there; a shown column's button that is not found would
  // also leave focus on the region, not on the page body
  function clearFilter(change: Readonly<{ id: string }>): void {
    const button = table && filterButtonOf(table, change.id);
    if (button) {
      button.focus({ preventScroll: true });
      stickyCells.show(button);
    } else view.focusRegion();
    emitFilters(nextFilters(props.filters ?? {}, change.id, null));
  }
  // Every filter change goes out whole, as the next record (FILT-70)
  // Stryker disable OptionalChaining: unreachable fallback, a filter exists only with an onfilters (FILT-32)
  const emitFilters = (next: ReturnType<typeof nextFilters>) =>
    props.onfilters?.(next);
  // Stryker restore OptionalChaining
  const applyFilter = (change: Parameters<typeof changedFilters>[1]): void =>
    emitFilters(changedFilters(props.filters, change));
  // A button that goes with the props hands focus to the table first (A11Y-28, A11Y-30), and so does a detail row that
  // closes while focus is inside it, to its row's button (CHILD-13). The markup reads the copies handOver keeps, which
  // follow the callbacks and `open` only after the hand-off: in Svelte's default compile and under
  // experimental.async alike (#616; why: see hand-over.svelte.ts). A press reads the copy; the button is drawn only
  // while it holds a callback, so its `?.` never finds none
  const handButton = (
    given: () => (() => void) | null | undefined,
    button: () => HTMLButtonElement | null,
  ) =>
    handOver(given, (next) => {
      if (!next) focus.keep(button());
    });
  // The callback of "Cancel" while it is shown (STATE-17), nothing otherwise
  const shownCancel = handButton(
    () => (view.still ? props.oncancel : undefined),
    () => cancelButton,
  );
  // The callback of "Try again" while it is shown (STATE-23), nothing otherwise
  const shownRetry = handButton(
    () =>
      status === "stopped" || status === "failed" ? props.onretry : undefined,
    () => retryButton,
  );
  // Stryker disable next-line OptionalChaining: unreachable, see above
  const pressRetry = (): void => shownRetry.current?.();
  // The drawn detail rows, which each detail row's bind:this keeps (CHILD-13)
  const drawnDetails = detailRows();
  // The open rows as drawn; a closing detail row hands its focus on first. With invalid input no row is drawn (and `open`
  // may not be readable), so none is open, one set for every such flush; with no `detail` the button goes too, so focus
  // is not moved
  const noneOpen: ReadonlySet<string> = new Set();
  const shownOpen = handOver(
    () => (fault === null ? open : noneOpen),
    (kept) => {
      if (props.detail)
        focusClosing(drawnDetails, kept, (key) =>
          pageRows.some((row) => rowKey(props.getRowId({ row })) === key),
        );
    },
  );
  // Declared after `shownOpen`, so `shownOpen`'s hand-off runs before this one, and where a closing detail row's row
  // moves in the same change, the element found is the button it handed focus to (CHILD-13)
  const shownRows = handOverRows(
    () => ({
      status,
      rows: drawn.current,
      getRowId: props.getRowId,
      // Invalid columns may be no list, and are not drawn: the alert stands in their place, and the flush that ends the
      // fault puts the valid ones here before a paint. So what the empty list holds is equivalent; planted, it passes
      // the unit suite in both compiles
      // Stryker disable next-line ArrayDeclaration: equivalent, see above
      columns: fault === null ? shownColumns : [],
      detail: props.detail,
      selection: props.selection,
    }),
    () => table,
    focus.take,
  );
  // The sticky columns' offsets and the focus scroll (STK-03, STK-05, STK-08). Stryker's runner has no ResizeObserver
  // and no layout, so the host's mutants disabled below are held in the browser, each shown by planting it. A getter
  // made `() => undefined` fails STK-03's rows (sticky-columns.spec.ts) for table, and THEME-71's
  // (focus-ring-clip.spec.ts) or STK-08's (sticky-focus.spec.ts) for table, region and flow. `drawn`
  // emptied fails STK-05's "columns given with Code before Name" and "the rows replaced by rows of
  // other ids" (sticky-columns.spec.ts). Vitest kills stickyCount's getter made `() => undefined`, so it has none
  const stickyCells = new StickyCells({
    header,
    stickyCount: () => stickyCount,
    shownQuery: () => (settled ? asked : null),
    // `shownRows.drawn`, as the header's cells are drawn after its row under `experimental.async`
    // Stryker disable next-line BlockStatement: see above
    drawn: () => {
      // Stryker disable next-line ArrayDeclaration: see above
      void [shownRows.drawn, props.selection, props.detail, footed];
      // Either, changed in place in a page's own $state columns, draws a column's cells anew
      for (const column of shownColumns)
        void ["cell" in column, column.rowHeader];
    },
  });
  // A key on a separator moves its column's edge, and the separator with it. Not during a pointer's drag, which shows a
  // width that `columnState` does not hold yet: the region would move under the pointer
  $effect(() => {
    // Each width is read, as the application may change one in place
    if (Object.values(props.columnState?.widths ?? {}).length)
      stickyCells.show(table?.querySelector(".sdt-separator:focus-visible"));
  });
  let searchField: { discard: () => void } | undefined = $state();
  let skipTarget: HTMLDivElement | undefined = $state();
</script>

{#snippet above()}
  <!-- The way past the table, its first stop (A11Y-36). The href works before hydration; a press focuses the target
       without a navigation, which would change the application's URL and history (A11Y-48) -->
  <a
    class="sdt-skip"
    href="#{rootId}-end"
    onclick={(event) => {
      event.preventDefault();
      // Stryker disable next-line OptionalChaining: unreachable, bound at mount; before hydration a press follows the href
      skipTarget?.focus();
    }}
  >
    {words.skipTable}
  </a>
  {@render props.heading?.()}
  {@render props.actions?.()}
  {#if props.onsearch && fault === null}<Search
      bind:this={searchField}
      global
      label={words.searchLabel}
      {words}
      search={props.search}
      searchDelay={props.searchDelay}
      searchOnEnter={props.searchOnEnter}
      maxLength={props.maxLength}
      onsearch={props.onsearch}
    >
      <SearchOptions
        options={props.searchOptions ?? []}
        settings={shownSettings}
        onsettings={props.onsearchsettings}
      />
    </Search>{/if}
  <Toolbar
    {fault}
    given={props}
    columns={orderedColumns}
    {words}
    onclear={clearFilter}
    onclearall={(button: HTMLButtonElement) => {
      // "Clear column filters" goes with the badges: while it has focus, it hands focus to the table first (A11Y-37),
      // as "Cancel" does (A11Y-28)
      focus.keep(button);
      emitFilters({});
    }}
    keep={focus.keep}
    onpressreset={() => searchField?.discard()}
    {hidden}
  />
  <!-- The view control after the controls that narrow and reset the rows, before the panels (COL-29); it goes with
       the alert, which replaces the columns it lists (COL-24) -->
  {#if props.oncolumnstate && fault === null}<ColumnChooser
      columns={orderedColumns}
      columnState={props.columnState}
      {hidden}
      {words}
      oncolumnstate={props.oncolumnstate}
      onmove={moveColumn}
      widthOf={changes.sizeOf}
    />{/if}
  {@render props.panels?.()}
{/snippet}

{#snippet scroller()}
  <div
    bind:this={region}
    class={[
      "sdt-region",
      // Stryker disable next-line StringLiteral: held in the browser by STK-09's rows (sticky.spec.ts)
      flow && "sdt-flow",
      // Held in the browser by THEME-71's "the table" row (focus-ring-clip.spec.ts) and THEME-70's rows of the
      // region, the table and the skip link's target (focus-ring.spec.ts)
      // Stryker disable next-line StringLiteral: see above
      focus.ring && "sdt-table-ring",
    ]}
    onscroll={() => drag.follow()}
    role="region"
    aria-label={props.regionLabel}
  >
    <table
      bind:this={table}
      class={[
        "sdt-table",
        widths.sizing && "sdt-fixed",
        (props.striped ?? true) && "sdt-striped",
        (props.hover ?? true) && "sdt-hover",
        props.cellBorders && "sdt-cell-borders",
        // Stryker disable next-line StringLiteral: held in the browser by STK-04 and STK-16 (sticky.spec.ts)
        header.wanted && "sdt-sticky-header",
        // Stryker disable next-line StringLiteral: held in the browser by STK-01 (sticky.spec.ts)
        header.stuck && "sdt-stuck",
        // Stryker disable next-line StringLiteral: held in the browser by STK-17 (sticky-columns.spec.ts)
        sticks && "sdt-sticky-columns",
        props.density === "compact" && "sdt-compact",
      ]}
      aria-busy={busy || status === "loading"}
      onfocus={(event) => focus.onfocus(event)}
      onblur={(event) => focus.onblur(event)}
    >
      <caption class="sdt-caption">
        {props.caption}{#if shownColumns.some((column) => column.sortable)}{SPACE}<span>
            {words.sortableHint}
          </span>{/if}
      </caption>
      <thead bind:this={header.thead}>
        <tr class="sdt-head-row" bind:this={header.headRow}>
          <HeadControls
            selection={props.selection}
            detail={props.detail}
            {words}
            {sticks}
            {boxes}
            width={widths.control}
          />
          {#each shownRows.current.columns as column (column.id)}
            <HeaderCell
              {column}
              {order}
              describedBy={sortHintId(column)}
              {words}
              onkeydown={shift.onkey}
              onblur={shift.clear}
              onpress={(event: MouseEvent) => press(column, event)}
              grip={props.oncolumnstate &&
              // Held by STK-07 (sticky-columns.spec.ts)
              // Stryker disable next-line ConditionalExpression,BooleanLiteral: see above
              column.sticky !== true
                ? drag.grip
                : undefined}
              mark={drag.markOf(column.id)}
              width={widths.of(column.id)}
              resizer={widths.sizing ? widths.resizer : undefined}
              preview={widths.previewOf(column.id)}
              filters={props.filters}
              keep={focus.keep}
              searchDelay={props.searchDelay}
              searchOnEnter={props.searchOnEnter}
              maxLength={props.maxLength}
              onapply={applyFilter}
            />
          {/each}
        </tr>
      </thead>
      <Body
        detailName={props.detailName}
        rowClass={props.rowClass}
        cellClass={props.cellClass}
        orderColumn={props.orderColumn}
        shown={shownRows.current}
        open={shownOpen.current}
        {drawnDetails}
        {order}
        {words}
        {uid}
        {emptyText}
        {span}
        {sticks}
        {boxes}
        {shift}
        {pointed}
        pointedKey={pointedKey(props.pointedRow)}
        onopen={expand}
      />
      {#if footed}<Footer
          columns={shownColumns}
          selection={props.selection}
          detail={props.detail}
          {sticks}
        />{/if}
    </table>
    <DropLine {drag} {table} columns={shownColumns} />
  </div>
{/snippet}

<div
  class={["sdt", boxed && "sdt-boxed"]}
  id={rootId}
  onfocusin={(event) => stickyCells.onfocusin(event)}
>
  {#if boxed}<div class="sdt-above">{@render above()}</div>
  {:else}{@render above()}{/if}
  <StatusLine
    {status}
    valid={fault === null}
    {pending}
    {view}
    changed={changes.shown}
    {words}
    cancel={shownCancel.current}
    button={cancelButton}
    keep={(button: HTMLButtonElement | null) => (cancelButton = button)}
  />
  <div class="sdt-sr-only" aria-live="polite">{live.quiet ? "" : count}</div>
  {#if fault !== null}
    <div role="alert">{words.invalidInput}</div>
  {:else}
    {#if status === "failed"}
      <div role="alert">{words.failed}</div>
    {/if}
    {#if sortSummary}<div>{sortSummary}</div>{/if}
    {#if boxed}<div class="sdt-room">{@render scroller()}</div>
    {:else}{@render scroller()}{/if}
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
      {#each props.columns as column (column.id)}
        {#if column.sortable}
          <span id={sortHintId(column)}>
            {words.sortDescription({
              ...sortState(order, column.id),
              multiSort,
            })}
          </span>
        {/if}
      {/each}
    </div>
  {/if}
  <!-- The skip link's target: focusable by script only, with no content and a name for a screen reader -->
  <div
    id="{rootId}-end"
    class="sdt-skip-end"
    tabindex="-1"
    role="group"
    aria-label={words.endOfTable}
    bind:this={skipTarget}
  ></div>
</div>
