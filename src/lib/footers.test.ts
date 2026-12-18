import { render, screen, within } from "@testing-library/svelte";
import { DEV } from "esm-env";
import { flushSync, hydrate, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import FooterTable from "../../test/FooterTable.svelte";
import NothingFooterTable from "../../test/NothingFooterTable.svelte";
import { plant, serverBody } from "../../test/server-html.ts";
import type { DataTableStatus } from "./types.ts";

// The footer statements: the columns Name, Code and Date over r1 and r2. The fixture test/FooterTable.svelte takes
// each column's footer as plain data (so the server renderer gets the same props) and declares the footer snippet in
// markup. `·` of the spec's tables is an empty cell, written "" here.
type Props = Record<string, unknown>;
const mount = (props: Props = {}) => render(FooterTable, props);

const FIXED = "This table cannot be shown.";
const errors = useConsoleErrors();

// The footer cells, as texts, of the tables in `root`'s one tfoot; null while it holds none
const footerCells = (root: ParentNode): string[] | null => {
  const foot = root.querySelector("tfoot");
  return foot === null
    ? null
    : [...foot.querySelectorAll("td")].map((cell) => cell.textContent.trim());
};

// Hydration as ID-03 states it: the server's body is put into the document and hydrated in development mode, where
// Svelte reports a mismatch
let target: HTMLElement | undefined;
let app: ReturnType<typeof hydrate> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = undefined;
  target = undefined;
});
async function hydrated(props: Props) {
  const body = await serverBody("FooterTable.svelte", props);
  target = document.body.appendChild(document.createElement("div"));
  plant(target, body);
  const before = target.querySelector("tfoot")?.outerHTML ?? null;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    app = hydrate(FooterTable, { target, props });
    flushSync();
    return {
      before,
      after: target.querySelector("tfoot")?.outerHTML ?? null,
      console: [...warn.mock.calls, ...error.mock.calls].map((call) =>
        String(call[0]),
      ),
    };
  } finally {
    warn.mockRestore();
    error.mockRestore();
  }
}

// @spec("FTR-01")
describe("FTR-01", () => {
  // The fourth entry is the column whose cell holds the snippet's strong, or ""
  const rows: [string, Props, string[], string][] = [
    ["Name 'Total'", { footers: { name: "Total" } }, ["Total", "", ""], ""],
    ["Code the snippet", { snippets: ["code"] }, ["", "2 codes", ""], "code"],
    [
      "Name 'Total', Code the snippet, Date none",
      { footers: { name: "Total" }, snippets: ["code"] },
      ["Total", "2 codes", ""],
      "code",
    ],
    [
      "as the row above, selection and detail given",
      {
        footers: { name: "Total" },
        snippets: ["code"],
        withBox: true,
        withDetails: true,
      },
      ["", "", "Total", "2 codes", ""],
      "code",
    ],
    [
      "as the row above, selection only",
      { footers: { name: "Total" }, snippets: ["code"], withBox: true },
      ["", "Total", "2 codes", ""],
      "code",
    ],
    [
      "as the row above, detail only",
      { footers: { name: "Total" }, snippets: ["code"], withDetails: true },
      ["", "Total", "2 codes", ""],
      "code",
    ],
    [
      "Name 'Total', Code ''",
      { footers: { name: "Total", code: "" } },
      ["Total", "", ""],
      "",
    ],
    [
      "Name '<b>x</b>'",
      { footers: { name: "<b>x</b>" } },
      ["<b>x</b>", "", ""],
      "",
    ],
  ];

  it.each(rows)(
    "%s: one tfoot, one row, the cells",
    (_row, props, cells, at) => {
      const { container } = mount(props);
      expect(container.querySelectorAll("tfoot")).toHaveLength(1);
      const foot = container.querySelector("tfoot") as HTMLElement;
      const trs = foot.querySelectorAll("tr");
      expect(trs).toHaveLength(1);
      const tr = trs[0] as HTMLElement;
      expect(footerCells(container)).toEqual(cells);
      // Each footer cell is a td with the role cell, and the row carries none of the body's classes (PRD-K3)
      expect(within(tr).getAllByRole("cell")).toHaveLength(cells.length);
      expect(
        [...tr.children].map((cell) => cell.tagName.toLowerCase()),
      ).toEqual(cells.map(() => "td"));
      expect(tr.classList.contains("sdt-row")).toBe(false);
      for (const cell of tr.children)
        expect(cell.classList.contains("sdt-cell")).toBe(false);
      // The snippet's cell is the one under its column, wherever the box and details columns put it
      if (at !== "")
        expect(
          tr.querySelector(`[data-sdt-column="${at}"] strong`)?.textContent,
        ).toBe("2 codes");
      // Text is text: no element is made of it
      expect(foot.querySelector("b")).toBeNull();
      // The body still shows its two rows beside the footer
      expect(screen.getAllByRole("row").length).toBeGreaterThanOrEqual(4);
    },
  );

  it("hands the snippet one object whose column is the column given", () => {
    const { container } = mount({ snippets: ["code"], identity: true });
    // Code's own column object: another given column's would print its id
    expect(footerCells(container)).toEqual(["", "2 codes code", ""]);
  });

  it.each(rows)(
    "%s: the server's tfoot is the same after hydration, with no mismatch",
    async (_row, props, cells) => {
      expect(DEV).toBe(true);
      const { before, after, console } = await hydrated(props);
      expect(before, "the server render holds no tfoot").not.toBeNull();
      expect(
        [...(target as HTMLElement).querySelectorAll("tfoot td")].map((cell) =>
          cell.textContent.trim(),
        ),
      ).toEqual(cells);
      expect(after).toBe(before);
      expect(console).toEqual([]);
    },
    30_000,
  );
});

// @spec("FTR-02")
describe("FTR-02", () => {
  const rows: [string, Props][] = [
    ["no column gives a footer", {}],
    ["every column null", { footers: { name: null, code: null, date: null } }],
    ["every column ''", { footers: { name: "", code: "", date: "" } }],
    ["every column ' '", { footers: { name: " ", code: " ", date: " " } }],
    [
      "Name 'Total', Name hidden",
      {
        footers: { name: "Total" },
        columnState: { hidden: ["name"] },
      },
    ],
  ];
  it.each(rows)(
    "%s: no tfoot in the browser and none on the server",
    async (_row, props) => {
      const { container } = mount(props);
      expect(screen.getByRole("table")).toBeTruthy();
      expect(container.querySelector("tfoot")).toBeNull();
      const body = await serverBody("FooterTable.svelte", props);
      expect(body).toContain("<table");
      expect(body).not.toContain("<tfoot");
    },
    30_000,
  );
});

// Beside FTR-02's rows, so that a detector which sees no tfoot is proved able to see one
describe("FTR-02, a hidden column's footer beside one that is shown", () => {
  it("keeps the tfoot, in the browser and on the server, while another shown column has a footer", async () => {
    const props = {
      footers: { name: "Total", code: "C" },
      columnState: { hidden: ["code"] },
    };
    const { container } = mount(props);
    expect(footerCells(container)).toEqual(["Total", ""]);
    expect(await serverBody("FooterTable.svelte", props)).toContain("<tfoot");
  }, 30_000);
});

// @spec("FTR-03")
describe("FTR-03", () => {
  it("follows the hidden columns, the order and the footers themselves, on one mounted table", async () => {
    const footers = { name: "N", code: "C", date: "D" };
    const view = mount({ footers, columnState: { hidden: [] } });
    expect(footerCells(view.container)).toEqual(["N", "C", "D"]);
    await view.rerender({ footers, columnState: { hidden: ["code"] } });
    expect(footerCells(view.container)).toEqual(["N", "D"]);
    await view.rerender({
      footers,
      columnState: { hidden: ["code"], order: ["date", "name", "code"] },
    });
    expect(footerCells(view.container)).toEqual(["D", "N"]);
    await view.rerender({
      footers,
      columnState: { hidden: [], order: ["date", "name", "code"] },
    });
    expect(footerCells(view.container)).toEqual(["D", "N", "C"]);
    // The same table goes on: the order stays date, name, code and nothing is hidden
    const shown = { hidden: [], order: ["date", "name", "code"] };
    await view.rerender({
      footers: { name: null, code: null, date: null },
      columnState: shown,
    });
    expect(view.container.querySelector("tfoot")).toBeNull();
    await view.rerender({
      footers: { name: "N2", code: null, date: null },
      columnState: shown,
    });
    expect(footerCells(view.container)).toEqual(["", "N2", ""]);
  });
});

// @spec("FTR-06")
describe("FTR-06", () => {
  const FOOTER_LINE = "SvelteDT: footerInvalid: A column footer is not valid.";
  it.each<[string, Props, string]>([
    ["Name footer 5", { footers: { name: 5 } }, FOOTER_LINE],
    ["Name footer true", { footers: { name: true } }, FOOTER_LINE],
    ["Name footer {}", { footers: { name: {} } }, FOOTER_LINE],
    ["Name footer ['a']", { footers: { name: ["a"] } }, FOOTER_LINE],
    [
      "Name align 'left', Code footer 5",
      { footers: { code: 5 }, extra: { name: { align: "left" } } },
      "SvelteDT: alignInvalid: A column alignment is not valid.",
    ],
    [
      "Name footer 5, striped 'yes'",
      { footers: { name: 5 }, striped: "yes" },
      FOOTER_LINE,
    ],
  ])(
    "%s: only the fixed alert, no table, the line of its code",
    (_row, props, line) => {
      const { container } = mount(props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([line]);
    },
  );

  it("shows no alert for the footers the types allow: text, a snippet, null, absent", () => {
    const { container, unmount: drop } = mount({
      footers: { name: "Total", date: null },
      snippets: ["code"],
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelector("tfoot")).not.toBeNull();
    drop();
    // Absent: Code and Date have no footer key at all
    const absent = mount({ footers: { name: "Total" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(footerCells(absent.container)).toEqual(["Total", "", ""]);
    expect(errors()).toEqual([]);
  });
});

// @spec("FTR-07")
describe("FTR-07", () => {
  // What shows the status took effect, so a row cannot pass on a table that ignored it
  const rows: [string, Props, () => void][] = [
    ["status 'ready', 2 rows", { status: "ready" }, () => {}],
    [
      "status 'ready', no rows",
      { status: "ready", rows: [] },
      () => expect(screen.getByText("No data.")).toBeTruthy(),
    ],
    [
      "status 'loading'",
      { status: "loading" },
      () => expect(screen.getByText("Loading data…")).toBeTruthy(),
    ],
    [
      "status 'failed'",
      { status: "failed" },
      () =>
        expect(screen.getByRole("alert").textContent).toBe(
          "The data could not be loaded.",
        ),
    ],
    [
      "status 'stopped'",
      { status: "stopped" },
      () =>
        expect(screen.getAllByText("Loading stopped").length).toBeGreaterThan(
          0,
        ),
    ],
    [
      "status 'ready', busy",
      { status: "ready", busy: true },
      () =>
        expect(screen.getByRole("table").getAttribute("aria-busy")).toBe(
          "true",
        ),
    ],
  ];
  it.each(rows)("%s: the footers are Total, ·, ·", (_row, props, took) => {
    const { container } = mount({ footers: { name: "Total" }, ...props });
    took();
    expect(footerCells(container)).toEqual(["Total", "", ""]);
  });
});

// @spec("FTR-08")
describe("FTR-08", () => {
  // A column's footer cell, by the column it sits under (the box and details columns' cells have none)
  const footerCell = (container: HTMLElement, id: string): Element => {
    const cell = container.querySelector(`tfoot td[data-sdt-column="${id}"]`);
    expect(
      cell,
      `could not check: the table has no footer cell of ${id}`,
    ).not.toBeNull();
    return cell as Element;
  };
  const footers = { name: "N", code: "Total", date: "D" };
  const positions = ["sdt-end", "sdt-center"];
  // The classes given to Code, which must reach its footer cell and its body cells and no other column's, and the
  // alignment classes that must not appear
  it.each<[string, Record<string, unknown>, Props, string[], string[]]>([
    [
      "class 'w-32 tabular'",
      { class: "w-32 tabular" },
      {},
      ["w-32", "tabular"],
      positions,
    ],
    ["align 'end'", { align: "end" }, {}, ["sdt-end"], ["sdt-center"]],
    ["align 'center'", { align: "center" }, {}, ["sdt-center"], ["sdt-end"]],
    [
      "class 'w-32' with the box and details columns",
      { class: "w-32" },
      { withBox: true, withDetails: true },
      ["w-32"],
      positions,
    ],
  ])(
    "Code %s reaches its footer cell as it reaches its body cells, and no other footer cell",
    (_row, code, more, classes, absent) => {
      const { container } = mount({ footers, extra: { code }, ...more });
      const bodyCell = container.querySelector(
        'tbody td[data-sdt-column="code"]',
      ) as Element;
      for (const cell of [bodyCell, footerCell(container, "code")]) {
        for (const token of classes)
          expect(cell.classList.contains(token)).toBe(true);
        for (const token of absent)
          expect(cell.classList.contains(token)).toBe(false);
      }
      for (const id of ["name", "date"])
        for (const token of [...classes, ...positions])
          expect(footerCell(container, id).classList.contains(token)).toBe(
            false,
          );
    },
  );

  it("headerClass 'hc' and cellClass 'cc' reach the header and the body cells, and not the footer cell", () => {
    const { container } = mount({
      footers: { name: "Total" },
      extra: { name: { headerClass: "hc" } },
      cellClass: () => "cc",
    });
    expect(
      screen
        .getByRole("columnheader", { name: "Name" })
        .classList.contains("hc"),
    ).toBe(true);
    expect(
      screen
        .getAllByRole("row")[1]
        .querySelector("td")
        ?.classList.contains("cc"),
    ).toBe(true);
    const foot = footerCell(container, "name");
    expect(foot.textContent.trim()).toBe("Total");
    expect(foot.classList.contains("hc")).toBe(false);
    expect(foot.classList.contains("cc")).toBe(false);
  });
});

// No marker: FILT-30 is tested in filter-controls.test.ts; its words ("whatever the table is shown or not") reach the
// footer fault, so the build adds this row to that test ("Covered by earlier statements")
describe("FILT-30, with a footerInvalid input", () => {
  it("shows 'Reset table' beside the alert with Code sortable and onreset given", () => {
    mount({
      footers: { name: 5 },
      extra: { code: { sortable: ["asc", "desc"] } },
      onsort: () => {},
      onreset: () => {},
    });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    expect(screen.getByRole("button", { name: "Reset table" })).toBeTruthy();
    expect(errors()).toEqual([
      "SvelteDT: footerInvalid: A column footer is not valid.",
    ]);
  });
});

// No marker: RND-13 is tested in DataTable.test.ts; its words ("in every state") reach the footers, so the build adds
// this row to that test
describe("RND-13, with a footerInvalid input and footers given", () => {
  it.each<[DataTableStatus, boolean]>([
    ["ready", false],
    ["loading", false],
    ["failed", false],
    ["stopped", false],
    ["ready", true],
  ])(
    "status %s, busy %s: the alert is the only state, no tfoot, no table",
    (status, busy) => {
      const { container } = mount({
        footers: { name: 5, code: "C" },
        status,
        busy,
      });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("tfoot")).toBeNull();
      expect(container.querySelector("table")).toBeNull();
      expect(container.textContent).not.toContain("C");
    },
  );
});

// A stated limit (docs/features.md): a snippet footer that renders nothing still makes the footer row show
describe("a footer snippet that renders nothing", () => {
  it("still shows the footer row, with an empty cell", () => {
    const { container } = render(NothingFooterTable);
    const cells = container.querySelectorAll("tfoot td");
    expect(cells).toHaveLength(1);
    expect(cells[0]?.textContent?.trim()).toBe("");
  });
});
