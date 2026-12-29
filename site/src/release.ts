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
  version: "1.5.0-next.0",
  features: [
    {
      name: "A table in a pane",
      sentence:
        'With stickyHeader="region" the rows scroll inside the table, under a header row that stays at its top, while the page stands still. Your stylesheet gives the table its height.',
      views: [
        {
          label: "A table 320 pixels high",
          href: "/sticky.html?region&pane",
          shows: "Row 001",
        },
      ],
    },
  ],
};
