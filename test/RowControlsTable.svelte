<script lang="ts" generics="Row extends { readonly name: string }">
  // The fixture of a row that goes while a control in it has focus: cell snippets with several controls each, as a
  // consumer writes them. Name holds the link "Go <name>", the button "Copy <name>" and the link "Log <name>", Code
  // the link "Code <name>", and Help the link "Help <name>" in Beta's row only.
  // Name's cells hold the public class of the table's own control cells, as an application may give it. Every other prop passes through to
  // test/DetailTable.svelte, so the details column and the detail row are there too
  import DetailTable from "./DetailTable.svelte";
  import type { DataTableColumn, DataTableProps } from "../src/lib/types.ts";

  const props: Omit<DataTableProps<Row>, "columns"> = $props();
  const columns: DataTableColumn<Row>[] = [
    { id: "name", label: "Name", class: "sdt-control", cell: actions },
    { id: "code", label: "Code", cell: code },
    { id: "help", label: "Help", cell: help },
  ];
</script>

{#snippet actions({ row }: { readonly row: Row })}
  <a href="#go">Go {row.name}</a>
  <button type="button">Copy {row.name}</button>
  <a href="#log">Log {row.name}</a>
{/snippet}

{#snippet code({ row }: { readonly row: Row })}
  <a href="#code">Code {row.name}</a>
{/snippet}

{#snippet help({ row }: { readonly row: Row })}
  {#if row.name === "Beta"}<a href="#help">Help {row.name}</a>{/if}
{/snippet}

<DetailTable {...props} {columns} />
