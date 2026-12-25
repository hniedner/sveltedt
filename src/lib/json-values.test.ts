import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import JsonTable from "../../test/JsonTable.svelte";
import {
  JSON_VALUES,
  shownText,
  type JsonRow,
} from "../../test/json-values.ts";
import { createLocalQuery } from "./local/query.ts";
import type { LocalSource } from "./local/index.ts";
import type { DataTableQuery } from "./types.ts";

// One record of a server's answer must take neither the table nor a function of it from its readers, whatever JSON it
// holds: every kind of value, in a column of every type, through each thing a reader can do. What is searched and
// filtered is what the cell shows. A new column type or a new function belongs in this list
const TYPES = [undefined, "string", "number", "date"] as const;
const rowsOf = (json: string): JsonRow[] => [
  { id: "r1", v: JSON.parse(json) as unknown },
  { id: "r2", v: "other" },
  { id: "r3", v: "2020-02-02" },
];
const name = (json: string) =>
  json.length > 40 ? `${json.slice(0, 40)}…` : json;
// What a reader can ask, and whether the first row, whose value is shown as `text`, must be among the answer
function asks(text: string): [string, Partial<DataTableQuery>, boolean][] {
  const word = /[\p{L}\p{N}]+/u.exec(text)?.[0];
  const sort = (direction: "asc" | "desc") => [{ id: "v", direction }];
  return [
    ["nothing", {}, true],
    ["ascending", { sort: sort("asc") }, true],
    ["descending", { sort: sort("desc") }, true],
    ["a word no row has", { search: "zzzz" }, false],
    [
      "its choice",
      { filters: { v: { kind: "categorical", selected: [text] } } },
      true,
    ],
    [
      "another choice",
      { filters: { v: { kind: "categorical", selected: ["other"] } } },
      false,
    ],
    ...(word === undefined
      ? []
      : ([
          ["its word, searched", { search: word }, true],
          [
            "its word, filtered",
            { filters: { t: { kind: "text", text: word } } },
            true,
          ],
        ] as [string, Partial<DataTableQuery>, boolean][])),
  ];
}

describe.each(TYPES)("a column of type %s", (type) => {
  it.each(JSON_VALUES.map((json) => [name(json), json]))(
    "the query function answers every query over a row that holds %s",
    (_name, json) => {
      const rows = rowsOf(json);
      const text = shownText(rows[0]?.v);
      const value = ({ row }: { row: JsonRow }) => row.v as string;
      for (const tableColumns of [undefined, [{ id: "v", value }]]) {
        const query = createLocalQuery<JsonRow>({
          rows,
          columns: { v: type === undefined ? {} : { type }, t: { value } },
          locale: "en",
          ...(tableColumns && { tableColumns }),
        });
        for (const [asked, part, found] of asks(text)) {
          const ids = query({ limit: 10, ...part }).rows.map(({ id }) => id);
          expect([asked, ids.includes("r1")]).toEqual([asked, found]);
        }
      }
    },
  );

  it.each(JSON_VALUES.map((json) => [name(json), json]))(
    "the table shows, sorts, searches and filters a row that holds %s",
    async (_name, json) => {
      for (const shownSearch of [true, false]) {
        const onerror = vi.fn();
        let source: LocalSource<JsonRow> | undefined;
        const { container, unmount } = render(JsonTable, {
          rows: rowsOf(json),
          type,
          shownSearch,
          onerror,
          onsource: (given: LocalSource<JsonRow>) => (source = given),
        });
        const text = shownText(JSON.parse(json));
        const cells = () =>
          [...container.querySelectorAll("tbody [data-sdt-column='t']")].map(
            (cell) => cell.textContent,
          );
        const header = screen.getByRole("columnheader", { name: "Value" });
        expect(cells()).toContain(text);
        for (let press = 0; press < 3; press++) {
          await fireEvent.click(
            within(header).getByRole("button", { name: "Value" }),
          );
          expect(cells()).toHaveLength(3);
        }
        for (const [asked, part, found] of asks(text)) {
          if (source === undefined) throw new Error("no source");
          source.query = {
            sort: [],
            filters: {},
            search: "",
            limit: 10,
            ...part,
          };
          await tick();
          expect([asked, cells().includes(text)]).toEqual([asked, found]);
        }
        // Each choice, box and button has a name, with the dialog open too
        const dialog = container.querySelector("[aria-label='Value filter']");
        dialog?.dispatchEvent(
          Object.assign(new Event("beforetoggle"), { newState: "open" }),
        );
        await tick();
        const choices = [
          ...(dialog?.querySelectorAll<HTMLInputElement>("input") ?? []),
        ];
        expect(choices.length).toBeGreaterThanOrEqual(3);
        for (const words of [
          ...choices.map((choice) => choice.labels?.[0]?.textContent),
          ...Array.from(
            container.querySelectorAll("button, tbody input"),
            (control) =>
              control.getAttribute("aria-label") ?? control.textContent,
          ),
        ])
          expect(words).toMatch(/\S/);
        expect(screen.queryByRole("alert")).toBeNull();
        expect(onerror).not.toHaveBeenCalled();
        unmount();
      }
    },
  );
});
