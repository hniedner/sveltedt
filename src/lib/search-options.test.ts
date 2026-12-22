import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableProps, DataTableSearchOption } from "./types.ts";

// The search options control of the table (#1737): one labelled select per declared option beside the global search
// field, the table's half of what the connection helper hands on as `table.searchOptions`, `table.searchSettings`
// and `table.onsearchsettings` (#1736). The helper's own rows are in connection/.

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
const errors = useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
  name: string;
}

// The three props of the control, written out so the file types before the table's own props name them
interface SearchControl {
  searchOptions?: readonly DataTableSearchOption[] | null;
  searchSettings?: Readonly<Record<string, string>> | null;
  onsearchsettings?: (next: Readonly<Record<string, string>>) => void;
}
type Props = DataTableProps<Item> & SearchControl;

const rows: Item[] = [
  { id: "r1", name: "Alpha" },
  { id: "r2", name: "Beta" },
];

const OPTIONS: readonly DataTableSearchOption[] = [
  {
    id: "match",
    label: "Match",
    choices: [
      { value: "exact", label: "Exact phrase" },
      { value: "any", label: "Any word" },
    ],
  },
  {
    id: "scope",
    label: "Look in",
    choices: [
      { value: "name", label: "Name only" },
      { value: "all", label: "All columns" },
    ],
  },
];

const bad = <T>(value: unknown): T => value as T;

// A table with the search, both options and settings that differ from the first choices, unless a test says otherwise
function props(extra: Partial<Props> = {}): Props {
  return {
    rows,
    columns: [
      {
        id: "name",
        label: "Name",
        value: ({ row }) => row.name,
        filter: { kind: "text" },
      },
    ],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    status: "ready",
    busy: false,
    onsearch: vi.fn(),
    onfilters: vi.fn(),
    searchOptions: OPTIONS,
    searchSettings: { match: "exact", scope: "name" },
    onsearchsettings: vi.fn(),
    ...extra,
  };
}

function mount(extra: Partial<Props> = {}) {
  const onsearchsettings = vi.fn<(next: Record<string, string>) => void>();
  const onsearch = vi.fn<(text: string) => void>();
  const first = props({ onsearchsettings, onsearch, ...extra });
  const view = render(DataTable<Item>, first);
  return {
    ...view,
    onsearchsettings,
    onsearch,
    // The application's props after the change: the others as they were
    change: (more: Partial<Props>) => view.rerender({ ...first, ...more }),
  };
}

const selects = (): HTMLSelectElement[] =>
  screen.queryAllByRole<HTMLSelectElement>("combobox");
const select = (name: string): HTMLSelectElement =>
  screen.getByRole<HTMLSelectElement>("combobox", { name });
const choose = (name: string, value: string) =>
  fireEvent.change(select(name), { target: { value } });

describe("the search options control", () => {
  describe("what it renders", () => {
    it("shows one select per option, named by its label, holding one option per choice in order", () => {
      mount();
      expect(selects().map((box) => box.labels?.[0]?.textContent)).toEqual([
        "Match",
        "Look in",
      ]);
      expect(
        [...select("Match").options].map((o) => [o.value, o.textContent]),
      ).toEqual([
        ["exact", "Exact phrase"],
        ["any", "Any word"],
      ]);
      expect(
        [...select("Look in").options].map((o) => [o.value, o.textContent]),
      ).toEqual([
        ["name", "Name only"],
        ["all", "All columns"],
      ]);
    });

    it("shows each select at its setting", () => {
      mount({ searchSettings: { match: "any", scope: "all" } });
      expect(select("Match").value).toBe("any");
      expect(select("Look in").value).toBe("all");
    });

    it("puts the selects after the field, its hint and its alerts", async () => {
      mount({ searchOnEnter: true });
      const field = screen.getByRole("searchbox");
      await fireEvent.input(field, { target: { value: "x".repeat(300) } });
      const alert = screen.getByRole("alert");
      const hint = document.getElementById(
        field.getAttribute("aria-describedby")?.split(" ")[0] ?? "",
      );
      expect(hint).not.toBeNull();
      const follows = (before: Element, after: Element): boolean =>
        Boolean(
          before.compareDocumentPosition(after) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        );
      for (const box of selects()) {
        expect(follows(field, box)).toBe(true);
        expect(follows(hint as Element, box)).toBe(true);
        expect(follows(alert, box)).toBe(true);
      }
      expect(selects()).toHaveLength(2);
    });

    it("keeps the selects while the field shows its text-too-long alert", async () => {
      mount({ maxLength: 10 });
      await fireEvent.input(screen.getByRole("searchbox"), {
        target: { value: "x".repeat(11) },
      });
      expect(screen.getByRole("alert").textContent).toContain("at most 10");
      expect(selects()).toHaveLength(2);
    });

    // jsdom never opens a popover; the dialog's content is made on the event a browser sends before it shows it
    // (filter-dialog.test.ts)
    it("shows none in a column's filter dialog once open, only the one set beside the search field", async () => {
      const { container } = mount();
      const dialog = container.querySelector('[popover][role="dialog"]');
      dialog?.dispatchEvent(
        Object.assign(new Event("beforetoggle"), { newState: "open" }),
      );
      await tick();
      expect(dialog?.querySelectorAll('input[type="search"]')).toHaveLength(1);
      expect(dialog?.querySelectorAll("select")).toHaveLength(0);
      expect(container.querySelectorAll("select")).toHaveLength(2);
    });

    it("shows none where the search field is not shown: no onsearch", () => {
      mount({ onsearch: undefined });
      expect(screen.queryByRole("searchbox")).toBeNull();
      expect(selects()).toEqual([]);
    });

    it("shows none in a table that is in a fault state, only its alert", () => {
      mount({ columns: [] });
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(selects()).toEqual([]);
    });
  });

  describe("choosing a value", () => {
    it("calls onsearchsettings once with the whole next record, and shows the prop's value again until the application passes it", async () => {
      const table = mount();
      await choose("Look in", "all");
      expect(table.onsearchsettings.mock.calls).toEqual([
        [{ match: "exact", scope: "all" }],
      ]);
      expect(select("Look in").value).toBe("name");
      await table.change({ searchSettings: { match: "exact", scope: "all" } });
      expect(select("Look in").value).toBe("all");
      expect(table.onsearchsettings).toHaveBeenCalledTimes(1);
    });

    it("keeps focus on the select through the change and the application's answer", async () => {
      const table = mount();
      const box = select("Match");
      box.focus();
      await choose("Match", "any");
      expect(document.activeElement).toBe(box);
      await table.change({
        searchSettings: { match: "any", scope: "name" },
        busy: true,
        status: "loading",
      });
      expect(document.activeElement).toBe(select("Match"));
    });
  });

  describe("reading the settings", () => {
    it("ignores an entry that names no option", async () => {
      const table = mount({
        searchSettings: { match: "any", scope: "name", ghost: "x" },
      });
      expect(errors()).toEqual([]);
      expect(selects()).toHaveLength(2);
      expect(select("Match").value).toBe("any");
      await choose("Look in", "all");
      expect(table.onsearchsettings).toHaveBeenCalledTimes(1);
      expect(table.onsearchsettings.mock.calls[0]?.[0]).toMatchObject({
        match: "any",
        scope: "all",
      });
    });

    it.each<[string, Partial<Props>]>([
      [
        "a value that is no choice of its option",
        { searchSettings: { match: "fuzzy", scope: "name" } },
      ],
      [
        "an option left out of the record",
        { searchSettings: { scope: "name" } },
      ],
      ["null settings", { searchSettings: null }],
      ["no settings", { searchSettings: undefined }],
    ])("shows the first choice of an option given %s", (_name, extra) => {
      mount(extra);
      expect(errors()).toEqual([]);
      expect(select("Match").value).toBe("exact");
    });
  });

  describe("invalid input", () => {
    const duplicate = [OPTIONS[0], OPTIONS[0]];
    const oneChoice = [
      { id: "match", label: "Match", choices: [{ value: "a", label: "A" }] },
    ];
    const repeatedValue = [
      {
        id: "match",
        label: "Match",
        choices: [
          { value: "a", label: "A" },
          { value: "a", label: "Also A" },
        ],
      },
    ];
    const blankLabel = [{ ...OPTIONS[0], label: "   " }];
    // The fault line of RND-17: the code and its development text
    const OPTIONS_LINE =
      "SvelteDT: searchOptionsInvalid: The search options are not valid.";
    const SETTINGS_LINE =
      "SvelteDT: searchSettingsInvalid: The applied search settings are not valid.";
    const faults: [string, Partial<Props>, string][] = [
      [
        "options that are not a list",
        { searchOptions: bad("x") },
        OPTIONS_LINE,
      ],
      ["a repeated option id", { searchOptions: duplicate }, OPTIONS_LINE],
      ["an option with one choice", { searchOptions: oneChoice }, OPTIONS_LINE],
      [
        "a repeated choice value",
        { searchOptions: repeatedValue },
        OPTIONS_LINE,
      ],
      ["a blank option label", { searchOptions: blankLabel }, OPTIONS_LINE],
      [
        "settings that are a list",
        { searchSettings: bad(["exact"]) },
        SETTINGS_LINE,
      ],
      [
        "settings that are a text",
        { searchSettings: bad("exact") },
        SETTINGS_LINE,
      ],
      [
        "a setting that is no text",
        { searchSettings: bad({ match: 1 }) },
        SETTINGS_LINE,
      ],
      [
        "searchOptions without onsearchsettings",
        { onsearchsettings: undefined },
        "SvelteDT: searchSettingsHandlerMissing: Search options are given without onsearchsettings.",
      ],
    ];

    it.each(faults)(
      "shows the invalid-input alert, no select and the field's own fault line for %s, and keeps Reset table",
      (_name, fault, faultLine) => {
        const onreset = vi.fn();
        // The helper's own `onsearchsettings` is dropped by the fault row that names it, so build without the default
        const first = props({ onreset, ...fault });
        render(DataTable<Item>, first);
        expect(
          screen.getAllByRole("alert").map((alert) => alert.textContent),
        ).toEqual(["This table cannot be shown."]);
        expect(selects()).toEqual([]);
        expect(screen.queryByRole("searchbox")).toBeNull();
        expect(errors()).toEqual([faultLine]);
        expect(
          screen.getAllByRole("button", { name: "Reset table" }),
        ).toHaveLength(1);
      },
    );

    it("is no fault for valid options with every handler given", () => {
      mount();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(errors()).toEqual([]);
    });

    it("is no fault for an empty list of options without onsearchsettings, and shows no select", () => {
      mount({ searchOptions: [], onsearchsettings: undefined });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(errors()).toEqual([]);
      expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    });
  });

  describe("without searchOptions", () => {
    // The id the part draws for itself differs per mount, so the markup is compared without ids and what names them (the skip link included)
    const markup = (container: HTMLElement): string =>
      container.innerHTML
        .replaceAll("<!---->", "")
        .replace(
          /\s(id|for|href|popovertarget|aria-describedby|aria-labelledby|aria-controls)="[^"]*"/g,
          "",
        );
    const plain = (extra: Partial<Props> = {}) =>
      props({
        searchOptions: undefined,
        searchSettings: undefined,
        onsearchsettings: undefined,
        ...extra,
      });

    it.each<[string, Partial<Props>]>([
      ["searchOptions null", { searchOptions: null }],
      [
        "settings and a handler but no options",
        { searchSettings: { match: "any" }, onsearchsettings: vi.fn() },
      ],
    ])("renders the same markup with %s as with none given", (_name, extra) => {
      const base = render(DataTable<Item>, plain());
      const without = markup(base.container);
      base.unmount();
      const other = render(DataTable<Item>, plain(extra));
      expect(selects()).toEqual([]);
      expect(markup(other.container)).toBe(without);
      expect(errors()).toEqual([]);
    });
  });

  describe("the live count (A11Y-05)", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });
    const said = (): string =>
      document
        .querySelector('[aria-live="polite"]:not([role])')
        ?.textContent.trim() ?? "";

    it("empties at a settings change that returns the same two rows and speaks the count 400 ms later", async () => {
      const table = mount();
      expect(said()).toBe("2 rows displayed");
      await table.change({ searchSettings: { match: "any", scope: "name" } });
      expect(said()).toBe("");
      await vi.advanceTimersByTimeAsync(399);
      expect(said()).toBe("");
      await vi.advanceTimersByTimeAsync(1);
      expect(said()).toBe("2 rows displayed");
    });

    it("does not start the count again for settings equal in value, whatever the record object", async () => {
      const table = mount();
      await table.change({ searchSettings: { scope: "name", match: "exact" } });
      expect(said()).toBe("2 rows displayed");
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("search text typed and not yet applied", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });
    const field = (): HTMLInputElement =>
      screen.getByRole<HTMLInputElement>("searchbox");

    it("stays pending under searchOnEnter when a setting changes, and goes out on Enter", async () => {
      const table = mount({ searchOnEnter: true });
      await fireEvent.input(field(), { target: { value: "be" } });
      await choose("Look in", "all");
      expect(table.onsearchsettings).toHaveBeenCalledTimes(1);
      await table.change({ searchSettings: { match: "exact", scope: "all" } });
      expect(field().value).toBe("be");
      expect(table.onsearch).not.toHaveBeenCalled();
      await fireEvent.keyDown(field(), { key: "Enter" });
      expect(table.onsearch.mock.calls).toEqual([["be"]]);
    });

    it("stays pending inside searchDelay when a setting changes, and goes out once when the delay ends", async () => {
      const table = mount();
      await fireEvent.input(field(), { target: { value: "be" } });
      await vi.advanceTimersByTimeAsync(100);
      await choose("Look in", "all");
      await table.change({ searchSettings: { match: "exact", scope: "all" } });
      expect(field().value).toBe("be");
      await vi.advanceTimersByTimeAsync(299);
      expect(table.onsearch).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(table.onsearch.mock.calls).toEqual([["be"]]);
    });
  });
});
