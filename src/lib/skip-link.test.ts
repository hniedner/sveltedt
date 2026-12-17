import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import DataTable from "./DataTable.svelte";
import type { DataTableMessages, DataTableProps } from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

type Item = { id: string; name: string };

// Typed here, not inline: the type-aware lint reads an inline callback's row as any
const getRowId = ({ row }: { row: Item }): string => row.id;

function mount(
  messages?: Partial<DataTableMessages>,
  props: Partial<DataTableProps<Item>> = {},
): HTMLElement {
  return render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Beta" }],
    columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
    getRowId,
    caption: "Orders",
    regionLabel: "Orders table",
    messages,
    ...props,
  } satisfies DataTableProps<Item>).container;
}

// @spec("A11Y-47")
describe("A11Y-47", () => {
  it("messages.skipTable names the skip link, and the English default is gone", () => {
    mount({ skipTable: "Tabelle überspringen" });
    expect(
      screen.getByRole("link", { name: "Tabelle überspringen" }),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Skip past table" })).toBeNull();
  });

  it("messages.endOfTable names the skip link's target, and the English default is gone", () => {
    mount({ endOfTable: "Tabellenende" });
    expect(screen.getByRole("group", { name: "Tabellenende" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "End of table" })).toBeNull();
  });
});

// The press itself; the engines' focus, Tab and URL are site/browser/skip-link.spec.ts's
// @spec("A11Y-48")
describe("A11Y-48", () => {
  it.each<[string, Partial<DataTableProps<Item>>]>([
    ["rows shown", {}],
    ["no rows", { rows: [] }],
    ["the invalid-input alert in place of the table", { caption: "" }],
  ])(
    "%s: a press does not navigate and puts focus on the target its href names, inside the table, with a name and no content",
    async (_, props) => {
      const container = mount(undefined, props);
      const link = screen.getByRole("link", { name: "Skip past table" });
      const href = link.getAttribute("href") ?? "";
      expect(href).toMatch(/^#./);
      const target = document.getElementById(href.slice(1));
      expect(target?.getAttribute("tabindex")).toBe("-1");
      // Inside the table's own element: the link is the first child of the root the render made
      expect(container.contains(target ?? null)).toBe(true);
      expect(target?.parentElement).toBe(link.parentElement);
      // A name for a screen reader to say, and no content: no text and no control
      expect(target?.getAttribute("role")).toBe("group");
      expect(target?.getAttribute("aria-label")).toBe("End of table");
      expect(target?.childNodes).toHaveLength(0);
      // fireEvent returns false when a handler called preventDefault
      expect(await fireEvent.click(link)).toBe(false);
      expect(document.activeElement).toBe(target);
    },
  );
});
