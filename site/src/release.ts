// The release list (spec/site.md, section 10): the version it describes and, in order, one entry per new feature with
// the example views that show it. The "New in this release" page is built from it; rewrite it for every release.

/** One example view of a feature: its link text, its site path and a text the view shows (NEW-03). */
export interface View {
  label: string;
  href: string;
  shows: string;
}
/** One new feature: its name, one sentence and its views. */
export interface Feature {
  name: string;
  sentence: string;
  views: View[];
}
export interface Release {
  version: string;
  features: Feature[];
}

// Each sentence is true of the views it links: where a test page only records a press, the sentence says so.
export const release: Release = {
  version: "0.3.0",
  features: [
    {
      name: "The local data source",
      sentence:
        "createLocalSource sorts, filters, searches and pages rows the page holds, in the browser, with the same table and pager props as the connection helper; its query function, createLocalQuery, also orders and pages the test site's own route.",
      views: [
        { label: "The local page", href: "/local.html", shows: "Item 22" },
      ],
    },
    {
      name: "The table",
      sentence:
        "Rows with a caption, text or snippet cells (here a link in each row) and a region that scrolls sideways when the table is wider than the page.",
      views: [
        {
          label: "A table with a link in each row",
          href: "/table.html?link",
          shows: "Open Item 25",
        },
        {
          label: "A table of 30 columns",
          href: "/table.html?cols=30",
          shows: "Column 30",
        },
      ],
    },
    {
      name: "Sorting",
      sentence:
        "Press a column name to sort by it; Shift+click adds a column to the sort. On the connection page the server sorts by Order. The sort page shows the indicators and records each press without sorting.",
      views: [
        {
          label: "Sorting on the connection page",
          href: "/connection.html",
          shows: "Order 07",
        },
        { label: "The sort page", href: "/sort.html", shows: "Sort" },
      ],
    },
    {
      name: "The pager",
      sentence:
        "Move between pages and choose how many rows a page shows; the pager says which rows show. On the connection page it pages through the server's rows; the pager page records each press without paging.",
      views: [
        {
          label: "Paging on the connection page",
          href: "/connection.html",
          shows: "Order 07",
        },
        { label: "The pager page", href: "/pager.html", shows: "Pager" },
      ],
    },
    {
      name: "The table's states",
      sentence:
        "A loading, failed, stopped or empty table says so in words. These test pages only show the state.",
      views: [
        {
          label: "Loading",
          href: "/table.html?status=loading",
          shows: "Loading data…",
        },
        {
          label: "Failed",
          href: "/table.html?status=failed",
          shows: "The data could not be loaded.",
        },
        {
          label: "Stopped",
          href: "/table.html?status=stopped",
          shows: "Loading stopped",
        },
        { label: "Empty", href: "/table.html?rows=0", shows: "No data." },
      ],
    },
    {
      name: "Slow loads",
      sentence:
        "After a second of loading the table shows a progress bar, and from 6 seconds it says “Still loading” and offers Cancel. This test page never finishes loading and only records a press of Cancel.",
      views: [
        {
          label: "The slow-load page",
          href: "/slow.html",
          shows: "Loading data…",
        },
      ],
    },
    {
      name: "The connection helper",
      sentence:
        "createConnection talks to a server that answers DataTables' server-side protocol: the page, the sort and the page size go to the test site's own route, and a failed load offers Try again.",
      views: [
        {
          label: "The connection page",
          href: "/connection.html",
          shows: "Order 07",
        },
        {
          label: "The first load fails, and Try again recovers",
          href: "/connection.html?fail",
          shows: "The data could not be loaded.",
        },
      ],
    },
    {
      name: "Column filters",
      sentence:
        "Text and choice filters per column, set in a dialog opened from the column's filter button. These test pages record what is applied without filtering the rows.",
      views: [
        { label: "The filters page", href: "/filters.html", shows: "Filters" },
        {
          label: "The filter dialog page",
          href: "/filter-dialog.html",
          shows: "Filter dialog",
        },
      ],
    },
    {
      name: "The global search",
      sentence:
        "A search field over the whole table, applied after a short pause or at once on Enter. This test page records the search without filtering the rows.",
      views: [
        {
          label: "The search field",
          href: "/filter-dialog.html?search",
          shows: "Search",
        },
      ],
    },
    {
      name: "Actions and panels",
      sentence:
        "The table's actions and panels snippets hold the application's own controls; here a button opens and closes a panel.",
      views: [
        {
          label: "The panels page",
          href: "/panels.html",
          shows: "Advanced search",
        },
      ],
    },
    {
      name: "The stylesheet and its tokens",
      sentence:
        "One stylesheet, @coding_doc/sveltedt/styles.css, whose colours and sizes are --sdt-* tokens; the test site shows it with the light and dark example tokens, with none, on a page without Tailwind and beside Bootstrap.",
      views: [
        { label: "Light example tokens", href: "/", shows: "Order 07" },
        {
          label: "Dark example tokens",
          href: "/?tokens=dark",
          shows: "Order 07",
        },
        { label: "No tokens", href: "/?tokens=none", shows: "Order 07" },
        {
          label: "A page without Tailwind",
          href: "/host-none.html?controls",
          shows: "Reset table",
        },
        {
          label: "A Bootstrap page",
          href: "/host-bootstrap.html?controls",
          shows: "Reset table",
        },
      ],
    },
  ],
};
