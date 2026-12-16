<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableSelectRowEvent,
  } from "@coding_doc/sveltedt";
  import { SvelteSet } from "svelte/reactivity";
  import { syntheticRows, type Person } from "./dataset.ts";

  // PRD-P2's reference page (spec/table.md section 21, TIME-01): a table of 1000 rows by 15 columns of the site's
  // dataset, with selection applied as an application applies it. Two pages of 1000 rows with ids of their own, so a
  // swap gives the table 1000 new rows. A test mounts the table and swaps the page through window.__budget.set;
  // `?defer` leaves the table unmounted until it does.
  // `?variants` also turns on the variants that are off by default and change how a cell is drawn (`cellBorders`,
  // `orderColumn` with a sorted Name column, and the compact density); `striped` and `hover` are on by default
  // (PRD-T10's mount run, TIME-01).
  // `?plant=mount|swap|select&ms=<n>` adds n ms of busy work once per measured action (PRD-P2's planted slowdowns): to
  // the first cell value read after the table mounts, to the first one after a page swap, and to the first
  // `isSelected` call after a press on a row's box.
  const params = new URLSearchParams(location.search);
  const variants = params.has("variants");
  const plant = params.get("plant");
  const ms = Number(params.get("ms") ?? 0);
  // Set by the action the plant is for, spent by the first call it slows
  let armed = false;
  const busy = (): void => {
    if (!armed) return;
    armed = false;
    const end = performance.now() + ms;
    while (performance.now() < end);
  };

  const all = syntheticRows(2000);
  const pages = [all.slice(0, 1000), all.slice(1000)];
  let mounted = $state(!params.has("defer"));
  let page = $state(0);
  const selected = new SvelteSet<string>();
  Object.assign(window, {
    __budget: {
      set: (next: { mounted?: boolean; page?: number }): void => {
        for (const key of Object.keys(next))
          if (key !== "mounted" && key !== "page")
            throw new Error(`unknown prop ${key}`);
        if (next.mounted !== undefined) {
          armed = plant === "mount" && next.mounted;
          mounted = next.mounted;
        }
        if (next.page !== undefined) {
          armed = plant === "swap";
          page = next.page;
        }
      },
    },
  });

  const KEYS = [
    "name",
    "position",
    "office",
    "age",
    "start",
    "salary",
    "email",
    "department",
    "status",
    "team",
    "region",
    "rating",
    "extension",
    "note",
    "label",
  ] as const;
  const columns: DataTableColumn<Person>[] = KEYS.map((key) => ({
    id: key,
    label: key[0].toUpperCase() + key.slice(1),
    ...(variants && key === "name"
      ? { sortable: ["asc", "desc"] as const }
      : {}),
    value: ({ row }) => {
      busy();
      return String(row[key]);
    },
  }));
  const getRowId = ({ row }: { row: Person }): string => row.id;
</script>

<main>
  {#if mounted}
    <DataTable
      rows={pages[page]}
      {columns}
      {getRowId}
      caption="People"
      regionLabel="People table"
      cellBorders={variants}
      orderColumn={variants}
      density={variants ? "compact" : "normal"}
      sort={variants ? [{ id: "name", direction: "asc" }] : undefined}
      onsort={variants ? () => {} : undefined}
      selection={{
        isSelected: ({ row }: { row: Person }) => {
          busy();
          return selected.has(row.id);
        },
        name: ({ row }: { row: Person }) => `Select ${row.name}`,
      }}
      onselectrow={({ rowId, selected: on }: DataTableSelectRowEvent) => {
        armed = plant === "select";
        if (on) selected.add(String(rowId));
        else selected.delete(String(rowId));
      }}
      onselectpage={(on: boolean) => {
        selected.clear();
        if (on) for (const row of pages[page]) selected.add(row.id);
      }}
    />
  {/if}
</main>
