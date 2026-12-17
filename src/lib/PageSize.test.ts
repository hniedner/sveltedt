import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { inProduction, useConsoleErrors } from "../../test/console-spy.ts";
import PageSize from "./PageSize.svelte";
import type {
  PageSizeMessages,
  PageSizeProps,
  PaginationMessages,
} from "./types.ts";

// PageSize mounted alone (section 8's preamble): the pager's select is PageSize, so the pager's rows prove the select's
// markup and choice; these rows prove what only the part alone does: its props reaching the select without a pager,
// its empty-sizes branch, its own checks, alert and console line (PAGE-43, PAGE-41) and its own default words

const errors = useConsoleErrors();

// Mounts PageSize over `limit 10, sizes [10, 25, 50]` with an onsize that records its calls and passes nothing back
function mount(props: Partial<PageSizeProps> = {}) {
  const onsize = vi.fn<(size: number) => void>();
  const view = render(PageSize, {
    limit: 10,
    sizes: [10, 25, 50],
    onsize,
    ...props,
  });
  return { ...view, onsize };
}

const select = (name = "rows per page"): HTMLSelectElement =>
  screen.getByRole<HTMLSelectElement>("combobox", { name });

// The alert text of PAGE-43, and the console lines of PAGE-41 with PAGE-16's texts
const FIXED = "Rows per page cannot be shown.";
const TEXTS = {
  limitInvalid: "The page size is not a valid number.",
  sizesInvalid: "The page sizes are not valid.",
  limitNotInSizes: "The page size is not one of the offered sizes.",
  sizeHandlerMissing: "The page-size select has no onsize handler.",
};
type Code = keyof typeof TEXTS;
const line = (code: Code): string => `SvelteDT: ${code}: ${TEXTS[code]}`;

// @spec("PAGE-07")
describe("PAGE-07, PageSize", () => {
  it("offers exactly the given sizes in order, named rows per page, with limit selected, in no nav", () => {
    const sizes = [10, 25, 50, 100];
    const { container } = mount({ limit: 25, sizes });
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect([...select().options].map((option) => Number(option.value))).toEqual(
      sizes,
    );
    expect(select().value).toBe("25");
    expect(container.querySelector("nav")).toBeNull();
  });
});

// @spec("PAGE-22")
describe("PAGE-22, PageSize", () => {
  it("emits onsize(50) once, shows 10 again, and shows 50 once the consumer passes it", async () => {
    const { onsize, rerender } = mount();
    await fireEvent.change(select(), { target: { value: "50" } });
    expect(onsize.mock.calls).toEqual([[50]]);
    expect(select().value).toBe("10");
    await rerender({ limit: 50 });
    expect(select().value).toBe("50");
  });
});

// @spec("PAGE-15")
describe("PAGE-15, PageSize", () => {
  it.each<[string, Partial<PageSizeProps>]>([
    ["sizes []", { sizes: [] }],
    ["sizes null", { sizes: null as unknown as number[] }],
    ["sizes [] and no onsize", { sizes: [], onsize: undefined }],
  ])("renders nothing with %s", (_case, props) => {
    const { container } = mount(props);
    expect(container.innerHTML.replaceAll("<!---->", "")).toBe("");
    expect(errors()).toEqual([]);
  });
});

// @spec("PAGE-43")
describe("PAGE-43", () => {
  // One input per code (the forms of each are PAGE-16's rows, which run the same checks), then each adjacent pair,
  // which fails if its two checks swap order
  it.each<[Code, Partial<PageSizeProps>]>([
    ["limitInvalid", { limit: 0 }],
    ["limitInvalid", { limit: 0, sizes: [] }],
    ["sizesInvalid", { sizes: [10, 10] }],
    // A list with a hole, as [10, , 25] is
    [
      "sizesInvalid",
      { sizes: Object.assign(new Array<number>(3), { 0: 10, 2: 25 }) },
    ],
    ["limitNotInSizes", { limit: 30 }],
    ["sizeHandlerMissing", { onsize: undefined }],
    ["limitInvalid", { limit: 0, sizes: [10, 10] }],
    ["sizesInvalid", { sizes: [10, 10], limit: 30 }],
    ["limitNotInSizes", { limit: 30, onsize: undefined }],
  ])("shows only the alert, no select, and logs %s for %o", (code, props) => {
    const { container } = mount(props);
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual([FIXED]);
    expect(container.querySelector("select")).toBeNull();
    expect(errors()).toEqual([line(code)]);
  });

  it("shows the select again, and no alert, once a valid limit is passed", async () => {
    const { rerender } = mount({ limit: 30 });
    await rerender({ limit: 25 });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(select().value).toBe("25");
  });
});

// @spec("PAGE-41")
describe("PAGE-41, PageSize", () => {
  it("writes one line for each change of the fault, none while it stays or is valid", async () => {
    const { rerender } = mount({ limit: 30 });
    await rerender({ sizes: [10, 25] });
    await rerender({ limit: 0 });
    await rerender({ limit: 10 });
    await rerender({ limit: 0 });
    expect(errors()).toEqual([
      line("limitNotInSizes"),
      line("limitInvalid"),
      line("limitInvalid"),
    ]);
  });

  it("writes only the code in production", async () => {
    await inProduction(async () => {
      const { render: renderAgain, cleanup } =
        await import("@testing-library/svelte");
      const { default: Part } = await import("./PageSize.svelte");
      try {
        renderAgain(Part, { limit: 30, sizes: [10, 25], onsize: () => {} });
      } finally {
        cleanup();
      }
    });
    expect(errors()).toEqual(["SvelteDT: limitNotInSizes"]);
  });
});

const foreign: PageSizeMessages = {
  sizeLabel: "Zeilen pro Seite",
  sizeOption: (size) => `${size} Zeilen`,
  invalidInput: "Zeilenauswahl nicht verfügbar.",
};

// @spec("PAGE-19")
describe("PAGE-19, PageSize", () => {
  it("shows the given label and options, and no English default", () => {
    mount({ sizes: [10, 25], messages: foreign });
    expect([...select("Zeilen pro Seite").options].map((o) => o.text)).toEqual([
      "10 Zeilen",
      "25 Zeilen",
    ]);
    expect(document.body.textContent).not.toContain("rows per page");
  });

  // For each of PAGE-43's codes
  it.each<[Code, Partial<PageSizeProps>]>([
    ["limitInvalid", { limit: 0 }],
    ["sizesInvalid", { sizes: [10, 10] }],
    ["limitNotInSizes", { limit: 30 }],
    ["sizeHandlerMissing", { onsize: undefined }],
  ])(
    "shows the given invalidInput word for %s, and not the English default",
    (_code, props) => {
      mount({ ...props, messages: foreign });
      expect(screen.getByRole("alert").textContent).toBe(foreign.invalidInput);
    },
  );

  // Its own defaults under what is given: a partial object, and entries the type does not reach
  it.each<[string, Partial<PageSizeMessages>]>([
    ["only invalidInput", { invalidInput: "x" }],
    ["a blank sizeLabel", { sizeLabel: " " }],
    ["a sizeLabel of null", { sizeLabel: null as unknown as string }],
    ["a number for sizeOption", { sizeOption: 5 as unknown as () => string }],
    // A call that gives no text: an option's text is its name, so even an empty text takes the default
    ...(["undefined", "null", "an empty text", "a blank text"] as const).map(
      (kind): [string, Partial<PageSizeMessages>] => [
        `a sizeOption returning ${kind}`,
        {
          sizeOption: () =>
            ({
              undefined,
              null: null,
              "an empty text": "",
              "a blank text": "  ",
            })[kind] as unknown as string,
        },
      ],
    ),
  ])("keeps the English label and options when given %s", (_case, messages) => {
    mount({ sizes: [1000], limit: 1000, messages });
    expect(select().options[0]?.text).toBe("1,000");
  });

  it.each<[string, Partial<PageSizeMessages>]>([
    ["only sizeLabel", { sizeLabel: "Zeilen" }],
    ["an empty invalidInput", { invalidInput: "" }],
  ])("keeps its own alert text when given %s", (_case, messages) => {
    mount({ limit: 0, messages });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
  });

  it("takes the pager's whole messages object", () => {
    const pager: Partial<PaginationMessages> = {
      ...foreign,
      firstPage: "Erste Seite",
    };
    mount({ sizes: [10, 25], messages: pager });
    expect(select("Zeilen pro Seite").options[0]?.text).toBe("10 Zeilen");
  });
});

// @spec("PAGE-20")
describe("PAGE-20, PageSize", () => {
  it.each(["<img src=x onerror=alert(1)>", "<none>"])(
    "renders the alert's invalidInput given as %j as text",
    (text) => {
      mount({ limit: 0, messages: { invalidInput: text } });
      expect(screen.getByRole("alert").textContent).toBe(text);
      expect(document.body.querySelector("img, none")).toBeNull();
    },
  );
});
