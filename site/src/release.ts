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
  version: "0.18.1",
  features: [
    {
      name: "The page-size select is at least 24 px high in every engine",
      sentence:
        "The page-size select is at least 24 px high in every engine, where Safari drew it 23 px high: on the example page, the select that sets the rows per page is 24 px high or more, in Safari too.",
      views: [
        {
          label: "The example page",
          href: "/",
          shows: "Order 07",
        },
      ],
    },
  ],
};
