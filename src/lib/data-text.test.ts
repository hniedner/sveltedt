import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DetailTable from "../../test/DetailTable.svelte";
import type { DataTableFilter, DataTableProps } from "./types.ts";

// What a text holds never takes the table away: a cell, a choice from the data, or a value of an address is written by
// someone else than the application, who could otherwise hide the table from every reader. Only the shape of a prop may
// (filter.test.ts, selection.test.ts, child-rows.test.ts). A new place that reads a text of the data belongs in this
// list. The exceptions are the texts the application writes itself (the caption, the region's name, the columns' ids and
// labels), a row's id, which says which row it is, and a sort that names a column (sort.test.ts)
const errors = useConsoleErrors();

interface Item {
  id: string;
  name: string;
}
type Props = Partial<DataTableProps<Item>>;
const TEXTS: [string, string][] = [
  ["nothing", ""],
  ["spaces", "  "],
  ["a zero-width space", "\u200b"],
  ["a filler that counts as a letter", "\u3164"],
  ["the word of the empty option", "(empty)"],
  ["another cell's text with a space after it", "open "],
  ["markup", "<b>x</b>"],
  ["a name every object has", "__proto__"],
  ["a control character", "\u0001"],
  ["half of a pair", "\ud83d"],
  ["2,000 characters", "x".repeat(2_000)],
];
const status = (filter: DataTableFilter): Props["columns"] => [
  {
    id: "text",
    label: "Text",
    value: ({ row }) => row.name,
    filter,
  },
];
const option = (value: string, label = value) => ({ value, label });
const PLACES: Record<string, (text: string) => Props> = {
  "a cell": () => ({}),
  "the name of a row's box": () => ({
    selection: { isSelected: () => false, name: ({ row }) => row.name },
    onselectrow: () => {},
    onselectpage: () => {},
  }),
  "the name of a row's details": () => ({
    detailName: ({ row }) => row.name,
    onexpand: () => {},
  }),
  "a choice's value and label": (text) => ({
    columns: status({
      kind: "categorical",
      options: [option("open"), option(text)],
      emptyOption: true,
    }),
  }),
  "a choice's label, twice": (text) => ({
    columns: status({
      kind: "categorical",
      options: [option("1", text), option("2", text)],
    }),
  }),
  "a choice's value, twice": (text) => ({
    columns: status({
      kind: "categorical",
      options: [option(text, "one"), option(text, "two")],
    }),
    filters: { text: { kind: "categorical", selected: [text] } },
  }),
  "a selected value, twice": (text) => ({
    columns: status({ kind: "categorical", options: [option("open")] }),
    filters: { text: { kind: "categorical", selected: [text, "a", text] } },
  }),
  "a selected value, with no choice loaded": (text) => ({
    columns: status({ kind: "categorical", options: [] }),
    filters: { text: { kind: "categorical", selected: [text] } },
  }),
  "a text filter": (text) => ({
    columns: status({ kind: "text" }),
    filters: { text: { kind: "text", text } },
  }),
  "the search": (search) => ({ search, onsearch: () => {} }),
};

describe.each(Object.entries(PLACES))("%s", (_place, props) => {
  it.each(TEXTS)("holding %s leaves the table", (_name, text) => {
    const { container } = render(DetailTable<Item>, {
      rows: [
        { id: "r1", name: text },
        { id: "r2", name: "open" },
      ],
      columns: status({ kind: "text" }) as DataTableProps<Item>["columns"],
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Items",
      regionLabel: "Items table",
      onfilters: () => {},
      detailName: ({ row }: { row: Item }) => `Details for ${row.id}`,
      onexpand: () => {},
      ...props(text),
    });
    expect(screen.getByRole("table")).toBeInstanceOf(HTMLTableElement);
    expect(errors()).toEqual([]);
    expect(container.querySelector("b")).toBeNull();
    // Each control can be told by its name
    for (const control of container.querySelectorAll(
      "button, input[type='checkbox']",
    ))
      expect(control.getAttribute("aria-label") ?? control.textContent).toMatch(
        /[^\s\u200b\u3164]/,
      );
  });
});

it("a row's name in which nothing can be seen is the row's id", () => {
  render(DetailTable<Item>, {
    rows: [{ id: "r1", name: " " }],
    columns: status({ kind: "text" }) as DataTableProps<Item>["columns"],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Items",
    regionLabel: "Items table",
    onfilters: () => {},
    detailName: ({ row }: { row: Item }) => row.name,
    onexpand: () => {},
    selection: {
      isSelected: () => false,
      name: ({ row }: { row: Item }) => row.name,
    },
    onselectrow: () => {},
    onselectpage: () => {},
  });
  expect(screen.getByRole("checkbox", { name: "r1" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "r1" })).toBeTruthy();
});

// JSON a server's answer can hold where a column's type says text
it.each([
  ["null", null, ""],
  ["a number", 5, "5"],
  ["false", false, "false"],
  ["a list", ["red", "blue"], "red,blue"],
  ["an object", {}, "[object Object]"],
  ["an object that gives no text", { toString: 1 }, ""],
])("a cell whose value is %s shows it as text", (_name, held, text) => {
  render(DetailTable<Item>, {
    rows: [
      { id: "r1", name: held as string },
      { id: "r2", name: "open" },
    ],
    columns: status({ kind: "text" }) as DataTableProps<Item>["columns"],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Items",
    regionLabel: "Items table",
    onfilters: () => {},
    detailName: ({ row }: { row: Item }) => `Details for ${row.id}`,
    onexpand: () => {},
  });
  const cells = document.querySelectorAll("[data-sdt-column='text']");
  expect([...cells].slice(1).map((cell) => cell.textContent.trim())).toEqual([
    text,
    "open",
  ]);
});
