import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { inProduction, useConsoleErrors } from "../../test/console-spy.ts";
import Pagination from "./Pagination.svelte";
import type { PaginationMessages, PaginationProps } from "./types.ts";

const errors = useConsoleErrors({ faultsOnly: true });

// Mounts the pager over `offset 0, limit 10, total 95`, labelled "Pages of orders", with handlers that record their
// calls and pass nothing back
function mount(props: Partial<PaginationProps> = {}) {
  const onpage = vi.fn<(offset: number) => void>();
  const onsize = vi.fn<(size: number) => void>();
  const view = render(Pagination, {
    offset: 0,
    limit: 10,
    total: 95,
    label: "Pages of orders",
    onpage,
    onsize,
    ...props,
  });
  return { ...view, onpage, onsize };
}

const nav = (): HTMLElement =>
  screen.getByRole("navigation", { name: "Pages of orders" });
const button = (name: string): HTMLElement =>
  within(nav()).getByRole("button", { name });
const pageButtons = (): HTMLElement[] =>
  within(nav()).queryAllByRole("button", { name: /^Page / });

// The number row as the spec writes it: "1 … 6 7 8 9 10", each number the visible text of its button, each gap an
// aria-hidden "…" outside any button
function places(): string {
  return [...nav().querySelectorAll("button, [aria-hidden='true']")]
    .filter((element) =>
      element.tagName === "BUTTON"
        ? /^Page /.test(element.getAttribute("aria-label") ?? "")
        : element.textContent === "…" && element.closest("button") === null,
    )
    .map((element) => element.textContent.trim())
    .join(" ");
}

const current = (): string[] =>
  [...nav().querySelectorAll("[aria-current]")].map(
    (element) =>
      `${element.getAttribute("aria-label")}=${element.getAttribute("aria-current")}`,
  );

const follows = (earlier: Element, later: Element): boolean =>
  Boolean(
    earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

// The pager's text and accessible names, for the "no NaN, no Infinity, no Page 0" checks
function pagerWords(): string {
  return [
    nav().textContent,
    ...[...nav().querySelectorAll("[aria-label]")].map(
      (element) => element.getAttribute("aria-label") ?? "",
    ),
  ].join("\n");
}

function expectNoBrokenNumber(): void {
  const words = pagerWords();
  for (const bad of ["NaN", "Infinity", "Page 0"])
    expect(words).not.toContain(bad);
}

// The element whose text is exactly the information line, spaces as written (testing-library's default matcher
// collapses white space)
const lineElement = (line: string): HTMLElement =>
  within(nav()).getByText(line, { normalizer: (text) => text });
const hasNote = (): boolean => nav().textContent.includes("filtered from");

const STEPS = ["First page", "Previous page", "Next page", "Last page"];

// @spec("PAGE-09")
describe("PAGE-09", () => {
  it("is exactly one nav element named by its label", () => {
    mount();
    const navs = screen.getAllByRole("navigation");
    expect(navs).toHaveLength(1);
    expect(navs[0]).toBe(nav());
    expect(navs[0]?.tagName).toBe("NAV");
  });
});

// @spec("PAGE-10")
describe("PAGE-10", () => {
  it("orders the select, First, Previous, the numbers, Next and Last", () => {
    mount({ offset: 100, limit: 10, total: 200, sizes: [10, 25] });
    const select = within(nav()).getByRole("combobox");
    const [first, previous, next, last] = STEPS.map(button);
    expect(follows(select, first)).toBe(true);
    expect(follows(first, previous)).toBe(true);
    const numbers = pageButtons();
    expect(numbers.length).toBeGreaterThan(0);
    for (const number of numbers) {
      expect(follows(previous, number)).toBe(true);
      expect(follows(number, next)).toBe(true);
    }
    expect(follows(next, last)).toBe(true);
  });
});

// @spec("PAGE-01")
describe("PAGE-01", () => {
  it.each([
    ["First page", 0],
    ["Previous page", 10],
    ["Next page", 30],
    ["Last page", 90],
    ["Page 5", 40],
    ["Page 10", 90],
  ])(
    "with offset 20, limit 10, total 95, a press on %s emits %i once",
    async (name, offset) => {
      const { onpage, onsize } = mount({ offset: 20 });
      expect(places()).toBe("1 2 3 4 5 … 10");
      await fireEvent.click(button(name));
      expect(onpage.mock.calls).toEqual([[offset]]);
      expect(onsize).not.toHaveBeenCalled();
    },
  );
});

// @spec("PAGE-02")
describe("PAGE-02", () => {
  it.each([
    [1, 1, "1"],
    [7, 1, "1 2 3 4 5 6 7"],
    [7, 4, "1 2 3 4 5 6 7"],
    [7, 7, "1 2 3 4 5 6 7"],
    [8, 1, "1 2 3 4 5 … 8"],
    [8, 4, "1 2 3 4 5 … 8"],
    [8, 5, "1 … 4 5 6 7 8"],
    [8, 8, "1 … 4 5 6 7 8"],
    [20, 11, "1 … 10 11 12 … 20"],
  ])("with %i pages and page %i current shows %s", (pages, page, shown) => {
    mount({ offset: (page - 1) * 10, limit: 10, total: pages * 10 });
    expect(places()).toBe(shown);
    expect(current()).toEqual([`Page ${page}=page`]);
  });
});

// @spec("PAGE-11")
describe("PAGE-11", () => {
  it("draws each gap as an aria-hidden … outside any button", () => {
    mount({ offset: 100, limit: 10, total: 200 });
    const marks = within(nav()).getAllByText("…");
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark.getAttribute("aria-hidden")).toBe("true");
      expect(mark.closest("button")).toBeNull();
    }
  });
});

// @spec("PAGE-17")
describe("PAGE-17", () => {
  it.each([
    [1, "1"],
    [25, "1"],
    [26, "1 2"],
    [9007199254740991, "1 2 3 4 5 … 360,287,970,189,640"],
  ])("with offset 0, limit 25, total %i shows %s", (total, shown) => {
    mount({ offset: 0, limit: 25, total });
    expect(places()).toBe(shown);
    expectNoBrokenNumber();
  });
});

// @spec("PAGE-18")
describe("PAGE-18", () => {
  it.each([
    [26, 25],
    [50, 25],
    [51, 50],
    [9007199254740991, 9007199254740975],
  ])(
    "with offset 0, limit 25, total %i, Last page emits %i",
    async (total, offset) => {
      const { onpage } = mount({ offset: 0, limit: 25, total });
      await fireEvent.click(button("Last page"));
      expect(onpage.mock.calls).toEqual([[offset]]);
    },
  );
});

// @spec("PAGE-25")
describe("PAGE-25", () => {
  it.each([
    [100, 95, "1 … 6 7 8 9 10"],
    [90, 90, "1 … 5 6 7 8 9"],
    [95, 95, "1 … 6 7 8 9 10"],
    [25, 0, "1"],
  ])(
    "with offset %i at or past total %i shows %s and no current page",
    (offset, total, shown) => {
      mount({ offset, limit: 10, total });
      expect(places()).toBe(shown);
      expect(current()).toEqual([]);
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
});

// @spec("PAGE-26")
describe("PAGE-26", () => {
  it.each([
    [100, 95, 90],
    [200, 95, 90],
    [25, 0, 0],
  ])(
    "with offset %i past total %i, Previous page emits %i",
    async (offset, total, previous) => {
      const { onpage } = mount({ offset, limit: 10, total });
      expect(button("Next page").getAttribute("aria-disabled")).toBe("true");
      expect(button("Last page").getAttribute("aria-disabled")).toBe("true");
      await fireEvent.click(button("Previous page"));
      expect(onpage.mock.calls).toEqual([[previous]]);
    },
  );
});

// @spec("PAGE-27")
describe("PAGE-27", () => {
  it.each<[number, number, number, number, string | null, string, number]>([
    [25, 10, 95, 3, "1 2 3 4 5 … 10", "First page", 0],
    // The rows right before and after those shown, none left out and none shown again, as DataTables steps
    [25, 10, 95, 3, null, "Previous page", 15],
    [25, 10, 95, 3, null, "Next page", 35],
    [25, 10, 95, 3, null, "Last page", 90],
    [25, 10, 95, 3, null, "Page 5", 40],
    [25, 10, 95, 3, null, "Page 3", 20],
    [25, 50, 95, 1, "1 2", "First page", 0],
    [25, 50, 95, 1, null, "Previous page", 0],
    [25, 50, 95, 1, null, "Next page", 75],
    [25, 50, 95, 1, null, "Last page", 50],
    [91, 10, 95, 10, "1 … 6 7 8 9 10", "Previous page", 81],
    [90, 10, 95, 10, null, "Previous page", 80],
    [84, 10, 95, 9, "1 … 6 7 8 9 10", "Next page", 94],
    [91, 10, 95, 10, null, "Page 10", 90],
  ])(
    "with offset %i, limit %i, total %i (page %i, %s), a press on %s emits %i",
    async (offset, limit, total, page, shown, name, emitted) => {
      const { onpage } = mount({ offset, limit, total });
      expect(current()).toEqual([`Page ${page}=page`]);
      if (shown !== null) expect(places()).toBe(shown);
      await fireEvent.click(button(name));
      expect(onpage.mock.calls).toEqual([[emitted]]);
    },
  );
});

// @spec("PAGE-04")
describe("PAGE-04", () => {
  it("marks Page 2 and nothing else with aria-current", () => {
    mount({ offset: 25, limit: 25, total: 130 });
    expect(button("Page 2").getAttribute("aria-current")).toBe("page");
    expect(current()).toEqual(["Page 2=page"]);
  });
});

// @spec("PAGE-12")
describe("PAGE-12", () => {
  it("emits nothing for a press on the current page at its own offset", async () => {
    const { onpage, onsize } = mount({ offset: 25, limit: 25, total: 130 });
    await fireEvent.click(button("Page 2"));
    expect(onpage).not.toHaveBeenCalled();
    expect(onsize).not.toHaveBeenCalled();
  });
});

// @spec("PAGE-05")
describe("PAGE-05", () => {
  it.each<[Partial<PaginationProps>, string[]]>([
    [{ offset: 0 }, ["First page", "Previous page"]],
    [{ offset: 90 }, ["Next page", "Last page"]],
    [{ offset: 80, total: 90 }, ["Next page", "Last page"]],
    [{ offset: 40 }, []],
    [{ offset: 0, total: 7 }, STEPS],
    [{ offset: 0, total: 0 }, STEPS],
    [{ offset: 100 }, ["Next page", "Last page"]],
    [{ offset: 25, limit: 50 }, []],
    [{ offset: 91 }, ["Next page", "Last page"]],
    [{ offset: 84 }, []],
    // The last row is shown, so there is nothing after it
    [{ offset: 85 }, ["Next page", "Last page"]],
  ])("with %j marks exactly %j aria-disabled", (props, disabled) => {
    mount(props);
    expect(
      STEPS.filter(
        (name) => button(name).getAttribute("aria-disabled") === "true",
      ),
    ).toEqual(disabled);
    for (const name of STEPS)
      expect(button(name).hasAttribute("disabled")).toBe(false);
  });
});

// @spec("PAGE-13")
describe("PAGE-13", () => {
  it.each([
    [0, ["First page", "Previous page"]],
    [90, ["Next page", "Last page"]],
  ])("with offset %i, pressing %j emits nothing", async (offset, names) => {
    const { onpage, onsize } = mount({ offset });
    for (const name of names) await fireEvent.click(button(name));
    expect(onpage).not.toHaveBeenCalled();
    expect(onsize).not.toHaveBeenCalled();
  });
});

// No marker: A11Y-19 and A11Y-17 are real-browser statements (site/browser/press.spec.ts); these rows pin the call that
// focuses the pressed button without scrolling, which the simulated DOM's click does not do itself
describe("A11Y-19 and A11Y-17, a pager press focuses its button without scrolling, in the simulated DOM", () => {
  it.each([
    ["Next page", "a step that moves"],
    ["Previous page", "a step that cannot move (PAGE-05)"],
  ])("%s at offset 0, %s", async (name) => {
    mount();
    const pressed = button(name);
    const focus = vi.spyOn(pressed, "focus");
    await fireEvent.click(pressed);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });
});

// No marker: PAGE-45 is held in each browser (site/browser/pager.spec.ts); this row pins that its hand-off, too, focuses
// without scrolling, which the simulated DOM, with no layout, cannot show by a scroll
describe("PAGE-45's hand-off focuses without scrolling, in the simulated DOM", () => {
  it("Page 20 focused, the next props end the total at 150: Page 15 takes focus by one call that prevents a scroll", async () => {
    const { rerender } = mount({ offset: 180, limit: 10, total: 200 });
    button("Page 20").focus();
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      await rerender({ offset: 190, total: 150 });
      expect(document.activeElement).toBe(button("Page 15"));
      expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    } finally {
      focus.mockRestore();
    }
  });

  // An application may name a step button as a page is named
  it('Page 6 focused, firstPage reading "Page 1", the next props leave one page: its number takes focus, not the button before it', async () => {
    const { rerender } = mount({
      offset: 50,
      limit: 10,
      total: 100,
      messages: { firstPage: "Page 1" },
    });
    button("Page 6").focus();
    await rerender({ offset: 0, total: 5 });
    expect(document.activeElement?.getAttribute("aria-current")).toBe("page");
  });
});

// PAGE-45 where the pager sits in a shadow root: there `document.activeElement` is the shadow host, not the focused
// button
describe("PAGE-45 in a shadow root, in the simulated DOM", () => {
  // The pager, on Page 19 of 20, and beside it in the same shadow root an application's button
  function mountInShadow() {
    const host = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => host.remove());
    const root = host.attachShadow({ mode: "open" });
    const beside = root.appendChild(document.createElement("button"));
    const target = root.appendChild(document.createElement("div"));
    const view = render(Pagination, {
      target,
      props: {
        offset: 180,
        limit: 10,
        total: 200,
        label: "Pages of orders",
        onpage: vi.fn(),
        onsize: vi.fn(),
      },
    });
    const named = (name: string): HTMLElement =>
      within(target).getByRole("button", { name });
    return { ...view, root, beside, named };
  }

  it("Page 20 focused, the next props end the total at 150: the current page's button, Page 15, takes focus", async () => {
    const { root, named, rerender } = mountInShadow();
    named("Page 20").focus();
    expect(root.activeElement).toBe(named("Page 20"));
    await rerender({ offset: 190, total: 150 });
    expect(root.activeElement).toBe(named("Page 15"));
  });

  it("Previous page focused, the next props end the total at 150: it keeps focus, as it is still there", async () => {
    const { root, named, rerender } = mountInShadow();
    named("Previous page").focus();
    await rerender({ offset: 190, total: 150 });
    expect(named("Page 15").isConnected).toBe(true);
    expect(root.activeElement).toBe(named("Previous page"));
  });

  it("a button beside the pager focused, the next props end the total at 150: it keeps focus", async () => {
    const { root, beside, rerender, named } = mountInShadow();
    beside.focus();
    expect(root.activeElement).toBe(beside);
    await rerender({ offset: 190, total: 150 });
    expect(named("Page 15").isConnected).toBe(true);
    expect(root.activeElement).toBe(beside);
  });
});

// @spec("PAGE-22")
describe("PAGE-22", () => {
  const props = { offset: 20, sizes: [10, 25, 50] };

  it.each(["Next page", "Page 5"])(
    "after a press on %s still marks Page 3 and shows the same places",
    async (name) => {
      const { onpage } = mount(props);
      await fireEvent.click(button(name));
      expect(onpage).toHaveBeenCalledTimes(1);
      expect(current()).toEqual(["Page 3=page"]);
      expect(places()).toBe("1 2 3 4 5 … 10");
    },
  );

  it("after 50 is chosen, the select still shows 10", async () => {
    const { onsize } = mount(props);
    const select = within(nav()).getByRole<HTMLSelectElement>("combobox");
    await fireEvent.change(select, { target: { value: "50" } });
    expect(onsize.mock.calls).toEqual([[50]]);
    expect(select.value).toBe("10");
  });
});

// @spec("PAGE-08")
describe("PAGE-08", () => {
  it("with total 0 shows exactly one page button, Page 1, as the current page", () => {
    mount({ offset: 0, limit: 25, total: 0 });
    expect(pageButtons().map((element) => element.textContent.trim())).toEqual([
      "1",
    ]);
    expect(current()).toEqual(["Page 1=page"]);
    expectNoBrokenNumber();
  });
});

// @spec("PAGE-07")
describe("PAGE-07", () => {
  it("offers exactly the given sizes in order, named rows per page, with limit selected", () => {
    const sizes = [10, 25, 50, 100, 250, 500, 1000];
    mount({ limit: 25, sizes });
    const select = within(nav()).getByRole<HTMLSelectElement>("combobox", {
      name: "rows per page",
    });
    expect(within(nav()).getAllByRole("combobox")).toHaveLength(1);
    expect([...select.options].map((option) => Number(option.value))).toEqual(
      sizes,
    );
    expect(select.value).toBe("25");
  });
});

// @spec("PAGE-14")
describe("PAGE-14", () => {
  it("emits onsize(50) once when 50 is chosen, and no onpage", async () => {
    const { onpage, onsize } = mount({ limit: 25, sizes: [10, 25, 50] });
    await fireEvent.change(within(nav()).getByRole("combobox"), {
      target: { value: "50" },
    });
    expect(onsize.mock.calls).toEqual([[50]]);
    expect(onpage).not.toHaveBeenCalled();
  });
});

// @spec("PAGE-15")
describe("PAGE-15", () => {
  it.each<[string, Partial<PaginationProps>]>([
    ["no sizes prop", {}],
    ["sizes []", { sizes: [] }],
    ["sizes null", { sizes: null as unknown as number[] }],
  ])("shows no page-size select with %s", (_case, props) => {
    mount(props);
    expect(within(nav()).queryByRole("combobox")).toBeNull();
    expect(within(nav()).queryByRole("listbox")).toBeNull();
  });
});

// The alert of PAGE-16 is one fixed text; the cause of each fault is the console line of PAGE-41: its code and its
// text in development (PAGE-16's table)
const FIXED = "Page navigation cannot be shown.";
const PAGER_FAULTS = {
  totalInvalid: "The row total is not a valid number.",
  offsetInvalid: "The page offset is not a valid number.",
  limitInvalid: "The page size is not a valid number.",
  labelEmpty: "Pager label must not be empty.",
  sizesInvalid: "The page sizes are not valid.",
  limitNotInSizes: "The page size is not one of the offered sizes.",
  pageHandlerMissing: "The pager has no onpage handler.",
  sizeHandlerMissing: "The page-size select has no onsize handler.",
  unfilteredTotalInvalid: "The unfiltered row total is not a valid number.",
};
type PagerCode = keyof typeof PAGER_FAULTS;
const line = (code: PagerCode): string =>
  `SvelteDT: ${code}: ${PAGER_FAULTS[code]}`;
const BAD_NUMBERS = [Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53];

// @spec("PAGE-16")
describe("PAGE-16", () => {
  it.each<[PagerCode, Partial<PaginationProps>]>([
    ...[-1, 1.5, ...BAD_NUMBERS].map(
      (total): [PagerCode, Partial<PaginationProps>] => [
        "totalInvalid",
        { total },
      ],
    ),
    ...[-25, 2.5, ...BAD_NUMBERS].map(
      (offset): [PagerCode, Partial<PaginationProps>] => [
        "offsetInvalid",
        { offset },
      ],
    ),
    ...[0, -10, 2.5, ...BAD_NUMBERS].map(
      (limit): [PagerCode, Partial<PaginationProps>] => [
        "limitInvalid",
        { limit },
      ],
    ),
    ["labelEmpty", { label: "" }],
    ["labelEmpty", { label: "  " }],
    ["sizesInvalid", { sizes: "10,25" as unknown as number[] }],
    ["sizesInvalid", { sizes: 25 as unknown as number[] }],
    ["sizesInvalid", { sizes: [0, 10] }],
    ["sizesInvalid", { sizes: [2.5, 10] }],
    ["sizesInvalid", { sizes: [10, 10] }],
    // A list with a hole, as [10, , 25] is: every() skips the hole
    [
      "sizesInvalid",
      { sizes: Object.assign(new Array<number>(3), { 0: 10, 2: 25 }) },
    ],
    ["limitNotInSizes", { sizes: [25, 50] }],
    ["pageHandlerMissing", { onpage: undefined }],
    ["sizeHandlerMissing", { sizes: [10, 25], onsize: undefined }],
    ...[-1, 1.5, ...BAD_NUMBERS].map(
      (unfilteredTotal): [PagerCode, Partial<PaginationProps>] => [
        "unfilteredTotalInvalid",
        { unfilteredTotal },
      ],
    ),
  ])(
    "shows only the fixed alert, no nav, and logs %s for %o",
    (code, props) => {
      const { container } = mount(props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("nav")).toBeNull();
      expect(errors()).toEqual([line(code)]);
    },
  );

  it.each<[string, Partial<PaginationProps>]>([
    ["no sizes", { onsize: undefined }],
    ["sizes []", { sizes: [], onsize: undefined }],
  ])("takes %s and no onsize as no fault", (_case, props) => {
    mount(props);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(nav().isConnected).toBe(true);
  });

  it("takes an unfilteredTotal given as null as not given", () => {
    mount({ unfilteredTotal: null as unknown as number });
    expect(screen.queryByRole("alert")).toBeNull();
    // Not given: the information line has no filtered note (PAGE-38)
    expect(lineElement("Showing 1 to 10 of 95 rows").isConnected).toBe(true);
    expect(hasNote()).toBe(false);
  });

  it("takes an unfilteredTotal below total as no fault", () => {
    mount({ total: 95, unfilteredTotal: 50 });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(nav().isConnected).toBe(true);
  });
});

// @spec("PAGE-37")
describe("PAGE-37", () => {
  it.each<[number, number, string]>([
    [0, 57, "Showing 1 to 10 of 57 rows"],
    [50, 57, "Showing 51 to 57 of 57 rows"],
    [0, 1, "Showing 1 to 1 of 1 row"],
    [0, 0, "Showing 0 to 0 of 0 rows"],
    [90, 90, "Showing 0 to 0 of 90 rows"],
    [100, 95, "Showing 0 to 0 of 95 rows"],
    [1000, 12345, "Showing 1,001 to 1,010 of 12,345 rows"],
  ])(
    "at offset %i of total %i shows the line %j as visible text",
    (offset, total, line) => {
      mount({ offset, limit: 10, total });
      expect(
        lineElement(line).closest("[hidden], [aria-hidden='true']"),
      ).toBeNull();
    },
  );
});

it("says that no row is shown on a page the application says is empty, and keeps its place among the pages", () => {
  mount({ offset: 20, limit: 10, total: 57, emptyPage: true });
  expect(lineElement("Showing 0 to 0 of 57 rows").isConnected).toBe(true);
  expect(
    within(nav()).getByRole("button", { name: "Page 3" }).ariaCurrent,
  ).toBe("page");
});

// @spec("PAGE-38")
describe("PAGE-38", () => {
  it.each<[number, number | undefined, string]>([
    [57, 1000, "Showing 1 to 10 of 57 rows (filtered from 1,000 total rows)"],
    [57, 57, "Showing 1 to 10 of 57 rows"],
    [57, undefined, "Showing 1 to 10 of 57 rows"],
    [0, 1, "Showing 0 to 0 of 0 rows (filtered from 1 total row)"],
    [57, 50, "Showing 1 to 10 of 57 rows (filtered from 50 total rows)"],
  ])(
    "with total %i and unfilteredTotal %s shows the line %j",
    (total, unfilteredTotal, line) => {
      mount({ offset: 0, limit: 10, total, unfilteredTotal });
      expect(lineElement(line).isConnected).toBe(true);
      expect(hasNote()).toBe(line.includes("filtered from"));
    },
  );
});

// One input per code of PAGE-16, for the rows that show the alert
const FAULTS: Record<PagerCode, Partial<PaginationProps>> = {
  totalInvalid: { total: -1 },
  offsetInvalid: { offset: -1 },
  limitInvalid: { limit: 0 },
  labelEmpty: { label: "" },
  sizesInvalid: { sizes: [0] },
  limitNotInSizes: { sizes: [25] },
  pageHandlerMissing: { onpage: undefined },
  sizeHandlerMissing: { sizes: [10], onsize: undefined },
  unfilteredTotalInvalid: { unfilteredTotal: -1 },
};

// A full messages object of non-English words; its type keeps it in step with PaginationMessages (PAGE-19, PAGE-20)
const foreign: PaginationMessages = {
  firstPage: "Erste Seite",
  previousPage: "Vorherige Seite",
  nextPage: "Nächste Seite",
  lastPage: "Letzte Seite",
  pageLabel: (page) => `Seite ${page}`,
  pageNumber: (page) => `#${page}`,
  sizeLabel: "Zeilen pro Seite",
  sizeOption: (size) => `${size} Zeilen`,
  info: ({ first, last, total }) => `Zeilen ${first} bis ${last} von ${total}`,
  infoFiltered: (total) => `(gefiltert aus ${total})`,
  invalidInput: "Seitennavigation nicht verfügbar.",
};

// @spec("PAGE-19")
describe("PAGE-19", () => {
  const english = [
    ...STEPS,
    "Page ",
    "rows per page",
    "Showing",
    "filtered from",
  ];
  // Page 6 of 10 with sizes and an unfiltered total: every word but the alerts is on show
  const onShow: Partial<PaginationProps> = {
    offset: 50,
    sizes: [10, 25],
    unfilteredTotal: 1000,
  };
  const everything = (): string =>
    [
      document.body.textContent,
      ...[...document.body.querySelectorAll("*")].flatMap((element) =>
        [...element.attributes].map((attribute) => attribute.value),
      ),
    ].join("\n");

  it("shows each given word where its statement says, and no English default", () => {
    mount({ ...onShow, messages: foreign });
    for (const name of [
      "Erste Seite",
      "Vorherige Seite",
      "Nächste Seite",
      "Letzte Seite",
    ])
      expect(button(name).isConnected).toBe(true);
    expect(button("Seite 6").textContent.trim()).toBe("#6");
    const select = within(nav()).getByRole<HTMLSelectElement>("combobox", {
      name: "Zeilen pro Seite",
    });
    expect([...select.options].map((option) => option.text)).toEqual([
      "10 Zeilen",
      "25 Zeilen",
    ]);
    expect(
      within(nav()).getByText("Zeilen 51 bis 60 von 95 (gefiltert aus 1000)")
        .isConnected,
    ).toBe(true);
    for (const word of english) expect(everything()).not.toContain(word);
  });

  it.each(Object.keys(FAULTS) as PagerCode[])(
    "shows the given invalidInput word for %s, and not the English default",
    (code) => {
      mount({ ...FAULTS[code], messages: foreign });
      expect(screen.getByRole("alert").textContent).toBe(foreign.invalidInput);
      expect(everything()).not.toContain(FIXED);
    },
  );

  // A caller the type does not reach: untyped translation data, one entry of each kind
  it.each<[string, keyof PaginationMessages, unknown, string]>([
    ["undefined", "firstPage", undefined, "First page"],
    ["null", "previousPage", null, "Previous page"],
    ["a number for a word", "nextPage", 5, "Next page"],
    ["a text for a function", "pageLabel", "Seite", "Page 6"],
    ["an empty text", "lastPage", "", "Last page"],
    ["a blank text", "sizeLabel", "  ", "rows per page"],
  ])(
    "keeps the English default when an entry is %s (%s)",
    (_kind, key, entry, name) => {
      mount({
        ...onShow,
        messages: { [key]: entry } as unknown as Partial<PaginationMessages>,
      });
      expect(
        within(nav()).getByRole(key === "sizeLabel" ? "combobox" : "button", {
          name,
        }).isConnected,
      ).toBe(true);
    },
  );

  // A function entry's call that gives no text: a name (a button's) takes the default for undefined, null, a non-text
  // or a blank text, which would leave the button unnamed
  it.each<[string, unknown]>([
    ["undefined", undefined],
    ["null", null],
    ["the number 5", 5],
    ["an empty text", ""],
    ["a blank text", "  "],
  ])(
    "names page 6's button by the English default when pageLabel returns %s",
    (_kind, returned) => {
      mount({
        ...onShow,
        messages: {
          pageLabel: () => returned,
        } as unknown as Partial<PaginationMessages>,
      });
      expect(
        within(nav()).getByRole("button", { name: "Page 6" }).isConnected,
      ).toBe(true);
    },
  );
  // A page button's number is its only visible label: an empty or blank call takes the default too
  it.each(["", "  "])(
    "shows page 6's number by the English default when pageNumber returns %j",
    (returned) => {
      mount({ ...onShow, messages: { pageNumber: () => returned } });
      expect(
        within(nav())
          .getByRole("button", { name: "Page 6" })
          .textContent.trim(),
      ).toBe("6");
    },
  );
  // Display text: a call that gives no text takes the default, an empty text is the consumer's choice and leaves no
  // space behind
  it("says the English unfiltered note when infoFiltered returns undefined, never the word undefined", () => {
    mount({
      ...onShow,
      messages: {
        infoFiltered: () => undefined,
      } as unknown as Partial<PaginationMessages>,
    });
    expect(
      lineElement(
        "Showing 51 to 60 of 95 rows (filtered from 1,000 total rows)",
      ).isConnected,
    ).toBe(true);
  });
  it("shows no unfiltered note and no trailing space when infoFiltered returns an empty text", () => {
    mount({ ...onShow, messages: { infoFiltered: () => "" } });
    expect(lineElement("Showing 51 to 60 of 95 rows").isConnected).toBe(true);
    expect(hasNote()).toBe(false);
  });
});

// @spec("PAGE-20")
describe("PAGE-20", () => {
  // The input that makes the pager show an entry: a fault for the alert word, else page 6 with sizes and a filtered
  // total
  const shownBy = (key: keyof PaginationMessages): Partial<PaginationProps> =>
    key === "invalidInput"
      ? FAULTS.totalInvalid
      : { offset: 50, sizes: [10, 25], unfilteredTotal: 1000 };
  const keys = Object.keys(foreign) as (keyof PaginationMessages)[];

  it.each(
    keys.flatMap((key) =>
      ["<img src=x onerror=alert(1)>", "<none>"].map(
        (text): [keyof PaginationMessages, string] => [key, text],
      ),
    ),
  )("renders %s given as %j as text", (key, text) => {
    const entry = typeof foreign[key] === "function" ? () => text : text;
    mount({
      ...shownBy(key),
      messages: { [key]: entry },
    });
    const words = [
      document.body.textContent,
      ...[...document.body.querySelectorAll("[aria-label]")].map(
        (element) => element.getAttribute("aria-label") ?? "",
      ),
    ].join("\n");
    expect(words).toContain(text);
    expect(document.body.querySelector("img, none")).toBeNull();
  });
});

// @spec("PAGE-41")
describe("PAGE-41", () => {
  it("writes nothing for valid input", () => {
    mount();
    expect(errors()).toEqual([]);
  });

  it("writes one line, once, when the same fault is rerendered", async () => {
    const { rerender } = mount({ total: -1 });
    await rerender({ label: "Pages again" });
    await rerender({ offset: 10 });
    expect(errors()).toEqual([line("totalInvalid")]);
  });

  it("writes one line for each change of the fault: a fault, then another fault", async () => {
    const { rerender } = mount({ total: -1 });
    await rerender({ total: 95, label: "" });
    expect(errors()).toEqual([line("totalInvalid"), line("labelEmpty")]);
  });

  it("writes the same line again after a valid state", async () => {
    const { rerender } = mount({ total: -1 });
    await rerender({ total: 95 });
    await rerender({ total: -1 });
    expect(errors()).toEqual([line("totalInvalid"), line("totalInvalid")]);
  });

  it("writes one line for each mounted pager", () => {
    mount({ total: -1 });
    mount({ label: "" });
    expect(errors()).toEqual([line("totalInvalid"), line("labelEmpty")]);
  });

  // Adjacent pairs in PAGE-16's order of faults: each fails if its two checks swap order
  it.each<[PagerCode, Partial<PaginationProps>]>([
    ["totalInvalid", { total: -1, offset: -1 }],
    ["offsetInvalid", { offset: -1, limit: 0 }],
    ["limitInvalid", { limit: 0, label: "" }],
    ["labelEmpty", { label: "", sizes: [0] }],
    // sizes [0] does not hold the limit 10 either
    ["sizesInvalid", { sizes: [0] }],
    ["limitNotInSizes", { sizes: [25], onpage: undefined }],
    [
      "pageHandlerMissing",
      { sizes: [10], onpage: undefined, onsize: undefined },
    ],
    [
      "sizeHandlerMissing",
      { sizes: [10], onsize: undefined, unfilteredTotal: -1 },
    ],
  ])("writes one line naming the first fault, %s, for %o", (code, props) => {
    mount(props);
    expect(errors()).toEqual([line(code)]);
  });

  // The code alone in production: a test-side mock of the constant that esm-env's export conditions decide (CON-14
  // proves the bundler's own production condition)
  it.each(Object.keys(FAULTS) as PagerCode[])(
    "writes only the code in production for %s",
    async (code) => {
      await inProduction(async () => {
        const { render: renderAgain, cleanup } =
          await import("@testing-library/svelte");
        const { default: Pager } = await import("./Pagination.svelte");
        try {
          renderAgain(Pager, {
            offset: 0,
            limit: 10,
            total: 95,
            label: "Pages of orders",
            onpage: () => {},
            onsize: () => {},
            ...FAULTS[code],
          });
        } finally {
          cleanup();
        }
      });
      expect(errors()).toEqual([`SvelteDT: ${code}`]);
    },
  );
});

// @spec("PAGE-39")
describe("PAGE-39", () => {
  it("holds the line in an element that, up to the nav, has no aria-live and no live role", async () => {
    const { rerender } = mount({ offset: 0, limit: 10, total: 57 });
    await rerender({ offset: 10 });
    const line = within(nav()).getByText("Showing 11 to 20 of 57 rows");
    const chain: Element[] = [];
    for (let at: Element | null = line; at !== null; at = at.parentElement) {
      chain.push(at);
      if (at === nav()) break;
    }
    expect(chain.at(-1)).toBe(nav());
    // No element of the pager has a live role, given or implicit (an output element is a status)
    for (const role of ["status", "alert", "log"])
      expect(within(nav()).queryAllByRole(role)).toEqual([]);
    for (const element of chain) {
      expect(element.hasAttribute("aria-live")).toBe(false);
      expect(["status", "alert", "log"]).not.toContain(
        element.getAttribute("role"),
      );
    }
  });
});

// @spec("PAGE-40")
describe("PAGE-40", () => {
  it.each<[string, number[]]>([
    ["sizes [10, 25]", [10, 25]],
    ["sizes []", []],
  ])(
    "with %s puts the line after the page-size select, if any, and before First page",
    (_case, sizes) => {
      mount({ offset: 100, limit: 10, total: 200, sizes });
      const line = within(nav()).getByText("Showing 101 to 110 of 200 rows");
      expect(follows(line, button("First page"))).toBe(true);
      const select = within(nav()).queryByRole("combobox");
      if (sizes.length > 0) expect(follows(select!, line)).toBe(true);
      else
        expect(
          [...nav().querySelectorAll("*")].every(
            (element) =>
              element === line ||
              follows(line, element) ||
              element.contains(line),
          ),
        ).toBe(true);
    },
  );
});

it("shows its alert for a total that is a bigint, as a database can give a count", () => {
  mount({ total: 25n as unknown as number });
  expect(screen.getByRole("alert").textContent).toBe(
    "Page navigation cannot be shown.",
  );
});
