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
  version: "0.7.0",
  features: [
    {
      name: "Column footers",
      sentence:
        "A column may give a footer, text or a snippet; while a shown column has one, the table ends with one footer row, each footer under its column, hidden, moved and resized with it, and the table computes nothing for it: the columns page shows Name's text footer, Code's end-aligned footer and Date's snippet footer.",
      views: [
        {
          label: "Footers on the columns page",
          href: "/columns.html?footer",
          shows: "2 items",
        },
      ],
    },
  ],
};
