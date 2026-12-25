<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableColumnState,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser sticky tests: 200 rows and the columns Name (sortable,
  // `onsort` passed), Code and Date, each Date cell holding the link "Go <row>". The document scrolls: the page sets no
  // overflow on any ancestor of the table. Views by URL parameter:
  //   ?stickyHeader     `stickyHeader` on from the mount
  //   ?stickyTop=48     `stickyTop` (CSS px; not given: the table's default)
  //   ?bar              a fixed element of `stickyTop` px at the viewport top, above the table in paint order
  //   ?cols=30          30 columns, the 27 after Date holding a 150 px wide text (STK-09)
  //   ?due              a positioned element "Due" after each link (STK-16)
  //   ?tokens=light     the example token set, `light` or `dark`; not given: no token defined
  // The sticky columns (STK-03 to STK-07, STK-13, STK-17 to STK-19) add:
  //   ?stickyCols=name,code  the ids of the columns whose `sticky` is true (not given: none)
  //   ?select           `selection` (a box column), `?detail` a `detail` snippet (a details column); both change nothing
  //   ?state            `columnState` `{ hidden: [] }` and an `oncolumnstate` that records a copy of each call in
  //                     window.__calls.oncolumnstate and applies it, as an application does (so "Columns" shows)
  //   ?widths           as `?state`, with `columnState.widths` `{ name: 200 }` (the columns are resizable)
  //   ?order=date,code,name  as `?state`, with that `columnState.order`
  //   ?footer           Name's `footer` "Total" and Date's `footer` "Last"
  //   ?rtl              `dir="rtl"` on the page's html element
  //   ?vwName           Name's body cells hold a text (the name in an inline-block element) 20 % of the viewport's width
  //                     wide, so Name's width follows the viewport (STK-05)
  //   ?cellBg           `cellClass` gives r2's Name cell the class "app-mark" (site/public/sticky-app.css, loaded by
  //                     sticky.html before the package's stylesheet): a background of rgb(200, 230, 255) (STK-18)
  //   ?wideCode         Code's `class` "wide-code" (12 rem wide, site/src/sticky.css): the links and "Due" elements of the
  //                     Date column then lie in Code's inline extent when Date's left edge is at Code's (STK-17, STK-19)
  // The long values (long-values.spec.ts) add:
  //   ?breaks           Name's `class` "breaks" (`overflow-wrap: anywhere`, sticky.css)
  //   ?longLinks the links with the styles the cells guide names for a long text ("long-text", sticky.css)
  // The focus scroll (STK-08) adds:
  //   ?rows=50          that many rows (not given: 200)
  //   ?busy             `busy` with `oncancel`: Cancel shows beside the still-loading text from 6 seconds on
  //   ?smooth           `scroll-behavior: smooth` on the page's html element (the class "smooth", sticky.css)
  //   ?expanded         with `?detail`, row 1's details open; its detail holds a text, then the link "Open <name>"
  //   ?far              the last of the 30 columns holds the link "Far <name>" (a control far to the inline end, so the
  //                     window or the region scrolls sideways under the walk)
  //   ?popover          an application `popover` element in row 1's Date cell, shown at the viewport's top left
  //                     (sticky.css), holding the button "Popover action"
  //   ?dialog           an application `dialog` in row 1's Date cell, opened with `showModal()` at the viewport's top
  //                     left (sticky.css), holding the button "Dialog action"
  //   ?field            a text field "Note Row 020" after the link in row 20's Date cell
  //   ?bareField        with `?field`, the field's class "bare-field" (`outline: none`, sticky.css)
  //   ?zeroSize         a button "Mark Row 020", 0 by 0 px with a ring (the class "zero-size", sticky.css), after the
  //                     link in row 20's Date cell
  //   ?tall             a text area "Tall Row 001" 290 px high (sticky.css) after the link in row 1's Date cell
  //   ?footLink         Date's `footer` holds the link "Foot link", and a viewport-tall block follows the table (so
  //                     the footer can scroll up to the header)
  //   ?nested           with `?expanded`, row 1's detail holds a nested table ("Inner table", no rows, `status`
  //                     'stopped' and an `onretry` that passes 'loading') in place of the text and the link
  //   ?innerSticky      with `?nested`, that table's column is sticky
  //   ?inDialog         the table inside an application `dialog`, opened with `showModal()`
  //   ?regionBorder     an 8 px border at the region's inline start (the class "region-border", sticky.css)
  // A test changes the table after the mount through window.__table.set({ columnState, sticky, given, longName, otherIds }):
  // `columnState` replaces it, `sticky` is the list of the sticky column ids, `given` the ids in the order `columns`
  // gives them, `longName` true gives every Name a long text of one word, so Name grows wider, `otherIds` true gives every row another id (`s001` for `r001`) and the same texts, `firstName` is row 1's name.
  // The button "Turn on stickyHeader", outside the table, turns `stickyHeader` on after the mount, and "Set stickyTop to
  // 250" sets `stickyTop` to 250 after it (the bar follows); "Before the table" is the focusable element just before the
  // table.
  // "Turn off stickyHeader" turns `stickyHeader` off again.
  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }
  const params = new URLSearchParams(location.search);
  const tokens = params.get("tokens");
  if (tokens === "light" || tokens === "dark")
    document.documentElement.dataset.theme = tokens;

  let stickyHeader = $state(params.has("stickyHeader"));
  let stickyTop = $state(
    params.has("stickyTop") ? Number(params.get("stickyTop")) : undefined,
  );
  if (params.has("rtl")) document.documentElement.dir = "rtl";
  if (params.has("smooth")) document.documentElement.classList.add("smooth");
  if (params.has("regionBorder"))
    document.documentElement.classList.add("region-border");
  const wide = Number(params.get("cols") ?? 3);
  const due = params.has("due");
  const list = (name: string): string[] | undefined =>
    params.get(name)?.split(",");

  // Raw: the table gets plain objects, not state proxies
  let stickyIds = $state.raw(list("stickyCols") ?? []);
  let given = $state.raw<string[]>([]);
  let longName = $state.raw(false);
  let otherIds = $state.raw(false);
  let firstName = $state.raw<string | null>(null);
  let columnState = $state.raw<DataTableColumnState | null>(
    params.has("widths")
      ? { hidden: [], widths: { name: 200 } }
      : params.has("order")
        ? { hidden: [], order: list("order") }
        : params.has("state")
          ? { hidden: [] }
          : null,
  );
  const calls: { oncolumnstate: unknown[] } = { oncolumnstate: [] };

  const rows: Item[] = $derived(
    Array.from({ length: Number(params.get("rows") ?? 200) }, (_, index) => {
      const n = String(index + 1).padStart(3, "0");
      return {
        id: `${otherIds ? "s" : "r"}${n}`,
        name:
          index === 0 && firstName !== null
            ? firstName
            : `Row ${n}${longName ? ` ${"x".repeat(60)}` : ""}`,
        code: `C-${n}`,
        date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
      };
    }),
  );
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const base: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      ...(params.has("vwName") ? { cell: vw } : {}),
      ...(params.has("breaks") ? { class: "breaks" } : {}),
      ...(params.has("footer") ? { footer: "Total" } : {}),
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }) => row.code,
      ...(params.has("wideCode") ? { class: "wide-code" } : {}),
    },
    {
      id: "date",
      label: "Date",
      cell: go,
      ...(params.has("footer") ? { footer: "Last" } : {}),
      ...(params.has("footLink") ? { footer: footLink } : {}),
    },
    ...Array.from({ length: Math.max(wide - 3, 0) }, (_, index) => {
      const label = `Column ${String(index + 4).padStart(2, "0")}`;
      const last = index + 4 === wide && params.has("far");
      return { id: `c${index + 4}`, label, cell: last ? far : text };
    }),
  ];
  // The columns in the order `given` names (the rest follow), each with its `sticky`
  const columns = $derived(
    [...base]
      .sort(
        (one, two) =>
          (given.includes(one.id) ? given.indexOf(one.id) : given.length) -
          (given.includes(two.id) ? given.indexOf(two.id) : given.length),
      )
      .map((column) => ({ ...column, sticky: stickyIds.includes(column.id) })),
  );
  const sorts: DataTableSortEntry[][] = [];
  Object.assign(window, {
    __sorts: sorts,
    __calls: calls,
    __table: {
      set: (next: {
        columnState?: DataTableColumnState | null;
        sticky?: string[];
        given?: string[];
        longName?: boolean;
        otherIds?: boolean;
        firstName?: string;
      }): void => {
        if ("columnState" in next) columnState = next.columnState ?? null;
        if (next.sticky) stickyIds = next.sticky;
        if (next.given) given = next.given;
        if (next.longName !== undefined) longName = next.longName;
        if (next.otherIds !== undefined) otherIds = next.otherIds;
        if (next.firstName !== undefined) firstName = next.firstName;
      },
    },
  });

  // The table's props the page may give, passed as one spread: `stickyHeader` and `stickyTop` are the props of this
  // statement group
  const sticky = $derived({ stickyHeader, stickyTop });
  // The props of the sticky columns' statements, each only while its parameter is given
  const extra = {
    // A refetch that runs on: busy with the rows on screen and `oncancel` given, so "Cancel" shows beside the
    // still-loading text once the table has been busy 6 seconds (2.4.11's Cancel row of PRD section 4.3)
    ...(params.has("busy") ? { busy: true, oncancel: () => undefined } : {}),
    ...(params.has("cellBg")
      ? {
          cellClass: ({
            row,
            column,
          }: {
            row: Item;
            column: DataTableColumn<Item>;
          }) =>
            row.id.endsWith("002") && column.id === "name" ? "app-mark" : null,
        }
      : {}),
    ...(params.has("select")
      ? {
          selection: {
            isSelected: () => false,
            name: ({ row }: { row: Item }) => `Select row ${row.name}`,
          },
          onselectrow: () => undefined,
          onselectpage: () => undefined,
        }
      : {}),
    ...(params.has("detail")
      ? {
          detail,
          detailName: ({ row }: { row: Item }) => `Details for ${row.name}`,
          onexpand: () => undefined,
          ...(params.has("expanded") ? { expanded: ["r001"] } : {}),
        }
      : {}),
  };

  // The bar's and the spacer's height, written through the CSSOM: the policy refuses a style attribute
  let bar = $state<HTMLElement>();
  let spacer = $state<HTMLElement>();
  // The application's popover and modal dialog of row 1 (STK-08): both open as soon as they are drawn
  let popover = $state<HTMLElement>();
  let dialog = $state<HTMLDialogElement>();
  let holder = $state<HTMLDialogElement>();
  $effect(() => popover?.showPopover());
  $effect(() => dialog?.showModal());
  $effect(() => holder?.showModal());
  // The nested table of `?nested`
  let innerStatus = $state<"stopped" | "loading">("stopped");
  const inner: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sticky: params.has("innerSticky"),
    },
  ];
  $effect(() => {
    for (const element of [bar, spacer])
      element?.style.setProperty("height", `${stickyTop ?? 0}px`);
  });
</script>

{#snippet go({ row }: { readonly row: Item })}
  <a href="#go-{row.id}" class={[params.has("longLinks") && "long-text"]}>
    Go {row.name}
  </a>{#if due}<span class="due">
      Due
    </span>{/if}{#if row.id === "r001" && params.has("popover")}<div
      popover="manual"
      class="app-top"
      bind:this={popover}
    >
      <button type="button">Popover action</button>
    </div>{/if}{#if row.id === "r001" && params.has("dialog")}<dialog
      class="app-top"
      aria-label="Application dialog"
      bind:this={dialog}
    >
      <button type="button">Dialog action</button>
    </dialog>{/if}{#if row.id === "r020" && params.has("zeroSize")}<button
      type="button"
      class="zero-size"
      aria-label="Mark {row.name}"
    ></button>{/if}{#if row.id === "r020" && params.has("field")}<input
      class={[params.has("bareField") && "bare-field"]}
      aria-label="Note {row.name}"
    />{/if}{#if row.id === "r001" && params.has("tall")}<textarea
      class="tall"
      aria-label="Tall {row.name}"></textarea>{/if}
{/snippet}

{#snippet detail({ row }: { readonly row: Item })}
  {#if row.id === "r001" && params.has("nested")}<DataTable
      rows={[] as Item[]}
      columns={inner}
      {getRowId}
      caption="Inner"
      regionLabel="Inner table"
      status={innerStatus}
      onretry={() => (innerStatus = "loading")}
    />{:else}<p>
      More about {row.name} <a href="#open-{row.id}">Open {row.name}</a>
    </p>{/if}
{/snippet}

{#snippet footLink({ column }: { readonly column: DataTableColumn<Item> })}
  <a href="#foot-{column.id}">Foot link</a>
{/snippet}

{#snippet vw({ row }: { readonly row: Item })}
  <span class="vw">{row.name}</span>
{/snippet}

{#snippet far({ row }: { readonly row: Item })}
  <a href="#far-{row.id}">Far {row.name}</a>
{/snippet}

{#snippet text({ row }: { readonly row: Item })}
  <span class="w150">{row.name} text</span>
{/snippet}

{#if params.has("bar")}
  <div class="bar" bind:this={bar}>Bar</div>
  <div class="bar-spacer" bind:this={spacer}></div>
{/if}
<main>
  <h1>Sticky header</h1>
  <button type="button" onclick={() => (stickyHeader = true)}>
    Turn on stickyHeader
  </button>
  <button type="button" onclick={() => (stickyHeader = false)}>
    Turn off stickyHeader
  </button>
  <button type="button" onclick={() => (stickyTop = 250)}>
    Set stickyTop to 250
  </button>
  <button type="button">Before the table</button>
  {#if params.has("inDialog")}<dialog
      aria-label="Table dialog"
      bind:this={holder}
    >
      {@render items()}
    </dialog>{:else}{@render items()}{/if}
  {#if params.has("footLink")}<div class="page-end"></div>{/if}
</main>

{#snippet items()}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    onsort={(next: DataTableSortEntry[]) => sorts.push(next)}
    {columnState}
    oncolumnstate={columnState === null
      ? undefined
      : (next: DataTableColumnState) => {
          calls.oncolumnstate.push(structuredClone(next));
          columnState = next;
        }}
    {...extra}
    {...sticky}
  />
{/snippet}
