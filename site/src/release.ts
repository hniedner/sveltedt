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
        {
          label: "The connection page, its route answered by createLocalQuery",
          href: "/connection.html",
          shows: "Order 07",
        },
      ],
    },
    {
      name: "Classes from the row's data",
      sentence:
        "DataTable's rowClass adds classes to a body row and cellClass to a body cell, from the row's data; on the local page a row with no region is tinted and an amount of 250 or more is bold, by Tailwind classes, and the marks stay with their rows when you sort.",
      views: [
        {
          label: "The local page's marked rows and amounts",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
  ],
};
