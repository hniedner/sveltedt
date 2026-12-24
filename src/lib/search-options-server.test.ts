// @vitest-environment node
import { render } from "svelte/server";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableProps, DataTableSearchOption } from "./types.ts";

// The search options control in the server render (#1737): the selects are in the HTML at once, and a table without
// options renders as it did.

const errors = useConsoleErrors();

interface Item {
  id: string;
}

const OPTIONS: readonly DataTableSearchOption[] = [
  {
    id: "match",
    label: "Match",
    choices: [
      { value: "exact", label: "Exact phrase" },
      { value: "any", label: "Any word" },
    ],
  },
];

// The id the part draws for itself may differ per render, so the markup is compared without ids and what names them (the skip link included)
const bare = (body: string): string =>
  body.replace(
    /\s(id|for|href|aria-describedby|aria-labelledby|aria-controls)="[^"]*"/g,
    "",
  );

function table(extra: Record<string, unknown> = {}) {
  const props = {
    rows: [{ id: "r1" }],
    columns: [
      { id: "name", label: "Name", value: ({ row }: { row: Item }) => row.id },
    ],
    getRowId: ({ row }: { row: Item }): string => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    status: "ready",
    onsearch: () => {},
    ...extra,
  } as DataTableProps<Item>;
  return render(DataTable<Item>, { props }).body;
}

describe("the search options control on the server", () => {
  it("holds the select with its label, its choices and its setting in the HTML, and writes no console line", () => {
    const body = table({
      searchOptions: OPTIONS,
      searchSettings: { match: "any" },
      onsearchsettings: () => {},
    });
    expect(body.match(/<select/g) ?? []).toHaveLength(1);
    expect(body).toMatch(/<label[^>]*>\s*Match\s*<\/label>/);
    expect(body.match(/<option/g) ?? []).toHaveLength(2);
    expect(body).toContain("Exact phrase");
    // Only the setting's choice is marked: with more of them a browser shows the last until the page has loaded
    const marked = body.match(/<option(?=[^>]*\sselected)[^>]*>/g) ?? [];
    expect(marked).toHaveLength(1);
    expect(marked[0]).toContain('value="any"');
    expect(errors()).toEqual([]);
  });

  it("renders the same HTML with searchOptions null as with none given", () => {
    expect(bare(table({ searchOptions: null }))).toBe(bare(table()));
    expect(table()).not.toContain("<select");
  });
});
