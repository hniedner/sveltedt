import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableFilter,
  DataTableProps,
} from "./types.ts";

interface Item {
  id: string;
  name: string;
  status: string;
}

const rows: Item[] = [{ id: "r1", name: "Alpha", status: "active" }];

// The spec's filter columns: Name (text) and Status (categorical, Active and Inactive)
function column(
  id: "name" | "status",
  label: string,
  filter?: unknown,
): DataTableColumn<Item> {
  return {
    id,
    label,
    value: ({ row }) => row[id],
    ...(filter === undefined ? {} : { filter: filter as DataTableFilter }),
  };
}
const options = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];
const nameColumn = column("name", "Name", { kind: "text" });
const statusColumn = column("status", "Status", {
  kind: "categorical",
  options,
});
const withStatus = (extra: object): DataTableColumn<Item> =>
  column("status", "Status", { kind: "categorical", options, ...extra });

function mount(props: Partial<DataTableProps<Item>> = {}) {
  return render(DataTable<Item>, {
    rows,
    columns: [nameColumn, statusColumn],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    onfilters: vi.fn(),
    ...props,
  });
}

// The alert of RND-05 is one fixed text; the cause is the console line of RND-17 (code and development text)
const FIXED = "This table cannot be shown.";
const errors = useConsoleErrors();
const TEXTS = {
  filterInvalid: "A column filter is not valid",
  filterHandlerMissing: "A filter has no onfilters handler",
  filterStateInvalid: "An applied filter is not valid",
  searchInvalid: "The applied search is not valid",
  searchDelayInvalid: "The search delay is not a valid number",
  maxLengthInvalid: "The text length limit is not a valid number",
};
// The development text ends in the place of RND-05 where the fault has one (FILT-32)
const line = (code: keyof typeof TEXTS, place = ""): string =>
  `SvelteDT: ${code}: ${TEXTS[code]}${place === "" ? "" : `: ${place}`}.`;

type Props = Partial<DataTableProps<Item>>;
const cast = (value: unknown): never => value as never;

const faults: [string, Props, keyof typeof TEXTS, string?][] = [
  // `filter` has a kind other than text and categorical
  [
    "kind 'range'",
    { columns: [column("name", "Name", { kind: "range", options })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "no kind",
    { columns: [column("name", "Name", {})] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "a text",
    { columns: [column("name", "Name", "text")] },
    "filterInvalid",
    "columns[0]",
  ],
  // `options` is not a list (an empty list is no filter, the test of that below)
  [
    "options ''",
    { columns: [withStatus({ options: "" })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "kind 'range' with options []",
    { columns: [column("name", "Name", { kind: "range", options: [] })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "options a text",
    { columns: [withStatus({ options: "active" })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "options left out",
    { columns: [withStatus({ options: undefined })] },
    "filterInvalid",
    "columns[0]",
  ],
  // an option's value or label is empty
  [
    "an empty value",
    {
      columns: [
        withStatus({
          options: [
            { value: "a", label: "A" },
            { value: "", label: "None" },
          ],
        }),
      ],
    },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "an empty label",
    {
      columns: [
        withStatus({
          options: [
            { value: "a", label: "A" },
            { value: "b", label: " " },
          ],
        }),
      ],
    },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "an option null",
    { columns: [withStatus({ options: [{ value: "a", label: "A" }, null] })] },
    "filterInvalid",
    "columns[0]",
  ],
  // A hole, which plain JavaScript can leave (`[, option]`), is no option, as null is; with an entry applied too
  ...[
    {},
    { filters: cast({ status: { kind: "categorical", selected: [] } }) },
  ].map((extra): [string, Props, keyof typeof TEXTS, string] => [
    `an option list with a hole${"filters" in extra ? ", an entry applied" : ""}`,
    {
      columns: [
        withStatus({
          options: Object.assign([], { 1: { value: "a", label: "A" } }),
        }),
      ],
      ...extra,
    },
    "filterInvalid",
    "columns[0]",
  ]),
  // emptyOption of the wrong type
  [
    "emptyOption 'yes'",
    { columns: [withStatus({ emptyOption: "yes" })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "emptyOption 1",
    { columns: [withStatus({ emptyOption: 1 })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "emptyOption on text",
    { columns: [column("name", "Name", { kind: "text", emptyOption: true })] },
    "filterInvalid",
    "columns[0]",
  ],
  // duplicates
  [
    "a shared value",
    {
      columns: [
        withStatus({
          options: [
            { value: "a", label: "A" },
            { value: "a", label: "B" },
          ],
        }),
      ],
    },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "labels equal after trimming",
    {
      columns: [
        withStatus({
          options: [
            { value: "a", label: "A" },
            { value: "b", label: "A " },
          ],
        }),
      ],
    },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "the shown label of emptyOption",
    {
      columns: [
        withStatus({
          emptyOption: true,
          options: [{ value: "none", label: "(empty)" }],
        }),
      ],
    },
    "filterInvalid",
    "columns[0]",
  ],
  // handlers
  [
    "no onfilters",
    { onfilters: undefined },
    "filterHandlerMissing",
    "columns[0]",
  ],
  [
    "onfilters null",
    { onfilters: cast(null) },
    "filterHandlerMissing",
    "columns[0]",
  ],
  [
    "no onfilters, a text filter beside a categorical one with options []",
    {
      columns: [nameColumn, withStatus({ options: [] })],
      onfilters: undefined,
    },
    "filterHandlerMissing",
    "columns[0]",
  ],
  [
    "no onfilters, a column with no filter before one with a filter",
    {
      columns: [column("status", "Status"), nameColumn],
      onfilters: undefined,
    },
    "filterHandlerMissing",
    "columns[1]",
  ],
  // applied filters
  ["filters a list", { filters: cast([]) }, "filterStateInvalid"],
  ["filters a text", { filters: cast("name") }, "filterStateInvalid"],
  ["an entry null", { filters: cast({ name: null }) }, "filterStateInvalid"],
  [
    "an unknown column",
    { filters: { zzz: { kind: "text", text: "a" } } },
    "filterStateInvalid",
  ],
  [
    "a column with no filter",
    {
      columns: [column("name", "Name")],
      filters: { name: { kind: "text", text: "a" } },
      onfilters: undefined,
    },
    "filterStateInvalid",
  ],
  [
    "another kind",
    { filters: { name: { kind: "categorical", selected: [] } } },
    "filterStateInvalid",
  ],
  [
    "a non-string text",
    { filters: cast({ name: { kind: "text", text: 5 } }) },
    "filterStateInvalid",
  ],
  [
    "selected a text",
    { filters: cast({ status: { kind: "categorical", selected: "active" } }) },
    "filterStateInvalid",
  ],
  // No list, though Array.from reads it as an empty one
  [
    "selected an object",
    { filters: cast({ status: { kind: "categorical", selected: {} } }) },
    "filterStateInvalid",
  ],
  // A hole, which plain JavaScript can leave (`[, value]`), is no option's value; a request would send it as ''
  [
    "selected with a hole",
    {
      filters: cast({
        status: {
          kind: "categorical",
          selected: Object.assign([], { 1: "active" }),
        },
      }),
    },
    "filterStateInvalid",
  ],
  [
    "selected a number beside an option",
    {
      filters: cast({
        status: { kind: "categorical", selected: ["active", 3] },
      }),
    },
    "filterStateInvalid",
  ],
  [
    "selected twice",
    {
      filters: {
        status: { kind: "categorical", selected: ["active", "active"] },
      },
    },
    "filterStateInvalid",
  ],
  [
    "selected twice, a value no option has",
    {
      filters: { status: { kind: "categorical", selected: ["zzz", "zzz"] } },
    },
    "filterStateInvalid",
  ],
  [
    "a second entry that is not valid",
    {
      filters: {
        name: { kind: "text", text: "a" },
        status: { kind: "categorical", selected: ["zzz", "zzz"] },
      },
    },
    "filterStateInvalid",
  ],
  [
    "the shown label of emptyOption, trimmed",
    {
      columns: [
        withStatus({
          emptyOption: true,
          options: [{ value: "n", label: "(none)" }],
        }),
      ],
      messages: { emptyOption: "(none) " },
    },
    "filterInvalid",
    "columns[0]",
  ],
  // more than one column or entry
  [
    "a second filter column that is not valid",
    { columns: [nameColumn, column("status", "Status", { kind: "range" })] },
    "filterInvalid",
    "columns[1]",
  ],
  [
    "a column with no filter before one whose filter is not valid",
    {
      columns: [
        column("status", "Status"),
        column("name", "Name", { kind: "range" }),
      ],
    },
    "filterInvalid",
    "columns[1]",
  ],
  [
    "an option value that is no text",
    { columns: [withStatus({ options: [{ value: 5, label: "A" }] })] },
    "filterInvalid",
    "columns[0]",
  ],
  [
    "an option label that is no text",
    { columns: [withStatus({ options: [{ value: "a", label: 5 }] })] },
    "filterInvalid",
    "columns[0]",
  ],
  // A column whose options are an empty list has a filter while a value is selected, so what is no selection of texts,
  // each once, is refused there too, and a press needs the handler
  ...[
    { kind: "text", text: "a" },
    { kind: "categorical", selected: "zzz" },
    { kind: "categorical", selected: [3] },
    { kind: "categorical", selected: ["zzz", "zzz"] },
  ].map((entry): [string, Props, keyof typeof TEXTS] => [
    `options [] and the entry ${JSON.stringify(entry)}`,
    {
      columns: [nameColumn, withStatus({ options: [] })],
      filters: cast({ status: entry }),
    },
    "filterStateInvalid",
  ]),
  [
    "no onfilters, a value selected on a column with options []",
    {
      columns: [column("name", "Name"), withStatus({ options: [] })],
      filters: { status: { kind: "categorical", selected: ["zzz"] } },
      onfilters: undefined,
    },
    "filterHandlerMissing",
    "columns[1]",
  ],
  [
    "a categorical entry on a column whose filter is left out",
    {
      columns: [column("status", "Status")],
      filters: { status: { kind: "categorical", selected: ["active"] } },
    },
    "filterStateInvalid",
  ],
  [
    "an applied filter on a column whose filter is null",
    {
      columns: [column("name", "Name", null)],
      filters: { name: { kind: "text", text: "a" } },
      onfilters: undefined,
    },
    "filterStateInvalid",
  ],
  // search, searchDelay, maxLength
  ["search a number", { search: cast(5) }, "searchInvalid"],
  ...[-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, null].map(
    (value): [string, Props, keyof typeof TEXTS] => [
      `searchDelay ${String(value)}`,
      { searchDelay: cast(value) },
      "searchDelayInvalid",
    ],
  ),
  ...[0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, null].map(
    (value): [string, Props, keyof typeof TEXTS] => [
      `maxLength ${String(value)}`,
      { maxLength: cast(value) },
      "maxLengthInvalid",
    ],
  ),
];

// @spec("FILT-32")
describe("FILT-32", () => {
  it.each(faults)(
    "with %s shows only the fixed alert, no table, and logs the code and its place",
    (_input, props, code, place) => {
      const { container } = mount(props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([line(code, place)]);
    },
  );

  it.each<[string, Props]>([
    ["filter null", { columns: [column("name", "Name", null)] }],
    ["filters null", { filters: cast(null) }],
    ["search null", { search: cast(null) }],
    [
      "emptyOption false on a text filter",
      {
        columns: [column("name", "Name", { kind: "text", emptyOption: false })],
      },
    ],
    [
      "emptyOption left null on a categorical filter",
      { columns: [withStatus({ emptyOption: null })] },
    ],
    ["search a text", { search: "beta" }],
    [
      "option labels that differ only in case",
      {
        columns: [
          withStatus({
            options: [
              { value: "a", label: "A" },
              { value: "b", label: "a" },
            ],
          }),
        ],
      },
    ],
    [
      "a label equal to emptyOption's word without emptyOption",
      {
        columns: [
          withStatus({
            options: [...options, { value: "n", label: "(empty)" }],
          }),
        ],
      },
    ],
    ["searchDelay 0", { searchDelay: 0 }],
    ["maxLength 1", { maxLength: 1 }],
    [
      "selected '' with emptyOption",
      {
        columns: [withStatus({ emptyOption: true })],
        filters: { status: { kind: "categorical", selected: ["", "active"] } },
      },
    ],
    // A selected value that is no option is a choice of its own (#1825); the words of the added choices take no part in
    // the check for two options of one label
    ...(
      [
        ["selected no option", ["zzz"], {}],
        ["selected a given option and an unknown one", ["active", "zzz"], {}],
        ["selected '' without emptyOption", [""], {}],
        ["selected a value equal to a given option's label", ["Active"], {}],
        [
          "selected a value equal to emptyOption's word, with emptyOption",
          ["(empty)", ""],
          { emptyOption: true },
        ],
        [
          "selected '' and a value equal to its word, without emptyOption",
          ["", "(empty)"],
          {},
        ],
        ["selected a value and options []", ["zzz"], { options: [] }],
        [
          "selected '' with options [] and emptyOption",
          [""],
          { options: [], emptyOption: true },
        ],
        ["selected nothing and options []", [], { options: [] }],
      ] as [string, string[], object][]
    ).map(([name, selected, extra]): [string, Props] => [
      name,
      {
        columns: [withStatus(extra)],
        filters: { status: { kind: "categorical", selected } },
      },
    ]),
    [
      "an applied text over maxLength",
      { filters: { name: { kind: "text", text: "a".repeat(300) } } },
    ],
    [
      "no filter column and no handler",
      {
        columns: [column("name", "Name")],
        onfilters: undefined,
      },
    ],
    ...["constructor", "toString", "valueOf", "__proto__"].map(
      (id): [string, Props] => [
        `a text-filter column with the id ${id} and filters {}`,
        {
          columns: [
            { id, label: "Odd", value: () => "", filter: { kind: "text" } },
          ],
          filters: {},
        },
      ],
    ),
  ])("with %s shows the table and logs nothing", (_input, props) => {
    mount(props);
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(errors()).toEqual([]);
  });

  // A page that loads its options from the server starts with none: the column has no filter yet, as with `null`
  it.each<[string, object]>([
    ["options []", { options: [] }],
    ["options [] and emptyOption true", { options: [], emptyOption: true }],
  ])(
    "a categorical filter with %s is no filter: the table, no filter button, no Reset table, no handler needed",
    (_input, extra) => {
      mount({
        columns: [withStatus(extra)],
        onfilters: undefined,
        onreset: vi.fn(),
      });
      expect(screen.queryAllByRole("alert")).toEqual([]);
      expect(screen.getByRole("table")).toBeTruthy();
      expect(screen.queryAllByRole("button")).toEqual([]);
      expect(errors()).toEqual([]);
    },
  );

  it("a categorical filter with options [] beside a text filter: only the text filter's button", () => {
    mount({ columns: [nameColumn, withStatus({ options: [] })] });
    expect(screen.queryAllByRole("alert")).toEqual([]);
    expect(screen.getByRole("button", { name: "Filter Name" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Filter Status" })).toBeNull();
  });

  const sortable: DataTableColumn<Item> = {
    ...nameColumn,
    sortable: ["asc", "desc"],
  };
  it.each<[string, Props, string]>([
    [
      "an empty caption",
      { caption: "", columns: [column("name", "Name", { kind: "range" })] },
      "captionEmpty",
    ],
    [
      "an unknown sort column",
      {
        columns: [sortable],
        sort: [{ id: "zzz", direction: "asc" }],
        onsort: vi.fn(),
        search: cast(5),
      },
      "sortColumnUnknown",
    ],
    [
      "no handler and a bad search",
      { onfilters: undefined, search: cast(5) },
      "filterHandlerMissing",
    ],
    [
      "a bad sort and a bad filter",
      {
        columns: [{ ...sortable, filter: cast({ kind: "range" }) }],
        sort: [{ id: "zzz", direction: "asc" }],
        onsort: vi.fn(),
      },
      "sortColumnUnknown",
    ],
    [
      "a bad filter and no handler",
      {
        columns: [column("name", "Name", { kind: "range" })],
        onfilters: undefined,
      },
      "filterInvalid",
    ],
    [
      "no handler and a bad applied filter",
      { onfilters: undefined, filters: cast([]) },
      "filterHandlerMissing",
    ],
    [
      "a bad applied filter and a bad search",
      { filters: cast([]), search: cast(5) },
      "filterStateInvalid",
    ],
    [
      "a bad search and a bad delay",
      { search: cast(5), searchDelay: -1 },
      "searchInvalid",
    ],
    [
      "a bad delay and a bad length",
      { searchDelay: -1, maxLength: 0 },
      "searchDelayInvalid",
    ],
  ])("with %s logs the first fault only", (_input, props, code) => {
    mount(props);
    expect(errors()).toHaveLength(1);
    expect(String(errors()[0])).toContain(`SvelteDT: ${code}:`);
  });
});

// @spec("FILT-39")
describe("FILT-39", () => {
  const leaks: [Props, keyof typeof TEXTS, string[], string?][] = [
    [
      {
        columns: [
          withStatus({
            options: [
              { value: "val-q8", label: "Secret-6" },
              { value: "val-q8", label: "Other" },
            ],
          }),
        ],
      },
      "filterInvalid",
      ["val-q8", "Secret-6"],
      "columns[0]",
    ],
    [
      {
        filters: {
          status: { kind: "categorical", selected: ["val-p3", "val-p3"] },
        },
      },
      "filterStateInvalid",
      ["val-p3"],
    ],
  ];
  // The code first, so the title names the row
  it.each(
    leaks.map(
      ([props, code, words, place]) => [code, props, words, place] as const,
    ),
  )(
    "holds no filter value in the alert or the console line: %s",
    (code, props, words, place) => {
      mount(props);
      const alerts = screen
        .getAllByRole("alert")
        .map((alert) => alert.textContent);
      expect(alerts).toEqual([FIXED]);
      expect(errors()).toEqual([line(code, place)]);
      for (const word of words)
        for (const text of [...alerts, ...errors()])
          expect(String(text)).not.toContain(word);
    },
  );
});
