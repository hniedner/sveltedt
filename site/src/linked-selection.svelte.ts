// One selection for the table and a second view of the same records: a set of record ids, compared as text, which the
// application holds. Ids of rows on other pages stay in the set
import { SvelteSet } from "svelte/reactivity";
import type { DataTableSelectRowEvent } from "@coding_doc/sveltedt";

export function linkedSelection(options: {
  // The ids of the rows on the table's page, in the order shown: what a range and "select page" work on
  page: () => string[];
  // Whether either view may select the record
  isSelectable: (id: string) => boolean;
}) {
  const ids = new SvelteSet<string>();
  // Where the next range starts: the row pressed last. A selection made in the other view forgets it
  let anchor: string | null = null;

  function set(changed: readonly string[], selected: boolean): void {
    for (const id of changed)
      if (!selected) ids.delete(id);
      else if (options.isSelectable(id)) ids.add(id);
  }

  return {
    ids: ids as ReadonlySet<string>,
    // For the table
    onselectrow: ({
      rowId,
      selected,
      range,
    }: DataTableSelectRowEvent): void => {
      const id = String(rowId);
      const page = options.page();
      const from = range && anchor !== null ? page.indexOf(anchor) : -1;
      const to = page.indexOf(id);
      set(
        from === -1
          ? [id]
          : page.slice(Math.min(from, to), Math.max(from, to) + 1),
        selected,
      );
      anchor = id;
    },
    onselectpage: (selected: boolean): void => {
      set(options.page(), selected);
    },
    // For the second view
    select: (changed: readonly string[], selected: boolean): void => {
      anchor = null;
      set(changed, selected);
    },
  };
}
