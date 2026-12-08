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
  version: "0.8.0",
  features: [
    {
      name: "No-match message",
      sentence:
        'While the table is ready with no rows and its search or a column filter applies, its one body cell says "No matching rows." (messages.noMatch) in place of "No data.": on the local page, type a word no row holds into Search.',
      views: [
        {
          label: "Search on the local page",
          href: "/local.html",
          shows: "Item 22",
        },
      ],
    },
  ],
};
