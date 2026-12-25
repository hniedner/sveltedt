import { render } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { isPiled } from "./client-text.js";
import DataTable from "./DataTable.svelte";

interface Item {
  id: string;
  name: string;
}

const PILED = "e\u0301\u0302\u0303\u0304";

test("a text is piled with four marks on a letter, not with three or with four letters that have one", () => {
  expect(isPiled("e\u0301\u0302\u0303")).toBe(false);
  expect(isPiled("e\u0301".repeat(4))).toBe(false);
  expect(isPiled(`some ${PILED} text`)).toBe(true);
});

test.each([true, false])(
  "only the cell of such a text has the class sdt-piled (row header: %s)",
  (rowHeader) => {
    const { container } = render(DataTable<Item>, {
      caption: "Items",
      regionLabel: "Items table",
      status: "ready",
      columns: [
        {
          id: "name",
          label: "Name",
          rowHeader,
          value: ({ row }: { row: Item }) => row.name,
        },
        { id: "id", label: "Id", value: ({ row }: { row: Item }) => row.id },
      ],
      rows: [
        { id: "a", name: PILED },
        { id: "b", name: "short" },
      ],
      getRowId: ({ row }: { row: Item }) => row.id,
    });
    const cells = [...container.querySelectorAll("tbody .sdt-cell")];
    expect(cells.map((cell) => cell.classList.contains("sdt-piled"))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  },
);
