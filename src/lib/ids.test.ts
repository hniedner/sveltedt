import { render } from "@testing-library/svelte";
import { DEV } from "esm-env";
import { flushSync, hydrate, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import IdPage from "../../test/IdPage.svelte";
import { plant as put, serverBody } from "../../test/server-html.ts";

// The attributes whose value names ids, one or more split at white space (ID-02); popovertarget is the filter button's
const references = [
  "aria-describedby",
  "aria-labelledby",
  "aria-controls",
  "for",
  "popovertarget",
];

// The wrappers of the four instances of the fixture, by their data-instance name
function instances(root: ParentNode): Map<string, Element> {
  return new Map(
    [...root.querySelectorAll("[data-instance]")].map((element) => [
      element.getAttribute("data-instance") ?? "",
      element,
    ]),
  );
}

// Every id inside an element, in document order
function ids(element: Element): string[] {
  return [...element.querySelectorAll("[id]")].map((node) => node.id);
}

// Every id an element's references name, as "attribute=id", in document order; then the skip link's fragment
// (A11Y-48), as "href=id"
function referenced(element: Element): string[] {
  return [
    ...references.flatMap((name) =>
      [...element.querySelectorAll(`[${name}]`)].flatMap((node) =>
        (node.getAttribute(name) ?? "")
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => `${name}=${id}`),
      ),
    ),
    ...[...element.querySelectorAll('a[href^="#"]')].map(
      (node) => `href=${(node.getAttribute("href") ?? "").slice(1)}`,
    ),
  ];
}

// Each instance's ids and references, by instance name: the comparison of ID-03
function snapshot(root: ParentNode): Record<string, string[]> {
  return Object.fromEntries(
    [...instances(root)].map(([name, element]) => [
      name,
      [...ids(element).map((id) => `id=${id}`), ...referenced(element)],
    ]),
  );
}

// The values that occur more than once in a list, each once
function repeated(values: string[]): string[] {
  return [
    ...new Set(values.filter((value, at) => values.indexOf(value) !== at)),
  ];
}

// The comparison of ID-03: each place of an instance's ids and references whose entry hydration changed, as
// "instance: before -> after"; hydration moves no element, so the same place holds the same entry
function idChanges(
  before: Record<string, string[]>,
  after: Record<string, string[]>,
): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(
    (name) => {
      const was = before[name] ?? [];
      const is = after[name] ?? [];
      return Array.from({ length: Math.max(was.length, is.length) }, (_, at) =>
        was[at] === is[at]
          ? []
          : [`${name}: ${was[at] ?? "nothing"} -> ${is[at] ?? "nothing"}`],
      ).flat();
    },
  );
}

// The four instances mounted in the browser, each table's filter dialog open so the field inside it renders too. The
// simulated DOM never opens a popover; the event is what a browser sends before it shows one.
async function mounted(): Promise<Map<string, Element>> {
  const { container } = render(IdPage);
  for (const dialog of container.querySelectorAll("[popover]"))
    dialog.dispatchEvent(
      Object.assign(new Event("beforetoggle"), { newState: "open" }),
    );
  await tick();
  return instances(container);
}

// @spec("ID-01")
describe("ID-01", () => {
  it("gives the two tables and the two pagers no shared id, and no id twice in the document", async () => {
    const byInstance = await mounted();
    expect([...byInstance.keys()]).toEqual([
      "table-1",
      "table-2",
      "pager-1",
      "pager-2",
    ]);
    // Each table's ids: its root (ROWS-04), the sort descriptions, the search field, its hint and both alerts, the
    // filter dialog and the field inside it with its hint, the chooser's dialog, the open detail row, and the skip
    // link's target (A11Y-48). The pager holds none today (the ID section allows that); one it gains is checked.
    for (const name of ["table-1", "table-2"])
      expect(ids(byInstance.get(name) as Element).length).toBe(13);
    // Disjoint across the instances, and no id twice anywhere in the document
    expect(repeated([...byInstance.values()].flatMap(ids))).toEqual([]);
    expect(repeated(ids(document.body))).toEqual([]);
  });
});

// @spec("ID-02")
describe("ID-02", () => {
  it("lets every id reference of each instance name an element inside that same instance", async () => {
    for (const [name, element] of await mounted()) {
      const named = referenced(element);
      if (name.startsWith("table")) expect(named.length).toBeGreaterThan(0);
      const outside = named.filter((entry) => {
        const id = entry.slice(entry.indexOf("=") + 1);
        // The element the browser resolves the id to: the first in the document, so a neighbour's copy is caught
        const target = document.getElementById(id);
        return target === null || !element.contains(target);
      });
      expect({ name, outside }).toEqual({ name, outside: [] });
    }
  });
});

// Hydration as ID-03 states it, for ID-03 and CHILD-11
let target: HTMLElement | undefined;
let app: ReturnType<typeof hydrate> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = undefined;
  target = undefined;
});

// Puts the server's body into the document and hydrates it in development mode; returns the ids and references
// before and after, and every console line Svelte wrote meanwhile
async function hydrated(plant: (body: string) => string = (body) => body) {
  const body = plant(await serverBody("IdPage.svelte"));
  target = document.body.appendChild(document.createElement("div"));
  put(target, body);
  const before = snapshot(target);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    app = hydrate(IdPage, { target });
    flushSync();
    return {
      before,
      after: snapshot(target),
      console: [...warn.mock.calls, ...error.mock.calls].map((call) =>
        String(call[0]),
      ),
    };
  } finally {
    warn.mockRestore();
    error.mockRestore();
  }
}

// @spec("ID-03")
describe("ID-03", () => {
  it("keeps every id and id reference of the four instances through hydration, with no mismatch reported", async () => {
    // Svelte's development mode, in which it reports a hydration mismatch
    expect(DEV).toBe(true);
    const { before, after, console } = await hydrated();
    expect(Object.keys(before)).toEqual([
      "table-1",
      "table-2",
      "pager-1",
      "pager-2",
    ]);
    // Each table's server render holds the search field's two alerts and the references to them
    for (const name of ["table-1", "table-2"])
      expect(
        before[name]?.filter((entry) => /-(hidden|long)$/.test(entry)),
      ).toHaveLength(4);
    expect(idChanges(before, after)).toEqual([]);
    expect(console).toEqual([]);
  });

  it("reports a server render whose one sort button names another description than the browser's", async () => {
    // The plant: the second table's first sort button names an id the browser does not give it, on the server only
    let original = "";
    const { before, after } = await hydrated((body) => {
      const second = body.indexOf('data-instance="table-2"');
      // Its first reference to a sort description is its first sort button's, whatever the button's other attributes
      original =
        /aria-describedby="([^"]+-sort-0-[a-z0-9]+)"/.exec(
          body.slice(second),
        )?.[1] ?? "";
      expect(original).not.toBe("");
      return (
        body.slice(0, second) +
        body
          .slice(second)
          .replace(
            `aria-describedby="${original}"`,
            'aria-describedby="planted"',
          )
      );
    });
    expect(idChanges(before, after)).toEqual([
      `table-2: aria-describedby=planted -> aria-describedby=${original}`,
    ]);
  });

  it("hears Svelte report a server render whose markup differs from the browser's", async () => {
    // The canary of the console check above: an element the browser does not render, before the first caption
    const { console } = await hydrated((body) =>
      body.replace("<caption", "<p>planted</p><caption"),
    );
    expect(console.length).toBeGreaterThan(0);
  });

  it("reports a server render whose one description id differs from the client's", async () => {
    // The plant: the second table's first sort description gets an id the client does not give it
    let original = "";
    const { before, after } = await hydrated((body) => {
      const second = body.indexOf('data-instance="table-2"');
      const at = body.indexOf('<span id="', second);
      original =
        /^<span id="([^"]+-sort-0-[a-z0-9]+)"/.exec(body.slice(at))?.[1] ?? "";
      expect(original).not.toBe("");
      return (
        body.slice(0, at) + body.slice(at).replace(/id="[^"]+"/, 'id="planted"')
      );
    });
    expect(idChanges(before, after)).toEqual([
      `table-2: id=planted -> id=${original}`,
    ]);
  });
});

// @spec("CHILD-11")
describe("CHILD-11", () => {
  // The id a details button's aria-controls names, and the element it resolves to
  const controlled = (button: Element) => {
    const id = button.getAttribute("aria-controls") ?? "";
    return { id, target: document.getElementById(id) };
  };

  it("two tables side by side, both with r1 open: different detail-row ids, each resolving inside its own table", async () => {
    const byInstance = await mounted();
    const named = ["table-1", "table-2"].map((name) => {
      const element = byInstance.get(name) as Element;
      const button = element.querySelector(
        'button[aria-label="Details for Alpha"]',
      ) as Element;
      const { id, target } = controlled(button);
      expect(target?.tagName).toBe("TR");
      expect(target?.textContent.trim()).toBe("More about Alpha");
      expect(element.contains(target)).toBe(true);
      return id;
    });
    expect(new Set(named).size).toBe(2);
  });

  it("a row whose id is 'a b', open: the detail row's id holds no white space and the reference resolves to it", () => {
    interface Spaced {
      id: string;
      name: string;
    }
    const { container } = render(DetailTable<Spaced>, {
      rows: [{ id: "a b", name: "Beta" }],
      columns: [
        {
          id: "name",
          label: "Name",
          value: ({ row }: { row: Spaced }) => row.name,
        },
      ],
      getRowId: ({ row }: { row: Spaced }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      detailName: ({ row }: { row: Spaced }) => "Details for " + row.name,
      expanded: ["a b"],
      onexpand: () => {},
    });
    const { id, target } = controlled(
      container.querySelector(
        'button[aria-label="Details for Beta"]',
      ) as Element,
    );
    expect(id).not.toMatch(/\s/);
    expect(target?.textContent).toContain("More about Beta");
  });

  it("a server-rendered table with r1 open, hydrated as in ID-03: the detail row's id and reference stay the same", async () => {
    const { before, after } = await hydrated();
    for (const [name, element] of instances(target as HTMLElement)) {
      if (!name.startsWith("table")) continue;
      // The detail row the hydrated button names; the server's render held the same id and the same reference
      const { id, target: row } = controlled(
        element.querySelector(
          'button[aria-label="Details for Alpha"]',
        ) as Element,
      );
      expect(row?.textContent.trim()).toBe("More about Alpha");
      for (const entry of [`id=${id}`, `aria-controls=${id}`]) {
        expect(before[name]).toContain(entry);
        expect(after[name]?.indexOf(entry)).toBe(before[name]?.indexOf(entry));
      }
    }
  });
});
