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
  version: "1.4.1",
  features: [
    {
      name: "The keyboard points at a row too",
      sentence:
        "Rest the mouse on a row, then move through the table with Tab: the second view marks the row that holds the focus, where it stayed with the mouse.",
      views: [
        {
          label: "A table linked with a second view",
          href: "/linked-local.html",
          shows: "Linked views, rows in the browser",
        },
      ],
    },
  ],
};
