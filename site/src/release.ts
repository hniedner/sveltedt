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
  version: "0.15.0",
  features: [
    {
      name: "The drop line of a column drag runs the table's full height",
      sentence:
        "While a column's grip is dragged, the place a release would put it is one line at the landing edge over the whole table, header, body and footer rows: on the columns page, press Name's grip and move it over Date, and the line runs down Date's end edge from the header to the last row.",
      views: [
        {
          label: "The columns page",
          href: "/columns.html",
          shows: "Item 1",
        },
      ],
    },
    {
      name: "Focus stays in the table after the filter controls, without a scroll",
      sentence:
        "On the full page, apply a text filter on Name, then press \"Clear column filters\": focus moves to the table rather than the page body; a press on the filter's badge moves focus to Name's filter button and leaves the window where it was.",
      views: [
        {
          label: "The full page",
          href: "/full.html",
          shows: "Full page",
        },
      ],
    },
  ],
};
