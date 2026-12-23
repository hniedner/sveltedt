<script lang="ts" generics="Row">
  import { hasFooter } from "../columns.js";
  import type { DataTableProps } from "../types.js";

  type Props = Pick<DataTableProps<Row>, "columns" | "selection" | "detail"> & {
    // Whether a sticky column shows
    sticks: boolean;
  };

  const { columns, selection, detail, sticks }: Props = $props();
</script>

<!-- FTR-01: td, not th: a footer is the application's text about its column, read with the column's header; no
     sdt-row and no sdt-cell, which mark the body (PRD-K3). In every status (FTR-07) -->
<tfoot>
  <tr>
    {#if selection}<td
        class={[
          // Held by STK-17 and STK-19 (sticky-columns.spec.ts); `all` names the ConditionalExpression,
          // EqualityOperator, LogicalOperator and StringLiteral mutants on the line, too long to list
          // Stryker disable next-line all: see above
          sticks && "sdt-sticky",
        ]}
      ></td>{/if}
    {#if detail}<td
        class={[
          // Held by STK-17 and STK-19 (sticky-columns.spec.ts), as the box column's footer cell above
          // Stryker disable next-line all: see above
          sticks && "sdt-sticky",
        ]}
      ></td>{/if}
    {#each columns as column (column.id)}
      <td
        class={[
          column.class,
          column.align === "center" && "sdt-center",
          column.align === "end" && "sdt-end",
          column.sticky === true && "sdt-sticky",
        ]}
        data-sdt-column={column.id}
      >
        {#if typeof column.footer === "function"}{@render column.footer({
            column,
          })}{:else if hasFooter(column)}{column.footer}{/if}
      </td>
    {/each}
  </tr>
</tfoot>
