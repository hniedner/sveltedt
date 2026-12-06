import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { inProduction, useConsoleErrors } from "../../test/console-spy.ts";
import PageSize from "./PageSize.svelte";
import type {
  PageSizeMessages,
  PageSizeProps,
  PaginationMessages,
} from "./types.ts";

// The page-size select on its own (PRD-B9): the rows of the pager's statements that section 8's preamble runs on
// `PageSize` too, and its own faults (PAGE-43)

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
  sizeHandlerMissing: "The page-size select has no handler.",
};
type Code = keyof typeof TEXTS;
const line = (code: Code): string => `SvelteDT: ${code}: ${TEXTS[code]}`;
const FAULTS: Record<Code, Partial<PageSizeProps>> = {
  limitInvalid: { limit: 0 },
  sizesInvalid: { sizes: [10, 10] },
  limitNotInSizes: { limit: 30 },
  sizeHandlerMissing: { onsize: undefined },
};

// @spec("PAGE-07")
describe("PAGE-07, PageSize", () => {
  it("offers exactly the given sizes in order, named rows per page, with limit selected, in no nav", () => {
    const sizes = [10, 25, 50, 100, 250, 500, 1000];
    const { container } = mount({ limit: 25, sizes });
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect([...select().options].map((option) => Number(option.value))).toEqual(
      sizes,
    );
    expect(select().value).toBe("25");
    expect(container.querySelector("nav")).toBeNull();
  });
});

// @spec("PAGE-14")
describe("PAGE-14, PageSize", () => {
  it("emits onsize(50) once when 50 is chosen", async () => {
    const { onsize } = mount({ limit: 25 });
    await fireEvent.change(select(), { target: { value: "50" } });
    expect(onsize.mock.calls).toEqual([[50]]);
  });
});

// @spec("PAGE-22")
describe("PAGE-22, PageSize", () => {
  it("after 50 is chosen, the select still shows 10", async () => {
    const { onsize } = mount();
    await fireEvent.change(select(), { target: { value: "50" } });
    expect(onsize.mock.calls).toEqual([[50]]);
    expect(select().value).toBe("10");
  });

  it("shows the new limit once the consumer passes it", async () => {
    const { rerender } = mount();
    await fireEvent.change(select(), { target: { value: "50" } });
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
  const BAD_NUMBERS = [Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53];
  it.each<[Code, Partial<PageSizeProps>]>([
    ...[0, -10, 2.5, ...BAD_NUMBERS].map(
      (limit): [Code, Partial<PageSizeProps>] => ["limitInvalid", { limit }],
    ),
    ["limitInvalid", { limit: 0, sizes: [] }],
    ["sizesInvalid", { sizes: "10,25" as unknown as number[] }],
    ["sizesInvalid", { sizes: 25 as unknown as number[] }],
    ["sizesInvalid", { sizes: [0, 10] }],
    ["sizesInvalid", { sizes: [2.5, 10] }],
    ["sizesInvalid", { sizes: [10, 10] }],
    ["limitNotInSizes", { limit: 30 }],
    ["sizeHandlerMissing", { onsize: undefined }],
    // Adjacent pairs: each fails if its two checks swap order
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
  it("writes nothing for valid input", () => {
    mount();
    expect(errors()).toEqual([]);
  });

  it("writes one line, once, when the same fault is rerendered", async () => {
    const { rerender } = mount({ limit: 30 });
    await rerender({ sizes: [10, 25] });
    expect(errors()).toEqual([line("limitNotInSizes")]);
  });

  it("writes one line for each change of the fault, and again after a valid state", async () => {
    const { rerender } = mount({ limit: 30 });
    await rerender({ limit: 0 });
    await rerender({ limit: 10 });
    await rerender({ limit: 0 });
    expect(errors()).toEqual([
      line("limitNotInSizes"),
      line("limitInvalid"),
      line("limitInvalid"),
    ]);
  });

  it.each(Object.keys(FAULTS) as Code[])(
    "writes only the code in production for %s",
    async (code) => {
      await inProduction(async () => {
        const { render: renderAgain, cleanup } =
          await import("@testing-library/svelte");
        const { default: Part } = await import("./PageSize.svelte");
        try {
          renderAgain(Part, {
            limit: 10,
            sizes: [10, 25, 50],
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

  it("shows the given invalidInput word for each code, and not the English default", () => {
    for (const code of Object.keys(FAULTS) as Code[]) {
      const { unmount } = mount({ ...FAULTS[code], messages: foreign });
      expect(screen.getByRole("alert").textContent).toBe(foreign.invalidInput);
      expect(document.body.textContent).not.toContain(FIXED);
      unmount();
    }
  });

  it("takes the pager's whole messages object: its label, options and alert text", () => {
    const pager: Partial<PaginationMessages> = {
      ...foreign,
      firstPage: "Erste Seite",
    };
    mount({ sizes: [10, 25], messages: pager });
    expect(select("Zeilen pro Seite").options[0]?.text).toBe("10 Zeilen");
  });

  it.each<[string, keyof PageSizeMessages, unknown]>([
    ["undefined", "sizeLabel", undefined],
    ["null", "sizeLabel", null],
    ["a number for a word", "sizeLabel", 5],
    ["a blank text", "sizeLabel", "  "],
    ["a text for a function", "sizeOption", "Zeilen"],
  ])(
    "keeps the English default when an entry is %s (%s)",
    (_kind, key, entry) => {
      mount({
        sizes: [1000],
        limit: 1000,
        messages: { [key]: entry } as unknown as Partial<PageSizeMessages>,
      });
      expect(select().options[0]?.text).toBe("1,000");
    },
  );
});

// @spec("PAGE-20")
describe("PAGE-20, PageSize", () => {
  it.each(
    (Object.keys(foreign) as (keyof PageSizeMessages)[]).flatMap((key) =>
      ["<img src=x onerror=alert(1)>", "<none>"].map(
        (text): [keyof PageSizeMessages, string] => [key, text],
      ),
    ),
  )("renders %s given as %j as text", (key, text) => {
    const entry = typeof foreign[key] === "function" ? () => text : text;
    mount({
      ...(key === "invalidInput" ? FAULTS.limitInvalid : {}),
      messages: { [key]: entry },
    });
    expect(document.body.textContent).toContain(text);
    expect(document.body.querySelector("img, none")).toBeNull();
  });
});
