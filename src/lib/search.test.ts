import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CriteriaTable from "../../test/CriteriaTable.svelte";
import DataTable from "./DataTable.svelte";
import type { DataTableMessages, DataTableProps } from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
  name: string;
}

const rows: Item[] = [{ id: "r1", name: "Alpha" }];

// A table of the filter statements with the search given unless the test says otherwise
function props(extra: Partial<DataTableProps<Item>> = {}) {
  const all: DataTableProps<Item> = {
    rows,
    columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    onsearch: vi.fn(),
    ...extra,
  };
  return all;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Mounts the table at time 0 with the fake clock; `at` moves it to `ms` after the mount (the spec counts from the
// first key, keys taking no time)
function mount(extra: Partial<DataTableProps<Item>> = {}) {
  const onsearch = vi.fn();
  const { rerender } = render(DataTable<Item>, props({ onsearch, ...extra }));
  const field = screen.getByRole<HTMLInputElement>("searchbox");
  let now = 0;
  const keys = async (key: string, value: string) => {
    await fireEvent.keyDown(field, { key });
    await fireEvent.input(field, { target: { value } });
  };
  return {
    onsearch,
    field,
    // One key press and one input event for each character, appended to what the field holds
    type: async (text: string) => {
      for (const char of text) await keys(char, field.value + char);
    },
    backspace: () => keys("Backspace", field.value.slice(0, -1)),
    // The whole text as one input event, as a paste or a script sets it
    paste: (value: string) => fireEvent.input(field, { target: { value } }),
    enter: async () => {
      await fireEvent.keyDown(field, { key: "Enter" });
    },
    // The application's new `search`, the other props as they were
    setSearch: (search: string) =>
      rerender(props({ onsearch, ...extra, search })),
    async at(ms: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(ms - now);
      now = ms;
    },
  };
}

// @spec("FILT-40")
describe("FILT-40", () => {
  it("shows one field named Search with autocomplete off while onsearch is given", () => {
    render(DataTable<Item>, props());
    const fields = screen.getAllByRole("searchbox", { name: "Search" });
    expect(fields).toHaveLength(1);
    expect(fields[0]?.getAttribute("autocomplete")).toBe("off");
  });

  it("shows no field while onsearch is not given", () => {
    render(DataTable<Item>, props({ onsearch: undefined }));
    expect(screen.queryAllByRole("searchbox")).toEqual([]);
  });

  it("shows no field beside the alert of an invalid table", () => {
    render(DataTable<Item>, props({ columns: [] }));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryAllByRole("searchbox")).toEqual([]);
  });
});

// @spec("FILT-41")
describe("FILT-41", () => {
  it("emits once at 400 ms of typing pause, not at 399 ms", async () => {
    const table = mount();
    await table.type("beta");
    await table.at(399);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("restarts the pause at every key", async () => {
    const table = mount();
    await table.type("be");
    await table.at(300);
    await table.type("ta");
    await table.at(699);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.at(700);
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("emits at once on Enter and the pause then emits nothing more", async () => {
    const table = mount();
    await table.type("beta");
    await table.at(100);
    await table.enter();
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
    await table.at(600);
    expect(table.onsearch).toHaveBeenCalledTimes(1);
  });

  it("emits only on Enter under searchOnEnter", async () => {
    const table = mount({ searchOnEnter: true });
    await table.type("beta");
    await table.at(1000);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.enter();
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("emits at every key with searchDelay 0", async () => {
    const table = mount({ searchDelay: 0 });
    await table.type("be");
    expect(table.onsearch.mock.calls).toEqual([["b"], ["be"]]);
  });

  it("emits nothing for a text that equals the applied search after typing and Backspace", async () => {
    const table = mount({ search: "beta" });
    expect(table.field.value).toBe("beta");
    await table.type("x");
    await table.backspace();
    await table.at(400);
    expect(table.field.value).toBe("beta");
    expect(table.onsearch).not.toHaveBeenCalled();
  });

  it("emits nothing on Enter in the field of the applied search", async () => {
    const table = mount({ search: "beta" });
    expect(table.field.value).toBe("beta");
    await table.enter();
    expect(table.onsearch).not.toHaveBeenCalled();
  });
});

// @spec("FILT-44")
describe("FILT-44", () => {
  it("shows the applied search at the mount", () => {
    expect(mount({ search: "beta" }).field.value).toBe("beta");
  });

  it("takes a new search when nothing was typed", async () => {
    const table = mount({ search: "" });
    await table.setSearch("gamma");
    expect(table.field.value).toBe("gamma");
  });

  it("keeps the text it emitted while the search is unchanged", async () => {
    const table = mount();
    await table.type("x");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["x"]]);
    await table.at(450);
    expect(table.field.value).toBe("x");
  });

  it("takes the new search after the text was emitted", async () => {
    const table = mount();
    await table.type("x");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["x"]]);
    await table.at(500);
    await table.setSearch("gamma");
    expect(table.field.value).toBe("gamma");
  });

  it("takes a new search after typing that ended equal to the applied search", async () => {
    const table = mount({ search: "beta" });
    await table.type("x");
    await table.backspace();
    await table.at(400);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.setSearch("gamma");
    expect(table.field.value).toBe("gamma");
  });
});

// @spec("FILT-49")
describe("FILT-49", () => {
  it("keeps newer typing when the search changes to the text emitted before it", async () => {
    const table = mount();
    await table.type("mel");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["mel"]]);
    await table.at(450);
    await table.type("anoma");
    await table.at(500);
    await table.setSearch("mel");
    expect(table.field.value).toBe("melanoma");
    await table.at(850);
    expect(table.onsearch.mock.calls).toEqual([["mel"], ["melanoma"]]);
  });

  it("keeps a refused text and its message when the search changes", async () => {
    const table = mount({ search: "beta" });
    await table.paste("a\u0001");
    await table.at(400);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.setSearch("gamma");
    expect(table.field.value).toBe("a\u0001");
    expect(table.field.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("hidden character");
  });
});

// An application that sets `search` as each answer comes, or one compiled with experimental.async: the texts of the
// field come back late and one by one
describe("the applied search follows the field's own texts late", () => {
  it("keeps what was typed since, and takes a search from elsewhere", async () => {
    const table = mount({ searchDelay: 0 });
    await table.type("Ord");
    expect(table.onsearch.mock.calls).toEqual([["O"], ["Or"], ["Ord"]]);
    for (const late of ["O", "Or", "Ord"]) {
      await table.setSearch(late);
      expect(table.field.value).toBe("Ord");
    }
    await table.setSearch("Or");
    expect(table.field.value).toBe("Or");
  });

  it("takes a search from elsewhere while its own texts are not all back", async () => {
    const table = mount({ searchDelay: 0 });
    await table.type("Ord");
    await table.setSearch("O");
    await table.setSearch("gamma");
    expect(table.field.value).toBe("gamma");
    // The texts it still waited for are of no more account
    await table.setSearch("Or");
    expect(table.field.value).toBe("Or");
  });
});

describe('"Reset table" ends a search that waits', () => {
  it.each([
    ["a text whose pause still runs", "beta", 100],
    ["a refused text, with its message", "a\u0001", 500],
  ])("%s", async (_name, text, ms) => {
    const onreset = vi.fn();
    const table = mount(withFilter({ onreset, search: "" }));
    await table.paste(text);
    await table.at(ms);
    await fireEvent.click(screen.getByRole("button", { name: "Reset table" }));
    expect(onreset).toHaveBeenCalledTimes(1);
    expect(table.field.isConnected).toBe(true);
    expect(table.field.value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
    await table.at(2000);
    expect(table.onsearch).not.toHaveBeenCalled();
  });

  it("also where the applied search has outer spaces, as an address can bring them", async () => {
    const table = mount(withFilter({ onreset: vi.fn(), search: " red " }));
    await table.paste("blue");
    await fireEvent.click(screen.getByRole("button", { name: "Reset table" }));
    await table.at(2000);
    expect(table.onsearch).not.toHaveBeenCalled();
    expect(table.field.value).toBe(" red ");
  });
});

// @spec("FILT-57")
describe("FILT-57", () => {
  it("emits the typed text without its outer spaces", async () => {
    const table = mount();
    await table.type(" beta ");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("emits a pasted text without an outer tab", async () => {
    const table = mount();
    await table.paste("beta\t");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("emits nothing for a space after the applied search", async () => {
    const table = mount({ search: "beta" });
    await table.type(" ");
    await table.at(400);
    expect(table.onsearch).not.toHaveBeenCalled();
  });

  it("emits the empty text for a field that holds only a space", async () => {
    const table = mount({ search: "beta" });
    await table.paste(" ");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([[""]]);
  });

  it("emits the trimmed text on Enter", async () => {
    const table = mount();
    await table.type(" beta ");
    await table.at(100);
    await table.enter();
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });

  it("keeps the spaces inside and around a quoted phrase", async () => {
    const table = mount();
    await table.paste('" beta "');
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([['" beta "']]);
  });
});

// @spec("FILT-58")
describe("FILT-58", () => {
  it("keeps the typed spaces when search becomes the trimmed text", async () => {
    const table = mount();
    await table.type(" beta ");
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
    await table.at(500);
    await table.setSearch("beta");
    expect(table.field.value).toBe(" beta ");
    // Enter applies the field's text trimmed: equal to the search that reached the component, so no second call
    await table.enter();
    expect(table.onsearch.mock.calls).toEqual([["beta"]]);
  });
});

// @spec("FILT-42")
describe("FILT-42", () => {
  const refused: [string, string, Partial<DataTableProps<Item>>?][] = [
    ["a control character U+0001", "a\u0001"],
    ["a control character U+007F", "a\u007F"],
    ["an inner tab", "a\tb"],
    ["U+0085, which is a control character and not white space", "a\u0085"],
    ["256 characters", "x".repeat(256)],
    ["11 characters with maxLength 10", "x".repeat(11), { maxLength: 10 }],
    ["256 code points", "\u{1F600}".repeat(256)],
  ];

  it.each(refused)("emits nothing for %s", async (_name, text, extra) => {
    const table = mount(extra);
    await table.paste(text);
    await table.at(400);
    await table.enter();
    expect(table.onsearch).not.toHaveBeenCalled();
  });

  it("emits a text of exactly maxLength characters", async () => {
    const table = mount({ maxLength: 10 });
    await table.paste("x".repeat(10));
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["x".repeat(10)]]);
  });

  it("counts code points, not UTF-16 units", async () => {
    const table = mount();
    await table.paste("\u{1F600}".repeat(255));
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["\u{1F600}".repeat(255)]]);
  });

  it("judges the text without its outer white space", async () => {
    const table = mount();
    await table.paste(`${"x".repeat(255)} `);
    await table.at(400);
    expect(table.onsearch.mock.calls).toEqual([["x".repeat(255)]]);
  });
});

const HIDDEN =
  "The text contains a hidden character, often from pasted text. Clear the field and type the text again.";

// The texts of the elements the field's aria-describedby names
function described(field: HTMLElement): string[] {
  return (field.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? "");
}

// @spec("FILT-48")
describe("FILT-48", () => {
  it.each([
    ["a control character", "a\u0001", {}, [HIDDEN]],
    ["U+0085", "a\u0085", {}, [HIDDEN]],
    [
      "11 characters with maxLength 10",
      "x".repeat(11),
      { maxLength: 10 },
      ["Use at most 10 characters."],
    ],
    [
      "1001 characters with maxLength 1000, the grouping proved",
      "x".repeat(1001),
      { maxLength: 1000 },
      ["Use at most 1,000 characters."],
    ],
    [
      "a control character and 300 characters",
      `a\u0001${"x".repeat(300)}`,
      {},
      [HIDDEN, "Use at most 255 characters."],
    ],
  ] as const)(
    "marks %s invalid and describes it by one alert per condition",
    async (_name, text, extra, messages) => {
      const table = mount(extra);
      await table.paste(text);
      expect(table.field.getAttribute("aria-invalid")).toBe("true");
      expect(described(table.field)).toEqual(messages);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual(messages);
    },
  );

  it("marks nothing once Backspace leaves a text that is accepted", async () => {
    const table = mount();
    await table.paste("a\u0001");
    await table.backspace();
    expect(table.field.getAttribute("aria-invalid")).not.toBe("true");
    expect(described(table.field)).toEqual([]);
    expect(screen.queryAllByRole("alert")).toEqual([]);
  });

  it("emits the cleared text once Backspace leaves a text that is accepted", async () => {
    const table = mount();
    await table.paste("a\u0001");
    await table.at(400);
    expect(table.onsearch).not.toHaveBeenCalled();
    await table.backspace();
    await table.at(800);
    expect(table.onsearch.mock.calls).toEqual([["a"]]);
  });

  it("marks nothing for an outer tab, which is white space", async () => {
    const table = mount();
    await table.paste("a\u0009");
    expect(table.field.getAttribute("aria-invalid")).not.toBe("true");
    expect(screen.queryAllByRole("alert")).toEqual([]);
  });

  it("marks an applied search that the field would refuse", () => {
    const table = mount({ search: "a\u0001" });
    expect(table.field.getAttribute("aria-invalid")).toBe("true");
    expect(described(table.field)).toEqual([HIDDEN]);
  });
});

// @spec("FILT-43")
describe("FILT-43", () => {
  it.each([
    [true, ["Press Enter to apply."]],
    [false, []],
  ])(
    "with searchOnEnter %s the field is described by %j",
    (searchOnEnter, hint) => {
      const table = mount({ searchOnEnter });
      expect(described(table.field)).toEqual(hint);
      expect(!!screen.queryByText("Press Enter to apply.")).toBe(searchOnEnter);
    },
  );

  it("lists the hint before the message of a refused text", async () => {
    const table = mount({ searchOnEnter: true });
    await table.paste("a\u0001");
    expect(described(table.field)).toEqual(["Press Enter to apply.", HIDDEN]);
  });
});

// @spec("FILT-55")
describe("FILT-55", () => {
  // The four words of the search in another language, each shown by the statement of its row
  const foreign: Pick<
    DataTableMessages,
    "searchLabel" | "pressEnter" | "textHiddenCharacter" | "textTooLong"
  > = {
    searchLabel: "Suche",
    pressEnter: "Mit Enter anwenden.",
    textHiddenCharacter: "Der Text enthält ein verstecktes Zeichen.",
    textTooLong: (maxLength) => `Höchstens ${maxLength} Zeichen.`,
  };
  const english = ["Search", "Press Enter", "hidden character", "Use at most"];

  it.each([
    ["searchLabel", {}, "", []],
    ["pressEnter", { searchOnEnter: true }, "", ["Mit Enter anwenden."]],
    [
      "textHiddenCharacter",
      {},
      "a\u0001",
      ["Der Text enthält ein verstecktes Zeichen."],
    ],
    ["textTooLong", {}, "x".repeat(256), ["Höchstens 255 Zeichen."]],
  ] as const)("shows the given %s word", async (_key, extra, text, words) => {
    const table = mount({ ...extra, messages: foreign });
    if (text) await table.paste(text);
    expect(table.field.labels?.[0]?.textContent).toBe("Suche");
    expect(described(table.field)).toEqual(words);
    // Checks the visible text only (textContent); attribute values are covered by the label and describedby assertions
    for (const word of english)
      expect(document.body.textContent).not.toContain(word);
  });

  it("shows no placeholder in the search field by default (searchPlaceholder)", () => {
    const table = mount();
    expect(table.field.hasAttribute("placeholder")).toBe(false);
  });
});

// @spec("FILT-71")
describe("FILT-71", () => {
  // The simulated DOM hides a filter dialog and never opens one, so the test sends the dialog's beforetoggle and
  // finds its field by attribute (see filter-dialog.test.ts). The field exists only while the dialog is open (FILT-01)
  const open = async (container: HTMLElement) => {
    const dialog = container.querySelector("[popover]");
    if (!dialog) throw new Error("could not check: no dialog");
    dialog.dispatchEvent(
      Object.assign(new Event("beforetoggle"), { newState: "open" }),
    );
    await tick();
  };
  const filterField = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>('[popover] input[type="search"]');
  // A table with a text filter on Name; `text` is the message, left out when undefined
  const table = (text?: string) => ({
    columns: [
      {
        id: "name",
        label: "Name",
        value: ({ row }: { row: Item }) => row.name,
        filter: { kind: "text" as const },
      },
    ],
    onfilters: vi.fn(),
    ...(text === undefined
      ? {}
      : {
          messages: { searchPlaceholder: text } as Partial<DataTableMessages>,
        }),
  });

  it.each([
    ["not given", undefined, null],
    ["given", "Name, code or note", "Name, code or note"],
    ["blank", "  ", null],
  ] as const)(
    "%s: the search field's placeholder, none on the text filter's field",
    async (_case, text, expected) => {
      const { container } = render(DataTable<Item>, props(table(text)));
      const search = screen.getByRole<HTMLInputElement>("searchbox");
      expect(search.getAttribute("placeholder")).toBe(expected);
      await open(container);
      const filter = filterField(container);
      expect(filter, "could not check: no filter field").not.toBeNull();
      expect(filter?.hasAttribute("placeholder")).toBe(false);
    },
  );

  it('keeps the search field\'s accessible name "Search" beside the placeholder', () => {
    render(DataTable<Item>, props(table("Name, code or note")));
    const search = screen.getByRole<HTMLInputElement>("searchbox", {
      name: "Search",
    });
    expect(search.labels?.[0]?.textContent).toBe("Search");
  });
});

// A table with a text filter on Name, applied, and the handlers its filters need (FILT-32); `search` "beta"
const withFilter = (extra: Partial<DataTableProps<Item>> = {}) => ({
  columns: [
    {
      id: "name",
      label: "Name",
      value: ({ row }: { row: Item }) => row.name,
      filter: { kind: "text" as const },
    },
  ],
  filters: { name: { kind: "text" as const, text: "Gamma" } },
  onfilters: vi.fn(),
  search: "beta",
  ...extra,
});

// @spec("FILT-46")
describe("FILT-46", () => {
  it("leaves the field's text and calls only onfilters, with {}", async () => {
    const onfilters = vi.fn();
    const table = mount(withFilter({ onfilters }));
    await fireEvent.click(
      screen.getByRole("button", { name: "Clear column filters" }),
    );
    expect(onfilters.mock.calls).toEqual([[{}]]);
    expect(table.onsearch).not.toHaveBeenCalled();
    expect(table.field.value).toBe("beta");
  });
});

// @spec("FILT-54")
describe("FILT-54", () => {
  it("leaves the field's text until search changes", async () => {
    const onreset = vi.fn();
    const table = mount(withFilter({ onreset }));
    await fireEvent.click(screen.getByRole("button", { name: "Reset table" }));
    expect(onreset).toHaveBeenCalledTimes(1);
    expect(table.onsearch).not.toHaveBeenCalled();
    expect(table.field.value).toBe("beta");
    await table.setSearch("gamma");
    expect(table.field.value).toBe("gamma");
  });
});

// @spec("FILT-45")
describe("FILT-45", () => {
  it("puts the field after the actions and before the badges, the panels and the region", () => {
    const { container } = render(CriteriaTable, {
      rows: [{ id: "r1", name: "Alpha", code: "A-1", status: "", note: "" }],
      columns: [
        {
          id: "name",
          label: "Name",
          value: ({ row }: { row: Item }) => row.name,
          filter: { kind: "text" },
        },
      ],
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      filters: { name: { kind: "text", text: "Beta" } },
      onfilters: vi.fn(),
      onsearch: vi.fn(),
      withActions: true,
      withPanels: true,
    });
    // The controls up to the region, which holds the rows
    const names: string[] = [];
    for (const element of container.querySelectorAll(
      'button, input, [role="region"]',
    )) {
      if (element.matches('[role="region"]')) break;
      names.push(
        element.matches("input") ? "Search" : element.textContent.trim(),
      );
    }
    expect(names).toEqual([
      "Export",
      "Search",
      "Name: contains “Beta”",
      "Clear my criteria",
      "Clear column filters",
      "Apply search",
    ]);
  });
});

// The Enter that ends an input method's composition, as each engine marks its keydown
const marks = [
  { engines: "Chromium and Firefox", mark: { isComposing: true } },
  { engines: "WebKit", mark: { keyCode: 229, isComposing: false } },
];

// @spec("FILT-66")
describe("FILT-66", () => {
  // An input method composes "ベータ", one input event per change, the last at 0 ms; then Enter ends the composition
  async function compose(
    table: ReturnType<typeof mount>,
    mark: { isComposing?: boolean; keyCode?: number },
  ) {
    for (const value of ["べ", "ベ", "ベー", "ベータ"])
      await table.paste(value);
    // Left to the page: the input method takes it to confirm the characters
    expect(
      await fireEvent.keyDown(table.field, { key: "Enter", ...mark }),
    ).toBe(true);
  }

  it.each(marks)(
    "applies nothing under searchOnEnter ($engines)",
    async ({ mark }) => {
      const table = mount({ searchOnEnter: true });
      await compose(table, mark);
      await table.at(1000);
      expect(table.onsearch).not.toHaveBeenCalled();
    },
  );

  it.each(marks)(
    "applies on the next Enter under searchOnEnter ($engines)",
    async ({ mark }) => {
      const table = mount({ searchOnEnter: true });
      await compose(table, mark);
      await table.enter();
      expect(table.onsearch.mock.calls).toEqual([["ベータ"]]);
    },
  );

  it.each(marks)(
    "leaves the pause to apply the text ($engines)",
    async ({ mark }) => {
      const table = mount();
      await compose(table, mark);
      await table.at(100);
      expect(table.onsearch).not.toHaveBeenCalled();
      await table.at(400);
      expect(table.onsearch.mock.calls).toEqual([["ベータ"]]);
    },
  );
});

// No marker: FILT-65 is a real-browser statement (site/browser/search.spec.ts); this row pins its default-prevented
// Enter in the simulated DOM, where the mutation run can see it
describe("FILT-65 in the simulated DOM", () => {
  it("prevents the default of Enter in the search field, and of no other key", async () => {
    const table = mount();
    expect(await fireEvent.keyDown(table.field, { key: "Enter" })).toBe(false);
    expect(await fireEvent.keyDown(table.field, { key: "a" })).toBe(true);
  });
});

// The table's own state lives in its instance: a new mount starts from the props alone
describe("PRD-B2, the table's own state resets on remount", () => {
  it("drops unsent search text and its pause: the new mount shows the applied search and emits nothing", async () => {
    const onsearch = vi.fn();
    const first = render(DataTable<Item>, props({ onsearch, search: "al" }));
    await fireEvent.input(screen.getByRole("searchbox"), {
      target: { value: "alx" },
    });
    first.unmount();
    render(DataTable<Item>, props({ onsearch, search: "al" }));
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("al");
    await vi.advanceTimersByTimeAsync(1000);
    expect(onsearch).not.toHaveBeenCalled();
  });
});
