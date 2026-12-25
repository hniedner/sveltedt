<script lang="ts" generics="Row">
  import { isSeen, rowKey } from "../checks.js";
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
    | "status"
    | "selection"
    | "detail"
    | "detailName"
    | "rowClass"
    | "cellClass"
    | "orderColumn"
  > & {
    // The rows drawn, with what the blocks call with a row, as handOverRows keeps them
    shown: Pick<
      DataTableProps<Row>,
      "rows" | "getRowId" | "columns" | "detail" | "selection"
    >;
    // The keys of the open rows as drawn (CHILD-02), and the record of the drawn detail rows (CHILD-13)
    open: ReadonlySet<string>;
    drawnDetails: ReturnType<typeof detailRows>;
    order: readonly DataTableSortEntry[];
    words: DataTableMessages;
    // The table's unique id, which its detail rows' ids start with
    uid: string;
    emptyText: string;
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
    status,
    selection,
    detail,
    detailName,
    rowClass,
    cellClass,
    orderColumn,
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
  // The name of a row's box or details button: a control needs one, so where nothing of it can be seen, as with a blank
  // cell or a null, it is the row's id
  const nameOf = (name: unknown, rowId: string | number): string => {
    const text = cellText(name);
    return isSeen(text) ? text : String(rowId);
  };
  // The text of a cell without a snippet; RND-05 refuses a column with neither, so its value is there
  // Stryker disable OptionalChaining: unreachable, see above
  const textOf = (column: DataTableColumn<Row>, row: Row) =>
    cellText(column.value?.({ row }));
  // Stryker restore OptionalChaining
  // A detail row's id: unique per table, free of white space whatever the row id, and the same on the server, as the
  // sort hints' ids are (CHILD-11, ID-01 to ID-03). It follows the row's place on the page
  const detailId = (index: number): string => `${uid}-detail-${index}`;
</script>

<tbody
  onpointermove={pointed.lead}
  onpointerout={pointed.leave}
  onfocusout={pointed.leave}
>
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
    {#each shown.rows as row, index (rowKey(shown.getRowId({ row })))}
      {@const rowId = shown.getRowId({ row })}
      {@const key = rowKey(rowId)}
      {@const point = (event: PointerEvent | FocusEvent) =>
        pointed.move(event, rowId)}
      {@const isOpen = open.has(key)}
      {@const selected = selection?.isSelected({ row }) ?? false}
      {@const selectable = boxes.canSelect(row)}
      <!-- Its own const, so a press on the row's box, which changes `selected`, does not call it again (THEME-28) -->
      {@const ownClass = cellText(rowClass?.({ row }))}
      <tr
        class={[
          "sdt-row",
          // Stryker disable next-line StringLiteral: held by THEME-41 (order-column.spec.ts)
          selected && "sdt-selected",
          pointedKey === key && "sdt-pointed",
          ownClass,
        ]}
        onpointerover={point}
        onfocusin={point}
      >
        {#if selection && shown.selection}<td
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
                aria-label={nameOf(selection.name({ row }), rowId)}
                aria-disabled={selectable ? undefined : "true"}
                checked={selected}
                onkeydown={(event) => {
                  shift.onboxkey(event);
                  keepFormOnEnter(event);
                }}
                onblur={shift.clear}
                onclick={(event) =>
                  boxes.pressRow(row, () => selected, selectable, event)}
              />
            </label>
          </td>{/if}
        {#if detail && shown.detail}<td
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
              aria-label={nameOf(detailName?.({ row }), rowId)}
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
        {#each shown.columns as column (column.id)}
          <!-- A row header is a th scope="row" with a body cell's hooks, never sdt-th (THEME-67). The th and
               the td carry one class list, written twice for THEME-08's check. An if block, not the
               svelte:element #671 had: that element's runtime costs every bundle 2.2 KB gzip (decision 021) -->
          {@const rank =
            orderColumn === true ? sortedRank(order, column.id) : null}
          {@const text =
            typeof column.cell === "function" ? "" : textOf(column, row)}
          {#snippet content()}{#if typeof column.cell === "function"}{@render column.cell(
                { row, column },
              )}{:else}{text}{/if}{/snippet}
          {#if column.rowHeader === true}
            <th
              scope="row"
              class={[
                "sdt-cell",
                column.class,
                cellText(cellClass?.({ row, column })),
                column.align === "center" && "sdt-center",
                column.align === "end" && "sdt-end",
                column.sticky === true && "sdt-sticky",
                isPiled(text) && "sdt-piled",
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
                cellText(cellClass?.({ row, column })),
                column.align === "center" && "sdt-center",
                column.align === "end" && "sdt-end",
                column.sticky === true && "sdt-sticky",
                isPiled(text) && "sdt-piled",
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
      {#if shown.detail && isOpen}<tr
          id={detailId(index)}
          bind:this={
            () => drawnDetails.get(key),
            (element: HTMLTableRowElement | null) =>
              drawnDetails.keep(key, element)
          }
          onpointerover={point}
          onfocusin={point}
        >
          <td class="sdt-cell" colspan={span}>
            {@render shown.detail({ row })}
          </td>
        </tr>{/if}
    {:else}
      <tr>
        <td class="sdt-cell sdt-empty" colspan={span}>
          {emptyText}
        </td>
      </tr>
    {/each}
  {/if}
</tbody>
