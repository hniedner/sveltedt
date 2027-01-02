import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import CriteriaTable from "../../test/CriteriaTable.svelte";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableMessages,
  DataTableProps,
} from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { HIDES_RESET, type TableFault } from "./faults.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
const errors = useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
  name: string;
  code: string;
  status: string;
  note: string;
}

const rows: Item[] = [
  { id: "r1", name: "Alpha", code: "A-1", status: "active", note: "" },
];

type Field = "name" | "code" | "status" | "note";
// The filter statements' columns (Name with a text filter, Status categorical, Note none), and a Code that is
// sortable and, beyond the spec, has a text filter
function column(
  id: Field,
  label: string,
  extra: Partial<DataTableColumn<Item>> = {},
): DataTableColumn<Item> {
  return { id, label, value: ({ row }) => row[id], ...extra };
}
const nameColumn = column("name", "Name", { filter: { kind: "text" } });
const statusColumn = column("status", "Status", {
  filter: {
    kind: "categorical",
    options: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
    ],
  },
});
const codeColumn = column("code", "Code", {
  sortable: ["asc", "desc"],
  filter: { kind: "text" },
});
const noteColumn = column("note", "Note");

// Every handler is passed, as the spec's examples do, and returned so a test reads its calls
function fixture(props: Partial<DataTableProps<Item>> = {}) {
  const handlers = {
    onfilters: vi.fn(),
    onsort: vi.fn(),
  };
  const all: DataTableProps<Item> = {
    rows,
    columns: [nameColumn, noteColumn],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...handlers,
    ...props,
  };
  return { all, handlers };
}
function mount(props: Partial<DataTableProps<Item>> = {}) {
  const { all, handlers } = fixture(props);
  return { ...render(DataTable<Item>, all), ...handlers };
}

const header = (name: string): HTMLElement =>
  screen.getByRole("columnheader", { name: new RegExp(name) });

// @spec("FILT-29")
describe("FILT-29", () => {
  it("shows one button named Filter Name in the Name header cell", () => {
    mount();
    expect(
      within(header("Name")).getAllByRole("button", { name: "Filter Name" }),
    ).toHaveLength(1);
  });

  it("shows the sort button and the filter button in the header cell of a sortable, filtered column", () => {
    mount({ columns: [codeColumn] });
    const cell = header("Code");
    expect(within(cell).getAllByRole("button", { name: "Code" })).toHaveLength(
      1,
    );
    expect(
      within(cell).getAllByRole("button", { name: "Filter Code" }),
    ).toHaveLength(1);
  });

  it("shows no button starting with Filter in the Note header cell", () => {
    mount();
    expect(
      within(header("Note")).queryAllByRole("button", { name: /^Filter/ }),
    ).toEqual([]);
  });
});

const BETA = "Name: contains “Beta”";
// The badge buttons: each is named "Clear filter <its words>"
const badgeButtons = (): HTMLElement[] =>
  screen.queryAllByRole("button", { name: /^Clear filter/ });

// @spec("FILT-08")
describe("FILT-08", () => {
  it("shows one button with the words visible and the same words in its name for an applied text", () => {
    mount({
      columns: [nameColumn, statusColumn],
      filters: { name: { kind: "text", text: "Beta" } },
    });
    const [badge, ...others] = badgeButtons();
    expect(others).toEqual([]);
    expect(badge?.textContent).toBe(BETA);
    expect(badge?.getAttribute("aria-label")).toBe(`Clear filter ${BETA}`);
  });

  it.each<[string, Partial<DataTableProps<Item>>]>([
    ["a text that is empty", { filters: { name: { kind: "text", text: "" } } }],
    [
      "a text that is one space",
      { filters: { name: { kind: "text", text: " " } } },
    ],
    [
      "an empty selection",
      {
        columns: [statusColumn],
        filters: { status: { kind: "categorical", selected: [] } },
      },
    ],
    [
      "a fault of filters (the alert of RND-05)",
      {
        filters: {
          name: { kind: "text", text: "Beta" },
          zzz: { kind: "text", text: "x" },
        },
      },
    ],
  ])("shows no badge for %s", (_row, props) => {
    mount(props);
    expect(badgeButtons()).toEqual([]);
  });
});

const CLEAR_ALL = "Clear column filters";
const clearAll = (): HTMLElement[] =>
  screen.queryAllByRole("button", { name: CLEAR_ALL });

// @spec("FILT-10")
describe("FILT-10", () => {
  it.each<[string, Partial<DataTableProps<Item>>, number]>([
    ["no filter", { filters: {} }, 0],
    [
      "a text that is empty",
      { filters: { name: { kind: "text", text: "" } } },
      0,
    ],
    [
      "an applied text",
      { filters: { name: { kind: "text", text: "Beta" } } },
      1,
    ],
    [
      "a fault of filters (the alert of RND-05)",
      {
        filters: {
          name: { kind: "text", text: "Beta" },
          zzz: { kind: "text", text: "x" },
        },
      },
      0,
    ],
  ])(
    "with %s shows the button as often as the row says",
    (_row, props, shown) => {
      mount(props);
      expect(clearAll()).toHaveLength(shown);
    },
  );
});

const RESET = "Reset table";
const resetButtons = (): HTMLElement[] =>
  screen.queryAllByRole("button", { name: RESET });

// @spec("FILT-30")
describe("FILT-30", () => {
  const sortableCode = column("code", "Code", { sortable: ["asc", "desc"] });
  it.each<[string, Partial<DataTableProps<Item>>, number]>([
    [
      "Code sortable, no filter, onreset given",
      { columns: [sortableCode], onreset: vi.fn() },
      1,
    ],
    [
      "Code sortable and Note neither sortable nor with a filter, onreset given",
      { columns: [sortableCode, noteColumn], onreset: vi.fn() },
      1,
    ],
    [
      "Name with a filter, none sortable, onreset given",
      { columns: [nameColumn], onreset: vi.fn() },
      1,
    ],
    ["Code sortable, onreset not given", { columns: [sortableCode] }, 0],
    [
      "neither sortable nor with a filter, onreset given",
      { columns: [noteColumn], onreset: vi.fn() },
      0,
    ],
  ])(
    "with %s shows the button as often as the row says",
    (_row, props, shown) => {
      mount(props);
      expect(resetButtons()).toHaveLength(shown);
    },
  );

  // The alert takes the search field away, so without the button the search that caused the fault could not be changed
  it("shows the button in a table with only a search while an alert shows, and not without one", async () => {
    const onreset = vi.fn();
    mount({
      columns: [noteColumn],
      onsearch: vi.fn(),
      onreset,
      rows: [rows[0], rows[0]],
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: RESET }));
    expect(onreset).toHaveBeenCalledOnce();
    cleanup();
    mount({ columns: [noteColumn], onsearch: vi.fn(), onreset });
    expect(resetButtons()).toHaveLength(0);
    cleanup();
    mount({ columns: [noteColumn], onreset, rows: [rows[0], rows[0]] });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(resetButtons()).toHaveLength(0);
  });

  // The table is not there yet when the button goes with the alert
  describe("in a table with only a search, the button that goes with the alert", () => {
    const search = { columns: [noteColumn], onsearch: vi.fn() };
    const mountFaulty = () =>
      mount({ ...search, onreset: vi.fn(), rows: [rows[0], rows[0]] });
    it("hands its focus to the table", async () => {
      const { rerender } = mountFaulty();
      screen.getByRole("button", { name: RESET }).focus();
      await rerender({ rows });
      await tick();
      expect(resetButtons()).toHaveLength(0);
      expect(document.activeElement).toBe(screen.getByRole("table"));
    });
    it("leaves focus where it is when the button did not hold it", async () => {
      const { rerender } = mountFaulty();
      await rerender({ rows });
      await tick();
      expect(document.activeElement).toBe(document.body);
    });
    it("leaves focus where the application put it in the meantime", async () => {
      const { rerender } = mountFaulty();
      const own = document.body.appendChild(document.createElement("button"));
      screen.getByRole("button", { name: RESET }).focus();
      const changed = rerender({ rows });
      own.focus();
      await changed;
      await tick();
      expect(document.activeElement).toBe(own);
      own.remove();
    });
  });

  // The class-hook statements: a cellClass that throws (THEME-56) keeps it, the columns having passed RND-05's checks
  it("shows the button beside the alert of a cellClass that throws", () => {
    mount({
      columns: [sortableCode],
      onreset: vi.fn(),
      cellClass: () => {
        throw new Error("boom");
      },
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(resetButtons()).toHaveLength(1);
  });

  // Every code not in HIDES_RESET, one input each, Code sortable and onreset given: the alert shows, its code is the one
  // logged, and "Reset table" stays. The type check refuses the list while a code is missing
  const sortOnly = (directions: ("asc" | "desc")[]) =>
    column("code", "Code", {
      sortable: directions as ["asc" | "desc", ...("asc" | "desc")[]],
    });
  const bad = <T>(value: unknown): T => value as T;
  const twoRows = [rows[0], { ...rows[0], id: "r2" }];
  type Kept = Exclude<TableFault, (typeof HIDES_RESET)[number]>;
  const kept: Record<Kept, Partial<DataTableProps<Item>>> = {
    statusUnknown: { status: bad("x") },
    rowsNotList: { rows: bad("x") },
    pageInfoInvalid: { pageInfo: { offset: -1, limit: 10, total: 1 } },
    rowIdEmpty: { getRowId: () => "" },
    rowIdDuplicate: { rows: twoRows, getRowId: () => "same" },
    rowIdUnreadable: {
      getRowId: () => {
        throw new Error("x");
      },
    },
    sortableInvalid: {
      columns: [sortableCode, column("note", "Note", { sortable: bad([]) })],
    },
    sortHandlerMissing: { onsort: undefined },
    sortInvalid: { sort: bad("x") },
    sortColumnUnknown: { sort: [{ id: "zzz", direction: "asc" }] },
    sortColumnNotSortable: {
      columns: [sortableCode, noteColumn],
      sort: [{ id: "note", direction: "asc" }],
    },
    sortDirectionNotAllowed: {
      columns: [sortOnly(["asc"])],
      sort: [{ id: "code", direction: "desc" }],
    },
    sortColumnDuplicate: {
      sort: [
        { id: "code", direction: "asc" },
        { id: "code", direction: "desc" },
      ],
    },
    filterInvalid: {
      columns: [
        sortableCode,
        column("name", "Name", { filter: bad({ kind: "x" }) }),
      ],
    },
    filterHandlerMissing: {
      columns: [sortableCode, nameColumn],
      onfilters: undefined,
    },
    filterStateInvalid: { filters: bad([]) },
    searchInvalid: { onsearch: vi.fn(), search: bad(5) },
    searchOptionsInvalid: {
      onsearch: vi.fn(),
      searchOptions: bad("x"),
      onsearchsettings: vi.fn(),
    },
    searchSettingsInvalid: { onsearch: vi.fn(), searchSettings: bad(5) },
    searchSettingsHandlerMissing: {
      onsearch: vi.fn(),
      searchOptions: [
        {
          id: "mode",
          label: "Match",
          choices: [
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ],
        },
      ],
    },
    searchDelayInvalid: { onsearch: vi.fn(), searchDelay: -1 },
    maxLengthInvalid: { onsearch: vi.fn(), maxLength: 0 },
    columnStateInvalid: {
      columnState: bad({ hidden: "x" }),
      oncolumnstate: vi.fn(),
    },
    selectionInvalid: { selection: bad(5) },
    detailInvalid: { detail: bad(5) },
    classInvalid: { columns: [{ ...sortableCode, class: bad(5) }] },
    alignInvalid: { columns: [{ ...sortableCode, align: bad("left") }] },
    footerInvalid: { columns: [{ ...sortableCode, footer: bad(5) }] },
    densityInvalid: { density: bad("dense") },
    variantInvalid: { striped: bad("yes") },
    stickyTopInvalid: { stickyHeader: true, stickyTop: -1 },
  };
  const keptFaults = [
    ...Object.entries(kept),
    // The entry-level check of the same code: a filter naming no column
    ["filterStateInvalid", { filters: { zzz: { kind: "text", text: "x" } } }],
  ] as const;
  it.each(keptFaults)(
    "keeps the button beside the alert of %s",
    (code, fault) => {
      mount({ columns: [sortableCode], onreset: vi.fn(), ...fault });
      expect(screen.getByRole("alert")).toBeTruthy();
      const written = errors();
      expect(written.length).toBeGreaterThan(0);
      for (const line of written)
        expect(line).toMatch(new RegExp(`^SvelteDT: ${code}\\b`));
      expect(resetButtons()).toHaveLength(1);
    },
  );

  it("shows no button while the alert is a fault of the columns, though onreset is given and a column is sortable", () => {
    mount({
      columns: [sortableCode, sortableCode],
      onreset: vi.fn(),
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(resetButtons()).toEqual([]);
  });
});

// @spec("FILT-33")
describe("FILT-33", () => {
  // The six words of FILT-33 in another language, each shown by the statement of its row
  const foreign: Pick<
    DataTableMessages,
    | "filterButton"
    | "badgeText"
    | "badgeOptions"
    | "clearFilter"
    | "clearFilters"
    | "reset"
  > = {
    filterButton: (label) => `${label} filtern`,
    badgeText: ({ label, text }) => `${label} enthält „${text}“`,
    badgeOptions: ({ label, options }) => `${label}: ${options.join(" oder ")}`,
    clearFilter: (words) => `Entfernen: ${words}`,
    clearFilters: "Spaltenfilter löschen",
    reset: "Tabelle zurücksetzen",
  };
  const english = [
    "Filter Name",
    "Filter Status",
    "contains",
    "Clear filter",
    "Clear column filters",
    "Reset table",
  ];
  // The page's text and its accessible names (aria-label values)
  const page = (): string =>
    [
      document.body.textContent,
      ...[...document.body.querySelectorAll("*")].flatMap((element) =>
        [...element.attributes].map((attribute) => attribute.value),
      ),
    ].join("\n");

  it.each([
    ["filterButton", "Name filtern", "FILT-29"],
    ["filterButton", "Status filtern", "FILT-29"],
    ["badgeText and clearFilter", "Entfernen: Name enthält „Beta“", "FILT-08"],
    ["badgeOptions", "Entfernen: Status: Active oder Inactive", "FILT-22"],
    ["clearFilters", "Spaltenfilter löschen", "FILT-10"],
    ["reset", "Tabelle zurücksetzen", "FILT-30"],
  ])("shows the given %s word as the name %s (%s)", (_key, name) => {
    mount({
      columns: [nameColumn, statusColumn],
      filters: {
        name: { kind: "text", text: "Beta" },
        status: { kind: "categorical", selected: ["active", "inactive"] },
      },
      onreset: vi.fn(),
      messages: foreign,
    });
    expect(screen.getByRole("button", { name }).isConnected).toBe(true);
    for (const word of english) expect(page()).not.toContain(word);
  });
});

// @spec("FILT-31")
describe("FILT-31", () => {
  // The buttons and the region in document order, up to the region: badges by their words, the rest by their text
  const order = (container: HTMLElement): string[] => {
    const found: string[] = [];
    for (const element of container.querySelectorAll(
      'button, [role="region"]',
    )) {
      if (element.getAttribute("role") === "region") {
        found.push("region");
        break;
      }
      found.push(element.textContent.trim());
    }
    return found;
  };
  const resettable = { onreset: vi.fn() };

  it.each<[string, Partial<DataTableProps<Item>>, string[]]>([
    [
      "Name's text and Status's selection",
      {
        columns: [nameColumn, statusColumn],
        filters: {
          name: { kind: "text", text: "Beta" },
          status: { kind: "categorical", selected: ["active"] },
        },
      },
      [BETA, "Status: Active", "Clear my criteria", CLEAR_ALL, RESET, "region"],
    ],
    [
      "no filter",
      { columns: [nameColumn], filters: {} },
      ["Clear my criteria", RESET, "region"],
    ],
    [
      "Status's entry first and Name's second",
      {
        columns: [nameColumn, statusColumn],
        filters: {
          status: { kind: "categorical", selected: ["active"] },
          name: { kind: "text", text: "Beta" },
        },
      },
      [BETA, "Status: Active", "Clear my criteria", CLEAR_ALL, RESET, "region"],
    ],
    [
      "a fault of filters (the alert of RND-05)",
      {
        columns: [nameColumn],
        filters: { zzz: { kind: "text", text: "x" } },
      },
      ["Clear my criteria", RESET],
    ],
    [
      "a fault of the columns (the alert of RND-05, no reset)",
      { columns: [nameColumn, nameColumn] },
      ["Clear my criteria"],
    ],
  ])(
    "with %s puts the controls in the order the row says",
    (_row, props, expected) => {
      const { container } = render(
        CriteriaTable,
        fixture({ ...props, ...resettable }).all,
      );
      expect(order(container)).toEqual(expected);
    },
  );

  // A column id every object inherits: only an own entry of `filters` is that column's filter
  describe.each(["constructor", "toString", "valueOf", "__proto__"])(
    "a text-filter column with the id %s",
    (id) => {
      const odd: DataTableColumn<Item> = {
        id,
        label: "Odd",
        value: () => "",
        filter: { kind: "text" },
      };
      const shown = (filters: DataTableProps<Item>["filters"]) =>
        order(
          render(
            CriteriaTable,
            fixture({ columns: [odd], filters, ...resettable }).all,
          ).container,
        );

      it("with filters {} shows no badge", () => {
        expect(shown({})).toEqual(["Clear my criteria", RESET, "region"]);
      });
      it("with an own entry for it shows its badge", () => {
        expect(shown({ [id]: { kind: "text", text: "Beta" } })).toEqual([
          "Odd: contains “Beta”",
          "Clear my criteria",
          CLEAR_ALL,
          RESET,
          "region",
        ]);
      });
    },
  );
});

// @spec("EXP-04")
describe("EXP-04", () => {
  // The buttons before the status region, by their text, then the status region
  const order = (container: HTMLElement): string[] => {
    const found: string[] = [];
    for (const element of container.querySelectorAll(
      'button, [role="status"]',
    )) {
      if (element.getAttribute("role") === "status")
        return [...found, "status"];
      found.push(element.textContent.trim());
    }
    return found;
  };
  const beta = { name: { kind: "text", text: "Beta" } } as const;
  const all = ["Export", BETA, "Clear my criteria", CLEAR_ALL, RESET];
  const panel = ["Apply search", "status"];

  it.each<[string, Partial<DataTableProps<Item>>, string[]]>([
    ["status 'ready', with rows", { filters: beta }, [...all, ...panel]],
    [
      "status 'ready', no rows",
      { rows: [], filters: {} },
      ["Export", "Clear my criteria", RESET, ...panel],
    ],
    [
      "status 'ready', with rows, busy true",
      { busy: true, filters: beta },
      [...all, ...panel],
    ],
    [
      "status 'loading'",
      { status: "loading", filters: beta },
      [...all, ...panel],
    ],
    [
      "status 'failed', onretry passed",
      { status: "failed", filters: beta, onretry: vi.fn() },
      [...all, ...panel],
    ],
    [
      "status 'stopped', onretry passed",
      { status: "stopped", filters: beta, onretry: vi.fn() },
      [...all, ...panel],
    ],
    [
      "the alert of RND-05",
      { filters: { zzz: { kind: "text", text: "x" } } },
      ["Export", "Clear my criteria", RESET, ...panel],
    ],
  ])(
    "in %s puts the panels after the toolbar and before the status region",
    (_row, props, expected) => {
      const { container } = render(CriteriaTable, {
        ...fixture({ ...props, onreset: vi.fn() }).all,
        withActions: true,
        withPanels: true,
      });
      expect(order(container)).toEqual(expected);
    },
  );
  // A plain JavaScript caller, or a conditional that yields null: each of the four snippets that take nothing renders
  // nothing for null, as for undefined
  it.each(["heading", "actions", "criteria", "panels"])(
    "renders nothing for %s null, the table as without it",
    (name) => {
      const { container } = render(DataTable<Item>, {
        ...fixture({ filters: beta, onreset: vi.fn() }).all,
        [name]: null,
      });
      expect(order(container)).toEqual([BETA, CLEAR_ALL, RESET, "status"]);
    },
  );
});

// @spec("EXP-06")
describe("EXP-06", () => {
  it("renders the panels by the same elements through the alert, a load, a failure, a busy and a stopped state and back", async () => {
    const beta = { name: { kind: "text", text: "Beta" } } as const;
    // Each step is the whole state of the example: a rerender merges into the props before it
    const props = (next: Partial<DataTableProps<Item>>) => ({
      ...fixture({
        filters: beta,
        onreset: vi.fn(),
        status: "ready",
        busy: false,
        onretry: undefined,
        ...next,
      }).all,
      withPanels: true,
    });
    const { rerender } = render(CriteriaTable, props({}));
    const panel = screen.getByRole("button", { name: "Apply search" });
    for (const next of [
      { filters: { zzz: { kind: "text", text: "x" } } },
      { status: "loading" },
      { status: "failed", onretry: vi.fn() },
      { busy: true },
      { status: "stopped", onretry: vi.fn() },
      { status: "ready" },
    ] as const) {
      await rerender(props(next));
      expect(screen.getByRole("button", { name: "Apply search" })).toBe(panel);
    }
  });
});

// @spec("FILT-26")
describe("FILT-26", () => {
  it("emits onreset once with no argument on a press, and calls neither onsort nor onfilters", async () => {
    const onreset = vi.fn();
    const { onsort, onfilters } = mount({
      columns: [codeColumn, nameColumn],
      sort: [{ id: "code", direction: "asc" }],
      filters: { name: { kind: "text", text: "Beta" } },
      onreset,
    });
    await fireEvent.click(screen.getByRole("button", { name: RESET }));
    expect(onreset.mock.calls).toEqual([[]]);
    expect(onsort).not.toHaveBeenCalled();
    expect(onfilters).not.toHaveBeenCalled();
  });
});

// The spec's applied filters of FILT-09, FILT-25 and FILT-70: Name's text and Status's selection
const beta = { kind: "text", text: "beta" } as const;
const active = { kind: "categorical", selected: ["active"] } as const;

// @spec("FILT-25")
describe("FILT-25", () => {
  it("emits onfilters once with {} on a press, and calls no other handler", async () => {
    const { onfilters, onsort } = mount({
      columns: [nameColumn, statusColumn],
      filters: { name: beta, status: active },
    });
    await fireEvent.click(screen.getByRole("button", { name: CLEAR_ALL }));
    // Strict: an entry `undefined` is not "no entry" (FILT-70)
    expect(onfilters.mock.calls).toStrictEqual([[{}]]);
    expect(onsort).not.toHaveBeenCalled();
  });
});

// @spec("FILT-09")
describe("FILT-09", () => {
  it.each([
    ["Name: contains “beta”", { status: active }],
    ["Status: Active", { name: beta }],
  ])(
    "emits onfilters once without the column of the badge %s, and calls no other handler",
    async (badge, next) => {
      const { onfilters, onsort } = mount({
        columns: [nameColumn, statusColumn],
        filters: { name: beta, status: active },
      });
      await fireEvent.click(
        screen.getByRole("button", { name: `Clear filter ${badge}` }),
      );
      // Strict: an entry `undefined` is not "no entry" (FILT-70)
      expect(onfilters.mock.calls).toStrictEqual([[next]]);
      expect(onsort).not.toHaveBeenCalled();
    },
  );
});

// @spec("FILT-70")
describe("FILT-70", () => {
  // The record of the one call, checked against the given filters: a new object, which leaves them as they were
  async function press(
    name: string,
    filters: DataTableProps<Item>["filters"],
    columns = [nameColumn, statusColumn],
  ) {
    const before = structuredClone(filters);
    const { onfilters } = mount({ columns, filters });
    await fireEvent.click(screen.getByRole("button", { name }));
    expect(onfilters).toHaveBeenCalledTimes(1);
    const record = onfilters.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(record).not.toBe(filters);
    expect(filters).toEqual(before);
    return record;
  }
  // The two press rows with plain ids, Name's text "beta" and Status's ['active'] given: the whole next record, a new
  // object, and the given filters unchanged
  it.each<[string, Record<string, unknown>]>([
    ["Clear filter Name: contains “beta”", { status: active }],
    ["Clear column filters", {}],
  ])("a press of %s emits the whole next record", async (name, next) => {
    const record = await press(name, { name: beta, status: active });
    expect(record).toEqual(next);
    expect(Object.hasOwn(record, "name")).toBe(false);
  });
  // A column id every object inherits stays an own key of the record, kept and removed (FILT-31)
  it.each(["__proto__", "constructor", "toString", "valueOf"])(
    "keeps the column id %s an own key on a press of another badge, and drops it on its own",
    async (id) => {
      const named: DataTableColumn<Item> = {
        id,
        label: "Name",
        value: ({ row }) => row.name,
        filter: { kind: "text" },
      };
      const filters = { [id]: beta, status: active };
      const kept = await press("Clear filter Status: Active", filters, [
        named,
        statusColumn,
      ]);
      expect(Object.keys(kept)).toEqual([id]);
      expect(Object.getOwnPropertyDescriptor(kept, id)?.value).toBe(beta);
      cleanup();
      const dropped = await press(
        "Clear filter Name: contains “beta”",
        filters,
        [named, statusColumn],
      );
      expect(dropped).toEqual({ status: active });
      expect(Object.hasOwn(dropped, id)).toBe(false);
    },
  );
});

// @spec("FILT-22")
describe("FILT-22", () => {
  const withEmptyOption = column("status", "Status", {
    filter: {
      kind: "categorical",
      emptyOption: true,
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  });
  it.each<[string, DataTableColumn<Item>, string[], string]>([
    [
      "in the options' order, not the selection's",
      statusColumn,
      ["inactive", "active"],
      "Status: Active, Inactive",
    ],
    [
      "with the empty option last",
      withEmptyOption,
      ["", "active"],
      "Status: Active, (empty)",
    ],
  ])("names the selected options by label %s", (_row, def, selected, text) => {
    mount({
      columns: [def],
      filters: { status: { kind: "categorical", selected } },
    });
    expect(badgeButtons().map((badge) => badge.textContent)).toEqual([text]);
  });

  it("names the empty option by the given emptyOption word", () => {
    mount({
      columns: [withEmptyOption],
      filters: { status: { kind: "categorical", selected: ["", "active"] } },
      messages: { emptyOption: "(leer)" },
    });
    expect(badgeButtons().map((badge) => badge.textContent)).toEqual([
      "Status: Active, (leer)",
    ]);
  });
});
