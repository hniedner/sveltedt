<script lang="ts" generics="Row">
  import { untrack } from "svelte";
  import { isSeen, rowKey } from "../checks.js";
  import { keptWords } from "../filters.js";
  import { attempt } from "../attempt.js";
  import { cellText, isPiled } from "../client-text.js";
  import type { detailRows } from "../detail-rows.js";
  import type { PointedRow } from "../pointed-row.svelte.js";
  import type { PressShift } from "../press-shift.js";
  import type { RowBoxes } from "../row-boxes.svelte.js";
  import { sortedRank } from "../sort.js";
  import type {
    DataTableColumn,
    DataTableMessages,
    DataTableProps,
    DataTableSortEntry,
  } from "../types.js";
  import { keepFormOnEnter } from "./popover.svelte.js";

  type Props = Pick<
    DataTableProps<Row>,
    "detailName" | "rowClass" | "cellClass" | "orderColumn" | "isUnreadable"
  > & {
    // The rows drawn, with what the blocks call with a row, as handOverRows keeps them
    shown: Pick<
      DataTableProps<Row>,
      "status" | "rows" | "getRowId" | "columns" | "detail" | "selection"
    >;
    // The keys of the open rows as drawn (CHILD-02), and the record of the drawn detail rows (CHILD-13)
    open: ReadonlySet<string>;
    drawnDetails: ReturnType<typeof detailRows>;
    order: readonly DataTableSortEntry[];
    words: DataTableMessages;
    // The table's unique id, which its detail rows' ids start with
    uid: string;
    // Whether a newer answer is on its way, and the words of a table without rows
    emptyText: readonly [boolean, string];
    // The number of cells in a row, and whether a sticky column shows
    span: number;
    sticks: boolean;
    boxes: RowBoxes<Row>;
    shift: PressShift;
    // The row the user points at, and the key of the row the application draws as pointed at, null for none
    pointed: PointedRow;
    pointedKey: string | null;
    // The table's side of a press on a row's details button
    onopen: (rowId: string | number) => void;
  };

  const {
    detailName,
    rowClass,
    cellClass,
    orderColumn,
    isUnreadable,
    shown,
    open,
    drawnDetails,
    order,
    words,
    uid,
    emptyText,
    span,
    sticks,
    boxes,
    shift,
    pointed,
    pointedKey,
    onopen,
  }: Props = $props();
  // Each on its own: a new list of rows gives a new `shown`, which without this went through every cell of the rows it
  // keeps (under `experimental.async` it still does). `getRowId` and the selection stay in `shown`, as they are asked
  // again for a new list (types.ts)
  const { columns, detail } = $derived(shown);
  // The name of a row's box or details button: a control needs one, so where nothing of it can be seen, as with a blank
  // cell or a null, it is the row's id
  const nameOf = (name: unknown, rowId: string | number): string => {
    const text = cellText(name);
    return isSeen(text) ? text : String(rowId);
  };
  const forRow = <T, F>(
    run: () => T,
    fallback: F,
    row: Row,
    place: string,
    column?: DataTableColumn<Row>,
  ) => attempt(run, fallback, boxes.rows, row, place, column);
  // The text of a cell, null where it cannot be read, none beside a snippet; RND-05 refuses a column with neither, so its value is there
  // Stryker disable OptionalChaining: unreachable, see above
  const textOf = (column: DataTableColumn<Row>, row: Row): string | null =>
    typeof column.cell === "function"
      ? ""
      : forRow(
          () => cellText(column.value?.({ row })),
          null,
          row,
          "value",
          column,
        );
  // Stryker restore OptionalChaining
  const alignClass = ({ align }: DataTableColumn<Row>) =>
    align === "center" ? "sdt-center" : align === "end" && "sdt-end";
  const rankClass = (id: string) => {
    const rank = orderColumn === true ? sortedRank(order, id) : null;
    return rank !== null && `sdt-sorted-${rank}`;
  };
  // The class list of a body cell. Apart from its text, so state that only `cellClass` reads calls no `value` again
  const classesOf = (
    column: DataTableColumn<Row>,
    row: Row,
    text: string | null,
  ) => [
    "sdt-cell",
    column.class,
    cellText(
      forRow(() => cellClass?.({ row, column }), "", row, "cellClass", column),
    ),
    alignClass(column),
    column.sticky === true && "sdt-sticky",
    text === null ? "sdt-unreadable" : isPiled(text) && "sdt-piled",
    rankClass(column.id),
  ];
  // A detail row's id: unique per table, free of white space whatever the row id, and the same on the server, as the
  // sort hints' ids are (CHILD-11, ID-01 to ID-03). It follows the row's place on the page
  const detailId = (index: number): string => `${uid}-detail-${index}`;
</script>

<tbody
  onpointermove={(event) => pointed.lead(event)}
  onpointerout={(event) => pointed.leave(event)}
  onfocusout={(event) => pointed.leave(event)}
>
  <!-- STATE-20: stopped shows one spanning cell and no rows; loading and failed leave the body empty and
     show their message outside the table (STATE-01, STATE-02, STATE-06, STATE-07) -->
  {#if shown.status === "stopped"}
    <tr>
      <td class="sdt-cell" colspan={span}>
        {words.stopped}
      </td>
    </tr>
  {:else if shown.status === "ready"}
    <!-- Keyed by the id's key, so an id that comes as 7 and later as "7" keeps its elements (RND-15, CHILD-06).
         A detail row is inside its row's item, so it moves with it. The rows drawn so far: all, unless a large
         page is being added in parts (ROWS-02) -->
    {#each shown.rows as row, index (rowKey(shown.getRowId({ row })))}
      {const rowId = $derived(shown.getRowId({ row }))}
      {const key = $derived(rowKey(rowId))}
      {const isOpen = $derived(open.has(key))}
      {const selected = $derived(boxes.isSelected(row) ?? false)}
      {const selectable = $derived(boxes.canSelect(row))}
      <!-- Its own const, so a press on the row's box, which changes `selected`, does not call it again (THEME-28) -->
      {const ownClass = $derived(
        cellText(forRow(() => rowClass?.({ row }), "", row, "rowClass")),
      )}
      <tr
        class={[
          "sdt-row",
          // Stryker disable next-line StringLiteral: held by THEME-41 (order-column.spec.ts)
          selected && "sdt-selected",
          pointedKey === key && "sdt-pointed",
          ownClass,
        ]}
        onpointerover={(event) => pointed.move(event, rowId)}
        onfocusin={(event) => pointed.move(event, rowId)}
      >
        {#if shown.selection}<td
            class={[
              // Held by SEL-12, SEL-14, CHILD-19 and CHILD-20 (select.spec.ts)
              // Stryker disable next-line StringLiteral: see above
              "sdt-cell sdt-control",
              sticks && "sdt-sticky",
            ]}
          >
            <label class="sdt-box">
              <input
                type="checkbox"
                aria-label={nameOf(
                  forRow(
                    () => shown.selection?.name({ row }),
                    "",
                    row,
                    "selection.name",
                  ),
                  rowId,
                )}
                aria-disabled={selectable ? undefined : "true"}
                checked={selected}
                defaultChecked={selected}
                onkeydown={(event) => {
                  shift.onboxkey(event);
                  keepFormOnEnter(event);
                }}
                onblur={() => shift.clear()}
                onclick={(event) =>
                  boxes.pressRow(row, () => selected, selectable, event)}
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
              sticks && "sdt-sticky",
            ]}
          >
            <button
              type="button"
              class="sdt-button"
              aria-label={nameOf(
                forRow(() => detailName?.({ row }), "", row, "detailName"),
                rowId,
              )}
              aria-expanded={isOpen}
              aria-controls={isOpen ? detailId(index) : undefined}
              onclick={() => onopen(rowId)}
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
        {#each columns as column (column.id)}
          <!-- A row header is a th scope="row" with a body cell's hooks, never sdt-th (THEME-67). If blocks, not the
               svelte:element #671 had: that element's runtime costs every bundle 2.2 KB gzip (decision 021). A column
               that has a `cell`, undefined too, keeps one td as the page switches it. Without one, as most columns of a
               large table are, the td holds the text and no block, which spares memory and time for each cell -->
          {#if column.rowHeader === true}
            {const text = $derived(textOf(column, row))}
            <th
              scope="row"
              class={classesOf(column, row, text)}
              data-sdt-column={column.id}
            >
              {#if typeof column.cell === "function"}{@render column.cell({
                  row,
                  column,
                })}{:else}{text ?? words.unreadable}{/if}
            </th>
          {:else if "cell" in column}
            {const text = $derived(textOf(column, row))}
            <td
              class={classesOf(column, row, text)}
              data-sdt-column={column.id}
            >
              {#if typeof column.cell === "function"}{@render column.cell({
                  row,
                  column,
                })}{:else}{text ?? words.unreadable}{/if}
            </td>
          {:else}
            {const text = $derived(textOf(column, row))}
            <td
              class={classesOf(column, row, text)}
              data-sdt-column={column.id}
            >
              {text ?? words.unreadable}
            </td>
          {/if}
        {/each}
      </tr>
      {#if forRow(() => isUnreadable?.({ row }), false, row, "isUnreadable")}
        <tr onpointerover={(event) => pointed.move(event, rowId)}>
          <td class="sdt-cell sdt-unreadable" colspan={span}>
            {words.unreadableRow}
          </td>
        </tr>
      {/if}
      <!-- No rowClass, no cellClass and no class of its own: the detail row is not a data row (THEME-53,
           THEME-65) -->
      {#if detail && isOpen}
        <!-- A plain copy of the key, which stays the same as long as the row's item does: the detail row's end reads
             it, and `key` there would ask `getRowId` about a row that has gone (RND-05) -->
        {const drawnKey = untrack(() => key)}
        <tr
          id={detailId(index)}
          bind:this={
            () => drawnDetails.get(drawnKey),
            (element: HTMLTableRowElement | null) =>
              drawnDetails.keep(drawnKey, element)
          }
          onpointerover={(event) => pointed.move(event, rowId)}
          onfocusin={(event) => pointed.move(event, rowId)}
        >
          <td class="sdt-cell" colspan={span}>
            {@render detail({ row })}
          </td>
        </tr>{/if}
    {:else}
      {const said = $derived.by(keptWords(() => emptyText))}
      <tr>
        <td class="sdt-cell sdt-empty" colspan={span}>
          {said}
        </td>
      </tr>
    {/each}
  {/if}
</tbody>
