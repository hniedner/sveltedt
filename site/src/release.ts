// The release list: the version it describes and, in order, one entry per new feature with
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
  version: "1.3.0",
  features: [
    {
      name: "A second view of the same records",
      sentence:
        "Point at a row and its record is outlined in the list below the table, or point at a record there and its row gets the hover surface, unless it is selected; the selection is shared, and each view can follow what the other shows.",
      views: [
        {
          label: "Linked views, with the rows in the browser",
          href: "/linked-local.html",
          shows: "Linked views, rows in the browser",
        },
        {
          label: "Linked views, with the rows from a server",
          href: "/linked-server.html",
          shows: "Linked views, rows from a server",
        },
      ],
    },
  ],
};
