import { fireEvent, render, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnswerProbe from "../../test/AnswerProbe.svelte";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableFilterState,
  DataTableProps,
} from "./types.ts";

interface Item {
  id: string;
  name: string;
}

// No marker: these are real-browser statements (site/browser/filter-dialog.spec.ts); these rows pin the dialog's markup
// in the simulated DOM, where unit tests and the mutation run can see it. The simulated DOM hides every popover and
// never opens one, so a row finds the dialog by its attribute and never by role or name.
const columns: DataTableColumn<Item>[] = [
  {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
    filter: { kind: "text" },
  },
  {
    id: "status",
    label: "Status",
    value: ({ row }) => row.name,
    filter: {
      kind: "categorical",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  },
];

function mount(extra: Partial<DataTableProps<Item>> = {}) {
  return render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Alpha" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    onfilters: () => undefined,
    ...extra,
  });
}

describe("FILT-02, the dialog of each filter button in the simulated DOM", () => {
  it("follows its button, which names it, as a popover dialog", () => {
    const table = mount();
    const dialogs = table.container.querySelectorAll("[popover]");
    expect(dialogs).toHaveLength(2);
    ["Name", "Status"].forEach((label, index) => {
      const button = within(table.container).getByRole("button", {
        name: `Filter ${label}`,
      });
      const dialog = dialogs[index];
      expect(button.nextElementSibling).toBe(dialog);
      expect(button.getAttribute("popovertarget")).toBe(dialog?.id);
      expect(dialog?.id).not.toBe("");
      expect(dialog?.getAttribute("popover")).toBe("auto");
      expect(dialog?.getAttribute("role")).toBe("dialog");
      expect(dialog?.getAttribute("aria-label")).toBe(`${label} filter`);
    });
    expect(dialogs[0]?.id).not.toBe(dialogs[1]?.id);
  });

  it("is named by the filterDialog word", () => {
    const table = mount({
      messages: { filterDialog: (label) => `Choose ${label}` },
    });
    expect(
      table.container.querySelector("[popover]")?.getAttribute("aria-label"),
    ).toBe("Choose Name");
  });
});

// What a browser sends just before it shows or hides a popover: the simulated DOM never does
async function toggle(
  table: { container: HTMLElement },
  index: number,
  to: string,
) {
  const dialog = table.container.querySelectorAll("[popover]")[index];
  if (!dialog) throw new Error(`no dialog ${index}`);
  dialog.dispatchEvent(
    Object.assign(new Event("beforetoggle"), { newState: to }),
  );
  await tick();
}
const fieldOf = (table: { container: HTMLElement }) =>
  table.container.querySelector<HTMLInputElement>(
    '[popover] input[type="search"]',
  );

describe("FILT-01, a text filter's field in the simulated DOM", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("exists only while the dialog is open", async () => {
    const table = mount();
    expect(fieldOf(table)).toBeNull();
    await toggle(table, 0, "open");
    expect(fieldOf(table)).not.toBeNull();
    await toggle(table, 0, "closed");
    expect(fieldOf(table)).toBeNull();
  });

  it("is labelled by the filterText word", async () => {
    const table = mount();
    await toggle(table, 0, "open");
    expect(within(table.container).getByLabelText("Filter Name text")).toBe(
      fieldOf(table),
    );
    const own = mount({ messages: { filterText: (label) => `Find ${label}` } });
    await toggle(own, 0, "open");
    expect(within(own.container).getByLabelText("Find Name")).toBe(
      fieldOf(own),
    );
  });

  it("emits the column's id and the typed text after the pause", async () => {
    const onfilters = vi.fn();
    const table = mount({ onfilters });
    await toggle(table, 0, "open");
    await fireEvent.input(fieldOf(table) as HTMLElement, {
      target: { value: "beta" },
    });
    await vi.advanceTimersByTimeAsync(399);
    expect(onfilters).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onfilters.mock.calls).toEqual([
      [{ name: { kind: "text", text: "beta" } }],
    ]);
  });

  it("shows the applied text of its own column only", async () => {
    const table = mount({
      filters: {
        status: { kind: "categorical", selected: ["active"] },
        name: { kind: "text", text: "beta" },
      },
    });
    await toggle(table, 0, "open");
    expect(fieldOf(table)?.value).toBe("beta");
  });

  it("is empty while its column has no applied text", async () => {
    const none = mount();
    await toggle(none, 0, "open");
    expect(fieldOf(none)?.value).toBe("");
  });

  it("emits at once with searchDelay 0", async () => {
    const onfilters = vi.fn();
    const table = mount({ onfilters, searchDelay: 0 });
    await toggle(table, 0, "open");
    await fireEvent.input(fieldOf(table) as HTMLElement, {
      target: { value: "a" },
    });
    expect(onfilters).toHaveBeenCalledTimes(1);
  });

  it("emits only on Enter with searchOnEnter", async () => {
    const onfilters = vi.fn();
    const table = mount({ onfilters, searchOnEnter: true });
    await toggle(table, 0, "open");
    const field = fieldOf(table) as HTMLElement;
    await fireEvent.input(field, { target: { value: "b" } });
    await vi.advanceTimersByTimeAsync(400);
    expect(onfilters).not.toHaveBeenCalled();
    await fireEvent.keyDown(field, { key: "Enter" });
    expect(onfilters).toHaveBeenCalledTimes(1);
  });

  it("refuses a text longer than the table's maxLength", async () => {
    const onfilters = vi.fn();
    const table = mount({ onfilters, maxLength: 1 });
    await toggle(table, 0, "open");
    await fireEvent.input(fieldOf(table) as HTMLElement, {
      target: { value: "ab" },
    });
    await vi.advanceTimersByTimeAsync(400);
    expect(onfilters).not.toHaveBeenCalled();
    // The same text within the limit is emitted: the refusal above is the limit's, not a field that never emits
    const roomy = mount({ onfilters, maxLength: 2 });
    await toggle(roomy, 0, "open");
    await fireEvent.input(fieldOf(roomy) as HTMLElement, {
      target: { value: "ab" },
    });
    await vi.advanceTimersByTimeAsync(400);
    expect(onfilters).toHaveBeenCalledTimes(1);
  });

  it("is not shown in a categorical column's dialog", async () => {
    const table = mount();
    await toggle(table, 1, "open");
    expect(fieldOf(table)).toBeNull();
    // The text column's dialog on the same table does gain its field
    await toggle(table, 0, "open");
    expect(fieldOf(table)).not.toBeNull();
  });
});

// @spec("FILT-66")
describe("FILT-66, the Enter that ends a composition in a text filter's field", () => {
  it.each([
    { engines: "Chromium and Firefox", mark: { isComposing: true } },
    { engines: "WebKit", mark: { keyCode: 229, isComposing: false } },
  ])(
    "applies nothing, and the next Enter applies ($engines)",
    async ({ mark }) => {
      const onfilters = vi.fn();
      const table = mount({ onfilters, searchOnEnter: true });
      await toggle(table, 0, "open");
      const field = fieldOf(table) as HTMLElement;
      for (const value of ["べ", "ベ", "ベー", "ベータ"])
        await fireEvent.input(field, { target: { value } });
      await fireEvent.keyDown(field, { key: "Enter", ...mark });
      expect(onfilters).not.toHaveBeenCalled();
      await fireEvent.keyDown(field, { key: "Enter" });
      expect(onfilters.mock.calls).toEqual([
        [{ name: { kind: "text", text: "ベータ" } }],
      ]);
    },
  );
});

// No marker: FILT-65 is a real-browser statement (site/browser/search.spec.ts); these rows pin the dialog's
// default-prevented Enter in the simulated DOM, where the mutation run can see it
describe("FILT-65, Enter on a checkbox of a filter dialog in the simulated DOM", () => {
  it.each([
    { key: "Enter", mark: {}, prevented: true },
    { key: "Enter", mark: { isComposing: true }, prevented: false },
    { key: "Enter", mark: { keyCode: 229 }, prevented: false },
    { key: " ", mark: {}, prevented: false },
  ])(
    "key $key with $mark: default prevented $prevented",
    async ({ key, mark, prevented }) => {
      const table = mount();
      await toggle(table, 1, "open");
      const box = within(table.container).getByLabelText("Active");
      expect(await fireEvent.keyDown(box, { key, ...mark })).toBe(!prevented);
    },
  );
});

describe("FILT-17, a categorical filter's checkboxes in the simulated DOM", () => {
  const boxes = (table: { container: HTMLElement }) =>
    [...table.container.querySelectorAll<HTMLInputElement>("[popover] input")]
      .filter((box) => box.type === "checkbox")
      .map((box) => [box.labels?.[0]?.textContent?.trim(), box.checked]);
  const withSelected = (...selected: string[]) => ({
    filters: { status: { kind: "categorical" as const, selected } },
  });

  it("are absent from a text column's dialog", async () => {
    const table = mount();
    await toggle(table, 0, "open");
    expect(boxes(table)).toEqual([]);
  });

  // A press on an unselected option checks it at once, while filters is unchanged (FILT-62)
  it("show a press on an unselected option at once", async () => {
    const table = mount(withSelected("inactive"));
    await toggle(table, 1, "open");
    const active = within(table.container).getByLabelText<HTMLInputElement>(
      "Active",
      { exact: true },
    );
    await fireEvent.click(active);
    expect(active.checked).toBe(true);
  });

  // The application answers inside `onfilters`, with no `flushSync`; only a reset of the box before the emit shows here
  it("show the selection an answer inside onfilters gives, not the press", async () => {
    const table = render(AnswerProbe, { answer: [] });
    await toggle(table, 0, "open");
    const active = within(table.container).getByLabelText<HTMLInputElement>(
      "Active",
      { exact: true },
    );
    await fireEvent.click(active);
    expect(active.checked).toBe(false);
  });
  // A checked box the answer keeps checked: the render writes no change, so only the reset shows it checked again
  it("show a pressed box checked when the answer inside onfilter keeps it selected", async () => {
    const table = render(AnswerProbe, { answer: ["inactive", "active"] });
    await toggle(table, 0, "open");
    const inactive = within(table.container).getByLabelText<HTMLInputElement>(
      "Inactive",
      { exact: true },
    );
    await fireEvent.click(inactive);
    expect(inactive.checked).toBe(true);
  });
});

describe("FILT-53, the option for no value in the simulated DOM", () => {
  it("is offered last under the emptyOption word and emits ''", async () => {
    const onfilters = vi.fn();
    const table = mount({
      onfilters,
      messages: { emptyOption: "None" },
      columns: [
        ...columns.slice(0, 1),
        {
          id: "status",
          label: "Status",
          value: ({ row }) => row.name,
          filter: {
            kind: "categorical",
            options: [
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ],
            emptyOption: true,
          },
        },
      ],
    });
    await toggle(table, 1, "open");
    const labels = [...table.container.querySelectorAll("[popover] label")];
    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      "Active",
      "Inactive",
      "None",
    ]);
    await fireEvent.click(
      within(table.container).getByLabelText("None", { exact: true }),
    );
    expect(onfilters.mock.calls).toEqual([
      [{ status: { kind: "categorical", selected: [""] } }],
    ]);
  });
});

describe("FILT-61, presses a categorical dialog waits on, in the simulated DOM", () => {
  // A step is a label to press, "reopen", or the selection `filters` becomes
  type Step = string | string[];
  const a = "active";
  const i = "inactive";
  // FILT-61's rows 3 to 8: rows 1 and 2 kill no mutant the others do not (the browser rows run all eight)
  const rows: { steps: Step[]; calls: string[][] }[] = [
    {
      steps: ["Active", "Inactive", [i, a], "Active"],
      calls: [[a, i], [a], []],
    },
    {
      steps: ["Active", "Inactive", [a], "Active"],
      calls: [[a, i], [a], []],
    },
    {
      steps: ["Active", "Inactive", [], "Inactive"],
      calls: [[a, i], [a], [i]],
    },
    { steps: ["Active", [i], "Inactive"], calls: [[a, i], [a]] },
    {
      steps: ["Active", "Inactive", [i, a], "reopen", "Inactive"],
      calls: [[a, i], [a], [a]],
    },
    {
      steps: ["Active", "Inactive", "Active", [a], "Inactive"],
      calls: [[a, i], [a], [], [i]],
    },
  ];
  const filters = (selected: string[]) => ({
    filters: { status: { kind: "categorical" as const, selected } },
  });

  it.each(rows.map((row, n) => ({ ...row, n: n + 3 })))(
    "row $n",
    async ({ steps, calls }) => {
      const onfilters = vi.fn();
      const table = mount({ onfilters, ...filters([i]) });
      await toggle(table, 1, "open");
      for (const step of steps)
        if (step === "reopen") {
          await toggle(table, 1, "closed");
          await toggle(table, 1, "open");
        } else if (typeof step === "string")
          await fireEvent.click(
            within(table.container).getByLabelText(step, { exact: true }),
          );
        else await table.rerender(filters(step));
      // A call that selects nothing has no entry for Status (FILT-70)
      expect(onfilters.mock.calls).toEqual(
        calls.map((selected) => [
          selected.length === 0
            ? {}
            : { status: { kind: "categorical", selected } },
        ]),
      );
    },
  );
});

// No marker: FILT-70's dialog rows are real-browser rows (site/browser/filter-dialog.spec.ts); these pin the record a
// dialog's change builds in the simulated DOM, where the mutation run can see it
describe("FILT-70, the record of a dialog's change in the simulated DOM", () => {
  const beta = { kind: "text" as const, text: "beta" };
  const active = { kind: "categorical" as const, selected: ["active"] };
  // The one call after `act` in the open dialog `index`, checked against the given filters, which it leaves as they were
  async function record(
    filters: Record<string, DataTableFilterState>,
    index: number,
    act: (table: ReturnType<typeof mount>) => Promise<unknown>,
    extra: Partial<DataTableProps<Item>> = {},
  ) {
    const before = structuredClone(filters);
    const onfilters = vi.fn();
    const table = mount({ onfilters, filters, searchDelay: 0, ...extra });
    await toggle(table, index, "open");
    await act(table);
    expect(onfilters).toHaveBeenCalledTimes(1);
    const next = onfilters.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(next).not.toBe(filters);
    expect(filters).toEqual(before);
    return next;
  }
  const type = (text: string) => (table: ReturnType<typeof mount>) =>
    fireEvent.input(fieldOf(table) as HTMLElement, { target: { value: text } });
  const press = (label: string) => (table: ReturnType<typeof mount>) =>
    fireEvent.click(
      within(table.container).getByLabelText(label, { exact: true }),
    );

  it("sets the typed text beside the other entries as given", async () => {
    const next = await record({ status: active }, 0, type("g"));
    expect(next).toEqual({ status: active, name: { kind: "text", text: "g" } });
    expect(next.status).toBe(active);
  });
  it.each(["", "  "])("gives an emptied text %j no key", async (emptied) => {
    const next = await record({ name: beta, status: active }, 0, type(emptied));
    expect(next).toEqual({ status: active });
    expect(Object.hasOwn(next, "name")).toBe(false);
  });
  it("gives an emptied selection no key", async () => {
    const next = await record(
      { name: beta, status: active },
      1,
      press("Active"),
    );
    expect(next).toEqual({ name: beta });
    expect(Object.hasOwn(next, "status")).toBe(false);
  });
  it.each(["__proto__", "constructor", "toString", "valueOf"])(
    "sets the typed text of the column id %s as an own key",
    async (id) => {
      const named = { ...columns[0], id } as DataTableColumn<Item>;
      const next = await record({ status: active }, 0, type("g"), {
        columns: [named, ...columns.slice(1)],
      });
      expect(Object.keys(next).sort()).toEqual([id, "status"].sort());
      expect(Object.getOwnPropertyDescriptor(next, id)?.value).toEqual({
        kind: "text",
        text: "g",
      });
    },
  );
});

describe("FILT-52 and FILT-18, the find field of a categorical dialog in the simulated DOM", () => {
  const greek =
    "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa".split(" ");
  // A table with Kind alone, whose options are k1 "Alpha" onward, `count` of them, the 11th "Inactive"
  const withKind = (
    count: number,
    extra: Partial<DataTableProps<Item>> = {},
    emptyOption = false,
  ) =>
    mount({
      columns: [
        {
          id: "kind",
          label: "Kind",
          value: ({ row }) => row.name,
          filter: {
            kind: "categorical",
            options: [...greek, "Inactive"]
              .slice(0, count)
              .map((label, index) => ({
                value: `k${String(index + 1)}`,
                label,
              })),
            emptyOption,
          },
        },
      ],
      ...extra,
    });
  const findOf = (table: { container: HTMLElement }) =>
    table.container.querySelector<HTMLInputElement>(
      '[popover] input[type="search"]',
    );
  const shown = (table: { container: HTMLElement }) =>
    [...table.container.querySelectorAll("[popover] label")].map((label) =>
      label.textContent.trim(),
    );
  async function type(table: { container: HTMLElement }, text: string) {
    const find = findOf(table);
    if (!find) throw new Error("no find field");
    await fireEvent.input(find, { target: { value: text } });
  }

  it.each([
    [10, false, false],
    [11, false, true],
    [10, true, true],
  ])(
    "%i options, emptyOption %s: a find field %s, named by findOptions, before the options",
    async (count, emptyOption, present) => {
      const table = withKind(count, {}, emptyOption);
      await toggle(table, 0, "open");
      const find = findOf(table);
      expect(find !== null).toBe(present);
      if (find)
        expect(table.container.querySelector("[popover] input")).toBe(find);
      if (find)
        expect(find.getAttribute("aria-label")).toBe("Find Kind options");
    },
  );

  it("is named by the findOptions word", async () => {
    const table = withKind(11, {
      messages: { findOptions: (label) => `Search ${label}` },
    });
    await toggle(table, 0, "open");
    expect(findOf(table)?.getAttribute("aria-label")).toBe("Search Kind");
  });

  it("narrows the options by label, ignoring case, and emits nothing", async () => {
    const onfilters = vi.fn();
    const table = withKind(11, { onfilters }, true);
    await toggle(table, 0, "open");
    await type(table, "ALP");
    expect(shown(table)).toEqual(["Alpha"]);
    await type(table, "inact");
    expect(shown(table)).toEqual(["Inactive"]);
    await type(table, "EMPT");
    expect(shown(table)).toEqual(["(empty)"]);
    // Within the label, not only at its start
    await type(table, "eta");
    expect(shown(table)).toEqual(["Beta", "Zeta", "Eta", "Theta"]);
    // By the label, not the value (k1 to k11)
    await type(table, "k");
    expect(shown(table)).toEqual(["Kappa"]);
    await type(table, "");
    expect(shown(table)).toEqual([...greek, "Inactive", "(empty)"]);
    expect(onfilters).not.toHaveBeenCalled();
  });

  // The dialog's status element, which holds the noOptions word (FILT-64)
  const status = (table: { container: HTMLElement }) =>
    table.container.querySelector('[popover] [role="status"]');

  it("says no option matches in a status element there before the text", async () => {
    const table = withKind(11);
    await toggle(table, 0, "open");
    const region = status(table);
    expect(region?.textContent.trim()).toBe("");
    await type(table, "a");
    expect(region?.textContent.trim()).toBe("");
    await type(table, "xyz");
    expect(shown(table)).toEqual([]);
    expect(status(table)).toBe(region);
    expect(region?.textContent.trim()).toBe("No options match.");
    await type(table, "");
    expect(status(table)).toBe(region);
    expect(region?.textContent.trim()).toBe("");
    const own = withKind(11, { messages: { noOptions: "Nothing." } });
    await toggle(own, 0, "open");
    await type(own, "xyz");
    expect(status(own)?.textContent.trim()).toBe("Nothing.");
  });

  it("has no status element without a find field", async () => {
    const table = withKind(10);
    await toggle(table, 0, "open");
    expect(status(table)).toBeNull();
  });

  it("leaves a press to build on every option, the hidden ones included", async () => {
    const onfilters = vi.fn();
    const table = withKind(11, {
      onfilters,
      filters: { kind: { kind: "categorical", selected: ["k1"] } },
    });
    await toggle(table, 0, "open");
    await type(table, "inact");
    await fireEvent.click(
      within(table.container).getByLabelText("Inactive", { exact: true }),
    );
    expect(onfilters.mock.calls).toEqual([
      [{ kind: { kind: "categorical", selected: ["k1", "k11"] } }],
    ]);
  });

  it("is empty again when the dialog opens again", async () => {
    const table = withKind(11);
    await toggle(table, 0, "open");
    await type(table, "inact");
    await toggle(table, 0, "closed");
    await toggle(table, 0, "open");
    expect(findOf(table)?.value).toBe("");
    expect(shown(table)).toHaveLength(11);
  });
});
