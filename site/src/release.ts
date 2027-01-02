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
  version: "1.7.0",
  features: [
    {
      name: "A quicker search over rows the page holds",
      sentence:
        "Type in the search field: the rows are searched in the browser. With 10,000 rows this takes about half the time it took in 1.6.0; this page holds a short list, where both are at once.",
      views: [
        {
          label: "A table with a local data source",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
  ],
};
