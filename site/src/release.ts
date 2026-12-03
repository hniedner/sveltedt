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

export const release: Release = {
  version: "0.1.0",
  features: [
    {
      name: "Sorting",
      sentence:
        "Press a column name to sort the rows by it; Shift+click adds a column to the sort.",
      views: [{ label: "The sort page", href: "/sort.html", shows: "Sort" }],
    },
    {
      name: "The pager",
      sentence:
        "Move between pages and choose how many rows a page shows; the pager says which rows show.",
      views: [{ label: "The pager page", href: "/pager.html", shows: "Pager" }],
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
        "After a second of loading the table shows a progress bar, and from 6 seconds it says “Still loading” and offers Cancel. This test page never finishes loading and only counts a press of Cancel.",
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
        "createConnection talks to a server that answers DataTables' server-side protocol: the page, the sort and the page size go to the test site's own route.",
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
        "Text and choice filters per column, set in a dialog opened from the column's filter button and shown as badges that clear them.",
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
        "A search field over the whole table, applied after a short pause or at once on Enter.",
      views: [
        {
          label: "The search field",
          href: "/filter-dialog.html?search",
          shows: "Search",
        },
      ],
    },
    {
      name: "The stylesheet and its tokens",
      sentence:
        "One stylesheet, @hniedner/sveltedt/styles.css, whose colours and sizes are --sdt-* tokens; it works with Tailwind, without it and beside Bootstrap.",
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
